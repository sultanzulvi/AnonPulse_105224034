"use server";

import { z } from "zod";
import { revalidatePath, updateTag } from "next/cache";
import { Prisma } from "../../../generated/prisma/client";
import { ambilSesi } from "@/lib/dal";
import { catatKejadian } from "@/lib/log-keamanan";
import { boleh } from "@/lib/otorisasi";
import { prisma } from "@/lib/prisma";
import { skemaTindakLanjut } from "@/lib/skema";
import { buatTindakLanjutBertandaTangan } from "@/lib/crypto/alur-laporan";
import { ambilKonteksPenandaTanganAktif } from "@/lib/crypto/runtime-kunci";

export type StatusFormTindakLanjut = {
  pesan?: string;
  galat?: Record<string, string[]>;
};

export async function tambahTindakLanjut(
  laporanId: number,
  _prev: StatusFormTindakLanjut,
  formData: FormData
): Promise<StatusFormTindakLanjut> {
  const p = await ambilSesi(); // 1. wajib sesi valid
  if (!p) {
    return { pesan: "Silakan masuk terlebih dahulu." };
  }

  // 2. hanya ADMIN (Tim Investigasi) yang boleh mencatat tindak lanjut resmi
  if (!boleh(p, "laporan:kelola-semua")) {
    catatKejadian("authz.denied", {
      account: p.id,
      route: "action:pantau/tambahTindakLanjut",
      result: "denied",
      reason: "forbidden_role",
      targetId: laporanId,
    });
    return {
      pesan: "Akses ditolak. Hanya Tim Investigasi (ADMIN) yang dapat menambah tindak lanjut.",
    };
  }

  const hasil = skemaTindakLanjut.safeParse(Object.fromEntries(formData));
  if (!hasil.success) {
    return { galat: z.flattenError(hasil.error).fieldErrors };
  }

  const induk = await prisma.laporan.findUnique({
    where: { id: laporanId },
    select: { id: true, token: true },
  });
  if (!induk) {
    return { pesan: "Laporan induk tidak ditemukan." };
  }

  // Tandatangani catatan tindak lanjut kanonis dengan kunci privat Ed25519 aktif + jam server
  const { registri, kunciPrivatSigAktif } = ambilKonteksPenandaTanganAktif();
  const bertandaTangan = buatTindakLanjutBertandaTangan({
    laporanId: induk.id,
    kodeLaporan: induk.token,
    petugas: hasil.data.petugas,
    tahap: hasil.data.tahap,
    catatanMentah: hasil.data.catatan,
    registri,
    kunciPrivatSigAktif,
  });

  try {
    await prisma.tindakLanjut.create({
      data: {
        ...hasil.data,
        laporanId: induk.id,
        tandaTangan: bertandaTangan.tandaTangan,
        keyIdTandaTangan: bertandaTangan.kidSig,
        ditandatanganiPada: new Date(bertandaTangan.payload.waktuDiterimaServer),
      },
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError) {
      if (e.code === "P2002") {
        return {
          galat: {
            petugas: ["Petugas ini sudah memberikan catatan pada laporan ini"],
          },
        };
      }
      if (e.code === "P2003") {
        return { pesan: "Laporan induk tidak ditemukan." };
      }
    }
    return { pesan: "Terjadi kesalahan saat menyimpan catatan tindak lanjut." };
  }

  catatKejadian("admin.action", {
    account: p.id,
    route: "action:pantau/tambahTindakLanjut",
    result: "success",
    reason: "tindak_lanjut_created",
    targetId: induk.id,
    kid: bertandaTangan.kidSig,
  });

  revalidatePath(`/pantau/${laporanId}`);
  updateTag("laporan");
  return { pesan: "Catatan tindak lanjut tersimpan dan ditandatangani (Ed25519)." };
}

export async function hapusTindakLanjut(id: number, laporanId: number) {
  const p = await ambilSesi(); // 1. wajib sesi valid
  if (!p) return;

  // 2. hanya ADMIN yang boleh menghapus catatan tindak lanjut
  if (!boleh(p, "laporan:kelola-semua")) {
    catatKejadian("authz.denied", {
      account: p.id,
      route: "action:pantau/hapusTindakLanjut",
      result: "denied",
      reason: "forbidden_role",
      targetId: laporanId,
    });
    return;
  }

  await prisma.tindakLanjut.deleteMany({
    where: { id, laporanId },
  });
  catatKejadian("admin.action", {
    account: p.id,
    route: "action:pantau/hapusTindakLanjut",
    result: "success",
    reason: "tindak_lanjut_deleted",
    targetId: laporanId,
  });
  revalidatePath(`/pantau/${laporanId}`);
  updateTag("laporan");
}
