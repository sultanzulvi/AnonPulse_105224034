/**
 * Skrip Pengukuran Empiris Tugas 3 Kriptografi (untuk bukti data nyata di KEPUTUSAN.md)
 *
 * Mengukur secara langsung pada runtime Node.js lokal:
 * 1. Overhead byte paket hibrida X25519+HKDF+AES-256-GCM vs alternatif RSA-3072 OAEP+AES-256-GCM.
 * 2. Ukuran kunci publik & tanda tangan Ed25519 vs alternatif RSA-3072 PSS.
 * 3. Waktu rata-rata (ms) per operasi: bungkus, buka, tandatangani, verifikasi, dan rotasi/re-wrap.
 *
 * Jalankan: npx tsx scripts/ukur-tugas3.ts
 */

import {
  constants,
  createCipheriv,
  createDecipheriv,
  generateKeyPairSync,
  privateDecrypt,
  publicEncrypt,
  randomBytes,
  sign,
  verify,
} from "node:crypto";
import { performance } from "node:perf_hooks";
import {
  OVERHEAD_PAKET_HIBRIDA_BYTE,
  bangkitkanPasanganX25519,
  bukaHibrida,
  bungkusHibrida,
} from "../src/lib/crypto/hibrida";
import {
  bangkitkanPasanganEd25519,
  kanonisasiPayloadTandaTangan,
  tandatanganiEd25519,
  verifikasiEd25519,
} from "../src/lib/crypto/tanda-tangan";
import { rotasiBungkusLaporan } from "../src/lib/crypto/manajemen-kunci";

const ITERASI = 200;
const ITERASI_RSA = 30;
const PLAINTEXT_CONTOH =
  "Kronologi insiden sintetis: pada tanggal 15 Desember 2026 pukul 13.30 WIB terjadi intimidasi akademik di ruang laboratorium komputer lantai 3 gedung utama kampus.";
const AAD_CONTOH = "ANON-1052-2403";

function rataMs(fn: () => void, jumlah: number): number {
  // Pemanasan JIT
  for (let i = 0; i < 5; i += 1) fn();
  const mulai = performance.now();
  for (let i = 0; i < jumlah; i += 1) fn();
  const selesai = performance.now();
  return (selesai - mulai) / jumlah;
}

// 1. Pasangan kunci X25519 + Ed25519 (pilihan AnonPulse v0.3)
const x1 = bangkitkanPasanganX25519();
const x2 = bangkitkanPasanganX25519();
const ed = bangkitkanPasanganEd25519();

// 2. Pasangan kunci pembanding RSA-3072 (alternatif B2 KEPUTUSAN.md)
const rsaPair = generateKeyPairSync("rsa", { modulusLength: 3072 });

// --- Pengukuran Ukuran & Overhead ---
const paketX25519 = bungkusHibrida({
  publikPenerimaHex: x1.publikHex,
  plaintext: PLAINTEXT_CONTOH,
  aad: AAD_CONTOH,
  kid: "enc-2026-01",
});
const ptBytes = Buffer.byteLength(PLAINTEXT_CONTOH, "utf8");
const x25519TotalBytes = Buffer.from(paketX25519.payloadHex, "hex").length;
const x25519OverheadBytes = x25519TotalBytes - ptBytes;

// Pembanding RSA-3072 OAEP + AES-256-GCM (384B wrapped key + 12B nonce + 16B tag = 412B overhead)
function bungkusRsa3072(): { wrappedKey: Buffer; iv: Buffer; tag: Buffer; ct: Buffer } {
  const dek = randomBytes(32);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", dek, iv);
  cipher.setAAD(Buffer.from(AAD_CONTOH, "utf8"));
  const ct = Buffer.concat([cipher.update(PLAINTEXT_CONTOH, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  const wrappedKey = publicEncrypt(
    { key: rsaPair.publicKey, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" },
    dek
  );
  return { wrappedKey, iv, tag, ct };
}

function bukaRsa3072(p: { wrappedKey: Buffer; iv: Buffer; tag: Buffer; ct: Buffer }): string {
  const dek = privateDecrypt(
    { key: rsaPair.privateKey, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" },
    p.wrappedKey
  );
  const decipher = createDecipheriv("aes-256-gcm", dek, p.iv);
  decipher.setAuthTag(p.tag);
  decipher.setAAD(Buffer.from(AAD_CONTOH, "utf8"));
  return Buffer.concat([decipher.update(p.ct), decipher.final()]).toString("utf8");
}

const paketRsa = bungkusRsa3072();
const rsaOverheadBytes =
  paketRsa.wrappedKey.length + paketRsa.iv.length + paketRsa.tag.length;

const payloadKanonis = kanonisasiPayloadTandaTangan({
  jenis: "tindak_lanjut",
  laporanId: 1,
  kodeLaporan: AAD_CONTOH,
  petugas: "Satgas PPKP",
  tahap: 2,
  catatan: "Investigasi sedang berlangsung.",
  waktuDiterimaServer: "2026-12-27T07:00:00.000Z",
});

const sigEdHex = tandatanganiEd25519(ed.privateKey, payloadKanonis);
const sigEdBytes = Buffer.from(sigEdHex, "hex").length;
const pubEdBytes = Buffer.from(ed.publikHex, "hex").length;

const sigRsaBuf = sign("sha256", payloadKanonis, {
  key: rsaPair.privateKey,
  padding: constants.RSA_PKCS1_PSS_PADDING,
  saltLength: constants.RSA_PSS_SALTLEN_DIGEST,
});
const pubRsaDerBytes = rsaPair.publicKey.export({ format: "der", type: "spki" }).length;

// --- Pengukuran Waktu Rata-Rata (ms) ---
const msBungkusX25519 = rataMs(() => {
  bungkusHibrida({
    publikPenerimaHex: x1.publikHex,
    plaintext: PLAINTEXT_CONTOH,
    aad: AAD_CONTOH,
    kid: "enc-2026-01",
  });
}, ITERASI);

const msBukaX25519 = rataMs(() => {
  bukaHibrida({
    privatPenerima: x1.privateKey,
    paket: paketX25519,
    aad: AAD_CONTOH,
  });
}, ITERASI);

const msSignEd25519 = rataMs(() => {
  tandatanganiEd25519(ed.privateKey, payloadKanonis);
}, ITERASI);

const msVerifyEd25519 = rataMs(() => {
  verifikasiEd25519(ed.publikHex, payloadKanonis, sigEdHex);
}, ITERASI);

const msRotasiRewrap = rataMs(() => {
  rotasiBungkusLaporan({
    paketLama: paketX25519,
    privatLama: x1.privateKey,
    publikBaruHex: x2.publikHex,
    kidBaru: "enc-2026-02",
    aadLama: AAD_CONTOH,
  });
}, ITERASI);

const msBungkusRsa = rataMs(() => {
  bungkusRsa3072();
}, ITERASI_RSA);

const msBukaRsa = rataMs(() => {
  bukaRsa3072(paketRsa);
}, ITERASI_RSA);

const msSignRsa = rataMs(() => {
  sign("sha256", payloadKanonis, {
    key: rsaPair.privateKey,
    padding: constants.RSA_PKCS1_PSS_PADDING,
    saltLength: constants.RSA_PSS_SALTLEN_DIGEST,
  });
}, ITERASI_RSA);

const msVerifyRsa = rataMs(() => {
  verify(
    "sha256",
    payloadKanonis,
    {
      key: rsaPair.publicKey,
      padding: constants.RSA_PKCS1_PSS_PADDING,
      saltLength: constants.RSA_PSS_SALTLEN_DIGEST,
    },
    sigRsaBuf
  );
}, ITERASI_RSA);

console.log("=== PENGUKURAN EMPIRIS TUGAS 3 KRIPTOGRAFI (Node.js " + process.version + ") ===");
console.log(
  JSON.stringify(
    {
      ukuranByte: {
        plaintextBytes: ptBytes,
        x25519OverheadBytes,
        x25519OverheadKonstanta: OVERHEAD_PAKET_HIBRIDA_BYTE,
        rsa3072OaepOverheadBytes: rsaOverheadBytes,
        penghematanOverheadPersen: Number(
          (((rsaOverheadBytes - x25519OverheadBytes) / rsaOverheadBytes) * 100).toFixed(2)
        ),
        ed25519PublikBytes: pubEdBytes,
        ed25519TandaTanganBytes: sigEdBytes,
        rsa3072PublikSpkiBytes: pubRsaDerBytes,
        rsa3072TandaTanganBytes: sigRsaBuf.length,
      },
      waktuRataRataMs: {
        iterasiKurva25519: ITERASI,
        iterasiRsa3072: ITERASI_RSA,
        bungkusHibridaX25519Ms: Number(msBungkusX25519.toFixed(4)),
        bukaHibridaX25519Ms: Number(msBukaX25519.toFixed(4)),
        tandatanganiEd25519Ms: Number(msSignEd25519.toFixed(4)),
        verifikasiEd25519Ms: Number(msVerifyEd25519.toFixed(4)),
        rotasiRewrapX25519Ms: Number(msRotasiRewrap.toFixed(4)),
        bungkusRsa3072OaepMs: Number(msBungkusRsa.toFixed(4)),
        bukaRsa3072OaepMs: Number(msBukaRsa.toFixed(4)),
        tandatanganiRsa3072PssMs: Number(msSignRsa.toFixed(4)),
        verifikasiRsa3072PssMs: Number(msVerifyRsa.toFixed(4)),
      },
    },
    null,
    2
  )
);
