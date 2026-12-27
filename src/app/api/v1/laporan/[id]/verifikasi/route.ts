import { ambilLaporanDetail } from "@/lib/data";
import { bacaId, problem, problemInternal } from "@/lib/problem";
import {
  VERSI_ALUR_V03,
  verifikasiBuktiDanTindakLanjut,
  type PayloadBuktiTerima,
  type PayloadTindakLanjut,
} from "@/lib/crypto/alur-laporan";
import { muatKonteksKunciServer } from "@/lib/crypto/runtime-kunci";

type RouteContext = {
  params: Promise<{ id: string }>;
};

/**
 * GET /api/v1/laporan/{id}/verifikasi
 * Endpoint audit publik (zero-login): memverifikasi tanda tangan Ed25519 Bukti Terima
 * dan catatan Tindak Lanjut berdasarkan registri kunci publik & jam penerimaan server.
 * Tidak pernah mengembalikan plaintext kronologi ataupun kunci privat.
 */
export async function GET(_request: Request, { params }: RouteContext) {
  const { id: rawId } = await params;
  const cekId = bacaId(rawId);
  if (!cekId.ok) return cekId.response;

  try {
    const laporan = await ambilLaporanDetail(cekId.id);
    if (!laporan) {
      return problem(404, "Not Found", {
        detail: "Laporan tidak ditemukan.",
      });
    }

    const { registri } = muatKonteksKunciServer();

    let buktiTerimaObj: {
      payload: PayloadBuktiTerima;
      tandaTangan: string;
    } | null = null;
    if (laporan.buktiTerima && laporan.tandaTanganBukti) {
      try {
        buktiTerimaObj = {
          payload: JSON.parse(laporan.buktiTerima) as PayloadBuktiTerima,
          tandaTangan: laporan.tandaTanganBukti,
        };
      } catch {
        buktiTerimaObj = null;
      }
    }

    const daftarTindakLanjut = laporan.tindakLanjut
      .filter((tl) => tl.tandaTangan && tl.keyIdTandaTangan && tl.ditandatanganiPada)
      .map((tl) => ({
        payload: {
          jenis: "tindak_lanjut" as const,
          versi: VERSI_ALUR_V03,
          laporanId: laporan.id,
          kodeLaporan: laporan.token,
          petugas: tl.petugas,
          tahap: tl.tahap,
          catatan: tl.catatan,
          kidSig: tl.keyIdTandaTangan!,
          waktuDiterimaServer: tl.ditandatanganiPada!.toISOString(),
        } satisfies PayloadTindakLanjut,
        tandaTangan: tl.tandaTangan!,
      }));

    const hasilAudit = verifikasiBuktiDanTindakLanjut({
      registri,
      buktiTerima: buktiTerimaObj,
      daftarTindakLanjut,
    });

    const kunciEnc = laporan.keyIdEnkripsi
      ? registri.kunci.find(
          (k) => k.kid === laporan.keyIdEnkripsi && k.tujuan === "enkripsi_x25519"
        )
      : undefined;

    return Response.json(
      {
        data: {
          laporanId: laporan.id,
          kodeLaporan: laporan.token,
          hashLaporan: laporan.hashLaporan,
          enkripsi: laporan.keyIdEnkripsi
            ? {
                kid: laporan.keyIdEnkripsi,
                statusKunci: kunciEnc?.status ?? "TIDAK_DIKENAL",
                sidikJari: kunciEnc?.sidikJari ?? null,
              }
            : null,
          audit: hasilAudit,
        },
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch {
    return problemInternal();
  }
}
