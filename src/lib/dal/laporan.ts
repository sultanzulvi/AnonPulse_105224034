import "server-only";
import { prisma } from "@/lib/prisma";

// AMAN: query builder selalu mengirim nilai sebagai parameter prepared statement
export async function cariLaporan(q: string) {
  return prisma.laporan.findMany({
    where: {
      tersedia: true,
      judul: { contains: q, mode: "insensitive" },
    },
    select: { id: true, judul: true, kategori: true, tersedia: true },
    take: 50,
  });
}

// AMAN juga: ${pola} pada tagged template $queryRaw menjadi parameter prepared statement
export async function cariLaporanRaw(q: string) {
  const pola = `%${q}%`;
  return prisma.$queryRaw<
    { id: number; judul: string; kategori: string; tersedia: boolean }[]
  >`
    SELECT id, judul, kategori, tersedia FROM "Laporan"
    WHERE tersedia = true AND judul ILIKE ${pola}`;
}
