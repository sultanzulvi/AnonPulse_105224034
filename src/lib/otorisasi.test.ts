import { describe, expect, it } from "vitest";
import { boleh, cakupanLaporan, type Izin, type Peran } from "./otorisasi";

describe("matriks akses RBAC (boleh)", () => {
  // Satu baris matriks akses = satu kasus uji (termasuk semua baris false)
  it.each<[Peran, Izin, boolean]>([
    ["PENGGUNA", "laporan:buat", true],
    ["PENGGUNA", "laporan:kelola-semua", false],
    ["PENGGUNA", "pengguna:lihat", false],
    ["PENGGUNA", "pengguna:ubah-peran", false],
    ["ADMIN", "laporan:buat", true],
    ["ADMIN", "laporan:kelola-semua", true],
    ["ADMIN", "pengguna:lihat", true],
    ["ADMIN", "pengguna:ubah-peran", true],
  ])("%s, izin %s: %s", (peran, izin, hasil) => {
    expect(boleh({ id: "u-uji", peran }, izin)).toBe(hasil);
  });
});

describe("cakupanLaporan", () => {
  it("PENGGUNA dibatasi pemilikId miliknya sendiri", () => {
    expect(cakupanLaporan({ id: "u-1", peran: "PENGGUNA" })).toEqual({
      pemilikId: "u-1",
    });
  });

  it("ADMIN memperoleh cakupan penuh tanpa filter pemilikId", () => {
    expect(cakupanLaporan({ id: "u-admin", peran: "ADMIN" })).toEqual({});
  });
});
