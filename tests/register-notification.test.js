import test from 'node:test';
import assert from 'node:assert/strict';
import { registerNotification } from '../supabase/functions/register-notification/core.js';

const payload = {
  npm: '1234567890', password: 'temporary-test-password', token: 'fcm-device-token-1234567890'
};

test('rejects invalid input before authenticating or writing', async () => {
  let calls = 0;
  const dependencies = {
    authenticate: async () => { calls += 1; },
    detach: async () => { calls += 1; },
    save: async () => { calls += 1; }
  };
  assert.equal((await registerNotification({ ...payload, npm: '123' }, dependencies)).status, 400);
  assert.equal(calls, 0);
});

test('wrong password never stores a notification token', async () => {
  let writes = 0;
  const result = await registerNotification(payload, {
    authenticate: async () => null,
    detach: async () => { writes += 1; },
    save: async () => { writes += 1; }
  });
  assert.equal(result.status, 403);
  assert.equal(writes, 0);
});

test('verified account removes an old binding and saves this device for itself', async () => {
  const order = [];
  const result = await registerNotification(payload, {
    authenticate: async (npm, password) => {
      assert.equal(npm, payload.npm);
      assert.equal(password, payload.password);
      order.push('verified');
      return 'profile-1';
    },
    detach: async (token, userId) => {
      assert.equal(token, payload.token);
      assert.equal(userId, 'profile-1');
      order.push('detached');
    },
    save: async (row) => {
      assert.equal(row.user_id, 'profile-1');
      assert.equal(row.token, payload.token);
      order.push('saved');
    }
  });
  assert.deepEqual(order, ['verified', 'detached', 'saved']);
  assert.equal(result.active, true);
});

test('storage failure never reports success', async () => {
  await assert.rejects(registerNotification(payload, {
    authenticate: async () => 'profile-1',
    detach: async () => {},
    save: async () => { throw new Error('database unavailable'); }
  }), /database unavailable/);
});
