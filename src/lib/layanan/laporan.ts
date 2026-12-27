import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import { cakupanLaporan, type Pengguna } from "@/lib/otorisasi";
import type { MasukanLaporan } from "@/lib/skema";
import { kirimLaporanTerenkripsi } from "@/lib/crypto/alur-laporan";
import { ambilKonteksPenandaTanganAktif } from "@/lib/crypto/runtime-kunci";

// Data bersama: sama untuk semua pengunjung pada daftar pantau publik (Modul 9)
export async function daftarLaporanPublik() {
  "use cache";
  cacheLife("hours");
  cacheTag("laporan");

  // Saat image Docker dibangun (stage builder tanpa koneksi DB), hindari ECONNREFUSED;
  // pada runtime produksi container, SKIP_DB_PRERENDER tidak pernah disetel.
  if (process.env.SKIP_DB_PRERENDER === "1") {
    return { laporan: [], diambilPada: new Date().toISOString() };
  }

  const laporan = await prisma.laporan.findMany({
    select: {
      id: true,
      token: true,
      judul: true,
      kategori: true,
      deskripsi: true,
      tersedia: true,
      lampiran: true,
      dibuatPada: true,
    },
    orderBy: { id: "asc" },
  });

  // Waktu pengambilan ikut tersimpan di cache sehingga perilaku cache dapat diamati
  return { laporan, diambilPada: new Date().toISOString() };
}

// Data per pengguna: cakupan kepemilikan ditegakkan pada klausa where (Modul 10)
export function daftarLaporanMilik(p: Pengguna) {
  return prisma.laporan.findMany({
    where: cakupanLaporan(p),
    select: {
      id: true,
      token: true,
      judul: true,
      kategori: true,
      tersedia: true,
      keyIdEnkripsi: true,
      keyIdTandaTangan: true,
      dibuatPada: true,
    },
    orderBy: { id: "desc" },
  });
}

export function ambilLaporanMilik(p: Pengguna, id: number) {
  return prisma.laporan.findFirst({
    where: { id, ...cakupanLaporan(p) },
    select: {
      id: true,
      token: true,
      judul: true,
      kategori: true,
      deskripsi: true,
      tersedia: true,
      pemilikId: true,
    },
  });
}

export async function hapusLaporanMilik(p: Pengguna, id: number) {
  const hasil = await prisma.laporan.deleteMany({
    where: { id, ...cakupanLaporan(p) },
  });
  return hasil.count > 0; // false: tidak ada, atau bukan milik p
}

export function buatLaporanMilik(
  p: Pengguna,
  data: MasukanLaporan & {
    lokasiKejadian?: string;
    tanggalKejadian?: Date;
    lampiran?: string | null;
  },
) {
  const { registri, kunciPrivatSigAktif } = ambilKonteksPenandaTanganAktif();
  const hasilKripto = kirimLaporanTerenkripsi({
    kronologiMentah: data.deskripsi,
    registri,
    kunciPrivatSigAktif,
  });

  // pemilikId selalu dari sesi, tidak pernah dari formulir; paket terenkripsi bebas PII
  return prisma.laporan.create({
    data: {
      token: hasilKripto.kodeLaporan,
      judul: data.judul,
      kategori: data.kategori,
      deskripsi: data.deskripsi,
      tersedia: data.tersedia,
      lokasiKejadian: data.lokasiKejadian ?? "Lingkungan Kampus",
      tanggalKejadian: data.tanggalKejadian ?? new Date(),
      lampiran: data.lampiran ?? null,
      pernyataanSah: true,
      paketHibrida: JSON.stringify(hasilKripto.paketHibrida),
      keyIdEnkripsi: hasilKripto.paketHibrida.kid,
      hashLaporan: hasilKripto.hashLaporan,
      buktiTerima: JSON.stringify(hasilKripto.buktiTerima.payload),
      tandaTanganBukti: hasilKripto.buktiTerima.tandaTangan,
      keyIdTandaTangan: hasilKripto.buktiTerima.kidSig,
      pemilikId: p.id,
    },
  });
}
