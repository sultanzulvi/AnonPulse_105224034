import {
  createPrivateKey,
  createPublicKey,
  diffieHellman,
  generateKeyPairSync,
  hkdfSync,
  type KeyObject,
} from "node:crypto";
import { dekripsiAEAD, enkripsiAEAD } from "./aead";
import { validasiAAD } from "./masukan";

/** Versi protokol enkripsi hibrida AnonPulse v0.3 (KEM X25519 + HKDF-SHA256 + AES-256-GCM). */
export const VERSI_HIBRIDA = "anonpulse-v0.3-hibrida" as const;

/** Panjang kunci publik/privat mentah X25519 (RFC 7748): 32 byte (256 bit). */
export const PANJANG_KUNCI_X25519_BYTE = 32;
/** Panjang nonce AES-256-GCM (NIST SP 800-38D): 12 byte (96 bit). */
export const PANJANG_NONCE_BYTE = 12;
/** Panjang authentication tag AES-256-GCM: 16 byte (128 bit). */
export const PANJANG_TAG_BYTE = 16;
/** Overhead paket hibrida tetap: epk (32B) + nonce (12B) + authTag (16B) = 60 byte. */
export const OVERHEAD_PAKET_HIBRIDA_BYTE =
  PANJANG_KUNCI_X25519_BYTE + PANJANG_NONCE_BYTE + PANJANG_TAG_BYTE;

// Prefiks DER ASN.1 RFC 8410 untuk kunci X25519 (OID 1.3.101.110 = 2b 65 6e)
const X25519_SPKI_PREFIX = Buffer.from("302a300506032b656e032100", "hex");
const X25519_PKCS8_PREFIX = Buffer.from(
  "302e020100300506032b656e04220420",
  "hex"
);

export interface PasanganKunciX25519 {
  /** Kunci publik mentah 32 byte dalam heksadesimal (64 karakter). */
  publikHex: string;
  /** Kunci publik mentah 32 byte dalam base64url. */
  publikBase64Url: string;
  /** Kunci privat mentah 32 byte dalam heksadesimal (64 karakter). */
  privatHex: string;
  /** Objek kunci publik bawaan node:crypto. */
  publicKey: KeyObject;
  /** Objek kunci privat bawaan node:crypto. */
  privateKey: KeyObject;
}

export interface PaketHibrida {
  /** Identitas versi skema enkripsi hibrida. */
  versi: typeof VERSI_HIBRIDA;
  /** Pengenal kunci penerima (Key ID) untuk mendukung rotasi & pencabutan kunci. */
  kid: string;
  /**
   * Paket terstruktur dalam heksadesimal:
   * epk (32 B) || nonce (12 B) || authTag (16 B) || ciphertext (>= 1 B).
   * Total overhead tetap = 60 byte (120 karakter heksadesimal).
   */
  payloadHex: string;
}

export interface ParameterBungkusHibrida {
  publikPenerimaHex: string;
  plaintext: string;
  aad: string;
  kid: string;
}

export interface ParameterBukaHibrida {
  privatPenerima: KeyObject | string;
  paket: PaketHibrida;
  aad: string;
}

function adalahSemuaNol(buf: Buffer): boolean {
  for (let i = 0; i < buf.length; i += 1) {
    if (buf[i] !== 0) return false;
  }
  return true;
}

function ekstrakPublikMentahX25519(publicKey: KeyObject): Buffer {
  const der = publicKey.export({ format: "der", type: "spki" });
  if (
    der.length !== X25519_SPKI_PREFIX.length + PANJANG_KUNCI_X25519_BYTE ||
    !der.subarray(0, X25519_SPKI_PREFIX.length).equals(X25519_SPKI_PREFIX)
  ) {
    throw new Error("Kunci publik bukan format X25519 SPKI yang sah.");
  }
  return Buffer.from(der.subarray(X25519_SPKI_PREFIX.length));
}

function ekstrakPrivatMentahX25519(privateKey: KeyObject): Buffer {
  const der = privateKey.export({ format: "der", type: "pkcs8" });
  if (
    der.length !== X25519_PKCS8_PREFIX.length + PANJANG_KUNCI_X25519_BYTE ||
    !der.subarray(0, X25519_PKCS8_PREFIX.length).equals(X25519_PKCS8_PREFIX)
  ) {
    throw new Error("Kunci privat bukan format X25519 PKCS#8 yang sah.");
  }
  return Buffer.from(der.subarray(X25519_PKCS8_PREFIX.length));
}

function parseKunciPublikX25519DariHex(publikHex: string): {
  raw: Buffer;
  keyObject: KeyObject;
} {
  if (typeof publikHex !== "string") {
    throw new Error("Kunci publik X25519 wajib berupa string heksadesimal.");
  }
  const bersih = publikHex.trim();
  if (!/^[0-9a-fA-F]{64}$/.test(bersih)) {
    throw new Error(
      "Format kunci publik X25519 tidak sah: wajib 64 karakter heksadesimal (32 byte)."
    );
  }
  const raw = Buffer.from(bersih, "hex");
  if (adalahSemuaNol(raw)) {
    throw new Error(
      "Kunci publik X25519 tidak sah: titik bernilai nol ditolak."
    );
  }
  const keyObject = createPublicKey({
    key: Buffer.concat([X25519_SPKI_PREFIX, raw]),
    format: "der",
    type: "spki",
  });
  return { raw, keyObject };
}

function parseKunciPrivatX25519(privat: KeyObject | string): KeyObject {
  if (typeof privat === "string") {
    const bersih = privat.trim();
    if (bersih.startsWith("-----BEGIN")) {
      const keyObj = createPrivateKey(bersih);
      if (keyObj.asymmetricKeyType !== "x25519") {
        throw new Error("Kunci privat PEM bukan algoritma X25519.");
      }
      return keyObj;
    }
    if (!/^[0-9a-fA-F]{64}$/.test(bersih)) {
      throw new Error(
        "Format kunci privat X25519 tidak sah: wajib KeyObject, PEM, atau 64 karakter heksadesimal."
      );
    }
    const raw = Buffer.from(bersih, "hex");
    if (adalahSemuaNol(raw)) {
      throw new Error("Kunci privat X25519 tidak boleh bernilai nol.");
    }
    return createPrivateKey({
      key: Buffer.concat([X25519_PKCS8_PREFIX, raw]),
      format: "der",
      type: "pkcs8",
    });
  }

  if (
    !privat ||
    typeof privat !== "object" ||
    privat.type !== "private" ||
    privat.asymmetricKeyType !== "x25519"
  ) {
    throw new Error("Objek kunci privat X25519 tidak sah.");
  }
  return privat;
}

function validasiKid(kid: unknown): string {
  if (typeof kid !== "string" || kid.trim().length === 0) {
    throw new Error("Pengenal kunci (kid) tidak boleh kosong.");
  }
  return kid.trim();
}

function bangunInfoHkdfHibrida(
  kid: string,
  epkRaw: Buffer,
  pkPenerimaRaw: Buffer
): Buffer {
  return Buffer.concat([
    Buffer.from(`${VERSI_HIBRIDA}|${kid}|`, "utf8"),
    epkRaw,
    pkPenerimaRaw,
  ]);
}

function bangunAadHibrida(kid: string, aadKonteks: string): string {
  return `${VERSI_HIBRIDA}|${kid}|${aadKonteks}`;
}

/**
 * Membangkitkan pasangan kunci X25519 (RFC 7748) baru menggunakan CSPRNG bawaan node:crypto.
 */
export function bangkitkanPasanganX25519(): PasanganKunciX25519 {
  const { publicKey, privateKey } = generateKeyPairSync("x25519");
  const publikRaw = ekstrakPublikMentahX25519(publicKey);
  const privatRaw = ekstrakPrivatMentahX25519(privateKey);

  return {
    publikHex: publikRaw.toString("hex"),
    publikBase64Url: publikRaw.toString("base64url"),
    privatHex: privatRaw.toString("hex"),
    publicKey,
    privateKey,
  };
}

/**
 * Membungkus pesan menggunakan enkripsi hibrida pola KEM/HPKE:
 * 1. Membangkitkan pasangan kunci X25519 sementara (ephemeral) baru pada SETIAP panggilan.
 * 2. Menghitung rahasia bersama ECDH terhadap kunci publik penerima (tolak hasil all-zero).
 * 3. Menurunkan kunci AES-256 (32 byte) via HKDF-SHA256 mengikat versi, kid, epk, dan pkPenerima.
 * 4. Mengenkripsi plaintext dengan AES-256-GCM (nonce 12B acak + tag 16B + AAD eksplisit).
 * 5. Mengemas payload deterministik: epk (32B) || nonce (12B) || authTag (16B) || ciphertext.
 */
export function bungkusHibrida({
  publikPenerimaHex,
  plaintext,
  aad,
  kid,
}: ParameterBungkusHibrida): PaketHibrida {
  const kidBersih = validasiKid(kid);
  const aadValid = validasiAAD(aad);

  if (typeof plaintext !== "string" || plaintext.length === 0) {
    throw new Error("Teks plaintext untuk enkripsi hibrida tidak boleh kosong.");
  }

  const { raw: pkPenerimaRaw, keyObject: pkPenerimaObj } =
    parseKunciPublikX25519DariHex(publikPenerimaHex);

  // Kunci X25519 sementara (ephemeral) baru untuk setiap enkripsi
  const efemeral = generateKeyPairSync("x25519");
  const epkRaw = ekstrakPublikMentahX25519(efemeral.publicKey);

  let rahasiaBersama: Buffer | null = null;
  let kunciSesi: Buffer | null = null;

  try {
    rahasiaBersama = diffieHellman({
      privateKey: efemeral.privateKey,
      publicKey: pkPenerimaObj,
    });

    // RFC 7748 §6.1: tolak rahasia bersama bernilai nol (low-order point)
    if (adalahSemuaNol(rahasiaBersama)) {
      throw new Error(
        "Pertukaran kunci X25519 gagal: rahasia bersama tidak sah."
      );
    }

    const info = bangunInfoHkdfHibrida(kidBersih, epkRaw, pkPenerimaRaw);
    kunciSesi = Buffer.from(
      hkdfSync("sha256", rahasiaBersama, Buffer.alloc(0), info, 32)
    );

    const aadLengkap = bangunAadHibrida(kidBersih, aadValid);
    const hasilAead = enkripsiAEAD(plaintext, kunciSesi, aadLengkap);

    const nonceBuf = Buffer.from(hasilAead.iv, "hex");
    const tagBuf = Buffer.from(hasilAead.authTag, "hex");
    const ctBuf = Buffer.from(hasilAead.ciphertext, "hex");

    const paketBuf = Buffer.concat([epkRaw, nonceBuf, tagBuf, ctBuf]);

    return {
      versi: VERSI_HIBRIDA,
      kid: kidBersih,
      payloadHex: paketBuf.toString("hex"),
    };
  } finally {
    rahasiaBersama?.fill(0);
    kunciSesi?.fill(0);
  }
}

/**
 * Membuka paket enkripsi hibrida menggunakan kunci privat X25519 penerima.
 * Bersifat gagal tertutup (fail-closed): memvalidasi versi, panjang minimum paket (> 60 B),
 * epk bukan nol, rahasia bersama bukan nol, serta tag & AAD AES-256-GCM.
 */
export function bukaHibrida({
  privatPenerima,
  paket,
  aad,
}: ParameterBukaHibrida): string {
  if (!paket || typeof paket !== "object") {
    throw new Error("Dekripsi hibrida gagal: struktur paket tidak sah.");
  }

  if (paket.versi !== VERSI_HIBRIDA) {
    throw new Error("Dekripsi hibrida gagal: versi paket tidak didukung.");
  }

  const kidBersih = validasiKid(paket.kid);
  const aadValid = validasiAAD(aad);

  if (
    typeof paket.payloadHex !== "string" ||
    paket.payloadHex.length % 2 !== 0 ||
    !/^[0-9a-fA-F]+$/.test(paket.payloadHex)
  ) {
    throw new Error("Dekripsi hibrida gagal: format payload heksadesimal tidak sah.");
  }

  const payloadBuf = Buffer.from(paket.payloadHex, "hex");
  if (payloadBuf.length < OVERHEAD_PAKET_HIBRIDA_BYTE + 1) {
    throw new Error(
      `Dekripsi hibrida gagal: panjang paket kurang dari batas minimum (${OVERHEAD_PAKET_HIBRIDA_BYTE + 1} byte).`
    );
  }

  const epkRaw = payloadBuf.subarray(0, PANJANG_KUNCI_X25519_BYTE);
  if (adalahSemuaNol(epkRaw)) {
    throw new Error(
      "Dekripsi hibrida gagal: kunci publik sementara (epk) tidak sah."
    );
  }

  const nonceBuf = payloadBuf.subarray(
    PANJANG_KUNCI_X25519_BYTE,
    PANJANG_KUNCI_X25519_BYTE + PANJANG_NONCE_BYTE
  );
  const tagBuf = payloadBuf.subarray(
    PANJANG_KUNCI_X25519_BYTE + PANJANG_NONCE_BYTE,
    OVERHEAD_PAKET_HIBRIDA_BYTE
  );
  const ctBuf = payloadBuf.subarray(OVERHEAD_PAKET_HIBRIDA_BYTE);

  let rahasiaBersama: Buffer | null = null;
  let kunciSesi: Buffer | null = null;

  try {
    const kunciPrivatObj = parseKunciPrivatX25519(privatPenerima);
    const pkPenerimaObj = createPublicKey(kunciPrivatObj);
    const pkPenerimaRaw = ekstrakPublikMentahX25519(pkPenerimaObj);

    const epkObj = createPublicKey({
      key: Buffer.concat([X25519_SPKI_PREFIX, epkRaw]),
      format: "der",
      type: "spki",
    });

    rahasiaBersama = diffieHellman({
      privateKey: kunciPrivatObj,
      publicKey: epkObj,
    });

    if (adalahSemuaNol(rahasiaBersama)) {
      throw new Error("Rahasia bersama X25519 bernilai nol.");
    }

    const info = bangunInfoHkdfHibrida(kidBersih, epkRaw, pkPenerimaRaw);
    kunciSesi = Buffer.from(
      hkdfSync("sha256", rahasiaBersama, Buffer.alloc(0), info, 32)
    );

    const aadLengkap = bangunAadHibrida(kidBersih, aadValid);

    return dekripsiAEAD(
      {
        ciphertext: ctBuf.toString("hex"),
        iv: nonceBuf.toString("hex"),
        authTag: tagBuf.toString("hex"),
      },
      kunciSesi,
      aadLengkap
    );
  } catch {
    // Gagal tertutup: jangan membocorkan kunci privat, detail internal, atau plaintext parsial
    throw new Error(
      "Dekripsi hibrida gagal: paket tidak autentik, AAD tidak cocok, atau kunci penerima salah."
    );
  } finally {
    rahasiaBersama?.fill(0);
    kunciSesi?.fill(0);
  }
}
