> **ARSIP DOKUMENTASI TAHAP LAMA — BUKAN PETUNJUK PEMASANGAN FINAL V1.**
> Untuk penggunaan saat ini, ikuti `README.md` dan `PANDUAN-PENGGUNA-FINAL-V1.md`.

# Panduan Integrasi Modul Data Santri V1

Paket ini menghubungkan menu **Data Santri** dengan tabel `public.students` di Supabase. Struktur paket disesuaikan dengan repository `ismail280701/sistem-pembayaran-santri`, branch `main`.

## Isi ZIP
- `assets/js/students-integration.js` — daftar, pencarian, detail, tambah/ubah data, dan unggah foto.
- `assets/css/students-integration.css` — tampilan responsif.
- Panduan ini.

## 1. Unggah dua file
Ekstrak ZIP. Di repository GitHub `sistem-pembayaran-santri` branch `main`:
1. Unggah `students-integration.js` ke folder `assets/js/`.
2. Unggah `students-integration.css` ke folder `assets/css/`.
3. Jangan menghapus atau mengganti file lama seperti `app.js`, `auth.js`, `supabase-config.js`, `styles.css`, dan `auth-integration.css`.

## 2. Tambahkan pemanggilan file di index.html
Buka `index.html` pada root repository.

**CSS:** cari baris:
```html
<link rel="stylesheet" href="assets/css/auth-integration.css">
```
Tambahkan tepat di bawahnya:
```html
<link rel="stylesheet" href="assets/css/students-integration.css">
```

**JavaScript:** cari baris:
```html
<script src="assets/js/auth.js"></script>
```
Tambahkan tepat di bawahnya:
```html
<script src="assets/js/students-integration.js"></script>
```

Jangan mengganti baris lain. Urutan script harus tetap: Supabase CDN, `supabase-config.js`, `app.js`, `auth.js`, lalu `students-integration.js`.

## 3. Commit dan uji
Commit perubahan ke branch `main`, tunggu GitHub Pages memperbarui situs, lalu refresh.

Login sebagai Admin dan lakukan berurutan:
1. Buka menu **Data Santri**. Database saat ini kosong, jadi seharusnya tampil pesan **Belum ada data santri**.
2. Klik **Tambah santri**.
3. Isi minimal **Kode santri** dan **Nama lengkap**, lalu simpan.
4. Pastikan data muncul.
5. Muat ulang halaman, login kembali bila diminta, dan pastikan data tetap ada.
6. Buka **Lihat detail**.
7. Ubah kelas atau kamar, simpan, lalu pastikan perubahan tetap ada setelah refresh.
8. Coba pencarian berdasarkan nama atau kode santri.

Setelah Admin berhasil, uji Pimpinan dan Petugas. Keduanya dapat melihat data tetapi tidak boleh menambah atau mengubahnya.

## Foto santri
Opsional, format JPG/PNG/WebP, maksimal 5 MB. File disimpan di bucket privat `foto-santri`; aplikasi membuat tautan sementara untuk menampilkan foto. Jika unggah foto gagal, catat pesan error dan jangan mengubah SQL/policy dulu.

## Batasan tahap ini
- Tidak ada SQL baru yang perlu dijalankan.
- Data santri tidak dihapus permanen; ubah status menjadi Nonaktif, Lulus, atau Keluar.
- Barcode saat ini menyimpan kode identitas; pemindaian kamera/QR menyusul.
- Dashboard, transaksi, jenis pembayaran, laporan, dan tim masih berupa demonstrasi. Hanya menu Data Santri yang terhubung pada paket ini.
- Jangan gunakan menu lain untuk pencatatan keuangan sebenarnya sebelum modul terkait diintegrasikan.

Jika ada masalah, kirim screenshot/teks error dan sebutkan langkah yang gagal. Jangan kirim password, Supabase Secret Key, atau Service Role Key.
