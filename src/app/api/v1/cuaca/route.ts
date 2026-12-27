import { z } from "zod";
import { ambilCuaca } from "@/lib/eksternal/cuaca";
import { problem } from "@/lib/problem";
import { skemaKueriCuaca } from "@/lib/skema";

export async function GET(request?: Request) {
  let lat: number | undefined;
  let lon: number | undefined;

  if (request) {
    const { searchParams } = new URL(request.url);
    const kueri = skemaKueriCuaca.safeParse(Object.fromEntries(searchParams));
    if (!kueri.success) {
      return problem(400, "Bad Request", {
        detail: "Parameter koordinat cuaca tidak valid.",
        errors: z.flattenError(kueri.error).fieldErrors,
      });
    }
    lat = kueri.data.lat;
    lon = kueri.data.lon;
  }

  const cuaca = await ambilCuaca(lat, lon);
  if (!cuaca) {
    return problem(503, "Service Unavailable", {
      detail: "Layanan cuaca belum dapat dihubungi. Coba lagi beberapa saat.",
    });
  }
  return Response.json(cuaca, {
    headers: { "Cache-Control": "no-store" },
  });
}
