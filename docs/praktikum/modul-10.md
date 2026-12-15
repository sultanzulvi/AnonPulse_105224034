# Dokumen Teknis Modul 10 — Autentikasi dan Otorisasi

Nama/NIM : Sultan Zulvi Risda / 105224034  
Repositori : https://github.com/sultanzulvi/AnonPulse_105224034.git  
Pustaka : `better-auth 1.7.30`

---

## 1. Rancangan Autentikasi

- **Metode masuk:** Email dan kata sandi menggunakan Better Auth (`emailAndPassword: { enabled: true }`) yang dikonfigurasi pada `src/lib/auth.ts` dan dilayani melalui Route Handler tunggal `src/app/api/auth/[...all]/route.ts` (`toNextJsHandler(auth)`). Alur daftar, masuk, dan keluar di antarmuka menggunakan Next.js Server Actions (`src/app/(auth)/actions.ts`) dengan pesan galat masuk yang netral (`"Email atau kata sandi salah."`) baik ketika validasi Zod gagal maupun saat `isAPIError` terjadi, guna mencegah enumerasi email (OWASP A07:2025).
- **Strategi sesi, masa berlaku, dan atribut cookie:**
  - Sesi disimpan secara *stateful* di basis data PostgreSQL pada tabel `session` melalui adaptor Prisma 7 (`prismaAdapter(prisma, { provider: "postgresql" })`), sehingga sesi dapat langsung dicabut di server dengan menghapus barisnya.
  - Masa berlaku bawaan sesi adalah **7 hari** (`Max-Age=604800`).
  - Peramban hanya menerima token acak melalui cookie `better-auth.session_token` dengan atribut `HttpOnly; SameSite=Lax; Path=/` (serta `Secure` otomatis pada lingkungan produksi HTTPS).
  - Plugin `nextCookies()` dipasang sebagai elemen terakhir array `plugins` di `src/lib/auth.ts` agar cookie sesi terpasang otomatis ketika `auth.api.signInEmail` / `auth.api.signUpEmail` dipanggil dari Server Action.
- **Algoritma hash kata sandi & batas panjang:**
  - Kata sandi tidak pernah disimpan sebagai *plaintext*, dienkripsi bolak-balik, ataupun di-*hash* dengan fungsi cepat. Better Auth memakai fungsi *key derivation* lambat **`scrypt`** dengan *salt* unik per pengguna (diverifikasi di tabel `account`: kolom `password` tersimpan sebagai *salted hash* sepanjang 161 karakter dengan pemisah `:`).
  - Batas panjang kata sandi ditetapkan **8 sampai 128 karakter** (`minPasswordLength: 8`, `maxPasswordLength: 128`), diselaraskan antara konfigurasi Better Auth dan validasi Zod `SkemaDaftar`.
- **Pembuatan akun `ADMIN` & proteksi kolom `role`:**
  - Pendaftaran publik selalu menghasilkan peran `"PENGGUNA"`. Kolom `user.additionalFields.role` didefinisikan bertipe `["PENGGUNA", "ADMIN"]`, `required: false`, `defaultValue: "PENGGUNA"`, dan **`input: false`**. Pengaturan `input: false` memastikan Better Auth mengabaikan field `role` yang mungkin disisipkan penyerang lewat *payload* JSON langsung ke `/api/auth/sign-up/email`. Selain itu, skema Zod `SkemaDaftar` pada Server Action `daftar` hanya menerima `name`, `email`, dan `password` sehingga kunci asing seperti `role` otomatis dibuang.
  - Akun `ADMIN` hanya dapat dinaikkan secara *out-of-band* oleh operator server melalui skrip khusus `prisma/jadikan-admin.ts` (`npx tsx prisma/jadikan-admin.ts <email>`).

---

## 2. Matriks Akses

Entitas utama pada produk **AnonPulse** adalah `Laporan` (setara `Item` pada contoh modul) dengan dua peran: `PENGGUNA` (pelapor) dan `ADMIN` (Satgas / pengelola). Tabel matriks akses di bawah ini juga telah disalin ke [`docs/keamanan.md`](../keamanan.md).

### Tabel Izin `resource:aksi` (Deny by Default)

| Aksi / Izin (`resource:aksi`) | Tamu (Tanpa Sesi) | `PENGGUNA` | `ADMIN` |
| :--- | :---: | :---: | :---: |
| Melihat daftar pantau publik (`/pantau`, `GET /api/v1/laporan`) | Ya | Ya | Ya |
| Membuat laporan (`laporan:buat`) | Tidak (`401`) | Ya | Ya |
| Melihat / mengubah / menghapus laporan milik sendiri | Tidak (`401`) | Ya | Ya |
| Melihat / mengubah / menghapus laporan milik pengguna lain (`laporan:kelola-semua`) | Tidak (`401`) | Tidak (`404`) | Ya |
| Melihat daftar pengguna (`pengguna:lihat`, `GET /api/v1/pengguna`) | Tidak (`401`) | Tidak (`403`) | Ya |
| Mengubah peran pengguna (`pengguna:ubah-peran`) | Tidak (`401`) | Tidak (`403`) | Ya |

### Aturan Kepemilikan Objek & Kode Status Penolakan

- Model `Laporan` pada `prisma/schema.prisma` memiliki kolom opsional `pemilikId String?` yang merujuk ke `User.id` (`onDelete: Cascade`) dengan indeks `@@index([pemilikId])`. Kolom dibuat opsional agar data laporan lama (6 baris di basis data pengembangan) tidak gagal dimigrasi; laporan lama tanpa pemilik hanya dapat dikelola oleh `ADMIN`.
- Fungsi `cakupanLaporan(p)` di `src/lib/otorisasi.ts` mengembalikan `{}` jika `boleh(p, "laporan:kelola-semua")` (`ADMIN`), dan `{ pemilikId: p.id }` untuk `PENGGUNA`.
- Semantik kode status penolakan:
  - **`401 Unauthorized`** (`application/problem+json`): permintaan tanpa sesi atau sesi tidak valid.
  - **`403 Forbidden`** (`application/problem+json`): pengguna dikenali, tetapi perannya tidak memiliki izin pada matriks `IZIN`.
  - **`404 Not Found`** (`application/problem+json`): laporan tidak ada atau milik pengguna lain (di luar `cakupanLaporan(p)`).

---

## 3. Penegakan di Server

### Daftar Pintu Masuk dan Lapisan Pemeriksaan

| Lapisan / Jenis | Berkas & Pintu Masuk | Pemeriksaan Sesi | Pemeriksaan Izin | Pemeriksaan Kepemilikan |
| :--- | :--- | :--- | :--- | :--- |
| Proxy Optimistik | `src/proxy.ts` (`/dasbor/:path*`, `/admin/:path*`) | Cek keberadaan cookie `getSessionCookie(request)` (optimistik saja) | — | — |
| Data Access Layer | `src/lib/dal.ts` (`ambilSesi`, `sesiWajib`) | `auth.api.getSession({ headers: await headers() })` dibungkus React `cache`, memetakan peran non-`ADMIN` ke `PENGGUNA` | — | — |
| Halaman Server | `src/app/dasbor/page.tsx` (`DaftarMilik` dalam `<Suspense>`) | `sesiWajib()` (alihkan ke `/masuk` bila null) | — | `daftarLaporanMilik(p)` memakai `where: cakupanLaporan(p)` |
| Server Action | `src/app/dasbor/actions.ts` (`buatLaporan`) | `ambilSesi()` di baris awal | `boleh(p, "laporan:buat")` | Validasi Zod tanpa `pemilikId`; `buatLaporanMilik(p, data)` mengisi `pemilikId: p.id` dari sesi |
| Server Action | `src/app/dasbor/actions.ts` (`hapusLaporan`) | `ambilSesi()` di baris awal | Tercakup pada kepemilikan | `hapusLaporanMilik(p, id)` memakai `deleteMany({ where: { id, ...cakupanLaporan(p) } })` |
| Server Action | `src/app/(auth)/actions.ts` (`daftar`, `masuk`, `keluar`) | `signOut` membaca `headers()` | Zod membuang field `role`; Better Auth `input: false` | — |
| Route Handler | `src/app/api/v1/laporan/[id]/route.ts` (`GET`) | `ambilSesi()` $\rightarrow$ `401` | — | `findFirst({ where: { id, ...cakupanLaporan(p) } })` $\rightarrow$ `404` |
| Route Handler | `src/app/api/v1/laporan/[id]/route.ts` (`PATCH`) | `ambilSesi()` $\rightarrow$ `401` | — | `updateMany({ where: { id, ...cakupanLaporan(p) } })` $\rightarrow$ `404` |
| Route Handler | `src/app/api/v1/laporan/[id]/route.ts` (`DELETE`) | `ambilSesi()` $\rightarrow$ `401` | — | `hapusLaporanMilik(p, id)` $\rightarrow$ `404` (IDOR/tidak ada), `204` (sukses) |
| Route Handler | `src/app/api/v1/pengguna/route.ts` (`GET`) | `ambilSesi()` $\rightarrow$ `401` | `boleh(p, "pengguna:lihat")` $\rightarrow$ `403` | DTO minimal `{ id, name, email, role }` |

### Peran `src/proxy.ts` dan Hasil Uji Cookie Palsu

- Pada Next.js 16 (dengan struktur `src/app/`), `src/proxy.ts` hanya menjalankan pemeriksaan optimistik menggunakan `getSessionCookie(request)` untuk mengalihkan tamu tanpa cookie dari `/dasbor/:path*` dan `/admin/:path*` ke `/masuk` tanpa melakukan kueri basis data. Rute `/masuk`, `/daftar`, dan `/api/auth` tidak dimasukkan ke `matcher` guna mencegah *redirect loop*.
- Merujuk dokumentasi Next.js dan kasus **CVE-2025-29927**, *middleware/proxy* tidak boleh menjadi satu-satunya pagar keamanan karena cookie mudah dipalsukan dan batas *proxy* berpotensi dilewati. Oleh karena itu, pemeriksaan sesi sejati, izin, dan kepemilikan tetap ditegakkan di DAL (`src/lib/dal.ts`), setiap Server Action, dan setiap Route Handler.
- **Hasil pengujian langsung terhadap `/dasbor`:**
  1. **Tamu tanpa cookie ke `GET /dasbor`:** dijawab `HTTP 307 Temporary Redirect` dengan `location: /masuk` oleh `src/proxy.ts`.
  2. **Cookie palsu (`Cookie: better-auth.session_token=palsu`) ke `GET /dasbor`:** lolos `src/proxy.ts` (karena cookie dengan nama tersebut ada), tetapi `sesiWajib()` di `src/lib/dal.ts` memverifikasi token ke basis data, mendeteksi sesi tidak sah, dan tetap mengalihkan ke `/masuk` dengan nol data laporan bocor.
  3. **Sesi `PENGGUNA` (`b@contoh.test`) ke `GET /dasbor`:** `HTTP 200`, peran aktif `PENGGUNA`, hanya melihat `"Belum ada laporan dalam cakupan Anda."` (6 laporan lama/pihak lain tidak tampil).
  4. **Sesi `ADMIN` (`admin@contoh.test`) ke `GET /dasbor`:** `HTTP 200`, peran aktif `ADMIN`, melihat seluruh 6 laporan di basis data.

---

## 4. Bukti Uji Akses Tidak Sah

### Tabel Skenario Pengujian (10 Uji Vitest + Uji Manual `curl`)

| No | Peran / Sesi | Permintaan / Target | Status / Hasil Diharapkan | Status / Hasil Aktual | Keterangan |
| :-: | :--- | :--- | :--- | :--- | :---: |
| 1 | Tamu (`null`) | `DELETE /api/v1/laporan/{id}` | `401` | `401` | Lulus (Vitest) |
| 2 | `PENGGUNA B` (IDOR) | `DELETE /api/v1/laporan/{id}` (milik A) | `404` | `404` | Lulus (Vitest) |
| 3 | `PENGGUNA A` (Pemilik) | `DELETE /api/v1/laporan/{id}` (milik A) | `204` | `204` | Lulus (Vitest) |
| 4 | `ADMIN` | `DELETE /api/v1/laporan/{id}` (milik A) | `204` | `204` | Lulus (Vitest) |
| 5 | Tamu (`null`) | `GET /api/v1/pengguna` | `401` | `401` | Lulus (Vitest & `curl`) |
| 6 | `PENGGUNA A` | `GET /api/v1/pengguna` | `403` | `403` | Lulus (Vitest & `curl`) |
| 7 | `ADMIN` | `GET /api/v1/pengguna` | `200` (DTO minimal) | `200` (DTO minimal) | Lulus (Vitest & `curl`) |
| 8 | Tamu (`null`) | Server Action `hapusLaporan` langsung | `"Silakan masuk terlebih dahulu."`, sisa `1` | `"Silakan masuk terlebih dahulu."`, sisa `1` | Lulus (Vitest) |
| 9 | `PENGGUNA B` (IDOR) | Server Action `hapusLaporan` langsung (milik A) | `"Laporan tidak ditemukan."`, sisa `1` | `"Laporan tidak ditemukan."`, sisa `1` | Lulus (Vitest) |
| 10 | `PENGGUNA A` (Pemilik) | Server Action `hapusLaporan` langsung (milik A) | `"Laporan dihapus."`, sisa `0` | `"Laporan dihapus."`, sisa `0` | Lulus (Vitest) |
| 11 | Injeksi peran | `POST /api/auth/sign-up/email` dengan `"role":"ADMIN"` | Ditolak atau tersimpan `"PENGGUNA"` | Tersimpan `"role":"PENGGUNA"` | Lulus (`curl` & DB) |

### Keluaran `npx vitest run` (10 Uji Akses Tidak Sah Lulus & 30/30 Total Lulus)

```text
$ npx vitest run tests/api/akses-laporan.test.ts tests/aksi/hapus-laporan.test.ts

 RUN  v5.1.2 C:/Kuliah/Sem5/Aplikasi/anonpulse

 ✓ tests/aksi/hapus-laporan.test.ts (3 tests) 444ms
   ✓ Server Action hapusLaporan dipanggil langsung (3)
     ✓ tanpa sesi 403ms
 ✓ tests/api/akses-laporan.test.ts (7 tests) 526ms
   ✓ DELETE /api/v1/laporan/{id} (4)
     ✓ tanpa sesi menghasilkan 401 410ms

 Test Files  2 passed (2)
      Tests  10 passed (10)
```

Seluruh rangkaian uji proyek (Modul 9 + Modul 10) juga lulus 100%:

```text
$ npx vitest run

 RUN  v5.1.2 C:/Kuliah/Sem5/Aplikasi/anonpulse

 ✓ tests/aksi/hapus-laporan.test.ts (3 tests)
 ✓ tests/api/akses-laporan.test.ts (7 tests)
 ✓ tests/api/laporan-id.test.ts (8 tests)
 ✓ tests/api/laporan.test.ts (6 tests)
 ✓ tests/eksternal/cuaca.test.ts (4 tests)
 ✓ tests/api/cuaca.test.ts (2 tests)

 Test Files  6 passed (6)
      Tests  30 passed (30)
```

### Keluaran Uji Regresi IDOR (Filter Kepemilikan `cakupanLaporan` Dilepas Sementara)

Saat `cakupanLaporan` pada `src/lib/otorisasi.ts` diubah sementara menjadi `return {};`, kedua skenario uji IDOR (Route Handler dan Server Action) langsung gagal:

```text
 ❯ tests/api/akses-laporan.test.ts (7 tests | 1 failed) 506ms
   ❯ DELETE /api/v1/laporan/{id} (4)
     ✓ tanpa sesi menghasilkan 401 384ms
     × pengguna lain (IDOR) menghasilkan 404 33ms
     ✓ pemilik menghasilkan 204 15ms
     ✓ admin menghasilkan 204 14ms
   ✓ GET /api/v1/pengguna (3)
     ✓ sesi null menghasilkan 401 14ms
     ✓ sesi { id: 'uji-a', peran: 'PENGGUNA' } menghasilkan 403 14ms
     ✓ sesi { id: 'uji-admin', peran: 'ADMIN' } menghasilkan 200 29ms
 ❯ tests/aksi/hapus-laporan.test.ts (3 tests | 1 failed) 547ms
   ❯ Server Action hapusLaporan dipanggil langsung (3)
     ✓ tanpa sesi 495ms
     × pengguna lain (IDOR) 30ms
     ✓ pemilik 16ms

FAIL  tests/aksi/hapus-laporan.test.ts > Server Action hapusLaporan dipanggil langsung > pengguna lain (IDOR)
AssertionError: expected 'Laporan dihapus.' to be 'Laporan tidak ditemukan.'

FAIL  tests/api/akses-laporan.test.ts > DELETE /api/v1/laporan/{id} > pengguna lain (IDOR) menghasilkan 404
AssertionError: expected 204 to be 404

 Test Files  2 failed (2)
      Tests  2 failed | 8 passed (10)
```

Setelah `cakupanLaporan` dikembalikan, seluruh 30 uji kembali lulus.

### Keluaran `curl -i` (`401`, `403`, `200`) & Uji Injeksi `role=ADMIN`

#### a. `GET /api/v1/pengguna` tanpa sesi (`401`)
```http
HTTP/1.1 401 Unauthorized
content-type: application/problem+json

{"type":"about:blank","title":"Unauthorized","status":401,"detail":"Silakan masuk terlebih dahulu."}
```

#### b. `GET /api/v1/pengguna` dengan sesi `PENGGUNA` (`a@contoh.test`, `403`)
```http
HTTP/1.1 403 Forbidden
content-type: application/problem+json

{"type":"about:blank","title":"Forbidden","status":403,"detail":"Peran Anda tidak memiliki izin ini."}
```

#### c. `GET /api/v1/pengguna` dengan sesi `ADMIN` (`admin@contoh.test`, `200`, DTO minimal)
```http
HTTP/1.1 200 OK
content-type: application/json

{"data":[{"id":"haYIhRexG726FbEluE1rT51lS8Z1YXuU","name":"Pengguna A","email":"a@contoh.test","role":"PENGGUNA"},{"id":"oz99b9qpEKqquSoEcCEgVpIhXzIjmEoY","name":"Pengguna B","email":"b@contoh.test","role":"PENGGUNA"},{"id":"2qcMtqTac5rtr8KjlLVDSq2aQTxV8hz2","name":"Admin Uji","email":"admin@contoh.test","role":"ADMIN"},{"id":"aGY6NnRsSHx5tdeECGvDzfDkz6uWIyDc","name":"Penyusup","email":"penyusup@contoh.test","role":"PENGGUNA"}]}
```

#### d. Uji injeksi peran (`POST /api/auth/sign-up/email` dengan `"role":"ADMIN"`)
```http
HTTP/1.1 200 OK
content-type: application/json
set-cookie: better-auth.session_token=<REDACTED>; Max-Age=604800; Path=/; HttpOnly; SameSite=Lax

{"token":"<REDACTED>","user":{"name":"Penyusup","email":"penyusup@contoh.test","emailVerified":false,"image":null,"createdAt":"2026-12-15T07:12:39.212Z","updatedAt":"2026-12-15T07:12:39.212Z","role":"PENGGUNA","id":"aGY6NnRsSHx5tdeECGvDzfDkz6uWIyDc"}}
```

---

## 5. Keputusan Teknis

1. **Pemilihan Better Auth 1.x (`1.7.30`) dibanding Auth.js v5 (`next-auth@beta`):**
   - **Stabilitas & dukungan jangka panjang:** Better Auth 1.x sudah berstatus rilis stabil dengan dukungan resmi untuk Next.js 16 (`nextCookies`, `toNextJsHandler`, `getSessionCookie`) dan Prisma 7 (`prismaAdapter`), sedangkan Auth.js v5 masih berstatus beta dan sejak September 2025 pengembangannya dikelola tim Better Auth.
   - **Keamanan bawaan untuk produk bersama:** Better Auth menyediakan autentikasi *email + password* siap pakai dengan *hashing* `scrypt` (rekomendasi OWASP Password Storage Cheat Sheet), manajemen sesi *stateful* di basis data PostgreSQL sehingga sesi dapat segera dicabut (*revocation*), serta fitur `additionalFields` dengan opsi `input: false` untuk mencegah *mass-assignment* peran. Konsekuensinya bagi produk bersama adalah penambahan 4 tabel standar (`user`, `session`, `account`, `verification`) dan kewajiban sinkronisasi migrasi ke basis data pengembangan maupun basis data uji.
2. **Pemilihan status `404 Not Found` dibanding `403 Forbidden` untuk akses objek milik pengguna lain:**
   - Mengembalikan `403 Forbidden` ketika `PENGGUNA B` mencoba mengakses atau menghapus `Laporan` dengan ID milik `PENGGUNA A` secara tidak langsung mengonfirmasi bahwa ID laporan tersebut eksis di basis data (*existence oracle* / enumerasi ID, OWASP A01:2025 Broken Access Control).
   - Dengan menerapkan filter kepemilikan langsung pada klausa `where` (`findFirst`, `updateMany`, `deleteMany` memakai `cakupanLaporan(p)`) dan mengembalikan `404 Not Found` saat tidak ada baris yang cocok, penyerang tidak dapat membedakan antara ID yang memang tidak ada dengan ID milik pengguna lain. Status `403 Forbidden` hanya digunakan pada sumber daya tingkat peran seperti `GET /api/v1/pengguna` yang memang diketahui keberadaannya namun dilarang bagi peran `PENGGUNA`.

---

## 6. Kendala dan Penyelesaian

1. **`npx auth@latest generate` gagal memuat konfigurasi karena `import "server-only"`:**
   - **Penyebab:** `src/lib/prisma.ts` mengimpor `"server-only"` pada baris pertama sehingga CLI Better Auth yang berjalan di luar *runtime* Next.js menolak memuat modul tersebut.
   - **Penyelesaian:** Melepas sementara `import "server-only"` saat menjalankan `npx auth@latest generate --yes`, lalu langsung mengembalikannya begitu model `User`, `Session`, `Account`, dan `Verification` selesai ditulis ke `prisma/schema.prisma`.
2. **Penanganan migrasi non-destruktif pada basis data pengembangan (`anonpulse_db`):**
   - **Penyebab:** Pada `anonpulse_db`, migrasi lama `20261105110317_init` sebelumnya belum tercatat di `_prisma_migrations` karena sinkronisasi skema sempat dilakukan lewat `db push` di Modul 6. Menjalankan `prisma migrate dev` secara langsung berisiko memicu reset dan menghapus 6 data laporan pengembangan.
   - **Penyelesaian:** Membuat berkas migrasi `prisma/migrations/20261215070200_auth_dan_pemilik/migration.sql` dari keluaran `prisma migrate diff` resmi, menandai `20261105110317_init` sebagai *applied* via `npx prisma migrate resolve --applied`, lalu menjalankan `npx prisma migrate deploy` pada `anonpulse_db` dan `produk_test` serta `npx prisma generate`. Seluruh 6 baris data pengembangan tetap utuh.
3. **Konflik berkas lama Modul 5 (`src/app/masuk/page.tsx` dan `proxy.ts` di akar proyek):**
   - **Penyebab:** Proyek sudah memiliki `src/app/masuk/page.tsx` (konflik rute ganda dengan `src/app/(auth)/masuk/page.tsx`) dan `proxy.ts` di akar proyek yang memeriksa cookie `sesi` (bentrok dengan `src/proxy.ts` yang seharusnya sejajar dengan `src/app/` sesuai konvensi Next.js 16).
   - **Penyelesaian:** Menghapus `src/app/masuk/page.tsx` dan `proxy.ts` lama di akar proyek sehingga rute `/masuk` dilayani tunggal oleh `src/app/(auth)/masuk/page.tsx` dan pemeriksaan optimistik dijalankan oleh `src/proxy.ts`.
4. **Penyesuaian uji Modul 9 pada `tests/api/laporan-id.test.ts` dan penamaan placeholder `it.each`:**
   - **Penyebab:** Setelah `GET/PATCH/DELETE /api/v1/laporan/[id]` dilindungi `ambilSesi()`, uji kontrak Modul 9 perlu meniru sesi `ADMIN` agar tidak memanggil `headers()` di luar *request scope*; selain itu format tuple `it.each` sempat menampilkan `NaN` karena urutan argumen placeholder `%i`.
   - **Penyelesaian:** Menambahkan mock `@/lib/dal` (sesi `ADMIN`) pada `tests/api/laporan-id.test.ts` dan menggunakan objek bernama (`$nama menghasilkan $status`) pada `tests/api/akses-laporan.test.ts`.

---

## 7. Catatan Pemanfaatan AI

- **Alat:** Google Antigravity (asisten agen pemrograman).
- **Ringkasan perintah utama per tahap:**
  1. **Persiapan:** Verifikasi lulus uji Modul 9, sinkronisasi `main` & branch `praktikum/modul-10`, instalasi `better-auth`, pencatatan versi di `README.md`, serta pembangkitan `BETTER_AUTH_SECRET` via `openssl rand -base64 32` ke `.env` dan kunci kosong ke `.env.example`.
  2. **Checkpoint 1:** Pembuatan `src/lib/auth.ts`, `src/app/api/auth/[...all]/route.ts`, generate skema Better Auth, penambahan relasi `pemilikId` pada model `Laporan`, migrasi ke basis data pengembangan & uji, serta `npx prisma generate`.
  3. **Checkpoint 2:** Pembuatan Server Actions (`src/app/(auth)/actions.ts`), formulir & halaman `/masuk` dan `/daftar`, `TombolKeluar` di navbar, skrip `prisma/jadikan-admin.ts`, pendaftaran akun uji, promosi `ADMIN`, dan uji injeksi `role=ADMIN`.
  4. **Checkpoint 3:** Pembuatan matriks akses `src/lib/otorisasi.ts`, DAL `src/lib/dal.ts`, proxy optimistik `src/proxy.ts`, layanan berkepemilikan `src/lib/layanan/laporan.ts`, dan halaman `src/app/dasbor/page.tsx`.
  5. **Checkpoint 4:** Perlindungan Server Actions dasbor (`src/app/dasbor/actions.ts`), `FormHapusLaporan`, penyambungan `/lapor`, perlindungan `GET/PATCH/DELETE /api/v1/laporan/[id]`, pembuatan `GET /api/v1/pengguna`, dan uji `curl -i` untuk `401/403/200`.
  6. **Checkpoint 5 & Dokumentasi:** Pembuatan `tests/data-uji.ts`, `tests/api/akses-laporan.test.ts`, `tests/aksi/hapus-laporan.test.ts`, uji regresi IDOR, serta penyusunan `docs/keamanan.md` dan `docs/praktikum/modul-10.md`.
- **Bagian yang digunakan & disesuaikan:** Seluruh contoh modul yang memakai entitas generik `Item` disesuaikan konsisten menjadi entitas produk `Laporan` (`cakupanLaporan`, `daftarLaporanMilik`, `hapusLaporanMilik`, `buatLaporanMilik`, `/api/v1/laporan/[id]`), serta penempatan `src/proxy.ts` diverifikasi terhadap dokumentasi resmi Next.js 16 di `node_modules/next/dist/docs/`.
- **Cara verifikasi:**
  - Pemeriksaan statis: `npx tsc --noEmit` (0 error) dan `npm run lint` (0 error).
  - Pengujian otomatis: `npx vitest run` (6 berkas uji, 30/30 lulus, termasuk 10 uji akses tidak sah) serta uji regresi IDOR yang terbukti gagal (`expected 204 to be 404` dan `expected 'Laporan dihapus.' to be 'Laporan tidak ditemukan.'`) saat `cakupanLaporan` dilepas sementara.
  - Pengujian langsung ke server lokal & PostgreSQL: `curl -i` ke `/api/auth/get-session` (`null`), `POST /api/auth/sign-up/email` dengan injeksi `role=ADMIN` (tersimpan `PENGGUNA`), uji tamu & cookie palsu pada `/dasbor`, serta `curl -i` ke `/api/v1/pengguna` (`401`, `403`, `200`).
  - Pemeriksaan keamanan repositori: `git check-ignore -v .env` dan `git status` memastikan `.env`, `.env.local`, dan `.env.test` tidak ikut di-commit, serta tidak ada nilai cookie sesi atau secret yang bocor pada dokumentasi.
