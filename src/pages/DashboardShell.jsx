import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import Header from '../components/Header.jsx';
import Sidebar from '../components/Sidebar.jsx';
import Modal from '../components/Modal.jsx';
import { useAuth } from '../context/AuthContext.jsx';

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
  const [active, setActive] = useState('dashboard');
  const [mobileOpen, setMobileOpen] = useState(false);
  const mobilePanelRef = useRef(null);
  const menuTriggerRef = useRef(null);
  const { profile, showWelcome, setShowWelcome } = useAuth();

  const Page = pageMap[active] || pageMap.dashboard;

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
      <Sidebar active={active} setActive={setActive} />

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
              setActive={(key) => {
                setActive(key);
                setMobileOpen(false);
              }}
            />
          </div>
        </div>
      )}

      <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <Header setMobileOpen={setMobileOpen} mobileOpen={mobileOpen} setActive={setActive} />

        <div className="min-h-0 flex-1 overflow-hidden">
          <Suspense fallback={<div role="status" className="p-6 text-sm text-slate-500 dark:text-slate-400">Memuat halaman...</div>}>
            <Page />
          </Suspense>
        </div>
      </main>

      <Modal
        open={showWelcome}
        onClose={() => setShowWelcome(false)}
        title=""
        ariaLabel="Selamat datang"
        maxWidth="max-w-md"
        closeOnEscape={false}
      >
        <div className="py-7 text-center">
          <p className="text-xl font-bold text-slate-900 dark:text-white">
            Selamat datang, {profile?.nickname || 'Teman'}!
          </p>

          <p className="mx-auto mt-5 max-w-xs text-sm leading-6 text-slate-500 dark:text-slate-300">
            Semoga harimu produktif. Jangan lupa cek jadwal dan tugas hari ini, ya.
          </p>
        </div>
      </Modal>
    </div>
  );
}
