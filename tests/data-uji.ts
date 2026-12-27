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

export function pastikanDbUji() {
  const url = process.env.DATABASE_URL ?? "";
  if (!/produk_(uji|test)/.test(url)) {
    throw new Error(
      "BAHAYA: DATABASE_URL uji harus mengarah ke produk_uji atau produk_test!"
    );
  }
}

export async function buatDataUji() {
  pastikanDbUji();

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
