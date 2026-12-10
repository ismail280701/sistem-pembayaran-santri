> **ARSIP DOKUMENTASI TAHAP LAMA — BUKAN PETUNJUK PEMASANGAN FINAL V1.**
> Untuk penggunaan saat ini, ikuti `README.md` dan `PANDUAN-PENGGUNA-FINAL-V1.md`.

# Panduan Integrasi Login Supabase

Paket ini hanya menambahkan file. Jangan hapus atau ganti `index.html`, `assets/js/app.js`, atau `assets/css/styles.css`.

## 1. Unggah file
Ekstrak ZIP lalu unggah isi folder ke root repository GitHub yang sama. Struktur `assets/js` dan `assets/css` harus menyatu dengan folder yang sudah ada.

## 2. Ubah index.html — CSS
Cari:
```html
<link rel="stylesheet" href="assets/css/styles.css">
```
Tambahkan tepat di bawahnya:
```html
<link rel="stylesheet" href="assets/css/auth-integration.css">
```

## 3. Ubah index.html — script
Cari:
```html
<script src="assets/js/app.js"></script>
```
Ganti dengan urutan:
```html
<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
<script src="assets/js/supabase-config.js"></script>
<script src="assets/js/app.js"></script>
<script src="assets/js/auth.js"></script>
```

## 4. Tes
Setelah commit dan GitHub Pages diperbarui:
1. Masuk menggunakan email Auth Supabase dan password (bukan username).
2. Pastikan nama pengguna, role, dan lembaga tampil.
3. Klik profil kiri bawah lalu pilih Keluar.
4. Muat ulang halaman saat masih login untuk tes pemulihan sesi.

## Catatan penting
Yang tersambung baru Supabase Auth, `memberships`, dan `institutions`. Dashboard, santri, transaksi, dan laporan masih data demonstrasi. Tombol perubahan data dikunci agar data demo tidak dianggap transaksi asli. Jangan gunakan data demonstrasi untuk pencatatan keuangan sebenarnya.

Jika gagal, kirim teks error yang tampil. Jangan kirim password atau Secret/Service Role Key.
