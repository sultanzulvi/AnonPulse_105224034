"use client";

import { useActionState } from "react";
import { hapusLaporan } from "./actions";

export function FormHapusLaporan({ id }: { id: number }) {
  const [status, aksi, pending] = useActionState(hapusLaporan, {});

  return (
    <form action={aksi} className="flex items-center gap-2">
      {/* nilai id dapat diubah pengguna; server tetap memeriksa pemilik */}
      <input type="hidden" name="id" value={id} />
      <button
        type="submit"
        disabled={pending}
        className="rounded-lg border border-red-800/80 bg-red-950/50 px-3 py-1.5 text-xs font-semibold text-red-300 hover:bg-red-900/60 disabled:opacity-50"
      >
        {pending ? "Menghapus..." : "Hapus"}
      </button>
      <span aria-live="polite" className="text-xs text-zinc-400">
        {status.pesan}
      </span>
    </form>
  );
}
