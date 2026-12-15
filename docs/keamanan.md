# Kebijakan Keamanan & Matriks Akses — AnonPulse

Dokumen ini memuat matriks kontrol akses berbasis peran (*Role-Based Access Control* / RBAC) dan aturan kepemilikan objek pada platform pelaporan insiden kampus **AnonPulse** (entitas utama: `Laporan`, peran: `PENGGUNA` dan `ADMIN`).

## Matriks Akses (`resource:aksi`)

Prinsip yang diterapkan adalah ***deny by default*** (izin yang tidak tercantum otomatis ditolak) dan ***least privilege*** (setiap peran hanya menerima izin minimum yang diperlukan). Sumber kebenaran tunggal matriks ini didefinisikan di `src/lib/otorisasi.ts`.

| Aksi / Izin (`resource:aksi`) | Tamu (Tanpa Sesi) | `PENGGUNA` (Pelapor) | `ADMIN` (Satgas / Pengelola) |
| :--- | :---: | :---: | :---: |
| Melihat daftar pantau publik (`/pantau`, `GET /api/v1/laporan`) | Ya | Ya | Ya |
| Membuat laporan (`laporan:buat`) | Tidak (`401`) | Ya | Ya |
| Melihat / mengubah / menghapus laporan milik sendiri | Tidak (`401`) | Ya | Ya |
| Melihat / mengubah / menghapus laporan milik pengguna lain (`laporan:kelola-semua`) | Tidak (`401`) | Tidak (`404`) | Ya |
| Melihat daftar pengguna (`pengguna:lihat`, `GET /api/v1/pengguna`) | Tidak (`401`) | Tidak (`403`) | Ya |
| Mengubah peran pengguna (`pengguna:ubah-peran`) | Tidak (`401`) | Tidak (`403`) | Ya |

## Aturan Kepemilikan Objek (`pemilikId`)

- Model `Laporan` menyimpan kolom opsional `pemilikId String?` yang berelasi ke `User.id` (`onDelete: Cascade`) dengan indeks `@@index([pemilikId])`.
- Saat membuat laporan melalui `buatLaporanMilik(p, data)`, nilai `pemilikId` **selalu diambil dari sesi server** (`p.id`), tidak pernah dari *body* permintaan atau input formulir.
- Cakupan kueri ditegakkan pada fungsi `cakupanLaporan(p)` di `src/lib/otorisasi.ts`:
  - Untuk `ADMIN` (pemegang izin `"laporan:kelola-semua"`): mengembalikan `{}` (akses seluruh laporan, termasuk laporan lama dengan `pemilikId = null`).
  - Untuk `PENGGUNA`: mengembalikan `{ pemilikId: p.id }` sehingga kueri `findMany`, `findFirst`, `updateMany`, dan `deleteMany` hanya menyentuh laporan miliknya sendiri.

## Semantik Kode Status Penolakan

- **`401 Unauthorized`** (`application/problem+json`): pengguna belum masuk atau cookie/sesi tidak valid.
- **`403 Forbidden`** (`application/problem+json`): pengguna terautentikasi, tetapi perannya tidak memiliki izin `resource:aksi` yang disyaratkan (contoh: `PENGGUNA` mengakses `GET /api/v1/pengguna`).
- **`404 Not Found`** (`application/problem+json`): objek tidak ada **atau** berada di luar cakupan kepemilikan pengguna (contoh: `PENGGUNA B` mengakses atau menghapus `Laporan` milik `PENGGUNA A`). Respons `404` dipakai agar penyerang tidak dapat memastikan keberadaan ID milik pengguna lain (*anti-enumeration* / mitigasi OWASP A01:2025 IDOR).
