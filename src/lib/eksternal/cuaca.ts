import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { z } from "zod";

const SkemaCuaca = z.object({
  current: z.object({
    time: z.string(),
    temperature_2m: z.number(),
  }),
});

export type Cuaca = { suhuC: number; waktu: string };

const BATAS_WAKTU_MS = 5000;

/**
 * Mengambil data suhu terkini dari Open-Meteo (tanpa kunci API; URL dikonfigurasi lewat CUACA_API_URL).
 * Menangani 4 jenis kegagalan secara aman (mengembalikan null tanpa menjatuhkan halaman):
 * 1. Timeout (> 5 detik via AbortSignal.timeout)
 * 2. Status HTTP gagal (5xx / 429 / non-2xx)
 * 3. Format respons JSON berubah / tidak memenuhi skema Zod
 * 4. Gangguan jaringan / DNS (TypeError)
 */
export async function ambilCuaca(
  lat = -6.23,
  lon = 106.78
): Promise<Cuaca | null> {
  const url = new URL(
    process.env.CUACA_API_URL ?? "https://api.open-meteo.com/v1/forecast"
  );
  url.searchParams.set("latitude", String(lat));
  url.searchParams.set("longitude", String(lon));
  url.searchParams.set("current", "temperature_2m");
  url.searchParams.set("timezone", "Asia/Jakarta");

  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(BATAS_WAKTU_MS) });
    if (!res.ok) {
      console.error("cuaca: status", res.status);
      return null;
    }

    const mentah: unknown = await res.json();
    const hasil = SkemaCuaca.safeParse(mentah);
    if (!hasil.success) {
      console.error("cuaca: format respons berubah");
      return null;
    }

    const { temperature_2m, time } = hasil.data.current;
    return { suhuC: temperature_2m, waktu: time };
  } catch (e) {
    // TimeoutError (> 5 detik), SyntaxError (JSON rusak), atau TypeError (jaringan/DNS)
    console.error("cuaca: gagal", (e as Error).name);
    return null;
  }
}

/**
 * Data bersama tercache untuk komponen UI publik (kompatibel dengan cacheComponents: true).
 * Tidak pernah membaca cookies(), headers(), atau data sesi pengguna.
 */
export async function ambilCuacaKampusTercache(
  lat = -6.23,
  lon = 106.78
): Promise<Cuaca | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag("cuaca-kampus");

  return ambilCuaca(lat, lon);
}
