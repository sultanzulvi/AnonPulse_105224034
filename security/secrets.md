# Manajemen Secrets & Hasil Pemindaian Gitleaks — AnonPulse

- **Tanggal:** 2026-12-27
- **Versi:** `sec-0.3` (Tugas 3 KKS — Bagian A2)
- **Standar Acuan:** OWASP Secrets Management Cheat Sheet, NIST SP 800-57, CIS Docker Benchmark
- **Rujukan Risk Register:** `R-03` (TH-05 Kebocoran Kunci Enkripsi Master), `R-04` (TH-01 Brute-Force & Tebakan Akun Pengelola), `R-06` (TH-10 Privilege Escalation & Container Escape)

---

## 1. Inventaris Secrets AnonPulse (Tanpa Nilai Rahasia)

Seluruh rahasia disimpan **di luar repositori Git** dan tidak pernah ditulis secara *hardcoded* di kode sumber, `Dockerfile`, `compose.yaml`, maupun `.env.example`.

| Nama Secret / Variabel | Fungsi | Lokasi Penyimpanan Nyata (Luar Repo) | Hak Akses (POSIX) | Rujukan Risiko |
| :--- | :--- | :--- | :---: | :---: |
| `db_password` (`POSTGRES_PASSWORD_FILE` / `DB_PASSWORD_FILE`) | Kata sandi basis data PostgreSQL untuk container `db` & koneksi `app` | `.secrets/db_password.txt` → dimount *read-only* di `/run/secrets/db_password` | `0600` (`root`/`1001`) | `R-03`, `R-06` |
| `DATABASE_URL` | String koneksi PostgreSQL (pengembangan & runtime app) | `.env` (pengembangan) / `.env.test` (DB uji `produk_test`) | `0600` | `R-03`, `R-06` |
| `better_auth_secret` (`BETTER_AUTH_SECRET` / `BETTER_AUTH_SECRET_FILE`) | Kunci penandatanganan sesi & token Better Auth (min. 256-bit / 32 byte acak) | `.secrets/better_auth_secret.txt` → `/run/secrets/better_auth_secret` dan `.env` lokal | `0600` | `R-04`, `R-03` |
| `app_master_key` (`APP_MASTER_KEY` / `APP_MASTER_KEY_FILE`) | Kunci induk simetris 256-bit (64 karakter hex) untuk derivasi HKDF & AES-256-GCM (Tugas 2) | `.secrets/app_master_key.txt` → `/run/secrets/app_master_key` dan `.env` lokal | `0600` | `R-03` |
| `ANONPULSE_X25519_PRIV_HEX` | Kunci privat X25519 Tim Investigasi untuk membuka amplop enkripsi hibrida laporan (Tugas 3 Kriptografi) | `.keys/enc-<kid>.key` atau `.env` lokal (TIDAK di registri kunci publik) | `0600` | `R-03` |
| `ANONPULSE_ED25519_PRIV_HEX` | Kunci privat Ed25519 Tim Investigasi untuk menandatangani bukti terima & tindak lanjut (Tugas 3 Kriptografi) | `.keys/sig-<kid>.key` atau `.env` lokal (TIDAK di registri kunci publik) | `0600` | `R-03` |
| `BACKUP_AGE_IDENTITY` / `BACKUP_PASSPHRASE` | Kunci privat dekripsi arsip backup PostgreSQL (`age` atau OpenSSL AES-256-CBC PBKDF2) | **Offsite** di luar server produksi & luar repositori (mis. password manager terenkripsi tim); server hanya menyimpan kunci publik (`BACKUP_AGE_RECIPIENT`) saat memakai `age` | `0600` (offsite) | `R-03` |
| `CUACA_API_KEY` | Kunci API layanan eksternal cuaca (opsional; saat ini kosong karena Open-Meteo tidak memakai kunci API) | `.env.local` (jika suatu saat diganti layanan berbayar) | `0600` | `R-03` |

---

## 2. Arsitektur Penyimpanan & Proteksi Secrets

### 2.1 Docker Compose `secrets:` (`compose.yaml`)
- Layanan `db` menggunakan `POSTGRES_PASSWORD_FILE: /run/secrets/db_password` sehingga kata sandi basis data **tidak muncul** di `docker inspect` bagian `Env` dan tidak tertulis di `compose.yaml`.
- Layanan `app` menerima mount *read-only* di `/run/secrets/db_password`, `/run/secrets/better_auth_secret`, dan `/run/secrets/app_master_key`.
- Sumber berkas berada di direktori lokal `.secrets/` yang dikecualikan dari Git dan dari build context Docker.

### 2.2 Pengecualian Git (`.gitignore`) & Docker (`.dockerignore`)
Verifikasi nyata dengan `git check-ignore -v`:
```text
.gitignore:34:.env*	.env
.gitignore:34:.env*	.env.local
.gitignore:37:.env.test	.env.test
.gitignore:59:.secrets/	.secrets/db_password.txt
.gitignore:60:.backups/	.backups/anonpulse-20261227T090128Z.dump.enc
.gitignore:58:.keys/	.keys/dummy.key
```
Hanya templat kosong `.env.example` dan `.env.test.example` (tanpa nilai rahasia) yang diizinkan masuk ke repositori. Selain itu, `.dockerignore` mengecualikan `.env*`, `.secrets`, `.keys`, `.backups`, dan `.lab` sehingga berkas rahasia tidak pernah tersalin ke layer image Docker.

---

## 3. Prosedur Rotasi Secrets

### 3.1 Rotasi Rutin (Terjadwal)
| Kategori Secret | Periode Rotasi (Cryptoperiod) | Prosedur Singkat |
| :--- | :---: | :--- |
| `db_password` & `DATABASE_URL` | Setiap 90 hari | Bangkitkan nilai baru (`openssl rand -base64 32`), jalankan `ALTER ROLE app_runtime WITH PASSWORD '...'` & `ALTER ROLE app_owner WITH PASSWORD '...'`, perbarui `.secrets/db_password.txt` dan `.env`, lalu `docker compose up -d --force-recreate app db`. |
| `better_auth_secret` | Setiap 90 hari | Bangkitkan secret baru (`openssl rand -base64 32`), perbarui `.secrets/better_auth_secret.txt` dan `.env`, restart `app` (sesi lama otomatis tidak valid dan pengguna diminta login ulang). |
| `APP_MASTER_KEY` | Setiap 180 hari (atau migrasi versi kunci) | Bangkitkan 32-byte hex (`openssl rand -hex 32`), lakukan re-enkripsi data lama dari kunci versi lama ke versi baru dalam transaksi teruji sebelum menonaktifkan kunci lama. |
| `X25519` & `Ed25519` (`kid`) | Setiap 365 hari (NIST SP 800-57) | Jalankan rotasi via `scripts/kelola-kunci.ts` (`daftarKunciBaru`): kunci baru berstatus `aktif`, kunci lama berpindah ke `nonaktif` sehingga arsip lama tetap terverifikasi sebagai `SAH_ARSIP`. |
| Kunci Dekripsi Backup | Setiap 180 hari | Bangkitkan pasangan kunci `age-keygen` baru; perbarui kunci publik di server dan simpan kunci privat baru di media offsite sambil mempertahankan kunci lama hanya hingga arsip lama melewati masa retensi (14/30 hari). |

### 3.2 Prosedur Rotasi Darurat (Saat Dugaan Kompromi / Kebocoran — Target < 1 Jam)
1. **Isolasi & Pencabutan:** Untuk kunci asimetris, segera jalankan `cabutKunciKompromi(registri, kid, dicabutSejak, alasan)` memakai estimasi waktu dugaan kebocoran (`dicabutSejak`), bukan hanya waktu penemuan.
2. **Pembangkitan & Penggantian Secret Baru:** Bangkitkan secret baru (`openssl rand -base64 32` / `openssl rand -hex 32`), ganti file di `.secrets/` dan `.env`, perbarui password role PostgreSQL (`app_owner`, `app_runtime`, superuser), lalu restart container.
3. **Invalidasi Sesi & Audit Log:** Kosongkan tabel sesi aktif jika `BETTER_AUTH_SECRET` bocor; periksa log keamanan (`src/lib/log-keamanan.ts` & log PostgreSQL/Caddy) untuk mendeteksi penyalahgunaan pada rentang waktu kompromi.
4. **Jika Terlanjur Masuk Riwayat Git:** Rotasi secret **terlebih dahulu** (anggap secret yang pernah ter-commit sudah permanen kompromi), lalu bersihkan riwayat Git dengan `git filter-repo` sebelum `force push` dan laporkan insiden sesuai playbook respons insiden.

---

## 4. Hasil Pemindaian Secret Scanning (Gitleaks — Seluruh Riwayat Git)

- **Tanggal Eksekusi:** 2026-12-27 (`09:04 UTC` / `16:04 WIB`)
- **Versi Target:** `sec-0.3`
- **Berkas Laporan Mentah:** [`security/gitleaks.json`](file:///c:/Kuliah/Sem5/Aplikasi/anonpulse/security/gitleaks.json)
- **Perintah Persis yang Dijalankan:**
```powershell
docker run --rm -v "${PWD}:/repo" zricethezav/gitleaks:latest git /repo --report-format json --report-path /repo/security/gitleaks.json --log-level info
```

### 4.1 Ringkasan Output Nyata Gitleaks
```text
9:04AM INF 29 commits scanned.
9:04AM INF scanned ~2293584 bytes (2.29 MB) in 26s
9:04AM WRN leaks found: 5
GITLEAKS_EXIT=1
```

### 4.2 Triase Lengkap 5 Temuan Gitleaks (`security/gitleaks.json`)

Seluruh 5 temuan telah diverifikasi satu per satu terhadap isi file dan commit terkait. **Hasil audit: 0 rahasia asli (0 *true positive*) bocor di seluruh 29 commit riwayat Git.**

| No. | Commit | Berkas & Baris | RuleID | Potongan Temuan (Aman/Sintetis) | Klasifikasi Triase | Analisis & Tindak Lanjut |
| :-: | :--- | :--- | :--- | :--- | :---: | :--- |
| 1 | `51a4e5f` | `.env.test.example` (L15–16) | `generic-api-key` | `APP_MASTER_KEY=\nANONPULSE_X25519_PRIV_HEX=` | **False Positive** | Baris `APP_MASTER_KEY=` kosong; regex Gitleaks salah membaca nama variabel baris berikutnya (`ANONPULSE_X25519_PRIV_HEX=`) sebagai nilai. Tidak ada nilai rahasia. |
| 2 | `de59c44` | `docs/praktikum/modul-12.md` (L115) | `generic-api-key` | `token": "TKN-UJI-AA84301D"` | **False Positive (Data Uji Sintetis)** | Contoh kode pelacakan laporan sintetis yang dihasilkan saat uji otomatis Modul 12 pada basis data uji sementara (`produk_test`). Bukan kredensial atau kunci enkripsi. |
| 3 | `d254df2` | `.env.example` (L11) | `generic-api-key` | `APP_MASTER_KEY="0123456789abcdef..."` (pola dummy berulang) | **False Positive (Placeholder Dummy)** | Placeholder dokumentasi historis dari Tugas 2 (`0123456789abcdef` diulang 4×, bukan kunci acak). Pada commit terbaru `HEAD`, `.env.example` sudah dikosongkan menjadi `APP_MASTER_KEY=`. |
| 4 | `c999493` | `docs/praktikum/modul-05.md` (L73) | `generic-api-key` | `ANON-P170-V9E4-U1F0` | **False Positive (Data Uji Sintetis)** | Contoh kode pelacakan laporan anonim pada laporan praktikum Modul 5. Bukan secret sistem maupun kredensial. |
| 5 | `c999493` | `docs/praktikum/modul-05.md` (L74) | `generic-api-key` | `ANON-MK4H-MJAC-Q97Y` | **False Positive (Data Uji Sintetis)** | Contoh kode pelacakan laporan anonim pada laporan praktikum Modul 5. Bukan secret sistem maupun kredensial. |

### 4.3 Kesimpulan & Langkah Pencegahan Berkelanjutan
- **Status Secret Hygiene:** **BERSIH (0 true positive)** — tidak ditemukan `.env`, `.env.local`, `.env.test`, `BETTER_AUTH_SECRET`, `APP_MASTER_KEY` asli, kata sandi basis data, maupun kunci privat PEM/hex (`X25519`/`Ed25519`) di seluruh 29 commit riwayat Git.
- **Pencegahan ke Depan:** Integrasikan `gitleaks detect` sebagai pemeriksaan wajib sebelum `git push` (pre-commit / GitHub Actions) dan gunakan `.gitleaksignore` berdasarkan *fingerprint* hanya untuk 5 temuan *false positive* yang sudah ditriase di atas.
