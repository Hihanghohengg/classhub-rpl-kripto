export const pages = new Set([
  'dashboard', 'calendar', 'courses', 'tasks', 'practice', 'groups',
  'announcements', 'members', 'spin', 'settings'
]);

const detailKeys = {
  tasks: 'assignment_id',
  calendar: 'event_id',
  announcements: 'announcement_id'
};

export function parseRoute(search = '') {
  const params = new URLSearchParams(search);
  const requestedPage = params.get('page');
  const page = pages.has(requestedPage) ? requestedPage : 'dashboard';
  const detailKey = detailKeys[page];
  const detailId = detailKey ? params.get(detailKey) : null;

  return { page, detailId: detailId && detailId.length <= 128 ? detailId : null };
}

export function routeUrl(page, detailId = null) {
  const safePage = pages.has(page) ? page : 'dashboard';
  const params = new URLSearchParams();
  if (safePage !== 'dashboard') params.set('page', safePage);
  if (detailKeys[safePage] && detailId != null && String(detailId).length <= 128) {
    params.set(detailKeys[safePage], String(detailId));
  }
  return params.size ? `/?${params}` : '/';
}
