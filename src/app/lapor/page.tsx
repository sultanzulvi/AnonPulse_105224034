import { Suspense } from "react";
import type { Metadata } from "next";
import { sesiWajib } from "@/lib/dal";
import { FormLapor } from "./form-lapor";

export const metadata: Metadata = {
  title: "Buat Laporan | AnonPulse",
};

export default function HalamanLapor() {
  return (
    <main id="konten" className="mx-auto max-w-2xl p-6">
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
  await sesiWajib(); // tanpa sesi valid: alihkan ke /masuk
  return <FormLapor />;
}
