-- Sinkronisasi kolom Laporan yang sudah ada di prisma/schema.prisma sejak Modul 6
ALTER TABLE "Laporan"
  ADD COLUMN IF NOT EXISTS "diperbaruiPada" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN IF NOT EXISTS "lokasiKejadian" TEXT NOT NULL DEFAULT 'Lingkungan Kampus',
  ADD COLUMN IF NOT EXISTS "pernyataanSah" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "tanggalKejadian" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE "Laporan" ALTER COLUMN "kategori" SET DEFAULT 'lainnya';

DROP TYPE IF EXISTS "StatusLaporan";
