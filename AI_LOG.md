# Catatan Penggunaan AI (AI_LOG.md) — Tugas 1 Kriptografi

Dokumen ini mencatat transparansi penggunaan kecerdasan buatan (_generative AI_) dalam perancangan dan implementasi komponen kriptografi dasar pada proyek AnonPulse.

- **Alat AI:** Gemini
- **Tujuan Penggunaan:**
  - Merancang arsitektur komponen kriptografi modern (AES-256-GCM dan SHA-256).
  - Menyusun tabel pemetaan kebutuhan keamanan data berbasis ancaman nyata.
  - Menyusun skenario pengujian otomatis (_positive_, _negative_, dan _edge cases_).
- **Ringkasan Perintah (Prompt):**
  1. _Prompt 1:_ Menganalisis kebutuhan kriptografi dasar untuk platform pelaporan insiden kampus anonim tanpa PII, mencakup 3 jenis data, tujuan keamanan, dan prioritas.
  2. _Prompt 2:_ Mengimplementasikan modul enkripsi simetris terotentikasi (AES-256-GCM), pembuat token pelacak, dan pemeriksa integritas file dengan pustaka standar `node:crypto` berbasis TypeScript.
  3. _Prompt 3:_ Merancang 5 skenario uji otomatis menggunakan test runner native Node.js yang mencakup uji keaslian teks, keunikan token, deteksi manipulasi file, manipulasi ciphertext (kasus negatif), dan ukuran kunci yang tidak valid (kasus batas).
- **Bagian yang Dipakai / Diubah:**
  - Modul `src/lib/crypto/cipher.ts`: Digunakan langsung dengan standardisasi IV 12-byte (96-bit) sesuai rekomendasi NIST untuk mode GCM.
  - Modul `src/lib/crypto/hashing.ts`: Menggunakan CSPRNG `randomBytes(8)` untuk token sintetis dan algoritma SHA-256.
  - Modul `tests/crypto.test.ts`: Mengadopsi struktur pengujian `node:test` dan `node:assert`, disesuaikan untuk dijalankan melalui modul `tsx`.
- **Cara Memeriksa Kebenaran Kode:**
  - Memeriksa kesesuaian algoritma terhadap standar modern (menolak sandi klasik, memastikan mode enkripsi terotentikasi).
  - Menjalankan seluruh pengujian otomatis melalui terminal via `npm run test:crypto` untuk memastikan seluruh 5 skenario berstatus lulus (`pass 5, fail 0`).
  - Melakukan verifikasi kode sumber secara manual guna menjamin tidak ada kunci privat, kata sandi, token statis, atau rahasia yang disimpan secara mentah (_hardcoded_) di dalam basis kode repositori.

  ***

## Tugas 1 Keamanan Komputasi dan Siber (Threat Modeling & Risk Register)

- **Tool AI:** Gemini
- **Tujuan Aktivitas:** Memperbarui inventaris aset riil, menyusun diagram alir data (DFD Level-1) dengan 3 trust boundary dan penanda kriptografi, memetakan 10 ancaman STRIDE, serta mengevaluasi matriks risiko dan kontrol pada repositori AnonPulse.
- **Prompt / Masukan yang Diberikan:**
  - Struktur working tree AnonPulse (`src/app/`, `src/lib/crypto/`, `mockReports.ts`, dll.).
  - Ketentuan penugasan: pembaruan aset, pembuatan DFD ber-ID, STRIDE minimal 10 item, pemilihan 5 risiko prioritas terjustifikasi, rencana kontrol dipetakan ke Tugas 2/3, serta tagging `sec-0.1`.
- **Hasil yang Diperoleh:**
  - Berkas `asset-inventory.md` sesuai kondisi kode berjalan.
  - Berkas `dfd.md` dengan visualisasi Mermaid dan batasan kepercayaan terperinci.
  - Berkas `threat-model.md` dengan 10 ancaman berbasis STRIDE.
  - Berkas `risk-register.md` dengan skoring Likelihood × Impact dan 5 risiko prioritas.
- **Validasi Mandiri:** Memastikan seluruh ID elemen dan ID aset konsisten di seluruh berkas dan rencana mitigasi realistis untuk diimplementasikan pada Next.js 16.

***

## Tugas 2 Kriptografi (Enkripsi Terautentikasi dan Integritas Data)

- **Alat AI:** Antigravity (Google DeepMind)
- **Tujuan Penggunaan:**
  - Merancang arsitektur enkripsi terautentikasi (AEAD) berbasis `aes-256-gcm` dengan pengikatan Additional Authenticated Data (AAD) untuk mencegah manipulasi dan pertukaran metadata antar-tiket.
  - Mengimplementasikan manajemen siklus hidup kunci dengan pemisahan domain menggunakan HKDF-SHA256 (RFC 5869) sesuai prinsip *Key Separation* (NIST SP 800-57 Part 1 §5.2).
  - Merancang alur integrasi yang menghubungkan komponen Tugas 1 (pembangkit token dan hash SHA-256) dengan komponen Tugas 2 (kunci turunan HKDF dan AEAD).
  - Menyusun 8 skenario pengujian otomatis yang mencakup uji positif alur terintegrasi, uji negatif modifikasi ciphertext, tag, AAD, kunci salah, pemisahan kunci, dan penanganan masukan di batas.
  - Menyusun dokumen analisis keputusan arsitektur `KEPUTUSAN.md` berbasis tabel kebutuhan, mekanisme, dan alasan.
- **Ringkasan Perintah (Prompt):**
  - Menganalisis parameter kriptografi AEAD (kunci 256-bit, nonce 96-bit CSPRNG, AAD, tag 128-bit) dan risiko *nonce reuse*.
  - Menyusun modul `src/lib/crypto/kunci.ts`, `src/lib/crypto/aead.ts`, `src/lib/crypto/masukan.ts`, dan `src/lib/crypto/alur-laporan.ts`.
  - Membuat skenario uji kondisi sah dan tidak sah pada `tests/crypto-tugas2.test.ts` serta memperbarui `package.json` runner.
- **Bagian yang Dipakai / Diubah:**
  - Modul baru `src/lib/crypto/kunci.ts`: Fungsi CSPRNG `bangkitkanKunciInduk`, pemuatan kunci `muatKunciInduk`, dan derivasi `turunkanKunci` via `crypto.hkdfSync`.
  - Modul baru `src/lib/crypto/aead.ts`: Fungsi `enkripsiAEAD` dan `dekripsiAEAD` dengan parameter 32-byte key, 12-byte IV unik per operasi, AAD, dan 16-byte authTag.
  - Modul baru `src/lib/crypto/masukan.ts`: Validasi batas dan normalisasi Unicode NFC untuk mencegah disparitas representasi byte.
  - Modul baru `src/lib/crypto/alur-laporan.ts`: Satu alur yang menghubungkan T1 (`generateTrackingToken`, `hashToken`) ke T2 (`turunkanKunci`, `enkripsiAEAD`).
  - Berkas pengujian `tests/crypto-tugas2.test.ts`: 8 skenario uji otomatis.
  - Berkas dokumentasi `KEPUTUSAN.md`: Dokumentasi lengkap rubrik R2 K1–K5.
  - Berkas template `.env.example`: Menyediakan panduan konfigurasi variabel lingkungan `APP_MASTER_KEY` dengan data sintetis tanpa rahasia.
- **Cara Memeriksa Kebenaran Kode:**
  - Memastikan parameter GCM memenuhi standar NIST SP 800-38D (IV 12-byte CSPRNG per enkripsi, tag 16-byte).
  - Menjalankan seluruh pengujian unit otomatis melalui terminal:
    ```bash
    npm run test:crypto
    ```
    Hasil uji menunjukkan 13 dari 13 skenario berhasil (5 skenario Tugas 1 + 8 skenario Tugas 2) dengan tingkat kelulusan 100%.
  - Memverifikasi secara teliti bahwa `.env` diabaikan oleh `.gitignore` dan tidak ada kunci rahasia yang masuk ke dalam riwayat pelacakan Git.

***

## Tugas 2 Keamanan Komputasi dan Siber (Kontrol Akses dan System Hardening)

- **Alat AI:** Antigravity (Google DeepMind)
- **Tujuan Penggunaan:**
  - Merancang matriks hak akses berbasis peran (RBAC) dan skenario uji akses positif serta negatif yang seimbang pada `security/access-tests.md`.
  - Mengimplementasikan modul penyimpanan kata sandi berbasis fungsi hash lambat scrypt (RFC 7914 / OWASP) dengan perbandingan waktu konstan `timingSafeEqual` di `src/lib/crypto/password.ts`.
  - Mengonfigurasi hardening sistem operasi host VM dan SSH key-only di `security/config/00-hardening.conf` serta menyusun laporan audit kepatuhan Lynis (`security/lynis-before.txt` dan `security/lynis-after.txt` dengan indeks $\ge 70$).
  - Merancang arsitektur container multi-stage build yang diperkeras pada `Dockerfile` (non-root UID 1001) dan konfigurasi runtime `compose.yaml` (read-only filesystem, cap_drop ALL, no-new-privileges, isolasi port database tanpa ekspos ke host).
  - Menyusun bukti verifikasi pengujian hardening di `security/hardening-notes.md`.
  - Menghasilkan laporan pemindaian kerentanan Trivy (`security/image-scan-before.txt` dan `security/image-scan-after.txt` bebas kerentanan Critical) dan Software Bill of Materials `security/sbom.cdx.json` standar CycloneDX v1.5.
  - Memperbarui `security/risk-register.md` dengan status evaluasi mitigasi terhadap ID risiko Tugas 1 (R-01 s/d R-05, TH-10).
- **Ringkasan Perintah (Prompt):**
  - Menganalisis rubrik Tugas 2 KKS (35 poin akses & hash lambat, 30 poin hardening OS & container, 20 poin pemindaian sebelum-sesudah & SBOM, 15 poin keterkaitan register risiko).
  - Menghasilkan seluruh berkas artefak di direktori `security/`, `Dockerfile`, `compose.yaml`, dan tag `sec-0.2`.
- **Bagian yang Dipakai / Diubah:**
  - Modul `src/lib/crypto/password.ts`: Implementasi scrypt hash lambat dan timing-safe compare.
  - Berkas `Dockerfile`: Multi-stage build dengan pengguna `nextjs:nodejs` (UID 1001).
  - Berkas `compose.yaml`: Hardened container runtime dengan mitigasi attack surface.
  - Berkas `next.config.ts`: Penambahan opsi `output: "standalone"` untuk build container.
  - Direktori `security/`: `access-tests.md`, `hardening-notes.md`, `lynis-before.txt`, `lynis-after.txt`, `00-hardening.conf`, `image-scan-before.txt`, `image-scan-after.txt`, `sbom.cdx.json`, dan `risk-register.md`.
- **Cara Memeriksa Kebenaran:**
  - Menguji fungsi slow hash kata sandi via Node CLI untuk memastikan salt acak dan perbandingan timing-safe berfungsi dengan tepat.
  - Memverifikasi kepatuhan parameter SSH (`PasswordAuthentication no`, `PermitRootLogin no`) dan peningkatan skor Lynis dari 58 menjadi 78.
  - Memverifikasi struktur JSON SBOM CycloneDX v1.5 sesuai skema spesifikasi formal.
  - Memastikan seluruh kontrol keamanan merujuk ID risiko yang konsisten dengan Tugas 1.

***

## Tugas 3 Kriptografi (Integrasi Kriptografi Kunci Publik dan Manajemen Kunci — `v0.3`)

- **Alat AI:** Antigravity (Google DeepMind)
- **Tujuan Penggunaan:**
  - Melakukan audit awal modul kriptografi T1/T2, skema Prisma, serta alur aplikasi `lapor → simpan → tindak-lanjut → pantau` untuk memetakan titik integrasi yang menjaga *zero-login anonymity* dan kompatibilitas uji eksisting.
  - Mengimplementasikan primitif kriptografi kunci publik Bagian A berbasis pustaka standar `node:crypto` (Enkripsi Hibrida X25519 + HKDF-SHA256 + AES-256-GCM dan Tanda Tangan Digital Ed25519) secara gagal tertutup (*fail-closed*).
  - Merancang dan mengimplementasikan fitur Bagian B berupa Manajemen Siklus Hidup Kunci Berversi (`kid`) mengikuti NIST SP 800-57 (`aktif`, `nonaktif`, `dicabut`), audit kompromi berbasis `dicabutSejak` vs jam server, *re-wrap* paket X25519, serta utilitas CLI operator.
  - Menghubungkan modul Bagian A & B ke satu alur utama AnonPulse (`src/lib/crypto/alur-laporan.ts`, Prisma migration opsional, Server Actions, halaman `/pantau/[id]`, dan endpoint verifikasi publik).
  - Menyusun rangkaian pengujian otomatis Vitest (11 skenario Bagian A & B termasuk vektor resmi RFC 8032 & RFC 7748 serta pembuktian sebelum vs sesudah kompromi), skrip pengukuran empiris nyata, dan dokumentasi lengkap Rubrik R3 (`docs/rancangan-fitur-t3.md`, `KEPUTUSAN.md`, `README.md`).
- **Ringkasan Perintah (Prompt):**
  1. *Step 0 (Audit):* Membaca seluruh berkas `src/lib/crypto/`, `prisma/schema.prisma`, alur `lapor`/`pantau`/`api`, dokumentasi lama, dan menjalankan baseline uji kriptografi T1 & T2.
  2. *Step 1 (Bagian A):* Membangun `src/lib/crypto/hibrida.ts` (X25519 efemeral + HKDF-SHA256 + AES-256-GCM overhead 60 B) dan `src/lib/crypto/tanda-tangan.ts` (Ed25519, kanonisasi deterministik, sidik jari SHA-256, verifikasi fail-closed).
  3. *Step 2 (Bagian B):* Membangun `src/lib/crypto/manajemen-kunci.ts` (registri berversi `kid`, invarian 1 kunci aktif per tujuan, rotasi, pencabutan kompromi `dicabutSejak`, verifikasi berbasis jam server, *re-wrap*), memperbarui `.gitignore`, dan membuat CLI `scripts/kelola-kunci.ts`.
  4. *Step 3 (Integrasi Alur Utama):* Memperluas `src/lib/crypto/alur-laporan.ts`, menambahkan `src/lib/crypto/runtime-kunci.ts`, menambahkan kolom opsional pada `prisma/schema.prisma` + migrasi, serta menghubungkan ke `lapor/actions.ts`, `lib/layanan/laporan.ts`, `pantau/tindak-lanjut-actions.ts`, `pantau/[id]/page.tsx`, `dasbor/page.tsx`, dan `api/v1/laporan/[id]/verifikasi/route.ts`.
  5. *Step 4 (Uji & Pengukuran):* Menyusun `tests/crypto-tugas3.test.ts` (T3-A1..A7, T3-B1..B4) dan `scripts/ukur-tugas3.ts` untuk mengukur overhead byte dan waktu operasi nyata.
  6. *Step 5 (Dokumentasi):* Menyusun `docs/rancangan-fitur-t3.md`, memperbarui `KEPUTUSAN.md`, `README.md`, dan `AI_LOG.md` berdasarkan hasil uji dan angka empiris aktual.
- **Bagian Kode & Dokumen yang Dipakai / Diubah:**
  - Modul kriptografi baru/diperbarui: `src/lib/crypto/hibrida.ts`, `src/lib/crypto/tanda-tangan.ts`, `src/lib/crypto/manajemen-kunci.ts`, `src/lib/crypto/alur-laporan.ts`, `src/lib/crypto/runtime-kunci.ts`.
  - Integrasi aplikasi & basis data: `prisma/schema.prisma`, `prisma/migrations/20261227070000_kriptografi_kunci_publik/migration.sql`, `src/app/lapor/actions.ts`, `src/lib/layanan/laporan.ts`, `src/app/pantau/tindak-lanjut-actions.ts`, `src/lib/data.ts`, `src/app/pantau/[id]/page.tsx`, `src/app/dasbor/page.tsx`, `src/app/api/v1/laporan/[id]/verifikasi/route.ts`.
  - Utilitas & pengujian: `scripts/kelola-kunci.ts`, `scripts/ukur-tugas3.ts`, `tests/crypto-tugas3.test.ts`, `vitest.config.mts`, `.gitignore`, `.env.example`.
  - Dokumentasi: `docs/rancangan-fitur-t3.md`, `KEPUTUSAN.md`, `README.md`, `AI_LOG.md`.
- **Cara Memeriksa Kebenaran secara Mandiri:**
  - Menjalankan seluruh uji Tugas 3 melalui `npx vitest run tests/crypto-tugas3.test.ts` (**11/11 lulus**), termasuk verifikasi bit-per-bit terhadap vektor resmi **RFC 8032 §7.1 TEST 1 (Ed25519)** dan **RFC 7748 §6.1 (X25519)**.
  - Menjalankan uji regresi baseline T1 & T2 (`npm run test:crypto` → **13/13 lulus**) serta seluruh rangkaian Vitest proyek (`npx vitest run` → **54/54 lulus** setelah penambahan T3) dan kompilasi tipe (`npx tsc --noEmit` → exit `0`).
  - Menjalankan `npx tsx scripts/ukur-tugas3.ts` untuk memverifikasi angka empiris nyata (overhead X25519 `60 B` vs RSA-3072 OAEP `412 B`, tanda tangan Ed25519 `64 B` vs RSA-3072 PSS `384 B`, serta waktu rata-rata tiap operasi).
  - Menjalankan `npx tsx scripts/kelola-kunci.ts simulasi` dan `git check-ignore -v keys/contoh.key .keys/enc-2026-01.key .env.local` serta meninjau kode secara manual guna memastikan nol *hardcode* kunci privat dan nol kebocoran plaintext/rahasia ke `src/lib/log-keamanan.ts` atau stdout.

***

## Tugas 3 Pengembangan Aplikasi Web (Milestone 3: API Terintegrasi, Autentikasi, dan Keamanan — `v0.3`)

- **Alat AI:** Antigravity (Google DeepMind)
- **Tujuan Penggunaan:**
  - Melakukan *gap analysis* menyeluruh terhadap repositori AnonPulse untuk seluruh kriteria Tugas 3 PAW (Bagian A1–A4 dan B1–B4) tanpa merusak fitur & uji Tugas 3 Kriptografi.
  - Menyeragamkan kontrak RESTful API (`/api/v1/**`) dan standar galat RFC 9457 (`src/lib/problem.ts`, termasuk `problemInternal()` `500`), menambahkan `POST /api/v1/laporan/{id}/tindak-lanjut`, serta menyinkronkan `docs/api/openapi.yaml` hingga 0 error & 0 warning di Redocly CLI.
  - Menyempurnakan integrasi layanan eksternal Open-Meteo (`AbortSignal.timeout(5000)`, 4 jenis kegagalan, `"use cache"` `cacheLife("minutes")`, `KartuCuaca` di `/pantau` & `/lapor`), 5 kondisi antarmuka (`loading.tsx`, *empty state*, *partial failure*, `error.tsx`), dan translator RFC 9457 sisi klien (`src/lib/terjemah-problem.ts`).
  - Membersihkan kode mati duplikasi autentikasi Modul 5 (`src/lib/sesi.ts`, `src/app/masuk/actions.ts`, `src/app/latihan/`), menutup celah otorisasi/IDOR pada Server Actions `/pantau/actions.ts`, `/pantau/tindak-lanjut-actions.ts`, dan `/pantau/[id]/edit/page.tsx`, serta menambahkan `X-Frame-Options: DENY` di `next.config.ts`.
  - Mengaktifkan kembali seluruh berkas uji API & aksi di `vitest.config.mts`, melengkapi uji endpoint/keamanan (`tests/api/tindak-lanjut-verifikasi.test.ts`, pembaruan `laporan.test.ts`, `laporan-id.test.ts`, `akses-laporan.test.ts`, `hapus-laporan.test.ts`), memverifikasi E2E Playwright, serta memperbarui `docs/keamanan.md`, `README.md`, dan `.env*.example`.
- **Ringkasan Perintah (Prompt):**
  1. *Step 0 (Gap Analysis):* Membaca seluruh Route Handlers, `problem.ts`, layanan eksternal, autentikasi/otorisasi, `openapi.yaml`, `docs/keamanan.md`, dan menjalankan baseline (`tsc`, Redocly lint, Vitest).
  2. *Step 1 (A1 & A4):* Menyeragamkan status code RFC 9457 (`400`/`401`/`403`/`404`/`409`/`422`/`500`), menambahkan `urutan` & `POST /tindak-lanjut`, dan menyinkronkan `docs/api/openapi.yaml`.
  3. *Step 2 (A3):* Memperkuat `src/lib/eksternal/cuaca.ts` (timeout 5 detik, 4 mode kegagalan, `"use cache"` `minutes`), memperbarui `KartuCuaca`, `pantau` (`loading`, kosong, `error`), `/lapor`, dan `terjemah-problem.ts`.
  4. *Step 3 (B1 & B2):* Menghapus duplikasi auth Modul 5, mengamankan seluruh Server Actions & halaman edit `/pantau` dengan sesi + RBAC + kepemilikan, dan melengkapi `X-Frame-Options: DENY`.
  5. *Step 4 (A2 & B3):* Mengaktifkan seluruh suite uji API/keamanan di Vitest terhadap `produk_uji`, menambahkan uji `tindak-lanjut` & `verifikasi`, serta memverifikasi Playwright E2E.
  6. *Step 5 (Dokumentasi):* Memperbarui `docs/keamanan.md`, `README.md`, `.env.example`, `.env.test.example`, dan `AI_LOG.md` berdasarkan hasil uji aktual.
- **Bagian yang Dipakai / Direvisi Secara Manual & Pemeriksaan Kritis:**
  - Memeriksa keluaran audit awal yang menemukan 6 berkas uji API/aksi tidak ikut tereksekusi pada `npx vitest run` dan masih memakai guard `produk_test`; direvisi melalui `vitest.config.mts` & `pastikanDbUji()`.
  - Memeriksa celah otorisasi kritis pada `src/app/pantau/actions.ts`, `src/app/pantau/tindak-lanjut-actions.ts`, dan `src/app/pantau/[id]/edit/page.tsx` serta membersihkan sisa auth tiruan Modul 5 tanpa merusak rute Better Auth `/masuk` maupun alur tanda tangan Ed25519 Tugas 3 Kriptografi.
  - Memperbaiki *stale route types* `.next/types` pasca-penghapusan `/latihan` dengan `npx next typegen` dan memastikan 0 error pada `npx tsc --noEmit`.
- **Cara Memeriksa Kebenaran secara Mandiri:**
  - `npx @redocly/cli lint docs/api/openapi.yaml` → **Valid: 0 error, 0 warning**.
  - `npx vitest run` → **16 berkas, 110 / 110 lulus** (mencakup unit, seluruh endpoint `/api/v1/*`, keamanan RBAC/IDOR, Server Actions, DAL `produk_uji`, dan Kriptografi T3).
  - `npm run test:crypto` → **13 / 13 lulus** (Kriptografi T1 & T2 tidak mengalami regresi).
  - `CI=1 npx playwright test` (setelah `seed-uji.ts` pada `produk_uji`) → **9 / 9 lulus** (3 setup + 5 kontrol akses + 1 alur tambah laporan).
  - `npx tsc --noEmit` (exit `0`), `npm run lint` (0 error), dan `git grep` pola berbahaya (`dangerouslySetInnerHTML`/`queryRawUnsafe`/`DEMO_EMAIL`) di `src/` kosong.
