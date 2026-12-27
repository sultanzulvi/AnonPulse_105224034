import { existsSync } from "node:fs";
import { resolve } from "node:path";

const envTestPath = resolve(process.cwd(), ".env.test");
if (!existsSync(envTestPath)) {
  console.error("DITOLAK: Berkas .env.test tidak ditemukan.");
  process.exit(1);
}

const rawUrl = process.env.DATABASE_URL ?? "";
if (!rawUrl) {
  console.error("DITOLAK: DATABASE_URL tidak terisi pada .env.test.");
  process.exit(1);
}

let dbName = "";
try {
  const parsed = new URL(rawUrl);
  dbName = parsed.pathname.replace(/^\/+/, "");
} catch {
  console.error("DITOLAK: Format DATABASE_URL pada .env.test tidak valid.");
  process.exit(1);
}

if (!dbName.includes("_uji")) {
  console.error(
    `DITOLAK: Nama basis data "${dbName}" tidak memuat "_uji". Operasi reset/seed dibatalkan untuk melindungi basis data pengembangan.`,
  );
  process.exit(1);
}

console.log(`Penjaga DB uji OK: target basis data "${dbName}".`);
