import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import Header from '../components/Header.jsx';
import Sidebar from '../components/Sidebar.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useAppRoute } from '../hooks/useAppRoute.js';

const pageMap = {
  dashboard: lazy(() => import('./DashboardPage.jsx')),
  calendar: lazy(() => import('./CalendarPage.jsx')),
  courses: lazy(() => import('./CoursesPage.jsx')),
  tasks: lazy(() => import('./TasksPage.jsx')),
  practice: lazy(() => import('./PracticePage.jsx')),
  groups: lazy(() => import('./GroupsPage.jsx')),
  announcements: lazy(() => import('./AnnouncementsPage.jsx')),
  members: lazy(() => import('./MembersPage.jsx')),
  spin: lazy(() => import('./SpinPage.jsx')),
  settings: lazy(() => import('./SettingsPage.jsx'))
};

function applyAppearance(profile) {
  const root = document.documentElement;
  const theme = profile?.theme_preference || 'light';
  const fontSize = profile?.font_size_preference || 'normal';
  const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;

  const shouldUseDark = theme === 'dark' || (theme === 'system' && prefersDark);

  root.classList.toggle('dark', shouldUseDark);
  root.classList.toggle('light', !shouldUseDark);
  root.dataset.fontSize = fontSize;
}

export default function DashboardShell() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarMode, setSidebarMode] = useState(() => {
    try {
      const saved = localStorage.getItem('classhub_sidebar_mode');
      return ['expanded', 'compact', 'hidden'].includes(saved) ? saved : 'expanded';
    } catch { return 'expanded'; }
  });
  const mobilePanelRef = useRef(null);
  const menuTriggerRef = useRef(null);
  const { profile } = useAuth();
  const { route, navigateTo } = useAppRoute();
  const active = route.page;

  const Page = pageMap[active] || pageMap.dashboard;

  const updateSidebar = (mode) => {
    setSidebarMode(mode);
    try { localStorage.setItem('classhub_sidebar_mode', mode); } catch { /* storage can be unavailable */ }
  };

  useEffect(() => {
    if (!mobileOpen) return undefined;

    menuTriggerRef.current = document.activeElement;
    mobilePanelRef.current?.querySelector('button')?.focus();
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setMobileOpen(false);
      if (event.key !== 'Tab') return;
      const controls = [...mobilePanelRef.current.querySelectorAll('button:not(:disabled), a[href]')];
      if (!controls.length) return;
      if (event.shiftKey && document.activeElement === controls[0]) {
        event.preventDefault();
        controls.at(-1).focus();
      } else if (!event.shiftKey && document.activeElement === controls.at(-1)) {
        event.preventDefault();
        controls[0].focus();
      }
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('keydown', closeOnEscape);
      menuTriggerRef.current?.focus?.();
    };
  }, [mobileOpen]);

  useEffect(() => {
    applyAppearance(profile);
  }, [profile?.theme_preference, profile?.font_size_preference]);

  useEffect(() => {
    const media = window.matchMedia?.('(prefers-color-scheme: dark)');

    if (!media) return undefined;

    const handleChange = () => {
      if (profile?.theme_preference === 'system') {
        applyAppearance(profile);
      }
    };

    media.addEventListener('change', handleChange);

    return () => {
      media.removeEventListener('change', handleChange);
    };
  }, [profile]);

  return (
    <div className="flex h-dvh overflow-hidden bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-50">
      {sidebarMode !== 'hidden' && <Sidebar active={active} setActive={navigateTo} compact={sidebarMode === 'compact'} onCompact={() => updateSidebar(sidebarMode === 'compact' ? 'expanded' : 'compact')} onHide={() => updateSidebar('hidden')} />}

      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            type="button"
            aria-label="Tutup menu"
            className="absolute inset-0 w-full bg-slate-950/40"
            onClick={() => setMobileOpen(false)}
          />
          <div
            id="mobile-navigation"
            ref={mobilePanelRef}
            role="dialog"
            aria-modal="true"
            aria-label="Menu navigasi"
            className="relative h-full w-72 max-w-[85vw] bg-white shadow-xl dark:bg-slate-900"
          >
            <Sidebar
              mobile
              active={active}
              onClose={() => setMobileOpen(false)}
              setActive={(key) => {
                navigateTo(key);
                setMobileOpen(false);
              }}
            />
          </div>
        </div>
      )}

      <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <Header setMobileOpen={setMobileOpen} mobileOpen={mobileOpen} navigateTo={navigateTo} active={active} sidebarHidden={sidebarMode === 'hidden'} onShowSidebar={() => updateSidebar('expanded')} />

        <div className="min-h-0 flex-1 overflow-hidden">
          <Suspense fallback={<div role="status" className="p-6 text-sm text-slate-500 dark:text-slate-400">Memuat halaman...</div>}>
            <Page route={route} navigateTo={navigateTo} />
          </Suspense>
        </div>
      </main>

    </div>
  );
}
