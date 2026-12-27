# Klasifikasi Data, Kepatuhan UU PDP, dan Database Least Privilege — AnonPulse

- **Tanggal:** 2026-12-27
- **Versi Rilis:** `sec-0.3` (Tugas 3 KKS — Bagian A2)
- **Rujukan Risk Register:** [`security/risk-register.md`](risk-register.md)

---

## 1. Pemetaan Klasifikasi Data & UU PDP (UU No. 27 Tahun 2022)

AnonPulse menerapkan prinsip ***data minimization*** (UU PDP Pasal 16 ayat 2 & PP 33/2026): pelaporan anonim (*zero-login anonymity*) **tidak mengumpulkan NIK, NIM, nomor telepon, nama asli, maupun alamat email pelapor** di dalam paket laporan terenkripsi, sehingga permukaan risiko kebocoran data pribadi korban ditekan sejak desain awal (*privacy by design*).

| Data | Lokasi Penyimpanan | Kelas Data | Jenis Data Pribadi (UU 27/2022 Pasal 4) | Kontrol Minimum (Rujukan Risk ID) | Kebijakan Retensi |
| :--- | :--- | :---: | :--- | :--- | :--- |
| **Isi / Kronologi Laporan Sensitif** (`deskripsi`, `paketHibrida`, `lampiran`) | PostgreSQL `Laporan` (jaringan `backend` `internal: true`) | **Sangat Rahasia** | **Data Pribadi Spesifik** *(dapat memuat informasi kekerasan, kesehatan mental/fisik, atau catatan insiden sensitif korban/saksi)* | Enkripsi hibrida **X25519 + HKDF-SHA256 + AES-256-GCM** dengan AAD `versi\|kid\|kodeLaporan` (`hibrida.ts`), TLS 1.2/1.3 + HSTS, RBAC kepemilikan (`cakupanLaporan`), DB role `app_runtime` tanpa hak DDL (**R-01**, **R-03**, **R-05**, **R-06**). | Disimpan selama penanganan kasus + 2 tahun arsip pascaselesai, lalu dihapus permanen / dianonimkan sesuai prosedur Satgas PPKP. |
| **Kode Pelacakan Laporan & Hash Token** (`token`, `hashLaporan`, `buktiTerima`) | PostgreSQL `Laporan` & browser pelapor | **Rahasia** *(token polos)* / **Internal** *(hash & bukti terima)* | **Bukan Data Pribadi** *(pseudonim acak CSPRNG tanpa identitas pribadi; prinsip minimalisasi data Pasal 16 ayat 2 UU PDP)* | Token acak CSPRNG (`ANON-XXXX-XXXX`), digest SHA-256, tanda tangan **Ed25519** atas bukti terima, anti-enumerasi `404` (**R-02**, **R-04**). | Mengikuti masa retensi baris `Laporan`; dihapus otomatis saat laporan dihapus. |
| **Akun Petugas / Admin & Pengguna Terdaftar** (`name`, `email`, `role`) | PostgreSQL tabel `user` & `session` | **Rahasia** | **Data Pribadi Umum** *(nama lengkap & alamat surel)* | Akses `GET /api/v1/pengguna` khusus `ADMIN` (`401`/`403`), DTO minimal tanpa password/token, isolasi jaringan `backend`, penyamaran email (`samarkanEmail`) di log (**R-04**, **R-06**). | Selama akun aktif + 90 hari masa nonaktif/audit setelah petugas berhenti bertugas. |
| **Hash Kata Sandi & Token Sesi** (`account.password`, `session.token`) | PostgreSQL `account` & `session`; cookie `HttpOnly` | **Sangat Rahasia** | **Data Pribadi Umum / Kredensial Autentikasi** | Hash lambat **`scrypt`** (8–128 karakter, `timingSafeEqual`), rate limit `5/60s` pada `/sign-in/email`, cookie `HttpOnly` + `SameSite=Lax` (**R-04**). | Sesi kedaluwarsa otomatis 7 hari; hash sandi dihapus saat akun dihapus (`ON DELETE CASCADE`). |
| **Log Keamanan Terstruktur** (`login_gagal`, `akses_ditolak`) | `stderr` container / pipeline log terpusat (Loki) | **Internal** | **Bukan Data Pribadi Langsung** *(email disamarkan `a***@domain`; tanpa sandi, cookie, maupun plaintext laporan)* | JSON satu baris anti *log injection* (`src/lib/log-keamanan.ts`), sinkronisasi waktu UTC, akses baca terbatas operator keamanan (**R-02**, **R-04**). | Retensi aktif 90 hari untuk analisis insiden & audit, lalu rotasi/hapus otomatis. |
| **Kunci Privat Kriptografi & Secrets Runtime** (X25519, Ed25519, `APP_MASTER_KEY`, `BETTER_AUTH_SECRET`, sandi DB) | **Di luar repositori & di luar DB:** `.secrets/*` (`/run/secrets/*`), `.keys/*.key` (`0600`), `.env` | **Sangat Rahasia** | **Bukan Data Pribadi** *(aset kriptografi kritis pelindung seluruh data pribadi)* | Docker Compose `secrets:`, izin berkas `0600`, `.gitignore`, pemindaian Gitleaks penuh, rotasi rutin 365 hari & pencabutan kompromi `dicabutSejak` (**R-03**, **R-06**). | Di-rotasi berkala (365 hari / segera saat kompromi); kunci privat usang dimusnahkan setelah *re-wrap* arsip selesai. |
| **Kunci Publik Satgas & Daftar Pantau Publik** (`registri-publik.json`, sidik jari SHA-256, ringkasan `/pantau`) | `.keys/registri-publik.json`, endpoint `GET /api/v1/laporan/{id}/verifikasi` | **Publik** | **Bukan Data Pribadi** | Verifikasi integritas lewat **sidik jari SHA-256** (`sidikJariKunciPublik`), CSP + header keamanan HTTP, tanpa ekspos PII (**R-02**, **R-03**). | Kunci publik disimpan permanen dalam registri berstatus (`aktif`/`nonaktif`/`dicabut`) demi verifikasi arsip historis. |
| **Arsip Backup Database Terenkripsi** (`anonpulse-*.dump.age` / `.dump.enc`) | Direktori lokal `.backups/` + salinan offsite (strategi 3-2-1) | **Sangat Rahasia** | **Campuran Data Pribadi Umum & Spesifik** *(seluruh salinan DB)* | Enkripsi arsip sebelum keluar dari host (`age` kunci publik / fallback OpenSSL AES-256-CBC PBKDF2 200.000 iterasi), checksum SHA-256, kunci dekripsi tersimpan offsite (**R-01**, **R-03**, **R-06**). | Retensi lokal 14 hari (otomatis terhapus oleh `scripts/backup-anonpulse.sh`), salinan offsite 90 hari. |

---

## 2. Database Least Privilege & Bukti Uji Negatif Nyata

Skrip pemisahan peran PostgreSQL didefinisikan pada [`scripts/db-least-privilege.sql`](../scripts/db-least-privilege.sql):
- **`app_owner`:** Hanya dipakai saat migrasi skema Prisma (`CREATE`, `ALTER`, `DROP`).
- **`app_runtime`:** Dipakai aplikasi Next.js saat runtime; hanya menerima `CONNECT`, `USAGE`, dan DML (`SELECT`, `INSERT`, `UPDATE`, `DELETE`) tanpa hak `CREATE`, `ALTER`, atau `DROP`.

### Bukti Eksekusi Nyata pada Container `anonpulse-db` (`2026-12-27`, `sec-0.3`)

Perintah yang dijalankan:
```powershell
Get-Content -Raw "scripts/db-least-privilege.sql" | docker exec -i anonpulse-db psql -U praktikum -d anonpulse -v ON_ERROR_STOP=1
'SELECT COUNT(*) AS total_laporan FROM "Laporan";' | docker exec -i anonpulse-db psql -U app_runtime -d anonpulse
'DROP TABLE "Laporan";' | docker exec -i anonpulse-db psql -U app_runtime -d anonpulse
'CREATE TABLE uji_terlarang(id int);' | docker exec -i anonpulse-db psql -U app_runtime -d anonpulse
```

Keluaran aktual:
```text
--- Uji Positif app_runtime (SELECT) ---
 total_laporan
---------------
             2
(1 row)

--- Uji Negatif 1 app_runtime (DROP TABLE) ---
ERROR:  must be owner of table Laporan

--- Uji Negatif 2 app_runtime (CREATE TABLE) ---
ERROR:  permission denied for schema public
LINE 1: CREATE TABLE uji_terlarang(id int);
                     ^
```

**Kesimpulan:** Apabila terjadi kompromi pada akun runtime aplikasi, penyerang tetap diblokir oleh mesin PostgreSQL untuk menghapus tabel (`DROP TABLE`) maupun menanam tabel/objek baru (`CREATE TABLE`) pada schema `public` (**mitigasi R-03 & R-06**).
