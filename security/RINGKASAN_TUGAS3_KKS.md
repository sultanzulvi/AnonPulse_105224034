# Ringkasan Tugas 3 Keamanan Komputasi dan Siber (KKS — `sec-0.3`)

Dokumen ini merangkum seluruh pekerjaan, perubahan berkas, bukti pengujian nyata, dan status risiko pada **Tugas 3 Keamanan Komputasi dan Siber** untuk platform **AnonPulse**.

---

## 1. Identitas Rilis & Ringkasan Eksekutif

- **Repositori:** `https://github.com/sultanzulvi/AnonPulse_105224034`
- **Branch Kerja & Integrasi:** `tugas-3/kks` → digabungkan (*fast-forward*) ke `main`
- **Tag Rilis:** `sec-0.3` *(menunjuk ke commit **`505c5fe`**, tanpa mengubah tag `v0.3` di `ebcdd5c`)*
- **Tanggal Pengerjaan:** `2026-12-27`
- **Ruang Lingkup:**
  - **Bagian A (Keamanan Jaringan, Data & Analisis Risiko):** Segmentasi 3 jaringan Docker Compose, reverse proxy TLS 1.2/1.3 + HSTS (Caddy), kebijakan firewall `ufw`, pemindahan kredensial container ke Docker Compose `secrets:`, audit riwayat Git dengan Gitleaks, klasifikasi data berbasis UU PDP (UU 27/2022), pemisahan hak akses basis data (`app_owner` vs `app_runtime`), backup terenkripsi 3-2-1 + uji pemulihan terukur, serta konsolidasi *before–after* di [`security/risk-register.md`](risk-register.md).
  - **Bagian B (Logging Terpusat, Deteksi & Respons Insiden):** Peningkatan `src/lib/log-keamanan.ts` menjadi *structured JSON logger* UTC dengan *redaction* ketat, integrasi stack `Alloy -> Loki -> Grafana`, 3 aturan deteksi ala Sigma + skrip simulasi terkendali, analisis peringatan (*True Positive* vs *False Positive* & *tuning*), *Business Continuity Plan* (`security/bcp.md`), 3 *playbook* NIST SP 800-61r3 (termasuk kewajiban notifikasi 3×24 jam Pasal 46 UU PDP), serta *Tabletop Exercise & After Action Report*.

---

## 2. Kronologi Pekerjaan yang Dilakukan

1. **Audit Awal Lingkungan & Artefak Eksisting:** Memeriksa `compose.yaml`, `Dockerfile`, `next.config.ts`, `src/lib/log-keamanan.ts`, `security/risk-register.md`, duplikasi `risk-register.md` di root, serta ketersediaan alat lokal (`docker`, `docker compose`, `openssl 3.5.7`, dan image container `instrumentisto/nmap`, `zricethezav/gitleaks`).
2. **Bagian A1 — Segmentasi Jaringan, Reverse Proxy TLS/HSTS & Firewall:** Membuat `Caddyfile` (`anonpulse.test`, `tls internal` TLS 1.2/1.3, HSTS `max-age=63072000; includeSubDomains`), menambahkan `.dockerignore`, memperbaiki `Dockerfile` + bypass build-time `SKIP_DB_PRERENDER=1` di `src/lib/layanan/laporan.ts`, menutup seluruh `ports:` dari `app` dan `db` di `compose.yaml` dengan jaringan `backend: internal: true`, menyusun `security/firewall-rules.md`, dan mengambil bukti nyata `scan-before.txt`, `scan-after.txt`, dan `tls-check.txt`.
3. **Bagian A2 — Klasifikasi Data UU PDP, DB Least Privilege, Secrets & Backup–Restore:** Memetakan 4 kelas data dan minimalisasi data UU PDP (`security/data-classification.md`), memisahkan role PostgreSQL (`scripts/db-least-privilege.sql`) dan menguji penolakan `DROP TABLE`/`CREATE TABLE` oleh `app_runtime`, memindahkan secrets ke `/run/secrets/*` di `compose.yaml` + membuat `security/secrets.md`, menjalankan Gitleaks pada 29 commit (`security/gitleaks.json`), serta membuat dan menjalankan langsung `scripts/backup-anonpulse.sh` dan `scripts/restore-test.sh` (`security/backup-restore.md`).
4. **Bagian A3 — Konsolidasi Risiko Sebelum–Sesudah:** Mengubah `risk-register.md` di root menjadi penunjuk resmi ke `security/risk-register.md`, lalu memperbarui `security/risk-register.md` dengan perbandingan skor, kontrol, bukti nyata, dan *residual risk* untuk `R-01`–`R-06`.
5. **Bagian B1 & B2 — Structured JSON Logging, Alloy–Loki–Grafana, Deteksi & Analisis Peringatan:** Memecah formatter murni (`src/lib/log-format.ts`) dan logger server (`src/lib/log-keamanan.ts`), menyambungkan event `auth.login_failed`, `auth.login_success`, `authz.denied`, dan `admin.action` ke seluruh alur autentikasi/API/Server Action/CLI kunci, menambahkan profil `monitoring` (`loki`, `alloy`, `grafana`) di `compose.yaml`, menyambungkan container `app` ke PostgreSQL via `app_runtime` + `/run/secrets/db_password`, membuat 3 aturan Sigma + `simulate-attacks.mjs`, menjalankan simulasi ke `https://anonpulse.test`, dan mendokumentasikan `security/alerts-analysis.md`.
6. **Bagian B3 & B4 — BCP, Playbook Incident Response & Tabletop Report:** Menyusun `security/bcp.md`, 3 playbook (`pb-01` s.d. `pb-03`), dan `security/tabletop-report.md`, lalu memperbarui `README.md` dan `AI_LOG.md`.
7. **Audit Regresi & Rilis Tag `sec-0.3`:** Memperbaiki mock `server-only` di `src/app/dasbor/actions.test.ts` serta fixture dummy di `src/lib/log-keamanan.test.ts`, menjalankan penuh `npx tsc --noEmit`, `npm run test:crypto`, `npx vitest run`, dan `gitleaks dir`, lalu melakukan commit di `tugas-3/kks`, merge ke `main`, tagging `sec-0.3`, dan push ke GitHub (`505c5fe`).

---

## 3. Inventaris Lengkap File yang Ditambahkan & Dimodifikasi (`v0.3..sec-0.3`)

Berdasarkan keluaran nyata `git diff --name-status v0.3..sec-0.3`, terdapat **53 file** (**27 Baru** dan **26 Diubah**).  
*(Catatan transparansi: `next.config.ts` tidak berubah di rentang `v0.3..sec-0.3` karena header keamanan CSP, `X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, dan `output: "standalone"` sudah diterapkan pada rilis `v0.3`/`sec-0.2`; selain itu proyek ini tidak menggunakan file `docker-entrypoint.sh` terpisah karena `Dockerfile` menjalankan `CMD ["node", "server.js"]`.)*

### 3.1 Infrastruktur & Konfigurasi (5 File)

| Path File | Status | Bagian KKS | Kegunaan & Isi Utama | Risk ID Terkait |
| :--- | :---: | :---: | :--- | :---: |
| `compose.yaml` | **Diubah** | A1, A2, B1 | Segmentasi 3 jaringan (`frontend`, `backend: internal: true`, `monitoring`), Caddy hanya di port `80`/`443`, `app` & `db` tanpa port host, Docker `secrets:`, koneksi DB `app_runtime`, profil `monitoring` (`loki`, `alloy`, `grafana` di `127.0.0.1:3001`) | `R-01`, `R-02`, `R-03`, `R-06` |
| `Caddyfile` | **Baru** | A1 | Konfigurasi reverse proxy TLS 1.2/1.3 (`tls internal`), redirect HTTP→HTTPS `308`, HSTS `max-age=63072000; includeSubDomains`, penghapusan header `Server` | `R-02`, `R-03`, `R-05` |
| `Dockerfile` | **Diubah** | A1 | Penyesuaian multi-stage Node 22 Alpine (`--legacy-peer-deps`, penggunaan `generated/prisma`, `SKIP_DB_PRERENDER=1` khusus tahap `builder`, runtime non-root `UID 1001`) | `R-06` |
| `.dockerignore` | **Baru** | A1, A2 | Mengecualikan `.env*`, `.secrets`, `.keys`, `.backups`, `.lab`, `node_modules`, dan file dev lokal agar tidak masuk build context/image | `R-03`, `R-06` |
| `.gitignore` | **Diubah** | A2, B1 | Menambahkan pengecualian `.secrets/`, `.backups/`, dan `monitoring/logs/*.log` | `R-03` |

### 3.2 Kode Aplikasi & Pengujian (19 File)

| Path File | Status | Bagian KKS | Kegunaan & Isi Utama | Risk ID Terkait |
| :--- | :---: | :---: | :--- | :---: |
| `src/lib/log-format.ts` | **Baru** | B1 | Formatter JSON UTC satu baris murni (*zero server-only*) dengan `anonimkanAkun()` (SHA-256 `acct_*`), `ambilIpDariHeaders()`, dan `bersihkanTeksLog()` (redaction PII/sandi/token/CRLF) | `R-02`, `R-04` |
| `src/lib/log-keamanan.ts` | **Diubah** | B1 | Pembungkus `"server-only"` yang mencetak satu baris JSON UTC ke `stdout` melalui `catatKejadian()` | `R-02`, `R-04` |
| `src/lib/log-keamanan.test.ts` | **Diubah** | B1 | 4 unit test Vitest yang memverifikasi stempel UTC, hash akun anonim, `auth.login_*`/`admin.action`, dan redaction penuh password/token/cookie/CRLF | `R-04` |
| `src/lib/auth.ts` | **Diubah** | B1 | Mencatat `auth.login_failed` dan `auth.login_success` beserta IP pada hook Better Auth `/sign-in/email` | `R-04` |
| `src/app/api/auth/[...all]/route.ts` | **Diubah** | B1 | Membungkus `POST` Better Auth agar respons `429 rate_limited` juga tercatat sebagai `auth.login_failed` | `R-04` |
| `src/app/(auth)/actions.ts` | **Diubah** | B1 | Mencatat `auth.login_failed` (`invalid_input`) dan meneruskan `headers` klien ke `auth.api.signInEmail` | `R-04` |
| `src/lib/dal.ts` | **Diubah** | B1 | Mencatat `authz.denied` (`unauthenticated`) beserta rute & IP pada `sesiWajib(rute)` sebelum redirect `/masuk` | `R-02`, `R-06` |
| `src/app/dasbor/page.tsx` | **Diubah** | B1 | Mengirim parameter rute `"/dasbor"` ke `sesiWajib` | `R-02` |
| `src/app/lapor/page.tsx` | **Diubah** | B1 | Mengirim parameter rute `"/lapor"` ke `sesiWajib` | `R-02` |
| `src/app/pantau/[id]/edit/page.tsx` | **Diubah** | B1 | Mengirim parameter rute `"/pantau/[id]/edit"` ke `sesiWajib` | `R-02` |
| `src/app/api/v1/pengguna/route.ts` | **Diubah** | B1 | Mencatat `authz.denied` pada status `401` dan `403` | `R-02`, `R-06` |
| `src/app/api/v1/laporan/[id]/route.ts` | **Diubah** | B1 | Mencatat `authz.denied` (`401` & `404 idor_or_not_found`) serta `admin.action` saat `ADMIN` menjalankan `PATCH`/`DELETE` | `R-02`, `R-06` |
| `src/app/api/v1/laporan/[id]/tindak-lanjut/route.ts` | **Diubah** | B1 | Mencatat `authz.denied` (`401`/`403`) dan `admin.action` (`tindak_lanjut_created` + `kid`) pada `POST` | `R-02`, `R-06` |
| `src/app/dasbor/actions.ts` | **Diubah** | B1 | Mencatat `authz.denied` dan `admin.action` pada `hapusLaporan` & `buatLaporan` | `R-02`, `R-06` |
| `src/app/dasbor/actions.test.ts` | **Diubah** | B1 | Menambahkan `vi.mock("server-only", () => ({}))` agar unit test Server Action tetap lulus setelah mengimpor `log-keamanan` | `R-02` |
| `src/app/pantau/actions.ts` | **Diubah** | B1 | Memperbarui event penolakan ke `authz.denied` dan mencatat `admin.action` saat `ADMIN` menghapus laporan | `R-02`, `R-06` |
| `src/app/pantau/tindak-lanjut-actions.ts` | **Diubah** | B1 | Memperbarui event penolakan ke `authz.denied` dan mencatat `admin.action` pada tambah/hapus tindak lanjut | `R-02`, `R-06` |
| `src/lib/layanan/laporan.ts` | **Diubah** | A1 | Menambahkan guard `SKIP_DB_PRERENDER === "1"` khusus saat tahap build Docker tanpa DB aktif | `R-01` |
| `src/lib/prisma.ts` | **Diubah** | A2 | Membaca `DB_HOST` dan `DB_PASSWORD_FILE` (`/run/secrets/db_password`) di runtime container sebagai `app_runtime`, dengan fallback `DATABASE_URL` | `R-03`, `R-06` |

### 3.3 Skrip Otomasi & Basis Data (4 File)

| Path File | Status | Bagian KKS | Kegunaan & Isi Utama | Risk ID Terkait |
| :--- | :---: | :---: | :--- | :---: |
| `scripts/db-least-privilege.sql` | **Baru** | A2 | Pemisahan role `app_owner` (DDL migrasi) vs `app_runtime` (hanya `CONNECT`, `USAGE`, DML `SELECT/INSERT/UPDATE/DELETE`; tanpa `CREATE`/`DROP`/`ALTER`) | `R-03`, `R-06` |
| `scripts/backup-anonpulse.sh` | **Baru** | A2 | `pg_dump -Fc` dari container `anonpulse-db` + enkripsi `age` (fallback OpenSSL AES-256-CBC PBKDF2 200.000 iterasi) + checksum `.sha256` + retensi 14 hari | `R-01`, `R-03`, `R-05` |
| `scripts/restore-test.sh` | **Baru** | A2 | Pengujian restore terisolasi ke container sementara `uji-restore` (`--no-owner --no-privileges`), validasi jumlah baris, pengukuran durasi UTC | `R-01`, `R-05` |
| `scripts/kelola-kunci.ts` | **Diubah** | B1 | Menambahkan keluaran JSON UTC event `admin.action` (`key_rotated`, `key_revoked`) saat `rotasi` atau `cabut` | `R-03` |

### 3.4 Monitoring & Aturan Deteksi (7 File)

| Path File | Status | Bagian KKS | Kegunaan & Isi Utama | Risk ID Terkait |
| :--- | :---: | :---: | :--- | :---: |
| `monitoring/config.alloy` | **Baru** | B1 | Kolektor Grafana Alloy yang membaca log container Docker (`anonpulse-*`) & `/var/log/anonpulse/*.log` secara `:ro`, mengekstrak JSON + label, lalu mengirim ke Loki | `R-01`, `R-02`, `R-04` |
| `monitoring/grafana/provisioning/datasources/loki.yaml` | **Baru** | B1 | Provisioning otomatis datasource Loki (`http://loki:3100`) pada Grafana | `R-02`, `R-04` |
| `monitoring/grafana/provisioning/alerting/anonpulse-rules.yaml` | **Baru** | B1, B2 | Provisioning Grafana Unified Alerting untuk `DET-01`, `DET-02`, dan `DET-03` (`for: 1m`) | `R-01`, `R-02`, `R-04`, `R-06` |
| `security/detection/det-01-password-guessing.yml` | **Baru** | B1, B2 | Aturan ala Sigma + LogQL (`auth.login_failed` > 10 kali/IP dalam `5m`, MITRE `T1110.001`) | `R-04` |
| `security/detection/det-02-unauthorized-admin.yml` | **Baru** | B1, B2 | Aturan ala Sigma + LogQL (`authz.denied` rute admin/IDOR > 3 kali/IP dalam `10m`, MITRE `T1078` / A01) | `R-02`, `R-06` |
| `security/detection/det-03-port-scanning.yml` | **Baru** | B1, B2 | Aturan ala Sigma + LogQL (`UFW BLOCK` > 20 port unik/SRC dalam `5m`, MITRE `T1046`) | `R-01`, `R-03`, `R-06` |
| `security/detection/simulate-attacks.mjs` | **Baru** | B1 | Skrip simulasi lintas platform khusus target lokal `https://anonpulse.test` & akun `@contoh.test` (1 skenario *benign* + 3 serangan) | `R-01`, `R-02`, `R-04`, `R-06` |

### 3.5 Dokumentasi & Bukti Keamanan (18 File)

| Path File | Status | Bagian KKS | Kegunaan & Isi Utama | Risk ID Terkait |
| :--- | :---: | :---: | :--- | :---: |
| `security/firewall-rules.md` | **Baru** | A1 | Kebijakan *default deny incoming*, tabel allow-list layanan, skrip `ufw`, dan penjelasan jebakan NAT Docker melewati `ufw` | `R-01`–`R-06` |
| `security/scan-before.txt` | **Baru** | A1 | Bukti baseline `nmap` sebelum segmentasi & proxy Caddy (`80`/`443` `closed`, `5432` host `open`) | `R-01`, `R-03` |
| `security/scan-after.txt` | **Baru** | A1 | Bukti sesudah kontrol (`app`/`db` tanpa port host, `127.0.0.1:3000` `TcpTestSucceeded: False`, `db` tak ter-resolve dari `frontend`, egress `db` `Network unreachable`) | `R-01`, `R-03`, `R-06` |
| `security/tls-check.txt` | **Baru** | A1 | Bukti OpenSSL `TLSv1.3` sukses, `TLSv1.1` & `TLSv1.0` ditolak (`SSL alert number 70`), HTTP→HTTPS `308`, dan header HSTS + CSP aktif | `R-02`, `R-03`, `R-05` |
| `security/data-classification.md` | **Baru** | A2 | Klasifikasi 4 kelas data, pemetaan UU PDP (UU 27/2022 Pasal 4 & 16 ayat 2), kebijakan retensi, dan bukti penolakan DDL `app_runtime` | `R-01`–`R-06` |
| `security/secrets.md` | **Baru** | A2 | Inventaris lokasi penyimpanan & izin seluruh secrets (tanpa nilai rahasia), prosedur rotasi rutin/darurat, dan triase 5 temuan Gitleaks | `R-03`, `R-04`, `R-06` |
| `security/gitleaks.json` | **Baru** | A2 | Laporan mentah pemindaian Gitleaks atas 29 commit riwayat Git (5 temuan, 100% *false positive* / token uji sintetis) | `R-03` |
| `security/backup-restore.md` | **Baru** | A2 | Strategi backup 3-2-1 terenkripsi dan bukti uji restore terisolasi `uji-restore` (`8 detik`, baris cocok 100%) | `R-01`, `R-03`, `R-05`, `R-06` |
| `security/risk-register.md` | **Diubah** | A3 | *Single Source of Truth* analisis skor & kontrol sebelum–sesudah (`sec-0.1` → `sec-0.2` → `sec-0.3`) serta risiko tersisa `R-01`–`R-06` | `R-01`–`R-06` |
| `risk-register.md` | **Diubah** | A3 | Diubah menjadi berkas penunjuk resmi ke `security/risk-register.md` agar tidak ada duplikasi kontradiktif | `R-01`–`R-06` |
| `security/alerts-analysis.md` | **Baru** | B1, B2 | Bukti sinkronisasi UTC, potongan log nyata JSON & Loki, pemilahan 3 *True Positive* vs *Benign* vs *False Positive*, dan parameter *tuning* | `R-01`–`R-04`, `R-06` |
| `security/bcp.md` | **Baru** | B3 | Business Impact Analysis (BIA), target MTD/RTO/RPO skala kampus, urutan pemulihan prioritas, dan prosedur kanal darurat | `R-01`, `R-03`, `R-05` |
| `security/playbooks/pb-01-password-guessing.md` | **Baru** | B3 | Playbook respons `DET-01`: peran, *decision point* NAT vs serangan, preservasi bukti SHA-256, penahanan `ufw` & sesi | `R-04` |
| `security/playbooks/pb-02-unauthorized-access-key-compromise.md` | **Baru** | B3 | Playbook respons `DET-02` & kompromi akun/kunci X25519/Ed25519 (pencabutan berbasis `dicabutSejak` + `rotasi` + *re-wrap*) | `R-02`, `R-03`, `R-04`, `R-06` |
| `security/playbooks/pb-03-data-breach-ransomware.md` | **Baru** | B3 | Playbook insiden berat/ransomware, isolasi jaringan, restore bersih, dan notifikasi wajib **3×24 jam (Pasal 46 UU PDP & PP 33/2026)** | `R-01`, `R-03`, `R-05`, `R-06` |
| `security/tabletop-report.md` | **Baru** | B4 | Dokumentasi simulasi insiden *end-to-end* (`09:41Z`–`09:50Z`), evaluasi ketercapaian RTO/RPO, dan 4 perbaikan konkret (`AI-01`–`AI-04`) | `R-01`–`R-04`, `R-06` |
| `README.md` | **Diubah** | A1–B4 | Menambahkan bagian *Keamanan Komputasi dan Siber — Tugas 3 (`sec-0.3`)* beserta inventaris & perintah reproduksi | `R-01`–`R-06` |
| `AI_LOG.md` | **Diubah** | B4 | Mencatat transparansi alat AI, ringkasan prompt, revisi manual, dan verifikasi nyata Tugas 3 KKS | `R-01`–`R-06` |

---

## 4. Ringkasan Bukti Pengujian & Hasil Verifikasi Nyata

| Jenis Pengujian | Perintah / Sumber Bukti | Hasil Aktual Terukur |
| :--- | :--- | :--- |
| **Pemindaian Port & Isolasi Jaringan** | `scan-before.txt` vs `scan-after.txt` | Sebelum: `80/443` `closed`, `app:3000` terekspos di `sec-0.2`. Sesudah: hanya `anonpulse-proxy` di `80`/`443`; `127.0.0.1:3000` `TcpTestSucceeded: False`; `db` (`anonpulse_backend: Internal=true`) tak terjangkau dari `frontend` dan egress `1.1.1.1` `Network unreachable`. |
| **Pemeriksaan TLS & Header Keamanan** | `tls-check.txt` (`openssl 3.5.7`, `curl.exe`) | `TLSv1.3` (`TLS_AES_128_GCM_SHA256`) sukses; `TLSv1.1` & `TLSv1.0` ditolak (`SSL alert number 70`); HTTP→HTTPS `308`; `Strict-Transport-Security: max-age=63072000; includeSubDomains` aktif. |
| **Secret Scanning (Gitleaks)** | `gitleaks git` (`security/gitleaks.json`) & `gitleaks dir` | Riwayat penuh 29 commit: 5 temuan, seluruhnya terverifikasi *false positive* / token uji sintetis (**0 rahasia asli**). Working tree terbaru (`src/`, `scripts/`, `monitoring/`, `security/detection/`, `security/playbooks/`): **0 temuan (`EXIT=0`)**. |
| **Database Least Privilege (`app_runtime`)** | `psql` pada `anonpulse-db` ([`data-classification.md`](data-classification.md)) | `SELECT COUNT(*) FROM "Laporan"` → `2` (berhasil); `DROP TABLE "Laporan"` → `ERROR: must be owner of table Laporan`; `CREATE TABLE` → `ERROR: permission denied for schema public`. |
| **Backup Terenkripsi & Uji Restore** | `backup-anonpulse.sh` & `restore-test.sh` ([`backup-restore.md`](backup-restore.md)) | Backup `.backups/anonpulse-20261227T090128Z.dump.enc` (fallback OpenSSL AES-256-CBC PBKDF2 200.000 iterasi) pulih pada `uji-restore` dalam **`8 detik`** (target RTO `<= 15 menit`), `RESTORE_EXIT=0`, baris `Laporan: 2→2`, `TindakLanjut: 1→1`, `user: 2→2`. |
| **TypeScript & Pengujian Otomatis** | `tsc --noEmit`, `npm run test:crypto`, `npx vitest run` | `tsc --noEmit`: exit `0`; `test:crypto` (`node:test`): **13/13 lulus**; `vitest run` lengkap: **16 berkas, 112/112 lulus**; pasca-edit fixture `log-keamanan.test.ts`: **4/4 lulus**. |
| **Simulasi Deteksi & Logging Terpusat** | `simulate-attacks.mjs` & kueri Loki ([`alerts-analysis.md`](alerts-analysis.md)) | Jam UTC host & semua container selisih `0` dtk. Log JSON di Loki: *Benign* `acct_773d7c7821cf` = `3` gagal + `1` sukses (`<= 10`); `DET-01` `acct_e6dd265ced4a` = `23`; `DET-02` `authz.denied` = `10`; `DET-03` `UFW BLOCK` (`ufw-lab.log`) = `72`. |
| **Aturan Host Linux & Grafana UI Live** | `firewall-rules.md` & `alerts-analysis.md` | `[Belum dieksekusi di VM Linux / perlu dijalankan di VM]`: penerapan langsung perintah `ufw enable` pada host Ubuntu 24.04 LTS (lingkungan lab dijalankan di Docker Desktop Windows, isolasi port diverifikasi via jaringan internal Docker + `nmap`) serta tangkapan layar status **`Firing`** di UI Grafana setelah *pending period* 1 menit (`for: 1m`). |

---

## 5. Status Risiko Sebelum–Sesudah & Catatan Tindak Lanjut

- **Risiko yang Turun / Diperkuat (`sec-0.2` → `sec-0.3`):**
  - `R-03` (`TH-05` — Eksposur DB, penyadapan tanpa TLS/HSTS, & secrets) turun dari **Medium (`3`) → Low (`2`)** berkat TLS 1.2/1.3 + HSTS, jaringan `backend` `internal: true`, Docker `secrets:`, dan audit Gitleaks penuh.
  - `R-01`, `R-02`, `R-04`, `R-05` bertahan di **Low (`2`)** dan `R-06` di **Low (`1`)** dengan tambahan *defense-in-depth* berupa pemisahan role PostgreSQL (`app_runtime`), backup terenkripsi teruji `8 detik`, log JSON UTC terstruktur, dan prosedur respons insiden (`PB-01`–`PB-03`).
- **Risiko Tersisa (*Residual Risk*) & Tindak Lanjut Final Project (`v1.0`):**
  1. Sertifikat `tls internal` Caddy di lab lokal perlu diganti menjadi ACME/CA publik saat rilis domain produksi.
  2. Menambahkan *Contact Point* (webhook/email) Grafana dan memverifikasi tangkapan layar `Firing` live (`AI-01`).
  3. Memasang biner `age` di server produksi Linux agar host hanya menyimpan kunci publik backup, serta mengunci izin `.secrets/` pada host POSIX menjadi `chmod 600` (di Windows bind-mount memetakan ke `0777`).
  4. Mengaktifkan MFA (TOTP/passkey) untuk akun `ADMIN` (`AI-03`), mengkonfigurasi `trusted_proxies` Caddy untuk IP NAT asli (`AI-02`), dan menambah subperintah *batch re-wrap* database pada `scripts/kelola-kunci.ts` (`AI-04`).
