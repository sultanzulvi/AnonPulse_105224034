import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  anonimkanAkun,
  catatKejadian,
  samarkanEmail,
} from "./log-keamanan";

describe("log-keamanan", () => {
  it("samarkanEmail dan anonimkanAkun menyamarkan/menghash email PII", () => {
    expect(samarkanEmail("ani@contoh.test")).toBe("a***@contoh.test");
    expect(samarkanEmail("budi@uji.local")).toBe("b***@uji.local");

    const akunA = anonimkanAkun("ani@contoh.test");
    const akunB = anonimkanAkun("ANI@contoh.test");
    expect(akunA).toMatch(/^acct_[0-9a-f]{12}$/);
    expect(akunA).toBe(akunB);
    expect(akunA).not.toContain("ani@contoh.test");
  });

  it("catatKejadian menulis satu baris JSON terstruktur berstempel UTC ke stdout", () => {
    const spy = vi.spyOn(console, "log").mockImplementation(() => {});

    catatKejadian("auth.login_failed", {
      account: "budi@uji.local",
      ip: "127.0.0.1",
      route: "/api/auth/sign-in/email",
      reason: "invalid_credentials",
    });

    expect(spy).toHaveBeenCalledTimes(1);
    const baris = String(spy.mock.calls[0]?.[0]);
    expect(baris).not.toContain("\n");

    const payload = JSON.parse(baris);
    expect(payload.time).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    expect(payload.level).toBe("warn");
    expect(payload.event).toBe("auth.login_failed");
    expect(payload.account).toMatch(/^acct_[0-9a-f]{12}$/);
    expect(payload.ip).toBe("127.0.0.1");
    expect(payload.route).toBe("/api/auth/sign-in/email");
    expect(payload.result).toBe("failure");
    expect(payload.reason).toBe("invalid_credentials");
    spy.mockRestore();
  });

  it("menyaring password, cookie, token, secret, plaintext laporan, dan CRLF injection", () => {
    const spy = vi.spyOn(console, "log").mockImplementation(() => {});

    const dummyHex = "0123456789abcdef".repeat(4);
    catatKejadian("authz.denied", {
      account: "penyerang@contoh.test",
      ip: "10.0.0.5\nFAKE LOG",
      route: "/api/v1/pengguna",
      reason:
        "forbidden Bearer rahasiaSuper123 better-auth.session_token=abcxyz999 oleh ani@contoh.test",
      password: "PasswordRahasia!123",
      token: "ANON-SECRET-TOKEN-9999",
      cookie: "session=rahasia",
      deskripsi: "Isi kronologi laporan sangat rahasia",
      secret: dummyHex,
    });

    const baris = String(spy.mock.calls[0]?.[0]);
    expect(baris).not.toContain("PasswordRahasia!123");
    expect(baris).not.toContain("ANON-SECRET-TOKEN-9999");
    expect(baris).not.toContain("session=rahasia");
    expect(baris).not.toContain("Isi kronologi laporan sangat rahasia");
    expect(baris).not.toContain("rahasiaSuper123");
    expect(baris).not.toContain("abcxyz999");
    expect(baris).not.toContain(dummyHex);
    expect(baris).not.toContain("ani@contoh.test");
    expect(baris).not.toContain("penyerang@contoh.test");
    expect(baris).not.toContain("\n");
    expect(baris).toContain("[REDACTED]");
    expect(baris).toContain("[REDACTED_EMAIL]");
    spy.mockRestore();
  });

  it("mendukung event auth.login_success dan admin.action", () => {
    const spy = vi.spyOn(console, "log").mockImplementation(() => {});

    catatKejadian("auth.login_success", {
      account: "u-admin",
      ip: "127.0.0.1",
      route: "/api/auth/sign-in/email",
      reason: "authenticated",
    });
    catatKejadian("admin.action", {
      account: "u-admin",
      ip: "127.0.0.1",
      route: "POST /api/v1/laporan/[id]/tindak-lanjut",
      reason: "tindak_lanjut_created",
      targetId: 7,
      kid: "sig-2026-01",
    });

    const loginOk = JSON.parse(String(spy.mock.calls[0]?.[0]));
    const adminAct = JSON.parse(String(spy.mock.calls[1]?.[0]));
    expect(loginOk.level).toBe("info");
    expect(loginOk.result).toBe("success");
    expect(adminAct.event).toBe("admin.action");
    expect(adminAct.targetId).toBe(7);
    expect(adminAct.kid).toBe("sig-2026-01");
    spy.mockRestore();
  });
});
