import React, { useEffect, useState } from 'react';
import { CheckCircle2, CircleAlert, X } from 'lucide-react';
import Modal from './Modal.jsx';

let nextId = 0;

export default function FeedbackHost() {
  const [notices, setNotices] = useState([]);
  const [pending, setPending] = useState(null);

  useEffect(() => {
    const onNotice = (event) => {
      const id = ++nextId;
      setNotices((current) => [...current.slice(-2), { id, ...event.detail }]);
      window.setTimeout(() => setNotices((current) => current.filter((item) => item.id !== id)), 6000);
    };
    const onConfirm = (event) => setPending(event.detail);
    document.addEventListener('classhub:notice', onNotice);
    document.addEventListener('classhub:confirm', onConfirm);
    return () => {
      document.removeEventListener('classhub:notice', onNotice);
      document.removeEventListener('classhub:confirm', onConfirm);
    };
  }, []);

  const settle = (accepted) => {
    pending?.resolve(accepted);
    setPending(null);
  };

  return (
    <>
      <div className="pointer-events-none fixed bottom-4 right-4 z-[70] flex w-[min(26rem,calc(100vw-2rem))] flex-col gap-2" aria-live="polite">
        {notices.map((notice) => (
          <div key={notice.id} role={notice.type === 'error' ? 'alert' : 'status'} className={`pointer-events-auto flex items-start gap-3 rounded-xl border p-3 shadow-lg ${notice.type === 'error' ? 'border-red-200 bg-white text-red-800 dark:border-red-900 dark:bg-slate-900 dark:text-red-200' : 'border-green-200 bg-white text-green-800 dark:border-green-900 dark:bg-slate-900 dark:text-green-200'}`}>
            {notice.type === 'error' ? <CircleAlert size={19} className="mt-0.5 shrink-0" /> : <CheckCircle2 size={19} className="mt-0.5 shrink-0" />}
            <p className="flex-1 text-sm leading-6">{notice.message}</p>
            <button type="button" aria-label="Tutup pesan" onClick={() => setNotices((current) => current.filter((item) => item.id !== notice.id))} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"><X size={16} /></button>
          </div>
        ))}
      </div>
      <Modal open={!!pending} onClose={() => settle(false)} title={pending?.title || 'Konfirmasi tindakan'} maxWidth="max-w-md">
        <p className="text-sm leading-6 text-slate-700 dark:text-slate-200">{pending?.message}</p>
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" onClick={() => settle(false)} className="btn-secondary">Batal</button>
          <button type="button" onClick={() => settle(true)} className="btn-danger">Hapus</button>
        </div>
      </Modal>
    </>
  );
}
