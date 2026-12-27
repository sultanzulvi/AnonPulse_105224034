import { revalidateTag } from "next/cache";
import { Prisma } from "../../../../../../generated/prisma/client";
import { ambilSesi } from "@/lib/dal";
import { catatKejadian } from "@/lib/log-keamanan";
import { cakupanLaporan } from "@/lib/otorisasi";
import { hapusLaporanMilik } from "@/lib/layanan/laporan";
import { prisma } from "@/lib/prisma";
import {
  bacaId,
  bacaJson,
  problem,
  problemInternal,
  problemValidasi,
} from "@/lib/problem";
import { skemaPatchLaporan } from "@/lib/skema";
import { kolomLaporanApi } from "../route";

type RouteContext = {
  params: Promise<{ id: string }>;
};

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

  try {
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
  } catch {
    return problemInternal();
  }
}

// PATCH /api/v1/laporan/{id}
export async function PATCH(request: Request, { params }: RouteContext) {
  const p = await ambilSesi();
  if (!p) {
    return problem(401, "Unauthorized", {
      detail: "Silakan masuk terlebih dahulu.",
    });
  }

  const { id: rawId } = await params;
  const cekId = bacaId(rawId);
  if (!cekId.ok) return cekId.response;

  const body = await bacaJson(request);
  if (!body.ok) return body.response;

  const data = skemaPatchLaporan.safeParse(body.data);
  if (!data.success) {
    return problemValidasi(data.error, "Data tidak valid.");
  }

  // ADMIN boleh semua laporan; peran lain hanya laporan miliknya
  const cakupan = p.peran === "ADMIN" ? {} : { pemilikId: p.id };

  try {
    const { count } = await prisma.laporan.updateMany({
      where: { id: cekId.id, ...cakupan },
      data: data.data,
    });

    if (count === 0) {
      catatKejadian("akses_ditolak", {
        userId: p.id,
        laporanId: cekId.id,
        rute: "PATCH /api/v1/laporan/[id]",
      });
      return problem(404, "Not Found", {
        detail: "Laporan tidak ditemukan.",
      });
    }

    const diperbarui =
      typeof prisma.laporan.findFirst === "function"
        ? await prisma.laporan.findFirst({
            where: { id: cekId.id, ...cakupan },
            select: kolomLaporanApi,
          })
        : null;

    revalidateTag("laporan", "max");

    return Response.json({
      data: diperbarui ?? { id: cekId.id, ...data.data },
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
    return problemInternal();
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
    return problemInternal();
  }
}
