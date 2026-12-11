import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp
} from 'lucide-react';
import { supabase } from '../lib/supabase.js';
import {
  dayKeyFromDate,
  formatDateOnlyID,
  shortTime,
  toISODate
} from '../utils/date.js';
import WeeklyCalendar from '../components/WeeklyCalendar.jsx';
import Modal from '../components/Modal.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import RetryNotice from '../components/RetryNotice.jsx';
import LoadingState from '../components/LoadingState.jsx';

function getShiftedWeekDays(offset = 0) {
  const base = new Date();
  base.setDate(base.getDate() + offset * 7);

  const day = base.getDay();
  const mondayOffset = day === 0 ? -6 : 1 - day;

  const monday = new Date(base);
  monday.setDate(base.getDate() + mondayOffset);

  const keys = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'];

  return keys.map((key, index) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + index);

    return {
      key,
      iso: toISODate(d)
    };
  });
}

function formatScheduleTime(item) {
  const start = shortTime(item?.start_time);
  const end = shortTime(item?.end_time);
  const sks = item?.sks ? ` (${item.sks} SKS)` : '';

  if (!start && !end) return `-${sks}`;

  return `${start}–${end}${sks}`;
}

function hasValidNote(value) {
  if (!value) return false;

  const text = String(value).trim();

  return text !== '' && text !== '-';
}

function parseDateOnly(value) {
  if (!value) return null;

  if (value instanceof Date) {
    return new Date(value.getFullYear(), value.getMonth(), value.getDate());
  }

  const raw = String(value).trim();

  const isoMatch = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);

  if (isoMatch) {
    const [, year, month, day] = isoMatch;
    return new Date(Number(year), Number(month) - 1, Number(day));
  }

  const idMatch = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);

  if (idMatch) {
    const [, day, month, year] = idMatch;
    return new Date(Number(year), Number(month) - 1, Number(day));
  }

  const fallback = new Date(raw);

  if (Number.isNaN(fallback.getTime())) return null;

  return new Date(
    fallback.getFullYear(),
    fallback.getMonth(),
    fallback.getDate()
  );
}

function startOfDay(value) {
  const d = parseDateOnly(value);

  if (!d) return null;

  d.setHours(0, 0, 0, 0);

  return d;
}

function getDayDiffFromToday(value) {
  const today = startOfDay(new Date());
  const target = startOfDay(value);

  if (!today || !target) return null;

  return Math.round((target - today) / (1000 * 60 * 60 * 24));
}

function getSortedDeadlineTasks(tasks, getStatusByTaskId) {
  return tasks
    .filter((task) => task.deadline)
    .filter((task) => getStatusByTaskId(task.id) !== 'done')
    .sort((a, b) => {
      const diffA = getDayDiffFromToday(a.deadline);
      const diffB = getDayDiffFromToday(b.deadline);

      if (diffA === null && diffB === null) return 0;
      if (diffA === null) return 1;
      if (diffB === null) return -1;

      return diffA - diffB;
    });
}

function getDeadlineTone(deadline) {
  const diff = getDayDiffFromToday(deadline);

  if (diff === null) return 'neutral';
  if (diff < 0) return 'danger';
  if (diff === 0) return 'danger';
  if (diff <= 3) return 'warning';

  return 'neutral';
}

function getDeadlineLabel(deadline) {
  const diff = getDayDiffFromToday(deadline);

  if (diff === null) return '-';
  if (diff < 0) return `Lewat ${Math.abs(diff)} hari`;
  if (diff === 0) return 'Hari ini';
  if (diff === 1) return 'Besok';

  return `${diff} hari lagi`;
}

export default function DashboardPage({ navigateTo }) {
  const { profile } = useAuth();
  const [expanded, setExpanded] = useState(false);
  const [weekOffset, setWeekOffset] = useState(0);

  const [weekly, setWeekly] = useState([]);
  const [events, setEvents] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [progress, setProgress] = useState([]);
  const [weekTasks, setWeekTasks] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [profiles, setProfiles] = useState([]);

  const [selected, setSelected] = useState(null);
  const [loadError, setLoadError] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  const days = useMemo(() => getShiftedWeekDays(weekOffset), [weekOffset]);
  const today = toISODate(new Date());

  const load = async () => {
    setIsLoading(true);
    const [
      schedulesRes,
      eventsRes,
      taskRes,
      progressRes,
      annRes,
      profileRes
    ] = await Promise.all([
        supabase
          .from('weekly_schedules')
          .select(`
            *,
            courses(name, lecturer, sks),
            start_slot:time_slots!weekly_schedules_start_slot_id_fkey(*),
            end_slot:time_slots!weekly_schedules_end_slot_id_fkey(*)
          `)
          .eq('is_active', true),

        supabase
          .from('calendar_events')
          .select(`
            *,
            courses(name, lecturer, sks),
            profiles(nickname),
            start_slot:time_slots!calendar_events_start_slot_id_fkey(*),
            end_slot:time_slots!calendar_events_end_slot_id_fkey(*)
          `)
          .gte('event_date', days[0].iso)
          .lte('event_date', days[4].iso)
          .order('event_date', { ascending: true }),

        supabase
          .from('assignments')
          .select('*, courses(name), profiles(nickname)')
          .order('deadline', { ascending: true }),

        supabase
          .from('assignment_progress')
          .select('*'),

        supabase
          .from('announcements')
          .select('*, profiles(nickname)')
          .order('created_at', { ascending: false })
          .limit(8),

        supabase
          .from('profiles')
          .select('full_name,nickname,birth_date')
      ]);

    setLoadError([schedulesRes, eventsRes, taskRes, progressRes, annRes, profileRes].some((result) => result.error));

    setWeekly(
      (schedulesRes.data || []).map((item) => ({
        ...item,
        course_name: item.courses?.name,
        lecturer: item.courses?.lecturer,
        sks: item.courses?.sks,
        start_time: item.start_slot?.start_time,
        end_time: item.end_slot?.end_time,
        source: 'weekly',
        event_type: 'regular'
      }))
    );

    setEvents(
      (eventsRes.data || []).map((item) => ({
        ...item,
        course_name: item.courses?.name,
        lecturer: item.courses?.lecturer,
        sks: item.courses?.sks,
        start_time: item.start_slot?.start_time || item.custom_start_time,
        end_time: item.end_slot?.end_time || item.custom_end_time,
        source: 'event'
      }))
    );

    setTasks(taskRes.data || []);
    setProgress(progressRes.data || []);

    setWeekTasks(
      (taskRes.data || []).filter((item) => item.deadline?.slice(0, 10) >= days[0].iso && item.deadline?.slice(0, 10) <= days[4].iso).map((item) => ({
        ...item,
        source: 'assignment',
        title: item.title,
        course_name: item.courses?.name,
        event_date: item.deadline?.slice(0, 10),
        deadlineLabel: `Tenggat ${formatDateOnlyID(item.deadline)}`
      }))
    );

    setAnnouncements(annRes.data || []);
    setProfiles(profileRes.data || []);
    setIsLoading(false);
  };

  useEffect(() => {
    load();
  }, [weekOffset]);

  const itemsByDay = useMemo(() => {
    const map = Object.fromEntries(days.map((day) => [day.key, []]));

    weekly.forEach((item) => {
      if (map[item.day_of_week]) map[item.day_of_week].push(item);
    });

    events.forEach((item) => {
      const key = dayKeyFromDate(item.event_date);
      if (map[key]) map[key].push(item);
    });

    weekTasks.forEach((item) => {
      const key = dayKeyFromDate(item.event_date);
      if (map[key]) map[key].push(item);
    });

    Object.values(map).forEach((arr) => {
      arr.sort((a, b) => {
        if (a.source === 'assignment' && b.source !== 'assignment') return 1;
        if (a.source !== 'assignment' && b.source === 'assignment') return -1;

        return String(a.start_time || a.deadline || '').localeCompare(
          String(b.start_time || b.deadline || '')
        );
      });
    });

    return map;
  }, [weekly, events, weekTasks, days]);

  const myProgressByTask = useMemo(() => {
    const map = {};

    progress.forEach((item) => {
      if (item.user_id === profile?.id) {
        map[item.assignment_id] = item.status;
      }
    });

    return map;
  }, [progress, profile?.id]);

  const getMyStatus = (taskId) => {
    return myProgressByTask[taskId] || 'not_started';
  };

  const todayTasks = tasks.filter(
    (item) =>
      item.deadline?.slice(0, 10) === today && getMyStatus(item.id) !== 'done'
  );

  const todayEvents = events.filter((item) => item.event_date === today);
  const deadlineTasks = getSortedDeadlineTasks(tasks, getMyStatus);

  const birthdays = profiles.filter((profile) => {
    if (!profile.birth_date) return false;

    const birth = parseDateOnly(profile.birth_date);
    const now = new Date();

    if (!birth) return false;

    return birth.getDate() === now.getDate() && birth.getMonth() === now.getMonth();
  });

  const openItem = (item) => {
    if (item.source === 'assignment') navigateTo('tasks', item.id);
    else if (item.source === 'announcement') navigateTo('announcements', item.id);
    else if (item.source === 'event') navigateTo('calendar', item.id);
    else setSelected(item);
  };

  if (isLoading) return <LoadingState label="Memuat beranda kelas..." />;

  return (
    <div className="dashboard-page h-full overflow-y-auto p-4 sm:p-6">
      <div className="mx-auto max-w-7xl space-y-6 pb-8">
        <header className="flex flex-wrap items-end justify-between gap-3 pt-1 sm:pt-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-700 dark:text-blue-300">Ruang kelasmu</p>
            <h2 className="mt-1 text-2xl font-bold text-slate-950 dark:text-white sm:text-3xl">Halo, {profile?.nickname || 'Teman'}.</h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Jadwal dan prioritasmu hari ini.</p>
          </div>
          <p className="dashboard-date rounded-full px-3 py-2 text-xs font-semibold sm:text-sm">{new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
        </header>

        {loadError && <RetryNotice onRetry={load} />}

        <section className="grid gap-4 lg:grid-cols-[minmax(0,1.45fr)_minmax(300px,1fr)]" aria-label="Prioritas hari ini">
          <div className="dashboard-priority p-5 text-white sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-blue-100">Prioritas berikutnya</p>
                <h3 className="mt-2 max-w-xl text-xl font-bold leading-snug text-white sm:text-2xl">{deadlineTasks.length ? `${deadlineTasks.length} tugas perlu perhatian` : 'Semua tugas sudah tertangani'}</h3>
              </div>
              <button type="button" onClick={() => navigateTo('tasks')} className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 self-start rounded-xl bg-white/95 px-4 py-2 text-sm font-semibold text-blue-900 transition hover:bg-white hover:shadow-md sm:self-auto">
                Lihat tugas <ArrowRight size={16} />
              </button>
            </div>
            <div className="mt-5 space-y-2">
              {deadlineTasks.length ? deadlineTasks.slice(0, 3).map((task) => (
                <button key={task.id} type="button" onClick={() => navigateTo('tasks', task.id)} className="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl border border-white/15 bg-white/10 px-3 py-3 text-left transition hover:bg-white/20">
                  <span className="min-w-0 truncate text-sm font-medium">{task.title}</span>
                  <span className="shrink-0 text-xs font-semibold text-blue-100">{getDeadlineLabel(task.deadline)}</span>
                </button>
              )) : <p className="text-sm text-blue-100">Belum ada tenggat aktif minggu ini.</p>}
            </div>
          </div>
          <div className="dashboard-surface flex flex-col p-5 sm:p-6">
            <div className="flex items-center gap-3"><span className="dashboard-icon grid h-10 w-10 place-items-center rounded-xl"><CalendarDays size={19} /></span><h3 className="text-base font-bold">Hari ini</h3></div>
            <div className="mt-5 grid grid-cols-3 gap-2" aria-label="Ringkasan hari ini">
              <div className="dashboard-metric"><strong>{todayTasks.length}</strong><span>Tenggat</span></div>
              <div className="dashboard-metric"><strong>{todayEvents.length}</strong><span>Jadwal</span></div>
              <div className="dashboard-metric"><strong>{birthdays.length}</strong><span>Ulang tahun</span></div>
            </div>
            <div className="mt-auto flex flex-wrap items-center gap-x-5 gap-y-1 pt-5">
              <button type="button" onClick={() => navigateTo('calendar')} className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-blue-700 hover:underline dark:text-blue-300">Buka kalender <ArrowRight size={16} /></button>
              <button type="button" onClick={() => setExpanded(!expanded)} aria-expanded={expanded} aria-controls="today-details" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-blue-700 dark:text-slate-300 dark:hover:text-blue-300">
                {expanded ? 'Tutup rincian' : 'Lihat rincian'} {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
              </button>
            </div>
          </div>
          {expanded && (
            <div id="today-details" className="dashboard-surface p-4 lg:col-span-2" role="region" aria-label="Rincian hari ini">
              <div className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
                <InfoBlock
                  title="Tenggat"
                  items={todayTasks.map(
                    (task) => `${task.title} (${task.courses?.name || '-'})`
                  )}
                  empty="Tidak ada deadline hari ini"
                />

                <InfoBlock
                  title="Jadwal khusus"
                  items={todayEvents.map(
                    (event) =>
                      `${event.course_name || event.title} ${shortTime(
                        event.start_time
                      )}–${shortTime(event.end_time)}`
                  )}
                  empty="Tidak ada jadwal khusus"
                />

                <InfoBlock
                  title="Pengumuman"
                  items={announcements
                    .slice(0, 2)
                    .map(
                      (item) =>
                        `${item.profiles?.nickname || 'Anggota'}: ${item.content}`
                    )}
                  empty="Belum ada pengumuman"
                />

                <InfoBlock
                  title="Ulang tahun"
                  items={birthdays.map((item) => item.nickname || item.full_name)}
                  empty="Tidak ada ulang tahun"
                />
              </div>
            </div>
          )}
        </section>

        <section>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Kalender minggu ini
            </h2>

            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Minggu sebelumnya"
                onClick={() => setWeekOffset((value) => value - 1)}
                className="dashboard-control grid h-11 w-11 place-items-center"
              >
                <ChevronLeft size={16} />
              </button>

              <button
                type="button"
                aria-label="Minggu berikutnya"
                onClick={() => setWeekOffset(0)}
                className="dashboard-control min-h-11 px-3 text-xs font-semibold"
              >
                Minggu Ini
              </button>

              <button
                type="button"
                onClick={() => setWeekOffset((value) => value + 1)}
                className="dashboard-control grid h-11 w-11 place-items-center"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>

          <div className="mt-3 xl:h-[480px]">
            <WeeklyCalendar
              days={days}
              itemsByDay={itemsByDay}
              onSelect={openItem}
            />
          </div>
        </section>

        <section className="grid gap-4 md:grid-cols-2">
          <DashboardMiniCard title="Tenggat mendatang" onMore={() => navigateTo('tasks')}>
            {deadlineTasks.length > 0 ? (
              <div className="space-y-2">
                {deadlineTasks.slice(0, 5).map((task) => (
                  <DeadlineTaskItem
                    key={task.id}
                    task={task}
                    onSelect={openItem}
                  />
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Tidak ada tugas aktif.
              </p>
            )}
          </DashboardMiniCard>

          <DashboardMiniCard title="Pengumuman terbaru" onMore={() => navigateTo('announcements')}>
            {announcements.length > 0 ? (
              announcements.slice(0, 3).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => openItem({ ...item, source: 'announcement' })}
                  className="w-full rounded-xl border border-slate-100 bg-white px-3 py-2 text-left transition hover:border-blue-200 hover:bg-blue-50/60 dark:border-slate-800 dark:bg-slate-950 dark:hover:border-blue-800 dark:hover:bg-slate-800"
                >
                  <p className="line-clamp-2 text-sm text-slate-700 dark:text-slate-300">
                    <b className="font-semibold text-slate-900 dark:text-white">
                      {item.profiles?.nickname || 'Anggota'}:
                    </b>{' '}
                    {item.content}
                  </p>

                  <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
                    {item.created_at
                      ? new Date(item.created_at).toLocaleString('id-ID')
                      : '-'}
                  </p>
                </button>
              ))
            ) : (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Belum ada pengumuman.
              </p>
            )}
          </DashboardMiniCard>
        </section>
      </div>

      <Modal open={!!selected} onClose={() => setSelected(null)} title="Detail jadwal">
        {selected && (
          <div className="space-y-4 text-sm text-slate-700 dark:text-slate-200">
            <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-950">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Mata kuliah</p>
              <p className="mt-1 text-base font-bold text-slate-900 dark:text-white">{selected.course_name || selected.title || '-'}</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <InfoBlock title="Waktu" items={[formatScheduleTime(selected)]} />
              <InfoBlock title="Dosen" items={[selected.lecturer || selected.courses?.lecturer || '-']} />
            </div>
            {hasValidNote(selected.notes) && <p className="whitespace-pre-wrap rounded-xl bg-slate-50 p-4 dark:bg-slate-950">{selected.notes}</p>}
          </div>
        )}
      </Modal>
    </div>
  );
}

function InfoBlock({ title, items, empty }) {
  return (
    <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-950">
      <p className="font-semibold text-slate-900 dark:text-white">{title}</p>

      <ul className="mt-1 space-y-1 text-slate-500 dark:text-slate-400">
        {items.length ? (
          items.map((item, index) => (
            <li key={index} className="line-clamp-1">
              - {item}
            </li>
          ))
        ) : (
          <li>{empty}</li>
        )}
      </ul>
    </div>
  );
}

function DashboardMiniCard({ title, children, onMore }) {
  return (
    <div className="dashboard-surface flex min-h-0 flex-col p-4 sm:p-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="text-base font-bold text-slate-900 dark:text-white">{title}</h3>
        <button type="button" onClick={onMore} className="min-h-11 shrink-0 text-sm font-semibold text-blue-700 hover:underline dark:text-blue-300">Lihat semua</button>
      </div>

      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
        {children}
      </div>
    </div>
  );
}

function DeadlineTaskItem({ task, onSelect }) {
  const tone = getDeadlineTone(task.deadline);

  const badgeClass = {
    danger:
      'bg-red-50 text-red-700 ring-1 ring-red-100 dark:bg-red-950 dark:text-red-200 dark:ring-red-900',
    warning:
      'bg-amber-50 text-amber-700 ring-1 ring-amber-100 dark:bg-amber-950 dark:text-amber-200 dark:ring-amber-900',
    neutral:
      'bg-slate-100 text-slate-600 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700'
  };

  return (
    <button
      type="button"
      onClick={() => onSelect({ ...task, source: 'assignment' })}
      className="group w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-left transition hover:border-blue-200 hover:bg-blue-50/60 hover:shadow-sm dark:border-slate-800 dark:bg-slate-950 dark:hover:border-blue-800 dark:hover:bg-slate-800"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-slate-900 transition group-hover:text-blue-700 dark:text-slate-100 dark:group-hover:text-blue-300">
            {task.title || '-'}
          </p>

          <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
            {task.courses?.name || task.course_name || '-'} •{' '}
            {formatDateOnlyID(task.deadline)}
          </p>
        </div>

        <span
          className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
            badgeClass[tone] || badgeClass.neutral
          }`}
        >
          {getDeadlineLabel(task.deadline)}
        </span>
      </div>
    </button>
  );
}
