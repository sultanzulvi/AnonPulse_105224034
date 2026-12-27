# Business Continuity Plan (BCP) & Target Keberlangsungan — AnonPulse

- **Tanggal:** 2026-12-27
- **Versi Rilis:** `sec-0.3` (Tugas 3 KKS — Bagian B3)
- **Lingkup:** Layanan produksi kampus AnonPulse (Reverse Proxy `proxy`, Aplikasi Next.js `app`, Basis Data PostgreSQL `db`, serta Pipeline Logging `loki`/`alloy`/`grafana`)
- **Rujukan:** [`security/backup-restore.md`](backup-restore.md), [`security/risk-register.md`](risk-register.md), NIST SP 800-34 / NIST CSF 2.0 (`PR.IR`, `RC.RP`)

---

## 1. Business Impact Analysis (BIA) Layanan Utama AnonPulse

AnonPulse beroperasi sebagai kanal pelaporan insiden sensitif kampus (Satgas PPKP / Komisi Etik). Ketersediaan layanan berdampak langsung pada keselamatan pelapor dan keberlanjutan investigasi kasus.

| Layanan / Komponen | Fungsi Kritis | Dampak Jika Terganggu | Tingkat Kekritisan | MTD | RTO | RPO |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: |
| **Basis Data PostgreSQL (`anonpulse-db`)** | Menyimpan data `Laporan` terenkripsi, `TindakLanjut`, akun `user`/`session` | Seluruh alur pengiriman, pemantauan, verifikasi, dan dasbor investigasi lumpuh total; risiko kehilangan laporan baru | **Kritis (Tier 1)** | **2 jam** | **15 menit** (`900` dtk) | **$\le 24$ jam** *(backup harian + pre-migrasi)* |
| **Pengiriman Laporan Anonim (`/lapor`, `POST /api/v1/laporan`)** | Menerima laporan *zero-PII*, membungkus Hibrida X25519, menerbitkan Bukti Terima Ed25519 | Korban/saksi tidak dapat mengirim bukti saat insiden mendesak; bukti lapangan berisiko hilang | **Tinggi (Tier 1)** | **4 jam** | **30 menit** | **$\le 24$ jam** |
| **Pemantauan & Verifikasi Publik (`/pantau`, `/pantau/[id]`, `GET .../verifikasi`)** | Pelacakan progres oleh pelapor anonim & verifikasi tanda tangan Ed25519 + sidik jari SHA-256 | Pelapor kehilangan visibilitas tindak lanjut dan tidak dapat memverifikasi keaslian bukti terima | **Tinggi (Tier 2)** | **4 jam** | **30 menit** | **$\le 24$ jam** |
| **Dasbor Investigasi Tim (`/dasbor`, `/masuk`, `POST .../tindak-lanjut`)** | Autentikasi petugas, pembukaan laporan, pencatatan tindak lanjut bertanda tangan Ed25519 | Proses administrasi tindak lanjut Satgas tertunda sementara, tetapi laporan publik tetap terenkripsi aman | **Sedang–Tinggi (Tier 2)** | **8 jam** | **1 jam** | **$\le 24$ jam** |
| **Stack Logging & Alerting (`loki`, `alloy`, `grafana`)** | Agregasi log JSON UTC, evaluasi aturan `DET-01`–`DET-03`, peringatan | Deteksi insiden tertunda; log aplikasi masih tersimpan sementara di stdout container (`docker logs`) | **Pendukung (Tier 3)** | **24 jam** | **2 jam** | **N/A** *(log sementara di Docker)* |

---

## 2. Keselarasan Target RTO & RPO dengan Bukti Nyata ([`backup-restore.md`](backup-restore.md))

Target keberlangsungan ditetapkan secara realistis untuk skala infrastruktur server kampus (1 host VM/Docker + 1 penyimpanan *offsite*):

1. **RTO Basis Data = 15 menit (`900` detik):**
   - Pada pengujian nyata [`security/backup-restore.md`](backup-restore.md) (`2026-12-27`), dekripsi arsip `.backups/anonpulse-20261227T090128Z.dump.enc` dan pemulihan penuh ke container PostgreSQL baru (`uji-restore`) memakan waktu **`8 detik`** dengan kecocokan 100% (`Laporan: 2`, `TindakLanjut: 1`, `user: 2`, `RESTORE_EXIT=0`).
   - Selisih waktu menuju target **15 menit** memberi ruang realistis untuk dataset produksi yang lebih besar (ratusan–ribuan baris), pengunduhan arsip terenkripsi dari lokasi *offsite*, penerapan ulang role *least privilege* ([`scripts/db-least-privilege.sql`](../scripts/db-least-privilege.sql)), serta *smoke check* koneksi aplikasi.
2. **RPO = $\le 24$ jam:**
   - Jadwal backup terenkripsi harian berjalan otomatis setiap pukul **`02.00 WIB`** (`scripts/backup-anonpulse.sh`) menggunakan strategi **3-2-1** (1 aktif di volume `anonpulse_pgdata`, 1 lokal di `.backups/` retensi 14 hari, 1 salinan *offsite* retensi 90 hari dengan kunci dekripsi terpisah di luar server produksi).
   - Sebelum migrasi skema Prisma atau rotasi kunci besar, operator wajib mengambil *snapshot* backup manual tambahan agar RPO perubahan skema menjadi mendekati `0`.

---

## 3. Urutan Pemulihan Prioritas (*Recovery Sequence*)

Jika terjadi gangguan berat atau kegagalan host:
1. **Validasi Lingkungan & Secrets (0–3 menit):** Pastikan direktori `.secrets/` (izin `0600` di Linux) dan `.keys/` tersedia dari penyimpanan *offsite* yang bersih, serta bebas modifikasi tidak sah.
2. **Pemulihan Basis Data (3–8 menit):** Jalankan instance PostgreSQL `db` di jaringan `backend: internal: true`, pulihkan dump terenkripsi terbaru menggunakan prosedur terverifikasi (`scripts/restore-test.sh` → target produksi), lalu terapkan [`scripts/db-least-privilege.sql`](../scripts/db-least-privilege.sql) (`app_owner` vs `app_runtime`).
3. **Pemulihan Proxy & Aplikasi (8–12 menit):** Jalankan `docker compose up -d` untuk menyalakan `db`, `app`, dan `proxy` (`Caddyfile`), pastikan hanya port `80`/`443` yang terpublikasi, lalu uji `https://anonpulse.test/` dan endpoint `/api/v1/laporan`.
4. **Pemulihan Monitoring & Validasi Integritas (12–15 menit):** Jalankan `docker compose --profile monitoring up -d` (`loki`, `alloy`, `grafana`) dan verifikasi tanda tangan Ed25519 arsip laporan lewat `/api/v1/laporan/{id}/verifikasi`.

---

## 4. Prosedur Alternatif Saat Downtime Melebihi MTD

Apabila layanan web AnonPulse diperkirakan tidak dapat pulih dalam batas **MTD (4 jam)**:
- Ketua Satgas PPKP mengaktifkan **kanal pengaduan darurat sementara** (formulir luring terenkripsi / nomor hotline terdedikasi Satgas) melalui pengumuman resmi kampus tanpa meminta data identitas pelapor jika pelapor memilih anonim.
- Setelah layanan utama pulih, petugas mencatat kembali pengaduan darurat secara terenkripsi menggunakan kunci `X25519` aktif serta menonaktifkan kanal darurat sementara.

---

## 5. Jadwal Uji Keberlangsungan

| Jenis Pengujian | Frekuensi | Pelaksana | Kriteria Lulus |
| :--- | :--- | :--- | :--- |
| **Uji Restore Otomatis Terisolasi (`scripts/restore-test.sh`)** | Bulanan | Admin DB / Operator | `RESTORE_EXIT=0`, jumlah baris cocok 100%, durasi $\le 15$ menit |
| **Verifikasi Sinkronisasi Salinan Offsite & Kunci Dekripsi** | Bulanan | Operator Keamanan | Checksum `.sha256` cocok; kunci dekripsi offsite valid & tidak tersimpan di server |
| **Tabletop Exercise / Simulasi Insiden Lengkap** | Per Semester / Sebelum Rilis Mayor | Tim Satgas + DevSecOps | Semua tahap deteksi–pemulihan teruji, RTO/RPO dinilai, *after-action items* tercatat |
