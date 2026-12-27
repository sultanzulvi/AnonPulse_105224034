# Playbook Respons Insiden PB-02: Akses Tidak Sah & Dugaan Kompromi Akun/Kunci Kriptografi

- **Versi:** `sec-0.3` | **Tanggal:** 2026-12-27 | **Standar Acuan:** NIST SP 800-61r3, NIST SP 800-57, NIST CSF 2.0 (`RS.MA`, `RS.MI`, `RC.RP`)
- **Pemicu Aturan Deteksi:** [`DET-02`](../detection/det-02-unauthorized-admin.yml) (`event="authz.denied"` > 3 kali/IP dalam 10 menit pada `/dasbor`, `/api/v1/pengguna`, atau `laporan`; MITRE `T1078` / OWASP A01), atau temuan `admin.action` tidak sah / indikasi bocornya `.keys/*.key`
- **Rujukan Risk Register & Kriptografi:** **R-02**, **R-03**, **R-04**, **R-06**; [`docs/rancangan-fitur-t3.md`](../../docs/rancangan-fitur-t3.md)
- **Target Pemulihan:** **RTO $\le 30$ menit** (cabut sesi & rotasi/pencabutan kunci), **RPO $= 0$**

---

## 1. Peran & Wewenang

| Peran | Wewenang Operasional |
| :--- | :--- |
| **Operator Keamanan / DevSecOps** | Mengisolasi bukti log `authz.denied` & `admin.action`, mencabut sesi aktif, dan menonaktifkan akun petugas yang diduga terkompromi. |
| **Penjaga Kunci Satgas (*Key Custodian*)** | **Satu-satunya pihak yang berwenang menjalankan `cabutKunciKompromi` (`dicabutSejak`) dan `rotasi` kunci X25519 / Ed25519** melalui `scripts/kelola-kunci.ts`. |
| **Komandan Insiden / Ketua Satgas PPKP** | Berwenang menonaktifkan sementara container `app` (memutus akses dasbor admin), menyetujui *re-wrap* laporan, serta mengaudit keabsahan tindak lanjut sejak `T_bocor`. |

---

## 2. Decision Point (Titik Keputusan)

| Kondisi Terdeteksi | Keputusan | Tindakan |
| :--- | :---: | :--- |
| `authz.denied` berulang (`401`/`403`/`404 idor_or_not_found`) **tanpa** satu pun `200`/`204`/`201` atau `admin.action` mencurigakan | **Upaya Probing Ditolak Kontrol RBAC/IDOR** | Blokir IP/sesi pelanggar, cabut akun uji/pengguna bila pelaku terdaftar internal, arsipkan bukti log. |
| Ditemukan **`admin.action` tidak sah** (tindak lanjut/hapus laporan di luar jam kerja atau bukan dilakukan petugas sah), atau role `ADMIN` dimodifikasi | **Kompromi Akun Admin Terkonfirmasi** | Hapus seluruh `session` akun tersebut, turunkan/nonaktifkan akun admin terkait, audit seluruh `Laporan` & `TindakLanjut` dalam rentang kompromi, rotasi `BETTER_AUTH_SECRET`. |
| Terindikasi **kebocoran berkas kunci privat** (`.keys/*.key`, `ANONPULSE_ED25519_PRIV_HEX`, atau `ANONPULSE_X25519_PRIV_HEX`) di workstation/server | **Kompromi Kunci Kriptografi Kritis** | **Wajib cabut kunci dengan `dicabutSejak`** (waktu dugaan kebocoran, BUKAN waktu penemuan), bangkitkan kunci baru (`rotasi`), lakukan *re-wrap* (`rotasiBungkusLaporan`) untuk paket X25519, dan audit tindak lanjut berstatus `MENCURIGAKAN_KOMPROMI`. |

---

## 3. Preservasi Bukti Digital (*Order of Volatility* & *Chain of Custody*)

1. **Urutan Volatilitas:**
   - Salin log JSON UTC (`auth.login_*`, `authz.denied`, `admin.action`) dari Loki/`docker logs anonpulse-app` sebelum kontainer di-restart.
   - Rekam tabel `session`, `user` (peran), `Laporan` (`keyIdEnkripsi`, `keyIdTandaTangan`), dan `TindakLanjut` (`ditandatanganiPada`, `keyIdTandaTangan`).
   - Rekam status registri kunci publik (`.keys/registri-publik.json`) sebelum pencabutan.
2. **Integritas & Chain of Custody:**
   - Hitung hash `sha256sum` atas seluruh artefak bukti JSON/SQL yang diekspor, beri penomoran insiden, waktu UTC, dan nama *Key Custodian* yang mengeksekusi pencabutan.

---

## 4. Langkah Penahanan, Eradikasi & Pemulihan

### A. Penahanan (*Containment*)
1. **Putus Sesi & Akun Terkompromi:** Hapus seluruh baris di tabel `session` untuk `userId` terkait dan ubah perannya dari `ADMIN` menjadi `PENGGUNA` (atau hapus/kunci akses login).
2. **Jika Kunci Privat Ed25519 / X25519 Terkompromi — Cabut Berbasis `dicabutSejak`:**
   Tentukan estimasi waktu paling awal terjadinya kebocoran (`T_bocor` dalam UTC), lalu jalankan:
   ```bash
   npx tsx scripts/kelola-kunci.ts cabut <kid-bocor> "Kompromi host/workstation operator" <T_bocor_ISO_UTC>
   ```
   Sesuai logika [`manajemen-kunci.ts`](../../src/lib/crypto/manajemen-kunci.ts), setiap tanda tangan Ed25519 yang dibuat **sebelum `dicabutSejak`** tetap sah sebagai `SAH_SEBELUM_KOMPROMI`, sedangkan yang dibuat **pada/setelah `dicabutSejak`** otomatis ditandai **`MENCURIGAKAN_KOMPROMI`** pada `/pantau/[id]` dan `/api/v1/laporan/{id}/verifikasi`.

### B. Eradikasi (*Eradication*)
1. Bangkitkan pasangan kunci baru dan jadikan `aktif` melalui rotasi terkontrol:
   ```bash
   npx tsx scripts/kelola-kunci.ts rotasi tanda_tangan_ed25519
   npx tsx scripts/kelola-kunci.ts rotasi enkripsi_x25519
   npx tsx scripts/kelola-kunci.ts daftar
   ```
2. Jika kunci X25519 penerima ikut bocor, gunakan `rotasiBungkusLaporan()` untuk membungkus ulang (*re-wrap*) laporan aktif memakai kunci publik X25519 baru, lalu hapus berkas kunci privat lama (`.keys/<kid-lama>.key`) setelah proses *re-wrap* dan verifikasi arsip tuntas.
3. Rotasi `BETTER_AUTH_SECRET` di `.secrets/better_auth_secret.txt` apabila token sesi berpotensi disalahgunakan.

### C. Pemulihan & Verifikasi (*Recovery*)
1. Publikasikan **sidik jari SHA-256 kunci publik baru** dari keluaran `scripts/kelola-kunci.ts daftar` ke kanal pengumuman resmi kampus.
2. Restart layanan aplikasi (`docker compose up -d --force-recreate app`) agar [`runtime-kunci.ts`](../../src/lib/crypto/runtime-kunci.ts) memuat kunci aktif baru.
3. Uji `GET /api/v1/laporan/{id}/verifikasi` untuk memastikan tindak lanjut baru berstatus `SAH` dengan `kid` baru, dan data pascakompromi berstatus `MENCURIGAKAN_KOMPROMI` ditinjau manual oleh Tim Satgas.
