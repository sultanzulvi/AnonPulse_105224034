# Strategi Backup Terenkripsi (3-2-1) dan Bukti Uji Pemulihan — AnonPulse

- **Tanggal Uji:** 2026-12-27
- **Versi Rilis:** `sec-0.3` (Tugas 3 KKS — Bagian A2)
- **Skrip Terkait:** [`scripts/backup-anonpulse.sh`](../scripts/backup-anonpulse.sh), [`scripts/restore-test.sh`](../scripts/restore-test.sh)
- **Rujukan Risk Register:** **R-01** (TH-08), **R-03** (TH-05), **R-06** (TH-10)

---

## 1. Kebijakan Backup 3-2-1 & Enkripsi

| Unsur Strategi 3-2-1 | Implementasi pada AnonPulse |
| :--- | :--- |
| **3 Salinan Data** | (1) Database produksi aktif di volume Docker `anonpulse_pgdata`; (2) arsip backup terenkripsi harian di penyimpanan lokal server (`.backups/`, di luar repo Git); (3) salinan terenkripsi offsite/eksternal. |
| **2 Media Berbeda** | Volume disk lokal server + media terpisah (*object storage* terenkripsi / penyimpanan eksternal terpisah dari host Docker). |
| **1 Salinan Offsite** | Salinan terenkripsi disinkronkan ke penyimpanan luar host (offsite) dan **kunci privat dekripsi (`age-private.key` / passphrase) disimpan terpisah di luar server produksi** sehingga peretasan server tidak langsung membuka arsip offsite. |
| **Jadwal Backup** | Harian otomatis pukul `02.00 WIB` (`cron` / Task Scheduler menjalankan `scripts/backup-anonpulse.sh`) + backup manual sebelum migrasi skema besar. |
| **Retensi** | Lokal: **14 hari** (dihapus otomatis oleh `find ... -mtime +14 -delete`). Offsite: **90 hari**. |
| **Enkripsi & Integritas** | Utamanya enkripsi asimetris **`age`** (hanya kunci publik di server); fallback terdokumentasi **`openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt`** bila biner `age` belum terpasang + berkas checksum `.sha256`. |
| **Target Pemulihan** | **RPO $\le 24$ jam** (backup harian) dan **RTO $\le 15$ menit (`900` detik)** untuk pemulihan penuh database. |

---

## 2. Bukti Uji Pemulihan Nyata (*Restore Test*)

Uji pemulihan dijalankan secara terisolasi pada container PostgreSQL sementara terpisah (`uji-restore`, `postgres:17-alpine`) **tanpa menyentuh database aktif `anonpulse-db`**.

- **Tanggal Eksekusi:** `2026-12-27`
- **Versi Rilis:** `sec-0.3`
- **Perintah Backup:** `bash scripts/backup-anonpulse.sh`
- **Perintah Restore Test:** `bash scripts/restore-test.sh`
- **Berkas Backup Teruji:** `.backups/anonpulse-20261227T090128Z.dump.enc` *(OpenSSL AES-256-CBC PBKDF2 200.000 iterasi — fallback terdokumentasi karena biner `age` belum terpasang pada Windows host)*
- **Waktu Mulai Pemulihan (UTC):** `2026-12-27T09:02:21Z`
- **Waktu Selesai Pemulihan (UTC):** `2026-12-27T09:02:29Z`
- **Total Durasi Pemulihan Aktual:** **`8 detik`** *(memenuhi target **RTO $\le 15$ menit / `900` detik** dengan margin sangat aman)*

### Perbandingan Jumlah Baris Sebelum vs Sesudah Restore

| Tabel Utama | Jumlah Baris Sumber (`anonpulse-db`) | Jumlah Baris Hasil Restore (`uji-restore`) | Status Kecocokan |
| :--- | :---: | :---: | :---: |
| **`Laporan`** | `2` | `2` | **COCOK (100%)** |
| **`TindakLanjut`** | `1` | `1` | **COCOK (100%)** |
| **`user`** | `2` | `2` | **COCOK (100%)** |

### Keluaran Aktual Terminal

```text
[backup] Memulai pg_dump dari container 'anonpulse-db' (db=anonpulse)...
[backup] Enkripsi fallback (OpenSSL AES-256-CBC PBKDF2) selesai: .backups/anonpulse-20261227T090128Z.dump.enc
[backup] Retensi lokal (14 hari) selesai diterapkan.

[restore-test] Berkas backup terbaru: .backups/anonpulse-20261227T090128Z.dump.enc
[restore-test] Waktu mulai (UTC): 2026-12-27T09:02:21Z
[restore-test] Verifikasi jumlah baris tabel utama:
    tabel     | jumlah_baris
--------------+--------------
 Laporan      |            2
 TindakLanjut |            1
 user         |            2
(3 rows)

[restore-test] Waktu selesai (UTC): 2026-12-27T09:02:29Z
[restore-test] Total durasi pemulihan: 8 detik
RESTORE_EXIT=0
```

> **Temuan Operasional Saat Uji Nyata:** Pada percobaan pertama sebelum penyesuaian, `pg_restore` menampilkan peringatan karena role klaster global (`app_owner`, `app_runtime`) belum ada di container sementara `uji-restore`. Skrip `scripts/restore-test.sh` diperbaiki dengan flag `--no-owner --no-privileges` (role diterapkan kembali melalui `scripts/db-least-privilege.sql` pascapemulihan), sehingga uji ulang berakhir bersih dengan `RESTORE_EXIT=0`.
