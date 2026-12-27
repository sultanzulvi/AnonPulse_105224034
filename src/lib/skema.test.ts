import { describe, expect, it } from "vitest";
import { skemaLaporan, skemaPatchLaporan, skemaPostLaporan } from "./skema";

const sah = {
  judul: "Panel kelistrikan koridor bermasalah",
  kategori: "fasilitas",
  deskripsi: "Kabel terkelupas di dekat tangga lantai dua gedung kuliah.",
  tersedia: "true",
};

describe("skemaLaporan", () => {
  it.each([
    ["data lengkap", sah],
    ["judul tepat 3 karakter", { ...sah, judul: "abc" }],
    ["tersedia bernilai false", { ...sah, tersedia: "false" }],
  ])("menerima %s", (_nama, data) => {
    expect(skemaLaporan.safeParse(data).success).toBe(true);
  });

  it.each([
    ["judul 2 karakter", { ...sah, judul: "ab" }, "judul"],
    ["judul hanya spasi", { ...sah, judul: "   " }, "judul"],
    ["kategori di luar pilihan", { ...sah, kategori: "transportasi" }, "kategori"],
    ["deskripsi kurang dari 10 karakter", { ...sah, deskripsi: "pendek" }, "deskripsi"],
    ["tersedia bukan boolean string", { ...sah, tersedia: "mungkin" }, "tersedia"],
  ])("menolak %s pada field yang tepat", (_nama, data, field) => {
    const hasil = skemaLaporan.safeParse(data);
    expect(hasil.success).toBe(false);
    expect(hasil.error?.issues[0].path).toEqual([field]);
  });

  it("menolak field tambahan pemilikId (mass assignment)", () => {
    const hasil = skemaLaporan.safeParse({ ...sah, pemilikId: "u-lain" });
    expect(hasil.success).toBe(false);
  });
});

describe("skemaPostLaporan dan skemaPatchLaporan", () => {
  it("skemaPostLaporan menerapkan nilai default untuk field opsional", () => {
    const hasil = skemaPostLaporan.safeParse({
      judul: "Lampu koridor rusak",
      deskripsi: "Lampu di koridor lantai tiga mati total sejak sore.",
    });
    expect(hasil.success).toBe(true);
    if (hasil.success) {
      expect(hasil.data.kategori).toBe("lainnya");
      expect(hasil.data.lokasiKejadian).toBe("Lingkungan Kampus");
      expect(hasil.data.tanggalKejadian instanceof Date).toBe(true);
    }
  });

  it("skemaPatchLaporan menolak body kosong", () => {
    const hasil = skemaPatchLaporan.safeParse({});
    expect(hasil.success).toBe(false);
  });
});
