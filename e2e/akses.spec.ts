import { test, expect } from "@playwright/test";

test.describe("tanpa login", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("GET /lapor dialihkan ke /masuk", async ({ page }) => {
    await page.goto("/lapor");
    await expect(page).toHaveURL(/\/masuk/);
  });

  test("POST /api/v1/laporan ditolak 401 dan tidak menambah data di basis data", async ({
    page,
  }) => {
    const sebelum = await page.request.get("/api/v1/laporan");
    expect(sebelum.status()).toBe(200);
    const totalSebelum = (await sebelum.json()).meta.total as number;

    const res = await page.request.post("/api/v1/laporan", {
      data: {
        judul: "Laporan tanpa sesi yang harus ditolak",
        kategori: "fasilitas",
        deskripsi: "Permintaan anonim tanpa cookie sesi yang sah.",
      },
    });
    expect(res.status()).toBe(401);

    const sesudah = await page.request.get("/api/v1/laporan");
    expect(sesudah.status()).toBe(200);
    const bodySesudah = await sesudah.json();
    expect(bodySesudah.meta.total).toBe(totalSebelum);
    expect(JSON.stringify(bodySesudah)).not.toContain(
      "Laporan tanpa sesi yang harus ditolak",
    );
  });
});

test.describe("sebagai pengguna1", () => {
  test.use({ storageState: "playwright/.auth/pengguna1.json" });

  test("GET /api/v1/pengguna ditolak 403 dan tidak memuat email", async ({
    page,
  }) => {
    const res = await page.request.get("/api/v1/pengguna");
    expect(res.status()).toBe(403);
    expect(await res.text()).not.toContain("@uji.local");
  });

  test("GET /api/v1/laporan/9002 ditolak 404 dan tidak memuat judul milik pengguna2", async ({
    page,
  }) => {
    const res = await page.request.get("/api/v1/laporan/9002");
    expect(res.status()).toBe(404);
    expect(await res.text()).not.toContain("Komposter kampus gedung B");
  });
});

test.describe("sebagai admin (kontrol positif)", () => {
  test.use({ storageState: "playwright/.auth/admin.json" });

  test("GET /api/v1/pengguna menghasilkan 200", async ({ page }) => {
    const res = await page.request.get("/api/v1/pengguna");
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.data.map((u: { email: string }) => u.email)).toEqual(
      expect.arrayContaining([
        "pengguna1@uji.local",
        "pengguna2@uji.local",
        "admin@uji.local",
      ]),
    );
  });
});
