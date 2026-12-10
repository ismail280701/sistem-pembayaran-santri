PAKET FINAL V1 — SISTEM PENGELOLAAN PEMBAYARAN SANTRI
Mas Mail Digital | Versi 1.0.0 | 10 Desember 2026

PENTING
File ZIP ini adalah arsip lengkap repository frontend. Jangan mengunggah file ZIP sebagai satu file ke root repository lalu menganggap aplikasi sudah diperbarui.

TAUTAN
Repository: https://github.com/ismail280701/sistem-pembayaran-santri
Aplikasi:   https://ismail280701.github.io/sistem-pembayaran-santri/

ISI PAKET
- index.html dan seluruh aset CSS/JavaScript aplikasi.
- README.md: ringkasan proyek dan status.
- PANDUAN-PENGGUNA-FINAL-V1.md: panduan penggunaan.
- CATATAN-RILIS-FINAL-V1.md: ringkasan rilis dan batasan.
- DOKUMENTASI-AUDIT-FINAL.md: hasil audit tanggal 10 Desember 2026.

JIKA INGIN MEMPERBARUI GITHUB PAGES
1. Simpan ZIP ini sebagai arsip terlebih dahulu.
2. Ekstrak ZIP di perangkat.
3. Buka folder `sistem-pembayaran-santri-main`.
4. Pada repository GitHub branch `main`, perbarui file `index.html`, `README.md`, `README-INSTALASI.txt`, dan tambahkan `PANDUAN-PENGGUNA-FINAL-V1.md` serta `CATATAN-RILIS-FINAL-V1.md`.
5. Jangan menghapus folder `assets/` atau mengganti konfigurasi Supabase dengan kredensial lain.
6. Commit perubahan, tunggu GitHub Pages selesai deploy, lalu buka ulang aplikasi dan periksa footer versi.

Catatan: Kode aplikasi selain footer tidak diubah dalam perapian rilis ini. Jika hanya ingin menerapkan perubahan yang dibuat pada tahap rilis, file yang perlu diperbarui/ditambahkan adalah daftar pada langkah 4.

KEAMANAN
- Jangan pernah memasukkan Supabase Secret Key atau Service Role Key ke frontend.
- Jangan membagikan ZIP backup database/Storage secara terbuka.
- ZIP kode ini berbeda dari ZIP backup data yang dibuat melalui fitur aplikasi.
- Tidak ada SQL baru yang perlu dijalankan untuk perapian rilis ini.

DOKUMENTASI
Ikuti `PANDUAN-PENGGUNA-FINAL-V1.md` untuk penggunaan aplikasi.
Lihat `DOKUMENTASI-AUDIT-FINAL.md` untuk hasil audit dan catatan keamanan.
