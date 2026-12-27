import { test, expect } from "@playwright/test";

test.use({ storageState: "playwright/.auth/pengguna1.json" });

test("pengguna menambah laporan dan melihatnya di halaman pantau", async ({
  page,
}) => {
  const judulBaru = "Lampu taman tenaga surya koridor barat";

  await page.goto("/lapor");
  await page.getByLabel("Judul Laporan *").fill(judulBaru);
  await page.getByLabel("Kategori Insiden *").selectOption("fasilitas");
  await page
    .getByLabel("Kronologi Lengkap *")
    .fill("Data sintetis dari uji E2E Playwright untuk verifikasi alur inti.");
  await page.getByRole("button", { name: "Kirim Laporan" }).click();

  await expect(page.getByText("Laporan tersimpan.")).toBeVisible();

  await page.goto("/pantau");
  await expect(
    page.getByRole("heading", { name: judulBaru }),
  ).toBeVisible();
});
