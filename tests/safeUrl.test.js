import assert from 'node:assert/strict';
import test from 'node:test';
import { safeExternalUrl } from '../src/utils/safeUrl.js';

test('allows only absolute web links supplied by members', () => {
  assert.equal(safeExternalUrl(' https://example.com/materi?q=1 '), 'https://example.com/materi?q=1');
  assert.equal(safeExternalUrl('http://example.com/'), 'http://example.com/');
  for (const value of ['javascript:alert(1)', 'data:text/html,hello', 'file:///etc/passwd', '/relative', '//example.com', 'https://example.com\njavascript:alert(1)', null]) {
    assert.equal(safeExternalUrl(value), null, String(value));
  }
});
