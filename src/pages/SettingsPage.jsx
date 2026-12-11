import React, { useEffect, useState } from 'react';
import { Bell, CheckCircle2, Loader2 } from 'lucide-react';
import { supabase } from '../lib/supabase.js';
import { requestNotificationToken } from '../lib/firebase.js';
import { useAuth } from '../context/AuthContext.jsx';
import { readAppearance, saveAppearance } from '../utils/appearance.js';
import { accountRecovery } from '../lib/accountRecovery.js';

export default function SettingsPage() {
  const { profile, refreshProfile } = useAuth();

  const [theme, setTheme] = useState(() => readAppearance({ theme: profile?.theme_preference, font: profile?.font_size_preference }, profile?.id).theme);
  const [font, setFont] = useState(() => readAppearance({ theme: profile?.theme_preference, font: profile?.font_size_preference }, profile?.id).font);
  const [fullName, setFullName] = useState('');
  const [nickname, setNickname] = useState('');
  const [birth, setBirth] = useState('');
  const [msg, setMsg] = useState('');
  const [saving, setSaving] = useState(false);

  const [notifLoading, setNotifLoading] = useState(false);
  const [notifActive, setNotifActive] = useState(false);
  const [notifMsg, setNotifMsg] = useState('');
  const [notifFormOpen, setNotifFormOpen] = useState(false);
  const [notifPassword, setNotifPassword] = useState('');
  const [linkPassword, setLinkPassword] = useState('');
  const [linkCode, setLinkCode] = useState('');
  const [linkError, setLinkError] = useState('');
  const [linkBusy, setLinkBusy] = useState(false);

  useEffect(() => {
    if (!profile) return;

    const appearance = readAppearance({ theme: profile.theme_preference, font: profile.font_size_preference }, profile.id);
    setTheme(appearance.theme);
    setFont(appearance.font);
    setFullName(profile.full_name || '');
    setNickname(profile.nickname || '');
    setBirth(profile.birth_date || '');
  }, [profile]);

  useEffect(() => {
    saveAppearance({ theme, font }, profile?.id);
  }, [theme, font, profile?.id]);

  useEffect(() => {
    setNotifActive(false);
    setNotifFormOpen(false);
    setNotifPassword('');
    setNotifMsg('');
  }, [profile?.id]);

  const save = async () => {
    if (!profile?.id) {
      setMsg('User belum valid. Silakan login ulang.');
      return;
    }

    setSaving(true);
    setMsg('');

    try {
      const { data, error } = await supabase
        .from('profiles')
        .update({
          theme_preference: theme,
          font_size_preference: font,
          full_name: fullName,
          nickname,
          birth_date: birth || null
        })
        .eq('id', profile.id)
        .select('font_size_preference, theme_preference')
        .single();

      if (error) throw error;
      if (data.font_size_preference !== font || data.theme_preference !== theme) {
        throw new Error('Pengaturan belum tersimpan. Coba lagi.');
      }

      await refreshProfile();
      setMsg('Pengaturan berhasil disimpan.');
    } catch (error) {
      setMsg(`Tampilan tersimpan di perangkat ini. Data profil belum tersimpan di server: ${error.message || 'Coba lagi.'}`);
    } finally {
      setSaving(false);
    }
  };

  const enableNotification = async (event) => {
    event.preventDefault();
    if (!profile?.id) {
      setNotifMsg('User belum valid. Silakan login ulang.');
      return;
    }

    setNotifLoading(true);
    setNotifMsg('');

    try {
      const token = await requestNotificationToken();

      const { error } = await supabase.functions.invoke('register-notification', {
        body: {
          npm: profile.npm,
          password: notifPassword,
          token,
          userAgent: navigator.userAgent
        }
      });
      if (error) {
        const detail = error.context instanceof Response
          ? await error.context.clone().json().catch(() => null)
          : null;
        throw new Error(detail?.error || 'Pendaftaran perangkat gagal.');
      }

      setNotifActive(true);
      setNotifFormOpen(false);
      setNotifMsg('Notifikasi berhasil diaktifkan di perangkat ini.');
    } catch (error) {
      setNotifMsg(error.message || 'Gagal mengaktifkan notifikasi.');
    } finally {
      setNotifPassword('');
      setNotifLoading(false);
    }
  };

  const linkTelegram = async (event) => {
    event.preventDefault();
    setLinkBusy(true);
    setLinkError('');
    setLinkCode('');
    try {
      const result = await accountRecovery({
        action: 'link', npm: profile?.npm, password: linkPassword
      });
      setLinkCode(result.code);
    } catch (cause) {
      setLinkError(cause.message);
    } finally {
      setLinkPassword('');
      setLinkBusy(false);
    }
  };

  return (
    <div className="app-bg flex h-full min-h-0 flex-col overflow-hidden p-4 sm:p-6">
      <div className="mb-4 shrink-0">
        <h2 className="text-xl font-bold text-slate-900 dark:text-white">
          Pengaturan
        </h2>

        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Tema, ukuran font, notifikasi, dan info akun.
        </p>
      </div>

      <div className="grid min-h-0 flex-1 gap-4 overflow-y-auto md:grid-cols-2">
        <div className="space-y-4">
          <div className="card p-4">
            <h3 className="font-bold text-slate-900 dark:text-white">
              Pengaturan Tampilan
            </h3>

            <label className="mt-4 block">
              <span className="label">Tema</span>

              <select
                className="input mt-1"
                value={theme}
                onChange={(e) => setTheme(e.target.value)}
              >
                <option value="light">Terang</option>
                <option value="dark">Gelap</option>
                <option value="system">Ikuti Sistem</option>
              </select>
            </label>

            <label className="mt-4 block">
              <span className="label">Ukuran Font</span>

              <select
                className="input mt-1"
                value={font}
                onChange={(e) => setFont(e.target.value)}
              >
                <option value="small">Kecil</option>
                <option value="normal">Normal</option>
                <option value="large">Besar</option>
              </select>
              <span className="mt-2 block text-sm text-slate-500 dark:text-slate-400">Pilihan tampilan langsung berlaku dan tersimpan di perangkat ini.</span>
            </label>
          </div>

          <div className="card p-4">
            <div className="flex items-start gap-4">
              <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-200">
                <Bell size={22} />
              </div>

              <div className="min-w-0 flex-1">
                <h3 className="font-bold text-slate-900 dark:text-white">
                  Notifikasi Perangkat
                </h3>

                <p className="mt-1 text-sm leading-6 text-slate-500 dark:text-slate-400">
                  Aktifkan push notification agar perangkat ini menerima info tugas,
                  pengumuman, jadwal pengganti, dan reminder deadline.
                </p>

                {notifActive && (
                  <div className="mt-3 inline-flex items-center gap-2 rounded-full bg-green-50 px-3 py-1.5 text-xs font-semibold text-green-700 dark:bg-green-950 dark:text-green-200">
                    <CheckCircle2 size={14} />
                    Aktif di perangkat ini
                  </div>
                )}

                <div className="mt-4">
                  <button
                    type="button"
                    onClick={() => {
                      setNotifFormOpen((open) => !open);
                      setNotifMsg('');
                    }}
                    disabled={notifLoading}
                    className="btn-primary"
                  >
                    <Bell size={16} />
                    {notifFormOpen ? 'Batal' : notifActive ? 'Daftarkan Ulang Perangkat' : 'Aktifkan Notifikasi'}
                  </button>
                </div>

                {notifFormOpen && (
                  <form onSubmit={enableNotification} className="mt-4 space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-700">
                    <p className="text-sm leading-6 text-slate-600 dark:text-slate-300">
                      Konfirmasi password akun untuk mendaftarkan perangkat ini. Password tidak disimpan di browser.
                    </p>
                    <label className="block">
                      <span className="label">Password saat ini</span>
                      <input type="password" className="input mt-1" autoComplete="current-password"
                        value={notifPassword} onChange={(event) => setNotifPassword(event.target.value)} required />
                    </label>
                    <button type="submit" className="btn-primary" disabled={notifLoading}>
                      {notifLoading ? <><Loader2 size={16} className="animate-spin" /> Mengaktifkan...</> : 'Konfirmasi dan aktifkan'}
                    </button>
                  </form>
                )}

                {notifMsg && (
                  <p
                    className={`mt-3 text-sm font-semibold ${
                      notifMsg.includes('berhasil')
                        ? 'text-green-700 dark:text-green-300'
                        : 'text-red-600 dark:text-red-300'
                    }`}
                  >
                    {notifMsg}
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="card p-4">
            <h3 className="font-bold text-slate-900 dark:text-white">Telegram pribadi</h3>
            <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">
              Tautkan chat pribadimu dengan bot ClassHub untuk menerima kode pemulihan password.
              Info tugas dan pengumuman kelas tetap dikirim ke grup.
            </p>
            <form onSubmit={linkTelegram} className="mt-4 space-y-3">
              <label className="block">
                <span className="label">Konfirmasi password saat ini</span>
                <input type="password" className="input mt-1" autoComplete="current-password"
                  value={linkPassword} onChange={(event) => setLinkPassword(event.target.value)} required />
              </label>
              <button type="submit" className="btn-primary" disabled={linkBusy}>
                {linkBusy ? 'Menyiapkan kode...' : 'Buat kode tautan'}
              </button>
            </form>
            {linkCode && (
              <div className="mt-4 rounded-xl bg-blue-50 p-4 text-sm text-blue-950 dark:bg-blue-950 dark:text-blue-100">
                <p>Buka chat pribadi <strong>ClassHub RPL Assistant</strong> dari grup kelas, tekan Start,
                  lalu kirim perintah ini dalam 10 menit:</p>
                <code className="mt-2 block break-all rounded-lg bg-white p-3 font-mono text-xs text-slate-900 dark:bg-slate-900 dark:text-white">
                  /link {linkCode}
                </code>
                <p className="mt-2">Jangan kirim kode ini ke grup atau orang lain.</p>
              </div>
            )}
            {linkError && <p role="alert" className="mt-3 text-sm text-red-600 dark:text-red-300">{linkError}</p>}
          </div>
        </div>

        <div className="card p-4">
          <h3 className="font-bold text-slate-900 dark:text-white">
            Pengaturan Akun
          </h3>

          <label className="mt-4 block">
            <span className="label">Nama Lengkap</span>

            <input
              className="input mt-1"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
          </label>

          <label className="mt-4 block">
            <span className="label">Nama Panggilan</span>

            <input
              className="input mt-1"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
            />
          </label>

          <label className="mt-4 block">
            <span className="label">NPM</span>

            <input
              disabled
              className="input mt-1 bg-slate-50 text-slate-500 dark:bg-slate-950 dark:text-slate-400"
              value={profile?.npm || ''}
            />
          </label>

          <label className="mt-4 block">
            <span className="label">Tanggal Lahir</span>

            <input
              type="date"
              className="input mt-1"
              value={birth || ''}
              onChange={(e) => setBirth(e.target.value)}
            />
          </label>
        </div>
      </div>

      <div className="mt-4 shrink-0">
        <button
          onClick={save}
          disabled={saving}
          className="btn-primary"
        >
          {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
        </button>

        {msg && (
          <p
            className={`mt-3 text-sm font-semibold ${
              msg.includes('berhasil')
                ? 'text-green-700 dark:text-green-300'
                : 'text-red-600 dark:text-red-300'
            }`}
          >
            {msg}
          </p>
        )}
      </div>
    </div>
  );
}
