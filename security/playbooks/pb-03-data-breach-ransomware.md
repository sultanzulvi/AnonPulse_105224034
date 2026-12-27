# Playbook Respons Insiden PB-03: Dugaan Kebocoran Data Massal & Ransomware Database

- **Versi:** `sec-0.3` | **Tanggal:** 2026-12-27 | **Standar Acuan:** NIST SP 800-61r3, NIST CSF 2.0 (`RS.MA`, `RS.CO`, `RS.MI`, `RC.RP`), **UU No. 27 Tahun 2022 (UU PDP) Pasal 46 & PP No. 33 Tahun 2026**
- **Pemicu Aturan Deteksi / Indikator:** Anomali [`DET-02`](../detection/det-02-unauthorized-admin.yml) / [`DET-03`](../detection/det-03-port-scanning.yml) (`UFW BLOCK` / pemindaian internal menuju `5432`), galat dekripsi/integritas DB mendadak, pesan tebusan / berkas terenkripsi di volume `pgdata`, atau temuan eksfiltrasi data
- **Rujukan Risk Register & BCP:** **R-01**, **R-03**, **R-05**, **R-06**; [`security/bcp.md`](../bcp.md); [`security/backup-restore.md`](../backup-restore.md)
- **Target Pemulihan:** **RTO $\le 15$ menit** (pemulihan penuh DB dari backup terenkripsi bersih), **RPO $\le 24$ jam**

---

## 1. Peran & Wewenang

| Peran | Wewenang Operasional |
| :--- | :--- |
| **Komandan Insiden & Admin Infrastruktur** | **Berwenang penuh menghentikan stack (`docker compose stop app proxy`)**, memutus antarmuka jaringan VM (*network isolation*), dan mengeksekusi pemulihan DB dari arsip backup terenkripsi *offsite*. |
| **Key Custodian & Admin Basis Data** | Memverifikasi integritas checksum `.sha256` arsip backup bersih, memulihkan data via prosedur [`scripts/restore-test.sh`](../../scripts/restore-test.sh), menerapkan [`scripts/db-least-privilege.sql`](../../scripts/db-least-privilege.sql), dan merotasi seluruh secrets & kunci kriptografi. |
| **Pejabat Pelindungan Data Pribadi / Pimpinan Kampus** | Menilai cakupan data pribadi (Pasal 4 UU PDP) yang terdampak dan **menerbitkan pemberitahuan tertulis pelanggaran data paling lambat 3×24 jam (72 jam)** sesuai **Pasal 46 UU PDP & PP No. 33 Tahun 2026**. |

---

## 2. Decision Point (Titik Keputusan)

| Kondisi Teramati | Keputusan | Tindakan |
| :--- | :---: | :--- |
| Terjadi upaya pemindaian port (`DET-03`) ke `5432`/`3000`, namun container `db` terisolasi di `backend: internal: true` dan tidak ada indikasi akses DB | **Insiden Terbendung di Lapisan Jaringan** | Pertahankan isolasi firewall, blokir IP sumber, dokumentasikan bukti `scan-after` & log UFW. |
| Ditemukan koneksi tak sah ke host/container `db`, perubahan integritas data, atau gejala ransomware (enkripsi file volume) | **ISOLASI TOTAL & REBUILD BERSIH** | Hentikan `proxy` & `app` seketika untuk menghentikan eksfiltrasi/kerusakan lanjutan, bekukan container/volume `db` sebagai bukti forensik, jangan bayar tebusan, dan pulihkan ke lingkungan bersih dari backup *offsite* terenkripsi. |
| Terkonfirmasi kebocoran salinan DB atau berkas berisi Data Pribadi (`user`, maupun potensi `Laporan` bila kunci X25519 ikut terekspos) | **AKTIFKAN PROSEDUR NOTIFIKASI UU PDP ($\le 3\times 24$ JAM)** | Segera laporkan kepada Pimpinan Kampus & Pejabat PDP untuk mengirim notifikasi tertulis resmi dalam batas waktu maksimal **72 jam**. |

---

## 3. Preservasi Bukti Digital (*Order of Volatility* & *Chain of Custody*)

1. **Jangan langsung menghapus (`docker compose down -v`) volume yang terinfeksi sebelum forensik!**
   - **Volatil:** Simpan daftar proses (`docker compose top`), koneksi aktif, serta salin seluruh log container (`proxy`, `app`, `db`) dan log Loki sebelum menghentikan layanan.
   - **Non-Volatil:** Buat *snapshot* / arsip baca-saja dari volume `pgdata` yang terduga disusupi untuk analisis pascainsiden, hitung `sha256sum` berkas forensik, dan catat pada log *Chain of Custody* (ID kasus, waktu UTC, petugas, hash SHA-256).

---

## 4. Langkah Penahanan, Eradikasi, Pemulihan & Kepatuhan Hukum

### A. Penahanan (*Containment*)
1. Hentikan akses publik sementara (aktifkan halaman pemeliharaan / kanal darurat [`security/bcp.md`](../bcp.md)):
   ```bash
   docker compose stop proxy app
   ```
2. Jika host VM dicurigai terinfeksi, putuskan akses keluar-masuk jaringan kecuali IP administrasi forensik melalui `ufw`.

### B. Eradikasi & Pemulihan (*Eradication & Recovery* — Target RTO $\le 15$ menit)
1. **Validasi Backup Bersih Offsite:** Pilih berkas backup terenkripsi sebelum waktu insiden (`T_insiden`), verifikasi integritas hash `.sha256`-nya.
2. **Pulihkan pada Container DB Bersih:**
   - Ganti seluruh secrets pada `.secrets/` (`db_password`, `better_auth_secret`, `app_master_key`) serta bangkitkan ulang kunci X25519 & Ed25519 baru (cabut kunci lama jika server produksi dibobol).
   - Bangun ulang instance PostgreSQL baru (volume bersih), jalankan pemulihan teruji ala [`scripts/restore-test.sh`](../../scripts/restore-test.sh) (`pg_restore --no-owner --no-privileges`), lalu terapkan kembali pemisahan role **`app_owner` vs `app_runtime`** melalui [`scripts/db-least-privilege.sql`](../../scripts/db-least-privilege.sql).
3. **Verifikasi Kebenaran Data (mengacu hasil uji nyata `8 detik` pada `backup-restore.md`):**
   - Cocokkan jumlah baris `Laporan`, `TindakLanjut`, dan `user`.
   - Nyalakan kembali `db`, `app`, dan `proxy` serta pastikan `app_runtime` menolak DDL (`DROP`/`CREATE`).

### C. Kewajiban Pemberitahuan Pelanggaran Data (**3×24 Jam — Pasal 46 UU PDP & PP 33/2026**)
Apabila terjadi kegagalan pelindungan Data Pribadi (seperti akses tidak sah atas tabel akun petugas `user` atau terbukanya isi laporan sensitif akibat kompromi kunci):
1. **Batas Waktu Wajib:** Pengendali Data Pribadi wajib menyampaikan pemberitahuan tertulis **paling lambat 3 × 24 jam (72 jam)** sejak diketahuinya kegagalan pelindungan data kepada:
   - **Subjek Data Pribadi** yang terdampak (petugas/pengguna terdaftar; untuk pelapor anonim *zero-PII*, publikasikan pemberitahuan terbuka pada halaman beranda/pengumuman kampus disertai status apakah `paketHibrida` terpengaruh atau tetap aman karena kunci X25519 tidak bocor).
   - **Lembaga penyelenggara pelindungan data pribadi** (sesuai ketentuan Pasal 46 ayat (1) UU 27/2022 & PP No. 33 Tahun 2026).
2. **Muatan Minimum Pemberitahuan (Pasal 46 ayat (2) UU PDP):**
   - Data Pribadi yang terungkap (atau konfirmasi apakah laporan tetap terenkripsi X25519 tanpa kebocoran kunci privat).
   - Kapan dan bagaimana Data Pribadi tersebut terungkap.
   - Upaya penanganan dan pemulihan atas terungkapnya Data Pribadi oleh pengendali data (pencabutan kunci, rotasi secrets, pemulihan backup bersih).
