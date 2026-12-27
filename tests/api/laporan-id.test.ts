import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/dal", () => ({
  ambilSesi: vi.fn(),
}));
vi.mock("next/cache", () => ({
  revalidateTag: vi.fn(),
  cacheLife: vi.fn(),
  cacheTag: vi.fn(),
}));

import { revalidateTag } from "next/cache";
import { ambilSesi } from "@/lib/dal";
import { DELETE, GET, PATCH } from "@/app/api/v1/laporan/[id]/route";
import { prisma } from "@/lib/prisma";
import { ADMIN, pastikanDbUji } from "../data-uji";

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
  pastikanDbUji();
  vi.clearAllMocks();
  vi.mocked(ambilSesi).mockResolvedValue(ADMIN);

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
  it("GET 401 Problem Details tanpa sesi", async () => {
    vi.mocked(ambilSesi).mockResolvedValue(null);
    const res = await GET(req(id), ctx(id));
    expect(res.status).toBe(401);
    expect(res.headers.get("Content-Type")).toContain("application/problem+json");
  });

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
      req(
        id,
        patchJson({
          judul: "CCTV koridor lantai dua (diperbarui)",
          tersedia: false,
        })
      ),
      ctx(id)
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.tersedia).toBe(false);
    expect(revalidateTag).toHaveBeenCalledWith("laporan", "max");
  });

  it("PATCH 400 Problem Details untuk JSON rusak dan ID tidak valid", async () => {
    const resRusak = await PATCH(
      req(id, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: "{json-rusak",
      }),
      ctx(id)
    );
    expect(resRusak.status).toBe(400);
    expect(resRusak.headers.get("Content-Type")).toContain(
      "application/problem+json"
    );

    const resId = await PATCH(
      req("abc", patchJson({ tersedia: false })),
      ctx("abc")
    );
    expect(resId.status).toBe(400);
    expect(resId.headers.get("Content-Type")).toContain(
      "application/problem+json"
    );
  });

  it("PATCH 422 Problem Details untuk judul kosong beserta field errors", async () => {
    const res = await PATCH(req(id, patchJson({ judul: "" })), ctx(id));
    expect(res.status).toBe(422);
    expect(res.headers.get("Content-Type")).toContain("application/problem+json");
    const json = await res.json();
    expect(json.errors?.judul).toBeDefined();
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
