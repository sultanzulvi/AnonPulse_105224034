# KEPUTUSAN.md — Keputusan Arsitektur Kriptografi (Tugas 2)

Dokumen ini mencatat keputusan pemilihan mekanisme kriptografi, pendokumentasian parameter, pengelolaan siklus hidup kunci, serta strategi pengujian pada platform pelaporan insiden kampus **AnonPulse** untuk memenuhi seluruh kriteria Rubrik R2 (Tugas 2 — Enkripsi Terautentikasi dan Integritas Data).

---

## 1. Pemetaan Kebutuhan $\rightarrow$ Mekanisme $\rightarrow$ Alasan (K1)

| No | Kebutuhan Keamanan Data Produk | Mekanisme Kriptografi Terpilih | Alasan & Landasan Pemilihan |
| :--- | :--- | :--- | :--- |
| **1** | **Kerahasiaan Narasi Aduan Sensitif (`chronology`)** | **Enkripsi Simetris AEAD: AES-256-GCM** | Narasi aduan memuat rincian insiden traumatis korban. Menggunakan enkripsi simetris terautentikasi (Authenticated Encryption with Associated Data) memastikan kerahasiaan (*confidentiality*) dan integritas (*integrity*) secara simultan dalam satu primitif terpadu standar industri (NIST SP 800-38D). |
| **2** | **Keterikatan Metadata Tiket ke Narasi Aduan** | **Additional Authenticated Data (AAD)** pada AES-GCM | Mencegah ancaman *cut-and-paste* atau pertukaran ciphertext antar-laporan. Token tiket rahasia (`ANON-XXXX-XXXX`) diikat sebagai AAD sehingga jika ciphertext dipindahkan ke tiket lain atau token dipalsukan, verifikasi tag otentikasi akan gagal seketika. |
| **3** | **Pemisahan Kunci untuk Tujuan Berbeda (*Key Separation*)** | **HKDF-SHA256 (RFC 5869)** | Sesuai aturan NIST SP 800-57 Part 1 §5.2 (*Key Usage Limitation*), satu kunci kriptografi tidak boleh digunakan untuk multi-tujuan. Kunci induk tunggal diturunkan secara deterministik menjadi kunci spesifik (`anonpulse v0.2 aduan`) dengan label konteks domain terisolasi. |
| **4** | **Pseudonimitas & Indeks Pencarian Tiket di Basis Data** | **Fungsi Hash Kriptografis Satu Arah: SHA-256** | Pelapor memegang token rahasia teks polos, sedangkan database hanya menyimpan nilai *digest* (hash 64 karakter hex). Operator atau administrator basis data tidak dapat merekonstruksi token pelapor dari nilai digest (*pre-image resistance*). |
| **5** | **Integritas Berkas Digital Bukti Lampiran** | **Cryptographic Digest: SHA-256 Checksum** | Memastikan berkas bukti (tangkapan layar / rekaman) yang diunggah tidak mengalami kerusakan bit (*tampering*) saat transmisi maupun penyimpanan. |

---

## 2. Parameter Kriptografi Terdokumentasi (K2)

Implementasi menggunakan pustaka standar `node:crypto` dengan parameter ketat:

### A. Parameter AES-256-GCM
* **Algoritma:** `aes-256-gcm` (NIST SP 800-38D).
* **Panjang Kunci:** Tepat **32 byte (256 bit)**.
* **Nonce / Initialization Vector (IV):** Tepat **12 byte (96 bit)**, dibangkitkan secara acak melalui CSPRNG sistem (`crypto.randomBytes(12)`) **setiap kali proses enkripsi dipanggil**.
* **Additional Authenticated Data (AAD):** String UTF-8 representasi token pelacak aduan.
* **Authentication Tag:** Tepat **16 byte (128 bit)**, diverifikasi menggunakan `decipher.setAuthTag()`.

### B. Analisis Bahaya Penggunaan Ulang Nonce (*Nonce Reuse*)
> [!CAUTION]
> **Mengapa Nonce/IV Tidak Boleh Berulang pada AES-GCM?**
> Mode Galois/Counter Mode (GCM) bekerja dengan mengenkripsi counter berurutan menggunakan cipher blok untuk menghasilkan *keystream*, yang kemudian di-XOR dengan plaintext:
> $$C_1 = P_1 \oplus K_s, \quad C_2 = P_2 \oplus K_s$$
> Jika IV yang sama digunakan dua kali dengan kunci yang sama ($K_s$ identik), maka:
> $$C_1 \oplus C_2 = P_1 \oplus P_2$$
> Hal ini memulihkan relasi XOR kedua plaintext (hilangnya kerahasiaan). Selain itu, pada mode GCM, pengulangan nonce membocorkan kunci GHASH internal ($H$), memungkinkan penyerang membuat *authentication tag* palsu dan memalsukan pesan apa pun secara bebas tanpa terdeteksi.
>
> **Mitigasi di AnonPulse:**
> Setiap pemanggilan [`enkripsiAEAD()`](file:///src/lib/crypto/aead.ts) membangkitkan IV 12-byte baru secara independen dari CSPRNG sistem operasi.

---

## 3. Penanganan Masukan dan Pengelolaan Kunci (K3)

### A. Penanganan Masukan di Batas Kepercayaan (*Boundary Validation*)
* **Normalisasi Unicode:** Teks aduan dinormalisasi ke bentuk kanonis **NFC** (`normalize('NFC')`) untuk mencegah ketidaksesuaian representasi byte pada karakter majemuk (*homoglyph / byte divergence*).
* **Validasi Allowlist:** Memeriksa batasan panjang teks (minimal 10 karakter, maksimal 10.000 karakter) serta menolak karakter kontrol ASCII berbahaya (`\x00-\x1F` selain newline/tab).
* **Prinsip Gagal Tertutup (*Fail-Closed*):** Bila masukan tidak valid, sistem menolak sedini mungkin sebelum data menyentuh fungsi kriptografi. Jika dekripsi atau verifikasi tag gagal, fungsi menolak secara tegas tanpa melepaskan plaintext parsial.

### B. Pembangkitan dan Penyimpanan Kunci
1. **Sumber Entropi:** Kunci induk 256-bit dibangkitkan murni menggunakan CSPRNG (`crypto.randomBytes(32)`).
2. **Penyimpanan di Luar Repositori:** Kunci induk tidak pernah di-hardcode ke dalam kode sumber atau di-commit ke repositori Git. Kunci dimuat pada saat *runtime* melalui variabel lingkungan `APP_MASTER_KEY` (terdokumentasi nilai contoh sintetis pada [`.env.example`](file:///.env.example)).
3. **Pemisahan Kunci (HKDF - RFC 5869):**
   * Input Keying Material (IKM): `APP_MASTER_KEY` (32 byte).
   * Context Label (`info`): `"anonpulse v0.2 aduan"`.
   * Output Kunci Turunan: 32 byte kunci simetris terisolasi khusus domain enkripsi aduan.

---

## 4. Rincian Skenario Pengujian (K4)

Pengujian diimplementasikan menggunakan test runner native Node.js pada berkas [`tests/crypto-tugas2.test.ts`](file:///tests/crypto-tugas2.test.ts) (8 skenario) dan [`tests/crypto.test.ts`](file:///tests/crypto.test.ts) (5 skenario), seluruhnya lulus (13/13, 100%):

| ID Uji | Kategori | Skenario Pengujian | Hasil yang Diharapkan | Hasil Aktual | Status |
| :---: | :---: | :--- | :--- | :--- | :---: |
| **U1** | Positif | Siklus lengkap proteksi & dekripsi (HKDF $\rightarrow$ AEAD + AAD $\rightarrow$ Hash) | Teks aduan asli pulih 100% identik | Plaintext dipulihkan persis | **LULUS** |
| **U2** | Negatif | Modifikasi 1 karakter bit pada ciphertext | Ditolak autentikasi GCM (gagal tertutup) | Melempar galat autentikasi data | **LULUS** |
| **U3** | Negatif | Modifikasi nilai Authentication Tag 128-bit | Ditolak oleh GCM tag verification | Melempar galat autentikasi data | **LULUS** |
| **U4** | Negatif | Modifikasi nilai AAD (token pelapor dipalsukan/ditukar) | Ditolak karena ketidakcocokan tag otentikasi | Melempar galat autentikasi data | **LULUS** |
| **U5** | Negatif | Dekripsi menggunakan kunci master sistem yang salah | Ditolak secara aman tanpa membocorkan data | Melempar galat autentikasi data | **LULUS** |
| **U6** | Kunci | Penurunan kunci HKDF menghasilkan kunci unik per domain (`k_aduan \ne k_token`) | Kunci berbeda dan payload domain silang ditolak | Domain kunci terbukti terisolasi | **LULUS** |
| **U7** | Sambungan | Uji sambungan format token T1 rusak/kosong | Ditolak di batas masukan AAD | Melempar galat validasi masukan AAD | **LULUS** |
| **U8** | Batas | Masukan teks terlalu pendek, karakter kendali, atau kunci non-32 byte | Ditolak sedini mungkin sebelum enkripsi | Melempar galat validasi | **LULUS** |

Perintah untuk menjalankan pengujian:
```bash
npm run test:crypto
```

---

## 5. Panduan Demonstrasi Praktis (K5)

Saat sesi evaluasi/demonstrasi individu ($\pm 3$ menit):
1. **Menunjukkan Kunci:** Perlihatkan bahwa berkas `.env` memuat `APP_MASTER_KEY` dan file tersebut dikecualikan oleh `.gitignore` (hanya `.env.example` yang di-commit).
2. **Menunjukkan Sambungan T1 $\rightarrow$ T2:** Buka berkas [`src/lib/crypto/alur-laporan.ts`](file:///src/lib/crypto/alur-laporan.ts) yang mengimpor `generateTrackingToken` (T1) sebagai AAD bagi `enkripsiAEAD` (T2) serta HKDF `turunkanKunci` (T2).
3. **Menjalankan Uji Otomatis:** Jalankan perintah `npm run test:crypto` di terminal untuk memperlihatkan keberhasilan seluruh pengujian kondisi sah dan kondisi tidak sah.

---

# Keputusan Arsitektur Kriptografi — Tugas 3 Bagian B (Pengelolaan Kunci & Autentikasi Kunci Publik, `v0.3`)

Bagian ini mendokumentasikan perbandingan alternatif desain, alasan pemilihan, konsekuensi (*trade-off*), pemicu peninjauan ulang, serta bukti pengukuran dan pengujian empiris untuk memenuhi **Rubrik R3 — B2 (Keputusan Desain dan Alternatif)**.

---

## 6. Perbandingan Alternatif Pengelolaan Kunci & Autentikasi Kunci Publik

### A. Matriks Perbandingan Tiga Alternatif

| Kriteria Penilaian | Alternatif 1: Kunci Statis Tunggal tanpa `kid` & Pencabutan | Alternatif 2 (**DIPILIH**): Registri Kunci Publik Berversi (`kid`) + Status NIST SP 800-57 + Sidik Jari SHA-256 + `dicabutSejak` (Jam Server) | Alternatif 3: PKI X.509 Penuh (Root/Intermediate CA Internal + CRL/OCSP) |
| :--- | :--- | :--- | :--- |
| **Keamanan Pascakompromi** | **Sangat Rendah:** Bila kunci bocor, seluruh arsip terdampak dan tidak ada cara membedakan tanda tangan sah lama vs palsu pasca-bocor. | **Tinggi:** Status `dicabut` + `dicabutSejak` berbasis jam server langsung menandai tanda tangan pada/setelah kebocoran sebagai `MENCURIGAKAN_KOMPROMI`, dan X25519 lama dapat di-*rewrap* ke kunci baru. | **Sangat Tinggi:** Mendukung pencabutan berjenjang lewat CRL/OCSP serta rantai kepercayaan terstandar RFC 5280. |
| **Dukungan Arsip Lama** | **Buruk:** Mengganti kunci memutus verifikasi/dekripsi seluruh laporan terdahulu atau memaksa *trial-decrypt* semua kunci. | **Baik:** Pencarian eksplisit berdasarkan `kid`; kunci rotasi rutin berstatus `nonaktif` tetap menghasilkan `SAH_ARSIP` untuk dokumen lama dan ditolak untuk data baru. | **Baik:** Didukung melalui validasi rantai sertifikat historis dan *timestamping authority* (TSA), namun rumit dikonfigurasi. |
| **Kompleksitas Operasional Kampus** | **Sangat Rendah:** Cukup 1 pasangan kunci di `.env`. | **Rendah–Sedang:** Dikelola lewat 1 berkas registri publik JSON + CLI `scripts/kelola-kunci.ts` + berkas `.keys/<kid>.key` (`0600`) di luar repo tanpa infrastruktur daemon tambahan. | **Tinggi:** Memerlukan pengoperasian Root CA *offline*, Intermediate CA, penjadwalan publikasi CRL, serta layanan OCSP responder ber-SLA tinggi. |
| **Overhead Ukuran & Latensi** | **Minimal:** Tanpa metadata `kid`. | **Sangat Rendah:** Tambahan hanya string `kid` (~11 B), overhead X25519 tepat **60 B**, tanda tangan Ed25519 **64 B**, verifikasi kebijakan lokal `< 0.4 ms` tanpa panggilan jaringan. | **Sedang–Tinggi:** Sertifikat X.509 (~1–2 KB per rantai) + latensi jaringan tambahan untuk kueri OCSP/unduh CRL. |
| **Anonimitas Pelapor (*Zero-Login*)** | **Terjaga:** Pelapor tidak perlu akun. | **Terjaga Penuh:** Pelapor tidak memiliki sertifikat/kunci permanen; cukup memakai kunci publik aktif Satgas (terverifikasi sidik jari SHA-256) dan kunci X25519 efemeral per laporan. | **Terjaga (jika hanya server/Satgas bersertifikat):** Namun rawan membengkakkan arsitektur bila dipaksakan ke *client certificate* yang justru merusak anonimitas pelapor. |

### B. Keputusan Pilihan Primitif Asimetris (X25519 + Ed25519 vs RSA-3072 OAEP/PSS)

Selain pemilihan arsitektur manajemen kunci (Alternatif 2), AnonPulse memilih **X25519 (RFC 7748)** untuk pertukaran kunci hibrida dan **Ed25519 (RFC 8032 / FIPS 186-5)** untuk tanda tangan digital dibandingkan alternatif klasik **RSA-3072 (OAEP + PSS)** berdasarkan bukti pengukuran empiris pada runtime `Node.js v26.7.0`.

---

## 7. Alasan Pemilihan, Konsekuensi, dan Pemicu Peninjauan Ulang

### A. Alasan Pemilihan (Alternatif 2 + X25519/Ed25519)
1. **Sesuai Skala Satgas Kampus:** AnonPulse melayani satu institusi kampus (Satgas PPKP) dengan pelapor anonim. Registri kunci publik berversi (`kid`) sudah memenuhi seluruh siklus hidup NIST SP 800-57 (pembangkitan, penyimpanan terpisah di luar repo, rotasi rutin, pencabutan kompromi, dan *re-wrap* pemulihan) tanpa beban operasional menjalankan CA/OCSP internal.
2. **Keputusan Keamanan Terukur saat Kompromi:** Dengan membandingkan `waktuDiterimaServer` terhadap `dicabutSejak`, sistem tidak perlu menghancurkan kepercayaan terhadap catatan tindak lanjut sah yang sudah ada sebelum kebocoran (`SAH_SEBELUM_KOMPROMI`), sambil tetap menggagalkan pemalsuan pascakompromi (`MENCURIGAKAN_KOMPROMI`).
3. **Efisiensi Ukuran & Performa Terbukti:** Kurva 25519 (X25519 + Ed25519) memangkas overhead paket hibrida hingga **85,44%** dibanding RSA-3072 OAEP, memperkecil tanda tangan 6× lipat, serta mempercepat dekripsi (~8,2×) dan penandatanganan (~44,6×).

### B. Konsekuensi (*Trade-off*)
1. **Distribusi Sidik Jari *Out-of-Band*:** Karena tidak memakai rantai sertifikat X.509 yang ditandatangani CA, pengguna/auditor harus mencocokkan **sidik jari SHA-256 kunci publik** melalui kanal resmi kampus untuk mencegah substitusi kunci awal.
2. **Ketergantungan Jam Server:** Akurasi pembedaan jendela kompromi bergantung pada jam server penerimaan (`waktuDiterimaServer`); clock skew atau kompromi OS server dapat memengaruhi keputusan status.
3. **Pengelolaan Berkas Kunci Privat di Host:** Penyimpanan `.keys/<kid>.key` (`0600`) atau `.env.local` mengharuskan akses fisik/OS host server dijaga ketat dan dicadangkan secara terenkripsi di luar repositori.

### C. Pemicu Peninjauan Ulang (*Revisit Triggers*)
Keputusan memilih Alternatif 2 wajib ditinjau ulang dan ditingkatkan (misalnya ke **Alternatif 3 PKI X.509** dan/atau **KMS/HSM**) apabila salah satu pemicu berikut terjadi:
1. **Ekspansi Multi-Institusi / Federasi Kampus:** AnonPulse digunakan lintas banyak universitas atau lembaga penegak hukum sehingga verifikasi sidik jari manual tidak lagi skalabel dan membutuhkan rantai CA terfederasi (X.509).
2. **Kewajiban Regulasi / Audit Kepatuhan:** Kebijakan universitas atau regulasi eksternal mewajibkan penggunaan HSM tervalidasi FIPS 140-3, KMS terkelola (*envelope encryption* jarak jauh), atau sertifikat X.509 dari CA tersertifikasi.
3. **Frekuensi Rotasi & Jumlah Operator Meningkat:** Jumlah unit investigator independen dengan pasangan kunci terpisah melebihi ~10 entitas sehingga manajemen registri manual berbasis JSON/CLI mulai rawan kesalahan operasional.

---

## 8. Bukti Uji dan Pengukuran Empiris Nyata (Tugas 3)

### A. Pengukuran Ukuran & Latensi (`npx tsx scripts/ukur-tugas3.ts` — Node.js `v26.7.0`)

| Metrik Pengukuran | Pilihan `v0.3` (X25519 + Ed25519) | Pembanding (RSA-3072 OAEP / PSS) | Keterangan Empiris |
| :--- | :---: | :---: | :--- |
| **Overhead paket hibrida** *(plaintext 162 B)* | **60 byte** (`32B epk + 12B nonce + 16B tag`) | **412 byte** (`384B key wrap + 12B nonce + 16B tag`) | **Hemat 85,44%** per laporan |
| **Ukuran kunci publik** | **32 byte** (raw) | **422 byte** (SPKI DER) | ~13,2× lebih ringkas |
| **Ukuran tanda tangan** | **64 byte** | **384 byte** | 6× lebih ringkas |
| **Rata-rata Bungkus Hibrida** | `0.6818 ms` *(200 iterasi)* | `0.2533 ms` *(30 iterasi)* | Sub-milidetik per laporan |
| **Rata-rata Buka Hibrida** | `0.5161 ms` *(200 iterasi)* | `4.2183 ms` *(30 iterasi)* | **~8,2× lebih cepat** di sisi Tim Investigasi |
| **Rata-rata Tandatangani** | `0.0879 ms` *(200 iterasi)* | `3.9165 ms` *(30 iterasi)* | **~44,6× lebih cepat** di sisi Tim Investigasi |
| **Rata-rata Verifikasi** | `0.3789 ms` *(200 iterasi)* | `0.1233 ms` *(30 iterasi)* | Sub-milidetik pada `/pantau` |
| **Rata-rata Rotasi / *Re-wrap* X25519** | `1.2734 ms` *(200 iterasi)* | — | Mampu me-*rewrap* ~785 laporan/detik |

### B. Bukti Uji Otomatis & Manfaat Sebelum vs Sesudah Kompromi (`tests/crypto-tugas3.test.ts`)
- **Seluruh 11 skenario Tugas 3 lulus (`11/11`, `72ms`)** melalui `npx vitest run tests/crypto-tugas3.test.ts`, ditambah **13/13 skenario Tugas 1 & 2 lulus** via `npm run test:crypto` (total **24/24 uji kriptografi lulus**).
- **Kesesuaian Standar Resmi (`T3-A7`):** Lulus 100% terhadap vektor uji resmi **RFC 8032 §7.1 TEST 1 (Ed25519)** dan **RFC 7748 §6.1 (X25519)**.
- **Bukti Manfaat Fitur Sebelum vs Sesudah Kompromi (`T3-B3`):**
  - *Sebelum fitur* (verifikasi Ed25519 murni tanpa registri berstatus): tanda tangan palsu yang dibuat penyerang setelah `T_bocor = 2026-12-20T00:00:00Z` tetap mengembalikan `true`.
  - *Sesudah fitur* (`cabutKunciKompromi` dengan `dicabutSejak = T_bocor`): catatan asli pada `2026-12-19T10:00:00Z` tetap valid (`SAH_SEBELUM_KOMPROMI`), catatan palsu pada `2026-12-21T08:00:00Z` langsung ditolak (`MENCURIGAKAN_KOMPROMI`), dan kunci bocor ditolak untuk penandatanganan baru.


