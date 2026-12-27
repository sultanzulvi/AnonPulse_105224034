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


---

## Evaluasi Risiko dan Bukti Verifikasi OWASP Top 10:2025 (Modul 11)

Tabel berikut merangkum enam kategori risiko OWASP Top 10:2025 (tujuh titik uji) yang telah direproduksi, dimitigasi, dan diverifikasi pada produk **AnonPulse** di lingkungan lokal (`http://localhost:3000`).

| Kategori | Ancaman pada produk | Kontrol | Bukti sebelum | Bukti sesudah |
| :--- | :--- | :--- | :--- | :--- |
| **A01** (Broken Access Control) | Pengguna lain (`budi@contoh.test`) mengubah judul laporan ID `7` milik `ani@contoh.test` lewat `PATCH /api/v1/laporan/[id]` (IDOR). | Validasi `id` & `z.strictObject` (`422`), `prisma.laporan.updateMany` dengan cakupan `p.peran === "ADMIN" ? {} : { pemilikId: p.id }`, respons `404` bila `count === 0`, dan uji regresi Vitest. | [bukti/a01-sebelum.txt](bukti/a01-sebelum.txt) (`HTTP/1.1 200 OK`, judul berubah menjadi `"Diubah oleh Budi"`) | [bukti/a01-sesudah.txt](bukti/a01-sesudah.txt) (`HTTP/1.1 404 Not Found`), Ani & Admin `200`, serta [tests/api/laporan-idor.test.ts](../tests/api/laporan-idor.test.ts) (`3/3` lulus) |
| **A05 SQL** (Injection) | Payload `%' OR 1=1 -- ` pada pencarian `GET /api/v1/laporan?q=` mengubah klausa `WHERE` sehingga laporan tersembunyi (`tersedia: false`, ID `8`) ikut bocor. | Mengganti `$queryRawUnsafe` dengan *query builder* `prisma.laporan.findMany` (`contains`, `mode: "insensitive"`, `take: 50`) di `src/lib/dal/laporan.ts` dan batas `q` maks. 50 karakter dengan Zod. | [bukti/a05-sql-sebelum.txt](bukti/a05-sql-sebelum.txt) (8 baris tampil termasuk ID `8` dengan `tersedia: false`) | [bukti/a05-sql-sesudah.txt](bukti/a05-sql-sesudah.txt) (`[]` array kosong; `q > 50` karakter dijawab `400`) |
| **A05 XSS** (Stored XSS) | Payload `<img src=x onerror="alert('XSS ' + document.domain)">` di `laporan.deskripsi` dieksekusi browser saat dirender dengan `dangerouslySetInnerHTML` pada `/pantau/[id]`. | Menghapus `dangerouslySetInnerHTML`, merender `{laporan.deskripsi}` sebagai teks React standar dengan `whitespace-pre-line`, dan memeriksa `git grep` pada `src/` kosong. | [bukti/a05-xss-sebelum.txt](bukti/a05-xss-sebelum.txt) (HTML mentah `<img src=x onerror=...>` tersisip); tangkapan layar PNG dialog browser: **BELUM ADA** | [bukti/a05-xss-sesudah.txt](bukti/a05-xss-sesudah.txt) (HTML ter-*escape* `&lt;img ...&gt;`); tangkapan layar PNG tampilan teks browser: **BELUM ADA** |
| **A02** (Security Misconfiguration) | Header keamanan (`CSP`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`) hilang dan `X-Powered-By: Next.js` bocor pada respons HTTP. | `poweredByHeader: false` dan `headers()` (`source: "/(.*)"`) pada `next.config.ts` dengan CSP statis (`'unsafe-eval'` hanya saat `development`), diverifikasi dengan `scripts/cek-header.mjs`. | [bukti/a02-sebelum.txt](bukti/a02-sebelum.txt) (4 header `HILANG`, `BOCOR x-powered-by: Next.js`, exit `1`) | [bukti/a02-sesudah.txt](bukti/a02-sesudah.txt) (keempat header `OK`, tanpa `x-powered-by`, exit `0`) |
| **A03** (Software Supply Chain Failures) | Dependensi rentan (termasuk `cross-spawn` critical dan `semver` moderate) pada pohon paket serta risiko kebocoran rahasia di Git / `NEXT_PUBLIC_`. | Audit secrets (hanya `.env.example` terlacak, riwayat `.env`/`.env.local` kosong, `NEXT_PUBLIC_` kosong, `BETTER_AUTH_SECRET` acak $\ge$ 32 karakter), `npm audit fix` tanpa `--force`, `npm ci`, dan `npm audit signatures`. | [bukti/a03-sebelum.txt](bukti/a03-sebelum.txt) (`7 vulnerabilities: 2 moderate, 4 high, 1 critical`) | [bukti/a03-sesudah.txt](bukti/a03-sesudah.txt) (`0 critical`; 5 tersisa ditriase karena butuh `--force` ke `prisma@8.0.1` / `next@16.5.3`; `559` *verified signatures*; `next@16.4.2`) |
| **A07** (Authentication Failures) | Serangan tebak kata sandi (*brute force*) berulang pada `/api/auth/sign-in/email` tidak dibatasi saat pengembangan. | Mengaktifkan `rateLimit` di `src/lib/auth.ts` (`enabled: true`, `customRules["/sign-in/email"]: { window: 60, max: 5 }`) dengan pesan galat identik untuk akun ada vs tidak ada. | [bukti/a07-sebelum.txt](bukti/a07-sebelum.txt) (8×`401` tanpa pembatasan) | [bukti/a07-sesudah.txt](bukti/a07-sesudah.txt) (5×`401`, 3×`429`) dan [bukti/a07-sesudah-header.txt](bukti/a07-sesudah-header.txt) (`HTTP/1.1 429 Too Many Requests`, `x-retry-after: 60`) |
| **A09** (Security Logging & Alerting Failures) | Percobaan login gagal dan penolakan akses IDOR tidak meninggalkan jejak log keamanan terstruktur yang aman dari *log injection*. | Modul `src/lib/log-keamanan.ts` (`catatKejadian` JSON satu baris, `samarkanEmail`) dipanggil pada `hooks.after` Better Auth (`login_gagal`) dan `PATCH`/`DELETE` `/api/v1/laporan/[id]` (`akses_ditolak`) tanpa kata sandi, token, atau cookie. | Tidak ada baris log JSON `login_gagal` maupun `akses_ditolak` pada log server sebelum mitigasi | [bukti/a09-sesudah.txt](bukti/a09-sesudah.txt) (5 baris JSON `login_gagal` dengan `b***@contoh.test` dan 1 baris JSON `akses_ditolak` dengan `userId` & `laporanId: 7`) |


---

## Audit Dependensi & Otomasi Pengujian (Modul 12)

- **Bukti audit produksi (`npm audit --omit=dev --audit-level=high`):** Tersimpan di [bukti/audit-modul-12.txt](bukti/audit-modul-12.txt) (kode keluar `1`).
- **Tindak lanjut temuan `high`/`critical`:**
  - Kerentanan **critical** (`0`) sudah kosong sejak perbaikan Modul 11.
  - Empat temuan `high` (`effect` $\rightarrow$ `@prisma/config` $\rightarrow$ `prisma`, dan `mysql2` $\rightarrow$ `prisma`) hanya memiliki perbaikan melalui `npm audit fix --force` yang memaksa kenaikan versi mayor *breaking* ke `prisma@8.0.1` (sementara stack proyek menggunakan Prisma 7.x). `prisma` hanya berjalan sebagai CLI pada `devDependencies`, dan `mysql2` tidak digunakan karena AnonPulse memakai PostgreSQL 18 (`@prisma/adapter-pg`).
  - Satu temuan `moderate` pada `next@16.4.2` tidak dinaikkan paksa dengan `--force` dan dijadwalkan pembaruan minor teruji ke `16.5.x` pada milestone berikutnya.
- **Pemantauan dependensi otomatis:** [`.github/dependabot.yml`](../.github/dependabot.yml) diaktifkan (`package-ecosystem: "npm"`, `directory: "/"`, jadwal `weekly`, batas `5` pull request).
- **Verifikasi otomatis lintas lapisan:** Unit test (`38` uji), integration test DAL (`5` uji terhadap `produk_uji`), cakupan kode (`86.31%` lines / `76%` branches), dan E2E Playwright (`3` setup + `6` chromium termasuk skenario `401`/`403`/`404` & alur tambah laporan).
