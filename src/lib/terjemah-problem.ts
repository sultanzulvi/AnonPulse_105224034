/**
 * Utilitas sisi klien untuk menerjemahkan respons RFC 9457 (Problem Details)
 * menjadi pesan bahasa Indonesia yang ramah pengguna tanpa pesan teknis/Prisma.
 */

export interface ProblemDetailsKlien {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  errors?: Record<string, string[]>;
}

const PESAN_BAWAAN_STATUS: Record<number, string> = {
  400: "Permintaan tidak valid. Periksa kembali masukan Anda.",
  401: "Sesi Anda telah berakhir. Silakan masuk terlebih dahulu.",
  403: "Anda tidak memiliki izin untuk melakukan tindakan ini.",
  404: "Data yang diminta tidak ditemukan.",
  409: "Data bentrok dengan catatan yang sudah ada atau masih memiliki relasi aktif.",
  422: "Beberapa isian formulir belum memenuhi syarat validasi.",
  429: "Terlalu banyak percobaan. Tunggu beberapa saat lalu coba lagi.",
  500: "Terjadi gangguan pada server. Silakan coba lagi beberapa saat.",
  503: "Layanan sementara tidak tersedia. Silakan coba lagi nanti.",
};

export function terjemahkanProblem(
  data: ProblemDetailsKlien | null | undefined,
  statusFallback = 500
): { pesan: string; galatField: Record<string, string[]> } {
  const status = typeof data?.status === "number" ? data.status : statusFallback;
  const galatField =
    data?.errors && typeof data.errors === "object" ? data.errors : {};

  // Jangan pernah meneruskan pesan teknis untuk status 500
  if (status >= 500 && status !== 503) {
    return {
      pesan: PESAN_BAWAAN_STATUS[500],
      galatField: {},
    };
  }

  const detail =
    typeof data?.detail === "string" && data.detail.trim().length > 0
      ? data.detail.trim()
      : undefined;

  return {
    pesan: detail ?? PESAN_BAWAAN_STATUS[status] ?? PESAN_BAWAAN_STATUS[500],
    galatField,
  };
}

export async function bacaGalatApi(
  res: Response
): Promise<{ pesan: string; galatField: Record<string, string[]> }> {
  const ct = res.headers.get("Content-Type") ?? "";
  if (ct.includes("application/problem+json") || ct.includes("application/json")) {
    try {
      const json = (await res.json()) as ProblemDetailsKlien;
      return terjemahkanProblem(json, res.status);
    } catch {
      return terjemahkanProblem(null, res.status);
    }
  }
  return terjemahkanProblem(null, res.status);
}
