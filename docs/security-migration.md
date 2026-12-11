# Migrasi keamanan ClassHub untuk data yang sudah aktif

## Kondisi yang terverifikasi dari repo

- `src/context/AuthContext.jsx` menyimpan profil di `localStorage`; profil itu tidak menghasilkan sesi Supabase Auth.
- `supabase/schema.sql` berisi `DROP TABLE`, memberi CRUD ke `anon`, dan tidak mendefinisikan RLS. Skema produksi mungkin sudah berbeda dan memiliki tabel lain (misalnya `notification_tokens` dan `assignment_progress`). Jangan menganggap file SQL ini sebagai gambaran pasti produksi.
- Edge Functions `send-push` dan `send-telegram` menerima payload dari browser dan belum memverifikasi identitas/izin pengirim di server. `telegram-webhook` belum memverifikasi secret header Telegram. Memperbaiki escaping HTML mengurangi risiko markup, tetapi **tidak** menyelesaikan otorisasi.
- Kunci `VITE_` adalah data publik browser. Kunci `service_role`, bot token, dan kunci privat Firebase tidak boleh berada di repo, frontend, atau log.

## Urutan perubahan tanpa menghapus akun dan data

1. Ekspor **skema aktif** (tabel, kolom, relasi, fungsi, grant, RLS/policy, Edge Function config) tanpa isi atau secret. Inventaris semua operasi baca/tulis per role, termasuk tabel yang tidak ada dalam `schema.sql`.
2. Ambil backup lengkap di tempat yang aman dan uji pemulihannya di staging. Jangan kirim backup, hash password, ataupun credential lewat issue/PR. Catat jumlah profil, relasi, dan data sebelum migrasi.
3. Tentukan pemetaan `profiles.id` lama ke `auth.users.id`. Uji impor hash bcrypt `user_credentials` ke Supabase Auth pada staging, termasuk login akun lama, reset password, duplikasi NPM, dan akun admin. Jika impor tidak cocok, gunakan alur reset password terverifikasi; jangan membocorkan hash ke klien.
4. Ubah frontend agar menggunakan sesi Auth dan mengambil role dari server. Migrasikan seluruh query dan operasi tulis ke kebijakan RLS berdasarkan `auth.uid()`, termasuk otorisasi admin dan pemilik data. Terapkan policy pada **setiap** tabel produksi yang terekspos, lalu cabut grant `anon` yang tidak diperlukan. Fungsi `SECURITY DEFINER` harus ditinjau untuk `search_path`, execute grants, dan verifikasi caller.
5. Validasi di staging dengan akun anggota, admin, dan tanpa login: anggota tidak boleh mengubah data orang lain atau menaikkan role; anon tidak boleh membaca data privat; admin hanya boleh melakukan aksi yang didefinisikan. Uji setiap halaman dan notifikasi.
6. Baru setelah sesi dan policy siap, autentikasi pengirim pada Edge Functions; batasi target dan konten berdasarkan data server, bukan parameter bebas dari browser. Untuk webhook Telegram, atur `secret_token` pada Telegram dan cocokkan header `X-Telegram-Bot-Api-Secret-Token` di server; batasi chat sesuai tujuan bot.
7. Rencanakan cutover dengan backup terbaru dan rollback. Bandingkan jumlah baris/relasi dan uji login akun lama setelah penerapan. Hapus jalur `login_app_user` dan akses `anon` lama hanya setelah klien baru berhasil dipakai.

**Status:** Tahap ini belum dijalankan karena skema dan akses produksi belum tersedia. Tidak ada migrasi SQL atau rotasi credential yang dilakukan oleh perubahan repo ini. Jangan menganggap aplikasi sudah memenuhi target keamanan hingga tahap di atas diuji di lingkungan aktif.
