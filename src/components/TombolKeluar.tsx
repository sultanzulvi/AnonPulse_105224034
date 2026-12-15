import { keluar } from "@/app/(auth)/actions";

export function TombolKeluar() {
  return (
    <form action={keluar}>
      <button
        type="submit"
        className="text-xs font-semibold text-zinc-300 underline decoration-zinc-600 underline-offset-4 hover:text-white"
      >
        Keluar
      </button>
    </form>
  );
}
