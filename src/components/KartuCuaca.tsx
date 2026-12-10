import { ambilCuaca } from "@/lib/eksternal/cuaca";

// Server Component: berjalan saat permintaan (tidak di-cache)
export default async function KartuCuaca() {
  const cuaca = await ambilCuaca();

  if (!cuaca) {
    return (
      <p
        role="status"
        className="rounded-lg border border-amber-500/60 bg-amber-950/50 p-3 text-sm text-amber-200"
      >
        Data suhu kampus belum tersedia. Katalog tetap dapat digunakan.
      </p>
    );
  }

  return (
    <p className="rounded-lg border border-zinc-800 bg-zinc-900/70 p-3 text-sm text-zinc-200">
      Suhu di sekitar kampus: <strong className="text-emerald-400">{cuaca.suhuC} °C</strong>{" "}
      (data pukul {cuaca.waktu.slice(11)} WIB, sumber Open-Meteo)
    </p>
  );
}
