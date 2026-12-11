# ClassHub RPL Kripto

Website koordinasi internal kelas Rekayasa Perangkat Lunak Kripto: jadwal, mata kuliah, tugas, kelompok, pengumuman, anggota, dan latihan soal.

## Menjalankan lokal

Gunakan Node.js 20.19+ atau 22.12+.

```bash
npm ci
cp .env.example .env
npm run dev
```

Isi `.env` dengan URL project Supabase dan **publishable/anon key**, bukan `service_role` key. Nilai `VITE_` ikut masuk ke bundle browser dan harus dianggap publik. Variabel Firebase di `.env.example` adalah konfigurasi klien; kunci privat Firebase dan token Telegram hanya boleh disimpan sebagai secret di lingkungan Edge Functions.

```bash
npm test
npm run build
npm audit --omit=dev
```

Build dapat dideploy ke Vercel atau Netlify dengan `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, dan konfigurasi Firebase browser bila notifikasi digunakan.

## Perhatian untuk database aktif

**Jangan jalankan `supabase/schema.sql` pada project Supabase yang sudah dipakai.** Skrip tersebut adalah bootstrap lama yang berisi `DROP TABLE`. Sekarang ada guard yang menghentikan eksekusi jika tabel ClassHub sudah ada, tetapi skrip itu bukan migrasi. Simpan cadangan database sebelum perubahan apa pun.

Implementasi login saat ini memakai `login_app_user`/`register_app_user`, hash password di `user_credentials`, dan profil di `localStorage`. Itu **bukan Supabase Auth**. `schema.sql` lama memberi akses CRUD kepada role `anon` pada tabel aplikasi dan belum mengaktifkan RLS. Menyembunyikan registrasi dengan klik ganda logo bukan kontrol akses. Jangan menganggap data atau fitur admin terlindungi hanya karena UI meminta login.

Jangan terapkan RLS/grant baru secara langsung pada produksi: akses klien akan terputus sampai akun lama, tabel tambahan produksi, dan semua kebijakan sudah dipetakan. Lihat [rencana migrasi tanpa kehilangan data](docs/security-migration.md). Endpoint push dan Telegram juga memerlukan otorisasi server yang sesungguhnya setelah migrasi akun. Perubahan antarmuka dan dependensi dalam pembaruan ini tidak mengubah skema maupun akun produksi.
