# AnonPulse - Platform Pelaporan Kampus Terenkripsi & Anonim

AnonPulse adalah kanal pelaporan insiden kampus (kekerasan seksual, perundungan, intimidasi, dan pelanggaran etik) yang dibangun dengan pendekatan _trauma-informed design_ dan prinsip privasi ketat (_Zero-PII_). Sistem memastikan tidak ada data identitas pelapor yang direkam oleh institusi.

---

## 1. Konsep Produk

- **Nama Produk:** AnonPulse
- **Latar Belakang & Permasalahan:**  
  Banyak korban dan saksi di lingkungan kampus memilih bungkam karena relasi kuasa pelaku, ancaman akademik, serta kekhawatiran atas bocornya data pribadi (_Personally Identifiable Information_ / PII) pada formulir pengaduan institusi standar.
- **Tujuan Produk:**  
  Menyediakan kanal pelaporan mandiri yang menjamin kerahasiaan identitas 100%, memutus ketergantungan pada akun institusi/SSO kampus, serta memberikan transparansi proses penanganan kasus oleh Satgas PPKP.
- **Sasaran Pengguna:**
  1. Sivitas akademika (Mahasiswa, Dosen, Tenaga Kependidikan) sebagai pelapor atau saksi insiden.
  2. Tim Satgas PPKS / Komisi Etik Kampus sebagai penindaklanjuti laporan.
- **Fungsi Utama Aplikasi Web:**
  1. _Pelaporan Esensial Tanpa Akun:_ Pelaporan langsung berbasis fakta (waktu kejadian, lokasi spesifik, kronologi bebas, dan bukti lampiran) tanpa proses _login_ atau verifikasi identitas.
  2. _Sistem Pelacakan Tiket Rahasia (Secret Tracking Token):_ Penerbitan token acak 16-karakter ramah manusia sebagai satu-satunya kredensial pelapor untuk memantau status tindak lanjut tanpa meninggalkan rekam jejak akun.
  3. _Mekanisme Darurat (Trauma-Informed Panic Exit):_ Tombol keluar instan pada bilah navigasi atas yang membersihkan sesi peramban dan mengalihkan layar ke portal umum seketika.

---

## 2. Struktur Halaman Aplikasi

Aplikasi terdiri dari 3 halaman utama yang terintegrasi dalam satu alur penggunaan:

1. **Halaman Beranda (`/`)**  
   Pusat edukasi privasi, penjelasan jaminan _Zero-PII_, serta akses navigasi cepat menuju pembuatan aduan dan pemantauan tiket.
2. **Halaman Formulir Aduan (`/lapor`)**  
   Antarmuka formulir pengaduan dengan validasi sisi klien (_client-side validation_) ketat untuk tanggal kejadian, lokasi, kronologi minimal, dan format berkas pendukung.
3. **Halaman Pelacakan Kasus (`/pantau`)**  
   Portal pencarian laporan berbasis token acak yang terintegrasi dengan struktur _mock data_ linimasa penanganan Satgas.

---

## 3. Komponen Antarmuka Reusable

Direktori `src/components/` memuat komponen antarmuka modular yang dirancang sesuai standar aksesibilitas:

1. `Button` (`src/components/ui/Button.tsx`): Komponen tombol interaktif dengan ragam varian visual (_primary_, _secondary_, _danger_, _ghost_), transisi taktil, dan status _disabled_.
2. `InputField` (`src/components/ui/InputField.tsx`): Komponen input teks dan tanggal yang terikat atribut aksesibilitas (`aria-invalid`, `aria-describedby`, serta `role="alert"` untuk penanganan galat).
3. `TextareaField` (`src/components/ui/TextareaField.tsx`): Area input kronologi naratif yang dilengkapi dengan penghitung batas karakter interaktif.
4. `Card` (`src/components/ui/Card.tsx`): Kontainer modular dengan gaya _dark glassmorphism_ untuk membungkus blok informasi secara konsisten.
5. `Badge` (`src/components/ui/Badge.tsx`): Label penanda status investigasi (_TERKIRIM_, _INVESTIGASI_, _SELESAI_) dengan kode warna visual adaptif.
6. `Navbar` (`src/components/layout/Navbar.tsx`): Bilah navigasi terpadu yang menempel di bagian atas layar (_sticky header_), memuat tautan antarhalaman dan tombol _Panic Exit_.

---

## 4. Teknologi yang Digunakan

- **Kerangka Kerja (Framework):** Next.js 16 (`16.4.2`, App Router, Cache Components & `partialPrefetching`)
- **Bahasa Pemrograman:** TypeScript (Strict Mode)
- **Styling & Desain Antarmuka:** Tailwind CSS v4 (Dark Theme Palette: Zinc & Emerald Glow)
- **Basis Data & ORM:** PostgreSQL 18 + Prisma ORM 7 (`@prisma/client@7.10.1`, `@prisma/adapter-pg`)
- **Validasi & Kontrak API:** Zod v4 (`4.6.7`), RFC 9457 Problem Details, OpenAPI 3.1.0 (`docs/api/openapi.yaml`)
- **Autentikasi & Otorisasi:** Better Auth (`better-auth@1.7.30`, RBAC `PENGGUNA` & `ADMIN`, `rateLimit`)
- **Kriptografi:** `node:crypto` (X25519, Ed25519, HKDF-SHA256, AES-256-GCM, SHA-256, scrypt)
- **Pengujian Otomatis:** Vitest 5 (`5.1.2`), `node:test`, dan Playwright (`1.66.1`)

---

## 5. Petunjuk Menjalankan Proyek

### Prasyarat

- Node.js versi 18.18.0 atau yang lebih baru.
- Pengelola paket `npm`.

### Langkah Instalasi

```bash
# 1. Klon repositori
git clone [https://github.com/username/anonpulse.git](https://github.com/username/anonpulse.git)

# 2. Masuk ke direktori proyek
cd anonpulse

# 3. Pasang paket dependensi
npm install

# 4. Jalankan server pengembangan lokal
npm run dev
```

# Laporan Pengujian Aksesibilitas Web (Google Lighthouse)

Dokumen ini memuat hasil pengujian aksesibilitas menggunakan Google Lighthouse pada platform AnonPulse untuk memenuhi ketentuan Milestone 1.

---

## 1. Kondisi Pengujian

- **Peramban (Browser):** Google Chrome Versi 130+ (Blink Engine)
- **Mode Pengujian:** Navigation (Default)
- **Kategori Pengujian:** Accessibility
- **Lingkungan Pengujian:** Server Lokal (`http://localhost:3000`)

---

## 2. Ringkasan Skor Aksesibilitas

| Halaman yang Diuji | Rute (URL) | Skor Lighthouse (Desktop) | Status Kepatuhan (Min. 85) |
| :----------------- | :--------- | :-----------------------: | :------------------------: |
| Halaman Beranda    | `/`        |         95 / 100          |         Terpenuhi          |
| Formulir Aduan     | `/lapor`   |         96 / 100          |         Terpenuhi          |
| Pelacakan Status   | `/pantau`  |         100 / 100         |         Terpenuhi          |

---

## 3. Aspek Aksesibilitas yang Diterapkan

1. **Struktur Semantik HTML5:**
   - Penggunaan elemen `<main>`, `<header>`, `<nav>`, `<section>`, dan `<article>` secara terstruktur.
   - Hanya ada satu judul utama level satu (`<h1>`) di setiap halaman untuk kemudahan navigasi pembaca layar (_screen reader_).

2. **Aksesibilitas Kontrol Formulir:**
   - Setiap elemen `<input>` dan `<textarea>` terhubung secara eksplisit dengan `<label>` menggunakan atribut `htmlFor` dan `id`.
   - Penanganan galat validasi menggunakan atribut `aria-invalid="true"` serta dihubungkan ke pesan error lewat `aria-describedby` dengan `role="alert"`.

3. **Kontras Warna (Contrast Ratio):**
   - Teks terang (`zinc-100` dan `white`) di atas latar gelap pekat (`zinc-950`) memenuhi batas rasio kontras WCAG AAA ($\ge 7:1$).
   - Tombol aksi utama aksen hijau (`emerald-500`) dan tombol keluar darurat (`rose-600`) memenuhi batas rasio kontras WCAG AA ($\ge 4.5:1$).

4. **Navigasi Keyboard & Focus Management:**
   - Seluruh elemen interaktif (tombol, tautan, kontrol form) memiliki indikator visual fokus (`focus:ring-2` / `focus:ring-emerald-400`).

---

# Bukti Tangkapan Layar (Screenshots)

- **Desktop Beranda**
  ![Desktop Beranda](image.png)

- **Formulir Aduan**
  ![Formulir Aduan](image-1.png)

- **Pelacakan Tiket**
  ![Pelacakan Tiket](image-2.png)

---

### Pratinjau Tampilan Markdown di VS Code

Untuk memeriksa apakah format Markdown sudah rapi sebelum diunggah:

1. Saat membuka berkas `README.md`, tekan kombinasi tombol:
   - **Windows/Linux:** `Ctrl + K` lalu tekan `V` (atau tekan `Ctrl + Shift + V`).
   - **Mac:** `Cmd + K` lalu tekan `V`.
2. Tab pratinjau (_Markdown Preview_) akan terbuka di sebelah kanan editor untuk melihat rendering judul, tabel, dan blok kodenya.
3. Tekan `Ctrl + S` untuk menyimpan berkas.

---

### Simpan dan Unggah ke GitHub (Commit & Push)

Buka terminal terintegrasi di VS Code (`Ctrl + ~`), lalu jalankan baris perintah Git berikut:

```bash
# 1. Tambahkan berkas README ke staging
git add README.md

# 2. Buat catatan commit
git commit -m "docs: tambahkan dokumentasi komprehensif README Milestone 1"

# 3. Unggah ke repositori GitHub utama
git push origin main
```

---

---

---

## Pengembangan Aplikasi Web — Milestone 3 (`v0.3`)

Pada Milestone 3 (`v0.3`), AnonPulse berkembang dari prototipe CRUD (`v0.2`) menjadi aplikasi web terintegrasi dengan **RESTful API (`/api/v1`) berstandar RFC 9457**, **spesifikasi OpenAPI 3.1.0**, **integrasi layanan eksternal Open-Meteo**, **autentikasi & otorisasi berlapis Better Auth (RBAC + Anti-IDOR)**, serta **132 pengujian otomatis (Vitest, `node:test`, dan Playwright)**.

### 1. Daftar Endpoint RESTful API (`/api/v1`) & Alasan Desain

Seluruh endpoint menggunakan format galat terstruktur **RFC 9457 (`Content-Type: application/problem+json`)** melalui `src/lib/problem.ts` (`type`, `title`, `status`, `detail`, dan `errors` per field untuk `422`), validasi masukan `z.strictObject` (`src/lib/skema.ts`) untuk mencegah *mass assignment*, serta `problemInternal()` agar galat `500` tidak pernah membocorkan *stack trace* atau pesan Prisma.

| Endpoint | Metode | Akses / Peran | Status Sukses & Galat | Peran pada Produk & Keterlacakan Uji |
| :--- | :---: | :--- | :--- | :--- |
| `/api/v1/laporan` | `GET` | Publik | `200`, `400`, `500` | Daftar pantau terpaginasi (`halaman`, `batas` maks. 50, `kategori`, `urutan` aman) dan pencarian berparameter `?q=` (`tests/api/laporan.test.ts`). |
| `/api/v1/laporan` | `POST` | `PENGGUNA`, `ADMIN` | `201` (`Location`), `400`, `401`, `403`, `409`, `422`, `500` | Membuat laporan baru dengan `pemilikId` dari sesi server + enkripsi hibrida X25519 & Bukti Terima Ed25519 (`tests/api/laporan.test.ts`, `e2e/akses.spec.ts`). |
| `/api/v1/laporan/{id}` | `GET` | Pemilik, `ADMIN` | `200`, `400`, `401`, `404`, `500` | Detail laporan terproteksi kepemilikan; pengguna lain menerima `404` anti-enumeration (`tests/api/laporan-id.test.ts`, `tests/api/akses-laporan.test.ts`, `e2e/akses.spec.ts`). |
| `/api/v1/laporan/{id}` | `PATCH` | Pemilik, `ADMIN` | `200`, `400`, `401`, `404`, `409`, `422`, `500` | Pembaruan parsial atomik via `updateMany` + `cakupanLaporan(p)` (`tests/api/laporan-id.test.ts`, `tests/api/laporan-idor.test.ts`, `tests/api/akses-laporan.test.ts`). |
| `/api/v1/laporan/{id}` | `DELETE` | Pemilik, `ADMIN` | `204`, `400`, `401`, `404`, `409`, `500` | Penghapusan dalam cakupan kepemilikan; menolak `409` bila masih memiliki tindak lanjut aktif (`tests/api/laporan-id.test.ts`, `tests/api/akses-laporan.test.ts`). |
| `/api/v1/laporan/{id}/tindak-lanjut` | `GET` | Publik | `200`, `400`, `404`, `500` | Riwayat catatan penanganan Satgas untuk transparansi pemantauan (`tests/api/tindak-lanjut-verifikasi.test.ts`). |
| `/api/v1/laporan/{id}/tindak-lanjut` | `POST` | Khusus `ADMIN` | `201` (`Location`), `400`, `401`, `403`, `404`, `409`, `422`, `500` | Pencatatan tindak lanjut resmi oleh Tim Investigasi lengkap dengan tanda tangan digital Ed25519 (`tests/api/tindak-lanjut-verifikasi.test.ts`). |
| `/api/v1/laporan/{id}/verifikasi` | `GET` | Publik (*zero-login*) | `200` (`no-store`), `400`, `404`, `500` | Audit terbuka atas tanda tangan Ed25519 Bukti Terima & Tindak Lanjut serta sidik jari SHA-256 kunci publik (`tests/api/tindak-lanjut-verifikasi.test.ts`). |
| `/api/v1/pengguna` | `GET` | Khusus `ADMIN` | `200`, `401`, `403`, `500` | DTO minimal pengguna (`id`, `name`, `email`, `role`) untuk manajemen akun admin (`tests/api/akses-laporan.test.ts`, `e2e/akses.spec.ts`). |
| `/api/v1/cuaca` | `GET` | Publik | `200` (`no-store`), `400`, `503` | Konsumsi layanan eksternal Open-Meteo dengan validasi koordinat & fallback `503` (`tests/api/cuaca.test.ts`). |

### 2. Dokumentasi OpenAPI (`docs/api/openapi.yaml`)

Spesifikasi lengkap OpenAPI 3.1.0 tersimpan di `docs/api/openapi.yaml` (0 error, 0 warning):

```bash
# Memvalidasi spesifikasi OpenAPI 3.1.0
npx @redocly/cli lint docs/api/openapi.yaml

# Membuka pratinjau interaktif dokumentasi API di browser lokal
npx @redocly/cli preview-docs docs/api/openapi.yaml
```

### 3. Integrasi Layanan Eksternal (Open-Meteo) & Kondisi Antarmuka

- **Alasan Pemilihan:** [Open-Meteo](https://open-meteo.com/en/docs) gratis, tanpa memerlukan kunci API rahasia (tidak ada risiko kebocoran `NEXT_PUBLIC_`), dan menyediakan konteks kondisi cuaca/lingkungan terkini di sekitar kampus (Universitas Pertamina, `-6.23, 106.78`) langsung pada halaman pantau (`/pantau`) dan formulir pelaporan (`/lapor`).
- **Ketahanan & Caching (`src/lib/eksternal/cuaca.ts`):** Memakai `import "server-only"`, membaca alamat dari `CUACA_API_URL`, menerapkan batas waktu `AbortSignal.timeout(5000)`, memvalidasi skema respons dengan Zod (`safeParse`), dan menangani 4 jenis kegagalan (timeout, HTTP `5xx`/`429`, format berubah, gangguan jaringan/DNS) dengan mengembalikan `null` tanpa menjatuhkan halaman. Komponen `KartuCuaca` menggunakan fungsi tercache `ambilCuacaKampusTercache()` (`"use cache"`, `cacheLife("minutes")`, `cacheTag("cuaca-kampus")`, bebas `cookies()`/`headers()`) di dalam `<Suspense>` untuk *streaming* paralel, sementara `GET /api/v1/cuaca` mengembalikan `Cache-Control: no-store`.
- **Kondisi Antarmuka:** Mencakup kondisi **memuat** (`src/app/pantau/loading.tsx` + `<Suspense>`), **kosong** (*empty state* di `src/app/pantau/page.tsx`), **sebagian gagal** (banner amber ramah di `src/components/KartuCuaca.tsx`), **galat** (`src/app/pantau/error.tsx` dengan tombol *Coba lagi*), dan translator RFC 9457 klien (`src/lib/terjemah-problem.ts`).

### 4. Konfigurasi Lingkungan, Basis Data Uji, dan Pengujian Lengkap (`v0.3`)

```bash
# 1. Salin template konfigurasi (isi nilai lokal Anda; JANGAN commit .env / .env.local / .env.test)
cp .env.example .env
cp .env.test.example .env.test

# 2. Terapkan migrasi ke basis data pengembangan & uji, lalu generate Prisma Client
npx prisma migrate deploy
npm run db:test
npx prisma generate

# 3. Jalankan validasi tipe, lint, dan OpenAPI
npx tsc --noEmit
npm run lint
npx @redocly/cli lint docs/api/openapi.yaml

# 4. Jalankan seluruh pengujian otomatis Vitest (16 berkas, 110/110 lulus: unit, API, keamanan, DAL, kripto T3)
npm run test:run

# 5. Jalankan pengujian Kriptografi T1 & T2 (node:test — 13/13 lulus)
npm run test:crypto

# 6. Seed basis data uji produk_uji dan jalankan Playwright E2E (9/9 lulus pada build produksi port 3100)
npx dotenv-cli -e .env.test -- node --conditions=react-server --import tsx prisma/seed-uji.ts
CI=1 npx playwright test

# Atau jalankan seluruh pipeline terpadu (lint + tsc + reset DB uji + coverage + E2E)
CI=1 npm run uji:semua
```

Dokumentasi keamanan lengkap (autentikasi, matriks RBAC, 7 kategori OWASP Top 10:2025, bukti pengujian, dan risiko residual) tersedia di [`docs/keamanan.md`](docs/keamanan.md).

---

## Keamanan Komputasi dan Siber — Tugas 3 (`sec-0.3`)

Milestone `sec-0.3` melengkapi lapisan keamanan jaringan, basis data, *secrets*, pemantauan terpusat, dan kesiapsiagaan respons insiden pada AnonPulse:

### 1. Inventaris Artefak Keamanan (`security/`, `monitoring/`, `scripts/`)

- **Keamanan Jaringan & TLS (Bagian A1):**
  - [`compose.yaml`](compose.yaml) & [`Caddyfile`](Caddyfile): Segmentasi 3 jaringan (`frontend`, `backend` `internal: true`, `monitoring`), hanya `proxy` (`caddy:2.9-alpine`) yang menerbitkan port `80`/`443` dengan TLS 1.2/1.3 & HSTS; `app` dan `db` tanpa `ports:` ke host.
  - [`security/firewall-rules.md`](security/firewall-rules.md), [`security/scan-before.txt`](security/scan-before.txt), [`security/scan-after.txt`](security/scan-after.txt), [`security/tls-check.txt`](security/tls-check.txt).
- **Perlindungan Data, Secrets & Backup 3-2-1 (Bagian A2 & A3):**
  - [`security/data-classification.md`](security/data-classification.md) & [`scripts/db-least-privilege.sql`](scripts/db-least-privilege.sql): Klasifikasi 4 kelas + kepatuhan UU PDP (UU 27/2022) & pemisahan role PostgreSQL (`app_owner` vs `app_runtime`).
  - [`security/secrets.md`](security/secrets.md) & [`security/gitleaks.json`](security/gitleaks.json): Docker Compose `secrets:` (`/run/secrets/*`), rotasi secrets, dan hasil pemindaian Gitleaks 29 commit (0 kebocoran asli).
  - [`scripts/backup-anonpulse.sh`](scripts/backup-anonpulse.sh), [`scripts/restore-test.sh`](scripts/restore-test.sh), [`security/backup-restore.md`](security/backup-restore.md): Backup terenkripsi & bukti uji pemulihan nyata (`8 detik`, target RTO $\le 15$ menit).
  - [`security/risk-register.md`](security/risk-register.md) (Single Source of Truth `R-01`–`R-06`, analisis sebelum–sesudah & risiko tersisa; [`risk-register.md`](risk-register.md) root menunjuk ke berkas ini).
- **Security Logging, Deteksi & Respons Insiden (Bagian B1–B4):**
  - [`src/lib/log-format.ts`](src/lib/log-format.ts), [`src/lib/log-keamanan.ts`](src/lib/log-keamanan.ts), [`src/lib/log-keamanan.test.ts`](src/lib/log-keamanan.test.ts): Structured JSON UTC logger + *redaction* password/token/cookie/PII.
  - [`monitoring/config.alloy`](monitoring/config.alloy) & [`monitoring/grafana/provisioning/`](monitoring/grafana/provisioning/alerting/anonpulse-rules.yaml): Stack `loki` (tanpa port luar) + `alloy` (`:ro`) + `grafana` (`127.0.0.1:3001:3000`).
  - [`security/detection/`](security/detection/det-01-password-guessing.yml) (`det-01`, `det-02`, `det-03`, `simulate-attacks.mjs`) & [`security/alerts-analysis.md`](security/alerts-analysis.md).
  - [`security/bcp.md`](security/bcp.md), [`security/playbooks/`](security/playbooks/pb-01-password-guessing.md) (`pb-01`, `pb-02`, `pb-03` termasuk notifikasi 3×24 jam Pasal 46 UU PDP), dan [`security/tabletop-report.md`](security/tabletop-report.md).

### 2. Perintah Menjalankan Ulang Stack, Simulasi, & Audit (`sec-0.3`)

```bash
# 1. Validasi unit test logger & konfigurasi Compose + profil monitoring
npx vitest run src/lib/log-keamanan.test.ts
docker compose --profile monitoring config --quiet

# 2. Jalankan stack aplikasi + reverse proxy TLS + logging terpusat
docker compose --profile monitoring up -d --build

# 3. Jalankan simulasi serangan terkendali ke lab lokal (DET-01, DET-02, DET-03 + Benign)
node security/detection/simulate-attacks.mjs

# 4. Uji backup terenkripsi & uji restore otomatis pada container terisolasi
bash scripts/backup-anonpulse.sh
bash scripts/restore-test.sh
```

---

## Modul Kriptografi Dasar (Tugas 1)

Modul ini mengimplementasikan fondasi kriptografi modern untuk menjamin kerahasiaan (_confidentiality_), integritas (_integrity_), dan penyamaran identitas (_pseudonymity_) pada alur pelaporan insiden kampus AnonPulse.

### 1. Tabel Kebutuhan Keamanan Data

| No    | Elemen Data Produk                              | Tujuan Keamanan                                    | Ancaman / Risiko Nyata                                                                                                                         | Mekanisme Kriptografi                                                                            | Prioritas       |
| :---- | :---------------------------------------------- | :------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------- | :-------------- |
| **1** | **Deskripsi / Kronologi Aduan** (`chronology`)  | Confidentiality (Kerahasiaan)                      | Kebocoran narasi sensitif korban/saksi jika database atau media penyimpanan dibobol pihak ketiga.                                              | Enkripsi Simetris Otentikasi: **AES-256-GCM** (_Authenticated Encryption with Associated Data_). | **Tinggi (P1)** |
| **2** | **Secret Tracking Token** (Kunci Akses Pelapor) | Integrity & Pseudonymity (Integritas & Penyamaran) | Operator atau administrator sistem mengaitkan token pelacak langsung dengan sesi pengguna jika disimpan dalam bentuk teks polos (_plaintext_). | Fungsi Hash Satu Arah: **SHA-256** (hanya menyimpan nilai digest di basis data).                 | **Tinggi (P1)** |
| **3** | **Berkas Lampiran Bukti** (`evidence file`)     | Integrity (Keaslian & Anti-Tampering)              | Berkas bukti digital diganti, diubah, atau dimanipulasi setelah dikirimkan tanpa dapat terdeteksi.                                             | _Cryptographic Digest_: **SHA-256 Checksum** terhadap _buffer_ biner berkas.                     | **Sedang (P2)** |

### 2. Rancangan Teknis Komponen

- **Komponen Enkripsi Simetris (AES-256-GCM)**
  - **Masukan:** String teks kronologi aduan (UTF-8) dan kunci simetris 256-bit (Buffer 32 byte).
  - **Proses:** Pembangkitan IV acak 12-byte standar NIST menggunakan CSPRNG, pembentukan _cipher_, proses enkripsi bertahap, dan ekstraksi _authentication tag_ (16 byte).
  - **Keluaran:** Objek payload berisi `ciphertext` (Hex), `iv` (Hex), dan `authTag` (Hex).
  - **Sumber Keacakan:** `crypto.randomBytes(12)` (CSPRNG bawaan Node.js).
  - **Representasi Data:** Serialisasi string heksadesimal.

- **Komponen Pembangkit & Penyerak Token Pelacak (SHA-256)**
  - **Masukan:** Token alfanumerik acak dengan format sintetis `ANON-XXXX-XXXX`.
  - **Proses:** Transformasi deterministik satu arah menggunakan SHA-256.
  - **Keluaran:** String _hash_ sepanjang 64 karakter heksadesimal.
  - **Sumber Keacakan:** `crypto.randomBytes(8)` untuk pembuatan token mentah sebelum diproses _hash_.
  - **Representasi Data:** Heksadesimal format teks ASCII standar.

- **Komponen Pemeriksa Integritas Bukti Digital (SHA-256 Checksum)**
  - **Masukan:** Objek Buffer data biner dari berkas yang diunggah.
  - **Proses:** Perhitungan _digest_ kriptografis SHA-256 terhadap seluruh aliran biner berkas.
  - **Keluaran:** Nilai sidik jari berkas (_fingerprint_) sepanjang 64 karakter heksadesimal.
  - **Sumber Keacakan:** Deterministik murni (tidak memerlukan keacakan).
  - **Representasi Data:** Heksadesimal.

### 3. Cara Menjalankan Komponen dan Pengujian Otomatis

Pengujian unit otomatis mencakup 5 skenario (3 uji positif, 1 uji negatif manipulasi data, dan 1 uji batas panjang kunci):

```bash
npm run test:crypto
```

- Hasil test

![Hasil Test](image-3.png)

Simpan berkas `README.md` (`Ctrl + S`).

---

### Tahap 2: Manajemen Git (Commit, Push, dan Tagging)

Sesuai aturan manajemen Git antar-mata kuliah pada proyek ini (menggunakan pesan commit `feat(kripto): ...`) dan instruksi tugas (tag `v0.1`):

Jalankan runtutan perintah berikut di terminal:

1. **Periksa status berkas yang berubah:**
   ```bash
   git status
   git add .
   git commit -m "feat(kripto): implementasi komponen kriptografi dasar dan skenario uji otomatis"
   git push origin main
   git tag -d v0.1
   git tag -a v0.1 -m "Rilis Tugas 1 Kriptografi & PAW"
   git push origin v0.1 --force
   git log -1 --stat
   ```

---

## Modul Kriptografi Tugas 3 (`v0.3`) — Kunci Publik & Manajemen Kunci

Pada versi `v0.3`, AnonPulse mengintegrasikan **Enkripsi Hibrida pola KEM/HPKE (X25519 + HKDF-SHA256 + AES-256-GCM)**, **Tanda Tangan Digital (Ed25519)**, serta **Manajemen Siklus Hidup Kunci Berversi (`kid`, NIST SP 800-57)** ke alur utama pelaporan tanpa mengorbankan prinsip *zero-login anonymity* bagi pelapor.

### 1. Diagram Alur Data Utama

```mermaid
flowchart LR
    P["Pelapor Anonim (Zero-Login)"] -->|"Kronologi mentah (tanpa PII)"| E["kirimLaporanTerenkripsi()\nX25519 Ephemeral + HKDF-SHA256 + AES-256-GCM\nAAD: versi|kid|kodeLaporan"]
    REG[("Registri Kunci Publik\n(kid, status, sidikJari SHA-256)")] -->|"Kunci publik X25519 aktif"| E
    E -->|"paketHibrida (overhead 60 B)\n+ Bukti Terima Ed25519"| DB[("PostgreSQL\nLaporan & TindakLanjut")]
    DB -->|"paketHibrida + kid"| TIM["Tim Investigasi\nbukaLaporanOlehTim()\n(Kunci privat X25519 di luar repo)"]
    TIM -->|"buatTindakLanjutBertandaTangan()\nEd25519 privat aktif + jam server"| DB
    DB -->|"Bukti Terima + Tindak Lanjut"| VER["Verifikasi Publik (/pantau & API)\nverifikasiBuktiDanTindakLanjut()"]
    REG -->|"Kunci publik Ed25519 by kid\n+ kebijakan aktif/nonaktif/dicabut"| VER
```

### 2. Tabel Peran Setiap Kunci Produk

| Nama Kunci | Jenis | Pembuat | Pemegang | Tujuan | Tempat Penyimpanan | Cryptoperiod |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Kunci Privat Enkripsi Satgas (`enc-YYYY-NN`)** | Asimetris X25519 (32 B raw) | Operator Satgas (`scripts/kelola-kunci.ts`) | Server / Tim Investigasi | Membuka paket laporan hibrida (`bukaHibrida`) dan *re-wrap* saat rotasi | Di luar repositori: `.keys/<kid>.key` (izin `0600`) atau `ANONPULSE_X25519_PRIV_HEX` di `.env.local` | 365 hari (rotasi rutin ke `nonaktif`) |
| **Kunci Publik Enkripsi Satgas (`enc-YYYY-NN`)** | Asimetris X25519 (32 B raw) | Operator Satgas | Registri Publik / Alur Pelaporan | Membungkus laporan anonim agar hanya Satgas yang dapat mendekripsi | Registri kunci publik (`.keys/registri-publik.json`) & ditampilkan sidik jarinya di `/api/v1/laporan/[id]/verifikasi` | 365 hari (disimpan di registri sebagai arsip saat `nonaktif`) |
| **Kunci X25519 Sementara (*Ephemeral*)** | Asimetris X25519 (32 B raw) | Alur `bungkusHibrida()` per laporan | Hanya di memori saat enkripsi (privat langsung dibuang; `epk` 32 B ikut paket) | Membentuk rahasia bersama ECDH unik untuk setiap laporan | Privat tidak pernah disimpan; `epk` 32 B tertanam di awal `paketHibrida.payloadHex` | Sekali pakai (1 laporan) |
| **Kunci Sesi AES-256-GCM Per Laporan** | Simetris AES-256 (32 B, HKDF-SHA256) | `bungkusHibrida()` & `bukaHibrida()` | Hanya di memori saat enkripsi/dekripsi (dihapus `.fill(0)` di `finally`) | Enkripsi terautentikasi (AEAD) kronologi laporan dengan AAD `versi\|kid\|kodeLaporan` | Tidak pernah disimpan ke disk/DB; diturunkan ulang saat dekripsi | Sekali pakai (1 laporan) |
| **Kunci Privat Tanda Tangan Satgas (`sig-YYYY-NN`)** | Asimetris Ed25519 (32 B seed) | Operator Satgas (`scripts/kelola-kunci.ts`) | Server / Tim Investigasi | Menandatangani Bukti Terima laporan dan catatan Tindak Lanjut kanonis | Di luar repositori: `.keys/<kid>.key` (izin `0600`) atau `ANONPULSE_ED25519_PRIV_HEX` di `.env.local` | 365 hari (rotasi rutin ke `nonaktif`; `dicabut` bila bocor) |
| **Kunci Publik Tanda Tangan Satgas (`sig-YYYY-NN`)** | Asimetris Ed25519 (32 B raw) | Operator Satgas | Publik / Pelapor / Auditor | Memverifikasi keaslian Bukti Terima & catatan Tindak Lanjut di `/pantau/[id]` dan API | Registri kunci publik (`.keys/registri-publik.json`) lengkap dengan sidik jari SHA-256 | 365 hari (tetap disimpan untuk verifikasi arsip `SAH_ARSIP` / `SAH_SEBELUM_KOMPROMI`) |
| **Kunci Induk Simetris T2 (`APP_MASTER_KEY` → `kunciAduan`)** | Simetris 256-bit + HKDF-SHA256 | Operator sistem (`bangkitkanKunciInduk()`) | Server (modul `v0.2`) | Menurunkan kunci simetris domain `"anonpulse v0.2 aduan"` untuk enkripsi AEAD T2 | Variabel lingkungan `APP_MASTER_KEY` di `.env` / `.env.local` (di luar repositori) | Rotasi berkala / digantikan X25519 hibrida pada alur `v0.3` |

### 3. Cara Memastikan Keaslian Kunci Publik (Verifikasi Sidik Jari SHA-256)

1. Operator membangkitkan kunci lokal dan mencetak ringkasan publik (tanpa pernah mencetak kunci privat):
   ```bash
   npx tsx scripts/kelola-kunci.ts init
   npx tsx scripts/kelola-kunci.ts daftar
   ```
2. Salin nilai **sidik jari SHA-256** (format 16 grup 4 karakter hex, contoh `DB13:F7D3:...`) untuk `kid` aktif dan publikasikan di kanal resmi kampus (mis. portal Satgas PPKP / papan pengumuman resmi).
3. Pelapor anonim atau auditor membuka `/pantau/[id]` atau memanggil `GET /api/v1/laporan/{id}/verifikasi`, lalu mencocokkan kolom `sidikJari` yang ditampilkan dengan sidik jari resmi kampus untuk memastikan kunci publik tidak disubstitusi.

### 4. Penunjuk Berkas Utama Tugas 3 (Bagian A & Bagian B)

- **Bagian A (Kunci Publik & Integrasi Alur Utama):**
  - Enkripsi Hibrida X25519+HKDF+AES-256-GCM: `src/lib/crypto/hibrida.ts`
  - Tanda Tangan Digital Ed25519 & Sidik Jari SHA-256: `src/lib/crypto/tanda-tangan.ts`
  - Integrasi Alur Utama: `src/lib/crypto/alur-laporan.ts`, `src/lib/crypto/runtime-kunci.ts`, `src/app/lapor/actions.ts`, `src/lib/layanan/laporan.ts`, `src/app/pantau/tindak-lanjut-actions.ts`, `src/app/pantau/[id]/page.tsx`, `src/app/api/v1/laporan/[id]/verifikasi/route.ts`
- **Bagian B (Fitur Manajemen Kunci, Rancangan & Keputusan):**
  - Manajemen Siklus Hidup Kunci NIST SP 800-57: `src/lib/crypto/manajemen-kunci.ts`
  - Utilitas CLI Operator: `scripts/kelola-kunci.ts`
  - Skrip Pengukuran Empiris: `scripts/ukur-tugas3.ts`
  - Rancangan Fitur (B1): `docs/rancangan-fitur-t3.md`
  - Keputusan & Perbandingan 3 Alternatif (B2): `KEPUTUSAN.md`
  - Pengujian Otomatis (A3 & B4): `tests/crypto-tugas3.test.ts`

### 5. Tabel Skenario Uji Tugas 3 (A3 & B4)

| ID | Kelompok | Kategori | Skenario Pengujian | Hasil yang Diharapkan | Status |
| :---: | :---: | :---: | :--- | :--- | :---: |
| **T3-A1** | Bagian A | Positif | Alur penuh: bungkus hibrida X25519 + bukti terima Ed25519 + buka oleh Tim + tindak lanjut & verifikasi publik | Plaintext pulih identik, overhead tepat 60 B, status verifikasi `SAH` | **LULUS** |
| **T3-A2** | Bagian A | Negatif | Manipulasi 1 byte ciphertext atau 1 byte authTag AES-GCM | Ditolak secara gagal tertutup (`Dekripsi hibrida gagal`) | **LULUS** |
| **T3-A3** | Bagian A | Negatif | Dekripsi memakai kunci privat X25519 pihak lain | Ditolak secara gagal tertutup | **LULUS** |
| **T3-A4** | Bagian A | Negatif | Pemindahan paket ke `kodeLaporan` / AAD berbeda | Ditolak secara gagal tertutup | **LULUS** |
| **T3-A5** | Bagian A | Negatif | Modifikasi 1 karakter tindak lanjut atau verifikasi memakai kunci publik lain / input cacat | Status `TIDAK_SAH` / `false` tanpa *crash* | **LULUS** |
| **T3-A6** | Bagian A | Batas | Paket hibrida dengan `epk` 32 byte bernilai semua nol | Ditolak secara gagal tertutup (`epk tidak sah`) | **LULUS** |
| **T3-A7** | Bagian A | Standar | Vektor uji resmi **RFC 8032 TEST 1 (Ed25519)** & **RFC 7748 §6.1 (X25519)** | Signature & shared secret cocok 100% bit-per-bit | **LULUS** |
| **T3-B1** | Bagian B | Positif | Rotasi rutin `kid-1 → kid-2`: Laporan 2 pakai `kid-2` aktif, Laporan 1 tetap bisa dibuka & terverifikasi `SAH_ARSIP` | Invarian 1 kunci aktif terjaga; arsip lama tetap utuh | **LULUS** |
| **T3-B2** | Bagian B | Negatif | Verifikasi `kid` fiktif (`TIDAK_SAH`) & tolak penerbitan data baru memakai kunci `nonaktif`/kedaluwarsa | Ditolak secara gagal tertutup | **LULUS** |
| **T3-B3** | Bagian B | Kompromi | **Sebelum vs Sesudah fitur** saat kunci bocor pada `T_bocor`: asli sebelum `T_bocor` vs palsu sesudah `T_bocor` | Sebelum fitur: palsu lolos (`true`); Sesudah fitur: asli `SAH_SEBELUM_KOMPROMI`, palsu `MENCURIGAKAN_KOMPROMI`, kunci ditolak untuk operasi baru | **LULUS** |
| **T3-B4** | Bagian B | Pemulihan | *Re-wrap* paket X25519 lama ke kunci X25519 aktif baru (`rotasiBungkusLaporan`) | Kunci baru membuka plaintext identik; kunci lama gagal tertutup | **LULUS** |

**Perintah Menjalankan Ulang Pengujian & Pengukuran Empiris:**

```bash
# Menjalankan seluruh uji Tugas 3 (Vitest — 11/11 lulus)
npx vitest run tests/crypto-tugas3.test.ts

# Menjalankan seluruh uji kriptografi Tugas 1, 2, dan 3 sekaligus (24/24 lulus)
# Catatan: tests/crypto.test.ts & tests/crypto-tugas2.test.ts memakai node:test (npm run test:crypto), sedangkan Tugas 3 memakai Vitest
npm run test:crypto && npx vitest run tests/crypto-tugas3.test.ts

# Menjalankan pengukuran empiris ukuran byte, overhead, dan latensi (ms)
npx tsx scripts/ukur-tugas3.ts
```

### 6. Keterbatasan Eksplisit (`v0.3`)

- **Tidak Ada *Forward Secrecy* untuk Ciphertext Lama yang Sudah Disadap:** Kunci privat X25519 penerima bersifat statis sepanjang *cryptoperiod* (365 hari). Jika kunci privat penerima bocor dan penyerang sudah merekam ciphertext lama sebelumnya, ciphertext tersebut dapat didekripsi.
- **Perlindungan *Replay* di Lapisan Aplikasi:** Mekanisme kriptografi saja tidak mencegah pengiriman ulang paket identik; deduplikasi ditegakkan di lapisan aplikasi/database (`token @unique`, `judul @unique`, dan `@@unique([laporanId, petugas])`).
- **Keaslian Kunci Publik Awal Belum Memakai CA X.509 Penuh:** Distribusi keaslian kunci publik awal mengandalkan publikasi sidik jari SHA-256 melalui saluran resmi kampus (*out-of-band*).
- **Ketergantungan Jam Server:** Evaluasi batas waktu kompromi (`dicabutSejak`) bergantung pada keakuratan jam server penerimaan (`waktuDiterimaServer`).
