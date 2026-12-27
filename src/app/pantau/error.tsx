"use client";

import { useEffect } from "react";

export default function GalatPantau({
  error,
  reset,
  retry,
}: {
  error: Error & { digest?: string };
  reset?: () => void;
  retry?: () => void;
}) {
  useEffect(() => {
    console.error("galat pantau", error.digest);
  }, [error]);

  const muatUlang = retry ?? reset;

  return (
    <main
      className="space-y-3 rounded-xl border border-red-900/60 bg-red-950/40 p-6 text-red-200"
      role="alert"
    >
      <h1 className="text-2xl font-bold text-white">
        Daftar pantau laporan gagal dimuat
      </h1>
      <p className="mt-2 text-sm text-red-300">
        Terjadi gangguan sementara saat mengambil data. Periksa koneksi Anda,
        lalu coba lagi.
      </p>
      {muatUlang && (
        <button
          type="button"
          onClick={() => muatUlang()}
          className="mt-4 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-emerald-500"
        >
          Coba lagi
        </button>
      )}
    </main>
  );
}
