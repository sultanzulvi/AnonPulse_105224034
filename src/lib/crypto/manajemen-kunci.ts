import type { KeyObject } from "node:crypto";
import {
  bukaHibrida,
  bungkusHibrida,
  type PaketHibrida,
} from "./hibrida";
import { sidikJariKunciPublik, verifikasiEd25519 } from "./tanda-tangan";

/** Versi skema registri kunci publik AnonPulse v0.3. */
export const VERSI_REGISTRI_KUNCI = "anonpulse-v0.3-registri" as const;

/** Prinsip satu kunci, satu tujuan (NIST SP 800-57 Part 1 §5.2). */
export type TujuanKunci = "enkripsi_x25519" | "tanda_tangan_ed25519";

/**
 * Status siklus hidup kunci (memetakan NIST SP 800-57):
 * - aktif    : Active (digunakan untuk enkripsi baru / tanda tangan baru)
 * - nonaktif : Deactivated (rotasi rutin; masih sah untuk membuka/memverifikasi arsip lama)
 * - dicabut  : Compromised (diduga bocor sejak `dicabutSejak`; tanda tangan >= dicabutSejak ditandai/ditolak)
 */
export type StatusKunci = "aktif" | "nonaktif" | "dicabut";

/** Entri kunci publik pada registri (kunci privat TIDAK PERNAH disimpan di sini). */
export interface EntriKunciPublik {
  kid: string;
  tujuan: TujuanKunci;
  publikHex: string;
  sidikJari: string;
  status: StatusKunci;
  dibuatPada: string;
  kedaluwarsaPada: string;
  dicabutSejak?: string;
  alasanPencabutan?: string;
}

/** Registri kunci publik berversi yang aman dibagikan/disimpan tanpa materi privat. */
export interface RegistriKunci {
  versi: typeof VERSI_REGISTRI_KUNCI;
  kunci: EntriKunciPublik[];
}

export type StatusVerifikasiKebijakan =
  | "SAH"
  | "SAH_ARSIP"
  | "SAH_SEBELUM_KOMPROMI"
  | "MENCURIGAKAN_KOMPROMI"
  | "TIDAK_SAH";

export interface HasilVerifikasiKebijakan {
  status: StatusVerifikasiKebijakan;
  /** True hanya jika kebijakan menerima tanda tangan sebagai sah secara historis atau aktif. */
  diterima: boolean;
  kid: string;
  sidikJari?: string;
  pesan: string;
}

export interface ParameterVerifikasiKebijakan {
  registri: RegistriKunci;
  kid: string;
  payloadKanonis: Buffer | Uint8Array | string;
  tandaTanganHex: string;
  /** Wajib berasal dari jam server saat dokumen/catatan diterima, bukan jam klien. */
  waktuDiterimaServer: Date | string;
}

export interface ParameterRotasiBungkus {
  paketLama: PaketHibrida;
  privatLama: KeyObject | string;
  publikBaruHex: string;
  kidBaru: string;
  aadLama: string;
  aadBaru?: string;
}

const MS_PER_HARI = 24 * 60 * 60 * 1000;
const TUJUAN_SAH: ReadonlySet<TujuanKunci> = new Set([
  "enkripsi_x25519",
  "tanda_tangan_ed25519",
]);

function parseWaktuIso(waktu: Date | string, namaField: string): Date {
  const d = waktu instanceof Date ? new Date(waktu.getTime()) : new Date(waktu);
  if (Number.isNaN(d.getTime())) {
    throw new Error(`Timestamp ${namaField} tidak valid.`);
  }
  return d;
}

function validasiTujuan(tujuan: TujuanKunci): void {
  if (!TUJUAN_SAH.has(tujuan)) {
    throw new Error(`Tujuan kunci tidak dikenal: "${String(tujuan)}".`);
  }
}

function validasiPublikHex(publikHex: string): string {
  if (typeof publikHex !== "string") {
    throw new Error("Kunci publik wajib berupa string heksadesimal.");
  }
  const bersih = publikHex.trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(bersih)) {
    throw new Error(
      "Kunci publik tidak sah: wajib 64 karakter heksadesimal (32 byte)."
    );
  }
  if (/^0{64}$/.test(bersih)) {
    throw new Error("Kunci publik bernilai nol ditolak.");
  }
  return bersih;
}

/**
 * Membuat registri kunci publik kosong berversi.
 */
export function buatRegistriKosong(): RegistriKunci {
  return {
    versi: VERSI_REGISTRI_KUNCI,
    kunci: [],
  };
}

/**
 * Memvalidasi invarian wajib registri:
 * 1. Setiap `kid` bersifat unik.
 * 2. Maksimal tepat 1 kunci berstatus `"aktif"` untuk setiap `tujuan`.
 * 3. Kunci berstatus `"dicabut"` wajib memiliki `dicabutSejak` valid.
 */
export function validasiInvarianRegistri(registri: RegistriKunci): void {
  if (!registri || !Array.isArray(registri.kunci)) {
    throw new Error("Struktur registri kunci tidak valid.");
  }

  const daftarKid = new Set<string>();
  const hitungAktif: Record<TujuanKunci, number> = {
    enkripsi_x25519: 0,
    tanda_tangan_ed25519: 0,
  };

  for (const entri of registri.kunci) {
    validasiTujuan(entri.tujuan);
    if (!entri.kid || entri.kid.trim().length === 0) {
      throw new Error("Entri registri memiliki kid kosong.");
    }
    if (daftarKid.has(entri.kid)) {
      throw new Error(`Duplikasi kid ditemukan di registri: "${entri.kid}".`);
    }
    daftarKid.add(entri.kid);

    if (entri.status === "aktif") {
      hitungAktif[entri.tujuan] += 1;
      if (hitungAktif[entri.tujuan] > 1) {
        throw new Error(
          `Pelanggaran invarian registri: terdapat lebih dari 1 kunci aktif untuk tujuan "${entri.tujuan}".`
        );
      }
    }

    if (entri.status === "dicabut" && !entri.dicabutSejak) {
      throw new Error(
        `Entri kunci dicabut "${entri.kid}" wajib mencantumkan waktu dicabutSejak.`
      );
    }
  }
}

function buatKidBerikutnya(
  registri: RegistriKunci,
  tujuan: TujuanKunci,
  dibuatPada: Date
): string {
  const prefiks = tujuan === "enkripsi_x25519" ? "enc" : "sig";
  const tahun = dibuatPada.getUTCFullYear();
  const kidTerpakai = new Set(registri.kunci.map((k) => k.kid));

  let nomor = 1;
  while (true) {
    const kandidat = `${prefiks}-${tahun}-${String(nomor).padStart(2, "0")}`;
    if (!kidTerpakai.has(kandidat)) {
      return kandidat;
    }
    nomor += 1;
  }
}

/**
 * Mendaftarkan kunci publik baru sebagai `"aktif"` dan otomatis menonaktifkan
 * kunci `"aktif"` sebelumnya untuk `tujuan` yang sama (rotasi rutin).
 * Kunci lama tetap dipertahankan sebagai `"nonaktif"` agar arsip lama tetap dapat diverifikasi/dibuka.
 */
export function daftarKunciBaru(
  registri: RegistriKunci,
  tujuan: TujuanKunci,
  publikHex: string,
  dibuatPada: Date | string = new Date(),
  masaBerlakuHari: number = 365,
  kidKustom?: string
): { registri: RegistriKunci; entri: EntriKunciPublik } {
  validasiInvarianRegistri(registri);
  validasiTujuan(tujuan);

  const publikBersih = validasiPublikHex(publikHex);
  const waktuBuat = parseWaktuIso(dibuatPada, "dibuatPada");

  if (!Number.isFinite(masaBerlakuHari) || masaBerlakuHari <= 0) {
    throw new Error("Masa berlaku kunci (cryptoperiod) wajib lebih dari 0 hari.");
  }

  const kid =
    kidKustom !== undefined && kidKustom.trim().length > 0
      ? kidKustom.trim()
      : buatKidBerikutnya(registri, tujuan, waktuBuat);

  if (registri.kunci.some((k) => k.kid === kid)) {
    throw new Error(`Pengenal kunci (kid) "${kid}" sudah terdaftar di registri.`);
  }

  const waktuKedaluwarsa = new Date(
    waktuBuat.getTime() + Math.round(masaBerlakuHari * MS_PER_HARI)
  );

  // Kunci aktif sebelumnya untuk tujuan yang sama otomatis menjadi nonaktif (rotasi rutin)
  const daftarDiperbarui: EntriKunciPublik[] = registri.kunci.map((entri) => {
    if (entri.tujuan === tujuan && entri.status === "aktif") {
      return { ...entri, status: "nonaktif" };
    }
    return { ...entri };
  });

  const entriBaru: EntriKunciPublik = {
    kid,
    tujuan,
    publikHex: publikBersih,
    sidikJari: sidikJariKunciPublik(publikBersih),
    status: "aktif",
    dibuatPada: waktuBuat.toISOString(),
    kedaluwarsaPada: waktuKedaluwarsa.toISOString(),
  };

  daftarDiperbarui.push(entriBaru);

  const registriBaru: RegistriKunci = {
    versi: VERSI_REGISTRI_KUNCI,
    kunci: daftarDiperbarui,
  };

  validasiInvarianRegistri(registriBaru);
  return { registri: registriBaru, entri: entriBaru };
}

/**
 * Mengambil satu-satunya kunci berstatus `"aktif"` untuk `tujuan` yang belum melewati `kedaluwarsaPada`.
 * Bersifat gagal tertutup: melempar galat bila tidak ada kunci aktif atau sudah kedaluwarsa.
 */
export function ambilKunciAktif(
  registri: RegistriKunci,
  tujuan: TujuanKunci,
  waktuSekarang: Date | string = new Date()
): EntriKunciPublik {
  validasiInvarianRegistri(registri);
  validasiTujuan(tujuan);

  const sekarang = parseWaktuIso(waktuSekarang, "waktuSekarang");
  const kandidat = registri.kunci.find(
    (k) => k.tujuan === tujuan && k.status === "aktif"
  );

  if (!kandidat) {
    throw new Error(
      `Tidak ada kunci aktif yang tersedia untuk tujuan "${tujuan}".`
    );
  }

  const batas = parseWaktuIso(kandidat.kedaluwarsaPada, "kedaluwarsaPada");
  if (sekarang.getTime() >= batas.getTime()) {
    throw new Error(
      `Kunci aktif "${kandidat.kid}" telah melewati masa berlaku (${kandidat.kedaluwarsaPada}). Lakukan rotasi kunci.`
    );
  }

  return kandidat;
}

/**
 * Mencari kunci secara eksplisit berdasarkan `kid` dan `tujuan`.
 * Menolak `kid` tidak dikenal secara gagal tertutup (tidak pernah brute-force semua kunci).
 */
export function cariKunciByKid(
  registri: RegistriKunci,
  kid: string,
  tujuan: TujuanKunci
): EntriKunciPublik {
  validasiInvarianRegistri(registri);
  validasiTujuan(tujuan);

  if (typeof kid !== "string" || kid.trim().length === 0) {
    throw new Error("Pengenal kunci (kid) wajib diisi.");
  }

  const kidBersih = kid.trim();
  const ditemukan = registri.kunci.find(
    (k) => k.kid === kidBersih && k.tujuan === tujuan
  );

  if (!ditemukan) {
    throw new Error(
      `Kunci dengan kid "${kidBersih}" untuk tujuan "${tujuan}" tidak ditemukan di registri.`
    );
  }

  return ditemukan;
}

/**
 * Mencabut kunci karena dugaan/insiden kompromi.
 * Memindahkan status kunci ke `"dicabut"` dengan `dicabutSejak` (waktu dugaan kebocoran,
 * bukan sekadar waktu penemuan) dan alasan pencabutan yang terdokumentasi.
 */
export function cabutKunciKompromi(
  registri: RegistriKunci,
  kid: string,
  dicabutSejak: Date | string,
  alasan: string
): { registri: RegistriKunci; entriDicabut: EntriKunciPublik } {
  validasiInvarianRegistri(registri);

  if (typeof kid !== "string" || kid.trim().length === 0) {
    throw new Error("Pengenal kunci (kid) wajib diisi untuk pencabutan.");
  }
  if (typeof alasan !== "string" || alasan.trim().length === 0) {
    throw new Error("Alasan pencabutan kunci wajib diisi untuk jejak audit.");
  }

  const kidBersih = kid.trim();
  const waktuBocor = parseWaktuIso(dicabutSejak, "dicabutSejak");
  const indeks = registri.kunci.findIndex((k) => k.kid === kidBersih);

  if (indeks === -1) {
    throw new Error(
      `Pencabutan gagal: kunci dengan kid "${kidBersih}" tidak ditemukan di registri.`
    );
  }

  const entriDicabut: EntriKunciPublik = {
    ...registri.kunci[indeks],
    status: "dicabut",
    dicabutSejak: waktuBocor.toISOString(),
    alasanPencabutan: alasan.trim(),
  };

  const kunciBaru = registri.kunci.map((k, i) =>
    i === indeks ? entriDicabut : { ...k }
  );

  const registriBaru: RegistriKunci = {
    versi: VERSI_REGISTRI_KUNCI,
    kunci: kunciBaru,
  };

  validasiInvarianRegistri(registriBaru);
  return { registri: registriBaru, entriDicabut };
}

/**
 * Memverifikasi tanda tangan Ed25519 berdasarkan kebijakan siklus hidup kunci
 * dan **jam server saat penerimaan** (`waktuDiterimaServer`), bukan jam klien.
 */
export function verifikasiDenganKebijakanKunci({
  registri,
  kid,
  payloadKanonis,
  tandaTanganHex,
  waktuDiterimaServer,
}: ParameterVerifikasiKebijakan): HasilVerifikasiKebijakan {
  const kidAman = typeof kid === "string" ? kid.trim() : "";

  let waktuServer: Date;
  try {
    validasiInvarianRegistri(registri);
    waktuServer = parseWaktuIso(waktuDiterimaServer, "waktuDiterimaServer");
  } catch {
    return {
      status: "TIDAK_SAH",
      diterima: false,
      kid: kidAman,
      pesan: "Registri atau jam penerimaan server tidak valid.",
    };
  }

  // Pencarian eksplisit berdasarkan kid (tidak pernah mencoba brute-force semua kunci)
  let entri: EntriKunciPublik;
  try {
    entri = cariKunciByKid(registri, kidAman, "tanda_tangan_ed25519");
  } catch {
    return {
      status: "TIDAK_SAH",
      diterima: false,
      kid: kidAman,
      pesan: "Pengenal kunci (kid) tidak dikenal di registri.",
    };
  }

  // Verifikasi matematis Ed25519 secara gagal tertutup
  const validKripto = verifikasiEd25519(
    entri.publikHex,
    payloadKanonis,
    tandaTanganHex
  );
  if (!validKripto) {
    return {
      status: "TIDAK_SAH",
      diterima: false,
      kid: entri.kid,
      sidikJari: entri.sidikJari,
      pesan: "Tanda tangan digital Ed25519 tidak valid.",
    };
  }

  if (entri.status === "aktif") {
    return {
      status: "SAH",
      diterima: true,
      kid: entri.kid,
      sidikJari: entri.sidikJari,
      pesan: "Tanda tangan sah menggunakan kunci aktif.",
    };
  }

  if (entri.status === "nonaktif") {
    return {
      status: "SAH_ARSIP",
      diterima: true,
      kid: entri.kid,
      sidikJari: entri.sidikJari,
      pesan:
        "Tanda tangan sah untuk verifikasi arsip (kunci telah dirotasi/nonaktif; ditolak untuk penandatanganan baru).",
    };
  }

  // Status "dicabut": bandingkan jam penerimaan server terhadap jendela kompromi dicabutSejak
  if (!entri.dicabutSejak) {
    return {
      status: "MENCURIGAKAN_KOMPROMI",
      diterima: false,
      kid: entri.kid,
      sidikJari: entri.sidikJari,
      pesan:
        "Kunci dicabut tanpa catatan waktu kebocoran; ditolak secara gagal tertutup.",
    };
  }

  const waktuBocor = parseWaktuIso(entri.dicabutSejak, "dicabutSejak");
  if (waktuServer.getTime() >= waktuBocor.getTime()) {
    return {
      status: "MENCURIGAKAN_KOMPROMI",
      diterima: false,
      kid: entri.kid,
      sidikJari: entri.sidikJari,
      pesan: `Tanda tangan dibuat pada/setelah jendela kompromi kunci (${entri.dicabutSejak}); wajib ditolak/diaudit.`,
    };
  }

  return {
    status: "SAH_SEBELUM_KOMPROMI",
    diterima: true,
    kid: entri.kid,
    sidikJari: entri.sidikJari,
    pesan: `Tanda tangan sah secara historis karena diterima server sebelum waktu dugaan kompromi (${entri.dicabutSejak}).`,
  };
}

/**
 * Membuka paket laporan terenkripsi lama (dengan kunci privat nonaktif/dicabut)
 * dan membungkus ulang memakai kunci publik X25519 aktif terbaru (*re-wrap*).
 */
export function rotasiBungkusLaporan({
  paketLama,
  privatLama,
  publikBaruHex,
  kidBaru,
  aadLama,
  aadBaru,
}: ParameterRotasiBungkus): PaketHibrida {
  const plaintextPulih = bukaHibrida({
    privatPenerima: privatLama,
    paket: paketLama,
    aad: aadLama,
  });

  return bungkusHibrida({
    publikPenerimaHex: publikBaruHex,
    plaintext: plaintextPulih,
    aad: aadBaru ?? aadLama,
    kid: kidBaru,
  });
}

/**
 * Memuat kunci privat mentah (hex 64 karakter atau PEM) dari variabel lingkungan
 * di luar repositori secara gagal tertutup.
 */
export function muatKunciPrivatDariEnv(namaVarEnv: string): string {
  const nilai = process.env[namaVarEnv];
  if (!nilai || nilai.trim().length === 0) {
    throw new Error(
      `Kunci privat tidak tersedia di variabel lingkungan "${namaVarEnv}".`
    );
  }
  return nilai.trim();
}
