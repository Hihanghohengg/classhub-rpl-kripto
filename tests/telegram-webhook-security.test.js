import test from 'node:test';
import assert from 'node:assert/strict';
import {
  configureTelegramWebhook,
  isVerifiedTelegramRequest,
  webhookConfigIsValid
} from '../supabase/functions/telegram-webhook/security.js';

const secret = 'a'.repeat(48);
const token = '123456:example-token';
const supabaseUrl = 'https://example.supabase.co';

test('rejects missing, short and invalid webhook configuration', () => {
  assert.equal(webhookConfigIsValid(undefined, token, supabaseUrl), false);
  assert.equal(webhookConfigIsValid('short', token, supabaseUrl), false);
  assert.equal(webhookConfigIsValid(secret, token, 'http://example.supabase.co'), false);
  assert.equal(webhookConfigIsValid(secret, token, supabaseUrl), true);
});

test('accepts only POST updates with the configured Telegram header', () => {
  assert.equal(isVerifiedTelegramRequest(new Request(supabaseUrl, { method: 'POST' }), secret), false);
  assert.equal(isVerifiedTelegramRequest(new Request(supabaseUrl, {
    method: 'POST', headers: { 'X-Telegram-Bot-Api-Secret-Token': 'wrong' }
  }), secret), false);
  assert.equal(isVerifiedTelegramRequest(new Request(supabaseUrl, {
    method: 'GET', headers: { 'X-Telegram-Bot-Api-Secret-Token': secret }
  }), secret), false);
  assert.equal(isVerifiedTelegramRequest(new Request(supabaseUrl, {
    method: 'POST', headers: { 'X-Telegram-Bot-Api-Secret-Token': secret }
  }), secret), true);
});

test('registers existing endpoint with secret header and preserves pending updates', async () => {
  let call;
  await configureTelegramWebhook({ secret, token, supabaseUrl, fetchImpl: async (url, options) => {
    call = { url, options };
    return { ok: true, json: async () => ({ ok: true }) };
  } });
  assert.equal(call.url, `https://api.telegram.org/bot${token}/setWebhook`);
  assert.equal(call.options.method, 'POST');
  assert.deepEqual(JSON.parse(call.options.body), {
    url: `${supabaseUrl}/functions/v1/telegram-webhook`, secret_token: secret
  });
  assert.equal('drop_pending_updates' in JSON.parse(call.options.body), false);
});

test('reports unsuccessful Telegram setup without exposing the secret', async () => {
  await assert.rejects(() => configureTelegramWebhook({
    secret, token, supabaseUrl, fetchImpl: async () => ({ ok: true, json: async () => ({ ok: false }) })
  }), { message: 'Webhook configuration failed' });
});
