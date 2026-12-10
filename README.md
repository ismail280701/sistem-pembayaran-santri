# Sistem Pengelolaan Pembayaran Santri — FINAL V1

Aplikasi web untuk membantu lembaga pendidikan/pesantren mengelola data santri, tagihan, pencatatan pembayaran, transaksi, laporan, aktivitas, dan pemantauan kapasitas.

**Pengembang:** Mas Mail Digital  
**Versi paket:** 1.0.0  
**Tanggal paket:** 10 Desember 2026  
**Repository:** https://github.com/ismail280701/sistem-pembayaran-santri  
**Aplikasi:** https://ismail280701.github.io/sistem-pembayaran-santri/

## Status

Paket ini disusun dari ZIP repository yang dikirim pengguna pada 10 Desember 2026. Pemeriksaan statis terhadap paket menemukan:
- 19 file JavaScript lolos pemeriksaan sintaks Node.js.
- 34 referensi lokal CSS/JavaScript pada `index.html` ditemukan.
- Frontend menggunakan Supabase Publishable Key; tidak ditemukan Service Role Key atau Secret Key di berkas frontend yang diperiksa.

Pengujian fungsi oleh pemilik aplikasi yang telah dikonfirmasi:
- Login dan pemeriksaan menu Pimpinan serta Petugas.
- Pencatatan pembayaran tunai dan transfer dengan bukti.
- Transaksi tampil pada riwayat dan laporan.
- Detail santri, QR/barcode, riwayat transaksi, serta pemindaian kamera.
- Pemantauan kapasitas dan pencadangan ZIP.

Pemeriksaan statis bukan pengganti pengujian langsung setelah setiap perubahan atau deploy.

## Struktur utama

- `index.html` — halaman aplikasi dan urutan pemanggilan aset.
- `assets/css/` — tampilan dan styling setiap modul.
- `assets/js/` — aplikasi inti, autentikasi, dan integrasi modul.
- `DOKUMENTASI-AUDIT-FINAL.md` — hasil audit keamanan dan database tanggal 10 Desember 2026.
- `PANDUAN-PENGGUNA-FINAL-V1.md` — panduan penggunaan ringkas.
- `CATATAN-RILIS-FINAL-V1.md` — ringkasan paket dan batasan yang diketahui.

## Teknologi dan konfigurasi

Aplikasi memakai GitHub Pages untuk frontend dan Supabase untuk autentikasi, database, serta penyimpanan file. Konfigurasi frontend berada di `assets/js/supabase-config.js` dan menggunakan URL project serta Publishable Key.

**Jangan pernah memasukkan Supabase Secret Key atau Service Role Key ke frontend, repository publik, atau ZIP yang dibagikan.** Jangan mengirim password atau bukti pembayaran asli ke ruang publik.

## Mulai menggunakan

1. Buka tautan aplikasi di atas.
2. Login menggunakan akun yang sudah dibuat melalui Supabase Auth.
3. Gunakan menu sesuai peran akun.
4. Admin mengelola data dan pengaturan; Petugas mencatat pembayaran sesuai hak akses; Pimpinan memantau data dan laporan.
5. Lakukan pencadangan secara berkala melalui fitur yang tersedia untuk Admin.

Lihat `PANDUAN-PENGGUNA-FINAL-V1.md` untuk langkah operasional dan `DOKUMENTASI-AUDIT-FINAL.md` untuk catatan audit.

## Catatan penting

- ZIP ini adalah arsip kode frontend, bukan backup database dan file Storage milik lembaga. Gunakan fitur backup aplikasi untuk membuat arsip data.
- ZIP backup data bukan fitur pemulihan otomatis. Simpan arsip di lokasi aman.
- Audit 10 Desember 2026 mencatat Leaked Password Protection belum aktif karena ditunda sampai upgrade paket Supabase. Lihat dokumentasi audit untuk detail.
- Periksa Dashboard Supabase bagian Usage untuk kuota resmi dan egress.
- Dokumen integrasi lama yang masih ada di repository dipertahankan sebagai arsip riwayat pengerjaan. Untuk penggunaan saat ini, ikuti panduan FINAL V1, bukan petunjuk integrasi tahap lama.

---
© 2026 Mas Mail Digital
