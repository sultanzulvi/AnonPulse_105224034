import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { catatKejadian, samarkanEmail } from "./log-keamanan";

describe("log-keamanan", () => {
  it("samarkanEmail menyamarkan bagian lokal email kecuali huruf pertama", () => {
    expect(samarkanEmail("ani@contoh.test")).toBe("a***@contoh.test");
    expect(samarkanEmail("budi@uji.local")).toBe("b***@uji.local");
  });

  it("catatKejadian menulis satu baris JSON terstruktur ke console.warn", () => {
    const spy = vi.spyOn(console, "warn").mockImplementation(() => {});
    catatKejadian("login_gagal", {
      email: samarkanEmail("budi@uji.local"),
      rute: "/sign-in/email",
    });

    expect(spy).toHaveBeenCalledTimes(1);
    const payload = JSON.parse(String(spy.mock.calls[0]?.[0]));
    expect(payload.jenis).toBe("login_gagal");
    expect(payload.email).toBe("b***@uji.local");
    expect(payload.rute).toBe("/sign-in/email");
    expect(typeof payload.waktu).toBe("string");
    spy.mockRestore();
  });
});
