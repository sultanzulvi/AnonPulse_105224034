import "server-only";

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { createPrivateKey, createPublicKey } from "node:crypto";
import { bangkitkanPasanganX25519 } from "./hibrida";
import { bangkitkanPasanganEd25519 } from "./tanda-tangan";
import {
  ambilKunciAktif,
  buatRegistriKosong,
  daftarKunciBaru,
  validasiInvarianRegistri,
  type RegistriKunci,
} from "./manajemen-kunci";

/**
 * Penyedia konteks kunci runtime sisi server untuk aplikasi Next.js.
 * Prioritas pemuatan (semua kunci privat berada DI LUAR repositori):
 *   1. Berkas lokal `.keys/registri-publik.json` + `.keys/<kid>.key` (hasil `scripts/kelola-kunci.ts init`).
 *   2. Variabel lingkungan `ANONPULSE_X25519_PRIV_HEX` & `ANONPULSE_ED25519_PRIV_HEX` (di `.env.local`).
 *   3. Fallback kunci sintetis sementara di memori proses (hanya agar dev/test berjalan tanpa hardcode rahasia).
 *
 * Kunci privat TIDAK PERNAH dicetak ke log atau dikembalikan ke klien.
 */
interface KonteksKunciRuntime {
  registri: RegistriKunci;
  ambilKunciPrivat: (kid: string) => string | undefined;
}

const DIR_KUNCI = path.resolve(process.cwd(), ".keys");
const PATH_REGISTRI = path.join(DIR_KUNCI, "registri-publik.json");

const X25519_PKCS8_PREFIX = Buffer.from(
  "302e020100300506032b656e04220420",
  "hex"
);
const ED25519_PKCS8_PREFIX = Buffer.from(
  "302e020100300506032b657004220420",
  "hex"
);
const SPKI_HEADER_LEN = 12;

declare global {
  var __anonpulseKunciMemori:
    | {
        registri: RegistriKunci;
        privatMap: Map<string, string>;
      }
    | undefined;
}

function turunkanPublikHexDariPrivatHex(
  privatHex: string,
  jenis: "x25519" | "ed25519"
): string {
  const prefiks = jenis === "x25519" ? X25519_PKCS8_PREFIX : ED25519_PKCS8_PREFIX;
  const raw = Buffer.from(privatHex.trim(), "hex");
  const privObj = createPrivateKey({
    key: Buffer.concat([prefiks, raw]),
    format: "der",
    type: "pkcs8",
  });
  const pubDer = createPublicKey(privObj).export({ format: "der", type: "spki" });
  return Buffer.from(pubDer.subarray(SPKI_HEADER_LEN)).toString("hex");
}

function bacaPrivatDariBerkas(kid: string): string | undefined {
  const aman = kid.replace(/[^a-zA-Z0-9_-]/g, "_");
  const pathBerkas = path.join(DIR_KUNCI, `${aman}.key`);
  if (!existsSync(pathBerkas)) return undefined;
  const isi = readFileSync(pathBerkas, "utf8").trim();
  return isi.length > 0 ? isi : undefined;
}

function inisialisasiMemoriSementara(): KonteksKunciRuntime {
  if (!globalThis.__anonpulseKunciMemori) {
    let registri = buatRegistriKosong();
    const privatMap = new Map<string, string>();
    const sekarang = new Date();

    const envEnc = process.env.ANONPULSE_X25519_PRIV_HEX?.trim();
    const envSig = process.env.ANONPULSE_ED25519_PRIV_HEX?.trim();

    if (envEnc && /^[0-9a-fA-F]{64}$/.test(envEnc)) {
      const pubEnc = turunkanPublikHexDariPrivatHex(envEnc, "x25519");
      const rEnc = daftarKunciBaru(registri, "enkripsi_x25519", pubEnc, sekarang, 365);
      registri = rEnc.registri;
      privatMap.set(rEnc.entri.kid, envEnc);
    } else {
      const x25519 = bangkitkanPasanganX25519();
      const rEnc = daftarKunciBaru(
        registri,
        "enkripsi_x25519",
        x25519.publikHex,
        sekarang,
        365
      );
      registri = rEnc.registri;
      privatMap.set(rEnc.entri.kid, x25519.privatHex);
    }

    if (envSig && /^[0-9a-fA-F]{64}$/.test(envSig)) {
      const pubSig = turunkanPublikHexDariPrivatHex(envSig, "ed25519");
      const rSig = daftarKunciBaru(
        registri,
        "tanda_tangan_ed25519",
        pubSig,
        sekarang,
        365
      );
      registri = rSig.registri;
      privatMap.set(rSig.entri.kid, envSig);
    } else {
      const ed25519 = bangkitkanPasanganEd25519();
      const rSig = daftarKunciBaru(
        registri,
        "tanda_tangan_ed25519",
        ed25519.publikHex,
        sekarang,
        365
      );
      registri = rSig.registri;
      privatMap.set(rSig.entri.kid, ed25519.privatHex);
    }

    globalThis.__anonpulseKunciMemori = { registri, privatMap };
  }

  const mem = globalThis.__anonpulseKunciMemori;
  return {
    registri: mem.registri,
    ambilKunciPrivat: (kid: string) => mem.privatMap.get(kid),
  };
}

/**
 * Memuat registri publik dan penyedia kunci privat aktif untuk runtime server Next.js.
 */
export function muatKonteksKunciServer(): KonteksKunciRuntime {
  if (existsSync(PATH_REGISTRI)) {
    const mentah = readFileSync(PATH_REGISTRI, "utf8");
    const registri = JSON.parse(mentah) as RegistriKunci;
    validasiInvarianRegistri(registri);
    return {
      registri,
      ambilKunciPrivat: (kid: string) => bacaPrivatDariBerkas(kid),
    };
  }
  return inisialisasiMemoriSementara();
}

/**
 * Mengambil pasangan registri dan kunci privat Ed25519 aktif untuk penandatanganan server.
 */
export function ambilKonteksPenandaTanganAktif(): {
  registri: RegistriKunci;
  kunciPrivatSigAktif: string;
  kidSig: string;
} {
  const konteks = muatKonteksKunciServer();
  const entriAktif = ambilKunciAktif(konteks.registri, "tanda_tangan_ed25519");
  const privat = konteks.ambilKunciPrivat(entriAktif.kid);
  if (!privat) {
    throw new Error(
      `Kunci privat Ed25519 untuk kid "${entriAktif.kid}" tidak ditemukan di luar repositori.`
    );
  }
  return {
    registri: konteks.registri,
    kunciPrivatSigAktif: privat,
    kidSig: entriAktif.kid,
  };
}
