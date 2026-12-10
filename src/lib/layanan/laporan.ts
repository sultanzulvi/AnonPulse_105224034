import { cacheLife, cacheTag } from "next/cache";
import { prisma } from "@/lib/prisma";

// Data bersama: sama untuk semua pengunjung pada daftar pantau publik
export async function daftarLaporanPublik() {
  "use cache";
  cacheLife("hours");
  cacheTag("laporan");

  const laporan = await prisma.laporan.findMany({
    select: {
      id: true,
      token: true,
      judul: true,
      kategori: true,
      deskripsi: true,
      tersedia: true,
      lampiran: true,
      dibuatPada: true,
    },
    orderBy: { id: "asc" },
  });

  // Waktu pengambilan ikut tersimpan di cache sehingga perilaku cache dapat diamati
  return { laporan, diambilPada: new Date().toISOString() };
}
