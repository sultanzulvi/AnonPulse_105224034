# Dokumen Teknis Modul 9 — Konsumsi Layanan dan Pengujian API

Nama/NIM : Sultan Zulvi Risda / 105224034  
Repositori : https://github.com/sultanzulvi/AnonPulse_105224034.git  
Pull Request : [ISI: tautan Pull Request praktikum/modul-09 ke main]

---

## 1. Layanan Eksternal

- **Nama layanan:** Open-Meteo Weather Forecast API (v1)
- **URL dokumentasi:** https://open-meteo.com/en/docs
- **Data yang diambil:** Suhu udara terkini pada ketinggian 2 meter (`current=temperature_2m`) beserta stempel waktu (`time`) dengan zona waktu `Asia/Jakarta` untuk koordinat sekitar kampus Universitas Pertamina (`latitude=-6.23`, `longitude=106.78`).
- **Ketentuan pemakaian:** Gratis untuk penggunaan nonkomersial, tidak memerlukan kunci API, serta membatasi frekuensi permintaan agar tidak membebani layanan penyedia.
- **Nama environment variable (tanpa nilai rahasia):**
  - `CUACA_API_URL` (disimpan di `.env.local` untuk pengembangan dan `.env.test` dengan domain `.invalid` untuk pengujian).
  - `CUACA_API_KEY` (disiapkan sebagai komentar opsional bila suatu saat beralih ke layanan berkunci).
- **Isi `.env.example` (ikut di-commit tanpa nilai rahasia):**
  ```env
  DATABASE_URL=
  DEMO_EMAIL=
  DEMO_KATA_SANDI=
  APP_MASTER_KEY=
  CUACA_API_URL=
  CUACA_API_KEY=
  ```
- **Batas waktu, validasi, dan fallback ([`src/lib/eksternal/cuaca.ts`](file:///c:/Kuliah/Sem5/Aplikasi/anonpulse/src/lib/eksternal/cuaca.ts)):**
  - **Isolasi server:** Memakai `import "server-only"` agar konfigurasi dan pemanggilan layanan tidak pernah terbawa ke Client Component.
  - **Batas waktu (timeout):** `fetch(url, { signal: AbortSignal.timeout(3000) })` membatalkan permintaan bila melebihi 3 detik (`TimeoutError`).
  - **Pemeriksaan status & validasi skema:** Memeriksa `res.ok` (mencatat `console.error("cuaca: status", res.status)` lalu `return null`), lalu memvalidasi body JSON dengan Zod (`SkemaCuaca.safeParse(...)`; bila gagal mencatat `console.error("cuaca: format respons berubah")` lalu `return null`).
  - **Fallback:** Seluruh kegagalan (timeout, DNS/jaringan `TypeError`, status non-2xx, atau skema berubah) ditangani di `catch`/cabang gagal dengan mengembalikan `null` tanpa melempar exception. Route Handler [`src/app/api/v1/cuaca/route.ts`](file:///c:/Kuliah/Sem5/Aplikasi/anonpulse/src/app/api/v1/cuaca/route.ts) menerjemahkan `null` menjadi respons `503 Service Unavailable` (`Content-Type: application/problem+json`), sedangkan [`src/components/KartuCuaca.tsx`](file:///c:/Kuliah/Sem5/Aplikasi/anonpulse/src/components/KartuCuaca.tsx) menampilkan kondisi sebagian agar daftar laporan tetap dapat digunakan.

- **Keluaran `curl` `GET /api/v1/cuaca` kondisi `200 OK`:**
  ```http
  HTTP/1.1 200 OK
  vary: rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch
  cache-control: no-store
  content-type: application/json
  Date: Thu, 10 Dec 2026 07:52:05 GMT
  Connection: keep-alive
  Keep-Alive: timeout=5
  Transfer-Encoding: chunked

  {"suhuC":30.6,"waktu":"2026-12-10T14:45"}
  ```

- **Keluaran `curl` `GET /api/v1/cuaca` kondisi `503 Service Unavailable` (`CUACA_API_URL` sementara ke `https://api.open-meteo.invalid/v1/forecast`):**
  ```http
  HTTP/1.1 503 Service Unavailable
  vary: rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch
  content-type: application/problem+json
  Date: Thu, 10 Dec 2026 07:56:30 GMT
  Connection: keep-alive
  Keep-Alive: timeout=5
  Transfer-Encoding: chunked

  {"type":"about:blank","title":"Service Unavailable","status":503,"detail":"Layanan cuaca belum dapat dihubungi. Coba lagi beberapa saat."}
  ```
  Log terminal server saat kondisi gagal:
  ```text
  cuaca: gagal TypeError
   GET /api/v1/cuaca 503 in 547ms (next.js: 402ms, application-code: 146ms)
  ```

---

## 2. Strategi Cache

- **Isi [`next.config.ts`](file:///c:/Kuliah/Sem5/Aplikasi/anonpulse/next.config.ts) (Cache Components aktif):**
  ```ts
  import type { NextConfig } from "next";

  const nextConfig: NextConfig = {
    output: "standalone",
    /* config options here */
    cacheComponents: true,
    partialPrefetching: true,
    turbopack: {
      rules: {
        "*.css": {
          loaders: ["@tailwindcss/turbopack"],
          as: "*.css",
        },
      },
    },
  };

  export default nextConfig;
  ```

- **Tabel Pengelompokan Data, Profil Cache, Tag, dan Pembatalan:**

| Data / Sumber | Jenis Data | Di-cache? | Profil `cacheLife` | Tag | Fungsi Pembatalan / Penanganan |
| :--- | :--- | :---: | :--- | :--- | :--- |
| Daftar laporan publik (`daftarLaporanPublik` di [`src/lib/layanan/laporan.ts`](file:///c:/Kuliah/Sem5/Aplikasi/anonpulse/src/lib/layanan/laporan.ts)) | Data bersama (publik, sama bagi semua pengunjung) | Ya (`"use cache"`) | `"hours"` (stale 5 menit, revalidate 1 jam, expire 1 hari) | `"laporan"` | `revalidateTag("laporan", "max")` pada Route Handler `POST`, `PATCH`, dan `DELETE` `/api/v1/laporan` |
| Data suhu kampus (`ambilCuaca` via `KartuCuaca` & `GET /api/v1/cuaca`) | Data dinamis cepat usang (layanan eksternal) | Tidak | — | — | Dibaca saat permintaan di dalam `<Suspense>` (halaman `/pantau`) dan header `Cache-Control: no-store` (API) |
| Detail laporan & form edit (`/pantau/[id]`, `/pantau/[id]/edit`) | Data dinamis berbasis `params` | Tidak | — | — | Dibungkus batas `loading.tsx` pada masing-masing segmen agar tidak memicu `blocking-route` |
| Sesi pengelola (`bacaSesi` di `/latihan`) | Data per pengguna (privat) | Tidak | — | — | Tidak pernah dimasukkan ke *shared cache* demi mencegah kebocoran sesi antar-pengguna |

- **Hasil Pengamatan Empat Waktu `"Data diambil pukul ... WIB"` pada `http://localhost:3000/pantau`:**
  1. Kunjungan awal & muat ulang 3× (sebelum `PATCH`): `[ISI: waktu pertama, misal HH.MM.SS WIB — tetap sama pada 3x muat ulang]`
  2. Setelah `PATCH /api/v1/laporan/1` (`200 OK`), muat ulang ke-1 (*stale*): `[ISI: waktu dan judul yang tampil pada muat ulang pertama setelah PATCH]`
  3. Muat ulang ke-2 setelah `PATCH` (hasil *revalidation* selesai): `[ISI: waktu baru dan judul baru yang tampil pada muat ulang kedua]`
  4. Pengamatan setelah judul dikembalikan (opsional): `[ISI: waktu keempat bila judul dikembalikan ke semula]`

---

## 3. Kondisi Antarmuka

- **Kondisi Memuat (`src/app/pantau/loading.tsx` dan fallback `<Suspense>` `"Memuat suhu kampus…"`):**
  `[ISI: tempelkan tangkapan layar kondisi memuat / skeleton pada /pantau]`

- **Kondisi Sebagian (`CUACA_API_URL` diubah sementara ke domain `.invalid`, daftar laporan tetap tampil dan kartu cuaca menampilkan peringatan amber `"Data suhu kampus belum tersedia. Katalog tetap dapat digunakan."`):**
  `[ISI: tempelkan tangkapan layar kondisi sebagian pada /pantau]`

- **Kondisi Galat (`src/app/pantau/error.tsx` menampilkan `"Katalog gagal dimuat"` dan tombol `"Coba lagi"`, lalu pulih saat tombol ditekan setelah baris uji dihapus):**
  `[ISI: tempelkan tangkapan layar tampilan error.tsx pada /pantau]`

---

## 4. Pengujian API

- **Tabel Endpoint × Skenario × Status Harapan (dari [`docs/api/openapi.yaml`](file:///c:/Kuliah/Sem5/Aplikasi/anonpulse/docs/api/openapi.yaml)) × Hasil:**

| No | Endpoint / Fungsi | Skenario Uji | Status / Nilai Harapan (`openapi.yaml`) | Hasil Aktual | Status |
| :-: | :--- | :--- | :--- | :--- | :---: |
| 1 | `GET /api/v1/laporan` | Ambil daftar laporan valid | `200`, `{ data: [1], meta: { halaman: 1, batas: 10, total: 1 } }` | `200`, 1 laporan + `meta` sesuai | **Lulus** |
| 2 | `GET /api/v1/laporan` | Parameter kueri tidak valid (`batas=500`) | `400`, `application/problem+json` | `400`, `application/problem+json` | **Lulus** |
| 3 | `POST /api/v1/laporan` | Buat laporan baru valid | `201`, header `Location: /api/v1/laporan/{id}`, `revalidateTag("laporan", "max")` | `201`, `Location` & tag sesuai | **Lulus** |
| 4 | `POST /api/v1/laporan` | Body JSON rusak (`{rusak`) | `400`, `application/problem+json`, `revalidateTag` tidak dipanggil | `400`, `application/problem+json` | **Lulus** |
| 5 | `POST /api/v1/laporan` | `judul` kosong (`""`) | `422`, `application/problem+json`, `revalidateTag` tidak dipanggil | `422`, `application/problem+json` | **Lulus** |
| 6 | `POST /api/v1/laporan` | `kategori` di luar enum (`"transportasi"`) | `422`, `application/problem+json`, `revalidateTag` tidak dipanggil | `422`, `application/problem+json` | **Lulus** |
| 7 | `GET /api/v1/laporan/{id}` | Ambil detail laporan yang ada | `200`, `{ data: { id } }` | `200`, ID cocok | **Lulus** |
| 8 | `GET /api/v1/laporan/{id}` | ID tidak valid (`abc`) | `400`, `application/problem+json` | `400`, `application/problem+json` | **Lulus** |
| 9 | `GET /api/v1/laporan/{id}` | ID tidak ditemukan (`999999`) | `404`, `application/problem+json` | `404`, `application/problem+json` | **Lulus** |
| 10 | `PATCH /api/v1/laporan/{id}` | Ubah parsial (`judul`, `tersedia: false`) | `200`, `tersedia: false`, `revalidateTag("laporan", "max")` | `200`, terbarui & tag dibatalkan | **Lulus** |
| 11 | `PATCH /api/v1/laporan/{id}` | `judul` kosong (`""`) | `422`, `application/problem+json`, `revalidateTag` tidak dipanggil | `422`, `application/problem+json` | **Lulus** |
| 12 | `DELETE /api/v1/laporan/{id}` | Hapus laporan tanpa relasi, lalu `GET` ulang | `204` (`revalidateTag("laporan", "max")`), lalu `GET` $\rightarrow$ `404` | `204`, lalu `GET` $\rightarrow$ `404` | **Lulus** |
| 13 | `DELETE /api/v1/laporan/{id}` | Hapus ID tidak ditemukan (`999999`) | `404`, `application/problem+json`, `revalidateTag` tidak dipanggil | `404`, `application/problem+json` | **Lulus** |
| 14 | `DELETE /api/v1/laporan/{id}` | Hapus laporan yang masih memiliki `TindakLanjut` | `409`, `application/problem+json`, `revalidateTag` tidak dipanggil | `409`, `application/problem+json` | **Lulus** |
| 15 | `GET /api/v1/cuaca` | Data cuaca tersedia (tiruan `ambilCuaca`) | `200`, `Cache-Control: no-store`, `{ suhuC: 30, waktu }` | `200`, header & body sesuai | **Lulus** |
| 16 | `GET /api/v1/cuaca` | Layanan gagal (`ambilCuaca` $\rightarrow$ `null`) | `503`, `application/problem+json` | `503`, `application/problem+json` | **Lulus** |
| 17 | `ambilCuaca()` | `fetch` tiruan valid | `{ suhuC: 31.2, waktu: "2026-10-16T15:30" }`, URL memuat `current=temperature_2m` | Objek & URL sesuai | **Lulus** |
| 18 | `ambilCuaca()` | `fetch` tiruan status `503` | `null` (log `cuaca: status 503`) | `null` | **Lulus** |
| 19 | `ambilCuaca()` | `fetch` tiruan format berubah | `null` (log `cuaca: format respons berubah`) | `null` | **Lulus** |
| 20 | `ambilCuaca()` | `fetch` tiruan melempar `TimeoutError` | `null` (log `cuaca: gagal TimeoutError`) | `null` | **Lulus** |

- **Verifikasi Isolasi Basis Data Pengembangan (`anonpulse_db`):**
  - Jumlah baris tabel `"Laporan"` sebelum uji: `6`
  - Jumlah baris tabel `"Laporan"` sesudah uji: `6` *(uji hanya menyentuh `produk_test` melalui `.env.test`)*

- **Keluaran Terbaru `npm run test:run`:**
  ```text
  > anonpulse@0.1.0 test:run
  > vitest run

   RUN  v5.1.2 C:/Kuliah/Sem5/Aplikasi/anonpulse

   ✓ tests/api/laporan.test.ts (6 tests) 518ms
     ✓ GET dan POST /api/v1/laporan (3)
       ✓ GET 200 berisi satu laporan beserta metadata 459ms
   ✓ tests/api/laporan-id.test.ts (8 tests) 477ms
     ✓ /api/v1/laporan/{id} (8)
       ✓ GET 200 untuk laporan yang ada 367ms
  stderr | tests/eksternal/cuaca.test.ts > ambilCuaca dengan fetch tiruan > null bila layanan membalas 503
  cuaca: status 503

  stderr | tests/eksternal/cuaca.test.ts > ambilCuaca dengan fetch tiruan > null bila format respons berubah
  cuaca: format respons berubah

  stderr | tests/eksternal/cuaca.test.ts > ambilCuaca dengan fetch tiruan > null bila waktu tunggu habis
  cuaca: gagal TimeoutError

   ✓ tests/eksternal/cuaca.test.ts (4 tests) 73ms
   ✓ tests/api/cuaca.test.ts (2 tests) 51ms

   Test Files  4 passed (4)
        Tests  20 passed (20)
     Duration  3.46s
  ```

- **Keluaran Terbaru `npx @redocly/cli lint docs/api/openapi.yaml`:**
  ```text
  validating docs\api\openapi.yaml...
  [1] docs\api\openapi.yaml:257:7 at #/paths/~1cuaca/get/responses

  Operation must have at least one `4XX` response.
  Warning was generated by the operation-4xx-response rule.

  docs\api\openapi.yaml: validated in 111ms

  Woohoo! Your API description is valid.
  You have 1 warning.
  ```

- **Tautan Koleksi Postman yang Diperbarui:**
  `[ISI: tautan koleksi Postman / Bruno yang mencakup endpoint Modul 8 dan GET /api/v1/cuaca]`

- **Bukti Uji Mutasi:**
  - **Saat kode dirusak sementara** (mengubah respons validasi `POST /api/v1/laporan` dari `422` menjadi `400`):
    ```text
    FAIL  tests/api/laporan.test.ts > POST /api/v1/laporan menolak masukan salah > judul kosong
    FAIL  tests/api/laporan.test.ts > POST /api/v1/laporan menolak masukan salah > kategori di luar pilihan
    AssertionError: expected 400 to be 422 // Object.is equality

    - Expected
    + Received

    - 422
    + 400

     Test Files  1 failed | 3 passed (4)
          Tests  2 failed | 18 passed (20)
    ```
  - **Setelah kode dikembalikan ke `problemValidasi(hasil.error)`:** seluruh `4` berkas uji (`20` pengujian) kembali lulus (`Test Files 4 passed (4)`, `Tests 20 passed (20)`).

---

## 5. Keputusan Teknis

1. **Pemilihan profil `cacheLife("hours")` untuk `daftarLaporanPublik()`:**
   - Daftar laporan publik di `/pantau` adalah data bersama yang dibaca banyak pengunjung dan tidak berubah setiap detik. Profil `"hours"` (stale 5 menit, revalidate 1 jam, expire 1 hari) mengurangi beban kueri PostgreSQL secara signifikan, namun tetap responsif terhadap perubahan karena dipasangkan dengan `cacheTag("laporan")` dan pembatalan aktif saat mutasi.
2. **Pemilihan `revalidateTag("laporan", "max")` dibanding `revalidateTag("laporan", { expire: 0 })` dan `updateTag`:**
   - `updateTag` tidak dapat digunakan karena hanya tersedia pada Server Action, sedangkan mutasi terjadi di Route Handler (`/api/v1/laporan`).
   - Profil `"max"` menerapkan pola *stale-while-revalidate* sehingga permintaan pertama setelah mutasi tetap mendapat respons cepat sambil data diperbarui di latar belakang (cocok untuk katalog/daftar publik yang menoleransi jeda sesaat). Alternatif `{ expire: 0 }` membuat permintaan berikutnya harus menunggu kueri baru selesai secara sinkron sehingga cocok hanya bila konsistensi seketika mutlak diperlukan (misalnya saldo atau transaksi kritis).
3. **Pemilihan teknik tiruan (`vi.mock` vs `vi.stubGlobal`):**
   - `vi.stubGlobal("fetch", vi.fn(...))` dipakai pada [`tests/eksternal/cuaca.test.ts`](file:///c:/Kuliah/Sem5/Aplikasi/anonpulse/tests/eksternal/cuaca.test.ts) karena kita ingin menguji logika internal `ambilCuaca()` (pembangunan URL, pemeriksaan `res.ok`, validasi Zod, dan penanganan `TimeoutError`) tanpa panggilan jaringan nyata; opsi `unstubGlobals: true` di [`vitest.config.mts`](file:///c:/Kuliah/Sem5/Aplikasi/anonpulse/vitest.config.mts) mengembalikan `fetch` asli sebelum setiap uji.
   - `vi.mock("@/lib/eksternal/cuaca", ...)` dipakai pada [`tests/api/cuaca.test.ts`](file:///c:/Kuliah/Sem5/Aplikasi/anonpulse/tests/api/cuaca.test.ts) untuk mengisolasi uji Route Handler `GET /api/v1/cuaca` hanya pada kontrak respons `200`/`503` dan header `Cache-Control`/`Content-Type`.
   - `vi.mock("next/cache", ...)` dan `vi.mock("server-only", () => ({}))` dipakai pada uji Route Handler karena keduanya membutuhkan konteks runtime server Next.js, sekaligus memungkinkan pembuktian bahwa `revalidateTag("laporan", "max")` dipanggil hanya saat mutasi berhasil.

---

## 6. Kendala dan Penyelesaian

1. **Konflik *peer dependency* saat memasang `vitest@5.1.2`:**
   - **Penyebab:** `vitest@5.1.2` mensyaratkan `@types/node@"^22.0.0 || >=24.0.0"`, sedangkan `package.json` sebelumnya masih menggunakan `@types/node@^20`.
   - **Penyelesaian:** Memperbarui `@types/node` ke `^24` bersamaan dengan pemasangan `vitest`, `vite`, `vite-tsconfig-paths`, dan `dotenv-cli`.
2. **Peringatan `blocking-route` pada rute dinamis dan berkas `src/app/pantau/[id]/error.tsx` kosong:**
   - **Penyebab:** Setelah `cacheComponents: true` aktif, rute `/pantau/[id]` dan `/pantau/[id]/edit` membaca `params` dan Prisma tanpa batas `<Suspense>`, serta `src/app/pantau/[id]/error.tsx` sebelumnya kosong (0 byte).
   - **Penyelesaian:** Menambahkan `src/app/pantau/[id]/loading.tsx`, `src/app/pantau/[id]/edit/loading.tsx`, dan melengkapi `src/app/pantau/[id]/error.tsx` sebagai Client Component.
3. **Kolom `tanggalKejadian` belum ada di basis data uji `produk_test`:**
   - **Penyebab:** Berkas migrasi awal `prisma/migrations/20261105110317_init/migration.sql` belum memuat kolom tambahan (`tanggalKejadian`, `lokasiKejadian`, `pernyataanSah`, `diperbaruiPada`) dari `prisma/schema.prisma`.
   - **Penyelesaian:** Menyinkronkan khusus basis data `produk_test` dengan `npx dotenv -e .env.test -- prisma db push` tanpa menyentuh migrasi lama maupun basis data pengembangan (`anonpulse_db`).
4. **Pemisahan uji Vitest dari uji Kriptografi (`node:test`):**
   - **Penyebab:** Folder `tests/` sudah memuat `crypto.test.ts` dan `crypto-tugas2.test.ts` yang memakai `node:test`.
   - **Penyelesaian:** Menambahkan `exclude: ["tests/crypto*.test.ts"]` pada [`vitest.config.mts`](file:///c:/Kuliah/Sem5/Aplikasi/anonpulse/vitest.config.mts).
5. **Kendala pribadi selama praktikum (opsional):**
   - `[ISI: tambahkan kendala pribadi yang Anda alami selama praktikum atau hapus poin ini bila tidak ada]`

---

## 7. Catatan Pemanfaatan AI

- **Alat:** Antigravity (Google DeepMind)
- **Ringkasan Perintah Utama per Bagian:**
  - **Inspeksi Awal:** Mempelajari struktur proyek (`package.json`, `next.config.ts`, `prisma/schema.prisma`, `src/app/api/v1`, `src/lib/problem.ts`, `docs/api/openapi.yaml`, `src/app/pantau/page.tsx`) dan memetakan entitas asli (`Laporan` & `TindakLanjut`) pada branch `praktikum/modul-09`.
  - **Persiapan:** Memeriksa `npx tsc --noEmit`, memasang paket pengujian (`server-only`, `vitest`, `vite`, `vite-tsconfig-paths`, `dotenv-cli`), membuat basis data uji `produk_test` terpisah, menyiapkan `.env.test` (diabaikan `.gitignore`), menambahkan skrip `db:test`, menjalankan migrasi dan `prisma generate`.
  - **Bagian 1:** Menyiapkan `.env.local` dan `.env.example`, membuat `src/lib/eksternal/cuaca.ts` (`server-only`, timeout 3 detik, validasi Zod, fallback `null`), membuat `src/app/api/v1/cuaca/route.ts` (`200`/`503` Problem Details + `Cache-Control: no-store`), memperbarui `docs/api/openapi.yaml`, menguji `curl` 200 dan 503, serta menjalankan Redocly lint.
  - **Bagian 2:** Memastikan `cacheComponents: true` & `partialPrefetching: true`, membuat `src/lib/layanan/laporan.ts` (`"use cache"`, `cacheLife("hours")`, `cacheTag("laporan")`), memperbarui `src/app/pantau/page.tsx`, menambahkan `revalidateTag("laporan", "max")` di `POST`/`PATCH`/`DELETE`, serta menambahkan `loading.tsx` untuk mengatasi `blocking-route`.
  - **Bagian 3:** Membuat `src/components/KartuCuaca.tsx`, memasangnya di dalam `<Suspense>` pada `/pantau`, serta membuat `src/app/pantau/loading.tsx` dan `src/app/pantau/error.tsx`.
  - **Bagian 4:** Membuat `vitest.config.mts`, menyusun tabel rencana uji dari `docs/api/openapi.yaml`, membuat `tests/api/laporan.test.ts` dan `tests/api/laporan-id.test.ts`, serta memverifikasi isolasi basis data pengembangan (`anonpulse_db` tetap 6 baris sebelum dan sesudah uji).
  - **Bagian 5:** Membuat `tests/eksternal/cuaca.test.ts` (`vi.stubGlobal`) dan `tests/api/cuaca.test.ts` (`vi.mock`), menjalankan uji mutasi (422 $\rightarrow$ 400 lalu dikembalikan), dan menjalankan verifikasi penuh.
  - **Dokumen Teknis:** Menyusun kerangka dan isi [`docs/praktikum/modul-09.md`](file:///c:/Kuliah/Sem5/Aplikasi/anonpulse/docs/praktikum/modul-09.md) dari artefak dan keluaran nyata di repositori dengan penanda `[ISI: ...]` untuk data observasi manual.
- **Bagian Kode yang Digunakan / Diubah:**
  - `src/lib/eksternal/cuaca.ts`, `src/app/api/v1/cuaca/route.ts`, `docs/api/openapi.yaml`, `redocly.yaml`, `.env.example`.
  - `src/lib/layanan/laporan.ts`, `src/app/pantau/page.tsx`, `src/app/pantau/loading.tsx`, `src/app/pantau/error.tsx`, `src/app/pantau/[id]/loading.tsx`, `src/app/pantau/[id]/error.tsx`, `src/app/pantau/[id]/edit/loading.tsx`, `src/app/api/v1/laporan/route.ts`, `src/app/api/v1/laporan/[id]/route.ts`.
  - `src/components/KartuCuaca.tsx`, `vitest.config.mts`, `package.json`, `tests/api/laporan.test.ts`, `tests/api/laporan-id.test.ts`, `tests/eksternal/cuaca.test.ts`, `tests/api/cuaca.test.ts`, dan `docs/praktikum/modul-09.md`.
- **Cara Memverifikasi:**
  - Menjalankan `npm run test:run` (4 berkas, 20 uji lulus) dan uji mutasi (terbukti gagal `expected 400 to be 422`, lalu lulus kembali setelah dikembalikan).
  - Menjalankan `npx tsc --noEmit` (0 error), `npm run lint` (0 error), dan `npx @redocly/cli lint docs/api/openapi.yaml` (valid, 0 error).
  - Menguji `curl` langsung ke `GET /api/v1/cuaca` (200 dan 503) serta memastikan jumlah baris tabel `"Laporan"` pada `anonpulse_db` tidak berubah sebelum dan sesudah pengujian (`6` $\rightarrow$ `6`).
