import React from 'react';

export default function RetryNotice({ message = 'Data belum berhasil dimuat. Periksa koneksi lalu coba lagi.', onRetry }) {
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-100">
      <p>{message}</p>
      <button type="button" onClick={onRetry} className="min-h-10 rounded-lg border border-amber-400 px-3 font-semibold hover:bg-amber-100 dark:border-amber-700 dark:hover:bg-amber-900">Coba lagi</button>
    </div>
  );
}
