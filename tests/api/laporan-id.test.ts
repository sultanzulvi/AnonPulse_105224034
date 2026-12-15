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
import { DELETE, GET, PATCH } from "@/app/api/v1/laporan/[id]/route";
import { prisma } from "@/lib/prisma";

const req = (id: string, init?: RequestInit) =>
  new Request(`http://localhost/api/v1/laporan/${id}`, init);
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const patchJson = (body: unknown): RequestInit => ({
  method: "PATCH",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

let id = "";

beforeEach(async () => {
  if (!process.env.DATABASE_URL?.includes("produk_test")) {
    throw new Error("BAHAYA: DATABASE_URL uji harus mengarah ke produk_test!");
  }
  await prisma.tindakLanjut.deleteMany();
  await prisma.laporan.deleteMany();
  const laporan = await prisma.laporan.create({
    data: {
      token: "TKN-UJI-ID1",
      judul: "CCTV koridor lantai dua tidak aktif",
      kategori: "fasilitas",
      tanggalKejadian: new Date("2026-10-20T00:00:00.000Z"),
      lokasiKejadian: "Koridor Gedung C Lantai 2",
      deskripsi: "Data uji sintetis untuk pengujian endpoint detail laporan.",
      pernyataanSah: true,
      tersedia: true,
    },
  });
  id = String(laporan.id);
});

describe("/api/v1/laporan/{id}", () => {
  it("GET 200 untuk laporan yang ada", async () => {
    const res = await GET(req(id), ctx(id));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.id).toBe(Number(id));
  });

  it("GET 400 Problem Details untuk ID bukan bilangan bulat positif", async () => {
    const res = await GET(req("abc"), ctx("abc"));
    expect(res.status).toBe(400);
    expect(res.headers.get("Content-Type")).toContain("application/problem+json");
  });

  it("GET 404 Problem Details untuk laporan yang tidak ada", async () => {
    const res = await GET(req("999999"), ctx("999999"));
    expect(res.status).toBe(404);
    expect(res.headers.get("Content-Type")).toContain("application/problem+json");
  });

  it("PATCH 200 mengubah data parsial dan membatalkan cache", async () => {
    const res = await PATCH(
      req(id, patchJson({ judul: "CCTV koridor lantai dua (diperbarui)", tersedia: false })),
      ctx(id)
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.tersedia).toBe(false);
    expect(revalidateTag).toHaveBeenCalledWith("laporan", "max");
  });

  it("PATCH 422 Problem Details untuk judul kosong", async () => {
    const res = await PATCH(req(id, patchJson({ judul: "" })), ctx(id));
    expect(res.status).toBe(422);
    expect(res.headers.get("Content-Type")).toContain("application/problem+json");
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it("DELETE 204 tanpa relasi dan membatalkan cache, lalu GET 404", async () => {
    const resDel = await DELETE(req(id, { method: "DELETE" }), ctx(id));
    expect(resDel.status).toBe(204);
    expect(revalidateTag).toHaveBeenCalledWith("laporan", "max");

    const resGet = await GET(req(id), ctx(id));
    expect(resGet.status).toBe(404);
  });

  it("DELETE 404 Problem Details untuk laporan yang tidak ada", async () => {
    const res = await DELETE(req("999999", { method: "DELETE" }), ctx("999999"));
    expect(res.status).toBe(404);
    expect(res.headers.get("Content-Type")).toContain("application/problem+json");
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it("DELETE 409 Problem Details bila laporan masih memiliki tindak lanjut", async () => {
    await prisma.tindakLanjut.create({
      data: {
        laporanId: Number(id),
        petugas: "Satgas Uji",
        tahap: 1,
        catatan: "Catatan tindak lanjut sintetis untuk pengujian konflik FK.",
      },
    });

    const res = await DELETE(req(id, { method: "DELETE" }), ctx(id));
    expect(res.status).toBe(409);
    expect(res.headers.get("Content-Type")).toContain("application/problem+json");
    expect(revalidateTag).not.toHaveBeenCalled();
  });
});
