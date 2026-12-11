import assert from 'node:assert/strict';
import test from 'node:test';
import { parseRoute, routeUrl } from '../src/utils/route.js';

test('direct notification links open the intended page and item', () => {
  for (const [page, key, id] of [
    ['tasks', 'assignment_id', 'task-42'],
    ['calendar', 'event_id', 'event-7'],
    ['announcements', 'announcement_id', 'a&b']
  ]) {
    const url = routeUrl(page, id);
    assert.ok(url.includes(`${key}=`));
    assert.deepEqual(parseRoute(new URL(url, 'https://classhub.example').search), { page, detailId: id });
  }
});

test('unknown pages and unrelated parameters cannot select hidden screens', () => {
  assert.deepEqual(parseRoute('?page=unknown&assignment_id=x'), { page: 'dashboard', detailId: null });
  assert.deepEqual(parseRoute('?page=tasks&event_id=x'), { page: 'tasks', detailId: null });
  assert.equal(routeUrl('dashboard'), '/');
});
