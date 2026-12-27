/**
 * Utilitas CLI Manajemen Siklus Hidup Kunci Satgas AnonPulse (Bagian B Tugas 3)
 *
 * ATURAN KEAMANAN:
 * - Kunci privat TIDAK PERNAH dicetak ke stdout, stderr, atau log.
 * - Berkas kunci privat disimpan di direktori `.keys/` (dikecualikan oleh `.gitignore`)
 *   dengan izin berkas ketat `0600` (POSIX) dan direktori `0700`.
 * - Registri publik (`.keys/registri-publik.json`) hanya memuat kunci publik & sidik jari.
 *
 * Penggunaan:
 *   npx tsx scripts/kelola-kunci.ts init
 *   npx tsx scripts/kelola-kunci.ts daftar
 *   npx tsx scripts/kelola-kunci.ts rotasi <enkripsi_x25519|tanda_tangan_ed25519>
 *   npx tsx scripts/kelola-kunci.ts cabut <kid> <alasan> [dicabutSejakISO]
 *   npx tsx scripts/kelola-kunci.ts simulasi
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync, chmodSync } from "node:fs";
import path from "node:path";
import { bangkitkanPasanganX25519 } from "../src/lib/crypto/hibrida";
import {
  bangkitkanPasanganEd25519,
  sidikJariKunciPublik,
} from "../src/lib/crypto/tanda-tangan";
import {
  buatRegistriKosong,
  cabutKunciKompromi,
  daftarKunciBaru,
  type EntriKunciPublik,
  type RegistriKunci,
  type TujuanKunci,
  validasiInvarianRegistri,
} from "../src/lib/crypto/manajemen-kunci";
import { bentukEntriLogKeamanan } from "../src/lib/log-format";

const DIR_KUNCI = path.resolve(process.cwd(), ".keys");
const PATH_REGISTRI = path.join(DIR_KUNCI, "registri-publik.json");

function pastikanDirKunci(): void {
  if (!existsSync(DIR_KUNCI)) {
    mkdirSync(DIR_KUNCI, { recursive: true, mode: 0o700 });
  }
}

function simpanKunciPrivatAman(kid: string, privatHex: string): string {
  pastikanDirKunci();
  const namaBerkas = `${kid.replace(/[^a-zA-Z0-9_-]/g, "_")}.key`;
  const pathBerkas = path.join(DIR_KUNCI, namaBerkas);
  writeFileSync(pathBerkas, `${privatHex}\n`, { encoding: "utf8", mode: 0o600 });
  try {
    chmodSync(pathBerkas, 0o600);
  } catch {
    // Di Windows NTFS, chmod POSIX bersifat best-effort
  }
  return path.relative(process.cwd(), pathBerkas);
}

function bacaRegistri(): RegistriKunci {
  if (!existsSync(PATH_REGISTRI)) {
    return buatRegistriKosong();
  }
  const mentah = readFileSync(PATH_REGISTRI, "utf8");
  const parsed = JSON.parse(mentah) as RegistriKunci;
  validasiInvarianRegistri(parsed);
  return parsed;
}

function simpanRegistri(registri: RegistriKunci): void {
  pastikanDirKunci();
  validasiInvarianRegistri(registri);
  writeFileSync(PATH_REGISTRI, JSON.stringify(registri, null, 2) + "\n", "utf8");
}

function cetakRingkasanEntri(entri: EntriKunciPublik): void {
  console.log(
    `  - kid: ${entri.kid} | tujuan: ${entri.tujuan} | status: ${entri.status.toUpperCase()}`
  );
  console.log(`    sidikJari       : ${entri.sidikJari}`);
  console.log(`    dibuatPada      : ${entri.dibuatPada}`);
  console.log(`    kedaluwarsaPada : ${entri.kedaluwarsaPada}`);
  if (entri.dicabutSejak) {
    console.log(`    dicabutSejak    : ${entri.dicabutSejak}`);
    console.log(`    alasan          : ${entri.alasanPencabutan ?? "-"}`);
  }
}

function jalankanInit(): void {
  let registri = bacaRegistri();
  const sekarang = new Date();

  const x25519 = bangkitkanPasanganX25519();
  const hasilEnc = daftarKunciBaru(
    registri,
    "enkripsi_x25519",
    x25519.publikHex,
    sekarang,
    365
  );
  registri = hasilEnc.registri;
  const pathPrivatEnc = simpanKunciPrivatAman(hasilEnc.entri.kid, x25519.privatHex);

  const ed25519 = bangkitkanPasanganEd25519();
  const hasilSig = daftarKunciBaru(
    registri,
    "tanda_tangan_ed25519",
    ed25519.publikHex,
    sekarang,
    365
  );
  registri = hasilSig.registri;
  const pathPrivatSig = simpanKunciPrivatAman(hasilSig.entri.kid, ed25519.privatHex);

  simpanRegistri(registri);

  console.log("Inisialisasi pasangan kunci sintetis selesai (kunci privat TIDAK dicetak):");
  cetakRingkasanEntri(hasilEnc.entri);
  console.log(`    berkasPrivat    : ${pathPrivatEnc} (mode 0600, diabaikan git)`);
  cetakRingkasanEntri(hasilSig.entri);
  console.log(`    berkasPrivat    : ${pathPrivatSig} (mode 0600, diabaikan git)`);
  console.log(`Registri publik diperbarui di: ${path.relative(process.cwd(), PATH_REGISTRI)}`);
}

function jalankanDaftar(): void {
  const registri = bacaRegistri();
  if (registri.kunci.length === 0) {
    console.log("Registri kunci publik masih kosong. Jalankan perintah 'init' terlebih dahulu.");
    return;
  }
  console.log(`Registri Kunci Publik (${registri.versi}) — Total: ${registri.kunci.length}`);
  for (const entri of registri.kunci) {
    cetakRingkasanEntri(entri);
  }
}

function jalankanRotasi(tujuanRaw: string | undefined): void {
  if (tujuanRaw !== "enkripsi_x25519" && tujuanRaw !== "tanda_tangan_ed25519") {
    console.error(
      "Tujuan tidak valid. Gunakan 'enkripsi_x25519' atau 'tanda_tangan_ed25519'."
    );
    process.exitCode = 1;
    return;
  }
  const tujuan: TujuanKunci = tujuanRaw;
  const registri = bacaRegistri();
  const sekarang = new Date();

  const pasangan =
    tujuan === "enkripsi_x25519"
      ? bangkitkanPasanganX25519()
      : bangkitkanPasanganEd25519();

  const { registri: registriBaru, entri } = daftarKunciBaru(
    registri,
    tujuan,
    pasangan.publikHex,
    sekarang,
    365
  );
  const pathPrivat = simpanKunciPrivatAman(entri.kid, pasangan.privatHex);
  simpanRegistri(registriBaru);

  console.log(`Rotasi rutin selesai untuk tujuan "${tujuan}". Kunci aktif sebelumnya diubah ke NONAKTIF.`);
  cetakRingkasanEntri(entri);
  console.log(`    berkasPrivat    : ${pathPrivat} (mode 0600, diabaikan git)`);
  console.log(
    JSON.stringify(
      bentukEntriLogKeamanan("admin.action", {
        account: "cli-admin",
        ip: "127.0.0.1",
        route: "cli:kelola-kunci/rotasi",
        result: "success",
        reason: "key_rotated",
        kid: entri.kid,
      })
    )
  );
}

function jalankanCabut(
  kid: string | undefined,
  alasan: string | undefined,
  dicabutSejak?: string
): void {
  if (!kid || !alasan) {
    console.error(
      "Penggunaan: npx tsx scripts/kelola-kunci.ts cabut <kid> <alasan> [dicabutSejakISO]"
    );
    process.exitCode = 1;
    return;
  }
  const registri = bacaRegistri();
  const waktuBocor = dicabutSejak ?? new Date().toISOString();
  const { registri: registriBaru, entriDicabut } = cabutKunciKompromi(
    registri,
    kid,
    waktuBocor,
    alasan
  );
  simpanRegistri(registriBaru);

  console.log(`Kunci "${entriDicabut.kid}" resmi DICABUT karena insiden kompromi:`);
  cetakRingkasanEntri(entriDicabut);
  console.log(
    JSON.stringify(
      bentukEntriLogKeamanan("admin.action", {
        account: "cli-admin",
        ip: "127.0.0.1",
        route: "cli:kelola-kunci/cabut",
        result: "success",
        reason: "key_revoked",
        kid: entriDicabut.kid,
      })
    )
  );
}

function jalankanSimulasi(): void {
  let reg = buatRegistriKosong();
  const t0 = new Date("2026-01-01T00:00:00.000Z");
  const t1 = new Date("2026-06-01T00:00:00.000Z");
  const tBocor = new Date("2026-09-15T10:00:00.000Z");

  const enc1 = bangkitkanPasanganX25519();
  const sig1 = bangkitkanPasanganEd25519();
  const sig2 = bangkitkanPasanganEd25519();

  reg = daftarKunciBaru(reg, "enkripsi_x25519", enc1.publikHex, t0, 365).registri;
  const rSig1 = daftarKunciBaru(reg, "tanda_tangan_ed25519", sig1.publikHex, t0, 365);
  reg = rSig1.registri;
  const rSig2 = daftarKunciBaru(reg, "tanda_tangan_ed25519", sig2.publikHex, t1, 365);
  reg = rSig2.registri;
  reg = cabutKunciKompromi(
    reg,
    rSig2.entri.kid,
    tBocor,
    "Simulasi kebocoran kunci privat pada workstation operator"
  ).registri;

  console.log("=== Simulasi Siklus Hidup Kunci AnonPulse (In-Memory, Tanpa Kunci Privat) ===");
  console.log(`Sidik jari X25519 awal : ${sidikJariKunciPublik(enc1.publikHex)}`);
  for (const e of reg.kunci) {
    cetakRingkasanEntri(e);
  }
}

const [, , perintah, arg1, arg2, arg3] = process.argv;

switch (perintah) {
  case "init":
    jalankanInit();
    break;
  case "daftar":
    jalankanDaftar();
    break;
  case "rotasi":
    jalankanRotasi(arg1);
    break;
  case "cabut":
    jalankanCabut(arg1, arg2, arg3);
    break;
  case "simulasi":
    jalankanSimulasi();
    break;
  default:
    console.log("Perintah tersedia: init | daftar | rotasi <tujuan> | cabut <kid> <alasan> [waktuISO] | simulasi");
}
