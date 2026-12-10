> **ARSIP RANCANGAN TAHAP AWAL — BUKAN SPESIFIKASI FINAL V1.**
> Kondisi aplikasi terbaru dijelaskan dalam `README.md` dan `CATATAN-RILIS-FINAL-V1.md`.

# Rancangan Integrasi Tahap Login

- Login memakai `signInWithPassword()` dengan email + password.
- Setelah login, aplikasi membaca membership aktif berdasarkan `auth.uid()` dan kemudian data lembaga.
- Role yang dikenali: `admin`, `pimpinan`, `petugas`.
- Sesi dipulihkan saat halaman dimuat dan diakhiri melalui `signOut()`.
- Browser hanya memakai Publishable Key. Jangan pernah memasukkan Secret/Service Role Key ke GitHub.
- Penyembunyian menu bukan pengganti RLS. Hak akses data wajib tetap dijaga database.
- Modul CRUD santri, tim, tagihan, pembayaran RPC, pembatalan, laporan PDF, pengeluaran, audit UI, dan pemantauan kuota belum termasuk tahap ini.
