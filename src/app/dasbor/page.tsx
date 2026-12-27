import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { sesiWajib } from "@/lib/dal";
import { daftarLaporanMilik } from "@/lib/layanan/laporan";
import { FormHapusLaporan } from "./form-hapus-laporan";

export const metadata: Metadata = {
  title: "Dasbor Laporan | AnonPulse",
};

export default function HalamanDasbor() {
  return (
    <main id="konten" className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold text-white">Laporan Saya</h1>
        <Link
          href="/lapor"
          className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-zinc-950 hover:bg-emerald-400"
        >
          Buat Laporan Baru
        </Link>
      </div>
      <Suspense
        fallback={
          <p className="mt-4 text-sm text-zinc-400">Memuat laporan Anda...</p>
        }
      >
        <DaftarMilik />
      </Suspense>
    </main>
  );
}

async function DaftarMilik() {
  const p = await sesiWajib("/dasbor"); // tanpa sesi: alihkan ke /masuk
  const daftar = await daftarLaporanMilik(p); // ADMIN melihat semua laporan

  return (
    <div className="mt-4 space-y-4">
      <p className="text-sm text-zinc-400">
        Peran aktif:{" "}
        <span className="rounded bg-zinc-800 px-2 py-0.5 font-mono text-xs text-emerald-400">
          {p.peran}
        </span>
      </p>

      {daftar.length === 0 ? (
        <p className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-6 text-sm text-zinc-400">
          Belum ada laporan dalam cakupan Anda.
        </p>
      ) : (
        <ul className="space-y-3">
          {daftar.map((item) => (
            <li
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-900/60 p-4"
            >
              <div>
                <Link
                  href={`/pantau/${item.id}`}
                  className="font-semibold text-zinc-100 hover:text-emerald-400"
                >
                  {item.judul}
                </Link>
                <p className="mt-1 text-xs text-zinc-400">
                  {item.token} · {item.kategori}
                  {item.keyIdEnkripsi ? ` · Enc: ${item.keyIdEnkripsi}` : ""}
                </p>
              </div>
              <FormHapusLaporan id={item.id} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
