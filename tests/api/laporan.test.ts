import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/dal", () => ({
  ambilSesi: vi.fn().mockResolvedValue({ id: "uji-admin", peran: "ADMIN" }),
}));
vi.mock("next/cache", () => ({
  revalidateTag: vi.fn(),
  cacheLife: vi.fn(),
  cacheTag: vi.fn(),
}));

import { revalidateTag } from "next/cache";
import { GET, POST } from "@/app/api/v1/laporan/route";
import { prisma } from "@/lib/prisma";

const URL_LAPORAN = "http://localhost/api/v1/laporan";

const kirim = (body: string) =>
  POST(
    new Request(URL_LAPORAN, {
      method: "POST",
      body,
      headers: { "Content-Type": "application/json" },
    })
  );

const laporanBaru = {
  judul: "Lampu penerangan jalur parkir padam total",
  kategori: "fasilitas",
  deskripsi: "Tiga lampu penerangan di area parkir belakang mati sejak kemarin malam.",
  lokasiKejadian: "Area Parkir Belakang Gedung Utama",
  tersedia: true,
};

beforeEach(async () => {
  if (!process.env.DATABASE_URL?.includes("produk_test")) {
    throw new Error("BAHAYA: DATABASE_URL uji harus mengarah ke produk_test!");
  }
  await prisma.tindakLanjut.deleteMany();
  await prisma.laporan.deleteMany();
  await prisma.laporan.create({
    data: {
      token: "TKN-UJI-001",
      judul: "Dugaan pelanggaran etik ruang seminar",
      kategori: "perundungan",
      tanggalKejadian: new Date("2026-10-15T00:00:00.000Z"),
      lokasiKejadian: "Ruang Seminar Gedung B",
      deskripsi: "Data uji sintetis untuk pengujian daftar laporan.",
      pernyataanSah: true,
      tersedia: true,
    },
  });
});

describe("GET dan POST /api/v1/laporan", () => {
  it("GET 200 berisi satu laporan beserta metadata", async () => {
    const res = await GET(new Request(URL_LAPORAN));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data).toHaveLength(1);
    expect(body.meta).toMatchObject({ halaman: 1, batas: 10, total: 1 });
  });

  it("GET 400 Problem Details bila parameter kueri tidak valid (batas=500)", async () => {
    const res = await GET(new Request(`${URL_LAPORAN}?batas=500`));
    expect(res.status).toBe(400);
    expect(res.headers.get("Content-Type")).toContain("application/problem+json");
  });

  it("POST 201, header Location, dan cache ditandai basi", async () => {
    const res = await kirim(JSON.stringify(laporanBaru));
    expect(res.status).toBe(201);
    expect(res.headers.get("Location")).toMatch(/^\/api\/v1\/laporan\/\d+$/);
    expect(revalidateTag).toHaveBeenCalledWith("laporan", "max");
  });
});

describe("POST /api/v1/laporan menolak masukan salah", () => {
  it.each([
    ["JSON rusak", "{rusak", 400],
    ["judul kosong", JSON.stringify({ ...laporanBaru, judul: "" }), 422],
    [
      "kategori di luar pilihan",
      JSON.stringify({ ...laporanBaru, kategori: "transportasi" }),
      422,
    ],
  ])("%s", async (_nama, body, status) => {
    const res = await kirim(body);
    expect(res.status).toBe(status);
    expect(res.headers.get("Content-Type")).toContain("application/problem+json");
    expect(revalidateTag).not.toHaveBeenCalled();
  });
});
