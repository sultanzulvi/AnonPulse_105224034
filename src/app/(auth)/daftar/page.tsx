import type { Metadata } from "next";
import Link from "next/link";
import { FormDaftar } from "./form-daftar";

export const metadata: Metadata = {
  title: "Daftar | AnonPulse",
};

export default function HalamanDaftar() {
  return (
    <main
      id="konten"
      className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-md flex-col justify-center px-4 py-12"
    >
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-8 shadow-xl">
        <h1 className="mb-2 text-2xl font-bold text-white">Daftar Akun</h1>
        <p className="mb-6 text-sm text-zinc-400">
          Buat akun pelapor AnonPulse baru.
        </p>

        <FormDaftar />

        <p className="mt-4 text-center text-sm text-zinc-400">
          Sudah punya akun?{" "}
          <Link
            href="/masuk"
            className="font-medium text-emerald-400 hover:underline"
          >
            Masuk di sini
          </Link>
        </p>
      </div>
    </main>
  );
}
