export type Peran = "PENGGUNA" | "ADMIN";
export type Pengguna = { id: string; peran: Peran };

// Matriks akses: izin yang tidak tercantum berarti ditolak (deny by default)
const IZIN = {
  "laporan:buat": ["PENGGUNA", "ADMIN"],
  "laporan:kelola-semua": ["ADMIN"],
  "pengguna:lihat": ["ADMIN"],
  "pengguna:ubah-peran": ["ADMIN"],
} as const satisfies Record<string, readonly Peran[]>;

export type Izin = keyof typeof IZIN;

export function boleh(p: Pengguna, izin: Izin): boolean {
  return (IZIN[izin] as readonly Peran[]).includes(p.peran);
}

// Kepemilikan: selain ADMIN, hanya laporan milik sendiri
export function cakupanLaporan(p: Pengguna) {
  return boleh(p, "laporan:kelola-semua") ? {} : { pemilikId: p.id };
}
