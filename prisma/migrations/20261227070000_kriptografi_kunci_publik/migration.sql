-- AlterTable: kolom opsional kriptografi kunci publik v0.3 (X25519 hibrida & Ed25519)
ALTER TABLE "Laporan"
  ADD COLUMN IF NOT EXISTS "paketHibrida" TEXT,
  ADD COLUMN IF NOT EXISTS "keyIdEnkripsi" TEXT,
  ADD COLUMN IF NOT EXISTS "hashLaporan" TEXT,
  ADD COLUMN IF NOT EXISTS "buktiTerima" TEXT,
  ADD COLUMN IF NOT EXISTS "tandaTanganBukti" TEXT,
  ADD COLUMN IF NOT EXISTS "keyIdTandaTangan" TEXT;

ALTER TABLE "TindakLanjut"
  ADD COLUMN IF NOT EXISTS "tandaTangan" TEXT,
  ADD COLUMN IF NOT EXISTS "keyIdTandaTangan" TEXT,
  ADD COLUMN IF NOT EXISTS "ditandatanganiPada" TIMESTAMP(3);
