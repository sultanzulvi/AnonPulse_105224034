import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import {
  ambilLaporanMilik,
  buatLaporanMilik,
  daftarLaporanMilik,
  hapusLaporanMilik,
} from "@/lib/layanan/laporan";
import { cariLaporan } from "@/lib/dal/laporan";
import type { Pengguna } from "@/lib/otorisasi";
import { bersihkanDb, buatAkunUji, buatLaporanUji } from "../fixture";

let a: Pengguna;
let b: Pengguna;
let admin: Pengguna;

beforeEach(async () => {
  await bersihkanDb();
  const akunA = await buatAkunUji("pemilik-a");
  const akunB = await buatAkunUji("pemilik-b");
  const akunAdmin = await buatAkunUji("admin-dal", "ADMIN");
  a = { id: akunA.id, peran: "PENGGUNA" };
  b = { id: akunB.id, peran: "PENGGUNA" };
  admin = { id: akunAdmin.id, peran: "ADMIN" };
  await buatLaporanUji(a.id, "Panel surya gedung A", "fasilitas");
});

describe("DAL laporan dengan basis data produk_uji", () => {
  it("daftarLaporanMilik hanya mengembalikan laporan milik pemanggil", async () => {
    await buatLaporanUji(b.id, "Kebocoran pipa gedung B", "lainnya");

    const hasil = await daftarLaporanMilik(a);
    expect(hasil.map((l) => l.judul)).toEqual(["Panel surya gedung A"]);
  });

  it("mengambil laporan milik pengguna lain menghasilkan null", async () => {
    const milikB = await buatLaporanUji(b.id, "Laporan rahasia B", "perundungan");

    expect(await ambilLaporanMilik(a, milikB.id)).toBeNull();
    expect((await ambilLaporanMilik(b, milikB.id))?.judul).toBe(
      "Laporan rahasia B",
    );
  });

  it("menghapus laporan milik pengguna lain tidak menghapus apa pun", async () => {
    const milikB = await buatLaporanUji(b.id, "Jangan dihapus", "fasilitas");

    const terhapus = await hapusLaporanMilik(a, milikB.id);
    expect(terhapus).toBe(false);
    expect(await prisma.laporan.count({ where: { id: milikB.id } })).toBe(1);
  });

  it("ADMIN dapat melihat dan mengambil laporan milik pengguna lain", async () => {
    const milikB = await buatLaporanUji(b.id, "Laporan untuk audit admin", "pelecehan");

    const daftarAdmin = await daftarLaporanMilik(admin);
    expect(daftarAdmin.map((l) => l.judul)).toEqual([
      "Laporan untuk audit admin",
      "Panel surya gedung A",
    ]);
    expect((await ambilLaporanMilik(admin, milikB.id))?.id).toBe(milikB.id);
  });

  it("buatLaporanMilik mengisi pemilikId dari sesi dan cariLaporan kebal SQLi", async () => {
    const dibuat = await buatLaporanMilik(a, {
      judul: "Kipas ruang kelas rusak",
      kategori: "fasilitas",
      deskripsi: "Kipas angin pada ruang kuliah 302 tidak menyala.",
      tersedia: true,
    });
    expect(dibuat.pemilikId).toBe(a.id);

    const hasilNormal = await cariLaporan("kipas");
    expect(hasilNormal.map((r) => r.judul)).toEqual(["Kipas ruang kelas rusak"]);

    const hasilSqli = await cariLaporan("%' OR 1=1 -- ");
    expect(hasilSqli).toEqual([]);
  });
});
