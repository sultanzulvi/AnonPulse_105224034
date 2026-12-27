import { Suspense } from "react";
import type { Metadata } from "next";
import KartuCuaca from "@/components/KartuCuaca";
import { sesiWajib } from "@/lib/dal";
import { FormLapor } from "./form-lapor";

export const metadata: Metadata = {
  title: "Buat Laporan | AnonPulse",
};

export default function HalamanLapor() {
  return (
    <main id="konten" className="mx-auto max-w-2xl space-y-4 p-6">
      <Suspense
        fallback={
          <p className="text-sm text-zinc-400">Memuat formulir laporan...</p>
        }
      >
        <KontenLapor />
      </Suspense>
    </main>
  );
}

async function KontenLapor() {
  await sesiWajib("/lapor"); // tanpa sesi valid: alihkan ke /masuk
  return (
    <>
      <Suspense
        fallback={
          <p className="rounded-lg border border-zinc-800 bg-zinc-900/40 p-3 text-sm text-zinc-400">
            Memuat informasi kondisi cuaca kampus…
          </p>
        }
      >
        <KartuCuaca />
      </Suspense>
      <FormLapor />
    </>
  );
}
