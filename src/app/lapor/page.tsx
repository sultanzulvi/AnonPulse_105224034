"use client";

import { useActionState } from "react";
import Link from "next/link";
import { buatLaporan } from "../dasbor/actions";

export default function FormLaporPage() {
  const [status, aksi, isPending] = useActionState(buatLaporan, {});

  return (
    <main id="konten" className="mx-auto max-w-2xl p-6">
      <div className="rounded-2xl border border-zinc-800 bg-zinc-950/80 p-8 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-2xl font-bold tracking-tight text-white">
            Formulir Pengaduan Insiden Kampus
          </h1>
          <Link
            href="/dasbor"
            className="text-xs font-medium text-emerald-400 hover:underline"
          >
            Lihat Dasbor
          </Link>
        </div>
        <p className="mt-2 text-sm text-zinc-400">
          Isi kronologi fakta secara objektif. Anda wajib masuk terlebih dahulu;
          kepemilikan laporan ditetapkan otomatis dari sesi server.
        </p>

        {status.pesan && (
          <p
            aria-live="polite"
            className={`mt-4 rounded-lg border p-3 text-xs ${
              status.pesan === "Laporan tersimpan."
                ? "border-emerald-800 bg-emerald-950/60 text-emerald-300"
                : "border-red-800 bg-red-950/60 text-red-300"
            }`}
          >
            {status.pesan}
          </p>
        )}

        <form action={aksi} className="mt-6 space-y-5">
          <div>
            <label
              htmlFor="judul"
              className="block text-xs font-semibold uppercase tracking-wider text-zinc-300"
            >
              Judul Laporan *
            </label>
            <input
              id="judul"
              type="text"
              name="judul"
              minLength={5}
              maxLength={100}
              placeholder="Ringkasan singkat insiden (min. 5 karakter)"
              className="mt-2 w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-white placeholder-zinc-500 focus:border-emerald-500 focus:outline-none"
              required
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="kategori"
                className="block text-xs font-semibold uppercase tracking-wider text-zinc-300"
              >
                Kategori Insiden *
              </label>
              <select
                id="kategori"
                name="kategori"
                defaultValue="lainnya"
                className="mt-2 w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
              >
                <option value="pelecehan">Pelecehan</option>
                <option value="perundungan">Perundungan</option>
                <option value="kecurangan_akademik">Kecurangan Akademik</option>
                <option value="fasilitas">Fasilitas</option>
                <option value="lainnya">Lainnya</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="tanggalKejadian"
                className="block text-xs font-semibold uppercase tracking-wider text-zinc-300"
              >
                Tanggal Kejadian
              </label>
              <input
                id="tanggalKejadian"
                type="date"
                name="tanggalKejadian"
                className="mt-2 w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="lokasiKejadian"
              className="block text-xs font-semibold uppercase tracking-wider text-zinc-300"
            >
              Lokasi Kejadian
            </label>
            <input
              id="lokasiKejadian"
              type="text"
              name="lokasiKejadian"
              placeholder="Misal: Lab Komputer B Lantai 3"
              className="mt-2 w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-white placeholder-zinc-500 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label
                htmlFor="deskripsi"
                className="block text-xs font-semibold uppercase tracking-wider text-zinc-300"
              >
                Kronologi Lengkap *
              </label>
              <span className="text-xs text-zinc-500">Min. 10 karakter</span>
            </div>
            <textarea
              id="deskripsi"
              name="deskripsi"
              rows={5}
              minLength={10}
              maxLength={1000}
              placeholder="Deskripsikan urutan waktu, rincian peristiwa, dan dampak insiden secara faktual..."
              className="mt-2 w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-white placeholder-zinc-500 focus:border-emerald-500 focus:outline-none"
              required
            />
          </div>

          <input type="hidden" name="tersedia" value="true" />

          <button
            type="submit"
            disabled={isPending}
            className="w-full rounded-xl bg-emerald-500 py-3 text-sm font-semibold text-zinc-950 transition-colors hover:bg-emerald-400 disabled:opacity-50"
          >
            {isPending ? "Menyimpan..." : "Kirim Laporan"}
          </button>
        </form>
      </div>
    </main>
  );
}
