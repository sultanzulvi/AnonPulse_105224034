import { describe, expect, it } from "vitest";
import { z } from "zod";
import { bacaId, bacaJson, problem, problemValidasi } from "./problem";

describe("helper Problem Details & parser masukan API", () => {
  it("problem() mengembalikan status dan Content-Type application/problem+json", async () => {
    const res = problem(403, "Forbidden", { detail: "Akses ditolak." });
    expect(res.status).toBe(403);
    expect(res.headers.get("Content-Type")).toBe("application/problem+json");
    expect(await res.json()).toEqual({
      type: "about:blank",
      title: "Forbidden",
      status: 403,
      detail: "Akses ditolak.",
    });
  });

  it("problemValidasi() memetakan galat Zod ke status 422", async () => {
    const parsed = z.object({ judul: z.string().min(3) }).safeParse({ judul: "a" });
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      const res = problemValidasi(parsed.error);
      expect(res.status).toBe(422);
      const body = await res.json();
      expect(body.errors.judul).toHaveLength(1);
    }
  });

  it("bacaId() menerima bilangan bulat positif dan menolak string tidak sah", () => {
    expect(bacaId("42")).toEqual({ ok: true, id: 42 });
    const gagal = bacaId("0");
    expect(gagal.ok).toBe(false);
    if (!gagal.ok) expect(gagal.response.status).toBe(400);
  });

  it("bacaJson() menerima objek JSON, menolak array, dan menolak JSON rusak", async () => {
    const ok = await bacaJson(
      new Request("http://localhost/uji", {
        method: "POST",
        body: JSON.stringify({ judul: "Sah" }),
      }),
    );
    expect(ok).toEqual({ ok: true, data: { judul: "Sah" } });

    const arr = await bacaJson(
      new Request("http://localhost/uji", {
        method: "POST",
        body: JSON.stringify([1, 2]),
      }),
    );
    expect(arr.ok).toBe(false);
    if (!arr.ok) expect(arr.response.status).toBe(400);

    const rusak = await bacaJson(
      new Request("http://localhost/uji", { method: "POST", body: "{rusak" }),
    );
    expect(rusak.ok).toBe(false);
    if (!rusak.ok) expect(rusak.response.status).toBe(400);
  });
});
