import { ambilCuacaKampusTercache } from "@/lib/eksternal/cuaca";

// Server Component: di-stream di dalam <Suspense> dengan cache data bersama ("minutes")
export default async function KartuCuaca() {
  const cuaca = await ambilCuacaKampusTercache();

  if (!cuaca) {
    return (
      <p
        role="status"
        className="rounded-lg border border-amber-500/60 bg-amber-950/50 p-3 text-sm text-amber-200"
      >
        Informasi kondisi cuaca kampus sedang tidak tersedia. Fitur pelaporan
        dan pemantauan tetap dapat digunakan.
      </p>
    );
  }

  return (
    <p
      role="status"
      className="rounded-lg border border-zinc-800 bg-zinc-900/70 p-3 text-sm text-zinc-200"
    >
      Kondisi lingkungan kampus: suhu{" "}
      <strong className="text-emerald-400">{cuaca.suhuC} °C</strong> (data pukul{" "}
      {cuaca.waktu.slice(11)} WIB, sumber Open-Meteo)
    </p>
  );
}
