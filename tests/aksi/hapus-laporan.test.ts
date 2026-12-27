import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), updateTag: vi.fn() }));
vi.mock("@/lib/dal", () => ({ ambilSesi: vi.fn() }));

import { ambilSesi } from "@/lib/dal";
import { hapusLaporan } from "@/app/dasbor/actions";
import { ubahLaporan } from "@/app/pantau/actions";
import { tambahTindakLanjut } from "@/app/pantau/tindak-lanjut-actions";
import { prisma } from "@/lib/prisma";
import type { Pengguna } from "@/lib/otorisasi";
import { A, ADMIN, B, buatDataUji } from "../data-uji";

const sebagai = (p: Pengguna | null) =>
  vi.mocked(ambilSesi).mockResolvedValue(p);

let id = 0;
const kirimHapusDasbor = () => {
  const fd = new FormData();
  fd.set("id", String(id));
  return hapusLaporan({}, fd);
};
const kirimUbahPantau = () => {
  const fd = new FormData();
  fd.set("judul", "Judul diubah melalui Server Action pantau");
  fd.set("kategori", "fasilitas");
  fd.set("deskripsi", "Deskripsi perubahan sah untuk pengujian kontrol kepemilikan.");
  fd.set("tersedia", "true");
  return ubahLaporan(id, {}, fd);
};
const kirimTindakLanjut = () => {
  const fd = new FormData();
  fd.set("petugas", "Satgas PPKP Uji");
  fd.set("tahap", "2");
  fd.set("catatan", "Catatan investigasi resmi dari pengujian Server Action.");
  return tambahTindakLanjut(id, {}, fd);
};
const sisa = () => prisma.laporan.count({ where: { id } });

beforeEach(async () => {
  id = (await buatDataUji()).id;
});

describe("Server Action hapusLaporan (dasbor) dipanggil langsung", () => {
  it.each<[string, Pengguna | null, string, number]>([
    ["tanpa sesi", null, "Silakan masuk terlebih dahulu.", 1],
    ["pengguna lain (IDOR)", B, "Laporan tidak ditemukan.", 1],
    ["pemilik", A, "Laporan dihapus.", 0],
  ])("%s", async (_nama, p, pesan, jumlahSisa) => {
    sebagai(p);
    expect((await kirimHapusDasbor()).pesan).toBe(pesan);
    expect(await sisa()).toBe(jumlahSisa);
  });
});

describe("Server Action ubahLaporan (pantau) menegakkan sesi & kepemilikan", () => {
  it.each<[string, Pengguna | null, boolean]>([
    ["tanpa sesi ditolak", null, false],
    ["pengguna lain B (IDOR) ditolak", B, false],
    ["pemilik A diizinkan", A, true],
    ["ADMIN diizinkan", ADMIN, true],
  ])("%s", async (_nama, p, diharapkanSukses) => {
    sebagai(p);
    const res = await kirimUbahPantau();
    expect(Boolean(res.sukses)).toBe(diharapkanSukses);
  });
});

describe("Server Action tambahTindakLanjut hanya mengizinkan ADMIN", () => {
  it("menolak tanpa sesi dan PENGGUNA biasa, mengizinkan ADMIN dengan tanda tangan Ed25519", async () => {
    sebagai(null);
    expect((await kirimTindakLanjut()).pesan).toContain("Silakan masuk");

    sebagai(A);
    expect((await kirimTindakLanjut()).pesan).toContain("Akses ditolak");
    expect(await prisma.tindakLanjut.count({ where: { laporanId: id } })).toBe(0);

    sebagai(ADMIN);
    const hasilAdmin = await kirimTindakLanjut();
    expect(hasilAdmin.pesan).toContain("Ed25519");
    const tl = await prisma.tindakLanjut.findFirst({ where: { laporanId: id } });
    expect(tl?.tandaTangan).toBeTruthy();
    expect(tl?.keyIdTandaTangan).toBeTruthy();
  });
});
