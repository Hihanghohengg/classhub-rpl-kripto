import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3';

const headers = {
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'apikey, authorization, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};

const reply = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers });

async function sendPrivateMessage(chatId: string | number, message: string) {
  const token = Deno.env.get('TELEGRAM_BOT_TOKEN');
  if (!token) throw new Error('Bot unavailable');
  const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text: message, disable_web_page_preview: true })
  });
  if (!response.ok || !(await response.json()).ok) throw new Error('Bot delivery failed');
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (request.method !== 'POST') return reply(405, { error: 'Metode tidak didukung.' });
  if (Number(request.headers.get('content-length') || 0) > 8192) {
    return reply(413, { error: 'Permintaan terlalu besar.' });
  }

  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SERVICE_ROLE_KEY') || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) return reply(503, { error: 'Layanan belum siap.' });
  const database = createClient(url, key, { auth: { persistSession: false } });

  try {
    const raw = await request.text();
    if (raw.length > 8192) return reply(413, { error: 'Permintaan terlalu besar.' });
    const body = JSON.parse(raw);
    if (typeof body?.npm !== 'undefined' &&
        (typeof body.npm !== 'string' || !/^\d{10}$/.test(body.npm))) {
      return reply(400, { error: 'NPM harus 10 digit.' });
    }

    if (body.action === 'link') {
      if (typeof body.npm !== 'string' || typeof body.password !== 'string') {
        return reply(400, { error: 'Isi NPM dan password.' });
      }
      const { data, error } = await database.rpc('issue_telegram_link_code', {
        p_npm: body.npm, p_password: body.password
      });
      if (error) throw error;
      if (!data) return reply(400, { error: 'Akun tidak dapat ditautkan. Periksa login atau coba lagi nanti.' });
      return reply(200, { code: data, expiresInMinutes: 10 });
    }

    if (body.action === 'request') {
      if (typeof body.npm !== 'string') return reply(400, { error: 'Isi NPM.' });
      const started = Date.now();
      const { data, error } = await database.rpc('issue_password_reset_code', { p_npm: body.npm });
      if (error) throw error;
      const destination = data?.[0];
      if (destination) {
        EdgeRuntime.waitUntil(sendPrivateMessage(destination.chat_id,
          `Kode pemulihan ClassHub (berlaku 10 menit):\n${destination.code}\n\nJika kamu tidak meminta ini, abaikan pesan ini. Jangan bagikan kode kepada siapa pun.`)
          .catch(() => undefined));
      }
      await new Promise((resolve) => setTimeout(resolve, Math.max(0, 500 - (Date.now() - started))));
      return reply(200, { message: 'Jika akun sudah tertaut, kode dikirim ke chat pribadi Telegram.' });
    }

    if (body.action === 'complete') {
      if (typeof body.code !== 'string' || !/^[0-9a-f]{48}$/.test(body.code) ||
          typeof body.password !== 'string' || typeof body.confirm !== 'string' ||
          body.password !== body.confirm || body.password.length < 12 ||
          new TextEncoder().encode(body.password).length > 72) {
        return reply(400, { error: 'Periksa kode dan password baru (minimal 12 karakter).' });
      }
      const { data: chatId, error } = await database.rpc('complete_password_reset', {
        p_code: body.code, p_new_password: body.password
      });
      if (error) throw error;
      if (!chatId) return reply(400, { error: 'Kode tidak berlaku atau sudah kedaluwarsa.' });
      try {
        await sendPrivateMessage(chatId,
          'Password ClassHub berhasil diubah. Jika ini bukan tindakanmu, segera hubungi pengurus kelas.');
      } catch {
        // The committed password change must not be reported as failed.
      }
      return reply(200, { message: 'Password berhasil diubah. Silakan masuk kembali.' });
    }

    return reply(400, { error: 'Permintaan tidak dikenal.' });
  } catch {
    return reply(503, { error: 'Layanan sementara tidak tersedia. Coba lagi nanti.' });
  }
});
