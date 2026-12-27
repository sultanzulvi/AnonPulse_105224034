# Dokumen Teknis Modul 12 — Pengujian Otomatis

Nama/NIM : Sultan Zulvi Risda / 105224034  
Repositori : https://github.com/sultanzulvi/AnonPulse_105224034.git  

---

## 1. Strategi Pengujian

Pengujian otomatis pada **AnonPulse** (entitas utama `Laporan`, peran `PENGGUNA` dan `ADMIN`) disusun mengikuti **piramida pengujian**: banyak *unit test* cepat di dasar, *integration test* DAL terhadap PostgreSQL uji di tengah, dan sedikit *end-to-end (E2E) test* Playwright pada *build* produksi di puncak.

| Fitur Inti | Unit Test (Vitest — `unit`) | Integration Test (Vitest + `produk_uji`) | End-to-End Test (Playwright + `next start`) | Skenario Negatif Utama |
| :--- | :--- | :--- | :--- | :--- |
| **Pembuatan & validasi laporan** | `src/lib/skema.test.ts` (nilai batas 3 & 2 karakter, spasi, kategori, `z.strictObject`), `src/app/dasbor/actions.test.ts` (mock sesi & DAL) | `tests/integrasi/dal-laporan.test.ts` (`buatLaporanMilik` menulis `pemilikId` dari sesi ke PostgreSQL) | `e2e/laporan.spec.ts` (`pengguna1` mengisi `/lapor` lalu judul tampil di `/pantau`) | Field ekstra `pemilikId` (*mass assignment*) ditolak; `GET /lapor` tanpa login $\rightarrow$ `/masuk`; `POST /api/v1/laporan` tanpa login $\rightarrow$ `401` dan tidak menambah baris DB |
| **Kontrol akses RBAC & kepemilikan (IDOR)** | `src/lib/otorisasi.test.ts` (seluruh 8 baris matriks `boleh` + 2 uji `cakupanLaporan`), `src/app/dasbor/actions.test.ts` (`hapusLaporan`) | `tests/integrasi/dal-laporan.test.ts` (`daftarLaporanMilik`, `ambilLaporanMilik`, `hapusLaporanMilik` lintas akun A, B, dan ADMIN) | `e2e/akses.spec.ts` (`pengguna1` mengakses `GET /api/v1/laporan/9002` milik `pengguna2`) | `ambilLaporanMilik` pihak lain $\rightarrow$ `null`; `hapusLaporanMilik` pihak lain $\rightarrow$ `false` (baris tetap `1`); `GET /api/v1/laporan/9002` $\rightarrow$ `404` tanpa judul `pengguna2` |
| **Endpoint admin, pencarian aman, & helper API** | `src/lib/problem.test.ts`, `src/lib/log-keamanan.test.ts`, `tests/eksternal/cuaca.test.ts` | `tests/integrasi/dal-laporan.test.ts` (`cariLaporan` normal vs *payload* SQLi `%' OR 1=1 -- `) | `e2e/akses.spec.ts` (`pengguna1` vs `admin` pada `GET /api/v1/pengguna`) | `pengguna1` mengakses `GET /api/v1/pengguna` $\rightarrow$ `403` tanpa bocoran `@uji.local`; `admin` $\rightarrow$ `200` (kontrol positif) |

### Alasan Pemilihan Lapisan
- **Unit test** dipilih untuk skema Zod, matriks RBAC, parser `problem.ts`, `log-keamanan.ts`, klien cuaca dengan `fetch` tiruan, dan Server Action (`buatLaporan`/`hapusLaporan`) dengan `vi.mock` karena berjalan dalam hitungan milidetik tanpa dependensi basis data maupun server HTTP.
- **Integration test** dipilih untuk fungsi DAL (`src/lib/layanan/laporan.ts` dan `src/lib/dal/laporan.ts`) agar klausa `WHERE` (`pemilikId`, `contains`, `tersedia`) benar-benar dibuktikan terhadap PostgreSQL 18 nyata pada `produk_uji`.
- **End-to-end test** dipilih untuk alur antarmuka penuh (`/masuk` $\rightarrow$ `/dasbor` $\rightarrow$ `/lapor` $\rightarrow$ `/pantau`) serta penegakan HTTP (`401`/`403`/`404` dan *redirect* `src/proxy.ts` + `sesiWajib()`), karena Vitest belum mendukung *async Server Component* secara penuh dan E2E membuktikan *build* produksi (`next build` + `next start`).

---

## 2. Konfigurasi dan Data Uji

- **Dua Project Vitest (`vitest.config.mts`):**
  - `unit`: `src/{lib,app,components}/**/*.test.{ts,tsx}` dan `tests/eksternal/**/*.test.ts` (tanpa menyentuh basis data).
  - `integrasi`: `tests/integrasi/**/*.test.ts`, memuat `.env.test` melalui `loadEnv(mode, process.cwd(), "")`, memakai `setupFiles: ["./tests/setup-integrasi.ts"]`, dan **`fileParallelism: false`**.
  - **Alasan `fileParallelism: false`:** Seluruh berkas *integration test* berbagi satu basis data `produk_uji` dan membersihkan tabel pada `beforeEach`. Jika berjalan paralel, satu berkas uji dapat menghapus akun atau laporan yang sedang dipakai berkas uji lain sehingga menimbulkan kegagalan acak (*flaky*).
- **Basis Data Uji Terpisah & Penjaga Berlapis:**
  - Semua *integration* dan *E2E test* memakai basis data khusus **`produk_uji`** (terpisah dari `anonpulse_db` pengembangan) yang dikonfigurasi pada `.env.test` (diabaikan `.gitignore`; contoh aman disimpan pada `.env.test.example`).
  - Tiga lapis penjaga menolak berjalan apabila nama basis data tidak memuat `_uji`:
    1. `scripts/cek-db-uji.ts` (dijalankan di awal `npm run db:uji` sebelum `prisma migrate reset --force`).
    2. `tests/setup-integrasi.ts` (menghentikan seluruh *project* `integrasi` bila `DATABASE_URL` tidak memuat `_uji`, sekaligus meniru `"server-only"` dan memanggil `prisma.$disconnect()` di `afterAll`).
    3. `pastikanDbUji()` pada `tests/fixture.ts` (dijalankan sebelum `bersihkanDb`, `buatAkunUji`, dan `buatLaporanUji`).
- **Fixture & Seed Sintetis (`tests/fixture.ts` & `prisma/seed-uji.ts`):**
  - Menggunakan domain cadangan `uji.local` dan kata sandi dari `process.env.SANDI_UJI` (tidak memakai data pribadi nyata).
  - Akun Better Auth dibuat lewat `auth.api.signUpEmail` agar *hash* `scrypt` di tabel `account` identik dengan runtime, lalu peran `ADMIN` dinaikkan lewat `prisma.user.update`.
  - `prisma/seed-uji.ts` menyiapkan 3 akun (`pengguna1@uji.local`, `pengguna2@uji.local`, `admin@uji.local`) dan 2 laporan dengan ID tetap (`9001` milik `pengguna1`, `9002` milik `pengguna2`) serta memajukan *sequence* PostgreSQL agar pembuatan laporan baru di E2E tidak bentrok ID.
- **Konfigurasi Playwright (`playwright.config.ts`):**
  - Memuat `.env.test` di awal berkas sehingga variabel uji diteruskan ke `webServer` (`npm run build && npx next start -p 3100`, `timeout: 180_000`, `reuseExistingServer: !process.env.CI`). Port `3100` dipakai agar tidak bertabrakan dengan server pengembangan di port `3000`.
  - `workers: 1` dan `fullyParallel: false` menjaga determinisme pada satu basis data `produk_uji`; `forbidOnly: !!process.env.CI` dan `retries: process.env.CI ? 2 : 0` menegakkan disiplin CI.
  - Project `setup` (`e2e/auth.setup.ts`) melakukan login sekali per akun dan menyimpan *session cookie* ke `playwright/.auth/<akun>.json` (`storageState`, dikecualikan di `.gitignore`), lalu project `chromium` bergantung pada `setup` dan memilih akun lewat `test.use({ storageState })` (atau `{ cookies: [], origins: [] }` untuk uji tanpa login).

---

## 3. Hasil Vitest

### Keluaran `npm run test:unit` dan `npm run test:integrasi` (Lulus 100%)

```text
> vitest run --coverage

 ✓  unit  src/lib/otorisasi.test.ts (10 tests) 20ms
 ✓  unit  src/lib/log-keamanan.test.ts (2 tests) 24ms
 ✓  unit  tests/eksternal/cuaca.test.ts (4 tests) 107ms
 ✓  unit  src/lib/problem.test.ts (4 tests) 114ms
 ✓  unit  src/lib/skema.test.ts (11 tests) 39ms
 ✓  unit  src/app/dasbor/actions.test.ts (7 tests) 94ms
 ✓  integrasi  tests/integrasi/dal-laporan.test.ts (5 tests) 3963ms
   ✓ DAL laporan dengan basis data produk_uji (5)
     ✓ daftarLaporanMilik hanya mengembalikan laporan milik pemanggil 1219ms
     ✓ mengambil laporan milik pengguna lain menghasilkan null 668ms
     ✓ menghapus laporan milik pengguna lain tidak menghapus apa pun 695ms
     ✓ ADMIN dapat melihat dan mengambil laporan milik pengguna lain 688ms
     ✓ buatLaporanMilik mengisi pemilikId dari sesi dan cariLaporan kebal SQLi 681ms

 Test Files  7 passed (7)
      Tests  43 passed (43)
```

### Bukti Uji Merah 1 — Merusak Kontrol Sumber Pemilik di `src/app/dasbor/actions.ts`
Saat pemanggilan `buatLaporanMilik(p, h.data)` diubah sementara menjadi `buatLaporanMilik({ ...p, id: String(fd.get("pemilikId")) }, h.data)`:

```text
 FAIL   unit  src/app/dasbor/actions.test.ts > Server Action buatLaporan > pemilik diambil dari sesi walaupun formulir mengirim pemilikId lain
AssertionError: expected "vi.fn()" to be called with arguments: [ …(2) ]

Received:

  1st vi.fn() call:

@@ -1,8 +1,8 @@
  [
    {
-     "id": "u-1",
+     "id": "u-2",
      "peran": "PENGGUNA",
    },

 Test Files  1 failed | 2 passed (3)
      Tests  1 failed | 25 passed (26)
```
Setelah kode dikembalikan, `npm run test:unit` kembali lulus seluruhnya.

### Bukti Uji Merah 2 — Menghapus Filter `pemilikId` pada `ambilLaporanMilik` di `src/lib/layanan/laporan.ts`
Saat `where: { id, ...cakupanLaporan(p) }` diubah sementara menjadi `where: { id }`:

```text
 FAIL   integrasi  tests/integrasi/dal-laporan.test.ts > DAL laporan dengan basis data produk_uji > mengambil laporan milik pengguna lain menghasilkan null
AssertionError: expected { id: 12, …(6) } to be null

- Expected:
null

+ Received:
{
  "deskripsi": "Data sintetis untuk pengujian otomatis Modul 12.",
  "id": 12,
  "judul": "Laporan rahasia B",
  "kategori": "perundungan",
  "pemilikId": "61BiwpWbISvfq6dJg3cXRSgIbsEZsJKL",
  "tersedia": true,
  "token": "TKN-UJI-AA84301D",
}

 Test Files  1 failed (1)
      Tests  1 failed | 3 passed (4)
```
Setelah filter `...cakupanLaporan(p)` dikembalikan, `npm run test:integrasi` kembali lulus seluruhnya.

---

## 4. Hasil Playwright

### Keluaran `CI=1 npx playwright test` (Lulus 9/9)

```text
Running 9 tests using 1 worker

  ok 1 [setup] › e2e\auth.setup.ts:6:3 › masuk sebagai pengguna1 (2.1s)
  ok 2 [setup] › e2e\auth.setup.ts:6:3 › masuk sebagai pengguna2 (894ms)
  ok 3 [setup] › e2e\auth.setup.ts:6:3 › masuk sebagai admin (865ms)
  ok 4 [chromium] › e2e\akses.spec.ts:6:3 › tanpa login › GET /lapor dialihkan ke /masuk (553ms)
  ok 5 [chromium] › e2e\akses.spec.ts:11:3 › tanpa login › POST /api/v1/laporan ditolak 401 dan tidak menambah data di basis data (556ms)
  ok 6 [chromium] › e2e\akses.spec.ts:40:3 › sebagai pengguna1 › GET /api/v1/pengguna ditolak 403 dan tidak memuat email (183ms)
  ok 7 [chromium] › e2e\akses.spec.ts:48:3 › sebagai pengguna1 › GET /api/v1/laporan/9002 ditolak 404 dan tidak memuat judul milik pengguna2 (172ms)
  ok 8 [chromium] › e2e\akses.spec.ts:60:3 › sebagai admin (kontrol positif) › GET /api/v1/pengguna menghasilkan 200 (154ms)
  ok 9 [chromium] › e2e\laporan.spec.ts:5:1 › pengguna menambah laporan dan melihatnya di halaman pantau (1.6s)

  9 passed (39.0s)
```

### Tabel Skenario Akses Tidak Sah & Kontrol Positif (`e2e/akses.spec.ts`)

| Skenario / Permintaan | Akun | Status / Hasil Diharapkan | Status / Hasil Aktual |
| :--- | :--- | :--- | :--- |
| `GET /lapor` | Tanpa login (`storageState` kosong) | Dialihkan ke `/masuk` | Dialihkan ke `/masuk` (Lulus) |
| `POST /api/v1/laporan` | Tanpa login (`storageState` kosong) | `401` dan jumlah data di DB tidak bertambah | `401`, `meta.total` tetap dan judul tidak tersimpan (Lulus) |
| `GET /api/v1/pengguna` | `pengguna1` (`PENGGUNA`) | `403` dan respons tidak memuat `@uji.local` | `403`, tidak memuat `@uji.local` (Lulus) |
| `GET /api/v1/laporan/9002` | `pengguna1` (`PENGGUNA`) | `404` dan tidak memuat `"Komposter kampus gedung B"` | `404`, tidak memuat judul milik `pengguna2` (Lulus) |
| `GET /api/v1/pengguna` | `admin` (`ADMIN`) | `200` (kontrol positif) | `200`, memuat 3 akun `@uji.local` (Lulus) |

### Tangkapan Layar Laporan HTML Playwright
`[ISI: tempelkan tangkapan layar dari npx playwright show-report (playwright-report/index.html) di sini]`

---

## 5. Cakupan Kode dan Audit Dependensi

### Ringkasan Cakupan Kode (`npm run test:cakupan` — Ambang: Lines 70%, Branches 60%)

```text
 % Coverage report from v8
------------------|---------|----------|---------|---------|-------------------
File              | % Stmts | % Branch | % Funcs | % Lines | Uncovered Line #s 
------------------|---------|----------|---------|---------|-------------------
All files         |   84.46 |       76 |      90 |   86.31 |                   
 app/dasbor       |   78.57 |    54.16 |     100 |   82.35 |                   
  actions.ts      |   78.57 |    54.16 |     100 |   82.35 | 52-60,88-94       
 lib              |     100 |    91.66 |     100 |     100 |                   
  log-keamanan.ts |     100 |      100 |     100 |     100 |                   
  otorisasi.ts    |     100 |      100 |     100 |     100 |                   
  problem.ts      |     100 |       90 |     100 |     100 | 47                
  skema.ts        |     100 |      100 |     100 |     100 |                   
 lib/dal          |   33.33 |      100 |      50 |   33.33 |                   
  laporan.ts      |   33.33 |      100 |      50 |   33.33 | 18-19             
 lib/eksternal    |     100 |      100 |     100 |     100 |                   
  cuaca.ts        |     100 |      100 |     100 |     100 |                   
 lib/layanan      |   54.54 |      100 |      80 |   54.54 |                   
  laporan.ts      |   54.54 |      100 |      80 |   54.54 | 10-29             
------------------|---------|----------|---------|---------|-------------------
```

- **Analisis baris yang belum tercakup:**
  - `src/app/dasbor/actions.ts` baris `52-60` dan `88-94`: blok `catch` untuk kode galat Prisma `P2003` (relasi tindak lanjut aktif) dan `P2002` (duplikasi judul) serta *rethrow* galat tak terduga.
  - `src/lib/problem.ts` baris `47`: cabang `formErrors.length > 0` (galat tingkat objek selain `fieldErrors`).
  - `src/lib/dal/laporan.ts` baris `18-19`: fungsi alternatif `cariLaporanRaw` (`$queryRaw` *tagged template*), sedangkan aplikasi memakai fungsi utama `cariLaporan` (`findMany`).
  - `src/lib/layanan/laporan.ts` baris `10-29`: fungsi `daftarLaporanPublik()` yang memakai direktif `"use cache"` Next.js (diuji pada lapisan E2E di `e2e/laporan.spec.ts` pada halaman `/pantau`).

### Audit Dependensi (`docs/bukti/audit-modul-12.txt`)
- Perintah: `npm audit --omit=dev --audit-level=high` $\rightarrow$ **kode keluar `1`** (`5 vulnerabilities: 1 moderate, 4 high`, **0 critical**).
- **Tindak lanjut (tanpa `--force`, juga dicatat di [`docs/keamanan.md`](../keamanan.md)):**
  - `effect` (`<=3.22.0`, high) dan `mysql2` (`<=3.24.6`, high) berada pada rantai CLI `prisma` (`devDependencies`) yang hanya bisa diperbaiki lewat *breaking major upgrade* ke `prisma@8.0.1` (`npm audit fix --force`); AnonPulse menggunakan Prisma 7.x dan PostgreSQL 18 (`@prisma/adapter-pg`), tidak memakai MySQL.
  - `next` (`16.4.2`, moderate) dijadwalkan untuk pembaruan minor teruji ke `16.5.x` pada milestone berikutnya.

### Konfigurasi Dependabot (`.github/dependabot.yml`)
```yaml
version: 2
updates:
  - package-ecosystem: "npm"
    directory: "/"
    schedule:
      interval: "weekly"
    open-pull-requests-limit: 5
```

---

## 6. Kendala dan Penyelesaian

1. **Bentrok biner `dotenv` (`dotenv@18` vs `dotenv-cli@11`):**
   - **Kendala:** Menjalankan `dotenv -e .env.test -- ...` memicu biner `dotenv` milik paket `dotenv@18.0.9` di `dependencies` yang memakai sintaks `dotenv run -f`, bukan `dotenv-cli`.
   - **Penyelesaian:** Memanggil biner eksplisit `dotenv-cli -e .env.test -- ...` pada skrip `db:uji` dan `db:test` di `package.json`.
2. **Penolakan `prisma migrate reset --force` oleh proteksi agen AI Prisma 7:**
   - **Kendala:** Prisma 7 menolak menjalankan `migrate reset --force` saat mendeteksi dieksekusi oleh agen AI (Antigravity).
   - **Penyelesaian:** Penolakan dipatuhi tanpa mengakali proteksi; skema `produk_uji` disinkronkan secara aman dengan migrasi `20261227060000_sinkron_kolom_laporan` melalui `prisma migrate deploy` + `seed-uji.ts`, sementara skrip `npm run db:uji` dan `npm run uji:semua` disiapkan untuk dijalankan langsung oleh pengguna di terminal lokal maupun di GitHub Actions CI.
3. **Impor `"server-only"` saat menjalankan `prisma/seed-uji.ts` lewat `tsx`:**
   - **Kendala:** `tests/fixture.ts` mengimpor `prisma` dan `auth` yang memakai `"server-only"`, sehingga eksekusi langsung di luar Next.js berisiko gagal.
   - **Penyelesaian:** Menjalankan seed menggunakan `node --conditions=react-server --import tsx prisma/seed-uji.ts` agar Node memuat entri `empty.js` dari `server-only` tanpa menghapus `"server-only"` dari kode produk.
4. **Galat prerender `/latihan` saat `next build` untuk Playwright:**
   - **Kendala:** `src/app/latihan/page.tsx` memanggil `bacaSesi()` (`cookies()`) di luar `<Suspense>`, sehingga `next build` (dengan `cacheComponents: true`) gagal.
   - **Penyelesaian:** Membungkus komponen async `KontenLatihan` dengan `<Suspense>` pada `src/app/latihan/page.tsx`.
5. **Temuan kontrol produk yang terungkap oleh skenario negatif E2E:**
   - **Kendala:** Sebelum E2E dijalankan, `POST /api/v1/laporan` belum memeriksa `ambilSesi()` (`401`), `/lapor` belum terlindungi `src/proxy.ts` + `sesiWajib()`, dan `buatLaporan` masih memakai `revalidateTag` (*stale-while-revalidate*) bukan `updateTag`.
   - **Penyelesaian:** Memperbaiki langsung kontrol di produk (`src/app/api/v1/laporan/route.ts`, `src/proxy.ts`, `src/app/lapor/page.tsx`, dan `src/app/dasbor/actions.ts` dengan `updateTag("laporan")`).
6. **Cakupan awal terpengaruh modul non-Vitest:**
   - **Kendala:** Laporan v8 awal hanya mencapai `16.53%` lines karena modul MK Kriptografi (`src/lib/crypto/**`, diuji lewat `npm run test:crypto` memakai `node:test`) dan berkas latihan Modul 5 ikut dihitung.
   - **Penyelesaian:** Mengecualikan `src/lib/crypto/**` dan berkas latihan lama pada `coverage.exclude` di `vitest.config.mts`, menyertakan `tests/eksternal/**/*.test.ts` di project `unit`, serta menambah uji bermakna untuk `problem.ts`, `log-keamanan.ts`, `skema.ts`, `buatLaporanMilik`, dan `cariLaporan` hingga mencapai **86.31% lines** dan **76% branches**.

---

## 7. Catatan Pemanfaatan AI

- **Alat:** Google Antigravity (asisten agen pemrograman).
- **Perintah utama:** Pelaksanaan Praktikum Modul 12 (Vitest dua *project*, unit test skema Zod / RBAC / Server Action + Uji Merah 1, integration test DAL pada `produk_uji` + Uji Merah 2, Playwright E2E + skenario negatif `401`/`403`/`404`, cakupan v8, `npm audit`, `.github/dependabot.yml`, dan Dokumen Teknis).
- **Bagian yang dibuat/disesuaikan AI:** Pemetaan entitas `Item` $\rightarrow$ `Laporan`, `vitest.config.mts`, `scripts/cek-db-uji.ts`, `src/lib/skema.test.ts`, `src/lib/otorisasi.test.ts`, `src/lib/problem.test.ts`, `src/lib/log-keamanan.test.ts`, `src/app/dasbor/actions.test.ts`, `tests/setup-integrasi.ts`, `tests/fixture.ts`, `tests/integrasi/dal-laporan.test.ts`, `prisma/seed-uji.ts`, `playwright.config.ts`, `e2e/auth.setup.ts`, `e2e/laporan.spec.ts`, `e2e/akses.spec.ts`, `.github/dependabot.yml`, perbaikan kontrol `/lapor` & `POST /api/v1/laporan`, serta `docs/praktikum/modul-12.md`.
- **Cara verifikasi:**
  - Setiap uji negatif diverifikasi dengan merusak kontrol secara sengaja (**Uji Merah 1** pada `buatLaporan` dan **Uji Merah 2** pada `ambilLaporanMilik`), memastikan uji benar-benar gagal dengan pesan asersi persis, lalu mengembalikan kode hingga hijau kembali.
  - Seluruh perintah dijalankan nyata: `npm run lint` (0 error), `npx tsc --noEmit` (0 error), `npm run test:cakupan` (`43/43` lulus, `86.31%` lines / `76%` branches), `CI=1 npx playwright test` (`9/9` lulus), serta `npm audit --omit=dev --audit-level=high` (`docs/bukti/audit-modul-12.txt`).
  - Pemeriksaan `git status` dan `git diff --cached` memastikan `.env`, `.env.test`, `playwright/.auth/`, dan perubahan sementara uji merah tidak ikut ter-commit.
