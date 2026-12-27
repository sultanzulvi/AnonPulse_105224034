import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({
  revalidateTag: vi.fn(),
  cacheLife: vi.fn(),
  cacheTag: vi.fn(),
}));
vi.mock("@/lib/dal", () => ({ ambilSesi: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: { laporan: { updateMany: vi.fn() } },
}));

import { ambilSesi } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { PATCH } from "@/app/api/v1/laporan/[id]/route";

const ubah = (id: string) =>
  PATCH(
    new Request(`http://localhost/api/v1/laporan/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ judul: "Judul baru uji IDOR" }),
    }),
    { params: Promise.resolve({ id }) },
  );

beforeEach(() => {
  vi.clearAllMocks();
});

describe("PATCH /api/v1/laporan/[id] — Proteksi IDOR (A01)", () => {
  it("tanpa sesi menghasilkan 401", async () => {
    vi.mocked(ambilSesi).mockResolvedValue(null);
    const res = await ubah("7");
    expect(res.status).toBe(401);
    expect(prisma.laporan.updateMany).not.toHaveBeenCalled();
  });

  it("Budi (PENGGUNA) tidak dapat mengubah laporan milik Ani (IDOR -> 404)", async () => {
    vi.mocked(ambilSesi).mockResolvedValue({ id: "u-budi", peran: "PENGGUNA" });
    vi.mocked(prisma.laporan.updateMany).mockResolvedValue({ count: 0 });

    const res = await ubah("7");
    expect(res.status).toBe(404);
    expect(prisma.laporan.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 7, pemilikId: "u-budi" },
      }),
    );
  });

  it("ADMIN dapat mengubah laporan milik Ani (200) tanpa pembatasan pemilikId", async () => {
    vi.mocked(ambilSesi).mockResolvedValue({ id: "u-admin", peran: "ADMIN" });
    vi.mocked(prisma.laporan.updateMany).mockResolvedValue({ count: 1 });

    const res = await ubah("7");
    expect(res.status).toBe(200);
    expect(prisma.laporan.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 7 },
      }),
    );
    const arg = vi.mocked(prisma.laporan.updateMany).mock.calls[0]?.[0];
    expect(arg?.where).not.toHaveProperty("pemilikId");
  });
});
