import { revalidateTag } from "next/cache";
import { z } from "zod";
import { Prisma } from "../../../../../generated/prisma/client";
import { ambilSesi } from "@/lib/dal";
import { boleh } from "@/lib/otorisasi";
import { prisma } from "@/lib/prisma";
import { cariLaporan } from "@/lib/dal/laporan";
import {
  bacaJson,
  problem,
  problemInternal,
  problemValidasi,
} from "@/lib/problem";
import { skemaKueriLaporan, skemaPostLaporan } from "@/lib/skema";
import { kirimLaporanTerenkripsi } from "@/lib/crypto/alur-laporan";
import { ambilKonteksPenandaTanganAktif } from "@/lib/crypto/runtime-kunci";

export const kolomLaporanApi = {
  id: true,
  token: true,
  judul: true,
  kategori: true,
  tanggalKejadian: true,
  lokasiKejadian: true,
  deskripsi: true,
  tersedia: true,
  lampiran: true,
  keyIdEnkripsi: true,
  keyIdTandaTangan: true,
  dibuatPada: true,
  diperbaruiPada: true,
} as const;

const petaUrutan = {
  id_asc: { id: "asc" as const },
  id_desc: { id: "desc" as const },
  terbaru: { dibuatPada: "desc" as const },
  terlama: { dibuatPada: "asc" as const },
};

// GET /api/v1/laporan?halaman=1&batas=10&kategori=pelecehan&urutan=id_asc
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const kueri = skemaKueriLaporan.safeParse(Object.fromEntries(searchParams));
  if (!kueri.success) {
    return problem(400, "Bad Request", {
      detail: "Parameter kueri tidak valid.",
      errors: z.flattenError(kueri.error).fieldErrors,
    });
  }

  const { halaman, batas, kategori, q, urutan } = kueri.data;

  try {
    // Pencarian berbasis parameter q (Modul 11 A05 — query builder berparameter)
    if (q !== undefined && q.length > 0) {
      const hasilCari = await cariLaporan(q);
      return Response.json(hasilCari);
    }

    const where = kategori ? { kategori } : {};

    const [data, total] = await prisma.$transaction([
      prisma.laporan.findMany({
        where,
        select: kolomLaporanApi,
        orderBy: petaUrutan[urutan],
        skip: (halaman - 1) * batas,
        take: batas,
      }),
      prisma.laporan.count({ where }),
    ]);

    return Response.json({ data, meta: { halaman, batas, total } });
  } catch {
    return problemInternal();
  }
}

// POST /api/v1/laporan
export async function POST(request: Request) {
  const p = await ambilSesi();
  if (!p) {
    return problem(401, "Unauthorized", {
      detail: "Silakan masuk terlebih dahulu.",
    });
  }
  if (!boleh(p, "laporan:buat")) {
    return problem(403, "Forbidden", {
      detail: "Peran Anda tidak memiliki izin ini.",
    });
  }

  const body = await bacaJson(request);
  if (!body.ok) return body.response;

  const hasil = skemaPostLaporan.safeParse(body.data);
  if (!hasil.success) {
    return problemValidasi(hasil.error);
  }

  try {
    const { registri, kunciPrivatSigAktif } = ambilKonteksPenandaTanganAktif();
    const hasilKripto = kirimLaporanTerenkripsi({
      kronologiMentah: hasil.data.deskripsi,
      registri,
      kunciPrivatSigAktif,
    });

    const dibuat = await prisma.laporan.create({
      data: {
        token: hasilKripto.kodeLaporan,
        judul: hasil.data.judul,
        kategori: hasil.data.kategori,
        tanggalKejadian: hasil.data.tanggalKejadian,
        lokasiKejadian: hasil.data.lokasiKejadian,
        deskripsi: hasil.data.deskripsi,
        tersedia: hasil.data.tersedia,
        lampiran: hasil.data.lampiran ?? null,
        pernyataanSah: true,
        paketHibrida: JSON.stringify(hasilKripto.paketHibrida),
        keyIdEnkripsi: hasilKripto.paketHibrida.kid,
        hashLaporan: hasilKripto.hashLaporan,
        buktiTerima: JSON.stringify(hasilKripto.buktiTerima.payload),
        tandaTanganBukti: hasilKripto.buktiTerima.tandaTangan,
        keyIdTandaTangan: hasilKripto.buktiTerima.kidSig,
        pemilikId: p.id,
      },
      select: kolomLaporanApi,
    });

    revalidateTag("laporan", "max");

    return Response.json(
      { data: dibuat },
      {
        status: 201,
        headers: {
          Location: `/api/v1/laporan/${dibuat.id}`,
        },
      }
    );
  } catch (e) {
    if (
      e instanceof Prisma.PrismaClientKnownRequestError &&
      e.code === "P2002"
    ) {
      return problem(409, "Conflict", {
        detail: "Judul laporan sudah terdaftar.",
        errors: { judul: ["Judul laporan sudah terdaftar."] },
      });
    }
    return problemInternal();
  }
}
