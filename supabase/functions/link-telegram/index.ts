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

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (request.method !== 'POST') return reply(405, { error: 'Metode tidak didukung.' });
  if (Number(request.headers.get('content-length') || 0) > 8192) {
    return reply(413, { error: 'Permintaan terlalu besar.' });
  }
  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || Deno.env.get('SERVICE_ROLE_KEY');
  if (!url || !key) return reply(503, { error: 'Layanan belum siap.' });
  try {
    const raw = await request.text();
    if (raw.length > 8192) return reply(413, { error: 'Permintaan terlalu besar.' });
    const body = JSON.parse(raw);
    if (typeof body?.npm !== 'string' || !/^\d{10}$/.test(body.npm) ||
        typeof body?.password !== 'string' || body.password.length === 0 ||
        body.password.length > 1024) {
      return reply(400, { error: 'Periksa NPM dan password akun.' });
    }
    const db = createClient(url, key, { auth: { persistSession: false } });
    const { data, error } = await db.rpc('issue_telegram_link_code', {
      p_npm: body.npm, p_password: body.password
    });
    if (error) throw error;
    if (!data) return reply(400, { error: 'Akun tidak dapat ditautkan. Periksa login atau coba lagi nanti.' });
    return reply(200, { code: data, expiresInMinutes: 10 });
  } catch {
    return reply(503, { error: 'Layanan sementara tidak tersedia. Coba lagi nanti.' });
  }
});
