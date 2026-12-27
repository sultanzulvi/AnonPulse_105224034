# Analisis Peringatan Keamanan, Sinkronisasi Waktu, dan Tuning Deteksi — AnonPulse

- **Tanggal Uji:** 2026-12-27
- **Versi Rilis:** `sec-0.3` (Tugas 3 KKS — Bagian B1 & B2)
- **Aturan Terkait:** [`det-01-password-guessing.yml`](detection/det-01-password-guessing.yml), [`det-02-unauthorized-admin.yml`](detection/det-02-unauthorized-admin.yml), [`det-03-port-scanning.yml`](detection/det-03-port-scanning.yml)
- **Skrip Simulasi:** [`security/detection/simulate-attacks.mjs`](detection/simulate-attacks.mjs)
- **Rujukan Risk Register:** **R-01** (`TH-08`), **R-02** (`TH-09`), **R-03** (`TH-05`), **R-04** (`TH-01`), **R-06** (`TH-10`)

---

## 1. Bukti Sinkronisasi Waktu (UTC) & Kesiapan Stack Logging

Seluruh komponen aplikasi, kolektor (`Alloy`), penyimpanan log (`Loki`), dan mesin peringatan (`Grafana`) berjalan pada zona waktu **UTC** dengan format stempel **ISO 8601 (`...Z`)**.

- **Perintah Verifikasi:**
```powershell
Write-Output ("Host_UTC=" + [DateTime]::UtcNow.ToString("o"))
docker exec anonpulse-app date -u +"%Y-%m-%dT%H:%M:%SZ"
docker exec anonpulse-loki date -u +"%Y-%m-%dT%H:%M:%SZ"
docker exec anonpulse-grafana date -u +"%Y-%m-%dT%H:%M:%SZ"
```
- **Hasil Aktual:**
```text
Host_UTC=2026-12-27T09:37:36.7788907Z
anonpulse-app     : 2026-12-27T09:37:37Z
anonpulse-loki    : 2026-12-27T09:37:37Z
anonpulse-grafana : 2026-12-27T09:37:37Z
```
Selisih waktu antar-container adalah **0 detik** (`< 1 detik` terhadap jam host UTC), sehingga korelasi jendela waktu `[5m]` dan `[10m]` di Loki dan Grafana akurat.

- **Verifikasi Uji Unit Logger & Konfigurasi Compose:**
  - `npx vitest run src/lib/log-keamanan.test.ts` → **4/4 lulus** (`VITEST_EXIT=0`, memverifikasi format JSON satu baris UTC, hashing akun anonim, serta penyaringan password, token, cookie, secret, plaintext laporan, dan CRLF injection).
  - `docker compose --profile monitoring config --quiet` → **`COMPOSE_CFG_EXIT=0`** (`loki` tanpa `ports:` eksternal di jaringan `monitoring`, `alloy` membaca log `:ro`, `grafana` terikat khusus di `127.0.0.1:3001:3000`).

---

## 2. Hasil Simulasi Terkendali (`simulate-attacks.mjs`) & Potongan Log Nyata

- **Perintah Simulasi:** `node security/detection/simulate-attacks.mjs` (hanya menargetkan `https://anonpulse.test` lab lokal memakai akun uji sintetis `@contoh.test`).
- **Keluaran Simulasi (`2026-12-27T09:41:23Z`–`09:41:28Z`):**
```text
[0] Skenario BENIGN: 3x typo password lalu login berhasil...
    Status respons (3 gagal + 1 sukses): 401, 401, 401, 200
[1] Skenario DET-01: Mengirim 12 percobaan login gagal beruntun...
    Status 12 percobaan DET-01: 401, 429, 429, 429, 429, 429, 429, 429, 429, 429, 429, 429
[2] Skenario DET-02: Mengirim 6 permintaan tidak sah & IDOR ke rute admin/laporan...
    Status DET-02: GET /api/v1/pengguna(anon)=401 | GET /api/v1/pengguna(anon)=401 | GET /api/v1/pengguna(user)=403 | PATCH /api/v1/laporan/991(idor)=404 | GET /api/v1/pengguna(user)=403 | PATCH /api/v1/laporan/992(idor)=404
[3] Skenario DET-03: Memindai 24 port lokal (termasuk 3000 & 5432) + menulis log UFW BLOCK...
    Port dipindai (24): 21:BLOCKED_OR_CLOSED, 22:BLOCKED_OR_CLOSED, ..., 3000:BLOCKED_OR_CLOSED, 5432:BLOCKED_OR_CLOSED
```

### Potongan Log Nyata `anonpulse-app` (JSON Satu Baris UTC, Tanpa PII/Password/Token)
```json
{"time":"2026-12-27T09:41:25.784Z","level":"warn","event":"auth.login_failed","account":"acct_773d7c7821cf","ip":"172.21.0.1","route":"/api/auth/sign-in/email","result":"failure","reason":"invalid_credentials"}
{"time":"2026-12-27T09:41:27.077Z","level":"info","event":"auth.login_success","account":"DJrp5WN4tRmDeYXu5ogvcYsyfrEs2oQh","ip":"172.21.0.1","route":"/api/auth/sign-in/email","result":"success","reason":"authenticated"}
{"time":"2026-12-27T09:41:27.410Z","level":"warn","event":"auth.login_failed","account":"acct_e6dd265ced4a","ip":"172.21.0.1","route":"/api/auth/sign-in/email","result":"failure","reason":"invalid_credentials"}
{"time":"2026-12-27T09:41:27.479Z","level":"warn","event":"auth.login_failed","account":"acct_e6dd265ced4a","ip":"172.21.0.1","route":"/api/auth/sign-in/email","result":"failure","reason":"rate_limited"}
{"time":"2026-12-27T09:41:27.814Z","level":"warn","event":"authz.denied","account":"anonymous","ip":"172.21.0.1","route":"/api/v1/pengguna","result":"denied","reason":"unauthenticated"}
{"time":"2026-12-27T09:41:27.863Z","level":"warn","event":"authz.denied","account":"DJrp5WN4tRmDeYXu5ogvcYsyfrEs2oQh","ip":"172.21.0.1","route":"/api/v1/pengguna","result":"denied","reason":"forbidden_role"}
{"time":"2026-12-27T09:41:28.013Z","level":"warn","event":"authz.denied","account":"DJrp5WN4tRmDeYXu5ogvcYsyfrEs2oQh","ip":"172.21.0.1","route":"PATCH /api/v1/laporan/[id]","result":"denied","reason":"idor_or_not_found","targetId":991}
```

### Bukti Kueri Loki Nyata & Status Rule Grafana
1. **Kueri Loki `DET-01` (`auth.login_failed` per `ip`, `account`):**
   - `account="acct_773d7c7821cf"` (Benign `sim-benign@contoh.test`), `ip="172.21.0.1"` → **`3`** kejadian (`<= 10`, aman).
   - `account="acct_e6dd265ced4a"` (Serangan `sim-target@contoh.test`), `ip="172.21.0.1"` → **`23`** kejadian (12 pada run bersih + 11 sebelumnya; melampaui ambang **`> 10`**).
2. **Kueri Loki `DET-02` (`authz.denied` rute admin/IDOR):**
   - `account="anonymous"`, `ip="172.21.0.1"` → **`6`** kejadian (`> 3`).
   - `account="DJrp5WN4tRmDeYXu5ogvcYsyfrEs2oQh"`, `ip="172.21.0.1"` → **`4`** kejadian (`> 3`).
3. **Kueri Loki `DET-03` (`UFW BLOCK` per `src`):**
   - `src="198.51.100.99"` → **`72`** kejadian (24 port × 3 siklus uji pada `monitoring/logs/ufw-lab.log`, melampaui ambang **`> 20`**).
4. **Status Provisioning Grafana (`127.0.0.1:3001/api/prometheus/grafana/api/v1/rules`):**
   - Ketiga rule (`det-01-password-guessing`, `det-02-unauthorized-admin`, `det-03-port-scanning`) termuat dengan `health: "ok"`, `lastError: ""`, dan `for: "1m"`.
   - Saat pemeriksaan API dilakukan pukul `10:57 UTC` (> 1 jam setelah simulasi `09:41 UTC`), status evaluasi tercatat `inactive` karena jendela `[5m]`/`[10m]` telah lewat.
   - **[PERLU ISI DARI UI/SIMULASI LIVE]:** Jalankan `node security/detection/simulate-attacks.mjs`, tunggu ~60–90 detik (*pending period* `1m`), lalu buka Grafana Alerting (`http://127.0.0.1:3001/alerting/list`) untuk mencatat/mengambil tangkapan layar status **`Firing`** untuk `DET-01`, `DET-02`, dan `DET-03`.

---

## 3. Tabel Analisis Peringatan: *True Positive*, *False Positive*, dan Uji *Benign*

| Skenario / Kondisi | Sumber Bukti Log & Nilai Loki | Klasifikasi | Analisis Keputusan & Bukti Pendukung |
| :--- | :--- | :---: | :--- |
| **DET-01: 12× login gagal beruntun ke akun uji** | `event="auth.login_failed"`, `account="acct_e6dd265ced4a"` (`1` `invalid_credentials` + `11` `rate_limited`, total `23` di Loki) | **True Positive** | Pola otomatis berkecepatan tinggi (< 1 detik untuk 12 permintaan) dan langsung menyentuh limiter `429`. Melampaui ambang `> 10` dalam `5m`. |
| **DET-02: 6× akses tanpa izin & probe IDOR berulang** | `event="authz.denied"` ke `/api/v1/pengguna` (`401`, `403`) dan `PATCH /api/v1/laporan/991..992` (`404 idor_or_not_found`, total `10` di Loki) | **True Positive** | Pengguna biasa (`PENGGUNA`) mencoba mengakses daftar user admin dan memodifikasi ID laporan orang lain secara berulang; melampaui ambang `> 3` dalam `10m`. |
| **DET-03: Pemindaian 24 port internal (termasuk 3000 & 5432)** | `{job="anonpulse-host-logs"} \|= "UFW BLOCK"`, `src="198.51.100.99"` (`72` entri di Loki untuk `DPT=21..27017`) | **True Positive (Simulasi Lab)** | Menguji banyak port berurutan dalam beberapa milidetik (`> 20` dalam `5m`). *Catatan lingkungan:* probe TCP dijalankan nyata oleh skrip terhadap `127.0.0.1`, sedangkan baris `UFW BLOCK` ditulis ke `monitoring/logs/ufw-lab.log` karena host lab berjalan di Windows (tanpa kernel `ufw`). |
| **Uji Benign: 3× salah sandi lalu login berhasil** | `account="acct_773d7c7821cf"`: `3`× `auth.login_failed` lalu `1`× `auth.login_success` (`200 OK`) | **Benign (Tidak Memicu Alert)** | Jumlah kegagalan (`3`) berada jauh di bawah ambang `> 10` dan diakhiri oleh `auth.login_success`, membuktikan salah ketik wajar manusia tidak menimbulkan kebisingan (*alert fatigue*). |
| **Potensi False Positive #1: Banyak petugas di balik NAT Wi-Fi kampus** | Beberapa `account` berbeda (`acct_a...`, `acct_b...`) gagal login 1–2× dari `ip` NAT yang sama | **False Positive (Antisipasi)** | *Tuning:* pisahkan pola serangan ke 1 akun vs banyak pengguna NAT dengan mengevaluasi grup `ip` sekaligus variasi `account`, ditambah *pending period* `1m`. |
| **Potensi False Positive #2: Sesi browser kedaluwarsa + prefetch multi-tab** | 1–2× `authz.denied` (`reason="unauthenticated"`) di `/dasbor` saat cookie sesi 7 hari habis | **False Positive (Antisipasi)** | *Tuning:* ambang dinaikkan dari `> 1` menjadi `> 3` dalam `10m` agar redirect login normal tidak memicu peringatan insiden. |
| **Potensi False Positive #3: Audit port terjadwal operator (`scan-after.txt`)** | Lonjakan `UFW BLOCK` dari IP scanner resmi tim saat evaluasi keamanan berkala | **False Positive (Antisipasi)** | *Tuning:* dokumentasikan jadwal *maintenance/audit window* dan pasang *Grafana Alert Silence* atau kecualikan IP audit resmi hanya selama jendela pemeliharaan. |

---

## 4. Ringkasan *Tuning* Aturan Deteksi

| Rule ID | Threshold Awal → Tuned | Time Window | Pending Period (`for`) | Alasan Teknis *Tuning* |
| :--- | :---: | :---: | :---: | :--- |
| **`DET-01`** | `> 10` gagal/IP | `5m` | `1m` | Memberi ruang salah ketik manusia (`<= 3` kali seperti terbukti pada skenario *benign*) sementara tebakan brute-force otomatis (`>= 11` kali) langsung tertangkap termasuk yang diblokir `429`. |
| **`DET-02`** | `> 3` penolakan/IP | `10m` | `1m` | Menghindari *false positive* dari 1–2 klik bookmark saat sesi habis (`unauthenticated`), namun sensitif terhadap upaya berulang probe `/api/v1/pengguna` (`forbidden_role`) maupun enumerasi IDOR (`idor_or_not_found`). |
| **`DET-03`** | `> 20` `UFW BLOCK`/SRC | `5m` | `1m` | Paket nyasar sesekali tidak memicu alarm, sementara sapuan `nmap` / *port scanner* ke port tertutup (`22`, `3000`, `5432`) melebihi 20 port dalam hitungan detik. |
