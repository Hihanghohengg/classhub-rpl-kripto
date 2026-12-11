const slug = (value) => String(value || '').trim().toLocaleLowerCase('id-ID')
  .replace(/\s+/gu, '_').replace(/[^\p{L}\p{N}_-]/gu, '').slice(0, 24);

export function mentionOptions(profiles) {
  const entries = profiles.map((profile) => ({
    id: profile.id,
    name: profile.nickname?.trim() || profile.full_name?.trim() || 'Anggota',
    fullName: profile.full_name?.trim() || '',
    npm: profile.npm || '',
    base: profile.username?.toLocaleLowerCase('en-US') || slug(profile.nickname || profile.full_name) || 'anggota'
  }));
  const counts = new Map();
  for (const entry of entries) counts.set(entry.base, (counts.get(entry.base) || 0) + 1);
  return entries.map(({ base, ...entry }) => ({
    ...entry,
    handle: counts.get(base) > 1 ? `${base}_${entry.npm}` : base
  }));
}

export function mentionAtCursor(content, cursor) {
  const before = content.slice(0, cursor);
  const match = /(?:^|[\s(])@([\p{L}\p{N}_-]{0,40})$/u.exec(before);
  if (!match) return null;
  return { start: before.length - match[1].length - 1, query: match[1].toLocaleLowerCase('id-ID') };
}

export function insertMention(content, cursor, activeMention, handle) {
  const token = `@${handle}`;
  const after = content.slice(cursor);
  const spacer = /^[,.;!?)]/u.test(after) ? '' : ' ';
  const next = `${content.slice(0, activeMention.start)}${token}${spacer}${after}`;
  return { content: next, token, cursor: activeMention.start + token.length + spacer.length };
}

export function resolveMentionIds(content, options) {
  const ids = new Set();
  const byHandle = new Map(options.map((option) => [option.handle, option.id]));
  for (const match of content.matchAll(/(?:^|[\s(])@([\p{L}\p{N}_-]{1,40})(?![\p{L}\p{N}_-])/gu)) {
    const id = byHandle.get(match[1].toLocaleLowerCase('id-ID'));
    if (id) ids.add(id);
  }
  return [...ids];
}
