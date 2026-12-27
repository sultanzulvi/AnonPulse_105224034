# Risk Register & Analisis Perubahan Risiko Sebelum–Sesudah (`sec-0.3`) — AnonPulse

- **Tanggal Pembaruan:** 2026-12-27
- **Versi Rilis:** `sec-0.3` (Tugas 3 KKS — Bagian A3, Single Source of Truth)
- **Menggantikan:** Dokumen awal [`risk-register.md`](../risk-register.md) (Tugas 1) dan pembaruan `sec-0.2` (Tugas 2)

> [!NOTE]
> Berkas ini adalah **satu-satunya sumber kebenaran (*single source of truth*)** untuk ID Risiko (`R-01`–`R-06`), skor risiko, kontrol mitigasi, bukti verifikasi nyata, dan risiko tersisa (*residual risk*) pada **AnonPulse**.

---

## 1. Kriteria Skoring Risiko

- **Likelihood (Kemungkinan):** `1` (Rendah), `2` (Sedang), `3` (Tinggi)
- **Impact (Dampak):** `1` (Rendah), `2` (Sedang), `3` (Tinggi)
- **Risk Score ($\text{Likelihood} \times \text{Impact}$):** **Low** (`1–2`), **Medium** (`3–4`), **High** (`6–9`)

---

## 2. Ringkasan Pergeseran Skor Risiko (`sec-0.1` → `sec-0.2` → `sec-0.3`)

| ID Risiko | Ancaman Utama (Tugas 1) | Skor Awal (`sec-0.1`) | Skor `sec-0.2` | Skor `sec-0.3` | Perubahan Utama di `sec-0.3` |
| :---: | :--- | :---: | :---: | :---: | :--- |
| **R-01** | **TH-08** — Eksposur Langsung Endpoint Aplikasi (`app:3000`), DoS Flooding, & Kehilangan Data Layanan | **6 (High)** ($3 \times 2$) | **2 (Low)** ($1 \times 2$) | **2 (Low)** ($1 \times 2$) | Port `3000` ditutup dari host (hanya lewat `proxy` TLS), *availability* diperkuat dengan backup terenkripsi & uji restore **8 detik** (`RTO <= 15 menit`). |
| **R-02** | **TH-09** — DoS & Enumerasi Tracking Token / Bypass Lapisan Proxy | **6 (High)** ($3 \times 2$) | **2 (Low)** ($1 \times 2$) | **2 (Low)** ($1 \times 2$) | Seluruh trafik web dipaksa melalui reverse proxy Caddy (`80 -> 308 -> 443`) + header keamanan lengkap (`CSP`, `nosniff`, `X-Frame-Options: DENY`) & anti-enumerasi `404`. |
| **R-03** | **TH-05** — Eksposur DB (`5432`), Penyadapan Trafik Tanpa TLS/HSTS, & Kebocoran Secrets/Kunci | **6 (High)** ($2 \times 3$) | **3 (Medium)** ($1 \times 3$) | **2 (Low)** ($1 \times 2$) | DB diisolasi di `backend: internal: true` tanpa port host & tanpa egress internet; TLS 1.2/1.3 + HSTS aktif; Docker Compose `secrets:` (`/run/secrets/*`); Gitleaks 29 commit (**0 true positive**); X25519+Ed25519 berversi `kid`. |
| **R-04** | **TH-01** — Brute-Force Kredensial Pengelola & Tebakan Tracking Token | **6 (High)** ($2 \times 3$) | **2 (Low)** ($1 \times 2$) | **2 (Low)** ($1 \times 2$) | Rate limiting Better Auth (`5/60s` pada `/sign-in/email`), hash lambat `scrypt`, penyamaran email di log, serta pembatasan akses data akun pengelola ke role `ADMIN` & `backend` internal. |
| **R-05** | **TH-06** — Residu Data Sensitif Klien & Korupsi/Kehilangan Data Tanpa Backup Teruji | **6 (High)** ($3 \times 2$) | **2 (Low)** ($1 \times 2$) | **2 (Low)** ($1 \times 2$) | Trafik HTTP polos diredirect ke HTTPS+HSTS (`includeSubDomains`); UU PDP *data minimization* (*zero-login*); backup terenkripsi 3-2-1 diverifikasi pulih 100% dalam **8 detik**. |
| **R-06** | **TH-10** — Privilege Escalation, Container Escape, & Penyalahgunaan Hak Akses DB (`DROP/CREATE`) | **3 (Medium)** ($1 \times 3$) | **1 (Low)** ($1 \times 1$) | **1 (Low)** ($1 \times 1$) | Pemisahan role DB **`app_owner` vs `app_runtime`** (`DROP TABLE` & `CREATE TABLE` ditolak PostgreSQL), tanpa port host pada `app`/`db`, `no-new-privileges`, `cap_drop: ALL`, `read_only: true`, non-root `1001`. |

---

## 3. Analisis Terperinci Sebelum–Sesudah (`sec-0.2` vs `sec-0.3`)

### R-01 (`TH-08`) — Eksposur Langsung Aplikasi (`app:3000`), DoS Flooding, dan Ketersediaan Data

- **Kondisi & Skor SEBELUM (`sec-0.2`):** **Skor 2 (Low)** untuk mitigasi payload aplikasi, namun pada lapisan jaringan `compose.yaml` sebelumnya mempublikasikan port `app` (`3000:3000`) langsung ke host tanpa reverse proxy TLS (`scan-before.txt`: port `80/443` masih `closed`), dan belum ada prosedur backup terenkripsi serta uji pemulihan terukur jika terjadi insiden perusakan data.
- **Kontrol yang Diterapkan (`sec-0.3`):**
  1. Menghapus seluruh `ports:` pada layanan `app` di [`compose.yaml`](../compose.yaml) sehingga satu-satunya pintu masuk ke aplikasi adalah `proxy` (`caddy:2.9-alpine`, port `80/443`).
  2. Menetapkan kebijakan *default deny incoming* pada [`security/firewall-rules.md`](firewall-rules.md).
  3. Menerapkan backup terenkripsi harian (`scripts/backup-anonpulse.sh`) dengan strategi 3-2-1 dan uji pemulihan berkala (`scripts/restore-test.sh`).
- **Bukti Nyata (`sec-0.3`):**
  - [`security/scan-before.txt`](scan-before.txt) → port `80/tcp` & `443/tcp` `closed`.
  - [`security/scan-after.txt`](scan-after.txt) → `docker port anonpulse-app` kosong; uji negatif `Test-NetConnection -ComputerName 127.0.0.1 -Port 3000` menghasilkan `TcpTestSucceeded : False`.
  - [`security/backup-restore.md`](backup-restore.md) → pemulihan teruji pada container `uji-restore` selesai dalam **`8 detik`** (target RTO $\le 15$ menit), jumlah baris `Laporan: 2 -> 2`, `TindakLanjut: 1 -> 1`, `user: 2 -> 2`, `RESTORE_EXIT=0`.
- **Kondisi & Skor SESUDAH (`sec-0.3`):** **Skor 2 (Low)** ($L=1, I=2$) dengan ketahanan pemulihan (*resilience*) yang jauh lebih tinggi.
- **Risiko yang Turun vs Risiko Tersisa & Alasan Teknisnya:**
  - *Turun:* Risiko akses langsung ke server Next.js (`:3000`) melewati proxy dan risiko kehilangan data permanen akibat kegagalan/insiden tanpa backup teruji turun drastis.
  - *Tersisa:* **Serangan banjir trafik L7 / DDoS ke endpoint publik `https://anonpulse.test:443`** masih mungkin terjadi karena Caddy lokal belum diletakkan di belakang WAF/CDN eksternal dan belum ada aturan deteksi/pemblokiran IP otomatis (yang baru ditangani pada tahap *logging & detection* Bagian B). Selain itu, RPO backup harian masih maksimal **24 jam** jika insiden terjadi sesaat sebelum jadwal backup `02.00 WIB`.

---

### R-02 (`TH-09`) — Enumerasi Tracking Token & Bypass Kontrol Lapisan Proxy

- **Kondisi & Skor SEBELUM (`sec-0.2`):** **Skor 2 (Low)** secara validasi endpoint, tetapi karena aplikasi belum dilayani lewat reverse proxy HTTPS terstandar, belum ada lapisan proxy tunggal yang menormalisasi rute dan menambahkan kontrol header keamanan secara seragam untuk setiap aset.
- **Kontrol yang Diterapkan (`sec-0.3`):**
  1. Seluruh trafik klien dipaksa masuk melalui `proxy` (`Caddyfile`) sebelum diteruskan ke jaringan internal `frontend` menuju `app:3000`.
  2. Header keamanan berlapis (`Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`) dan pengalihan paksa HTTP (`308`) → HTTPS.
  3. Pemetaan klasifikasi publik vs rahasia pada [`security/data-classification.md`](data-classification.md) memastikan endpoint pantau hanya membuka ringkasan non-PII dengan respons `404` anti-enumerasi.
- **Bukti Nyata (`sec-0.3`):**
  - [`security/tls-check.txt`](tls-check.txt) → `http://127.0.0.1/` mengembalikan `308 Permanent Redirect` ke `https://anonpulse.test/`, dan `https://anonpulse.test/` mengembalikan `200 OK` beserta header `Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, tanpa header `Server`/`X-Powered-By` dari Next.js.
  - [`security/scan-after.txt`](scan-after.txt) → `anonpulse-app` tidak terjangkau langsung dari host (`TcpTestSucceeded : False`).
- **Kondisi & Skor SESUDAH (`sec-0.3`):** **Skor 2 (Low)** ($L=1, I=2$).
- **Risiko yang Turun vs Risiko Tersisa & Alasan Teknisnya:**
  - *Turun:* Kemungkinan bypass *reverse proxy* oleh klien eksternal berhasil dihilangkan karena port `3000` tidak lagi dipublikasikan ke host.
  - *Tersisa:* **Belum adanya korelasi log dan pemblokiran otomatis berbasis anomali** (mis. pemindaian berulang kode pelacakan dari 1 IP). Alasan teknis: mesin agregasi log & aturan deteksi baru diimplementasikan di Bagian B.

---

### R-03 (`TH-05`) — Eksposur Basis Data (`5432`), Penyadapan Trafik Tanpa TLS/HSTS, dan Kebocoran Secrets/Kunci

- **Kondisi & Skor SEBELUM (`sec-0.2`):** **Skor 3 (Medium)** ($L=1, I=3$). Sebelum `sec-0.3`, masih ada tiga celah struktural:
  1. Trafik lokal berjalan lewat HTTP polos tanpa terminasi TLS maupun header `Strict-Transport-Security` (`scan-before.txt`: port `80` & `443` `closed`).
  2. Host pengembangan masih memiliki port PostgreSQL terbuka (`scan-before.txt`: `5432/tcp open`), dan isolasi jaringan `backend` `internal: true` belum diverifikasi memutus jalur keluar (*egress*) DB.
  3. Rahasia kontainer belum dimuat melalui mekanisme Docker Compose `secrets:` (`/run/secrets/*`), dan belum pernah diaudit penuh terhadap seluruh riwayat commit Git dengan *secret scanner*.
- **Kontrol yang Diterapkan (`sec-0.3`):**
  1. **TLS 1.2/1.3 & HSTS (`Caddyfile`):** Terminasi TLS dengan protokol modern saja (`protocols tls1.2 tls1.3`), penolakan TLS 1.0/1.1, serta header `Strict-Transport-Security "max-age=63072000; includeSubDomains"`.
  2. **Isolasi Jaringan DB (`compose.yaml`):** `db` hanya berada di jaringan `backend` dengan `internal: true` (tanpa port ke host, tanpa akses dari jaringan `frontend`, tanpa akses keluar ke internet).
  3. **Docker Compose `secrets:` & Secret Scanning (`security/secrets.md`):** Pemindahan `db_password`, `better_auth_secret`, dan `app_master_key` ke berkas lokal `.secrets/` (di-ignore Git & Docker) yang dimount di `/run/secrets/*` serta `POSTGRES_PASSWORD_FILE` untuk `db`; ditambah pemindaian Gitleaks atas seluruh riwayat Git dan prosedur rotasi rutin/darurat.
  4. **Enkripsi Data Sesuai Kelas (`security/data-classification.md`):** Data laporan sensitif (`Sangat Rahasia`) dienkripsi di lapisan aplikasi (X25519 + HKDF-SHA256 + AES-256-GCM) dan arsip backup dienkripsi sebelum disimpan.
- **Bukti Nyata (`sec-0.3`):**
  - [`security/tls-check.txt`](tls-check.txt) → Handshake `TLSv1.3` (`TLS_AES_128_GCM_SHA256`) sukses; uji negatif `TLSv1.1` & `TLSv1.0` ditolak server dengan `tlsv1 alert protocol version (SSL alert number 70)`; header `Strict-Transport-Security: max-age=63072000; includeSubDomains` hadir.
  - [`security/scan-after.txt`](scan-after.txt) → `anonpulse_backend: Internal=true`, `docker port anonpulse-db` kosong, uji negatif `nmap` dari `anonpulse_frontend` ke `db` gagal (`Failed to resolve "db"`), dan uji negatif egress dari `anonpulse-db` ke `1.1.1.1` ditolak (`Network unreachable`).
  - [`security/gitleaks.json`](gitleaks.json) & [`security/secrets.md`](secrets.md) → `zricethezav/gitleaks:latest` memindai 29 commit (`2.29 MB`), 5 temuan seluruhnya ditriase sebagai **false positive / token sintetis uji** (**0 kebocoran rahasia asli**).
  - `docker compose up -d` memverifikasi `/run/secrets/db_password`, `/run/secrets/better_auth_secret`, dan `/run/secrets/app_master_key` terpasang pada container.
- **Kondisi & Skor SESUDAH (`sec-0.3`):** **Skor 2 (Low)** ($L=1, I=2$).
- **Risiko yang Turun vs Risiko Tersisa & Alasan Teknisnya:**
  - *Turun:* Risiko penyadapan trafik pasif (*eavesdropping* / *TLS downgrade* ke TLS 1.0/1.1), eksposur langsung container DB ke host atau jaringan luar, kebocoran sandi DB lewat `Env` plaintext, dan risiko secret tertanam di riwayat Git turun signifikan.
  - *Tersisa:*
    1. **Sertifikat TLS internal (`tls internal` Caddy)** pada domain lab `anonpulse.test` hanya cocok untuk uji lokal karena klien perlu mempercayai Caddy Local Authority CA; pada lingkungan produksi wajib memakai sertifikat ACME/CA publik tepercaya agar tidak memicu peringatan peramban.
    2. **Bind-mount `.secrets/` pada host Windows** memetakan izin file menjadi `0777` di dalam container akibat keterbatasan driver berkas Windows/9p; pada host produksi Linux izin wajib dikunci `chmod 600`.
    3. **Kompromi root host VM saat runtime** tetap dapat membaca `/run/secrets/*` atau memori proses aplikasi maupun kunci X25519 statis (*forward secrecy* terbatas selama *cryptoperiod* 365 hari, sesuai [`docs/rancangan-fitur-t3.md`](../docs/rancangan-fitur-t3.md)), karena sistem belum memakai KMS/HSM eksternal.
    4. Pada mesin uji Windows saat ini terdapat instance PostgreSQL lokal di host (`5432/tcp open` pada [`scan-after.txt`](scan-after.txt)) yang berasal dari layanan PostgreSQL pengembangan lokal Windows, bukan container `anonpulse-db`; pada server produksi VM layanan DB host non-container harus dimatikan.

---

### R-04 (`TH-01`) — Brute-Force Akun Pengelola & Kebocoran Data Kredensial/PII

- **Kondisi & Skor SEBELUM (`sec-0.2`):** **Skor 2 (Low)** ($L=1, I=2$) dengan `scrypt` dan SSH key-only, namun belum terpetakan retensi data akun & log menurut UU PDP serta belum terisolasi jaringan databasenya dari akses non-aplikasi.
- **Kontrol yang Diterapkan (`sec-0.3`):**
  1. Kebijakan firewall `22/tcp` SSH dibatasi hanya dari subnet host-only/VPN admin (`192.168.56.0/24`) dalam [`security/firewall-rules.md`](firewall-rules.md).
  2. Pemisahan kelas data akun pengelola (`Rahasia` — Data Pribadi Umum) vs hash kata sandi/token sesi (`Sangat Rahasia`) serta kebijakan penyamaran email di log keamanan (`samarkanEmail`) dalam [`security/data-classification.md`](data-classification.md).
  3. Rotasi terjadwal `better_auth_secret` (90 hari) dan prosedur rotasi darurat < 1 jam di [`security/secrets.md`](secrets.md).
- **Bukti Nyata (`sec-0.3`):**
  - [`security/firewall-rules.md`](firewall-rules.md), [`security/data-classification.md`](data-classification.md), [`security/secrets.md`](secrets.md), dan hasil audit Gitleaks [`security/gitleaks.json`](gitleaks.json) (0 kredensial/secret asli bocor di Git).
- **Kondisi & Skor SESUDAH (`sec-0.3`):** **Skor 2 (Low)** ($L=1, I=2$).
- **Risiko yang Turun vs Risiko Tersisa & Alasan Teknisnya:**
  - *Turun:* Risiko pencurian kredensial lewat jaringan tidak terenkripsi atau eksposur port DB/SSH terbuka luas berhasil ditekan.
  - *Tersisa:* **Autentikasi admin masih bergantung pada email + kata sandi tanpa MFA (TOTP/WebAuthn)** dan belum ada alerting otomatis saat terjadi *credential stuffing* terdistribusi dari banyak IP (akan dimitigasi pemantauannya di Bagian B).

---

### R-05 (`TH-06`) — Residu Data Sensitif, Kepatuhan UU PDP, & Korupsi/Kehilangan Data Tanpa Backup

- **Kondisi & Skor SEBELUM (`sec-0.2`):** **Skor 2 (Low)** pada sisi UI *Panic Exit*, namun klasifikasi formal data pribadi menurut UU PDP (UU 27/2022) belum terdokumentasi dan belum ada backup terenkripsi maupun bukti uji pemulihan (*restore*) apabila database rusak atau terserang ransomware.
- **Kontrol yang Diterapkan (`sec-0.3`):**
  1. Dokumentasi *data minimization* UU PDP Pasal 16 ayat 2 & PP 33/2026 pada [`security/data-classification.md`](data-classification.md) untuk memastikan pelaporan anonim tidak menyimpan PII pelapor.
  2. Penegakan HSTS (`max-age=63072000; includeSubDomains`) via Caddy agar peramban selalu terhubung lewat saluran terenkripsi.
  3. Implementasi skrip backup terenkripsi 3-2-1 (`scripts/backup-anonpulse.sh`) dengan retensi lokal 14 hari + checksum SHA-256, serta uji pemulihan otomatis (`scripts/restore-test.sh`).
- **Bukti Nyata (`sec-0.3`):**
  - [`security/backup-restore.md`](backup-restore.md) → arsip `.backups/anonpulse-20261227T090128Z.dump.enc` dipulihkan bersih (`RESTORE_EXIT=0`) ke container terisolasi `uji-restore` dalam **`8 detik`** dengan kecocokan baris 100% (`Laporan: 2`, `TindakLanjut: 1`, `user: 2`).
  - [`security/tls-check.txt`](tls-check.txt) → HSTS aktif dan redirect HTTP→HTTPS `308`.
- **Kondisi & Skor SESUDAH (`sec-0.3`):** **Skor 2 (Low)** ($L=1, I=2$).
- **Risiko yang Turun vs Risiko Tersisa & Alasan Teknisnya:**
  - *Turun:* Risiko kehilangan permanen data kasus dan risiko transmisi plaintext HTTP turun signifikan.
  - *Tersisa:*
    1. **Fallback enkripsi backup simetris (OpenSSL AES-256-CBC PBKDF2)** masih dipakai di Windows host karena biner `age` belum terpasang; pada server produksi wajib memasang `age` agar server hanya menyimpan kunci publik (`BACKUP_AGE_RECIPIENT`) tanpa kunci dekripsi.
    2. **Salinan offsite & otomatisasi cron** baru terdokumentasi sebagai prosedur; verifikasi sinkronisasi offsite berkala perlu dijaga di host produksi.

---

### R-06 (`TH-10`) — Privilege Escalation, Container Escape, & Penyalahgunaan Hak Akses Database

- **Kondisi & Skor SEBELUM (`sec-0.2`):** **Skor 1 (Low)** ($L=1, I=1$) untuk hardening container OS (`user: 1001`, `cap_drop: ALL`, `read_only: true`), **namun pada lapisan PostgreSQL aplikasi masih terhubung memakai user berkemampuan pemilik tabel** sehingga bila celah SQL/aplikasi dieksploitasi, query berbahaya berpotensi menjalankan `DROP TABLE` atau `CREATE TABLE`.
- **Kontrol yang Diterapkan (`sec-0.3`):**
  1. **Database *Least Privilege* (`scripts/db-least-privilege.sql`):** Pemisahan tegas antara `app_owner` (khusus migrasi skema Prisma) dan `app_runtime` (hanya `CONNECT`, `USAGE`, `SELECT/INSERT/UPDATE/DELETE`, tanpa hak DDL `CREATE`/`ALTER`/`DROP`).
  2. **Isolasi Jaringan & Secrets Container (`compose.yaml`):** Penghapusan seluruh port host `app` & `db`, jaringan `backend` bertipe `internal: true`, dan `cap_drop: ALL` + `NET_BIND_SERVICE` minimal pada `proxy` (`caddy:2.9-alpine`).
  3. **Penghindaran Jebakan `ufw` + Docker (`security/firewall-rules.md`):** Mengatasi perilaku Docker yang melewati rantai `INPUT` `ufw` dengan menghilangkan publikasi `ports:` pada `app` dan `db`.
- **Bukti Nyata (`sec-0.3`):**
  - [`security/data-classification.md`](data-classification.md) (Bagian 2) → uji nyata di `anonpulse-db` membuktikan `app_runtime` berhasil membaca `SELECT COUNT(*) FROM "Laporan"` (`2`), namun **ditolak** saat menjalankan `DROP TABLE "Laporan"` (`ERROR: must be owner of table Laporan`) dan `CREATE TABLE uji_terlarang(id int)` (`ERROR: permission denied for schema public`).
  - [`security/scan-after.txt`](scan-after.txt) → `anonpulse-app` & `anonpulse-db` tidak mempublikasikan port host; container `db` tidak bisa di-resolve dari jaringan `frontend` dan tidak memiliki akses egress internet (`Network unreachable`).
- **Kondisi & Skor SESUDAH (`sec-0.3`):** **Skor 1 (Low)** ($L=1, I=1$) dengan *defense-in-depth* hingga level role PostgreSQL.
- **Risiko yang Turun vs Risiko Tersisa & Alasan Teknisnya:**
  - *Turun:* Risiko penghancuran skema/tabel (`DROP`/`ALTER`/`CREATE TABLE`) melalui akun runtime aplikasi berhasil dieliminasi di level engine PostgreSQL, dan risiko *lateral movement* dari container `frontend` ke `db` diputus lewat segmentasi `internal: true`.
  - *Tersisa:*
    1. Role `app_runtime` secara sah masih memiliki izin `DELETE` dan `UPDATE` pada baris tabel agar fitur tindak lanjut/penghapusan di aplikasi berjalan — pembatasan akses per baris tetap bergantung pada kontrol RBAC/kepemilikan di aplikasi (`cakupanLaporan`).
    2. Kerentanan *zero-day* pada kernel host Docker atau *container runtime* berada di luar jangkauan kontrol level aplikasi/Compose dan bergantung pada pembaruan rutin OS host.
    3. Verifikasi aturan `ufw` dilakukan melalui konfigurasi terdokumentasi untuk Ubuntu 24.04 LTS dan diverifikasi pada Docker Desktop Windows melalui isolasi jaringan Compose + `nmap`.

---

## 4. Ringkasan Keterkaitan Kontrol dengan Bukti Nyata (`sec-0.3`)

| Kategori Kontrol | Berkas Dokumentasi & Skrip | Berkas Bukti Eksekusi Nyata | Risk ID Terkait |
| :--- | :--- | :--- | :---: |
| **Firewall, Segmentasi, & TLS** | [`compose.yaml`](../compose.yaml), [`Caddyfile`](../Caddyfile), [`security/firewall-rules.md`](firewall-rules.md) | [`security/scan-before.txt`](scan-before.txt), [`security/scan-after.txt`](scan-after.txt), [`security/tls-check.txt`](tls-check.txt) | `R-01`, `R-02`, `R-03`, `R-05`, `R-06` |
| **Klasifikasi Data & DB Least Privilege** | [`security/data-classification.md`](data-classification.md), [`scripts/db-least-privilege.sql`](../scripts/db-least-privilege.sql) | Bagian 2 [`security/data-classification.md`](data-classification.md) | `R-01`–`R-06` |
| **Secrets & Git History Audit** | [`compose.yaml`](../compose.yaml), [`security/secrets.md`](secrets.md) | [`security/gitleaks.json`](gitleaks.json) | `R-03`, `R-04`, `R-06` |
| **Backup Terenkripsi & Uji Restore** | [`scripts/backup-anonpulse.sh`](../scripts/backup-anonpulse.sh), [`scripts/restore-test.sh`](../scripts/restore-test.sh) | [`security/backup-restore.md`](backup-restore.md) | `R-01`, `R-03`, `R-05`, `R-06` |
