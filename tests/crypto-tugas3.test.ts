import { createPrivateKey, createPublicKey, diffieHellman } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  OVERHEAD_PAKET_HIBRIDA_BYTE,
  VERSI_HIBRIDA,
  bangkitkanPasanganX25519,
  bukaHibrida,
  bungkusHibrida,
} from "../src/lib/crypto/hibrida";
import {
  PANJANG_TANDA_TANGAN_ED25519_BYTE,
  bangkitkanPasanganEd25519,
  kanonisasiPayloadTandaTangan,
  sidikJariKunciPublik,
  tandatanganiEd25519,
  verifikasiEd25519,
} from "../src/lib/crypto/tanda-tangan";
import {
  ambilKunciAktif,
  buatRegistriKosong,
  cabutKunciKompromi,
  daftarKunciBaru,
  rotasiBungkusLaporan,
  verifikasiDenganKebijakanKunci,
} from "../src/lib/crypto/manajemen-kunci";
import {
  buatTindakLanjutBertandaTangan,
  bukaLaporanOlehTim,
  kirimLaporanTerenkripsi,
  verifikasiBuktiDanTindakLanjut,
} from "../src/lib/crypto/alur-laporan";

// Helper lokal untuk membangun registri sintetis lengkap (X25519 + Ed25519) tanpa menyentuh repo/DB produksi
function siapkanLingkunganUji(waktuAwal = "2026-12-01T00:00:00.000Z") {
  let registri = buatRegistriKosong();
  const enc1 = bangkitkanPasanganX25519();
  const sig1 = bangkitkanPasanganEd25519();

  const resEnc = daftarKunciBaru(
    registri,
    "enkripsi_x25519",
    enc1.publikHex,
    waktuAwal,
    365
  );
  registri = resEnc.registri;

  const resSig = daftarKunciBaru(
    registri,
    "tanda_tangan_ed25519",
    sig1.publikHex,
    waktuAwal,
    365
  );
  registri = resSig.registri;

  const gudangPrivatEnc = new Map<string, string>([
    [resEnc.entri.kid, enc1.privatHex],
  ]);
  const gudangPrivatSig = new Map<string, string>([
    [resSig.entri.kid, sig1.privatHex],
  ]);

  return {
    registri,
    enc1,
    sig1,
    kidEnc1: resEnc.entri.kid,
    kidSig1: resSig.entri.kid,
    gudangPrivatEnc,
    gudangPrivatSig,
  };
}

// ============================================================================
// BAGIAN A — SKENARIO UJI ALUR UTAMA (RUBRIK A3)
// ============================================================================
describe("Tugas 3 Bagian A — Alur Utama Kunci Publik (X25519 Hibrida & Ed25519)", () => {
  it("T3-A1 [POSITIF]: Alur utama lengkap bungkus hibrida, bukti terima Ed25519, buka oleh tim, dan tindak lanjut terverifikasi SAH", () => {
    const env = siapkanLingkunganUji();
    const kronologiAsli =
      "Terjadi intimidasi akademik di ruang praktikum lantai 3 pada hari Selasa pukul 14.00 WIB.";

    // 1. Pelapor mengirim laporan anonim (tanpa login / tanpa PII)
    const hasilKirim = kirimLaporanTerenkripsi({
      kronologiMentah: kronologiAsli,
      registri: env.registri,
      kunciPrivatSigAktif: env.sig1.privateKey,
      waktuDiterimaServer: "2026-12-10T09:00:00.000Z",
    });

    // Pastikan overhead paket hibrida tepat 60 byte (32B epk + 12B nonce + 16B authTag)
    const payloadBuf = Buffer.from(hasilKirim.paketHibrida.payloadHex, "hex");
    expect(payloadBuf.length - Buffer.byteLength(kronologiAsli, "utf8")).toBe(
      OVERHEAD_PAKET_HIBRIDA_BYTE
    );
    expect(hasilKirim.paketHibrida.versi).toBe(VERSI_HIBRIDA);
    expect(hasilKirim.paketHibrida.kid).toBe(env.kidEnc1);
    expect(hasilKirim.buktiTerima.tandaTangan).toHaveLength(
      PANJANG_TANDA_TANGAN_ED25519_BYTE * 2
    );

    // 2. Tim Investigasi membuka laporan berdasarkan kid eksplisit
    const hasilBuka = bukaLaporanOlehTim({
      paketHibrida: hasilKirim.paketHibrida,
      kodeLaporan: hasilKirim.kodeLaporan,
      registri: env.registri,
      ambilKunciPrivatEnc: (kid) => env.gudangPrivatEnc.get(kid),
    });

    expect(hasilBuka.kronologi).toBe(kronologiAsli);
    expect(hasilBuka.kidEnc).toBe(env.kidEnc1);
    expect(hasilBuka.statusKunciEnc).toBe("aktif");
    expect(hasilBuka.perluRotasiBungkus).toBe(false);

    // 3. Tim Investigasi mencatat tindak lanjut bertanda tangan Ed25519
    const tl = buatTindakLanjutBertandaTangan({
      laporanId: 101,
      kodeLaporan: hasilKirim.kodeLaporan,
      petugas: "Satgas PPKP A",
      tahap: 2,
      catatanMentah: "Laporan telah diverifikasi dan dijadwalkan pemeriksaan saksi.",
      registri: env.registri,
      kunciPrivatSigAktif: env.sig1.privateKey,
      waktuDiterimaServer: "2026-12-11T10:30:00.000Z",
    });

    // 4. Verifikasi publik di /pantau -> SAH + menampilkan sidik jari kunci publik
    const audit = verifikasiBuktiDanTindakLanjut({
      registri: env.registri,
      buktiTerima: hasilKirim.buktiTerima,
      daftarTindakLanjut: [tl],
    });

    expect(audit.semuaDiterima).toBe(true);
    expect(audit.buktiTerima?.status).toBe("SAH");
    expect(audit.buktiTerima?.sidikJari).toBe(
      sidikJariKunciPublik(env.sig1.publikHex)
    );
    expect(audit.tindakLanjut[0]?.status).toBe("SAH");
    expect(audit.tindakLanjut[0]?.diterima).toBe(true);
  });

  it("T3-A2 [NEGATIF]: Manipulasi 1 byte pada ciphertext atau auth tag paket hibrida ditolak secara gagal tertutup", () => {
    const env = siapkanLingkunganUji();
    const hasil = kirimLaporanTerenkripsi({
      kronologiMentah: "Kronologi rahasia insiden untuk uji integritas tag AES-GCM.",
      registri: env.registri,
      kunciPrivatSigAktif: env.sig1.privateKey,
      waktuDiterimaServer: "2026-12-10T09:00:00.000Z",
    });

    // 1. Manipulasi 1 byte terakhir (area ciphertext)
    const bufCt = Buffer.from(hasil.paketHibrida.payloadHex, "hex");
    bufCt[bufCt.length - 1] ^= 0x01;

    expect(() =>
      bukaLaporanOlehTim({
        paketHibrida: { ...hasil.paketHibrida, payloadHex: bufCt.toString("hex") },
        kodeLaporan: hasil.kodeLaporan,
        registri: env.registri,
        ambilKunciPrivatEnc: (kid) => env.gudangPrivatEnc.get(kid),
      })
    ).toThrow(/Dekripsi hibrida gagal/);

    // 2. Manipulasi 1 byte pada area authTag (offset 44..59)
    const bufTag = Buffer.from(hasil.paketHibrida.payloadHex, "hex");
    bufTag[44] ^= 0x80;

    expect(() =>
      bukaLaporanOlehTim({
        paketHibrida: { ...hasil.paketHibrida, payloadHex: bufTag.toString("hex") },
        kodeLaporan: hasil.kodeLaporan,
        registri: env.registri,
        ambilKunciPrivatEnc: (kid) => env.gudangPrivatEnc.get(kid),
      })
    ).toThrow(/Dekripsi hibrida gagal/);
  });

  it("T3-A3 [NEGATIF]: Mencoba membuka paket memakai kunci privat X25519 pihak lain ditolak gagal tertutup", () => {
    const env = siapkanLingkunganUji();
    const pihakLain = bangkitkanPasanganX25519();

    const hasil = kirimLaporanTerenkripsi({
      kronologiMentah: "Narasi insiden tertutup yang hanya boleh dibuka oleh Satgas.",
      registri: env.registri,
      kunciPrivatSigAktif: env.sig1.privateKey,
      waktuDiterimaServer: "2026-12-10T09:00:00.000Z",
    });

    expect(() =>
      bukaHibrida({
        privatPenerima: pihakLain.privateKey,
        paket: hasil.paketHibrida,
        aad: hasil.kodeLaporan,
      })
    ).toThrow(/Dekripsi hibrida gagal/);
  });

  it("T3-A4 [NEGATIF]: Manipulasi konteks AAD (pemindahan paket ke kodeLaporan berbeda) ditolak gagal tertutup", () => {
    const env = siapkanLingkunganUji();
    const hasil = kirimLaporanTerenkripsi({
      kronologiMentah: "Kronologi resmi terikat erat ke kode laporan AAD.",
      registri: env.registri,
      kunciPrivatSigAktif: env.sig1.privateKey,
      kodeLaporanOpsional: "ANON-1111-2222",
      waktuDiterimaServer: "2026-12-10T09:00:00.000Z",
    });

    expect(() =>
      bukaLaporanOlehTim({
        paketHibrida: hasil.paketHibrida,
        kodeLaporan: "ANON-9999-8888", // AAD ditukar ke laporan lain
        registri: env.registri,
        ambilKunciPrivatEnc: (kid) => env.gudangPrivatEnc.get(kid),
      })
    ).toThrow(/Dekripsi hibrida gagal/);
  });

  it("T3-A5 [NEGATIF]: Modifikasi isi tindak lanjut 1 karakter atau verifikasi dengan kunci publik Ed25519 lain menghasilkan TIDAK_SAH tanpa crash", () => {
    const env = siapkanLingkunganUji();
    const kunciPalsu = bangkitkanPasanganEd25519();

    const tl = buatTindakLanjutBertandaTangan({
      laporanId: 102,
      kodeLaporan: "ANON-3333-4444",
      petugas: "Satgas PPKP B",
      tahap: 3,
      catatanMentah: "Bukti digital telah diverifikasi dan diserahkan ke komisi etik.",
      registri: env.registri,
      kunciPrivatSigAktif: env.sig1.privateKey,
      waktuDiterimaServer: "2026-12-12T14:00:00.000Z",
    });

    // 1. Modifikasi 1 karakter pada catatan tindak lanjut
    const tlDimodifikasi = {
      ...tl,
      payload: {
        ...tl.payload,
        catatan: tl.payload.catatan.replace("etik.", "etik!"),
      },
    };

    const auditModifikasi = verifikasiBuktiDanTindakLanjut({
      registri: env.registri,
      daftarTindakLanjut: [tlDimodifikasi],
    });
    expect(auditModifikasi.semuaDiterima).toBe(false);
    expect(auditModifikasi.tindakLanjut[0]?.status).toBe("TIDAK_SAH");

    // 2. Verifikasi memakai kunci publik Ed25519 pihak lain + input cacat (tanpa crash)
    const payloadKanonis = kanonisasiPayloadTandaTangan(tl.payload);
    expect(verifikasiEd25519(kunciPalsu.publikHex, payloadKanonis, tl.tandaTangan)).toBe(
      false
    );
    expect(verifikasiEd25519("bukan-hex-sah", payloadKanonis, tl.tandaTangan)).toBe(false);
    expect(verifikasiEd25519(env.sig1.publikHex, payloadKanonis, "1234")).toBe(false);
  });

  it("T3-A6 [BATAS]: Paket hibrida dengan epk 32 byte bernilai semua nol ditolak secara fail-closed", () => {
    const env = siapkanLingkunganUji();
    const paketSah = bungkusHibrida({
      publikPenerimaHex: env.enc1.publikHex,
      plaintext: "Pesan uji batas epk semua nol",
      aad: "ANON-5555-6666",
      kid: env.kidEnc1,
    });

    const buf = Buffer.from(paketSah.payloadHex, "hex");
    buf.fill(0, 0, 32); // timpa epk (32 byte pertama) dengan nol semua

    expect(() =>
      bukaHibrida({
        privatPenerima: env.enc1.privateKey,
        paket: { ...paketSah, payloadHex: buf.toString("hex") },
        aad: "ANON-5555-6666",
      })
    ).toThrow(/kunci publik sementara \(epk\) tidak sah/);
  });

  it("T3-A7 [VEKTOR STANDAR]: Cocok 100% dengan vektor uji resmi RFC 8032 (TEST 1 Ed25519) dan RFC 7748 §6.1 (X25519)", () => {
    // --- RFC 8032 §7.1 TEST 1 (Ed25519, pesan kosong 0 byte) ---
    const rfc8032PrivHex =
      "9d61b19deffd5a60ba844af492ec2cc44449c5697b326919703bac031cae7f60";
    const rfc8032PubHex =
      "d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a";
    const rfc8032ExpectedSig =
      "e5564300c360ac729086e2cc806e828a84877f1eb8e5d974d873e06522490155" +
      "5fb8821590a33bacc61e39701cf9b46bd25bf5f0595bbe24655141438e7a100b";

    const sigAktual = tandatanganiEd25519(rfc8032PrivHex, Buffer.alloc(0));
    expect(sigAktual).toBe(rfc8032ExpectedSig);
    expect(verifikasiEd25519(rfc8032PubHex, Buffer.alloc(0), sigAktual)).toBe(true);

    // --- RFC 7748 §6.1 (X25519 shared secret Alice <-> Bob) ---
    const X25519_PKCS8_PREFIX = Buffer.from(
      "302e020100300506032b656e04220420",
      "hex"
    );
    const X25519_SPKI_PREFIX = Buffer.from("302a300506032b656e032100", "hex");

    const alicePrivHex =
      "77076d0a7318a57d3c16c17251b26645df4c2f87ebc0992ab177fba51db92c2a";
    const alicePubExpected =
      "8520f0098930a754748b7ddcb43ef75a0dbf3a0d26381af4eba4a98eaa9b4e6a";
    const bobPrivHex =
      "5dab087e624a8a4b79e17f8b83800ee66f3bb1292618b6fd1c2f8b27ff88e0eb";
    const bobPubExpected =
      "de9edb7d7b7dc1b4d35b61c2ece435373f8343c85b78674dadfc7e146f882b4f";
    const expectedSharedSecret =
      "4a5d9d5ba4ce2de1728e3bf480350f25e07e21c947d19e3376f09b3c1e161742";

    const alicePrivKey = createPrivateKey({
      key: Buffer.concat([X25519_PKCS8_PREFIX, Buffer.from(alicePrivHex, "hex")]),
      format: "der",
      type: "pkcs8",
    });
    const bobPrivKey = createPrivateKey({
      key: Buffer.concat([X25519_PKCS8_PREFIX, Buffer.from(bobPrivHex, "hex")]),
      format: "der",
      type: "pkcs8",
    });
    const alicePubDerived = createPublicKey(alicePrivKey)
      .export({ format: "der", type: "spki" })
      .subarray(X25519_SPKI_PREFIX.length)
      .toString("hex");
    const bobPubDerived = createPublicKey(bobPrivKey)
      .export({ format: "der", type: "spki" })
      .subarray(X25519_SPKI_PREFIX.length)
      .toString("hex");

    expect(alicePubDerived).toBe(alicePubExpected);
    expect(bobPubDerived).toBe(bobPubExpected);

    const sharedAB = diffieHellman({
      privateKey: alicePrivKey,
      publicKey: createPublicKey({
        key: Buffer.concat([X25519_SPKI_PREFIX, Buffer.from(bobPubExpected, "hex")]),
        format: "der",
        type: "spki",
      }),
    }).toString("hex");

    const sharedBA = diffieHellman({
      privateKey: bobPrivKey,
      publicKey: createPublicKey({
        key: Buffer.concat([X25519_SPKI_PREFIX, Buffer.from(alicePubExpected, "hex")]),
        format: "der",
        type: "spki",
      }),
    }).toString("hex");

    expect(sharedAB).toBe(expectedSharedSecret);
    expect(sharedBA).toBe(expectedSharedSecret);
  });
});

// ============================================================================
// BAGIAN B — SKENARIO UJI FITUR MANAJEMEN KUNCI & KOMPROMI (RUBRIK B4)
// ============================================================================
describe("Tugas 3 Bagian B — Manajemen Siklus Hidup Kunci, Rotasi & Kompromi", () => {
  it("T3-B1 [POSITIF]: Rotasi rutin kid-1 -> kid-2; Laporan 2 memakai kid-2 aktif, Laporan 1 tetap dapat dibuka & terverifikasi SAH_ARSIP", () => {
    const env = siapkanLingkunganUji("2026-01-01T00:00:00.000Z");

    // Laporan 1 dibuat saat kid-1 masih aktif
    const kronologi1 = "Laporan pertama yang dikirim sebelum rotasi kunci semester.";
    const lap1 = kirimLaporanTerenkripsi({
      kronologiMentah: kronologi1,
      registri: env.registri,
      kunciPrivatSigAktif: env.sig1.privateKey,
      waktuDiterimaServer: "2026-02-15T08:00:00.000Z",
    });

    // Rotasi rutin kedua kunci (X25519 & Ed25519) ke kid-2
    const enc2 = bangkitkanPasanganX25519();
    const sig2 = bangkitkanPasanganEd25519();

    const rEnc2 = daftarKunciBaru(
      env.registri,
      "enkripsi_x25519",
      enc2.publikHex,
      "2026-06-01T00:00:00.000Z",
      365
    );
    const rSig2 = daftarKunciBaru(
      rEnc2.registri,
      "tanda_tangan_ed25519",
      sig2.publikHex,
      "2026-06-01T00:00:00.000Z",
      365
    );
    const registriRotasi = rSig2.registri;
    env.gudangPrivatEnc.set(rEnc2.entri.kid, enc2.privatHex);

    // Pastikan tepat 1 kunci aktif per tujuan dan kid-1 berubah ke nonaktif
    expect(
      registriRotasi.kunci.find((k) => k.kid === env.kidEnc1)?.status
    ).toBe("nonaktif");
    expect(
      registriRotasi.kunci.find((k) => k.kid === env.kidSig1)?.status
    ).toBe("nonaktif");
    expect(rEnc2.entri.status).toBe("aktif");
    expect(rSig2.entri.status).toBe("aktif");

    // Laporan 2 wajib memakai kid-2 aktif
    const lap2 = kirimLaporanTerenkripsi({
      kronologiMentah: "Laporan kedua setelah rotasi rutin memakai pasangan kunci kid-2.",
      registri: registriRotasi,
      kunciPrivatSigAktif: sig2.privateKey,
      waktuDiterimaServer: "2026-07-01T09:00:00.000Z",
    });
    expect(lap2.paketHibrida.kid).toBe(rEnc2.entri.kid);
    expect(lap2.buktiTerima.kidSig).toBe(rSig2.entri.kid);

    // Laporan 1 tetap bisa dibuka dengan kid-1 nonaktif dan ditandai perluRotasiBungkus
    const bukaLap1 = bukaLaporanOlehTim({
      paketHibrida: lap1.paketHibrida,
      kodeLaporan: lap1.kodeLaporan,
      registri: registriRotasi,
      ambilKunciPrivatEnc: (kid) => env.gudangPrivatEnc.get(kid),
    });
    expect(bukaLap1.kronologi).toBe(kronologi1);
    expect(bukaLap1.statusKunciEnc).toBe("nonaktif");
    expect(bukaLap1.perluRotasiBungkus).toBe(true);

    // Tanda tangan Laporan 1 terverifikasi sebagai SAH_ARSIP, sedangkan Laporan 2 adalah SAH
    const auditLap1 = verifikasiBuktiDanTindakLanjut({
      registri: registriRotasi,
      buktiTerima: lap1.buktiTerima,
    });
    const auditLap2 = verifikasiBuktiDanTindakLanjut({
      registri: registriRotasi,
      buktiTerima: lap2.buktiTerima,
    });

    expect(auditLap1.buktiTerima?.status).toBe("SAH_ARSIP");
    expect(auditLap1.semuaDiterima).toBe(true);
    expect(auditLap2.buktiTerima?.status).toBe("SAH");
    expect(auditLap2.semuaDiterima).toBe(true);
  });

  it("T3-B2 [NEGATIF]: Menolak kid tidak dikenal (TIDAK_SAH) serta menolak kunci nonaktif/kedaluwarsa untuk data baru", () => {
    const env = siapkanLingkunganUji("2026-01-01T00:00:00.000Z");

    // 1. Verifikasi dengan kid fiktif -> TIDAK_SAH
    const payloadUji = kanonisasiPayloadTandaTangan({ pesan: "uji kid fiktif" });
    const sigSah = tandatanganiEd25519(env.sig1.privateKey, payloadUji);
    const hasilKidFiktif = verifikasiDenganKebijakanKunci({
      registri: env.registri,
      kid: "sig-2026-99",
      payloadKanonis: payloadUji,
      tandaTanganHex: sigSah,
      waktuDiterimaServer: "2026-03-01T00:00:00.000Z",
    });
    expect(hasilKidFiktif.status).toBe("TIDAK_SAH");
    expect(hasilKidFiktif.diterima).toBe(false);

    // 2. Registri yang seluruh kunci tanda tangannya sudah nonaktif tidak boleh menerbitkan data baru
    const registriTanpaSigAktif = {
      ...env.registri,
      kunci: env.registri.kunci.map((k) =>
        k.tujuan === "tanda_tangan_ed25519"
          ? { ...k, status: "nonaktif" as const }
          : k
      ),
    };

    expect(() =>
      ambilKunciAktif(
        registriTanpaSigAktif,
        "tanda_tangan_ed25519",
        "2026-03-01T00:00:00.000Z"
      )
    ).toThrow(/Tidak ada kunci aktif/);

    expect(() =>
      kirimLaporanTerenkripsi({
        kronologiMentah: "Percobaan menerbitkan laporan tanpa kunci penanda tangan aktif.",
        registri: registriTanpaSigAktif,
        kunciPrivatSigAktif: env.sig1.privateKey,
        waktuDiterimaServer: "2026-03-01T00:00:00.000Z",
      })
    ).toThrow(/Tidak ada kunci aktif/);

    // 3. Kunci aktif yang melewati cryptoperiod (kedaluwarsaPada) juga ditolak fail-closed
    expect(() =>
      ambilKunciAktif(
        env.registri,
        "enkripsi_x25519",
        "2027-01-02T00:00:00.000Z"
      )
    ).toThrow(/melewati masa berlaku/);
  });

  it("T3-B3 [KOMPROMI — SEBELUM vs SESUDAH FITUR]: Deteksi pemalsuan setelah jendela kompromi T_bocor sambil mempertahankan arsip sah sebelumnya", () => {
    // Siapkan kid-1 lalu rotasi ke kid-2 (yang kemudian dikompromikan penyerang)
    const env = siapkanLingkunganUji("2026-01-01T00:00:00.000Z");
    const sig2 = bangkitkanPasanganEd25519();
    const { registri: regDenganKid2, entri: entriSig2 } = daftarKunciBaru(
      env.registri,
      "tanda_tangan_ed25519",
      sig2.publikHex,
      "2026-06-01T00:00:00.000Z",
      365
    );

    const tBocor = "2026-12-20T00:00:00.000Z";
    const tAsliSebelumBocor = "2026-12-19T10:00:00.000Z";
    const tPalsuSetelahBocor = "2026-12-21T08:00:00.000Z";

    // Tindak lanjut ASLI diterbitkan sebelum kebocoran kunci
    const tlAsli = buatTindakLanjutBertandaTangan({
      laporanId: 201,
      kodeLaporan: "ANON-7777-8888",
      petugas: "Satgas PPKP Asli",
      tahap: 2,
      catatanMentah: "Pemeriksaan awal telah dilakukan sebelum jendela kompromi.",
      registri: regDenganKid2,
      kunciPrivatSigAktif: sig2.privateKey,
      waktuDiterimaServer: tAsliSebelumBocor,
    });

    // Penyerang mencuri kunci privat sig2 pada T_bocor dan memalsukan tindak lanjut
    const tlPalsuPenyerang = buatTindakLanjutBertandaTangan({
      laporanId: 201,
      kodeLaporan: "ANON-7777-8888",
      petugas: "Penyerang Menyamar Satgas",
      tahap: 5,
      catatanMentah: "Kasus ditutup sepihak tanpa penyelidikan (palsu pasca-bocor).",
      registri: regDenganKid2,
      kunciPrivatSigAktif: sig2.privateKey,
      waktuDiterimaServer: tPalsuSetelahBocor,
    });

    // --- KONDISI SEBELUM FITUR (verifikasi kriptografi murni tanpa registri berstatus) ---
    const validKriptoMurni = verifikasiEd25519(
      sig2.publikHex,
      kanonisasiPayloadTandaTangan(tlPalsuPenyerang.payload),
      tlPalsuPenyerang.tandaTangan
    );
    // Tanpa fitur manajemen kunci, tanda tangan penyerang lolos 100% karena matematis valid
    expect(validKriptoMurni).toBe(true);

    // --- KONDISI SESUDAH FITUR (pencabutan kunci kompromi dengan dicabutSejak = T_bocor) ---
    const { registri: regPascaCabut } = cabutKunciKompromi(
      regDenganKid2,
      entriSig2.kid,
      tBocor,
      "Kebocoran kunci privat Ed25519 pada perangkat operator"
    );

    const auditAsli = verifikasiBuktiDanTindakLanjut({
      registri: regPascaCabut,
      daftarTindakLanjut: [tlAsli],
    });
    const auditPalsu = verifikasiBuktiDanTindakLanjut({
      registri: regPascaCabut,
      daftarTindakLanjut: [tlPalsuPenyerang],
    });

    // Arsip asli sebelum T_bocor tetap diterima sebagai SAH_SEBELUM_KOMPROMI
    expect(auditAsli.tindakLanjut[0]?.status).toBe("SAH_SEBELUM_KOMPROMI");
    expect(auditAsli.semuaDiterima).toBe(true);

    // Pemalsuan pada/setelah T_bocor langsung terdeteksi & ditolak sebagai MENCURIGAKAN_KOMPROMI
    expect(auditPalsu.tindakLanjut[0]?.status).toBe("MENCURIGAKAN_KOMPROMI");
    expect(auditPalsu.semuaDiterima).toBe(false);

    // Kunci yang dicabut ditolak untuk menerbitkan tanda tangan baru
    expect(() =>
      buatTindakLanjutBertandaTangan({
        laporanId: 201,
        kodeLaporan: "ANON-7777-8888",
        petugas: "Operator",
        tahap: 3,
        catatanMentah: "Percobaan menandatangani setelah kunci dicabut.",
        registri: regPascaCabut,
        kunciPrivatSigAktif: sig2.privateKey,
        waktuDiterimaServer: "2026-12-22T09:00:00.000Z",
      })
    ).toThrow(/Tidak ada kunci aktif/);
  });

  it("T3-B4 [PEMULIHAN / RE-WRAP]: Paket X25519 lama dibungkus ulang ke kunci aktif baru; kunci privat lama tidak dapat lagi membukanya", () => {
    const env = siapkanLingkunganUji("2026-01-01T00:00:00.000Z");
    const kronologiRahasia =
      "Laporan sensitif yang harus dipulihkan dengan re-wrap setelah rotasi kunci X25519.";

    const hasilLama = kirimLaporanTerenkripsi({
      kronologiMentah: kronologiRahasia,
      registri: env.registri,
      kunciPrivatSigAktif: env.sig1.privateKey,
      waktuDiterimaServer: "2026-03-10T10:00:00.000Z",
    });

    // Daftarkan pasangan kunci X25519 baru sebagai aktif
    const encBaru = bangkitkanPasanganX25519();
    const { entri: entriEncBaru } = daftarKunciBaru(
      env.registri,
      "enkripsi_x25519",
      encBaru.publikHex,
      "2026-06-01T00:00:00.000Z",
      365
    );

    // Re-wrap paket lama ke kunci X25519 aktif terbaru
    const paketBaru = rotasiBungkusLaporan({
      paketLama: hasilLama.paketHibrida,
      privatLama: env.enc1.privateKey,
      publikBaruHex: encBaru.publikHex,
      kidBaru: entriEncBaru.kid,
      aadLama: hasilLama.kodeLaporan,
    });

    expect(paketBaru.kid).toBe(entriEncBaru.kid);
    expect(paketBaru.payloadHex).not.toBe(hasilLama.paketHibrida.payloadHex);

    // Kunci privat baru dapat membuka paket baru dengan plaintext identik
    const pulihBaru = bukaHibrida({
      privatPenerima: encBaru.privateKey,
      paket: paketBaru,
      aad: hasilLama.kodeLaporan,
    });
    expect(pulihBaru).toBe(kronologiRahasia);

    // Kunci privat lama TIDAK lagi dapat membuka paket hasil re-wrap
    expect(() =>
      bukaHibrida({
        privatPenerima: env.enc1.privateKey,
        paket: paketBaru,
        aad: hasilLama.kodeLaporan,
      })
    ).toThrow(/Dekripsi hibrida gagal/);
  });
});
