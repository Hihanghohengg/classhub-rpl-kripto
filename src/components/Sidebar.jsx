import React from 'react';
import {
  BookOpenCheck,
  CalendarDays,
  CheckSquare,
  GraduationCap,
  Home,
  Megaphone,
  RotateCw,
  Settings,
  Users,
  UserRoundCheck
} from 'lucide-react';

const menuGroups = [
  { label: 'Harian', items: [
    { key: 'dashboard', label: 'Beranda', icon: Home },
    { key: 'tasks', label: 'Tugas', icon: CheckSquare },
    { key: 'calendar', label: 'Kalender', icon: CalendarDays },
    { key: 'announcements', label: 'Pengumuman', icon: Megaphone },
    { key: 'courses', label: 'Mata Kuliah', icon: GraduationCap }
  ] },
  { label: 'Kelas', items: [
    { key: 'groups', label: 'Kelompok', icon: Users },
    { key: 'practice', label: 'Latihan Soal', icon: BookOpenCheck },
    { key: 'members', label: 'Anggota', icon: UserRoundCheck },
    { key: 'spin', label: 'Spin', icon: RotateCw }
  ] }
];

export default function Sidebar({ active, setActive, mobile = false }) {
  return (
    <aside
      className={`h-full shrink-0 border-r border-slate-200 bg-white px-3 py-4 dark:border-slate-800 dark:bg-slate-900 ${
        mobile ? 'flex flex-col' : 'hidden lg:flex lg:flex-col'
      } ${mobile ? 'w-full' : 'w-[232px]'}`}
    >
      <div className="mb-5 rounded-2xl bg-blue-900 px-4 py-4 text-white dark:bg-blue-800">
        <div className="flex items-center gap-3">
          <img
            src="/assets/logo.png"
            alt="Logo ClassHub"
            className="h-9 w-9 shrink-0 object-contain"
          />

          <div className="min-w-0">
            <div className="truncate text-lg font-bold leading-none">
              ClassHub
            </div>
            <div className="mt-1 text-xs font-semibold text-blue-100">
              RPL Kripto
            </div>
          </div>
        </div>
      </div>

      <nav className="flex-1 space-y-5 overflow-y-auto pr-1" aria-label="Navigasi utama">
        {menuGroups.map((group) => (
          <div key={group.label}>
            <p className="mb-2 px-3 text-[11px] font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400">{group.label}</p>
            <div className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = active === item.key;
                return (
                  <button key={item.key} type="button" onClick={() => setActive(item.key)} aria-current={isActive ? 'page' : undefined}
                    className={`flex min-h-11 w-full items-center gap-3 rounded-xl border-l-[3px] px-3 text-sm font-semibold transition ${isActive
                      ? 'border-blue-700 bg-blue-50 text-blue-900 dark:border-blue-400 dark:bg-blue-950 dark:text-blue-100'
                      : 'border-transparent text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'}`}>
                    <Icon size={18} />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <button
        type="button"
        onClick={() => setActive('settings')}
        aria-current={active === 'settings' ? 'page' : undefined}
        className={`mt-3 flex min-h-11 w-full items-center gap-3 rounded-xl border-l-[3px] px-3 text-sm font-semibold transition ${
          active === 'settings'
            ? 'border-blue-700 bg-blue-50 text-blue-900 dark:border-blue-400 dark:bg-blue-950 dark:text-blue-100'
            : 'border-transparent text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
        }`}
      >
        <Settings size={18} />
        <span>Pengaturan</span>
      </button>
    </aside>
  );
}
