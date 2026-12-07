PAKET TAHAP 7 — PENCATATAN TRANSAKSI PEMBAYARAN

Isi paket:
- assets/js/payment-transactions-integration.js
- assets/css/payment-transactions-integration.css

Pemasangan di GitHub:
1. Buka repository ismail280701/sistem-pembayaran-santri pada branch main.
2. Buat file assets/js/payment-transactions-integration.js, lalu salin isi file dari paket ini.
3. Buat file assets/css/payment-transactions-integration.css, lalu salin isi file dari paket ini.
4. Edit index.html:
   a. Di dalam <head>, setelah monthly-bills-integration.css, tambahkan:
      <link rel="stylesheet" href="assets/css/payment-transactions-integration.css">
   b. Sebelum </body>, setelah monthly-bills-integration.js, tambahkan:
      <script src="assets/js/payment-transactions-integration.js"></script>
5. Commit perubahan dan tunggu GitHub Pages memperbarui aplikasi.
6. Buka ulang aplikasi. Petugas akan melihat menu Catat Pembayaran dan Riwayat Saya. Admin/Pimpinan akan melihat Riwayat Pembayaran.

Catatan penting:
- Tidak ada SQL baru untuk tahap ini.
- Jangan mengubah supabase-config.js dan jangan memasukkan Secret/Service Role Key.
- Transaksi uji yang berhasil disimpan benar-benar mengubah status/sisa tagihan di database. Gunakan pembayaran uji dengan nominal yang memang ingin dicatat.
- Petugas hanya dapat mencatat pembayaran. Admin dapat melihat dan membatalkan transaksi dengan alasan. Pimpinan hanya dapat melihat.
