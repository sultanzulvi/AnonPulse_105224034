import { randomBytes } from "node:crypto";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import type { Peran } from "@/lib/otorisasi";
import type { KategoriLaporan } from "../generated/prisma/client";

function pastikanDbUji() {
  const url = process.env.DATABASE_URL ?? "";
  if (!url.includes("_uji")) {
    throw new Error(
      "DITOLAK: Fixture hanya boleh berjalan pada basis data yang memuat '_uji'.",
    );
  }
}

export async function bersihkanDb() {
  pastikanDbUji();
  await prisma.tindakLanjut.deleteMany();
  await prisma.laporan.deleteMany();
  await prisma.session.deleteMany();
  await prisma.account.deleteMany();
  await prisma.verification.deleteMany();
  await prisma.user.deleteMany();
}

export async function buatAkunUji(
  nama: string,
  peran: Peran = "PENGGUNA",
): Promise<{ id: string; email: string; peran: Peran }> {
  pastikanDbUji();
  const email = `${nama}@uji.local`;
  const password = process.env.SANDI_UJI ?? "Sandi-Uji-Lokal-2026!";

  const hasil = await auth.api.signUpEmail({
    body: { name: nama, email, password },
  });

  if (peran === "ADMIN") {
    await prisma.user.update({
      where: { id: hasil.user.id },
      data: { role: "ADMIN" },
    });
  }

  return { id: hasil.user.id, email, peran };
}

export async function buatLaporanUji(
  pemilikId: string,
  judul: string,
  kategori: KategoriLaporan = "fasilitas",
  id?: number,
) {
  pastikanDbUji();
  const token =
    id !== undefined
      ? `TKN-UJI-${id}`
      : `TKN-UJI-${randomBytes(4).toString("hex").toUpperCase()}`;

  return prisma.laporan.create({
    data: {
      ...(id !== undefined ? { id } : {}),
      token,
      judul,
      kategori,
      tanggalKejadian: new Date("2026-12-15T00:00:00.000Z"),
      lokasiKejadian: "Gedung Uji Kampus",
      deskripsi: "Data sintetis untuk pengujian otomatis Modul 12.",
      pernyataanSah: true,
      tersedia: true,
      pemilikId,
    },
  });
}
