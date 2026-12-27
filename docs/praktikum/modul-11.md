# Dokumen Teknis Modul 11 — Laboratorium Keamanan Aplikasi Web

Nama/NIM : Sultan Zulvi Risda / 105224034  
Repositori : https://github.com/sultanzulvi/AnonPulse_105224034.git  

---

## 1. Pernyataan Batas Etis dan Lingkungan Uji

### Pernyataan Batas Etis
Seluruh kegiatan reproduksi celah keamanan, pengiriman *payload* uji (IDOR, SQL Injection, Stored XSS, dan percobaan *brute force* login), serta verifikasi mitigasi pada Modul 11 ini dilakukan **hanya** terhadap produk web milik sendiri (**AnonPulse**) yang berjalan secara lokal pada `http://localhost:3000`. Seluruh akun dan data laporan yang digunakan bersifat sintetis dengan domain cadangan pengujian `contoh.test` (tanpa memakai data pribadi nyata maupun akun teman). Tidak ada *payload* yang dikirim ke produk teman, situs kampus, layanan publik, atau sistem milik pihak lain tanpa izin, sebagai bentuk kepatuhan terhadap etika akademik dan hukum (antara lain Pasal 30 UU ITE). Apabila di kemudian hari ditemukan kerentanan pada repositori milik rekan lain saat menelaah kode, temuan akan dilaporkan secara pribadi kepada pemilik repositori atau asisten tanpa diuji langsung (*responsible disclosure*). Seluruh kode rentan bertanda `LAB, RENTAN` hanya dibuat sementara saat pengambilan bukti sebelum dan telah dihapus seluruhnya sebelum *commit*.

### Lingkungan Uji
- **Target:** `http://localhost:3000` (lingkungan lokal, branch `praktikum/modul-11`)
- **Runtime & Paket Utama:**
  - Node.js: `v26.7.0`
  - Next.js: `16.4.2` (memenuhi batas minimal keamanan `16.3.8`)
  - Better Auth: `1.7.30`
  - `@prisma/client`: `7.10.1` (PostgreSQL 18 lokal, basis data pengembangan `anonpulse_db` dan basis data uji terisolasi `produk_test`)
- **Akun Sintetis (tanpa kata sandi):**
  - `ani@contoh.test` — peran `PENGGUNA`, pemilik laporan ID `7` (`TKN-ANI-001`, `tersedia: true`) dan ID `8` (`TKN-ANI-002`, `tersedia: false`)
  - `budi@contoh.test` — peran `PENGGUNA` (pengguna lain untuk uji IDOR dan *rate limiting*)
  - `admin@contoh.test` — peran `ADMIN` (dinaikkan melalui skrip server `prisma/jadikan-admin.ts`)
- **Isolasi Cookie Uji:** Berkas cookie `curl` (`.lab/ani.txt`, `.lab/budi.txt`, `.lab/admin.txt`) disimpan pada direktori `.lab/` yang telah ditambahkan ke `.gitignore`.

---

## 2. Matriks Akses dan Uji Akses Tidak Sah (A01)

### Matriks Akses Dua Peran (Diperbarui dari Modul 10)
Entitas utama pada AnonPulse adalah `Laporan` dengan dua peran (`PENGGUNA` dan `ADMIN`), bersumber dari matriks *deny by default* di `src/lib/otorisasi.ts`:

| Aksi / Endpoint / Server Action | Tamu (Tanpa Sesi) | `PENGGUNA` | `ADMIN` |
| :--- | :---: | :---: | :---: |
| Melihat daftar pantau publik (`/pantau`, `GET /api/v1/laporan`, `GET /api/v1/laporan?q=`) | Ya (hanya `tersedia: true` pada `?q=`) | Ya | Ya |
| Membuat laporan (`laporan:buat`, Server Action `buatLaporan`) | Tidak (`401`) | Ya (`pemilikId` dari sesi) | Ya |
| Melihat / mengubah / menghapus laporan milik sendiri (`GET`/`PATCH`/`DELETE /api/v1/laporan/[id]`, `hapusLaporan`) | Tidak (`401`) | Ya (`200`/`204`) | Ya (`200`/`204`) |
| Melihat / mengubah / menghapus laporan milik pengguna lain (`laporan:kelola-semua`) | Tidak (`401`) | Tidak (`404`) | Ya (`200`/`204`) |
| Melihat daftar pengguna (`pengguna:lihat`, `GET /api/v1/pengguna`) | Tidak (`401`) | Tidak (`403`) | Ya (`200`, DTO minimal) |
| Mengubah peran pengguna (`pengguna:ubah-peran`) | Tidak (`401`) | Tidak (`403`) | Ya |

### Hasil Uji `PATCH /api/v1/laporan/7` (Laporan Milik Ani)
- **Sebelum perbaikan (`docs/bukti/a01-sebelum.txt`):** Saat handler `PATCH` sementara hanya memeriksa `ambilSesi()` dan memanggil `prisma.laporan.update({ where: { id: Number(rawId) }, data: { judul: body.judul } })` tanpa filter `pemilikId`, permintaan `PATCH` oleh Budi (`budi@contoh.test`) berhasil mengubah judul laporan milik Ani:
  ```http
  HTTP/1.1 200 OK
  content-type: application/json

  {"data":{"id":7,"token":"TKN-ANI-001","judul":"Diubah oleh Budi","kategori":"fasilitas",...}}
  ```
- **Sesudah perbaikan (`docs/bukti/a01-sesudah.txt`):** Setelah `PATCH` pada `src/app/api/v1/laporan/[id]/route.ts` memvalidasi `id` (`z.coerce.number().int().positive()`) dan *body* dengan `z.strictObject(...)`, menerapkan cakupan `const cakupan = p.peran === "ADMIN" ? {} : { pemilikId: p.id };`, dan memakai `prisma.laporan.updateMany({ where: { id: id.data, ...cakupan }, data: data.data })`:
  - **Budi (`PENGGUNA`, bukan pemilik):**
    ```http
    HTTP/1.1 404 Not Found
    content-type: application/problem+json

    {"type":"about:blank","title":"Not Found","status":404,"detail":"Laporan tidak ditemukan."}
    ```
  - **Ani (`PENGGUNA`, pemilik sah):** `HTTP 200` (berhasil mengubah laporannya sendiri).
  - **Admin (`ADMIN`):** `HTTP 200` (berhasil mengubah laporan milik Ani dan mengembalikan judul semula).

### Keluaran Uji Vitest (`tests/api/laporan-idor.test.ts`)
```text
$ npx vitest run tests/api/laporan-idor.test.ts

 RUN  v5.1.2 C:/Kuliah/Sem5/Aplikasi/anonpulse

stderr | tests/api/laporan-idor.test.ts > PATCH /api/v1/laporan/[id] — Proteksi IDOR (A01) > Budi (PENGGUNA) tidak dapat mengubah laporan milik Ani (IDOR -> 404)
{"waktu":"2026-12-27T03:40:43.453Z","jenis":"akses_ditolak","userId":"u-budi","laporanId":7,"rute":"PATCH /api/v1/laporan/[id]"}

 ✓ tests/api/laporan-idor.test.ts (3 tests) 53ms

 Test Files  1 passed (1)
      Tests  3 passed (3)
```
Seluruh rangkaian uji regresi (`npx vitest run`) juga lulus penuh: **7 test files passed (7/7), 33 tests passed (33/33)**.

### Keputusan Teknis A01 (`updateMany + pemilikId` dan Respons `404`)
- **Mengapa `updateMany` + `pemilikId`:** Pada Prisma, `update({ where })` hanya menerima kolom unik (`@id`/`@unique`) sehingga filter non-unik seperti `pemilikId` tidak dapat digabungkan dalam satu kueri atomik dengan `id`. Dengan `prisma.laporan.updateMany({ where: { id: id.data, ...cakupan }, data: data.data })` di `src/app/api/v1/laporan/[id]/route.ts`, pemeriksaan eksistensi sekaligus kepemilikan dieksekusi langsung oleh PostgreSQL dalam satu perintah (mencegah *TOCTOU race condition* dan memastikan `PENGGUNA` tidak mungkin menyentuh baris pihak lain), sambil menggunakan `z.strictObject` agar atribut sensitif seperti `pemilikId` atau `role` yang disisipkan di *body* langsung ditolak dengan `422`.
- **Mengapa respons `404` dan bukan `403`:** Ketika `count === 0`, baik laporan tidak ada maupun laporan milik pengguna lain sama-sama dijawab `404 Not Found` (`"Laporan tidak ditemukan."`). Jika dijawab `403 Forbidden`, penyerang dapat membedakan ID laporan yang benar-benar ada dari ID kosong (*existence oracle* / enumerasi ID, OWASP A01:2025).

---

## 3. Analisis dan Mitigasi Injection (A05)

### A. SQL Injection pada Pencarian `GET /api/v1/laporan?q=`
- **Kode rentan sementara (`src/lib/dal/laporan.ts` — sudah dihapus):**
  ```ts
  // LAB, RENTAN: masukan disambung ke teks SQL
  export async function cariLaporan(q: string) {
    return prisma.$queryRawUnsafe(
      `SELECT id, judul, kategori, tersedia FROM "Laporan"
       WHERE tersedia = true AND judul ILIKE '%${q}%'`,
    );
  }
  ```
- **Payload uji:** `curl -s -G --data-urlencode "q=%' OR 1=1 -- " http://localhost:3000/api/v1/laporan`
  (mengubah klausa SQL menjadi `WHERE tersedia = true AND judul ILIKE '%%' OR 1=1 --%'`, sehingga karena prioritas `AND` > `OR`, kondisi `OR 1=1` selalu bernilai benar).
- **Bukti sebelum (`docs/bukti/a05-sql-sebelum.txt`):** Pencarian normal `q=panel` hanya mengembalikan ID `7` (`tersedia: true`), tetapi *payload* SQL injection membocorkan seluruh 8 baris **termasuk laporan tersembunyi milik Ani (`id: 8`, `tersedia: false`)**:
  ```json
  [
    {"id":1,"judul":"Dugaan Pelecehan Verbal di Koridor Gedung A","kategori":"pelecehan","tersedia":true},
    ...,
    {"id":8,"judul":"Catatan arsip rahasia Lab Ani (tersembunyi)","kategori":"lainnya","tersedia":false},
    {"id":7,"judul":"Panel kelistrikan koridor Lab Ani perlu perbaikan","kategori":"fasilitas","tersedia":true}
  ]
  ```
- **Kode perbaikan (`src/lib/dal/laporan.ts` & `src/lib/skema.ts`):**
  ```ts
  // src/lib/dal/laporan.ts — AMAN: query builder mengirim nilai sebagai parameter
  export async function cariLaporan(q: string) {
    return prisma.laporan.findMany({
      where: {
        tersedia: true,
        judul: { contains: q, mode: "insensitive" },
      },
      select: { id: true, judul: true, kategori: true, tersedia: true },
      take: 50,
    });
  }
  ```
  Parameter `q` juga dibatasi panjangnya melalui Zod di `src/lib/skema.ts`: `q: z.string().trim().max(50, "Kata kunci maksimal 50 karakter").optional()` (masukan > 50 karakter dijawab `HTTP 400`).
- **Bukti sesudah (`docs/bukti/a05-sql-sesudah.txt`):** Pengulangan *payload* yang sama diperlakukan sebagai teks harfiah dan mengembalikan array kosong:
  ```json
  []
  ```
  Sementara pencarian normal `q=panel` tetap mengembalikan ID `7` (`tersedia: true`).

### B. Stored XSS pada Halaman Detail `src/app/pantau/[id]/page.tsx`
- **Kode rentan sementara (`src/app/pantau/[id]/page.tsx` — sudah dihapus):**
  ```tsx
  {/* LAB, RENTAN: HTML dari pengguna dirender apa adanya */}
  <p
    className="mt-4 text-sm text-zinc-300 leading-relaxed"
    dangerouslySetInnerHTML={{
      __html: laporan.deskripsi.replaceAll("\n", "<br>"),
    }}
  />
  ```
- **Payload uji (disimpan pada `deskripsi` laporan ID `7` milik Ani):**
  ```html
  <img src=x onerror="alert('XSS ' + document.domain)">
  ```
- **Bukti sebelum (`docs/bukti/a05-xss-sebelum.txt`):** Respons HTML `/pantau/7` memuat elemen `<img>` mentah tanpa *escaping* sehingga atribut `onerror` dieksekusi oleh peramban:
  ```html
  <p class="mt-4 text-sm text-zinc-300 leading-relaxed"><img src=x onerror="alert('XSS ' + document.domain)"></p>
  ```
- **Kode perbaikan (`src/app/pantau/[id]/page.tsx`):**
  ```tsx
  {/* AMAN: React meng-escape teks; baris baru diatur oleh CSS */}
  <p className="mt-4 whitespace-pre-line text-sm text-zinc-300 leading-relaxed">
    {laporan.deskripsi}
  </p>
  ```
- **Bukti sesudah (`docs/bukti/a05-xss-sesudah.txt`):** Seluruh karakter khusus HTML otomatis di-*escape* oleh React sehingga *payload* hanya tampil sebagai teks biasa dan tidak dieksekusi:
  ```html
  <p class="mt-4 whitespace-pre-line text-sm text-zinc-300 leading-relaxed">&lt;img src=x onerror=&quot;alert(&#x27;XSS &#x27; + document.domain)&quot;&gt;</p>
  ```
- **Verifikasi kebersihan kode:** `git grep --untracked -n "dangerouslySetInnerHTML\|queryRawUnsafe\|executeRawUnsafe" -- src tests prisma` menghasilkan **kosong (0 temuan, exit `1`)**.

---

## 4. Konfigurasi dan Rantai Pasok (A02, A03)

### A. Security Headers dan CSP (A02)
- **Keluaran `node scripts/cek-header.mjs` sebelum (`docs/bukti/a02-sebelum.txt`, exit `1`):**
  ```text
  HILANG content-security-policy
  HILANG x-content-type-options
  HILANG referrer-policy
  HILANG permissions-policy
  BOCOR  x-powered-by: Next.js
  ```
- **Konfigurasi mitigasi pada `next.config.ts`:**
  - `poweredByHeader: false` menghapus header `X-Powered-By: Next.js`.
  - `headers()` untuk `source: "/(.*)"` memasang:
    - `Content-Security-Policy`: `default-src 'self'; script-src 'self' 'unsafe-inline'` (ditambah `'unsafe-eval'` **hanya** saat `process.env.NODE_ENV === "development"`)`; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'`
    - `X-Content-Type-Options: nosniff`
    - `Referrer-Policy: strict-origin-when-cross-origin`
    - `Permissions-Policy: camera=(), microphone=(), geolocation=()`
- **Keluaran `node scripts/cek-header.mjs` sesudah (`docs/bukti/a02-sesudah.txt`, exit `0`):**
  ```text
  OK     content-security-policy
  OK     x-content-type-options
  OK     referrer-policy
  OK     permissions-policy
  ```
  Pemeriksaan pada halaman publik (`/` dan `/pantau`), login (`/masuk`), dan dasbor admin (`/dasbor`) mengonfirmasi keempat header aktif, `X-Powered-By` hilang, `Strict-Transport-Security` tidak dipasang dulu (untuk pekan 14), dan tidak ada sumber eksternal di sisi klien yang melanggar CSP (panggilan Open-Meteo pada `src/lib/eksternal/cuaca.ts` berjalan sepenuhnya di sisi server).
- **Keputusan Teknis (CSP statis vs berbasis *nonce*):** AnonPulse mengaktifkan `cacheComponents: true` dan `partialPrefetching: true` di `next.config.ts` serta `"use cache"` pada `daftarLaporanPublik()` di `src/lib/layanan/laporan.ts`. Memasang CSP berbasis *nonce* per permintaan di `src/proxy.ts` memaksa seluruh halaman dirender dinamis sehingga meniadakan manfaat *caching* halaman publik. Oleh karena itu, CSP statis dipasang terlebih dahulu untuk membatasi asal skrip, `object-src`, `form-action`, dan `frame-ancestors`, sembari menjamin seluruh rendering teks di JSX bebas `dangerouslySetInnerHTML`. Migrasi ke CSP *nonce* dan penambahan `Strict-Transport-Security` direncanakan pada tahap deployment HTTPS (pekan 14).

### B. Audit Secrets dan Dependensi (A03)
- **Pemeriksaan Secrets (tanpa menampilkan nilai rahasia):**
  - `git ls-files` pola `.env`: hanya `.env.example` yang terlacak Git.
  - `git log --all --oneline -- .env .env.local`: **kosong** (tidak ada secret yang pernah masuk riwayat Git).
  - Variabel `NEXT_PUBLIC_*` pada `.env.local` dan `.env`: **tidak ada**.
  - `BETTER_AUTH_SECRET` terisi, acak, dan minimal 32 karakter: **Ya**.
- **Audit Dependensi (`npm audit --omit=dev --audit-level=high`):**
  - **Sebelum (`docs/bukti/a03-sebelum.txt`):** `7 vulnerabilities (2 moderate, 4 high, 1 critical)` — termasuk `cross-spawn` (**critical**) dan `semver` (**moderate**).
  - **Tindakan:** Menjalankan `npm audit fix` **tanpa `--force`**, dilanjutkan `npm ci` agar `node_modules` terpasang persis sesuai `package-lock.json`.
  - **Sesudah (`docs/bukti/a03-sesudah.txt`):** Kerentanan **critical** (`cross-spawn`) dan **moderate** (`semver`) berhasil ditutup (**0 critical**); `npm audit signatures` memverifikasi **559 packages have verified registry signatures** dan **177 packages have verified attestations**; `npm ls next` memastikan `next@16.4.2`.
- **Triase 5 Temuan Tersisa (`1 moderate, 4 high`):**

| Paket | Keparahan | Alasan Belum Diperbaiki | Rencana Tindak Lanjut |
| :--- | :---: | :--- | :--- |
| `effect` (via `@prisma/config` $\rightarrow$ `prisma`) | **High** | Memerlukan `npm audit fix --force` yang memaksa *breaking major upgrade* ke `prisma@8.0.1` (stack acuan menggunakan Prisma 7.x); `prisma` adalah CLI pada `devDependencies`, bukan kode runtime publik. | Pantau rilis patch Prisma 7.x atau rencanakan migrasi Prisma 8 teruji pada milestone terpisah. |
| `mysql2` (via `prisma`) | **High** | Dependensi transitif CLI `prisma` yang juga menuntut *breaking change* ke `prisma@8.0.1`. AnonPulse memakai PostgreSQL 18 (`@prisma/adapter-pg` + `pg`), tidak menggunakan MySQL. | Tidak terekspos di runtime; ikut tertutup saat pembaruan Prisma berikutnya. |
| `next` (`16.4.2`) | **Moderate** | Versi di `package.json` dipin di `"16.4.2"` sehingga `npm audit fix` tanpa `--force` tidak menaikkan ke `16.5.3`. Fitur terdampak (`unstable_cache()`, Edge runtime routes, SVG image optimization) tidak digunakan proyek ini. | Jadwalkan pembaruan minor teruji ke `next@16.5.3` dan `eslint-config-next@16.5.3` beserta uji regresi penuh. |

---

## 5. Autentikasi dan Log (A07, A09)

### A. Rate Limiting Login (A07)
- **Konfigurasi pada `src/lib/auth.ts`:**
  ```ts
  rateLimit: {
    enabled: true, // bawaan hanya aktif di produksi
    window: 60,
    max: 100,
    customRules: {
      "/sign-in/email": { window: 60, max: 5 },
    },
  },
  ```
- **Perbandingan 8 percobaan login salah untuk `budi@contoh.test`:**
  - **Sebelum (`docs/bukti/a07-sebelum.txt`):** `401, 401, 401, 401, 401, 401, 401, 401` (8×`401`, tanpa pembatasan).
  - **Sesudah (`docs/bukti/a07-sesudah.txt`):** `401, 401, 401, 401, 401, 429, 429, 429` (5×`401` lalu 3×`429`).
- **Bukti Header `429` (`docs/bukti/a07-sesudah-header.txt`):**
  ```http
  HTTP/1.1 429 Too Many Requests
  content-type: application/json
  x-retry-after: 60

  {"message":"Too many requests. Please try again later."}
  ```
- **Konsistensi pesan galat & pemulihan:** Permintaan salah untuk `budi@contoh.test` maupun `tidakada@contoh.test` sama-sama menghasilkan `HTTP 401` dengan `{"message":"Invalid email or password","code":"INVALID_EMAIL_OR_PASSWORD"}` sehingga keberadaan akun tidak bocor. Setelah menunggu 60 detik sesuai `x-retry-after`, login Budi dan Admin dengan kata sandi benar kembali berhasil (`HTTP 200`).
- **Keputusan Teknis (Batas *rate limit*):** Aturan `max: 5` per `window: 60` detik khusus untuk `/sign-in/email` memberi ruang wajar bagi salah ketik pengguna normal sambil jauh lebih ketat terhadap *brute force* dibanding batas global `max: 100`. Opsi `enabled: true` diaktifkan eksplisit agar dapat diuji di mode pengembangan; karena penyimpanan bawaan memakai memori proses, pada deployment produksi multi-instance perlu ditingkatkan ke penyimpanan bersama seperti Redis.

### B. Log Keamanan Terstruktur (A09)
- **Implementasi:** Modul `src/lib/log-keamanan.ts` (`import "server-only"`) mengekspor `catatKejadian(jenis, data)` yang menulis satu baris `JSON.stringify({ waktu: new Date().toISOString(), jenis, ...data })` ke `console.warn`, serta `samarkanEmail` (`budi@contoh.test` $\rightarrow$ `b***@contoh.test`). Fungsi ini dipanggil pada `hooks.after` di `src/lib/auth.ts` untuk kejadian `login_gagal` dan pada `src/app/api/v1/laporan/[id]/route.ts` untuk kejadian `akses_ditolak`.
- **Contoh baris log nyata (`docs/bukti/a09-sesudah.txt`):**
  ```json
  {"waktu":"2026-12-27T05:11:40.986Z","jenis":"login_gagal","email":"b***@contoh.test","rute":"/sign-in/email"}
  {"waktu":"2026-12-27T05:11:44.338Z","jenis":"akses_ditolak","userId":"UdRP7ULWfpkpqZfzDVkhYLsNi8lh1e4M","laporanId":7,"rute":"PATCH /api/v1/laporan/[id]"}
  ```
- **Keputusan Teknis (Isi log & pencegahan kebocoran):**
  - **Dicatat:** `waktu` (ISO 8601), `jenis` (`login_gagal` / `akses_ditolak`), `email` tersamar atau `userId`, `laporanId`, dan `rute` — cukup untuk korelasi insiden dan deteksi anomali.
  - **Sengaja tidak dicatat:** kata sandi, isi cookie `better-auth.session_token`, token sesi, `BETTER_AUTH_SECRET`, dan alamat email lengkap — agar berkas log tidak menjadi vektor kebocoran kredensial atau PII.
  - Serialisasi `JSON.stringify` otomatis meng-*escape* karakter baris baru (`\n`) sehingga penyerang tidak dapat menyisipkan baris log palsu (*log forging / log injection*).

---

## 6. Ringkasan Risiko

Tabel evaluasi risiko lengkap untuk 6 kategori OWASP Top 10:2025 (7 titik uji: **A01**, **A05 SQL**, **A05 XSS**, **A02**, **A03**, **A07**, dan **A09**) beserta tautan ke seluruh berkas bukti sebelum dan sesudah tersedia pada [`docs/keamanan.md`](../keamanan.md).

### Risiko yang Belum Ditutup dan Rencana Tindak Lanjut
1. **CSP statis masih menyertakan `'unsafe-inline'` & belum ada `Strict-Transport-Security`:** Ditindaklanjuti pada pekan 14 dengan mengaktifkan HSTS setelah HTTPS aktif dan mengevaluasi CSP berbasis *nonce* di `src/proxy.ts`.
2. **Penyimpanan *rate limit* berbasis memori proses:** Hitungan reset saat server dimulai ulang dan tidak terbagi lintas *container*; perlu dipindahkan ke Redis/storage persisten saat produksi.
3. **Lima temuan `npm audit` tersisa (`effect`/`mysql2` pada CLI `prisma` dan `next@16.4.2` moderate):** Tidak dipaksa dengan `--force` agar tidak mematahkan kompatibilitas Prisma 7.x; dijadwalkan pembaruan teruji `next@16.5.3` dan pemantauan patch Prisma pada milestone berikutnya.

---

## 7. Catatan Pemanfaatan AI

- **Alat:** Google Antigravity (asisten agen pemrograman).
- **Ringkasan prompt utama yang dipakai:**
  1. Persiapan branch `praktikum/modul-11`, direktori `docs/bukti` & `.lab` (`.gitignore`), cek versi, dan pendaftaran 3 akun sintetis (`ani@contoh.test`, `budi@contoh.test`, `admin@contoh.test`) beserta 2 laporan milik Ani (`tersedia: true` dan `false`).
  2. Reproduksi sementara dan mitigasi A01 IDOR pada `PATCH /api/v1/laporan/[id]`, pembuatan `src/lib/log-keamanan.ts`, serta pembuatan unit test `tests/api/laporan-idor.test.ts`.
  3. Siklus reproduksi & mitigasi A05 (SQL Injection pada `src/lib/dal/laporan.ts` + validasi Zod `q` di `src/lib/skema.ts`, serta Stored XSS pada `src/app/pantau/[id]/page.tsx`).
  4. Siklus A02 (`scripts/cek-header.mjs` dan `headers()` + `poweredByHeader: false` pada `next.config.ts`) dan A03 (audit secrets, `npm audit fix` tanpa `--force`, `npm ci`, `npm audit signatures`, dan triase temuan).
  5. Pengambilan bukti sebelum dan penerapan mitigasi A07 (`rateLimit`) serta A09 (`hooks.after` `login_gagal`) pada `src/lib/auth.ts`.
  6. Uji regresi lengkap, pembaruan tabel risiko di `docs/keamanan.md`, audit *staged diff*, *commit* & *push* ke `praktikum/modul-11`, serta penyusunan dokumen teknis ini.
- **Bagian yang dibantu AI:** Penyesuaian seluruh nama entitas contoh modul (`Item`) menjadi entitas produk AnonPulse (`Laporan`), penulisan berkas `src/lib/log-keamanan.ts`, `src/lib/dal/laporan.ts`, `scripts/cek-header.mjs`, `tests/api/laporan-idor.test.ts`, pembaruan `src/app/api/v1/laporan/[id]/route.ts`, `src/app/api/v1/laporan/route.ts`, `src/app/pantau/[id]/page.tsx`, `next.config.ts`, `src/lib/auth.ts`, `docs/keamanan.md`, dan `docs/praktikum/modul-11.md`.
- **Cara verifikasi:**
  - **Vitest:** `npx vitest run tests/api/laporan-idor.test.ts` (`3/3` lulus) dan `npx vitest run` (`7 files, 33/33` lulus).
  - **Pengujian langsung `curl.exe`:** A01 (`200` sebelum $\rightarrow$ `404` Budi, `200` Ani & Admin sesudah), A05 SQLi (8 baris termasuk `tersedia: false` $\rightarrow$ `[]`), A05 XSS (HTML mentah `<img ...>` $\rightarrow$ `&lt;img ...&gt;`), A07 (8×`401` $\rightarrow$ 5×`401` + 3×`429` dengan `x-retry-after: 60`, lalu login Budi & Admin `200` setelah 60 detik), dan A09 (pemeriksaan langsung log JSON server).
  - **Skrip & audit statis:** `node scripts/cek-header.mjs` (exit `1` $\rightarrow$ exit `0`), `npm audit --omit=dev --audit-level=high`, `npm audit signatures`, `npx tsc --noEmit` (0 error), `npm run lint` (0 error), `git grep` pola berbahaya & `LAB, RENTAN` pada `src/` kosong, serta audit `git diff --cached` untuk memastikan tidak ada `.lab/`, `.env*`, cookie, maupun nilai rahasia yang ikut ter-commit.
