"use server";

import { z } from "zod";
import { revalidatePath, updateTag } from "next/cache";
import { Prisma } from "../../../generated/prisma/client";
import { ambilSesi } from "@/lib/dal";
import { catatKejadian } from "@/lib/log-keamanan";
import { boleh } from "@/lib/otorisasi";
import { daftarKategoriLaporan } from "@/lib/skema";
import { buatLaporanMilik, hapusLaporanMilik } from "@/lib/layanan/laporan";

export type StatusAksi = { pesan?: string };

const IdLaporan = z.coerce.number().int().positive();

// Skema validasi formulir tanpa pemilikId (pemilikId selalu berasal dari sesi)
const skemaBuatLaporanDasbor = z.object({
  judul: z
    .string()
    .trim()
    .min(3, "Judul minimal 3 karakter")
    .max(100, "Judul maksimal 100 karakter"),
  kategori: z.enum(daftarKategoriLaporan).default("lainnya"),
  deskripsi: z
    .string()
    .trim()
    .min(10, "Deskripsi minimal 10 karakter")
    .max(1000, "Deskripsi maksimal 1000 karakter"),
  lokasiKejadian: z
    .string()
    .trim()
    .min(3, "Lokasi minimal 3 karakter")
    .max(150)
    .optional(),
  tanggalKejadian: z.coerce.date().optional(),
  tersedia: z.stringbool().default(true),
});

export async function hapusLaporan(
  _s: StatusAksi,
  fd: FormData,
): Promise<StatusAksi> {
  const p = await ambilSesi(); // 1. sesi
  if (!p) {
    catatKejadian("authz.denied", {
      account: "anonymous",
      route: "action:dasbor/hapusLaporan",
      result: "denied",
      reason: "unauthenticated",
    });
    return { pesan: "Silakan masuk terlebih dahulu." };
  }

  const id = IdLaporan.safeParse(fd.get("id")); // 2. validasi
  if (!id.success) return { pesan: "ID laporan tidak valid." };

  try {
    const terhapus = await hapusLaporanMilik(p, id.data); // 3. kepemilikan di kueri
    if (!terhapus) {
      catatKejadian("authz.denied", {
        account: p.id,
        route: "action:dasbor/hapusLaporan",
        result: "denied",
        reason: "idor_or_not_found",
        targetId: id.data,
      });
      return { pesan: "Laporan tidak ditemukan." };
    }
  } catch (e) {
    if (
      e instanceof Prisma.PrismaClientKnownRequestError &&
      e.code === "P2003"
    ) {
      return {
        pesan: "Laporan tidak dapat dihapus karena masih memiliki tindak lanjut.",
      };
    }
    throw e;
  }

  if (p.peran === "ADMIN") {
    catatKejadian("admin.action", {
      account: p.id,
      route: "action:dasbor/hapusLaporan",
      result: "success",
      reason: "laporan_deleted",
      targetId: id.data,
    });
  }

  revalidatePath("/dasbor");
  revalidatePath("/pantau");
  updateTag("laporan");
  return { pesan: "Laporan dihapus." };
}

export async function buatLaporan(
  _s: StatusAksi,
  fd: FormData,
): Promise<StatusAksi> {
  const p = await ambilSesi(); // 1. sesi
  if (!p) {
    catatKejadian("authz.denied", {
      account: "anonymous",
      route: "action:dasbor/buatLaporan",
      result: "denied",
      reason: "unauthenticated",
    });
    return { pesan: "Silakan masuk terlebih dahulu." };
  }

  if (!boleh(p, "laporan:buat")) {
    catatKejadian("authz.denied", {
      account: p.id,
      route: "action:dasbor/buatLaporan",
      result: "denied",
      reason: "forbidden_role",
    });
    return { pesan: "Akses ditolak." }; // 2. izin
  }

  const mentah = Object.fromEntries(fd);
  if (mentah.tanggalKejadian === "") delete mentah.tanggalKejadian;
  if (mentah.lokasiKejadian === "") delete mentah.lokasiKejadian;

  const h = skemaBuatLaporanDasbor.safeParse(mentah); // 3. validasi tanpa pemilikId
  if (!h.success) return { pesan: "Periksa kembali isian formulir." };

  try {
    await buatLaporanMilik(p, h.data); // 4. mutasi dengan pemilikId dari sesi
  } catch (e) {
    if (
      e instanceof Prisma.PrismaClientKnownRequestError &&
      e.code === "P2002"
    ) {
      return { pesan: "Judul laporan sudah terdaftar." };
    }
    throw e;
  }

  revalidatePath("/dasbor");
  revalidatePath("/pantau");
  updateTag("laporan");
  return { pesan: "Laporan tersimpan." };
}
