# Playbook Respons Insiden PB-01: Password Guessing & Credential Stuffing

- **Versi:** `sec-0.3` | **Tanggal:** 2026-12-27 | **Standar Acuan:** NIST SP 800-61r3, NIST CSF 2.0 (`DE.CM`, `RS.MA`, `RS.MI`, `RC.RP`)
- **Pemicu Aturan Deteksi:** [`DET-01`](../detection/det-01-password-guessing.yml) (`event="auth.login_failed"` > 10 kali/IP dalam 5 menit, MITRE `T1110.001`)
- **Rujukan Risk Register:** **R-04** (`TH-01` — Brute-Force & Tebakan Akun Pengelola)
- **Target Pemulihan:** **RTO $\le 30$ menit**, **RPO $= 0$** *(tidak ada data kasus hilang)*

---

## 1. Peran & Wewenang

| Peran | Wewenang Operasional |
| :--- | :--- |
| **Analis Keamanan / On-Call DevSecOps (Tier 1)** | Melakukan triase log di Grafana/Loki, memverifikasi apakah trafik berasal dari NAT kampus atau satu IP penyerang, dan mengumpulkan bukti log UTC. |
| **Komandan Insiden / Lead Keamanan (Tier 2)** | **Berwenang penuh memblokir IP sumber** pada `ufw`/reverse proxy, mengunci akun target sementara, dan mereset/menginvalidasi sesi Better Auth aktif. |
| **Ketua Satgas PPKP (Pemilik Produk)** | Menerima laporan eskalasi apabila ditemukan indikasi akun petugas benar-benar berhasil ditembus (`auth.login_success` pasca-brute-force). |

---

## 2. Decision Point (Titik Keputusan & Eskalasi)

| Kondisi di Log Loki (`auth.login_failed` / `auth.login_success`) | Keputusan | Tindakan |
| :--- | :---: | :--- |
| Kegagalan $\le 3$ kali lalu `auth.login_success`, tanpa `429` | **False Positive / Benign** | Tutup peringatan tanpa intervensi (pola typo pengguna sah). |
| Kegagalan terdistribusi ke **banyak `account` berbeda** dari **1 IP NAT Wi-Fi kampus**, dan tidak ada `auth.login_success` mencurigakan | **Kemungkinan NAT Kampus** | Pantau selama 10 menit, pertahankan rate limit Better Auth `5/60s`, hindari blokir total IP NAT kecuali memicu DoS (`> 100` req/menit). |
| Kegagalan terpusat ke **1–2 `account` (`acct_*`)** dari 1 IP luar dengan banyak `reason="rate_limited"` (`429`), tanpa login sukses | **Insiden Terkendali (Terkendali Limiter)** | Blokir IP penyerang di firewall host (`ufw insert 1 deny from <IP>`), simpan bukti log, lanjutkan pemantauan. |
| Serangan brute-force **diikuti `auth.login_success`** pada akun petugas/admin (terlebih dari IP/waktu tak wajar) | **ESKALASI KRITIS → PB-02** | Anggap akun terkompromi! Segera jalankan [`PB-02`](pb-02-unauthorized-access-key-compromise.md), cabut seluruh sesi akun tersebut, dan audit aktivitas `authz.denied` / `admin.action`. |

---

## 3. Preservasi Bukti Digital (*Order of Volatility* & *Chain of Custody*)

1. **Kumpulkan sesuai urutan volatilitas:**
   - **Langkah 1 (Paling Volatil):** Ekspor log container `anonpulse-app` dan stream Loki untuk rentang waktu $\pm 30$ menit sekitar insiden (`time`, `event`, `account`, `ip`, `route`, `reason`), serta daftar sesi aktif di tabel PostgreSQL `session` (`id`, `userId`, `ipAddress`, `userAgent`, `expiresAt` — **tanpa menyalin token sesi polos ke laporan**).
   - **Langkah 2:** Ekspor log akses reverse proxy `anonpulse-proxy` (Caddy).
2. **Hitung Hash Integritas (SHA-256) & Catat Chain of Custody:**
   ```bash
   sha256sum bukti-pb01-*.json > bukti-pb01.sha256
   ```
   Catat ID Kasus, waktu pengambilan (UTC), pelaksana, nilai SHA-256, dan simpan berkas bukti dengan izin `0400` di luar repo.

---

## 4. Langkah Penahanan, Eradikasi & Pemulihan

### A. Penahanan (*Containment*)
1. Pastikan mekanisme *rate limit* Better Auth (`5/60s` pada `/sign-in/email`) aktif mengembalikan `429`.
2. Blokir alamat IP sumber penyerang (jika bukan IP NAT kampus yang sah) pada host VM produksi:
   ```bash
   sudo ufw insert 1 deny from <IP_PENYERANG> to any comment "PB-01 brute-force"
   ```
3. Jika ada dugaan login berhasil oleh penyerang, hapus seluruh baris `session` milik akun target di PostgreSQL agar cookie sesi penyerang langsung gugur.

### B. Eradikasi (*Eradication*)
1. Wajibkan penggantian kata sandi baru (min. 12–16 karakter acak) untuk akun petugas yang menjadi sasaran apabila akun tersebut menggunakan kata sandi lemah atau berhasil ditembus.
2. Jika beberapa akun terkena *credential stuffing* dan dicurigai ada kebocoran secret penandatangan sesi, rotasi `BETTER_AUTH_SECRET` sesuai [`security/secrets.md`](../secrets.md) dan restart container `app`.

### C. Pemulihan & Verifikasi (*Recovery*)
1. Pastikan petugas sah dapat login ulang dengan normal (`auth.login_success`).
2. Periksa Grafana/Loki selama 30 menit pascablokir untuk memastikan tidak ada lonjakan `auth.login_failed` dari IP baru (rotasi IP penyerang).
3. Catat insiden pada laporan pascainsiden bila ada eskalasi ke `PB-02`.
