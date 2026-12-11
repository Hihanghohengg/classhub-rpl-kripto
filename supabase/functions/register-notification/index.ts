import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3';
import { registerNotification } from './core.js';

const headers = {
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};

const respond = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers });

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (request.method !== 'POST') return respond(405, { error: 'Metode tidak didukung.' });

  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || Deno.env.get('SERVICE_ROLE_KEY');
  if (!url || !key) return respond(503, { error: 'Layanan belum siap.' });

  try {
    if (Number(request.headers.get('content-length') || 0) > 8192) {
      return respond(413, { error: 'Permintaan terlalu besar.' });
    }
    const raw = await request.text();
    if (raw.length > 8192) return respond(413, { error: 'Permintaan terlalu besar.' });
    const body = JSON.parse(raw);
    const database = createClient(url, key, { auth: { persistSession: false } });
    const result = await registerNotification(body, {
      authenticate: async (npm, password) => {
        const { data, error } = await database.rpc('login_app_user', {
          p_npm: npm, p_password: password
        });
        if (error) throw error;
        return data?.[0]?.id;
      },
      // A device token must follow the account that just proved ownership.
      detach: async (token, userId) => {
        const { error } = await database.from('notification_tokens')
          .delete().eq('token', token).neq('user_id', userId);
        if (error) throw error;
      },
      save: async (row) => {
        const { error } = await database.from('notification_tokens')
          .upsert(row, { onConflict: 'user_id,token' });
        if (error) throw error;
      }
    });
    const { status, ...response } = result;
    return respond(status, response);
  } catch {
    return respond(503, { error: 'Notifikasi belum dapat diaktifkan. Coba lagi nanti.' });
  }
});
