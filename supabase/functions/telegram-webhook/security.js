export function webhookConfigIsValid(secret, token, supabaseUrl) {
  return typeof secret === 'string' && /^[A-Za-z0-9_-]{32,256}$/.test(secret) &&
    typeof token === 'string' && /^\d+:[A-Za-z0-9_-]+$/.test(token) &&
    typeof supabaseUrl === 'string' && /^https:\/\/[^/]+\.supabase\.co\/?$/.test(supabaseUrl);
}

export function isVerifiedTelegramRequest(request, secret) {
  return request.method === 'POST' &&
    request.headers.get('X-Telegram-Bot-Api-Secret-Token') === secret;
}

export async function configureTelegramWebhook({ secret, token, supabaseUrl, fetchImpl = fetch }) {
  if (!webhookConfigIsValid(secret, token, supabaseUrl)) throw new Error('Invalid webhook configuration');
  const url = `${supabaseUrl.replace(/\/$/, '')}/functions/v1/telegram-webhook`;
  const result = await fetchImpl(`https://api.telegram.org/bot${token}/setWebhook`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url, secret_token: secret })
  });
  if (!result.ok || !(await result.json()).ok) throw new Error('Webhook configuration failed');
}
