import { notify, confirmAction } from '../lib/feedback.js';
import React, { useEffect, useRef, useState } from 'react';
import { Pin, Send, Trash2 } from 'lucide-react';
import { supabase } from '../lib/supabase.js';
import { useAuth } from '../context/AuthContext.jsx';
import { sendPushNotification } from '../lib/push.js';
import { sendTelegramNotification } from '../lib/telegram.js';
import { safeExternalUrl } from '../utils/safeUrl.js';
import { mentionAtCursor, mentionOptions, insertMention, resolveMentionIds } from '../utils/mentions.js';
import RetryNotice from '../components/RetryNotice.jsx';
import LoadingState from '../components/LoadingState.jsx';

// Helper untuk parsing URL menjadi link dan mempertahankan baris baru
function renderContent(text) {
  const urlRegex = /(https?:\/\/[^\s]+)/g;
  const lines = text.split('\n');

  return lines.map((line, lineIndex) => (
    <React.Fragment key={lineIndex}>
      {line.split(urlRegex).map((part, index) => {
        const link = safeExternalUrl(part);
        if (link) {
          return (
            <a
              key={index}
              href={link}
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-600 underline break-all hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300"
            >
              {part}
            </a>
          );
        }

        return <React.Fragment key={index}>{part}</React.Fragment>;
      })}

      {lineIndex < lines.length - 1 && <br />}
    </React.Fragment>
  ));
}

export default function AnnouncementsPage({ route, navigateTo }) {
  const { profile, isAdmin, sessionPassword, setSessionPassword } = useAuth();
  const [items, setItems] = useState([]);
  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(false);
  const [sendError, setSendError] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const scrollRef = useRef(null);
  const composerRef = useRef(null);
  const [members, setMembers] = useState([]);
  const [passwordInput, setPasswordInput] = useState('');
  const [directoryError, setDirectoryError] = useState('');
  const [directoryLoading, setDirectoryLoading] = useState(false);
  const [activeMention, setActiveMention] = useState(null);
  const [activeOption, setActiveOption] = useState(0);

  const options = mentionOptions(members);
  const suggestions = activeMention ? options.filter((member) =>
    member.handle.includes(activeMention.query) ||
    member.fullName.toLocaleLowerCase('id-ID').includes(activeMention.query)
  ).slice(0, 6) : [];

  const updateMention = (text, cursor) => {
    setActiveMention(mentionAtCursor(text, cursor));
    setActiveOption(0);
  };

  const chooseMention = (member) => {
    if (!activeMention || !composerRef.current) return;
    const next = insertMention(content, composerRef.current.selectionStart, activeMention, member.handle);
    setContent(next.content);
    setActiveMention(null);
    requestAnimationFrame(() => {
      composerRef.current?.focus();
      composerRef.current?.setSelectionRange(next.cursor, next.cursor);
    });
  };

  const load = async () => {
    const { data, error } = await supabase
      .from('announcements')
      .select('*, profiles(nickname, full_name)')
      .order('is_pinned', { ascending: false })
      .order('created_at', { ascending: false });

    if (error) {
      setLoaded(true);
      setLoadError(true);
      return;
    }

    setLoadError(false);
    setItems(data || []);
    setLoaded(true);
  };

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if (!profile?.npm || !sessionPassword) { setMembers([]); return; }
    let active = true;
    setDirectoryLoading(true);
    supabase.functions.invoke('announcement-mentions', {
      body: { action: 'directory', npm: profile.npm, password: sessionPassword }
    }).then(async ({ data, error }) => {
      if (!active) return;
      if (error) {
        const detail = error.context instanceof Response
          ? await error.context.clone().json().catch(() => null) : null;
        setDirectoryError(detail?.error || 'Daftar anggota belum tersedia.');
        setMembers([]);
        setSessionPassword('');
      } else {
        setDirectoryError('');
        setMembers(data.members || []);
      }
    }).finally(() => { if (active) setDirectoryLoading(false); });
    return () => { active = false; };
  }, [profile?.npm, sessionPassword]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
  }, [items.length]);

  useEffect(() => {
    if (!route?.detailId || !loaded) return;
    document.getElementById(`announcement-${route.detailId}`)?.scrollIntoView({ block: 'center' });
  }, [route?.detailId, items, loaded]);

  const send = async (e) => {
    e.preventDefault();
    setSendError('');

    if (!content.trim() || !profile?.id) return;

    setLoading(true);

    const trimmedContent = content.trim();
    const mentioned = resolveMentionIds(trimmedContent, options);
    if (/(?:^|\s)@[A-Za-z0-9_]{2,32}/u.test(trimmedContent) && !members.length) {
      setLoading(false);
      setSendError('Aktifkan tag dengan password akun sebelum mengirim pengumuman ini.');
      return;
    }
    if (mentioned.length && (!sessionPassword || !members.length)) {
      setLoading(false);
      setSendError('Konfirmasi password akun untuk mengirim tag.');
      return;
    }
    if (mentioned.length > 5) {
      setLoading(false);
      setSendError('Maksimal lima anggota ditandai per pengumuman.');
      return;
    }

    const { data, error } = await supabase
      .from('announcements')
      .insert({
        content: trimmedContent,
        created_by: profile.id
      })
      .select('id')
      .single();

    if (error) {
      setLoading(false);
      setSendError(`Pengumuman belum terkirim: ${error.message}`);
      return;
    }

    await sendPushNotification({
      type: 'announcement_created',
      title: `Pengumuman baru dari ${profile?.nickname || 'Anggota'}`,
      body:
        trimmedContent.length > 120
          ? `${trimmedContent.slice(0, 120)}...`
          : trimmedContent,
      url: `/?page=announcements&announcement_id=${data?.id}`,
      excludeUserId: profile?.id
    });

    await sendTelegramNotification({
      title: `📢 Pengumuman baru dari ${profile?.nickname || 'Anggota'}`,
      body: trimmedContent,
      url: `${window.location.origin}/?page=announcements&announcement_id=${data?.id}`
    });

    if (mentioned.length) {
      const { error: mentionError } = await supabase.functions.invoke('announcement-mentions', {
        body: {
          action: 'dispatch', npm: profile.npm, password: sessionPassword,
          announcementId: data.id
        }
      });
      if (mentionError) {
        setSendError('Pengumuman terkirim, tetapi DM tag belum berhasil. Periksa status tautan penerima.');
      }
    }

    setLoading(false);
    setContent('');
    setActiveMention(null);
    notify('Pengumuman dikirim.', 'success');
    load();
  };

  const remove = async (item) => {
    if (!await confirmAction('Hapus pengumuman ini?')) return;

    const { error } = await supabase
      .from('announcements')
      .delete()
      .eq('id', item.id);

    if (error) notify(error.message);
    else { notify('Pengumuman dihapus.', 'success'); load(); }
  };

  const togglePin = async (item) => {
    const { error } = await supabase
      .from('announcements')
      .update({ is_pinned: !item.is_pinned })
      .eq('id', item.id);

    if (error) notify(error.message);
    else load();
  };

  return (
    <div className="app-bg flex h-full min-h-0 flex-col overflow-hidden p-4 sm:p-6">
      <div className="mb-4 flex shrink-0 items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Pengumuman Kelas
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Informasi penting dari anggota kelas, tersusun dari yang terbaru.
          </p>
        </div>
      </div>

      {loadError && <div className="mb-4"><RetryNotice onRetry={load} /></div>}

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-100 px-5 py-4 dark:border-slate-800">
          <p className="text-sm font-bold text-slate-900 dark:text-white">
            Papan Pengumuman
          </p>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Pesan terbaru tampil di atas. Pengumuman yang dipin akan selalu muncul lebih dahulu.
          </p>
        </div>

        <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto p-4">
          {loaded && !loadError && route?.detailId && !items.some((item) => String(item.id) === route.detailId) && (
            <p role="status" className="mb-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-200">Pengumuman pada tautan ini tidak ditemukan atau tidak bisa diakses.</p>
          )}
          {!loaded ? <LoadingState label="Memuat pengumuman..." /> : !loadError && items.length === 0 ? (
            <div className="grid h-full place-items-center">
              <div className="max-w-sm text-center">
                <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-200">
                  <Send size={20} />
                </div>
                <p className="text-sm font-bold text-slate-900 dark:text-white">
                  Belum ada pengumuman.
                </p>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  Tulis pengumuman pertama untuk kelas di kolom bawah.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {items.map((item) => {
                const canModify = isAdmin || item.created_by === profile?.id;

                return (
                  <div
                    key={item.id}
                    id={`announcement-${item.id}`}
                    className={`rounded-2xl border p-4 ${route?.detailId === String(item.id) ? 'ring-2 ring-blue-500 ring-offset-2 dark:ring-offset-slate-900' : ''} ${
                      item.is_pinned
                        ? 'border-blue-200 bg-blue-50 dark:border-blue-900 dark:bg-blue-950/40'
                        : 'border-slate-100 bg-slate-50 dark:border-slate-800 dark:bg-slate-950'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-bold text-slate-900 dark:text-white">
                            {item.profiles?.nickname || item.profiles?.full_name || 'Anggota'}
                          </p>

                          {item.is_pinned && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2 py-0.5 text-[11px] font-bold text-blue-700 dark:bg-blue-900 dark:text-blue-100">
                              <Pin size={11} /> Dipin
                            </span>
                          )}
                        </div>

                        {/* Implementasi renderContent */}
                        <div className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-slate-700 dark:text-slate-200">
                          {renderContent(item.content)}
                        </div>

                        <p className="mt-3 text-xs text-slate-400 dark:text-slate-500">
                          {new Date(item.created_at).toLocaleString('id-ID')}
                        </p>
                        <button type="button" onClick={() => navigateTo('announcements', item.id)} className="mt-2 text-xs font-semibold text-blue-700 hover:underline dark:text-blue-300">Buka pengumuman</button>
                      </div>

                      {canModify && (
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            onClick={() => togglePin(item)}
                            className="rounded-xl p-2 text-slate-500 hover:bg-white hover:text-blue-700 dark:hover:bg-slate-800 dark:hover:text-blue-300"
                            title={item.is_pinned ? 'Lepas pin' : 'Pin pengumuman'}
                            aria-label={item.is_pinned ? 'Lepas pin pengumuman' : 'Pin pengumuman'}
                          >
                            <Pin size={15} />
                          </button>

                          <button
                            onClick={() => remove(item)}
                            className="rounded-xl p-2 text-slate-500 hover:bg-white hover:text-red-600 dark:hover:bg-slate-800 dark:hover:text-red-300"
                            title="Hapus"
                            aria-label="Hapus pengumuman"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <form onSubmit={send} className="shrink-0 border-t border-slate-100 p-4 dark:border-slate-800">
          {!sessionPassword && (
            <div className="mb-3 flex flex-wrap items-end gap-2">
              <label className="min-w-[220px] flex-1 text-sm text-slate-700 dark:text-slate-200">
                Konfirmasi password ClassHub untuk menandai anggota
                <input type="password" autoComplete="current-password" className="input mt-1"
                  value={passwordInput} onChange={(event) => setPasswordInput(event.target.value)} />
              </label>
              <button type="button" className="btn-primary" disabled={!passwordInput || directoryLoading}
                onClick={() => { setDirectoryError(''); setSessionPassword(passwordInput); setPasswordInput(''); }}>
                {directoryLoading ? 'Memuat...' : 'Aktifkan tag'}
              </button>
            </div>
          )}
          {directoryError && <p role="alert" className="mb-2 text-sm text-red-600 dark:text-red-300">{directoryError}</p>}
          {sendError && <p role="alert" className="mb-3 rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">{sendError}</p>}
          <div className="relative flex items-end gap-3">
            <textarea
              ref={composerRef}
              aria-label="Tulis pengumuman"
              aria-autocomplete="list"
              aria-expanded={suggestions.length > 0}
              aria-controls="announcement-mention-options"
              aria-activedescendant={suggestions.length ? `mention-${suggestions[activeOption]?.id}` : undefined}
              rows={3}
              value={content}
              onChange={(e) => {
                setContent(e.target.value);
                updateMention(e.target.value, e.target.selectionStart);
              }}
              onClick={(e) => updateMention(content, e.currentTarget.selectionStart)}
              placeholder="Tulis pengumuman... Ketik @ untuk menandai anggota."
              className="min-h-[90px] flex-1 resize-none rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:focus:ring-blue-950"
              onKeyDown={(e) => {
                if (suggestions.length && e.key === 'ArrowDown') {
                  e.preventDefault();
                  setActiveOption((index) => (index + 1) % suggestions.length);
                } else if (suggestions.length && e.key === 'ArrowUp') {
                  e.preventDefault();
                  setActiveOption((index) => (index - 1 + suggestions.length) % suggestions.length);
                } else if (suggestions.length && e.key === 'Enter' && !e.ctrlKey) {
                  e.preventDefault();
                  chooseMention(suggestions[activeOption]);
                } else if (e.key === 'Escape') {
                  setActiveMention(null);
                }
                if (e.key === 'Enter' && e.ctrlKey) {
                  e.preventDefault();
                  e.currentTarget.form.requestSubmit();
                }
              }}
            />

            {suggestions.length > 0 && (
              <div id="announcement-mention-options" role="listbox" aria-label="Anggota yang bisa ditandai" className="absolute bottom-full left-0 z-20 mb-2 max-h-64 w-full max-w-sm overflow-y-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                {suggestions.map((member, index) => (
                  <button key={member.id} id={`mention-${member.id}`} role="option" aria-selected={index === activeOption} type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => chooseMention(member)} className={`flex min-h-11 w-full flex-col justify-center rounded-xl px-3 py-2 text-left text-sm transition ${index === activeOption ? 'bg-blue-50 text-blue-900 dark:bg-blue-950 dark:text-blue-100' : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'}`}>
                    <span className="font-semibold">{member.name} <span className="font-normal text-slate-500 dark:text-slate-400">@{member.handle}</span></span>
                    {member.fullName && member.fullName !== member.name && <span className="text-xs text-slate-500 dark:text-slate-400">{member.fullName}</span>}
                  </button>
                ))}
              </div>
            )}

            <button
              disabled={loading || !content.trim()}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-blue-800 px-5 text-sm font-bold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              <Send size={16} />
              Kirim
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
