import {
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  sign,
  verify,
  type KeyObject,
} from "node:crypto";
import { computeFileDigest } from "./hashing";

/** Panjang kunci publik/benih privat Ed25519 (RFC 8032 / FIPS 186-5): 32 byte. */
export const PANJANG_KUNCI_ED25519_BYTE = 32;
/** Panjang tanda tangan digital Ed25519: 64 byte (128 karakter heksadesimal). */
export const PANJANG_TANDA_TANGAN_ED25519_BYTE = 64;

// Prefiks DER ASN.1 RFC 8410 untuk kunci Ed25519 (OID 1.3.101.112 = 2b 65 70)
const ED25519_SPKI_PREFIX = Buffer.from("302a300506032b6570032100", "hex");
const ED25519_PKCS8_PREFIX = Buffer.from(
  "302e020100300506032b657004220420",
  "hex"
);

export interface PasanganKunciEd25519 {
  /** Kunci publik mentah 32 byte dalam heksadesimal (64 karakter). */
  publikHex: string;
  /** Kunci publik mentah 32 byte dalam base64url. */
  publikBase64Url: string;
  /** Benih kunci privat mentah 32 byte dalam heksadesimal (64 karakter). */
  privatHex: string;
  /** Sidik jari SHA-256 kunci publik yang terformat (grup 4 karakter hex). */
  sidikJari: string;
  /** Objek kunci publik bawaan node:crypto. */
  publicKey: KeyObject;
  /** Objek kunci privat bawaan node:crypto. */
  privateKey: KeyObject;
}

function adalahSemuaNol(buf: Buffer): boolean {
  for (let i = 0; i < buf.length; i += 1) {
    if (buf[i] !== 0) return false;
  }
  return true;
}

function ekstrakPublikMentahEd25519(publicKey: KeyObject): Buffer {
  const der = publicKey.export({ format: "der", type: "spki" });
  if (
    der.length !== ED25519_SPKI_PREFIX.length + PANJANG_KUNCI_ED25519_BYTE ||
    !der.subarray(0, ED25519_SPKI_PREFIX.length).equals(ED25519_SPKI_PREFIX)
  ) {
    throw new Error("Kunci publik bukan format Ed25519 SPKI yang sah.");
  }
  return Buffer.from(der.subarray(ED25519_SPKI_PREFIX.length));
}

function ekstrakPrivatMentahEd25519(privateKey: KeyObject): Buffer {
  const der = privateKey.export({ format: "der", type: "pkcs8" });
  if (
    der.length !== ED25519_PKCS8_PREFIX.length + PANJANG_KUNCI_ED25519_BYTE ||
    !der.subarray(0, ED25519_PKCS8_PREFIX.length).equals(ED25519_PKCS8_PREFIX)
  ) {
    throw new Error("Kunci privat bukan format Ed25519 PKCS#8 yang sah.");
  }
  return Buffer.from(der.subarray(ED25519_PKCS8_PREFIX.length));
}

function parseKunciPrivatEd25519(privatKey: KeyObject | string): KeyObject {
  if (typeof privatKey === "string") {
    const bersih = privatKey.trim();
    if (bersih.startsWith("-----BEGIN")) {
      const keyObj = createPrivateKey(bersih);
      if (keyObj.asymmetricKeyType !== "ed25519") {
        throw new Error("Kunci privat PEM bukan algoritma Ed25519.");
      }
      return keyObj;
    }
    if (!/^[0-9a-fA-F]{64}$/.test(bersih)) {
      throw new Error(
        "Format kunci privat Ed25519 tidak sah: wajib KeyObject, PEM, atau 64 karakter heksadesimal."
      );
    }
    const raw = Buffer.from(bersih, "hex");
    return createPrivateKey({
      key: Buffer.concat([ED25519_PKCS8_PREFIX, raw]),
      format: "der",
      type: "pkcs8",
    });
  }

  if (
    !privatKey ||
    typeof privatKey !== "object" ||
    privatKey.type !== "private" ||
    privatKey.asymmetricKeyType !== "ed25519"
  ) {
    throw new Error("Objek kunci privat Ed25519 tidak sah.");
  }
  return privatKey;
}

function normalisasiPayloadBuffer(payload: Buffer | Uint8Array | string): Buffer {
  if (typeof payload === "string") {
    return Buffer.from(payload, "utf8");
  }
  if (payload instanceof Uint8Array) {
    return Buffer.from(payload);
  }
  throw new Error("Tipe payload tanda tangan tidak didukung.");
}

function kanonisasiNilai(nilai: unknown): string {
  if (nilai === null) return "null";

  if (typeof nilai === "boolean") {
    return nilai ? "true" : "false";
  }

  if (typeof nilai === "number") {
    if (!Number.isFinite(nilai)) {
      throw new Error("Nilai angka tidak terhingga (NaN/Infinity) tidak dapat dikanonisasi.");
    }
    return JSON.stringify(Object.is(nilai, -0) ? 0 : nilai);
  }

  if (typeof nilai === "string") {
    return JSON.stringify(nilai.normalize("NFC"));
  }

  if (nilai instanceof Date) {
    if (Number.isNaN(nilai.getTime())) {
      throw new Error("Objek Date tidak valid untuk kanonisasi.");
    }
    return JSON.stringify(nilai.toISOString());
  }

  if (Array.isArray(nilai)) {
    const elemen = nilai.map((item) =>
      item === undefined ? "null" : kanonisasiNilai(item)
    );
    return `[${elemen.join(",")}]`;
  }

  if (typeof nilai === "object") {
    const catatan = nilai as Record<string, unknown>;
    const kunciTerurut = Object.keys(catatan)
      .filter((k) => catatan[k] !== undefined)
      .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

    const pasangan = kunciTerurut.map(
      (k) => `${JSON.stringify(k.normalize("NFC"))}:${kanonisasiNilai(catatan[k])}`
    );
    return `{${pasangan.join(",")}}`;
  }

  throw new Error(
    `Tipe data "${typeof nilai}" tidak didukung untuk kanonisasi payload tanda tangan.`
  );
}

/**
 * Membangkitkan pasangan kunci Ed25519 (RFC 8032 / FIPS 186-5) menggunakan CSPRNG bawaan node:crypto.
 */
export function bangkitkanPasanganEd25519(): PasanganKunciEd25519 {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const publikRaw = ekstrakPublikMentahEd25519(publicKey);
  const privatRaw = ekstrakPrivatMentahEd25519(privateKey);
  const publikHex = publikRaw.toString("hex");

  return {
    publikHex,
    publikBase64Url: publikRaw.toString("base64url"),
    privatHex: privatRaw.toString("hex"),
    sidikJari: sidikJariKunciPublik(publikHex),
    publicKey,
    privateKey,
  };
}

/**
 * Menghitung sidik jari SHA-256 atas kunci publik mentah 32-byte (Ed25519 atau X25519)
 * dalam format grup 4 karakter heksadesimal huruf besar (contoh: ABCD:EF01:...)
 * agar mudah diverifikasi secara visual oleh manusia maupun registri kunci.
 */
export function sidikJariKunciPublik(publikHex: string): string {
  if (typeof publikHex !== "string") {
    throw new Error("Kunci publik untuk sidik jari wajib berupa string heksadesimal.");
  }
  const bersih = publikHex.trim();
  if (!/^[0-9a-fA-F]{64}$/.test(bersih)) {
    throw new Error(
      "Kunci publik tidak sah: wajib 64 karakter heksadesimal (32 byte)."
    );
  }
  const digestHex = computeFileDigest(Buffer.from(bersih, "hex")).toUpperCase();
  const grup = digestHex.match(/.{1,4}/g);
  return grup ? grup.join(":") : digestHex;
}

/**
 * Menserialisasi data payload menjadi byte UTF-8 kanonis yang deterministik:
 * - Seluruh kunci objek diurutkan leksikografis (termasuk objek bersarang).
 * - String dinormalisasi ke Unicode NFC.
 * - Date diserialisasi ke ISO-8601 UTC.
 * - Field bernilai undefined diabaikan.
 */
export function kanonisasiPayloadTandaTangan(data: unknown): Buffer {
  if (data === undefined) {
    throw new Error("Data payload kanonisasi tidak boleh undefined.");
  }
  const jsonKanonis = kanonisasiNilai(data);
  return Buffer.from(jsonKanonis, "utf8");
}

/**
 * Menandatangani payload kanonis menggunakan Ed25519 (RFC 8032).
 * Mengembalikan tanda tangan 64 byte dalam bentuk string heksadesimal (128 karakter).
 */
export function tandatanganiEd25519(
  privatKey: KeyObject | string,
  payloadKanonis: Buffer | Uint8Array | string
): string {
  const kunciPrivatObj = parseKunciPrivatEd25519(privatKey);
  const dataBuf = normalisasiPayloadBuffer(payloadKanonis);

  // Untuk Ed25519 pada node:crypto, parameter digest algorithm wajib null
  const sig = sign(null, dataBuf, kunciPrivatObj);
  if (sig.length !== PANJANG_TANDA_TANGAN_ED25519_BYTE) {
    throw new Error("Panjang tanda tangan Ed25519 tidak sesuai standar 64 byte.");
  }
  return sig.toString("hex");
}

/**
 * Memverifikasi tanda tangan Ed25519 secara gagal tertutup (fail-closed).
 * Seluruh kesalahan parsing, hex cacat, panjang tidak valid, atau kunci publik salah
 * akan ditangkap dan langsung mengembalikan `false`.
 */
export function verifikasiEd25519(
  publikHex: string,
  payloadKanonis: Buffer | Uint8Array | string,
  tandaTanganHex: string
): boolean {
  try {
    if (typeof publikHex !== "string" || typeof tandaTanganHex !== "string") {
      return false;
    }

    const pubBersih = publikHex.trim();
    const sigBersih = tandaTanganHex.trim();

    if (!/^[0-9a-fA-F]{64}$/.test(pubBersih)) {
      return false;
    }
    if (!/^[0-9a-fA-F]{128}$/.test(sigBersih)) {
      return false;
    }

    const pubRaw = Buffer.from(pubBersih, "hex");
    if (adalahSemuaNol(pubRaw)) {
      return false;
    }

    const dataBuf = normalisasiPayloadBuffer(payloadKanonis);
    const sigBuf = Buffer.from(sigBersih, "hex");

    const kunciPublikObj = createPublicKey({
      key: Buffer.concat([ED25519_SPKI_PREFIX, pubRaw]),
      format: "der",
      type: "spki",
    });

    return verify(null, dataBuf, kunciPublikObj, sigBuf);
  } catch {
    return false;
  }
}
