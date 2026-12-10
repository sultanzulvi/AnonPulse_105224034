"use client";

import { useEffect } from "react";
import Link from "next/link";

export default function GalatLaporanDetail({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    console.error("galat detail laporan", error.digest);
  }, [error]);

  return (
    <div
      role="alert"
      className="mx-auto max-w-xl rounded-xl border border-red-900/60 bg-red-950/40 p-6 text-red-200 shadow-xl backdrop-blur-sm"
    >
      <h2 className="text-xl font-bold tracking-tight text-white">
        Laporan Gagal Diproses
      </h2>
      <p className="mt-2 text-sm text-red-300">
        Terjadi kendala saat memuat atau memproses data laporan ini.
      </p>
      <p className="mt-3 font-mono text-xs text-red-400">
        Kode rujukan: {error.digest ?? "tidak ada"}
      </p>
      <div className="mt-6 flex items-center gap-3">
        <button
          type="button"
          onClick={() => retry()}
          className="rounded-lg bg-red-800 px-4 py-2 text-xs font-semibold text-white transition hover:bg-red-700"
        >
          Coba lagi
        </button>
        <Link
          href="/pantau"
          className="rounded-lg border border-red-800/80 px-4 py-2 text-xs font-medium text-red-300 transition hover:bg-red-900/30"
        >
          Kembali ke Daftar Pantau
        </Link>
      </div>
    </div>
  );
}
