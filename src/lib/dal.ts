import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { ambilIpDariHeaders, catatKejadian } from "@/lib/log-keamanan";
import type { Pengguna } from "@/lib/otorisasi";

export const ambilSesi = cache(async (): Promise<Pengguna | null> => {
  const sesi = await auth.api.getSession({ headers: await headers() });
  if (!sesi) return null;

  return {
    id: sesi.user.id,
    peran: sesi.user.role === "ADMIN" ? "ADMIN" : "PENGGUNA",
  };
});

// Untuk halaman: tanpa sesi dicatat sebagai authz.denied lalu dialihkan ke /masuk
export async function sesiWajib(rute = "/dasbor"): Promise<Pengguna> {
  const p = await ambilSesi();
  if (!p) {
    const ip = ambilIpDariHeaders(await headers());
    catatKejadian("authz.denied", {
      account: "anonymous",
      ip,
      route: rute,
      result: "denied",
      reason: "unauthenticated",
    });
    redirect("/masuk");
  }
  return p;
}
