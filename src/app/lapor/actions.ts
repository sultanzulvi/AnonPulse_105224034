"use server";

import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { Prisma } from "../../../generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { kirimLaporanTerenkripsi } from "@/lib/crypto/alur-laporan";
import { ambilKonteksPenandaTanganAktif } from "@/lib/crypto/runtime-kunci";

export type FormState = {
  sukses?: boolean;
  pesan?: string;
  galat?: Record<string, string[]>;
};

export async function kirimLaporan(
  _prev: FormState,
  formData: FormData
): Promise<FormState> {
  const tanggalRaw = formData.get("tanggalKejadian") as string;
  const lokasi = (formData.get("lokasiKejadian") as string)?.trim();
  const kronologi = (formData.get("kronologi") as string)?.trim();
  const iktikadBaik = formData.get("pernyataanSah") === "on";

  // Ambil nama file lampiran jika ada
  const berkas = formData.get("buktiDigital") as File | null;
  const namaLampiran = berkas && berkas.size > 0 ? berkas.name : null;

  // Validasi input
  const galat: Record<string, string[]> = {};
  if (!tanggalRaw) galat.tanggalKejadian = ["Tanggal kejadian wajib diisi"];
  if (!lokasi || lokasi.length < 3) galat.lokasiKejadian = ["Lokasi minimal 3 karakter"];
  if (!kronologi || kronologi.length < 10) galat.kronologi = ["Kronologi minimal 10 karakter"];
  if (!iktikadBaik) galat.pernyataanSah = ["Pernyataan integritas wajib dicentang"];

  if (Object.keys(galat).length > 0) {
    return { galat };
  }

  // Validasi objek Date
  const tanggalObj = new Date(tanggalRaw);
  if (isNaN(tanggalObj.getTime())) {
    return { galat: { tanggalKejadian: ["Format tanggal tidak valid"] } };
  }

  // Alur zero-login: bungkus kronologi dengan X25519 hibrida + terbitkan bukti terima Ed25519
  const { registri, kunciPrivatSigAktif } = ambilKonteksPenandaTanganAktif();
  const hasilKripto = kirimLaporanTerenkripsi({
    kronologiMentah: kronologi,
    registri,
    kunciPrivatSigAktif,
  });

  const judulOtomatis = `Insiden di ${lokasi} (${tanggalRaw}) - ${hasilKripto.kodeLaporan.slice(5)}`;

  try {
    await prisma.laporan.create({
      data: {
        token: hasilKripto.kodeLaporan,
        judul: judulOtomatis,
        kategori: "lainnya",
        tanggalKejadian: tanggalObj,
        lokasiKejadian: lokasi,
        // Kronologi asli hanya disimpan terenkripsi di paketHibrida (tanpa plaintext / tanpa pemilikId)
        deskripsi: "[Terenkripsi Hibrida X25519+AES-256-GCM]",
        lampiran: namaLampiran,
        pernyataanSah: true,
        tersedia: true,
        paketHibrida: JSON.stringify(hasilKripto.paketHibrida),
        keyIdEnkripsi: hasilKripto.paketHibrida.kid,
        hashLaporan: hasilKripto.hashLaporan,
        buktiTerima: JSON.stringify(hasilKripto.buktiTerima.payload),
        tandaTanganBukti: hasilKripto.buktiTerima.tandaTangan,
        keyIdTandaTangan: hasilKripto.buktiTerima.kidSig,
      },
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return {
        galat: {
          lokasiKejadian: [
            "Laporan dengan lokasi dan tanggal yang sama sudah pernah dilaporkan.",
          ],
        },
      };
    }
    return { pesan: "Terjadi kesalahan internal server saat menyimpan laporan." };
  }

  // Batas keamanan: jalur pelaporan anonim (zero-login, write-only, terenkripsi X25519+Ed25519, tanpa akses baca/ubah/hapus milik pengguna lain)
  revalidatePath("/pantau");
  updateTag("laporan");
  redirect("/pantau");
}
