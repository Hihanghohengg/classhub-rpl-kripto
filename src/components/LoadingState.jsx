import React from 'react';

export default function LoadingState({ label = 'Memuat data kelas...' }) {
  return (
    <div role="status" className="mx-auto max-w-7xl space-y-4 p-4" aria-label={label}>
      <p className="text-sm font-medium text-slate-600 dark:text-slate-300">{label}</p>
      <div aria-hidden="true" className="animate-pulse space-y-3">
        <div className="h-24 rounded-2xl bg-slate-200 dark:bg-slate-800" />
        <div className="h-44 rounded-2xl bg-slate-200 dark:bg-slate-800" />
      </div>
    </div>
  );
}
