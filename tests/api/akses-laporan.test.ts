import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({
  revalidateTag: vi.fn(),
  cacheLife: vi.fn(),
  cacheTag: vi.fn(),
}));
vi.mock("@/lib/dal", () => ({ ambilSesi: vi.fn() }));

import { ambilSesi } from "@/lib/dal";
import { DELETE, GET, PATCH } from "@/app/api/v1/laporan/[id]/route";
import { GET as daftarPengguna } from "@/app/api/v1/pengguna/route";
import type { Pengguna } from "@/lib/otorisasi";
import { A, ADMIN, B, buatDataUji } from "../data-uji";

const sebagai = (p: Pengguna | null) =>
  vi.mocked(ambilSesi).mockResolvedValue(p);

let id = "";
const ctx = () => ({ params: Promise.resolve({ id }) });

const ambilDetail = () =>
  GET(new Request(`http://localhost/api/v1/laporan/${id}`), ctx());
const ubah = () =>
  PATCH(
    new Request(`http://localhost/api/v1/laporan/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tersedia: false }),
    }),
    ctx()
  );
const hapus = () =>
  DELETE(
    new Request(`http://localhost/api/v1/laporan/${id}`, { method: "DELETE" }),
    ctx()
  );

beforeEach(async () => {
  id = String((await buatDataUji()).id);
});

describe("GET /api/v1/laporan/{id} — Matriks Akses & Anti-IDOR", () => {
  it.each<{ nama: string; p: Pengguna | null; status: number }>([
    { nama: "tanpa sesi", p: null, status: 401 },
    { nama: "pengguna lain B (IDOR)", p: B, status: 404 },
    { nama: "pemilik A", p: A, status: 200 },
    { nama: "admin", p: ADMIN, status: 200 },
  ])("$nama menghasilkan $status tanpa kebocoran saat ditolak", async ({ p, status }) => {
    sebagai(p);
    const res = await ambilDetail();
    expect(res.status).toBe(status);
    if (status >= 400) {
      expect(res.headers.get("Content-Type")).toContain(
        "application/problem+json"
      );
      expect(await res.text()).not.toContain("milik A");
    }
  });
});

describe("PATCH /api/v1/laporan/{id} — Matriks Akses & Anti-IDOR", () => {
  it.each<{ nama: string; p: Pengguna | null; status: number }>([
    { nama: "tanpa sesi", p: null, status: 401 },
    { nama: "pengguna lain B (IDOR)", p: B, status: 404 },
    { nama: "pemilik A", p: A, status: 200 },
    { nama: "admin", p: ADMIN, status: 200 },
  ])("$nama menghasilkan $status", async ({ p, status }) => {
    sebagai(p);
    const res = await ubah();
    expect(res.status).toBe(status);
  });
});

describe("DELETE /api/v1/laporan/{id} — Matriks Akses & Anti-IDOR", () => {
  it.each<{ nama: string; p: Pengguna | null; status: number }>([
    { nama: "tanpa sesi", p: null, status: 401 },
    { nama: "pengguna lain B (IDOR)", p: B, status: 404 },
    { nama: "pemilik A", p: A, status: 204 },
    { nama: "admin", p: ADMIN, status: 204 },
  ])("$nama menghasilkan $status", async ({ p, status }) => {
    sebagai(p);
    expect((await hapus()).status).toBe(status);
  });
});

describe("GET /api/v1/pengguna — Matriks RBAC", () => {
  it.each<[Pengguna | null, number]>([
    [null, 401],
    [A, 403],
    [ADMIN, 200],
  ])("sesi %o menghasilkan %i tanpa kebocoran email saat ditolak", async (p, status) => {
    sebagai(p);
    const res = await daftarPengguna();
    expect(res.status).toBe(status);
    if (status >= 400) {
      expect(res.headers.get("Content-Type")).toContain(
        "application/problem+json"
      );
      expect(await res.text()).not.toContain("@contoh.test");
    }
  });
});
