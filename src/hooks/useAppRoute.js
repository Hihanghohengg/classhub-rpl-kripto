import { useCallback, useEffect, useState } from 'react';
import { parseRoute, routeUrl } from '../utils/route.js';

export function useAppRoute() {
  const [route, setRoute] = useState(() => parseRoute(window.location.search));

  useEffect(() => {
    const sync = () => setRoute(parseRoute(window.location.search));
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);

  const navigateTo = useCallback((page, detailId = null, { replace = false } = {}) => {
    const url = routeUrl(page, detailId);
    if (`${window.location.pathname}${window.location.search}` !== url) {
      window.history[replace ? 'replaceState' : 'pushState']({}, '', url);
    }
    setRoute(parseRoute(window.location.search));
  }, []);

  return { route, navigateTo };
}
