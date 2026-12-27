import { Suspense } from "react";
import { notFound } from "next/navigation";
import Link from "next/link";
import { sesiWajib } from "@/lib/dal";
import { ambilLaporanMilik } from "@/lib/layanan/laporan";
import FormUbahLaporan from "@/components/FormUbahLaporan";

export default function EditLaporanPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <p className="mx-auto max-w-2xl text-sm text-zinc-400">
          Memuat formulir ubah laporan...
        </p>
      }
    >
      <KontenEditLaporan params={params} />
    </Suspense>
  );
}

async function KontenEditLaporan({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const p = await sesiWajib("/pantau/[id]/edit"); // wajib sesi valid di server
  const { id: rawId } = await params;
  const id = Number(rawId);

  if (!Number.isInteger(id) || id <= 0) {
    notFound();
  }

  // Kepemilikan ditegakkan di server: pengguna lain menerima 404 anti-enumeration
  const laporan = await ambilLaporanMilik(p, id);
  if (!laporan) {
    notFound();
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Link
        href={`/pantau/${laporan.id}`}
        className="inline-flex items-center text-sm text-zinc-400 hover:text-white transition-colors"
      >
        &larr; Kembali ke Detail Laporan
      </Link>

      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white">
          Ubah Data Laporan
        </h1>
        <p className="mt-1 text-xs font-mono text-zinc-400">
          Token: {laporan.token}
        </p>
      </div>

      <FormUbahLaporan laporan={laporan} />
    </div>
  );
}
