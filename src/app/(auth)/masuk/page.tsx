import type { Metadata } from "next";
import Link from "next/link";
import { FormMasuk } from "./form-masuk";

export const metadata: Metadata = {
  title: "Masuk | AnonPulse",
};

export default function HalamanMasuk() {
  return (
    <main
      id="konten"
      className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-md flex-col justify-center px-4 py-12"
    >
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-8 shadow-xl">
        <h1 className="mb-2 text-2xl font-bold text-white">Masuk</h1>
        <p className="mb-6 text-sm text-zinc-400">
          Masuk ke akun AnonPulse untuk mengelola laporan Anda.
        </p>

        <FormMasuk />

        <p className="mt-4 text-center text-sm text-zinc-400">
          Belum punya akun?{" "}
          <Link
            href="/daftar"
            className="font-medium text-emerald-400 hover:underline"
          >
            Daftar di sini
          </Link>
        </p>
      </div>
    </main>
  );
}
