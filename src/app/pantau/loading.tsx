export default function MemuatPantau() {
  return (
    <main className="space-y-6" aria-busy="true">
      <p className="sr-only">Memuat daftar pantau laporan…</p>
      <div className="space-y-2">
        <div className="h-8 w-56 animate-pulse rounded bg-zinc-800" />
        <div className="h-4 w-80 animate-pulse rounded bg-zinc-900" />
        <div className="h-12 w-full animate-pulse rounded-lg border border-zinc-800 bg-zinc-900/60" />
      </div>
      <ul className="grid grid-cols-1 gap-4">
        {[1, 2, 3].map((n) => (
          <li
            key={n}
            className="h-40 animate-pulse rounded-xl border border-zinc-800 bg-zinc-950/50"
          />
        ))}
      </ul>
    </main>
  );
}
