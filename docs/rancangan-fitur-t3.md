# Rancangan Fitur Kriptografi Tugas 3 — Enkripsi Hibrida, Tanda Tangan Digital, dan Manajemen Kunci Berversi (`v0.3`)

Dokumen ini merupakan artefak perancangan fitur untuk memenuhi kriteria **Rubrik R3 — B1 (Rancangan Fitur Kriptografi Berbasis Kebutuhan Pengguna)** pada platform pelaporan insiden kampus **AnonPulse**.

---

## 1. Masalah dan Pengguna yang Dilayani

AnonPulse dibangun untuk mengatasi ketakutan korban/saksi terhadap relasi kuasa di lingkungan kampus melalui prinsip **privasi ketat tanpa pendaftaran akun (*zero-login anonymity*)**. Pada versi sebelumnya (`v0.2`), sistem masih mengandalkan satu kunci simetris tunggal (`APP_MASTER_KEY`) di server tanpa pemisahan peran enkripsi vs verifikasi publik dan tanpa mekanisme rotasi maupun respons kebocoran kunci.

Fitur kriptografi `v0.3` melayani tiga kelompok pengguna utama:

| Pengguna | Kebutuhan Inti | Masalah yang Diselesaikan |
| :--- | :--- | :--- |
| **Pelapor Anonim** *(Mahasiswa, Dosen, Tenaga Kependidikan)* | Mengirim narasi insiden secara rahasia tanpa login/SSO dan memastikan laporan maupun catatan penanganannya asli dari Satgas. | Tidak perlu memiliki akun atau menyimpan kunci permanen; mendapatkan **Bukti Terima bertanda tangan Ed25519** yang dapat diverifikasi secara terbuka di `/pantau`. |
| **Tim Investigasi** *(Satgas PPKP / Komisi Etik)* | Membuka laporan secara terkendali, mencatat tindak lanjut resmi yang anti-pemalsuan, melakukan rotasi kunci rutin, dan merespons kebocoran kunci. | Dapat merotasi kunci berkala (cryptoperiod 365 hari) tanpa memutus akses ke laporan arsip lama serta mencabut kunci bocor secara presisi memakai waktu dugaan kebocoran (`dicabutSejak`). |
| **Auditor / Pemeriksa Publik** | Memastikan keabsahan catatan tindak lanjut dan keaslian kunci publik Satgas tanpa melihat isi rahasia laporan. | Dapat memeriksa status kebijakan tanda tangan (`SAH`, `SAH_ARSIP`, `SAH_SEBELUM_KOMPROMI`, `MENCURIGAKAN_KOMPROMI`, `TIDAK_SAH`) beserta **sidik jari SHA-256 kunci publik** melalui `/pantau/[id]` atau `GET /api/v1/laporan/{id}/verifikasi`. |

---

## 2. Model Ancaman Spesifik

| ID | Ancaman pada AnonPulse | Dampak Bila Tanpa Kontrol | Mekanisme Mitigasi pada `v0.3` |
| :---: | :--- | :--- | :--- |
| **TH-T3-01** | **Kebocoran / Penyadapan Basis Data Laporan** | Kronologi traumatis korban dan saksi terbaca dalam teks polos oleh penyerang yang mencuri *dump* basis data. | **Enkripsi Hibrida (X25519 efemeral + HKDF-SHA256 + AES-256-GCM)** pada `bungkusHibrida()`. Kunci privat X25519 disimpan di luar repositori dan basis data. |
| **TH-T3-02** | **Pemalsuan Bukti Terima atau Catatan Tindak Lanjut** *(oleh pihak eksternal maupun operator internal nakal)* | Korban dibohongi bahwa laporan tidak diterima atau kasus ditutup sepihak dengan catatan palsu di database. | **Tanda Tangan Digital Ed25519 (RFC 8032)** pada payload kanonis (`kanonisasiPayloadTandaTangan()`) untuk Bukti Terima dan setiap catatan Tindak Lanjut. |
| **TH-T3-03** | **Serangan Substitusi Konteks (*Cut-and-Paste*)** | Penyerang memindahkan paket terenkripsi sah milik Laporan A ke baris Laporan B atau menukar `kid`. | Pengikatan **AAD eksplisit** (`anonpulse-v0.3-hibrida\|<kid>\|<kodeLaporan>`) pada AES-256-GCM serta pengikatan `versi\|kid\|epk\|pkPenerima` pada `info` HKDF-SHA256. |
| **TH-T3-04** | **Kompromi Kunci Privat di Tengah Masa Operasi** | Penyerang yang mencuri kunci privat Ed25519 dapat membuat tanda tangan tindak lanjut palsu yang lolos verifikasi matematis murni; atau membaca paket X25519 baru. | **Registri Kunci Berversi (`kid`)** bergaya NIST SP 800-57 (`aktif`, `nonaktif`, `dicabut`), pencabutan berbasis **`dicabutSejak` vs jam penerimaan server**, serta **re-wrap (`rotasiBungkusLaporan`)** paket X25519 ke kunci baru. |
| **TH-T3-05** | **Penggunaan Kunci Publik Palsu (*MITM / Key Substitution*)** | Pelapor mengenkripsi laporan memakai kunci publik penyerang atau memverifikasi tindak lanjut memakai kunci palsu. | Publikasi **sidik jari SHA-256 kunci publik** (`sidikJariKunciPublik()`, format grup 4 karakter hex) pada registri publik, CLI `scripts/kelola-kunci.ts`, halaman `/pantau/[id]`, dan endpoint verifikasi. |

---

## 3. Cara Kerja Fitur Terintegrasi

Fitur memadukan **Bagian A** (`src/lib/crypto/hibrida.ts`, `src/lib/crypto/tanda-tangan.ts`) dan **Bagian B** (`src/lib/crypto/manajemen-kunci.ts`) ke satu alur terpadu pada `src/lib/crypto/alur-laporan.ts`:

### 3.1 Alur Pelaporan Anonim (`kirimLaporanTerenkripsi`)
1. **Validasi & Kanonisasi Masukan (T2):** Narasi mentah divalidasi panjangnya (10–10.000 karakter), bebas karakter kendali, dan dinormalisasi ke **Unicode NFC** (`validasiDanNormalisasiMasukan`).
2. **Pemilihan Kunci Enkripsi Aktif (Bagian B):** Sistem mengambil satu-satunya kunci publik `enkripsi_x25519` berstatus `aktif` dan belum melewati `kedaluwarsaPada` dari registri (`ambilKunciAktif`).
3. **Enkripsi Hibrida Pola KEM/HPKE (Bagian A):**
   - Membangkitkan pasangan kunci **X25519 sementara (*ephemeral*)** baru untuk setiap laporan (kunci privat efemeral tidak disimpan).
   - Menghitung rahasia bersama `diffieHellman` dengan kunci publik penerima (menolak hasil all-zero per RFC 7748 §6.1).
   - Menurunkan kunci sesi AES-256 (32 byte) via `hkdfSync("sha256", sharedSecret, emptySalt, info, 32)` dengan `info = "anonpulse-v0.3-hibrida|<kid>|" || epk(32B) || pkPenerima(32B)`.
   - Mengenkripsi kronologi dengan `aes-256-gcm` (nonce 12 B CSPRNG + authTag 16 B + AAD `"anonpulse-v0.3-hibrida|<kid>|<kodeLaporan>"`), menghasilkan paket biner `epk (32B) || nonce (12B) || authTag (16B) || ciphertext` (**overhead tetap = 60 byte**).
   - **Tanpa identitas pribadi (`userId`/PII)** di dalam paket terenkripsi.
4. **Penerbitan Bukti Terima Ed25519:** Sistem menghitung digest SHA-256 paket terenkripsi (`hashLaporan`), mengkanonisasi payload bukti terima (`kodeLaporan`, `hashLaporan`, `kidEnc`, `kidSig`, `waktuDiterimaServer`), lalu menandatanganinya dengan kunci privat Ed25519 `aktif` Tim Investigasi.

### 3.2 Alur Pembukaan & Tindak Lanjut Tim Investigasi
1. **Dekripsi Gagal Tertutup (`bukaLaporanOlehTim`):** Tim mencari entri kunci secara eksplisit berdasarkan `paketHibrida.kid` (`cariKunciByKid`, tanpa *brute-force*), memuat kunci privat X25519 dari penyimpanan lokal di luar repositori (`.keys/<kid>.key` mode `0600` atau `.env.local`), lalu memanggil `bukaHibrida`. Bila `kid` tidak dikenal, `epk` semua nol, tag rusak, atau AAD diubah, proses langsung gagal tertutup. Jika kunci berstatus `nonaktif`/`dicabut`, sistem menandai `perluRotasiBungkus: true` agar dilakukan *re-wrap* (`rotasiBungkusLaporan`).
2. **Penandatanganan Tindak Lanjut (`buatTindakLanjutBertandaTangan`):** Pada `src/app/pantau/tindak-lanjut-actions.ts`, setiap catatan petugas dikanonisasi dan ditandatangani dengan kunci privat Ed25519 `aktif` serta dicatat waktu penerimaan server (`ditandatanganiPada`).

### 3.3 Siklus Hidup Kunci & Kebijakan Verifikasi Publik
Setiap tujuan (`enkripsi_x25519` dan `tanda_tangan_ed25519`) menerapkan prinsip **satu kunci, satu tujuan** dan invarian **maksimal 1 kunci `aktif` per tujuan**:

```mermaid
stateDiagram-v2
    [*] --> aktif : daftarKunciBaru() [cryptoperiod 365 hari]
    aktif --> nonaktif : Rotasi rutin (daftarKunciBaru tujuan sama)
    aktif --> dicabut : cabutKunciKompromi(dicabutSejak, alasan)
    nonaktif --> dicabut : cabutKunciKompromi(dicabutSejak, alasan)
```

Saat verifikasi publik dilakukan di `/pantau/[id]` atau `GET /api/v1/laporan/{id}/verifikasi`, `verifikasiDenganKebijakanKunci()` menilai **tanda tangan Ed25519 + status kunci + jam penerimaan server**:

| Kondisi Kunci (`kid`) & Verifikasi | Status Kebijakan | Diterima? | Makna Operasional |
| :--- | :--- | :---: | :--- |
| `kid` tidak dikenal / tanda tangan tidak valid | `TIDAK_SAH` | **Tidak** | Ditolak secara gagal tertutup (*fail-closed*). |
| Kunci berstatus `aktif`, tanda tangan valid | `SAH` | **Ya** | Dokumen/catatan sah dari kunci aktif saat ini. |
| Kunci berstatus `nonaktif` (rotasi rutin), tanda tangan valid | `SAH_ARSIP` | **Ya** | Sah untuk verifikasi arsip lama; kunci ditolak untuk menandatangani data baru. |
| Kunci `dicabut` dan `waktuDiterimaServer < dicabutSejak` | `SAH_SEBELUM_KOMPROMI` | **Ya** | Arsip historis sah karena diterima server sebelum dugaan waktu kebocoran. |
| Kunci `dicabut` dan `waktuDiterimaServer >= dicabutSejak` | `MENCURIGAKAN_KOMPROMI` | **Tidak** | Tanda tangan cocok secara matematis tetapi berada pada jendela kompromi -> wajib ditolak/diaudit. |

---

## 4. Asumsi dan Batas Keamanan Eksplisit

1. **Ketiadaan *Forward Secrecy* untuk Ciphertext Lama Bila Kunci Privat X25519 Penerima Bocor:**
   Pasangan kunci X25519 efemeral per laporan menjamin keunikan kunci sesi per pesan, tetapi kunci privat X25519 penerima bersifat statis sepanjang masa berlaku (*cryptoperiod*). Apabila penyerang telah merekam ciphertext lama *sebelum* mencuri kunci privat penerima, penyerang tetap dapat mendekripsi ciphertext yang sudah direkam tersebut. Rotasi rutin dan *re-wrap* (`rotasiBungkusLaporan`) membatasi jendela paparan laporan baru dan arsip terbarui, namun tidak membatalkan dekripsi atas salinan ciphertext yang telah bocor sebelumnya.
2. **Perlindungan *Replay* di Lapisan Aplikasi:**
   Enkripsi hibrida dan tanda tangan Ed25519 melindungi kerahasiaan dan integritas isi pesan, tetapi pengiriman ulang (*replay*) paket yang sah secara kriptografis tetap memerlukan mekanisme deduplikasi di lapisan aplikasi dan basis data (ditegakkan melalui batasan unik `Laporan.token @unique`, `Laporan.judul @unique`, serta `TindakLanjut @@unique([laporanId, petugas])`).
3. **Keaslian Kunci Publik Awal Berbasis Sidik Jari (*Out-of-Band*):**
   Verifikasi keaslian kunci publik saat ini bergantung pada kanal distribusi sidik jari SHA-256 resmi kampus (registri publik + tampilan di `/pantau/[id]` dan `scripts/kelola-kunci.ts daftar`) dan belum menggunakan rantai sertifikat X.509 dari *Certificate Authority* (CA) eksternal/internal.
4. **Ketergantungan pada Integritas Jam Server:**
   Pembedaan antara `SAH_SEBELUM_KOMPROMI` dan `MENCURIGAKAN_KOMPROMI` memakai **jam server saat penerimaan (`waktuDiterimaServer`)**, bukan jam perangkat klien. Batas ini mengasumsikan server produksi disinkronisasi menggunakan NTP terpercaya dan log penyimpanan tidak dimodifikasi mundur (*backdating*).
5. **Kerahasiaan Penyimpanan Lokal Kunci Privat:**
   Kunci privat dijaga di luar repositori Git (`.keys/*.key` izin `0600` atau `.env.local`). Apabila seluruh host server produksi diambil alih dengan hak *root*, penyerang tetap dapat membaca kunci privat aktif di host tersebut; mitigasi tingkat lanjut memerlukan migrasi ke KMS/HSM.
