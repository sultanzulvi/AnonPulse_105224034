"use client";

import { useEffect } from "react";

export default function GalatPantau({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    console.error("galat katalog", error.digest);
  }, [error]);

  return (
    <main
      className="space-y-3 rounded-xl border border-red-900/60 bg-red-950/40 p-6 text-red-200"
      role="alert"
    >
      <h1 className="text-2xl font-bold text-white">Katalog gagal dimuat</h1>
      <p className="mt-2 text-sm text-red-300">
        Periksa koneksi Anda, lalu coba lagi.
      </p>
      <button
        type="button"
        onClick={() => retry()}
        className="mt-4 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-emerald-500"
      >
        Coba lagi
      </button>
    </main>
  );
}
