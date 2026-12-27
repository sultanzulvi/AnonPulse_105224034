import { describe, expect, it } from "vitest";
import { bacaGalatApi, terjemahkanProblem } from "./terjemah-problem";

describe("terjemahkanProblem & bacaGalatApi (RFC 9457 klien)", () => {
  it("menerjemahkan 422 Problem Details beserta field errors", () => {
    const hasil = terjemahkanProblem({
      type: "about:blank",
      title: "Unprocessable Content",
      status: 422,
      detail: "Isi permintaan tidak memenuhi aturan validasi.",
      errors: { judul: ["Judul minimal 5 karakter"] },
    });
    expect(hasil.pesan).toBe("Isi permintaan tidak memenuhi aturan validasi.");
    expect(hasil.galatField).toEqual({ judul: ["Judul minimal 5 karakter"] });
  });

  it("menyembunyikan detail teknis pada galat 500", () => {
    const hasil = terjemahkanProblem({
      status: 500,
      detail: "PrismaClientKnownRequestError: stack trace internal",
    });
    expect(hasil.pesan).toBe(
      "Terjadi gangguan pada server. Silakan coba lagi beberapa saat."
    );
    expect(hasil.pesan).not.toContain("Prisma");
  });

  it("membaca respons application/problem+json 503 dengan aman", async () => {
    const res = new Response(
      JSON.stringify({
        type: "about:blank",
        title: "Service Unavailable",
        status: 503,
        detail: "Layanan cuaca belum dapat dihubungi. Coba lagi beberapa saat.",
      }),
      {
        status: 503,
        headers: { "Content-Type": "application/problem+json" },
      }
    );
    const hasil = await bacaGalatApi(res);
    expect(hasil.pesan).toContain("Layanan cuaca belum dapat dihubungi");
  });
});
