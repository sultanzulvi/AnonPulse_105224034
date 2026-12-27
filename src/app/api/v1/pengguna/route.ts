import { ambilSesi } from "@/lib/dal";
import { ambilIpDariHeaders, catatKejadian } from "@/lib/log-keamanan";
import { boleh } from "@/lib/otorisasi";
import { problem, problemInternal } from "@/lib/problem";
import { prisma } from "@/lib/prisma";

// GET /api/v1/pengguna (khusus ADMIN)
export async function GET(request?: Request) {
  const ip = ambilIpDariHeaders(request?.headers);
  const p = await ambilSesi();
  if (!p) {
    catatKejadian("authz.denied", {
      account: "anonymous",
      ip,
      route: "/api/v1/pengguna",
      result: "denied",
      reason: "unauthenticated",
    });
    return problem(401, "Unauthorized", {
      detail: "Silakan masuk terlebih dahulu.",
    });
  }

  if (!boleh(p, "pengguna:lihat")) {
    catatKejadian("authz.denied", {
      account: p.id,
      ip,
      route: "/api/v1/pengguna",
      result: "denied",
      reason: "forbidden_role",
    });
    return problem(403, "Forbidden", {
      detail: "Peran Anda tidak memiliki izin ini.",
    });
  }

  try {
    const data = await prisma.user.findMany({
      select: { id: true, name: true, email: true, role: true }, // DTO minimal
      orderBy: { createdAt: "asc" },
    });

    return Response.json({ data });
  } catch {
    return problemInternal();
  }
}
