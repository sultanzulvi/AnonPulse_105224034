import { prisma } from "@/lib/prisma";
import type { Pengguna } from "@/lib/otorisasi";

export const A: Pengguna = { id: "uji-a", peran: "PENGGUNA" };
export const B: Pengguna = { id: "uji-b", peran: "PENGGUNA" };
export const ADMIN: Pengguna = { id: "uji-admin", peran: "ADMIN" };

const akun = (p: Pengguna) => ({
  id: p.id,
  name: p.id,
  email: `${p.id}@contoh.test`,
  emailVerified: false,
  role: p.peran,
  createdAt: new Date(),
  updatedAt: new Date(),
});

export async function buatDataUji() {
  if (!process.env.DATABASE_URL?.includes("produk_test")) {
    throw new Error(
      "BAHAYA: buatDataUji hanya boleh berjalan pada basis data uji produk_test!",
    );
  }

  await prisma.tindakLanjut.deleteMany();
  await prisma.laporan.deleteMany();
  await prisma.user.deleteMany({
    where: { email: { endsWith: "@contoh.test" } },
  });
  await prisma.user.createMany({ data: [A, B, ADMIN].map(akun) });

  return prisma.laporan.create({
    data: {
      token: "TKN-UJI-MILIKA",
      judul: "Laporan insiden fasilitas laboratorium milik A",
      kategori: "fasilitas",
      tanggalKejadian: new Date("2026-11-15T00:00:00.000Z"),
      lokasiKejadian: "Laboratorium Komputer Lantai 2",
      deskripsi: "Data uji sintetis untuk verifikasi RBAC dan pencegahan IDOR.",
      pernyataanSah: true,
      tersedia: true,
      pemilikId: A.id,
    },
  });
}
