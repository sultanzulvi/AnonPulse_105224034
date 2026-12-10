export default function MemuatDetailLaporan() {
  return (
    <div className="space-y-6" aria-busy="true">
      <p className="sr-only">Memuat detail laporan...</p>
      <div className="h-5 w-40 animate-pulse rounded bg-zinc-800" />
      <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-6 space-y-4">
        <div className="h-6 w-32 animate-pulse rounded-full bg-zinc-800" />
        <div className="h-8 w-2/3 animate-pulse rounded bg-zinc-800" />
        <div className="h-20 w-full animate-pulse rounded bg-zinc-900" />
      </div>
    </div>
  );
}
