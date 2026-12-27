import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/dal", () => ({ ambilSesi: vi.fn() }));
vi.mock("@/lib/layanan/laporan", () => ({
  buatLaporanMilik: vi.fn(),
  hapusLaporanMilik: vi.fn(),
}));
vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
  updateTag: vi.fn(),
}));

import { revalidatePath, updateTag } from "next/cache";
import { ambilSesi } from "@/lib/dal";
import { buatLaporanMilik, hapusLaporanMilik } from "@/lib/layanan/laporan";
import { buatLaporan, hapusLaporan } from "./actions";

function buatForm(isi: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(isi)) fd.set(k, v);
  return fd;
}

const sah = {
  judul: "Panel kelistrikan koridor",
  kategori: "fasilitas",
  deskripsi: "Data sintetis untuk unit test Server Action buatLaporan.",
  tersedia: "true",
};

describe("Server Action buatLaporan", () => {
  it("tanpa sesi: ditolak dan DAL tidak dipanggil", async () => {
    vi.mocked(ambilSesi).mockResolvedValue(null);

    const hasil = await buatLaporan({}, buatForm(sah));
    expect(hasil).toEqual({ pesan: "Silakan masuk terlebih dahulu." });
    expect(buatLaporanMilik).not.toHaveBeenCalled();
  });

  it("pemilik diambil dari sesi walaupun formulir mengirim pemilikId lain", async () => {
    const sesi = { id: "u-1", peran: "PENGGUNA" as const };
    vi.mocked(ambilSesi).mockResolvedValue(sesi);
    vi.mocked(buatLaporanMilik).mockResolvedValue({} as never);

    const hasil = await buatLaporan(
      {},
      buatForm({ ...sah, pemilikId: "u-2" }),
    );
    expect(hasil).toEqual({ pesan: "Laporan tersimpan." });
    expect(buatLaporanMilik).toHaveBeenCalledWith(
      { id: "u-1", peran: "PENGGUNA" },
      expect.objectContaining({ judul: sah.judul, kategori: "fasilitas" }),
    );
    const dataArg = vi.mocked(buatLaporanMilik).mock.calls[0]?.[1];
    expect(dataArg).not.toHaveProperty("pemilikId");
    expect(revalidatePath).toHaveBeenCalledWith("/dasbor");
    expect(updateTag).toHaveBeenCalledWith("laporan");
  });

  it("menolak isian tidak valid tanpa memanggil DAL", async () => {
    vi.mocked(ambilSesi).mockResolvedValue({ id: "u-1", peran: "PENGGUNA" });

    const hasil = await buatLaporan({}, buatForm({ ...sah, judul: "ab" }));
    expect(hasil).toEqual({ pesan: "Periksa kembali isian formulir." });
    expect(buatLaporanMilik).not.toHaveBeenCalled();
  });
});

describe("Server Action hapusLaporan", () => {
  it("tanpa sesi: ditolak dan DAL tidak dipanggil", async () => {
    vi.mocked(ambilSesi).mockResolvedValue(null);

    const hasil = await hapusLaporan({}, buatForm({ id: "7" }));
    expect(hasil).toEqual({ pesan: "Silakan masuk terlebih dahulu." });
    expect(hapusLaporanMilik).not.toHaveBeenCalled();
  });

  it("ID tidak valid: ditolak tanpa memanggil DAL", async () => {
    vi.mocked(ambilSesi).mockResolvedValue({ id: "u-1", peran: "PENGGUNA" });

    const hasil = await hapusLaporan({}, buatForm({ id: "abc" }));
    expect(hasil).toEqual({ pesan: "ID laporan tidak valid." });
    expect(hapusLaporanMilik).not.toHaveBeenCalled();
  });

  it("bukan pemilik: mengembalikan Laporan tidak ditemukan.", async () => {
    const sesi = { id: "u-2", peran: "PENGGUNA" as const };
    vi.mocked(ambilSesi).mockResolvedValue(sesi);
    vi.mocked(hapusLaporanMilik).mockResolvedValue(false);

    const hasil = await hapusLaporan({}, buatForm({ id: "7" }));
    expect(hasil).toEqual({ pesan: "Laporan tidak ditemukan." });
    expect(hapusLaporanMilik).toHaveBeenCalledWith(sesi, 7);
  });

  it("pemilik sah: menghapus laporan dan memvalidasi ulang cache", async () => {
    const sesi = { id: "u-1", peran: "PENGGUNA" as const };
    vi.mocked(ambilSesi).mockResolvedValue(sesi);
    vi.mocked(hapusLaporanMilik).mockResolvedValue(true);

    const hasil = await hapusLaporan({}, buatForm({ id: "7" }));
    expect(hasil).toEqual({ pesan: "Laporan dihapus." });
    expect(hapusLaporanMilik).toHaveBeenCalledWith(sesi, 7);
    expect(revalidatePath).toHaveBeenCalledWith("/dasbor");
  });
});
