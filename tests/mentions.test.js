import test from 'node:test';
import assert from 'node:assert/strict';
import { insertMention, mentionAtCursor, mentionOptions, resolveMentionIds } from '../src/utils/mentions.js';

const roster = mentionOptions([
  { id: 'a', nickname: 'Obed', full_name: 'Yohanes Obed', npm: '1234567890' },
  { id: 'b', nickname: 'Nala', full_name: 'Nala Putri', npm: '0987654321' },
  { id: 'c', nickname: 'Obed', full_name: 'Obed Lain', npm: '1111111111' }
]);

test('suggestion handles are stable and disambiguate duplicate nicknames', () => {
  assert.deepEqual(roster.map((member) => member.handle), [
    'obed_1234567890', 'nala', 'obed_1111111111'
  ]);
});

test('mention insertion respects caret and keeps text after it', () => {
  const content = 'Halo @na, besok ya';
  const cursor = 'Halo @na'.length;
  const active = mentionAtCursor(content, cursor);
  assert.deepEqual(active, { start: 5, query: 'na' });
  assert.deepEqual(insertMention(content, cursor, active, 'nala'), {
    content: 'Halo @nala, besok ya', token: '@nala', cursor: 10
  });
  assert.equal(mentionAtCursor('email@example.com', 17), null);
});

test('recipient resolution ignores partial handles and repeated mentions', () => {
  assert.deepEqual(resolveMentionIds('Hai @nala dan @obed_1234567890, @nala!', roster), ['b', 'a']);
  assert.deepEqual(resolveMentionIds('Jangan kirim ke @nala_bukan', roster), []);
  assert.deepEqual(resolveMentionIds('Link https://contoh.test/@nala', roster), []);
});
