import { revalidateTag } from "next/cache";
import { Prisma } from "../../../../../../generated/prisma/client";
import { ambilSesi } from "@/lib/dal";
import { cakupanLaporan } from "@/lib/otorisasi";
import { hapusLaporanMilik } from "@/lib/layanan/laporan";
import { prisma } from "@/lib/prisma";
import { bacaId, bacaJson, problem, problemValidasi } from "@/lib/problem";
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

  const { id: rawId } = await params;
  const cekId = bacaId(rawId);
  if (!cekId.ok) return cekId.response;

  const body = await bacaJson(request);
  if (!body.ok) return body.response;

  const hasil = skemaPatchLaporan.safeParse(body.data);
  if (!hasil.success) {
    return problemValidasi(hasil.error);
  }

  try {
    const diperbarui = await prisma.laporan.updateMany({
      where: { id: cekId.id, ...cakupanLaporan(p) },
      data: hasil.data,
    });

    if (diperbarui.count === 0) {
      return problem(404, "Not Found", {
        detail: "Laporan tidak ditemukan.",
      });
    }

    const data = await prisma.laporan.findFirst({
      where: { id: cekId.id, ...cakupanLaporan(p) },
      select: kolomLaporanApi,
    });

    revalidateTag("laporan", "max");

    return Response.json({ data });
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
