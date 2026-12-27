/**
 * Modul Integrasi Kriptografi AnonPulse (Tugas 2 & Tugas 3 v0.3)
 *
 * - Tugas 2 (v0.2): `amankanLaporan` & `bukaLaporan` (HKDF-SHA256 + AES-256-GCM + AAD token + SHA-256).
 * - Tugas 3 (v0.3): Menggabungkan Bagian A (X25519 Hibrida + Ed25519) dan Bagian B (Registri & Siklus Hidup Kunci)
 *   ke alur utama AnonPulse:
 *     1. `kirimLaporanTerenkripsi`        : Zero-login pelaporan terenkripsi X25519 + Bukti Terima bertanda tangan Ed25519.
 *     2. `bukaLaporanOlehTim`             : Dekripsi gagal tertutup oleh Tim Investigasi berdasarkan `kid` eksplisit.
 *     3. `buatTindakLanjutBertandaTangan` : Penandatanganan Ed25519 atas catatan tindak lanjut kanonis Tim Investigasi.
 *     4. `verifikasiBuktiDanTindakLanjut` : Verifikasi publik / audit berbasis kebijakan siklus hidup & jam server.
 */

import type { KeyObject } from "node:crypto";
import { computeFileDigest, generateTrackingToken, hashToken } from "./hashing";
import { turunkanKunci } from "./kunci";
import { enkripsiAEAD, dekripsiAEAD, type PayloadAEAD } from "./aead";
import { validasiDanNormalisasiMasukan } from "./masukan";
import {
  bukaHibrida,
  bungkusHibrida,
  type PaketHibrida,
} from "./hibrida";
import {
  kanonisasiPayloadTandaTangan,
  tandatanganiEd25519,
} from "./tanda-tangan";
import {
  ambilKunciAktif,
  cariKunciByKid,
  verifikasiDenganKebijakanKunci,
  type HasilVerifikasiKebijakan,
  type RegistriKunci,
  type StatusKunci,
} from "./manajemen-kunci";

// =========================================================================
// BAGIAN TUGAS 2 (v0.2) — DIPERTAHANKAN UTUH UNTUK KOMPATIBILITAS MUNDUR
// =========================================================================

export interface PaketAduanTerproteksi {
  /** Token rahasia pelapor T1 (diberikan kepada pelapor, format ANON-XXXX-XXXX) */
  tokenRahasia: string;
  /** Hash SHA-256 dari token untuk indeks pencarian di basis data (T1) */
  tokenHash: string;
  /** Payload terenkripsi AEAD AES-256-GCM dengan token sebagai AAD (T2) */
  payloadTerenkripsi: PayloadAEAD;
}

const KONTEKS_HKDF_ADUAN = "anonpulse v0.2 aduan";

export function amankanLaporan(
  teksKronologiMentah: string,
  kunciInduk: Buffer
): PaketAduanTerproteksi {
  const { teksTernormalisasi } = validasiDanNormalisasiMasukan(teksKronologiMentah);
  const kunciAduan = turunkanKunci(kunciInduk, KONTEKS_HKDF_ADUAN);
  const tokenRahasia = generateTrackingToken();
  const payloadTerenkripsi = enkripsiAEAD(teksTernormalisasi, kunciAduan, tokenRahasia);
  const tokenHash = hashToken(tokenRahasia);

  return {
    tokenRahasia,
    tokenHash,
    payloadTerenkripsi,
  };
}

export function bukaLaporan(
  payloadTerenkripsi: PayloadAEAD,
  tokenPelapor: string,
  kunciInduk: Buffer
): string {
  const kunciAduan = turunkanKunci(kunciInduk, KONTEKS_HKDF_ADUAN);
  return dekripsiAEAD(payloadTerenkripsi, kunciAduan, tokenPelapor);
}

// =========================================================================
// BAGIAN TUGAS 3 (v0.3) — ENKRIPSI HIBRIDA X25519 + ED25519 + MANAJEMEN KUNCI
// =========================================================================

export const VERSI_ALUR_V03 = "anonpulse-v0.3" as const;

/** Payload kanonis Bukti Terima Laporan (tanpa PII / userId pelapor). */
export interface PayloadBuktiTerima {
  jenis: "bukti_terima_laporan";
  versi: typeof VERSI_ALUR_V03;
  kodeLaporan: string;
  hashLaporan: string;
  kidEnc: string;
  kidSig: string;
  waktuDiterimaServer: string;
}

export interface BuktiTerimaBertandaTangan {
  payload: PayloadBuktiTerima;
  /** Tanda tangan digital Ed25519 (64 byte / 128 karakter hex). */
  tandaTangan: string;
  kidSig: string;
  sidikJariKunciSig: string;
}

export interface HasilKirimLaporanTerenkripsi {
  /** Kode pelacakan anonim (format ANON-XXXX-XXXX) tanpa identitas pelapor. */
  kodeLaporan: string;
  /** Digest SHA-256 kode laporan untuk indeks basis data. */
  tokenHash: string;
  /** Paket enkripsi hibrida X25519 + HKDF-SHA256 + AES-256-GCM. */
  paketHibrida: PaketHibrida;
  /** Digest SHA-256 paket terenkripsi untuk pembuktian keutuhan. */
  hashLaporan: string;
  /** Sidik jari SHA-256 kunci publik X25519 penerima. */
  sidikJariKunciEnc: string;
  /** Bukti terima bertanda tangan Ed25519 dari Tim Investigasi. */
  buktiTerima: BuktiTerimaBertandaTangan;
}

export interface ParameterKirimLaporanTerenkripsi {
  kronologiMentah: string;
  registri: RegistriKunci;
  kunciPrivatSigAktif: KeyObject | string;
  kodeLaporanOpsional?: string;
  waktuDiterimaServer?: Date | string;
}

export interface ParameterBukaLaporanOlehTim {
  paketHibrida: PaketHibrida;
  kodeLaporan: string;
  registri: RegistriKunci;
  /** Penyedia kunci privat X25519 berdasarkan `kid` dari env / penyimpanan luar repo. */
  ambilKunciPrivatEnc: (kid: string) => KeyObject | string | undefined;
}

export interface HasilBukaLaporanOlehTim {
  kronologi: string;
  kidEnc: string;
  statusKunciEnc: StatusKunci;
  sidikJariKunciEnc: string;
  /** True jika paket dibuka dengan kunci nonaktif/dicabut sehingga perlu di-rewrap. */
  perluRotasiBungkus: boolean;
}

export interface PayloadTindakLanjut {
  jenis: "tindak_lanjut";
  versi: typeof VERSI_ALUR_V03;
  laporanId: number;
  kodeLaporan: string;
  petugas: string;
  tahap: number;
  catatan: string;
  kidSig: string;
  waktuDiterimaServer: string;
}

export interface TindakLanjutBertandaTangan {
  payload: PayloadTindakLanjut;
  tandaTangan: string;
  kidSig: string;
  sidikJariKunciSig: string;
}

export interface ParameterBuatTindakLanjut {
  laporanId: number;
  kodeLaporan: string;
  petugas: string;
  tahap: number;
  catatanMentah: string;
  registri: RegistriKunci;
  kunciPrivatSigAktif: KeyObject | string;
  waktuDiterimaServer?: Date | string;
}

export interface ParameterVerifikasiAudit {
  registri: RegistriKunci;
  buktiTerima?: Pick<BuktiTerimaBertandaTangan, "payload" | "tandaTangan"> | null;
  daftarTindakLanjut?: Array<
    Pick<TindakLanjutBertandaTangan, "payload" | "tandaTangan">
  >;
}

export interface HasilVerifikasiTindakLanjut extends HasilVerifikasiKebijakan {
  laporanId: number;
  petugas: string;
  tahap: number;
  waktuDiterimaServer: string;
}

export interface HasilVerifikasiAudit {
  buktiTerima: HasilVerifikasiKebijakan | null;
  tindakLanjut: HasilVerifikasiTindakLanjut[];
  semuaDiterima: boolean;
}

function parseWaktuServerIso(waktu?: Date | string): Date {
  const d =
    waktu === undefined
      ? new Date()
      : waktu instanceof Date
        ? new Date(waktu.getTime())
        : new Date(waktu);
  if (Number.isNaN(d.getTime())) {
    throw new Error("Timestamp server tidak valid.");
  }
  return d;
}

function normalisasiCatatanTindakLanjut(catatanMentah: string): string {
  if (typeof catatanMentah !== "string") {
    throw new Error("Catatan tindak lanjut wajib berupa teks.");
  }
  const bersih = catatanMentah.normalize("NFC").trim();
  if (/[\x00-\x08\x0B\x0C\x0E-\x1F]/.test(bersih)) {
    throw new Error("Catatan tindak lanjut memuat karakter kendali terlarang.");
  }
  if (bersih.length < 3 || bersih.length > 5000) {
    throw new Error("Catatan tindak lanjut wajib antara 3 sampai 5000 karakter.");
  }
  return bersih;
}

/**
 * Alur Utama Pelaporan Anonim (Zero-Login):
 * 1. Validasi & normalisasi NFC masukan (T2).
 * 2. Ambil kunci publik X25519 `aktif` dari registri (Bagian B).
 * 3. Bungkus narasi sensitif dengan `bungkusHibrida` + AAD `versi|kid|kodeLaporan` (Bagian A).
 * 4. Terbitkan Bukti Terima bertanda tangan Ed25519 memakai kunci `aktif` Tim Investigasi.
 */
export function kirimLaporanTerenkripsi({
  kronologiMentah,
  registri,
  kunciPrivatSigAktif,
  kodeLaporanOpsional,
  waktuDiterimaServer,
}: ParameterKirimLaporanTerenkripsi): HasilKirimLaporanTerenkripsi {
  const { teksTernormalisasi } = validasiDanNormalisasiMasukan(kronologiMentah);
  const waktuServer = parseWaktuServerIso(waktuDiterimaServer);
  const waktuServerIso = waktuServer.toISOString();

  const kodeLaporan =
    kodeLaporanOpsional && kodeLaporanOpsional.trim().length > 0
      ? kodeLaporanOpsional.trim()
      : generateTrackingToken();
  const tokenHash = hashToken(kodeLaporan);

  // 1. Ambil kunci publik enkripsi X25519 berstatus aktif (gagal tertutup jika tidak ada/kedaluwarsa)
  const kunciEnc = ambilKunciAktif(registri, "enkripsi_x25519", waktuServer);

  // 2. Enkripsi hibrida (ephemeral X25519 + HKDF-SHA256 + AES-256-GCM + AAD versi|kid|kodeLaporan)
  const paketHibrida = bungkusHibrida({
    publikPenerimaHex: kunciEnc.publikHex,
    plaintext: teksTernormalisasi,
    aad: kodeLaporan,
    kid: kunciEnc.kid,
  });

  // 3. Digest integritas paket terenkripsi (SHA-256)
  const hashLaporan = computeFileDigest(Buffer.from(paketHibrida.payloadHex, "hex"));

  // 4. Ambil kunci penanda tangan Ed25519 aktif dan terbitkan Bukti Terima bertanda tangan
  const kunciSig = ambilKunciAktif(registri, "tanda_tangan_ed25519", waktuServer);
  const payloadBukti: PayloadBuktiTerima = {
    jenis: "bukti_terima_laporan",
    versi: VERSI_ALUR_V03,
    kodeLaporan,
    hashLaporan,
    kidEnc: kunciEnc.kid,
    kidSig: kunciSig.kid,
    waktuDiterimaServer: waktuServerIso,
  };

  const payloadBuktiKanonis = kanonisasiPayloadTandaTangan(payloadBukti);
  const tandaTangan = tandatanganiEd25519(kunciPrivatSigAktif, payloadBuktiKanonis);

  return {
    kodeLaporan,
    tokenHash,
    paketHibrida,
    hashLaporan,
    sidikJariKunciEnc: kunciEnc.sidikJari,
    buktiTerima: {
      payload: payloadBukti,
      tandaTangan,
      kidSig: kunciSig.kid,
      sidikJariKunciSig: kunciSig.sidikJari,
    },
  };
}

/**
 * Alur Pembukaan Laporan di Sisi Tim Investigasi:
 * Mencari kunci enkripsi secara eksplisit berdasarkan `paketHibrida.kid`, mengambil kunci privat
 * dari penyimpanan luar repositori, lalu mendekripsi secara gagal tertutup.
 */
export function bukaLaporanOlehTim({
  paketHibrida,
  kodeLaporan,
  registri,
  ambilKunciPrivatEnc,
}: ParameterBukaLaporanOlehTim): HasilBukaLaporanOlehTim {
  if (!paketHibrida || typeof paketHibrida !== "object") {
    throw new Error("Paket laporan terenkripsi tidak sah.");
  }

  // Pencarian eksplisit berdasarkan kid (tolak kid tidak dikenal tanpa brute-force)
  const entriEnc = cariKunciByKid(registri, paketHibrida.kid, "enkripsi_x25519");
  const kunciPrivat = ambilKunciPrivatEnc(entriEnc.kid);
  if (!kunciPrivat) {
    throw new Error(
      `Kunci privat X25519 untuk kid "${entriEnc.kid}" tidak tersedia di penyimpanan lokal.`
    );
  }

  const kronologi = bukaHibrida({
    privatPenerima: kunciPrivat,
    paket: paketHibrida,
    aad: kodeLaporan,
  });

  return {
    kronologi,
    kidEnc: entriEnc.kid,
    statusKunciEnc: entriEnc.status,
    sidikJariKunciEnc: entriEnc.sidikJari,
    perluRotasiBungkus: entriEnc.status !== "aktif",
  };
}

/**
 * Alur Pencatatan Tindak Lanjut Tim Investigasi:
 * Menandatangani catatan tindak lanjut kanonis dengan kunci privat Ed25519 `aktif` + `kid`.
 */
export function buatTindakLanjutBertandaTangan({
  laporanId,
  kodeLaporan,
  petugas,
  tahap,
  catatanMentah,
  registri,
  kunciPrivatSigAktif,
  waktuDiterimaServer,
}: ParameterBuatTindakLanjut): TindakLanjutBertandaTangan {
  if (!Number.isInteger(laporanId) || laporanId <= 0) {
    throw new Error("ID laporan tindak lanjut tidak valid.");
  }
  if (typeof kodeLaporan !== "string" || kodeLaporan.trim().length === 0) {
    throw new Error("Kode laporan tidak boleh kosong.");
  }
  if (typeof petugas !== "string" || petugas.trim().length < 2) {
    throw new Error("Nama petugas minimal 2 karakter.");
  }
  if (!Number.isInteger(tahap) || tahap < 1 || tahap > 5) {
    throw new Error("Tahap tindak lanjut wajib bernilai 1 sampai 5.");
  }

  const catatanBersih = normalisasiCatatanTindakLanjut(catatanMentah);
  const waktuServer = parseWaktuServerIso(waktuDiterimaServer);
  const kunciSig = ambilKunciAktif(registri, "tanda_tangan_ed25519", waktuServer);

  const payload: PayloadTindakLanjut = {
    jenis: "tindak_lanjut",
    versi: VERSI_ALUR_V03,
    laporanId,
    kodeLaporan: kodeLaporan.trim(),
    petugas: petugas.normalize("NFC").trim(),
    tahap,
    catatan: catatanBersih,
    kidSig: kunciSig.kid,
    waktuDiterimaServer: waktuServer.toISOString(),
  };

  const payloadKanonis = kanonisasiPayloadTandaTangan(payload);
  const tandaTangan = tandatanganiEd25519(kunciPrivatSigAktif, payloadKanonis);

  return {
    payload,
    tandaTangan,
    kidSig: kunciSig.kid,
    sidikJariKunciSig: kunciSig.sidikJari,
  };
}

/**
 * Alur Verifikasi Publik / Audit (/pantau & API Verifikasi):
 * Memverifikasi Bukti Terima Laporan dan seluruh catatan Tindak Lanjut terhadap
 * registri kunci publik berdasarkan `kid` eksplisit dan jam penerimaan server.
 */
export function verifikasiBuktiDanTindakLanjut({
  registri,
  buktiTerima,
  daftarTindakLanjut = [],
}: ParameterVerifikasiAudit): HasilVerifikasiAudit {
  let hasilBukti: HasilVerifikasiKebijakan | null = null;

  if (buktiTerima) {
    const payloadKanonis = kanonisasiPayloadTandaTangan(buktiTerima.payload);
    hasilBukti = verifikasiDenganKebijakanKunci({
      registri,
      kid: buktiTerima.payload.kidSig,
      payloadKanonis,
      tandaTanganHex: buktiTerima.tandaTangan,
      waktuDiterimaServer: buktiTerima.payload.waktuDiterimaServer,
    });
  }

  const hasilTindakLanjut: HasilVerifikasiTindakLanjut[] = daftarTindakLanjut.map(
    (item) => {
      const payloadKanonis = kanonisasiPayloadTandaTangan(item.payload);
      const hasil = verifikasiDenganKebijakanKunci({
        registri,
        kid: item.payload.kidSig,
        payloadKanonis,
        tandaTanganHex: item.tandaTangan,
        waktuDiterimaServer: item.payload.waktuDiterimaServer,
      });

      return {
        ...hasil,
        laporanId: item.payload.laporanId,
        petugas: item.payload.petugas,
        tahap: item.payload.tahap,
        waktuDiterimaServer: item.payload.waktuDiterimaServer,
      };
    }
  );

  const buktiOk = hasilBukti ? hasilBukti.diterima : true;
  const tlOk = hasilTindakLanjut.every((h) => h.diterima);

  return {
    buktiTerima: hasilBukti,
    tindakLanjut: hasilTindakLanjut,
    semuaDiterima: buktiOk && tlOk,
  };
}
