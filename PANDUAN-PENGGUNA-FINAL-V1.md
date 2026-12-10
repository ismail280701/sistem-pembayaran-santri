# Panduan Pengguna — Sistem Pengelolaan Pembayaran Santri FINAL V1

Panduan ringkas ini mengikuti fitur dan alur yang sudah tersedia pada paket frontend FINAL V1. Nama menu dapat mengikuti label yang tampil pada akun dan peran masing-masing.

## 1. Masuk ke aplikasi

1. Buka https://ismail280701.github.io/sistem-pembayaran-santri/
2. Masuk menggunakan email dan password akun Supabase Auth.
3. Pastikan nama, lembaga, dan peran akun tampil dengan benar.
4. Jika menu tidak sesuai, keluar lalu masuk kembali menggunakan akun dengan peran yang benar.

Jangan membagikan password, kode rahasia, atau kredensial akun.

## 2. Peran dan menu

### Admin
Admin memiliki akses pengelolaan utama, termasuk dashboard, data santri, tim, jenis pembayaran, tagihan, transaksi, keuangan, laporan, pengaturan, dan audit sesuai konfigurasi hak akses aplikasi.

### Pimpinan
Menu yang telah dikonfirmasi saat pengujian:
- Dashboard
- Data Santri
- Tim Pembayaran
- Tagihan SPP
- Pemasukan & Pengeluaran
- Laporan
- Riwayat Transaksi
- Riwayat Aktivitas
- Butuh Bantuan

Pimpinan digunakan untuk melihat dan memantau, bukan mencatat pembayaran.

### Petugas
Menu yang telah dikonfirmasi saat pengujian:
- Dashboard Saya
- Cari Santri
- Catatan Pembayaran
- Riwayat Transaksi
- Butuh Bantuan

Petugas melakukan pencatatan pembayaran sesuai hak akses yang diberikan.

## 3. Mencari santri dan melihat detail

1. Buka menu Cari Santri atau menu Data Santri sesuai peran.
2. Cari santri menggunakan informasi identitas yang tersedia pada kolom pencarian.
3. Pilih santri untuk membuka detail.
4. Periksa identitas, foto (jika tersedia), QR/barcode, dan riwayat transaksi.
5. QR/barcode dapat digunakan sebagai identitas untuk membantu pencarian/pemindaian.

Akses kamera memerlukan izin dari browser. Jika kamera tidak terbuka, periksa izin kamera pada Chrome dan pastikan situs dibuka melalui HTTPS.

## 4. Mencatat pembayaran

1. Login sebagai Petugas atau Admin yang memiliki akses pencatatan.
2. Buka menu pencatatan pembayaran.
3. Cari dan pilih santri yang benar.
4. Pilih tagihan yang akan dibayar dan masukkan nominal sesuai pembayaran yang diterima.
5. Pilih metode pembayaran:
   - Tunai: catat pembayaran tunai yang benar-benar diterima.
   - Transfer: unggah bukti transfer sesuai transaksi.
6. Periksa kembali santri, tagihan, nominal, dan metode pembayaran.
7. Simpan transaksi.
8. Periksa transaksi pada menu Riwayat Transaksi.

**Penting:** pencatatan pembayaran mengubah data transaksi/tagihan di database. Jangan membuat transaksi percobaan menggunakan nominal yang tidak benar pada data operasional. Gunakan data uji terpisah jika tersedia.

## 5. Memeriksa laporan dan aktivitas

- Gunakan Riwayat Transaksi untuk memeriksa transaksi yang tercatat.
- Gunakan Laporan dan menu keuangan sesuai hak akses untuk memantau rekap.
- Gunakan Riwayat Aktivitas/Audit untuk meninjau aktivitas pengguna yang tercatat.

Selalu cocokkan rekap aplikasi dengan bukti penerimaan dan catatan keuangan lembaga.

## 6. Pemantauan kapasitas dan backup

Fitur pemantauan kapasitas menampilkan informasi penggunaan yang dapat dibaca aplikasi. Untuk kuota resmi, tagihan, dan egress, tetap periksa Dashboard Supabase bagian Usage.

Fitur backup ZIP untuk Admin mencakup data database dan file dari bucket privat yang didukung. Batas yang tercatat pada dokumentasi audit:
- Maksimal 200 file.
- Maksimal total 50 MB.
- Proses dibatalkan jika tabel atau file gagal diproses.

ZIP backup adalah arsip, **bukan pemulihan otomatis**. Simpan hasil backup di tempat aman dan batasi akses karena dapat berisi data pribadi santri serta informasi pembayaran.

## 7. Keamanan dan kebiasaan operasional

- Gunakan akun masing-masing; jangan berbagi akun antarpetugas.
- Berikan peran sesuai tanggung jawab.
- Jangan membagikan ZIP backup secara terbuka.
- Jangan memasukkan Secret Key atau Service Role Key ke file frontend.
- Buat backup sebelum perubahan besar dan secara berkala.
- Periksa ulang transaksi setelah disimpan.
- Logout jika memakai perangkat bersama.
- Jika menemukan transaksi atau data yang tidak sesuai, hentikan pencatatan pada data tersebut dan laporkan kepada Admin untuk diperiksa.

## 8. Bantuan

Saat melaporkan masalah, sertakan nama menu, langkah sebelum masalah muncul, pesan error, dan tangkapan layar yang tidak menampilkan password atau data sensitif. Jangan mengirim kredensial Supabase.
