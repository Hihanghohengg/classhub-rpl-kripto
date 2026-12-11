import React from 'react';
import {
  BookOpenCheck,
  CalendarDays,
  CheckSquare,
  GraduationCap,
  Home,
  Megaphone,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCw,
  Settings,
  Users,
  UserRoundCheck,
  X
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

export default function Sidebar({ active, setActive, mobile = false, compact = false, onCompact, onClose }) {
  const rail = compact && !mobile;
  return (
    <aside
      className={`app-sidebar h-full shrink-0 border-r py-4 ${rail ? 'px-2' : 'px-3'} ${
        mobile ? 'flex flex-col' : 'hidden lg:flex lg:flex-col'
      } ${mobile ? 'w-full' : rail ? 'w-[72px]' : 'w-[232px]'}`}
    >
      <div className={`app-brand mb-4 rounded-2xl text-white ${rail ? 'px-2 py-3' : 'px-3 py-3'}`}>
        <div className={`flex items-center ${rail ? 'justify-center' : 'gap-3'}`}>
          <span className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-xl bg-white/95">
            <img src="/assets/logo.png" alt="" className="h-10 w-10 scale-[2.5] object-contain" />
          </span>

          {!rail && <div className="min-w-0">
            <div className="truncate text-lg font-bold leading-none">
              ClassHub
            </div>
            <div className="mt-1 text-xs font-semibold text-blue-100">
              RPL Kripto
            </div>
          </div>}
        </div>
      </div>

      {(mobile || onCompact) && <div className="mb-3 flex justify-end border-b border-slate-200 pb-2 dark:border-slate-800">
        {mobile ? <button type="button" onClick={onClose} aria-label="Tutup navigasi" className="grid h-11 w-11 place-items-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"><X size={19} /></button> :
          <button type="button" onClick={onCompact} title={rail ? 'Perluas sidebar' : 'Ringkas sidebar'} aria-label={rail ? 'Perluas sidebar' : 'Ringkas sidebar'} aria-pressed={rail} className="grid h-11 w-11 place-items-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800">{rail ? <PanelLeftOpen size={19} /> : <PanelLeftClose size={19} />}</button>}
      </div>}

      <nav className={`flex-1 space-y-5 overflow-y-auto ${rail ? '' : 'pr-1'}`} aria-label="Navigasi utama">
        {menuGroups.map((group) => (
          <div key={group.label}>
            {rail ? <div className="mb-2 border-t border-slate-200 dark:border-slate-800" aria-hidden="true" /> : <p className="mb-2 px-3 text-[11px] font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400">{group.label}</p>}
            <div className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = active === item.key;
                return (
                  <button key={item.key} type="button" onClick={() => setActive(item.key)} aria-current={isActive ? 'page' : undefined} aria-label={rail ? item.label : undefined} title={rail ? item.label : undefined}
                    className={`flex min-h-11 w-full items-center gap-3 rounded-xl border-l-[3px] text-sm font-semibold transition ${rail ? 'justify-center px-1' : 'px-3'} ${isActive ? 'app-nav-active' : 'app-nav-idle'}`}>
                    <Icon size={18} />
                    {!rail && <span className="truncate">{item.label}</span>}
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
        aria-label={rail ? 'Pengaturan' : undefined}
        title={rail ? 'Pengaturan' : undefined}
        className={`mt-3 flex min-h-11 w-full items-center gap-3 rounded-xl border-l-[3px] text-sm font-semibold transition ${rail ? 'justify-center px-1' : 'px-3'} ${active === 'settings' ? 'app-nav-active' : 'app-nav-idle'}`}
      >
        <Settings size={18} />
        {!rail && <span>Pengaturan</span>}
      </button>
    </aside>
  );
}
