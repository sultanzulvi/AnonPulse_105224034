import { revalidateTag } from "next/cache";
import { Prisma } from "../../../../../../generated/prisma/client";
import { ambilSesi } from "@/lib/dal";
import { ambilIpDariHeaders, catatKejadian } from "@/lib/log-keamanan";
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
export async function GET(request: Request, { params }: RouteContext) {
  const ip = ambilIpDariHeaders(request.headers);
  const p = await ambilSesi();
  if (!p) {
    catatKejadian("authz.denied", {
      account: "anonymous",
      ip,
      route: "GET /api/v1/laporan/[id]",
      result: "denied",
      reason: "unauthenticated",
    });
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
      catatKejadian("authz.denied", {
        account: p.id,
        ip,
        route: "GET /api/v1/laporan/[id]",
        result: "denied",
        reason: "idor_or_not_found",
        targetId: cekId.id,
      });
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
  const ip = ambilIpDariHeaders(request.headers);
  const p = await ambilSesi();
  if (!p) {
    catatKejadian("authz.denied", {
      account: "anonymous",
      ip,
      route: "PATCH /api/v1/laporan/[id]",
      result: "denied",
      reason: "unauthenticated",
    });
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
      catatKejadian("authz.denied", {
        account: p.id,
        ip,
        route: "PATCH /api/v1/laporan/[id]",
        result: "denied",
        reason: "idor_or_not_found",
        targetId: cekId.id,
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

    if (p.peran === "ADMIN") {
      catatKejadian("admin.action", {
        account: p.id,
        ip,
        route: "PATCH /api/v1/laporan/[id]",
        result: "success",
        reason: "laporan_updated",
        targetId: cekId.id,
      });
    }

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
export async function DELETE(request: Request, { params }: RouteContext) {
  const ip = ambilIpDariHeaders(request.headers);
  const p = await ambilSesi();
  if (!p) {
    catatKejadian("authz.denied", {
      account: "anonymous",
      ip,
      route: "DELETE /api/v1/laporan/[id]",
      result: "denied",
      reason: "unauthenticated",
    });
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
      catatKejadian("authz.denied", {
        account: p.id,
        ip,
        route: "DELETE /api/v1/laporan/[id]",
        result: "denied",
        reason: "idor_or_not_found",
        targetId: cekId.id,
      });
      // tidak ada atau milik orang lain: jawaban sama agar ID tidak terkonfirmasi
      return problem(404, "Not Found", {
        detail: "Laporan tidak ditemukan.",
      });
    }

    if (p.peran === "ADMIN") {
      catatKejadian("admin.action", {
        account: p.id,
        ip,
        route: "DELETE /api/v1/laporan/[id]",
        result: "success",
        reason: "laporan_deleted",
        targetId: cekId.id,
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
