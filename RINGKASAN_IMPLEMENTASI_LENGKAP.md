# Ringkasan Implementasi Lengkap — AnonPulse (`AnonPulse_105224034`)

**AnonPulse** adalah platform pelaporan insiden kampus terenkripsi dan anonim (kekerasan seksual, perundungan, kecurangan akademik, dan pelanggaran fasilitas/etik) berbasis *trauma-informed design* dan prinsip *zero-login anonymity* (*Zero-PII*) menggunakan Next.js 16 (App Router), PostgreSQL 18 + Prisma 7, Better Auth, kriptografi modern `node:crypto`, serta pengamanan infrastruktur Docker + Reverse Proxy TLS + Observabilitas keamanan.

---

## 1. Status Rilis Repositori Git

- **Repositori GitHub:** `https://github.com/sultanzulvi/AnonPulse_105224034`
- **Branch Utama:** `main` (commit terbaru: **`505c5fe`**)

| Tag Rilis | Hash Commit Target | Mata Kuliah / Lingkup Milestone |
| :---: | :---: | :--- |
| **`v0.1`** | `c1b958f` | Tugas 1 Kriptografi & PAW: komponen dasar AES-256-GCM, token acak + SHA-256, checksum bukti, UI awal |
| **`sec-0.1`** | `5d7a0f6` | Tugas 1 KKS: inventaris aset, DFD 3 *trust boundary*, STRIDE 10 ancaman, *risk register* awal |
| **`v0.4-modul04`** | `781919d` | Praktikum PAW Modul 4: arsitektur Next.js App Router dan batas Server–Client Component |
| **`v0.2`** | `ef97751` | Tugas 2 Kriptografi & PAW: integrasi PostgreSQL + Prisma 7, AEAD dengan AAD + HKDF-SHA256 |
| **`sec-0.2`** | `c013d93` | Tugas 2 KKS: kontrol akses RBAC, *slow hash* `scrypt`, hardening SSH/VM & container, Trivy, dan SBOM |
| **`v0.3`** | `ebcdd5c` *(tag `fc83f6d`)* | **Tugas 3 Kriptografi & Tugas 3 PAW (Milestone 3):** enkripsi hibrida X25519, tanda tangan Ed25519, siklus hidup kunci NIST SP 800-57, RESTful API RFC 9457, OpenAPI 3.1.0, Better Auth RBAC/IDOR, layanan Open-Meteo, & suite pengujian lengkap |
| **`sec-0.3`** | `505c5fe` *(tag `f323ab6`)* | **Tugas 3 KKS (Milestone Keamanan Jaringan, Data, Deteksi & Respons Insiden):** Caddy TLS 1.2/1.3 + HSTS, isolasi network Compose, Docker Secrets + Gitleaks, UU PDP + `app_runtime`, backup–restore terenkripsi, log JSON UTC, Alloy–Loki–Grafana, 3 aturan deteksi, BCP, 3 playbook, & *tabletop report* |

---

## 2. Ringkasan Pekerjaan per Mata Kuliah

### A. Pengembangan Aplikasi Web (PAW — hingga Milestone 3 `v0.3`)
- **Arsitektur Next.js 16 (`16.4.2`):** Memakai App Router dengan `cacheComponents: true` dan `partialPrefetching: true` (`next.config.ts`), batas tegas Server Component vs Client Component, *streaming* `<Suspense>`, serta kondisi antarmuka lengkap (`loading.tsx`, *empty state*, *partial failure*, dan `error.tsx` dengan tombol coba lagi).
- **Antarmuka & Fitur Produk:** Halaman beranda (`/`), pengaduan anonim (`/lapor`), pemantauan progres & verifikasi kriptografis terbuka (`/pantau`, `/pantau/[id]`), ubah laporan pemilik (`/pantau/[id]/edit`), dasbor pengguna & admin (`/dasbor`), autentikasi (`/masuk`, `/daftar`), tentang (`/tentang`), serta fitur *PanicButton* / *QuickExitButton* dengan pengalihan instan.
- **RESTful API v1 & Kontrak OpenAPI 3.1.0:** Endpoint terstandar di `src/app/api/v1/**` (`GET`/`POST /api/v1/laporan`, `GET`/`PATCH`/`DELETE /api/v1/laporan/[id]`, `GET`/`POST /api/v1/laporan/[id]/tindak-lanjut`, `GET /api/v1/laporan/[id]/verifikasi`, `GET /api/v1/pengguna`, `GET /api/v1/cuaca`), seluruh galat memakai **RFC 9457 (`application/problem+json`)** melalui `src/lib/problem.ts`, validasi ketat `z.strictObject` (`src/lib/skema.ts`), dan disinkronkan ke `docs/api/openapi.yaml` (0 error di Redocly CLI).
- **Integrasi Layanan Eksternal:** Mengonsumsi Open-Meteo di server (`src/lib/eksternal/cuaca.ts` dengan `import "server-only"`, `AbortSignal.timeout(5000)`, validasi Zod, caching `"use cache"` `cacheLife("minutes")`, penanganan 4 mode kegagalan) yang ditampilkan non-blocking melalui `KartuCuaca` di `/pantau` dan `/lapor`.
- **Autentikasi & Otorisasi Berlapis:** Satu alur aktif Better Auth (`better-auth@1.7.32`) dengan sesi stateful PostgreSQL, `rateLimit` login (`5/60s`), injeksi peran dicegah (`role.input: false`), `src/proxy.ts` pengalihan optimistik, DAL `src/lib/dal.ts`, matriks *deny-by-default* `src/lib/otorisasi.ts`, serta filter kepemilikan atomik `cakupanLaporan(p)` (`401`/`403`/`404` anti-IDOR).
- **Pengujian Otomatis:** Pengujian unit, integrasi DB uji `produk_uji`, API/RBAC/IDOR, layanan eksternal mock, serta Playwright E2E (`e2e/`).

### B. Kriptografi (Tugas 1, 2 & 3 — hingga `v0.3`)
- **Fondasi Simetris & Hashing (`v0.1`–`v0.2`):** AES-256-GCM IV acak 12-byte (`cipher.ts`), pembangkitan token acak + digest SHA-256 (`hashing.ts`), enkripsi AEAD terikat AAD + penurunan kunci domain **HKDF-SHA256** (`aead.ts`, `kunci.ts`), normalisasi NFC & validasi batas (`masukan.ts`), dan *slow hash* kata sandi `scrypt` (`password.ts`).
- **Enkripsi Hibrida & Tanda Tangan Digital (`v0.3` Bagian A):**
  - `src/lib/crypto/hibrida.ts`: Pola KEM/HPKE memakai pasangan kunci **X25519** sementara per laporan + `crypto.diffieHellman` + HKDF-SHA256 terikat konteks (`anonpulse-v0.3-hibrida`, `kid`, `epk`, `pkPenerima`) + AES-256-GCM (AAD `versi|kid|kodeLaporan`, overhead deterministik **60 B**), gagal tertutup (*fail-closed*) termasuk penolakan `epk` semua nol.
  - `src/lib/crypto/tanda-tangan.ts`: **Ed25519** (RFC 8032), kanonisasi deterministik payload JSON UTF-8, sidik jari SHA-256 terformat, dan verifikasi *fail-closed*.
- **Manajemen Siklus Hidup Kunci (`v0.3` Bagian B):**
  - `src/lib/crypto/manajemen-kunci.ts` & `scripts/kelola-kunci.ts`: Registri kunci publik berversi `kid` berstatus NIST SP 800-57 (`aktif`, `nonaktif`, `dicabut`), invarian maks. 1 kunci aktif per tujuan, rotasi rutin tanpa memutus verifikasi arsip (`SAH_ARSIP`), pencabutan kompromi berbasis `dicabutSejak` + jam server (`SAH_SEBELUM_KOMPROMI` vs `MENCURIGAKAN_KOMPROMI`), serta *re-wrap* paket X25519 (`rotasiBungkusLaporan`).
- **Integrasi Alur Utama:** Terhubung pada `src/lib/crypto/alur-laporan.ts`, `runtime-kunci.ts`, `src/app/lapor/actions.ts`, `src/lib/layanan/laporan.ts`, `src/app/pantau/tindak-lanjut-actions.ts`, `src/app/pantau/[id]/page.tsx`, dan `GET /api/v1/laporan/[id]/verifikasi` dengan tetap menjaga prinsip *zero-login anonymity* pelapor.

### C. Keamanan Komputasi dan Siber (KKS — `sec-0.1`, `sec-0.2`, & Tugas 3 `sec-0.3`)
- **Bagian A (`sec-0.3`) — Keamanan Jaringan, Data & Risiko:**
  - Segmentasi 3 jaringan Docker (`frontend`, `backend` bertipe `internal: true`, `monitoring`), Caddy reverse proxy (`TLSv1.2`/`TLSv1.3` + HSTS + redirect `308`, satu-satunya yang membuka `80`/`443`), `app` dan `db` tanpa `ports:` host, serta aturan `ufw` terdokumentasi (`security/firewall-rules.md`).
  - Klasifikasi data 4 kelas (`Publik`, `Internal`, `Rahasia`, `Sangat Rahasia`) & *data minimization* UU PDP (UU 27/2022 Pasal 4 & 16 ayat 2), pemisahan role PostgreSQL (`app_owner` vs `app_runtime`), Docker Compose `secrets:` (`/run/secrets/*`) tanpa rahasia di kode/env template, pemindaian Gitleaks seluruh 29 commit Git, skrip backup terenkripsi 3-2-1 + uji restore terukur (`8 detik`), serta konsolidasi `security/risk-register.md` (`R-01`–`R-06`).
- **Bagian B (`sec-0.3`) — Logging, Deteksi & Respons Insiden:**
  - Peningkatan `src/lib/log-keamanan.ts` + `src/lib/log-format.ts` menjadi structured JSON logger UTC ke `stdout` dengan event standar (`auth.login_failed`, `auth.login_success`, `authz.denied`, `admin.action`) dan penyaringan ketat PII/password/token/cookie/CRLF.
  - Stack monitoring `Alloy -> Loki (tanpa port luar) -> Grafana (127.0.0.1:3001)` di `compose.yaml`, 3 aturan deteksi ala Sigma + LogQL (`DET-01` password guessing, `DET-02` akses admin/IDOR berulang, `DET-03` port scanning `UFW BLOCK`), skrip simulasi lokal terkendali (`simulate-attacks.mjs`), analisis *True Positive* vs *False Positive* & *tuning* (`security/alerts-analysis.md`), *Business Continuity Plan* (`security/bcp.md`), 3 *playbook* NIST SP 800-61r3 (termasuk kewajiban notifikasi **3×24 jam Pasal 46 UU PDP & PP 33/2026**), dan *tabletop exercise* (`security/tabletop-report.md`).

---

## 3. Inventaris Lengkap File Utama per Kategori & Mata Kuliah

*(Daftar berikut mencakup berkas utama implementasi, konfigurasi, pengujian, dan dokumentasi; tidak ada berkas `.env*`, `.secrets/`, `.keys/`, atau nilai rahasia yang dicantumkan.)*

### 3.1 Aplikasi Inti, API, Auth & Integrasi Web (PAW)

| Path File | Kategori | Status | Kegunaan & Hubungan ke Sistem |
| :--- | :---: | :---: | :--- |
| `src/app/page.tsx`, `layout.tsx`, `globals.css`, `not-found.tsx`, `tentang/page.tsx` | PAW | Ada/Diperbarui | Halaman beranda, tata letak root dark theme, dan informasi platform |
| `src/app/(auth)/masuk/*`, `src/app/(auth)/daftar/*`, `src/app/(auth)/actions.ts` | PAW + KKS | Diperbarui | Alur login, registrasi, logout Better Auth + pencatatan `auth.login_failed` |
| `src/app/api/auth/[...all]/route.ts` | PAW + KKS | Diperbarui | Handler endpoint autentikasi Better Auth + pencatatan `429 rate_limited` |
| `src/app/lapor/page.tsx`, `form-lapor.tsx`, `actions.ts` | PAW + Kripto | Diperbarui | Formulir pengaduan anonim *zero-login*, enkripsi hibrida X25519 + bukti terima Ed25519 |
| `src/app/pantau/page.tsx`, `loading.tsx`, `error.tsx`, `actions.ts`, `tindak-lanjut-actions.ts` | PAW + Kripto + KKS | Diperbarui | Daftar pantau tercache, kondisi memuat/galat, mutasi terotorisasi + tanda tangan Ed25519 |
| `src/app/pantau/[id]/page.tsx`, `loading.tsx`, `error.tsx`, `not-found.tsx`, `edit/*` | PAW + Kripto | Diperbarui | Detail laporan, verifikasi publik bukti & tindak lanjut, halaman edit berproteksi kepemilikan |
| `src/app/dasbor/page.tsx`, `form-hapus-laporan.tsx`, `actions.ts` | PAW + KKS | Diperbarui | Dasbor laporan per pengguna/admin + Server Actions dengan log `authz.denied`/`admin.action` |
| `src/app/api/v1/laporan/route.ts`, `[id]/route.ts`, `[id]/tindak-lanjut/route.ts`, `[id]/verifikasi/route.ts`, `pengguna/route.ts`, `cuaca/route.ts` | PAW + Kripto + KKS | Diperbarui | 6 grup endpoint RESTful API v1 berformat RFC 9457, anti-IDOR, verifikasi Ed25519, dan cuaca |
| `src/components/KartuCuaca.tsx`, `FormTindakLanjut.tsx`, `FormUbahLaporan.tsx`, `TombolKeluar.tsx`, `ui/PanicButton.tsx`, `ui/*` | PAW | Ada/Diperbarui | Komponen UI modular, streaming cuaca `<Suspense>`, tombol keluar & *Panic Exit* |
| `src/lib/auth.ts`, `dal.ts`, `otorisasi.ts`, `proxy.ts`, `prisma.ts`, `problem.ts`, `skema.ts`, `terjemah-problem.ts` | PAW + KKS | Diperbarui | Konfigurasi Better Auth, proteksi 4 lapis, adapter PG (`/run/secrets/db_password`), helper RFC 9457 |
| `src/lib/dal/laporan.ts`, `src/lib/layanan/laporan.ts`, `src/lib/eksternal/cuaca.ts`, `src/lib/data.ts` | PAW + Kripto | Diperbarui | Query builder aman SQLi, layanan cache/kepemilikan, dan klien Open-Meteo server-only |
| `prisma/schema.prisma`, `prisma/migrations/*`, `prisma/seed.ts`, `seed-uji.ts`, `jadikan-admin.ts` | PAW + Kripto | Diperbarui | Skema PostgreSQL (`Laporan`, `TindakLanjut`, `User`, `Session`, `Account`, `Verification`) & skrip admin/seed |
| `docs/api/openapi.yaml`, `redocly.yaml`, `docs/keamanan.md` | PAW | Diperbarui | Spesifikasi OpenAPI 3.1.0 dan dokumentasi keamanan OWASP Top 10:2025 |

### 3.2 Modul & Dokumentasi Kriptografi

| Path File | Kategori | Status | Kegunaan & Hubungan ke Sistem |
| :--- | :---: | :---: | :--- |
| `src/lib/crypto/cipher.ts`, `hashing.ts` | Kripto (T1) | Ada | Enkripsi simetris AES-256-GCM dan pembangkit token acak + SHA-256 |
| `src/lib/crypto/kunci.ts`, `aead.ts`, `masukan.ts` | Kripto (T2) | Ada | HKDF-SHA256 (*Key Separation*), AEAD terikat AAD, validasi masukan & normalisasi NFC |
| `src/lib/crypto/password.ts` | Kripto + KKS | Ada | Hash kata sandi lambat `scrypt` dengan pembandingan *constant-time* `timingSafeEqual` |
| `src/lib/crypto/hibrida.ts` | Kripto (T3-A) | Baru | Enkripsi Hibrida KEM/HPKE (X25519 efemeral + HKDF-SHA256 + AES-256-GCM, overhead 60 B) |
| `src/lib/crypto/tanda-tangan.ts` | Kripto (T3-A) | Baru | Tanda tangan digital Ed25519, kanonisasi deterministik, dan sidik jari SHA-256 |
| `src/lib/crypto/manajemen-kunci.ts` | Kripto (T3-B) | Baru | Siklus hidup kunci berversi `kid` (NIST SP 800-57), rotasi, pencabutan `dicabutSejak`, *re-wrap* |
| `src/lib/crypto/alur-laporan.ts`, `runtime-kunci.ts` | Kripto (T3) | Diperbarui/Baru | Integrasi end-to-end laporan terenkripsi, bukti terima, tindak lanjut, & pembacaan `.keys/` |
| `scripts/kelola-kunci.ts`, `scripts/ukur-tugas3.ts` | Kripto (T3) | Baru/Diperbarui | CLI `init`/`daftar`/`rotasi`/`cabut` + log `admin.action` serta skrip pengukuran empiris |
| `docs/rancangan-fitur-t3.md`, `KEPUTUSAN.md` | Kripto (T2–T3) | Baru/Diperbarui | Rancangan ancaman–batas keamanan T3 dan matriks perbandingan 3 alternatif pengelolaan kunci |

### 3.3 Keamanan Siber, Infrastruktur, Logging, Deteksi & Respons Insiden (KKS)

| Path File | Kategori | Status | Kegunaan & Isi Utama |
| :--- | :---: | :---: | :--- |
| `compose.yaml`, `Caddyfile`, `Dockerfile`, `.dockerignore`, `.gitignore` | KKS (A1–B1) | Baru/Diperbarui | Segmentasi jaringan (`frontend`, `backend internal: true`, `monitoring`), Caddy TLS 1.2/1.3+HSTS, Docker Secrets, non-root runtime |
| `next.config.ts` | PAW + KKS | Diperbarui (v0.3) | Header keamanan (`CSP`, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`), `poweredByHeader: false`, `standalone` |
| `src/lib/log-format.ts`, `src/lib/log-keamanan.ts` | KKS (B1) | Baru/Diperbarui | Structured JSON logger UTC ke `stdout` untuk event autentikasi, otorisasi, & admin dengan redaction ketat |
| `monitoring/config.alloy`, `monitoring/grafana/provisioning/datasources/loki.yaml`, `alerting/anonpulse-rules.yaml` | KKS (B1–B2) | Baru | Pipeline `Alloy -> Loki -> Grafana` dan *provisioning* aturan peringatan `DET-01`–`DET-03` |
| `scripts/db-least-privilege.sql`, `scripts/backup-anonpulse.sh`, `scripts/restore-test.sh`, `scripts/cek-header.mjs`, `scripts/cek-db-uji.ts` | KKS + PAW | Baru/Ada | Pemisahan role PostgreSQL, backup terenkripsi + restore test, cek security headers, & guard DB uji |
| `security/firewall-rules.md`, `scan-before.txt`, `scan-after.txt`, `tls-check.txt` | KKS (A1) | Baru | Kebijakan firewall `ufw`, bukti pemindaian port sebelum–sesudah, dan verifikasi TLS/HSTS |
| `security/data-classification.md`, `secrets.md`, `gitleaks.json`, `backup-restore.md` | KKS (A2) | Baru | Pemetaan UU PDP, bukti `app_runtime`, inventaris & rotasi secrets, audit 29 commit Gitleaks, dan bukti restore `8 detik` |
| `security/risk-register.md`, `risk-register.md` | KKS (A3) | Diperbarui | *Single source of truth* perbandingan skor & kontrol `sec-0.2` → `sec-0.3` (`R-01`–`R-06`) |
| `security/detection/det-01..03.yml`, `simulate-attacks.mjs`, `security/alerts-analysis.md` | KKS (B1–B2) | Baru | 3 aturan Sigma+LogQL, skrip simulasi terkendali, dan analisis *True Positive* vs *False Positive* & *tuning* |
| `security/bcp.md`, `security/playbooks/pb-01..03.md`, `security/tabletop-report.md`, `security/RINGKASAN_TUGAS3_KKS.md` | KKS (B3–B4) | Baru | BCP (MTD/RTO/RPO), 3 playbook NIST SP 800-61r3 + UU PDP 3×24 jam, *tabletop report*, & ringkasan KKS |
| `security/access-tests.md`, `hardening-notes.md`, `lynis-*.txt`, `image-scan-*.txt`, `sbom.cdx.json`, `config/00-hardening.conf` | KKS (T2) | Ada | Artefak hardening VM/container, SBOM CycloneDX, & audit Lynis/Trivy dari `sec-0.2` |
| `asset-inventory.md`, `dfd.md`, `threat-model.md`, `README.md`, `AI_LOG.md` | Semua | Ada/Diperbarui | Pemodelan ancaman awal, dokumentasi utama proyek, dan log transparansi AI lintas 3 mata kuliah |

### 3.4 Pengujian Otomatis (`tests/`, `e2e/`, `src/**/*.test.ts`)

| Path File | Kategori | Status | Kegunaan & Cakupan Pengujian |
| :--- | :---: | :---: | :--- |
| `tests/crypto.test.ts`, `tests/crypto-tugas2.test.ts` | Kripto (T1–T2) | Ada | 13 skenario `node:test` (AES-256-GCM, SHA-256, HKDF, AEAD+AAD, input invalid) |
| `tests/crypto-tugas3.test.ts` | Kripto (T3) | Baru (v0.3) | 11 skenario Vitest (`T3-A1..A7` termasuk RFC 8032 & RFC 7748, `T3-B1..B4` rotasi, kompromi `dicabutSejak`, & *re-wrap*) |
| `src/lib/log-keamanan.test.ts` | KKS (B1) | Diperbarui | 4 uji Vitest format JSON UTC, hash akun anonim, & *redaction* sandi/token/cookie/CRLF |
| `src/lib/{otorisasi,problem,skema,terjemah-problem}.test.ts`, `src/app/dasbor/actions.test.ts` | PAW | Ada/Diperbarui | 35 unit test RBAC, RFC 9457, Zod strict, translator error, & Server Action dasbor |
| `tests/api/{cuaca,laporan,laporan-id,laporan-idor,akses-laporan,tindak-lanjut-verifikasi}.test.ts`, `tests/eksternal/cuaca.test.ts`, `tests/aksi/hapus-laporan.test.ts`, `tests/integrasi/dal-laporan.test.ts` | PAW + KKS | Ada/Diperbarui | 62 uji Vitest mencakup semua endpoint `/api/v1/*`, anti-IDOR, RBAC, cuaca mock, Server Action, & DAL DB uji |
| `e2e/auth.setup.ts`, `e2e/akses.spec.ts`, `e2e/laporan.spec.ts` | PAW | Ada/Diperbarui | 9 skenario E2E Playwright (setup auth, kontrol akses UI/API, dan alur kirim laporan) |

---

## 4. Ringkasan Verifikasi & Hasil Pengujian Terakhir

| Pemeriksaan | Perintah Nyata | Status / Hasil Terakhir |
| :--- | :--- | :--- |
| **TypeScript Type Check** | `npx tsc --noEmit` | **Lulus (exit `0`)** |
| **OpenAPI 3.1.0 Linter** | `npx @redocly/cli lint docs/api/openapi.yaml` | **Lulus (`0 error`, `0 warning` pada rilis `v0.3`)** |
| **Kriptografi T1 & T2** | `npm run test:crypto` | **Lulus 13 / 13 (`exit 0`)** |
| **Suite Vitest Lengkap** | `npx vitest run` | **Lulus 16 berkas, 112 / 112 tes (`exit 0`)**; pasca-pembersihan *fixture* di `log-keamanan.test.ts`, `npx vitest run src/lib/log-keamanan.test.ts` kembali lulus **4 / 4** |
| **Secret Scanning (Gitleaks)** | `zricethezav/gitleaks:latest` (`git` & `dir`) | Riwayat Git 29 commit: 5 temuan (*false positive* / sintetis, **0 kebocoran nyata**). Working tree terbaru (`src/`, `scripts/`, `monitoring/`, `security/detection/`, `security/playbooks/`): **0 temuan (`EXIT=0`)** |
| **Konfigurasi Docker Compose** | `docker compose --profile monitoring config --quiet` | **Lulus (exit `0`)** |
| **Keamanan Jaringan & TLS** | `nmap`, `Test-NetConnection`, `openssl s_client` | Port `3000` & `5432` tidak terbuka dari host/frontend; TLS 1.3 aktif, TLS 1.0/1.1 ditolak (`SSL alert number 70`), HSTS aktif |
| **DB Least Privilege & Backup–Restore** | `psql` (`app_runtime`) & `scripts/restore-test.sh` | `DROP`/`CREATE TABLE` ditolak DB; restore terisolasi selesai dalam **`8 detik`** (`RESTORE_EXIT=0`, baris `2/1/2` cocok 100%) |
| **Simulasi Deteksi & Loki** | `node security/detection/simulate-attacks.mjs` | Log JSON UTC masuk ke Loki (*Benign* `3`, `DET-01` `23`, `DET-02` `10`, `DET-03` `72`), aturan Grafana `health: ok` *(status UI `Firing` perlu verifikasi live > 1 menit)* |

---

## 5. Cara Menjalankan Ulang & Referensi Cepat Presentasi

### A. Menjalankan Aplikasi Lokal (Pengembangan)
```bash
cp .env.example .env
cp .env.test.example .env.test
npx prisma migrate deploy && npm run db:test && npx prisma generate
npm run dev
```

### B. Menjalankan Stack Docker Produksi Terhardening + Monitoring
```bash
# Menyalakan proxy TLS Caddy (80/443), app Next.js, db PostgreSQL, Loki, Alloy, & Grafana (127.0.0.1:3001)
docker compose --profile monitoring up -d --build

# Menghentikan seluruh container tanpa menghapus volume database/log
docker compose --profile monitoring down
```

### C. Menjalankan Uji & Simulasi Penting Saat Demo
```bash
# 1. Uji TypeScript & Kriptografi + Vitest
npx tsc --noEmit
npm run test:crypto
npx vitest run

# 2. Simulasi serangan DET-01, DET-02, DET-03 + skenario Benign ke lab lokal
node security/detection/simulate-attacks.mjs

# 3. Backup terenkripsi & uji restore otomatis terukur
bash scripts/backup-anonpulse.sh
bash scripts/restore-test.sh

# 4. Demo manajemen & pencabutan kunci kriptografi (tanpa menyentuh data produksi)
npx tsx scripts/kelola-kunci.ts simulasi
```

### D. Referensi Cepat Tanya Jawab Dosen
- **PAW:** `docs/api/openapi.yaml`, `docs/keamanan.md`, `src/lib/problem.ts`, `src/lib/eksternal/cuaca.ts`, `src/lib/otorisasi.ts`, `src/proxy.ts`.
- **Kriptografi:** `src/lib/crypto/hibrida.ts`, `tanda-tangan.ts`, `manajemen-kunci.ts`, `alur-laporan.ts`, `docs/rancangan-fitur-t3.md`, `KEPUTUSAN.md`, `tests/crypto-tugas3.test.ts`.
- **KKS (`sec-0.3`):** `compose.yaml`, `Caddyfile`, `security/risk-register.md`, `security/firewall-rules.md`, `security/data-classification.md`, `security/secrets.md`, `security/backup-restore.md`, `security/alerts-analysis.md`, `security/bcp.md`, `security/playbooks/`, `security/tabletop-report.md`.
