import { revalidateTag } from "next/cache";
import { Prisma } from "../../../../../../../generated/prisma/client";
import { ambilSesi } from "@/lib/dal";
import { ambilIpDariHeaders, catatKejadian } from "@/lib/log-keamanan";
import { boleh } from "@/lib/otorisasi";
import { prisma } from "@/lib/prisma";
import {
  bacaId,
  bacaJson,
  problem,
  problemInternal,
  problemValidasi,
} from "@/lib/problem";
import { skemaPostTindakLanjut } from "@/lib/skema";
import { buatTindakLanjutBertandaTangan } from "@/lib/crypto/alur-laporan";
import { ambilKonteksPenandaTanganAktif } from "@/lib/crypto/runtime-kunci";

type RouteContext = {
  params: Promise<{ id: string }>;
};

const kolomTindakLanjutApi = {
  id: true,
  laporanId: true,
  petugas: true,
  tahap: true,
  catatan: true,
  keyIdTandaTangan: true,
  ditandatanganiPada: true,
  dibuatPada: true,
} as const;

// GET /api/v1/laporan/{id}/tindak-lanjut (publik baca-saja untuk pemantauan progres anonim)
export async function GET(_request: Request, { params }: RouteContext) {
  const { id: rawId } = await params;
  const cekId = bacaId(rawId);
  if (!cekId.ok) return cekId.response;

  try {
    const laporan = await prisma.laporan.findUnique({
      where: { id: cekId.id },
      select: {
        id: true,
        tindakLanjut: {
          select: kolomTindakLanjutApi,
          orderBy: { dibuatPada: "desc" },
        },
      },
    });

    if (!laporan) {
      return problem(404, "Not Found", {
        detail: `Laporan dengan ID ${cekId.id} tidak ditemukan.`,
      });
    }

    return Response.json({
      data: laporan.tindakLanjut,
      meta: {
        laporanId: laporan.id,
        total: laporan.tindakLanjut.length,
      },
    });
  } catch {
    return problemInternal();
  }
}

// POST /api/v1/laporan/{id}/tindak-lanjut (khusus ADMIN / Tim Investigasi, bertanda tangan Ed25519)
export async function POST(request: Request, { params }: RouteContext) {
  const ip = ambilIpDariHeaders(request.headers);
  const p = await ambilSesi();
  if (!p) {
    catatKejadian("authz.denied", {
      account: "anonymous",
      ip,
      route: "POST /api/v1/laporan/[id]/tindak-lanjut",
      result: "denied",
      reason: "unauthenticated",
    });
    return problem(401, "Unauthorized", {
      detail: "Silakan masuk terlebih dahulu.",
    });
  }
  if (!boleh(p, "laporan:kelola-semua")) {
    catatKejadian("authz.denied", {
      account: p.id,
      ip,
      route: "POST /api/v1/laporan/[id]/tindak-lanjut",
      result: "denied",
      reason: "forbidden_role",
    });
    return problem(403, "Forbidden", {
      detail: "Hanya Tim Investigasi (ADMIN) yang dapat mencatat tindak lanjut.",
    });
  }

  const { id: rawId } = await params;
  const cekId = bacaId(rawId);
  if (!cekId.ok) return cekId.response;

  const body = await bacaJson(request);
  if (!body.ok) return body.response;

  const hasil = skemaPostTindakLanjut.safeParse(body.data);
  if (!hasil.success) {
    return problemValidasi(hasil.error);
  }

  try {
    const induk = await prisma.laporan.findUnique({
      where: { id: cekId.id },
      select: { id: true, token: true },
    });
    if (!induk) {
      return problem(404, "Not Found", {
        detail: "Laporan induk tidak ditemukan.",
      });
    }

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

    const dibuat = await prisma.tindakLanjut.create({
      data: {
        laporanId: induk.id,
        petugas: hasil.data.petugas,
        tahap: hasil.data.tahap,
        catatan: hasil.data.catatan,
        tandaTangan: bertandaTangan.tandaTangan,
        keyIdTandaTangan: bertandaTangan.kidSig,
        ditandatanganiPada: new Date(bertandaTangan.payload.waktuDiterimaServer),
      },
      select: kolomTindakLanjutApi,
    });

    catatKejadian("admin.action", {
      account: p.id,
      ip,
      route: "POST /api/v1/laporan/[id]/tindak-lanjut",
      result: "success",
      reason: "tindak_lanjut_created",
      targetId: induk.id,
      kid: bertandaTangan.kidSig,
    });

    revalidateTag("laporan", "max");

    return Response.json(
      { data: dibuat },
      {
        status: 201,
        headers: {
          Location: `/api/v1/laporan/${induk.id}/tindak-lanjut`,
        },
      }
    );
  } catch (e) {
    if (
      e instanceof Prisma.PrismaClientKnownRequestError &&
      e.code === "P2002"
    ) {
      return problem(409, "Conflict", {
        detail: "Petugas ini sudah memberikan catatan pada laporan tersebut.",
        errors: {
          petugas: ["Petugas ini sudah memberikan catatan pada laporan ini."],
        },
      });
    }
    return problemInternal();
  }
}
