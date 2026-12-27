import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({
  cacheLife: vi.fn(),
  cacheTag: vi.fn(),
}));

import { ambilCuaca } from "@/lib/eksternal/cuaca";

const balas = (fn: () => Promise<Response>) =>
  vi.stubGlobal("fetch", vi.fn(fn));

describe("ambilCuaca dengan fetch tiruan", () => {
  it("mengembalikan suhu dari respons valid", async () => {
    balas(async () =>
      Response.json({
        current: { time: "2026-10-16T15:30", temperature_2m: 31.2 },
      })
    );

    expect(await ambilCuaca()).toEqual({
      suhuC: 31.2,
      waktu: "2026-10-16T15:30",
    });
    expect(String(vi.mocked(fetch).mock.calls[0][0])).toContain(
      "current=temperature_2m"
    );
  });

  it("null bila layanan membalas 503 (5xx)", async () => {
    balas(async () => new Response("sibuk", { status: 503 }));
    expect(await ambilCuaca()).toBeNull();
  });

  it("null bila layanan membalas 429 (rate limit)", async () => {
    balas(async () => new Response("terlalu banyak", { status: 429 }));
    expect(await ambilCuaca()).toBeNull();
  });

  it("null bila format respons berubah", async () => {
    balas(async () => Response.json({ current: { temp: "panas" } }));
    expect(await ambilCuaca()).toBeNull();
  });

  it("null bila waktu tunggu habis (timeout)", async () => {
    balas(async () => {
      throw new DOMException("habis", "TimeoutError");
    });
    expect(await ambilCuaca()).toBeNull();
  });

  it("null bila terjadi gangguan jaringan / DNS", async () => {
    balas(async () => {
      throw new TypeError("fetch failed");
    });
    expect(await ambilCuaca()).toBeNull();
  });
});
