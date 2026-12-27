"use server";

import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { Prisma } from "../../../generated/prisma/client";
import { ambilSesi } from "@/lib/dal";
import { catatKejadian } from "@/lib/log-keamanan";
import { cakupanLaporan } from "@/lib/otorisasi";
import { prisma } from "@/lib/prisma";
import { skemaLaporan } from "@/lib/skema";

export type FormState = {
  sukses?: boolean;
  pesan?: string;
  galat?: Record<string, string[]>;
};

export async function hapusLaporan(id: number) {
  const p = await ambilSesi(); // 1. wajib sesi valid di server
  if (!p) {
    redirect("/masuk");
  }

  if (!Number.isInteger(id) || id <= 0) {
    return;
  }

  const cakupan = cakupanLaporan(p);

  // 2. pastikan objek berada dalam cakupan kepemilikan sebelum mutasi apa pun
  const target = await prisma.laporan.findFirst({
    where: { id, ...cakupan },
    select: { id: true },
  });

  if (!target) {
    catatKejadian("authz.denied", {
      account: p.id,
      route: "action:pantau/hapusLaporan",
      result: "denied",
      reason: "idor_or_not_found",
      targetId: id,
    });
    return;
  }

  await prisma.$transaction([
    prisma.tindakLanjut.deleteMany({
      where: { laporanId: target.id },
    }),
    prisma.laporan.deleteMany({
      where: { id: target.id, ...cakupan },
    }),
  ]);

  if (p.peran === "ADMIN") {
    catatKejadian("admin.action", {
      account: p.id,
      route: "action:pantau/hapusLaporan",
      result: "success",
      reason: "laporan_deleted",
      targetId: target.id,
    });
  }

  revalidatePath("/pantau");
  revalidatePath("/dasbor");
  updateTag("laporan");
  redirect("/pantau");
}

export async function ubahLaporan(
  id: number,
  _prev: FormState,
  formData: FormData
): Promise<FormState> {
  const p = await ambilSesi(); // 1. wajib sesi valid di server
  if (!p) {
    return { pesan: "Silakan masuk terlebih dahulu." };
  }

  if (!Number.isInteger(id) || id <= 0) {
    return { pesan: "ID laporan tidak valid." };
  }

  const hasil = skemaLaporan.safeParse(Object.fromEntries(formData));
  if (!hasil.success) {
    return { galat: z.flattenError(hasil.error).fieldErrors };
  }

  const cakupan = cakupanLaporan(p);

  try {
    // 2. kepemilikan ditegakkan secara atomik pada klausa WHERE updateMany
    const { count } = await prisma.laporan.updateMany({
      where: { id, ...cakupan },
      data: hasil.data,
    });

    if (count === 0) {
      catatKejadian("authz.denied", {
        account: p.id,
        route: "action:pantau/ubahLaporan",
        result: "denied",
        reason: "idor_or_not_found",
        targetId: id,
      });
      return { pesan: "Laporan tidak ditemukan." };
    }
  } catch (e) {
    if (
      e instanceof Prisma.PrismaClientKnownRequestError &&
      e.code === "P2002"
    ) {
      return { galat: { judul: ["Judul laporan sudah terdaftar"] } };
    }
    return { pesan: "Terjadi kesalahan saat menyimpan perubahan laporan." };
  }

  revalidatePath("/pantau");
  revalidatePath(`/pantau/${id}`);
  revalidatePath("/dasbor");
  updateTag("laporan");
  return { sukses: true, pesan: "Perubahan laporan disimpan." };
}
