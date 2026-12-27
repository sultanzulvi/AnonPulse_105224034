import { revalidateTag } from "next/cache";
import { z } from "zod";
import { Prisma } from "../../../../../../generated/prisma/client";
import { ambilSesi } from "@/lib/dal";
import { catatKejadian } from "@/lib/log-keamanan";
import { cakupanLaporan } from "@/lib/otorisasi";
import { hapusLaporanMilik } from "@/lib/layanan/laporan";
import { prisma } from "@/lib/prisma";
import { bacaId, problem, problemValidasi } from "@/lib/problem";
import { daftarKategoriLaporan } from "@/lib/skema";
import { kolomLaporanApi } from "../route";

type RouteContext = {
  params: Promise<{ id: string }>;
};

const skemaIdPatch = z.coerce.number().int().positive();
const skemaUbahLaporan = z
  .strictObject({
    judul: z.string().trim().min(3, "Judul minimal 3 karakter").max(100, "Judul maksimal 100 karakter").optional(),
    kategori: z.enum(daftarKategoriLaporan).optional(),
    deskripsi: z.string().trim().min(10, "Deskripsi minimal 10 karakter").max(1000, "Deskripsi maksimal 1000 karakter").optional(),
    lokasiKejadian: z.string().trim().min(3, "Lokasi minimal 3 karakter").max(150).optional(),
    tersedia: z.boolean().optional(),
    lampiran: z.string().trim().nullable().optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: "Body PATCH tidak boleh kosong; sertakan minimal satu field yang ingin diubah.",
  });

// GET /api/v1/laporan/{id}
export async function GET(_request: Request, { params }: RouteContext) {
  const p = await ambilSesi();
  if (!p) {
    return problem(401, "Unauthorized", {
      detail: "Silakan masuk terlebih dahulu.",
    });
  }

  const { id: rawId } = await params;
  const cekId = bacaId(rawId);
  if (!cekId.ok) return cekId.response;

  const laporan = await prisma.laporan.findFirst({
    where: { id: cekId.id, ...cakupanLaporan(p) },
    select: kolomLaporanApi,
  });

  if (!laporan) {
    return problem(404, "Not Found", {
      detail: "Laporan tidak ditemukan.",
    });
  }

  return Response.json({ data: laporan });
}

// PATCH /api/v1/laporan/{id}
export async function PATCH(request: Request, { params }: RouteContext) {
  const p = await ambilSesi();
  if (!p) {
    return problem(401, "Unauthorized", {
      detail: "Silakan masuk terlebih dahulu.",
    });
  }

  const id = skemaIdPatch.safeParse((await params).id);
  const data = skemaUbahLaporan.safeParse(await request.json().catch(() => null));
  if (!id.success) {
    return problem(422, "Unprocessable Content", {
      detail: "Data tidak valid.",
    });
  }
  if (!data.success) {
    return problemValidasi(data.error, "Data tidak valid.");
  }

  // ADMIN boleh semua laporan; peran lain hanya laporan miliknya
  const cakupan = p.peran === "ADMIN" ? {} : { pemilikId: p.id };

  try {
    const { count } = await prisma.laporan.updateMany({
      where: { id: id.data, ...cakupan },
      data: data.data,
    });

    if (count === 0) {
      catatKejadian("akses_ditolak", {
        userId: p.id,
        laporanId: id.data,
        rute: "PATCH /api/v1/laporan/[id]",
      });
      return problem(404, "Not Found", {
        detail: "Laporan tidak ditemukan.",
      });
    }

    const diperbarui =
      typeof prisma.laporan.findFirst === "function"
        ? await prisma.laporan.findFirst({
            where: { id: id.data, ...cakupan },
            select: kolomLaporanApi,
          })
        : null;

    revalidateTag("laporan", "max");

    return Response.json({
      data: diperbarui ?? { id: id.data, ...data.data },
    });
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
    throw e;
  }
}

// DELETE /api/v1/laporan/{id}
export async function DELETE(_request: Request, { params }: RouteContext) {
  const p = await ambilSesi();
  if (!p) {
    return problem(401, "Unauthorized", {
      detail: "Silakan masuk terlebih dahulu.",
    });
  }

  const { id: rawId } = await params;
  const cekId = bacaId(rawId);
  if (!cekId.ok) return cekId.response;

  try {
    const terhapus = await hapusLaporanMilik(p, cekId.id);
    if (!terhapus) {
      catatKejadian("akses_ditolak", {
        userId: p.id,
        laporanId: cekId.id,
        rute: "DELETE /api/v1/laporan/[id]",
      });
      // tidak ada atau milik orang lain: jawaban sama agar ID tidak terkonfirmasi
      return problem(404, "Not Found", {
        detail: "Laporan tidak ditemukan.",
      });
    }

    revalidateTag("laporan", "max");
    return new Response(null, { status: 204 });
  } catch (e) {
    if (
      e instanceof Prisma.PrismaClientKnownRequestError &&
      e.code === "P2003"
    ) {
      return problem(409, "Conflict", {
        detail: "Laporan masih dirujuk oleh data tindak lanjut.",
      });
    }
    throw e;
  }
}
