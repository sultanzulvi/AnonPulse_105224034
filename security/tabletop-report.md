# Laporan Simulasi Insiden (*Tabletop Exercise*) & Evaluasi Pascainsiden — AnonPulse

- **Tanggal Pelaksanaan:** 2026-12-27
- **Versi Rilis:** `sec-0.3` (Tugas 3 KKS — Bagian B4)
- **Playbook yang Diuji:** [`PB-01`](playbooks/pb-01-password-guessing.md), [`PB-02`](playbooks/pb-02-unauthorized-access-key-compromise.md), dan prosedur pemulihan [`PB-03`](playbooks/pb-03-data-breach-ransomware.md)
- **Rujukan Risk Register:** **R-01**, **R-02**, **R-03**, **R-04**, **R-06** ([`security/risk-register.md`](risk-register.md))
- **Rujukan Bukti Nyata:** [`security/alerts-analysis.md`](alerts-analysis.md), [`security/backup-restore.md`](backup-restore.md), [`tests/crypto-tugas3.test.ts`](../tests/crypto-tugas3.test.ts)

> [!NOTE]
> Laporan ini mendokumentasikan satu latihan simulasi insiden (*tabletop exercise*) yang menautkan **keluaran simulasi log UTC nyata** (`simulate-attacks.mjs` pukul `09:41 UTC` di Loki) dengan skenario lanjutan dugaan kompromi akun/kunci Ed25519 serta **uji pemulihan basis data nyata** (`8 detik` pada [`backup-restore.md`](backup-restore.md)).

---

## 1. Skenario Insiden & Peserta

- **Skenario Latihan:**
  1. Pada `09:41:27 UTC`, skrip simulasi memicu **12 percobaan login gagal beruntun** ke endpoint `/api/auth/sign-in/email` (`DET-01`), disusul percobaan akses tanpa otorisasi ke `/api/v1/pengguna` (`401`/`403`) dan modifikasi laporan lintas pengguna (`PATCH /api/v1/laporan/991..992` → `404` anti-IDOR) oleh akun `PENGGUNA` (`DET-02`).
  2. Dalam skenario *tabletop*, tim mengasumsikan skenario terburuk lanjutan: penyerang sempat memperoleh kredensial lama workstation petugas dan berpotensi membaca kunci privat penandatanganan Ed25519 (`sig-2026-01`) sejak `T_bocor = 2026-12-27T09:40:00Z`, lalu mencoba memalsukan tindak lanjut sekaligus menguji kesiapan pemulihan database apabila integritas tabel perlu dikembalikan.
- **Peserta & Peran:**
  - **Komandan Insiden & Key Custodian:** Sultan Zulvi Risda (`105224034`)
  - **Sistem Terlibat:** `anonpulse-proxy` (Caddy TLS), `anonpulse-app` (Next.js 16 + Better Auth), `anonpulse-db` (PostgreSQL + `app_runtime`), `anonpulse-alloy` → `anonpulse-loki` → `anonpulse-grafana`.

---

## 2. Kronologi Deteksi hingga Pemulihan (Waktu UTC)

| Tahap NIST SP 800-61r3 | Waktu (UTC) | Peristiwa & Tindakan Nyata / Simulasi | Rujukan Bukti / Output |
| :--- | :---: | :--- | :--- |
| **Deteksi (`DE.CM`)** | `09:41:25Z` – `09:41:27Z` | Aktivitas awal *benign* (`acct_773d7c7821cf`: 3× `auth.login_failed`, 1× `auth.login_success`), diikuti **12× `auth.login_failed`** (`1`× `401 invalid_credentials`, `11`× `429 rate_limited`) ke `acct_e6dd265ced4a`. | Log JSON stdout `anonpulse-app` & kueri Loki (`23` kejadian > ambang `10`, [`alerts-analysis.md`](alerts-analysis.md)). |
| **Deteksi Lanjutan** | `09:41:27Z` – `09:41:28Z` | Muncul **6× `authz.denied`** pada `/api/v1/pengguna` (`401`, `403`) dan `PATCH /api/v1/laporan/991..992` (`404 idor_or_not_found`) serta **24 probe port** (`UFW BLOCK` `198.51.100.99`). | Log `anonpulse-app` & `monitoring/logs/ufw-lab.log` (`72` entri di Loki). |
| **Triase & Analisis Timeline** | `09:43:00Z` *(Tabletop)* | Analis memverifikasi jam UTC seluruh container selisih **0 detik**, memilah `acct_773d7c7821cf` sebagai *benign* (`3` gagal + sukses), dan menandai `acct_e6dd265ced4a` + probing IDOR sebagai **True Positive** (`DET-01` & `DET-02`). | Kueri `sum by (ip, account)` di Loki membedakan hash `acct_*` tanpa kebocoran PII/sandi. |
| **Decision Point (`RS.MA`)** | `09:45:00Z` *(Tabletop)* | Karena terdeteksi upaya akses rute admin berulang pasca-serangan login dan skenario simulasi mencatat risiko bocornya workstation operator sejak `09:40:00Z`, Komandan Insiden mengeskalasi dari **PB-01 → PB-02** (cabut sesi & cabut kunci Ed25519 dengan `dicabutSejak`). | Kriteria eskalasi Bagian 2 [`pb-02`](playbooks/pb-02-unauthorized-access-key-compromise.md). |
| **Preservasi Bukti & Penahanan (`RS.MI`)** | `09:46:30Z` *(Tabletop)* | Ekspor bukti log JSON UTC & daftar sesi DB, hitung SHA-256 (*chain of custody*), hapus sesi aktif target, dan jalankan `cabutKunciKompromi` memakai `dicabutSejak = 2026-12-27T09:40:00Z`. | Bukti perilaku tervalidasi di uji `T3-B3` [`crypto-tugas3.test.ts`](../tests/crypto-tugas3.test.ts): data sebelum `T_bocor` → `SAH_SEBELUM_KOMPROMI`, data setelah `T_bocor` → `MENCURIGAKAN_KOMPROMI`. |
| **Eradikasi & Rotasi Kunci (`RS.MI`)** | `09:48:00Z` *(Tabletop)* | Jalankan `npx tsx scripts/kelola-kunci.ts rotasi tanda_tangan_ed25519` (dan `enkripsi_x25519` bila terindikasi), rotasi `BETTER_AUTH_SECRET`, serta restart `anonpulse-app`. | Invarian 1 kunci aktif terjaga; arsip lama tetap dapat diaudit lewat registri berversi `kid`. |
| **Pemulihan & Verifikasi (`RC.RP`)** | `09:50:00Z` *(Rujukan Uji Nyata `09:02Z`)* | Jalankan simulasi pemulihan DB terenkripsi menggunakan prosedur `scripts/restore-test.sh` pada container bersih `uji-restore` dan terapkan kembali role `app_runtime` (`db-least-privilege.sql`). | Uji nyata [`backup-restore.md`](backup-restore.md): **`8 detik`** (`09:02:21Z` → `09:02:29Z`), `RESTORE_EXIT=0`, baris cocok 100% (`Laporan: 2`, `TindakLanjut: 1`, `user: 2`). |

---

## 3. Evaluasi Ketercapaian Target RTO & RPO

| Metrik Target | Nilai Target ([`bcp.md`](bcp.md)) | Hasil Simulasi / Pengukuran Nyata | Status Ketercapaian |
| :--- | :---: | :--- | :---: |
| **RTO Pemulihan Basis Data** | **$\le 15$ menit** (`900` detik) | **`8 detik`** pada uji pemulihan nyata container `uji-restore` (`09:02:21Z`–`09:02:29Z`) + ~2 menit penyiapan role `app_owner`/`app_runtime`. | **TERCAPAI** *(margin > 12 menit untuk skala data kampus yang lebih besar)* |
| **RTO Respons Penahanan & Rotasi Kunci (`PB-01`/`PB-02`)** | **$\le 30$ menit** | **~9 menit** dalam skenario kronologi *tabletop* (`09:41Z` deteksi hingga `09:50Z` rotasi & verifikasi layanan). | **TERCAPAI** |
| **RPO (*Recovery Point Objective*)** | **$\le 24$ jam** | Backup harian terenkripsi `.backups/anonpulse-20261227T090128Z.dump.enc` tersedia sebelum jendela serangan; ditambah kebijakan *snapshot* wajib sebelum migrasi. | **TERCAPAI** |

---

## 4. Evaluasi Pascainsiden & Minimal 3 Perbaikan Konkret

Meskipun pembatasan *rate limit* (`429`), kontrol RBAC/IDOR (`401`/`403`/`404`), dan pemulihan basis data (`8 detik`) berjalan sesuai target, simulasi menyingkap **4 celah operasional** yang ditindaklanjuti ke rencana perbaikan konkret:

| ID | Temuan Celah Saat Simulasi | Perbaikan Konkret yang Dirancang | Pemilik (*Owner*) | Target Penyelesaian |
| :-: | :--- | :--- | :--- | :--- |
| **AI-01** | Aturan deteksi `DET-01`–`DET-03` sudah termuat di Grafana (`health: ok`), tetapi pada simulasi cepat *pending period* `1m` dan notifikasi keluar (webhook/email) belum diotomasi penuh dan status `Firing` UI perlu diverifikasi langsung. | Tambahkan *Contact Point* Grafana Alerting (webhook lokal / email on-call) serta rekam bukti status `Firing` live setelah menunggu > 60 detik pada demonstrasi `sec-0.3` / Final Project. | Operator Keamanan / DevSecOps | Sebelum demo `sec-0.3` & Final Project (`v1.0`) |
| **AI-02** | Seluruh trafik dari host ke `proxy` (`Caddy`) teragregasi sebagai satu IP bridge Docker (`172.21.0.1`), sehingga percobaan *benign* dan *attacker* yang berjalan dalam 1 menit berbagi penghitung IP `rateLimit` Better Auth. | Di VM produksi Linux dengan *reverse proxy* publik, konfigurasi `trusted_proxies` Caddy & CIDR NAT kampus dengan benar agar IP klien asli (`X-Forwarded-For`) tercatat terpisah, dan gunakan *key* gabungan `(ip, account)` di Grafana. | Admin Infrastruktur | Final Project (`v1.0`) |
| **AI-03** | Akun `ADMIN` Satgas masih mengandalkan email + kata sandi tanpa autentikasi multi-faktor (MFA), dan di Windows lab skrip backup memakai fallback OpenSSL simetris karena biner `age` belum terpasang. | Aktifkan MFA (TOTP / passkey) khusus role `ADMIN` di Better Auth, serta pasang biner `age` di server produksi Linux agar server hanya menyimpan kunci publik (`BACKUP_AGE_RECIPIENT`). | Pengembang Aplikasi & Admin Sistem | Final Project (`v1.0`) |
| **AI-04** | Saat uji *tabletop* pencabutan kunci `X25519`, fungsi `rotasiBungkusLaporan()` baru tersedia di level pustaka [`alur-laporan.ts`](../src/lib/crypto/alur-laporan.ts) dan belum memiliki perintah *batch* di CLI `kelola-kunci.ts`. | Tambahkan subperintah `npx tsx scripts/kelola-kunci.ts rewrap-db` (terintegrasi Prisma `app_owner`/`app_runtime`) untuk membungkus ulang seluruh `Laporan` aktif ke `kid` X25519 terbaru secara atomik. | Key Custodian / Pengembang Kripto | Final Project (`v1.0`) |
