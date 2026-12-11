import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3';

const headers = {
  'Content-Type': 'application/json', 'Cache-Control': 'no-store',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'apikey, authorization, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};
const reply = (status: number, data: unknown) =>
  new Response(JSON.stringify(data), { status, headers });

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (request.method !== 'POST') return reply(405, { error: 'Metode tidak didukung.' });
  if (Number(request.headers.get('content-length') || 0) > 4096)
    return reply(413, { error: 'Permintaan terlalu besar.' });
  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || Deno.env.get('SERVICE_ROLE_KEY');
  if (!url || !key) return reply(503, { error: 'Layanan belum siap.' });
  try {
    const raw = await request.text();
    if (raw.length > 4096) return reply(413, { error: 'Permintaan terlalu besar.' });
    const body = JSON.parse(raw);
    const db = createClient(url, key, { auth: { persistSession: false } });
    if (body.action === 'session') {
      if (typeof body?.npm !== 'string' || !/^\d{10}$/.test(body.npm) ||
          typeof body?.password !== 'string' || body.password.length === 0 ||
          body.password.length > 1024) return reply(400, { error: 'Periksa akun dan password.' });
      const { data, error } = await db.rpc('create_mention_session',
        { p_npm: body.npm, p_password: body.password });
      if (error) throw error;
      if (!data) return reply(403, { error: 'Akun tidak valid atau sementara terkunci.' });
      return reply(200, { token: data });
    }
    if (typeof body?.token !== 'string' || !/^[0-9a-f]{64}$/.test(body.token))
      return reply(403, { error: 'Sesi tidak valid. Masuk kembali.' });
    if (body.action === 'directory') {
      const { data, error } = await db.rpc('mention_directory_session',
        { p_token: body.token });
      if (error) throw error;
      if (!data?.length) return reply(403, { error: 'Akun tidak valid atau sementara terkunci.' });
      return reply(200, { members: data });
    }
    if (body.action === 'dispatch' &&
        typeof body.announcementId === 'string' &&
        /^[0-9a-f-]{36}$/i.test(body.announcementId)) {
      const { data, error } = await db.rpc('dispatch_announcement_mentions_session', {
        p_token: body.token,
        p_announcement_id: body.announcementId
      });
      if (error) return reply(400, { error: 'Tag belum dapat dikirim. Periksa batas dan akun.' });
      const token = Deno.env.get('TELEGRAM_BOT_TOKEN');
      if (!token) return reply(503, { error: 'Bot belum siap.' });
      let delivered = 0;
      for (const target of data || []) {
        const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: target.chat_id,
            text: 'Kamu ditandai dalam pengumuman ClassHub. Buka ClassHub untuk melihat pesannya.',
            disable_web_page_preview: true
          })
        });
        if (response.ok && (await response.json()).ok) delivered++;
      }
      return reply(200, { delivered });
    }
    return reply(400, { error: 'Permintaan tidak valid.' });
  } catch {
    return reply(503, { error: 'Layanan sementara tidak tersedia.' });
  }
});
