# Mas Mail Digital — Frontend Sistem Manajemen Pembayaran Santri

Versi: Frontend Prototype 0.1  
Status: UI/UX dan demonstrasi interaksi frontend. Belum terhubung ke Supabase.

## Isi folder

- `index.html` — kerangka halaman aplikasi dan login.
- `assets/css/styles.css` — seluruh gaya, komponen, dan responsivitas.
- `assets/js/app.js` — navigasi, data demonstrasi, tabel, modal, dan interaksi.

## Cara melihat aplikasi

1. Ekstrak ZIP.
2. Buka `index.html` melalui browser.
3. Pada halaman login, pilih salah satu tombol:
   - Pratinjau Pimpinan
   - Pratinjau Admin
   - Pratinjau Petugas
4. Jelajahi menu dan uji formulir demonstrasi.

Disarankan menggunakan browser Chrome. Koneksi internet diperlukan untuk memuat Google Fonts.

## Catatan penting

Ini belum merupakan aplikasi produksi:
- Login belum menggunakan Supabase Auth.
- Data yang tampil merupakan data contoh di dalam JavaScript.
- Formulir tambah data dan transaksi hanya mengubah data demonstrasi di memori browser.
- Tidak ada transaksi sungguhan yang disimpan.
- Pemindaian QR kamera, unggah bukti transfer, persetujuan transaksi, koreksi, PDF/Excel final, dan keamanan RLS belum diimplementasikan.
- Tombol ekspor transaksi menghasilkan CSV dari data demonstrasi.

## Tahap berikutnya

Setelah frontend prototype diperiksa dan disepakati:
1. Perbaikan UI/UX berdasarkan hasil pemeriksaan.
2. Penyelesaian seluruh halaman frontend yang diperlukan.
3. Integrasi Supabase Auth, database, Storage, dan RLS.
4. Pengujian keamanan dan alur transaksi.

Jangan memasukkan data santri atau transaksi asli ke versi prototype ini.
