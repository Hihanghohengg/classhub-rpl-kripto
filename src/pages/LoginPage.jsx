import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import Modal from '../components/Modal.jsx';
import { parseDDMMYY } from '../utils/date.js';
import { accountRecovery } from '../lib/accountRecovery.js';

export default function LoginPage() {
  const { login, register } = useAuth();

  const [npm, setNpm] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [regOpen, setRegOpen] = useState(false);
  const [recoveryOpen, setRecoveryOpen] = useState(false);
  const [recovery, setRecovery] = useState({ npm: '', code: '', password: '', confirm: '' });
  const [recoveryMessage, setRecoveryMessage] = useState('');
  const [recoveryError, setRecoveryError] = useState('');
  const [recoveryBusy, setRecoveryBusy] = useState(false);
  const [success, setSuccess] = useState(false);
  const [reg, setReg] = useState({
    full_name: '',
    nickname: '',
    npm: '',
    password: '',
    confirm: '',
    birth: ''
  });
  const [loading, setLoading] = useState(false);

  const submitLogin = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      await login({ npm, password });
    } catch {
      setError('NPM atau password tidak sesuai.');
    } finally {
      setLoading(false);
    }
  };

  const submitRegister = async (e) => {
    e.preventDefault();
    setError('');

    const birth_date = parseDDMMYY(reg.birth);

    if (!birth_date) {
      setError('Format tanggal lahir harus dd/mm/yyyy. Contoh: 20/11/2003.');
      return;
    }

    if (reg.password.length < 8) {
      setError('Password minimal 8 karakter.');
      return;
    }

    if (reg.password !== reg.confirm) {
      setError('Password dan konfirmasi password tidak sama.');
      return;
    }

    setLoading(true);

    try {
      await register({
        full_name: reg.full_name.trim(),
        nickname: reg.nickname.trim(),
        npm: reg.npm.trim(),
        password: reg.password,
        birth_date
      });

      setSuccess(true);
    } catch (err) {
      setError(err.message || 'Registrasi gagal.');
    } finally {
      setLoading(false);
    }
  };

  const closeReg = () => {
    setRegOpen(false);
    setSuccess(false);
    setError('');
    setReg({
      full_name: '',
      nickname: '',
      npm: '',
      password: '',
      confirm: '',
      birth: ''
    });
  };

  const requestRecovery = async (event) => {
    event.preventDefault();
    setRecoveryBusy(true);
    setRecoveryError('');
    setRecoveryMessage('');
    try {
      const result = await accountRecovery({ action: 'request', npm: recovery.npm.trim() });
      setRecoveryMessage(result.message);
    } catch (cause) {
      setRecoveryError(cause.message);
    } finally {
      setRecoveryBusy(false);
    }
  };

  const completeRecovery = async (event) => {
    event.preventDefault();
    setRecoveryError('');
    if (recovery.password !== recovery.confirm) {
      setRecoveryError('Konfirmasi password belum cocok.');
      return;
    }
    setRecoveryBusy(true);
    try {
      const result = await accountRecovery({
        action: 'complete', code: recovery.code.trim().toLowerCase(),
        password: recovery.password, confirm: recovery.confirm
      });
      setRecovery({ npm: '', code: '', password: '', confirm: '' });
      setRecoveryMessage(result.message);
    } catch (cause) {
      setRecoveryError(cause.message);
    } finally {
      setRecoveryBusy(false);
    }
  };

  return (
    <div className="app-bg grid min-h-screen place-items-center p-4">
      <form onSubmit={submitLogin} className="card w-full max-w-md p-6 shadow-sm sm:p-8">
        <button
          type="button"
          onDoubleClick={() => setRegOpen(true)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              setRegOpen(true);
            }
          }}
          onContextMenu={(e) => e.preventDefault()}
          className="mx-auto mb-5 block h-20 w-32 cursor-default select-none border-0 bg-transparent bg-contain bg-center bg-no-repeat p-0 shadow-none outline-none"
          style={{ backgroundImage: "url('/assets/logo.png')" }}
          aria-label="Registrasi akun (klik dua kali logo atau tekan Enter)"
        />

        <div className="mb-7 text-center">
          <p className="text-sm font-semibold text-blue-700 dark:text-blue-300">ClassHub · RPL Kripto</p>
          <h1 className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">Masuk ke ruang kelas</h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">Jadwal, tugas, dan kabar kelas dalam satu tempat.</p>
        </div>

        <div className="space-y-4">
          <label className="block">
            <span className="label">NPM</span>
            <input
              value={npm}
              onChange={(e) => setNpm(e.target.value)}
              className="input mt-1"
              autoComplete="username"
              required
            />
          </label>

          <label className="block">
            <span className="label">Password</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="input mt-1"
              autoComplete="current-password"
              required
            />
          </label>

          {error && !regOpen && (
            <p role="alert" className="text-sm font-semibold text-red-600 dark:text-red-300">
              {error}
            </p>
          )}

          <button disabled={loading} className="btn-primary w-full">
            {loading ? 'Memproses...' : 'Masuk'}
          </button>
          <button type="button" onClick={() => setRecoveryOpen(true)} className="block min-h-11 w-full text-center text-sm font-semibold text-blue-700 underline-offset-4 hover:underline dark:text-blue-300">Lupa password?</button>
        </div>
      </form>

      <Modal open={recoveryOpen} onClose={() => setRecoveryOpen(false)} title="Pulihkan password">
        <div className="space-y-5 text-sm text-slate-700 dark:text-slate-200">
          <p>Kode pemulihan dikirim ke chat pribadi Telegram yang sudah kamu tautkan dari Pengaturan.</p>
          <form onSubmit={requestRecovery} className="space-y-3">
            <label className="block">
              <span className="label">NPM</span>
              <input className="input mt-1" value={recovery.npm} inputMode="numeric" maxLength={10}
                autoComplete="username" required onChange={(event) => setRecovery({ ...recovery, npm: event.target.value })} />
            </label>
            <button type="submit" className="btn-primary w-full" disabled={recoveryBusy}>Kirim kode ke Telegram</button>
          </form>
          <div className="border-t border-slate-200 pt-4 dark:border-slate-700">
            <form onSubmit={completeRecovery} className="space-y-3">
              <label className="block">
                <span className="label">Kode dari chat pribadi bot</span>
                <input className="input mt-1" value={recovery.code} autoComplete="one-time-code" required
                  onChange={(event) => setRecovery({ ...recovery, code: event.target.value })} />
              </label>
              <label className="block">
                <span className="label">Password baru</span>
                <input className="input mt-1" type="password" minLength={12} autoComplete="new-password" required
                  value={recovery.password} onChange={(event) => setRecovery({ ...recovery, password: event.target.value })} />
              </label>
              <label className="block">
                <span className="label">Konfirmasi password baru</span>
                <input className="input mt-1" type="password" minLength={12} autoComplete="new-password" required
                  value={recovery.confirm} onChange={(event) => setRecovery({ ...recovery, confirm: event.target.value })} />
              </label>
              <button type="submit" className="btn-primary w-full" disabled={recoveryBusy}>Simpan password baru</button>
            </form>
          </div>
          {recoveryError && <p role="alert" className="text-red-600 dark:text-red-300">{recoveryError}</p>}
          {recoveryMessage && <p role="status" className="text-green-700 dark:text-green-300">{recoveryMessage}</p>}
          <p className="text-xs text-slate-500 dark:text-slate-400">Jangan bagikan kode atau password kepada siapa pun. Jika akun belum tertaut, hubungi pengurus kelas untuk verifikasi.</p>
        </div>
      </Modal>

      <Modal open={regOpen} onClose={closeReg} title={success ? '' : 'Registrasi Akun'} ariaLabel="Registrasi berhasil">
        {success ? (
          <div className="py-8 text-center">
            <p className="text-lg font-bold text-slate-900 dark:text-white">
              Pendaftaran/Registrasi Berhasil
            </p>

            <button onClick={closeReg} className="btn-primary mt-6">
              Kembali
            </button>
          </div>
        ) : (
          <form onSubmit={submitRegister} className="space-y-4">
            <label className="block">
              <span className="label">Nama Lengkap</span>
              <input
                required
                className="input mt-1"
                autoComplete="name"
                value={reg.full_name}
                onChange={(e) => setReg({ ...reg, full_name: e.target.value })}
              />
            </label>

            <label className="block">
              <span className="label">Nama Panggilan</span>
              <input
                required
                className="input mt-1"
                autoComplete="nickname"
                value={reg.nickname}
                onChange={(e) => setReg({ ...reg, nickname: e.target.value })}
              />
            </label>

            <label className="block">
              <span className="label">NPM</span>
              <input
                required
                className="input mt-1"
                autoComplete="username"
                value={reg.npm}
                onChange={(e) => setReg({ ...reg, npm: e.target.value })}
              />
            </label>

            <label className="block">
              <span className="label">Password</span>
              <input
                required
                type="password"
                className="input mt-1"
                autoComplete="new-password"
                value={reg.password}
                onChange={(e) => setReg({ ...reg, password: e.target.value })}
              />
            </label>

            <label className="block">
              <span className="label">Konfirmasi Password</span>
              <input
                required
                type="password"
                className="input mt-1"
                autoComplete="new-password"
                value={reg.confirm}
                onChange={(e) => setReg({ ...reg, confirm: e.target.value })}
              />
            </label>

            <label className="block">
              <span className="label">Tanggal Lahir</span>
              <input
                required
                placeholder="dd/mm/yyyy"
                className="input mt-1"
                inputMode="numeric"
                value={reg.birth}
                onChange={(e) => setReg({ ...reg, birth: e.target.value })}
              />

              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Contoh: 20/11/2003
              </p>
            </label>

            {error && (
              <p role="alert" className="text-sm font-semibold text-red-600 dark:text-red-300">
                {error}
              </p>
            )}

            <button disabled={loading} className="btn-primary w-full">
              {loading ? 'Memproses...' : 'Registrasi'}
            </button>
          </form>
        )}
      </Modal>
    </div>
  );
}
