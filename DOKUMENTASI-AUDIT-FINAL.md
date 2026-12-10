
# Dokumentasi Audit Final
## Sistem Pengelolaan Pembayaran Santri — Mas Mail Digital

Tanggal pemeriksaan: 10 Desember 2026

Repository:
https://github.com/ismail280701/sistem-pembayaran-santri

Aplikasi:
https://ismail280701.github.io/sistem-pembayaran-santri/

Supabase Project ID:
yocsuaifyipwdsdwrtjy

## 1. Ringkasan hasil

| Tahap | Hasil |
|---|---|
| Keamanan dasar | RLS aktif 10/10 tabel |
| Pemantauan kapasitas | Berhasil diuji pengguna |
| Cadangan ZIP | Berhasil diuji pengguna |
| Indeks Foreign Key | 18/18 terindeks |
| Audit final | Pemeriksaan selesai |

## 2. Keamanan database

- RLS aktif pada 10 dari 10 tabel public.
- Seluruh 10 tabel memiliki kebijakan akses.
- Dua bucket Storage bersifat privat:
  - foto-santri
  - bukti-pembayaran
- Frontend menggunakan Publishable Key.
- Service Role Key dan Secret Key tidak digunakan di frontend.

## 3. Pemantauan kapasitas

Angka terakhir yang dilaporkan pengguna:

- Database: 12,33 MB
- File Storage: 1,11 MB

Angka tersebut merupakan hasil pemantauan saat pengujian, bukan angka permanen.

Untuk kuota resmi dan penggunaan egress, periksa Dashboard Supabase bagian Usage.

## 4. Cadangan ZIP

Pengguna mengonfirmasi pengujian cadangan ZIP berhasil dan hasilnya sesuai.

Isi arsip:
- database/backup.json
- storage/foto-santri/
- storage/bukti-pembayaran/
- MANIFEST.json
- PETUNJUK.txt

Pengamanan:
- Hanya Admin yang dapat menjalankan pencadangan.
- Bucket tetap privat.
- Jika tabel atau file gagal dibaca/diunduh, proses dibatalkan.
- Batas pengamanan browser: 200 file dan total 50 MB.
- ZIP merupakan arsip cadangan, belum menyediakan pemulihan otomatis.

## 5. Audit indeks Foreign Key

Pemeriksaan database menemukan 18 relasi Foreign Key pada schema public.

Hasil:
- 18/18 relasi memiliki indeks yang sesuai.
- Tidak diperlukan penambahan indeks.
- Performance Advisor menemukan 10 indeks yang belum tercatat digunakan.

Indeks yang belum digunakan tidak dihapus karena statistik pemakaian database yang masih kecil belum cukup untuk menyimpulkan bahwa indeks tersebut tidak diperlukan.

## 6. Audit final

Hasil pemeriksaan:
- RLS: 10/10 tabel aktif.
- Kebijakan akses: 10/10 tabel memiliki kebijakan.
- Storage privat: 2/2 bucket.
- Health Advisor: tidak ada temuan.

### Catatan keamanan tertunda

1. Fungsi public.sps_usage_metrics() terdeteksi sebagai SECURITY DEFINER yang dapat dipanggil role authenticated. Fungsi ini memang digunakan panel kapasitas dan memiliki pemeriksaan auth.uid() serta pembatasan Admin aktif. Jangan mencabut akses EXECUTE tanpa menyiapkan pengganti yang aman.
2. Leaked Password Protection masih nonaktif. Pengaktifan ditunda sampai upgrade paket Supabase sesuai keputusan pemilik proyek.

## 7. Rekomendasi operasional

- Buat cadangan ZIP secara berkala.
- Buat cadangan sebelum perubahan besar.
- Simpan ZIP di lokasi aman karena berisi data pribadi dan keuangan.
- Jangan pernah memasukkan Secret Key atau Service Role Key ke frontend.
- Periksa Supabase Usage secara berkala.
- Uji kembali fitur yang terdampak setelah perubahan database.

## Status akhir

Audit Tahap 1–5 telah dilaksanakan berdasarkan hasil pemeriksaan dan pengujian yang tersedia pada 10 Desember 2026.

Catatan keamanan tertunda tetap menjadi pekerjaan lanjutan dan tidak diubah dalam audit ini.
