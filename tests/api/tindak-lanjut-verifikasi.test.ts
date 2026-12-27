import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/dal", () => ({ ambilSesi: vi.fn() }));
vi.mock("next/cache", () => ({
  revalidateTag: vi.fn(),
  cacheLife: vi.fn(),
  cacheTag: vi.fn(),
}));

import { ambilSesi } from "@/lib/dal";
import {
  GET as daftarTindakLanjut,
  POST as buatTindakLanjut,
} from "@/app/api/v1/laporan/[id]/tindak-lanjut/route";
import { GET as verifikasiLaporan } from "@/app/api/v1/laporan/[id]/verifikasi/route";
import { POST as buatLaporanApi } from "@/app/api/v1/laporan/route";
import { A, ADMIN, buatDataUji } from "../data-uji";

const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

let laporanId = "";

beforeEach(async () => {
  vi.clearAllMocks();
  await buatDataUji();

  // Buat satu laporan via API (terenkripsi X25519 + Bukti Terima Ed25519)
  vi.mocked(ambilSesi).mockResolvedValue(A);
  const resBuat = await buatLaporanApi(
    new Request("http://localhost/api/v1/laporan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        judul: "Laporan untuk uji tindak lanjut dan verifikasi",
        kategori: "fasilitas",
        deskripsi:
          "Kronologi sintetis guna menguji tindak lanjut dan verifikasi Ed25519.",
      }),
    })
  );
  const dibuat = await resBuat.json();
  laporanId = String(dibuat.data.id);
});

describe("GET & POST /api/v1/laporan/{id}/tindak-lanjut dan GET /verifikasi", () => {
  it("POST tindak-lanjut ditolak 401 tanpa sesi dan 403 bagi PENGGUNA biasa (RFC 9457)", async () => {
    const kirim = () =>
      buatTindakLanjut(
        new Request(`http://localhost/api/v1/laporan/${laporanId}/tindak-lanjut`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            petugas: "Satgas PPKP 1",
            tahap: 2,
            catatan: "Investigasi tahap awal sedang berjalan.",
          }),
        }),
        ctx(laporanId)
      );

    vi.mocked(ambilSesi).mockResolvedValue(null);
    const res401 = await kirim();
    expect(res401.status).toBe(401);
    expect(res401.headers.get("Content-Type")).toContain(
      "application/problem+json"
    );

    vi.mocked(ambilSesi).mockResolvedValue(A);
    const res403 = await kirim();
    expect(res403.status).toBe(403);
    expect(res403.headers.get("Content-Type")).toContain(
      "application/problem+json"
    );
  });

  it("POST tindak-lanjut menolak 400 JSON rusak, 422 validasi gagal, dan 404 laporan tidak ada", async () => {
    vi.mocked(ambilSesi).mockResolvedValue(ADMIN);

    const res400 = await buatTindakLanjut(
      new Request(`http://localhost/api/v1/laporan/${laporanId}/tindak-lanjut`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{rusak",
      }),
      ctx(laporanId)
    );
    expect(res400.status).toBe(400);
    expect(res400.headers.get("Content-Type")).toContain(
      "application/problem+json"
    );

    const res422 = await buatTindakLanjut(
      new Request(`http://localhost/api/v1/laporan/${laporanId}/tindak-lanjut`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ petugas: "A", tahap: 9, catatan: "ok" }),
      }),
      ctx(laporanId)
    );
    expect(res422.status).toBe(422);
    expect(res422.headers.get("Content-Type")).toContain(
      "application/problem+json"
    );
    const body422 = await res422.json();
    expect(body422.errors?.tahap).toBeDefined();

    const res404 = await buatTindakLanjut(
      new Request("http://localhost/api/v1/laporan/999999/tindak-lanjut", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          petugas: "Satgas PPKP",
          tahap: 1,
          catatan: "Laporan tidak ada di database.",
        }),
      }),
      ctx("999999")
    );
    expect(res404.status).toBe(404);
  });

  it("POST tindak-lanjut 201 oleh ADMIN + GET tindak-lanjut 200 + GET verifikasi publik 200 SAH", async () => {
    vi.mocked(ambilSesi).mockResolvedValue(ADMIN);

    const resPost = await buatTindakLanjut(
      new Request(`http://localhost/api/v1/laporan/${laporanId}/tindak-lanjut`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          petugas: "Satgas PPKP Unit 1",
          tahap: 2,
          catatan: "Laporan diterima dan sedang diverifikasi bukti pendukung.",
        }),
      }),
      ctx(laporanId)
    );
    expect(resPost.status).toBe(201);
    expect(resPost.headers.get("Location")).toBe(
      `/api/v1/laporan/${laporanId}/tindak-lanjut`
    );
    const tlDibuat = await resPost.json();
    expect(tlDibuat.data.keyIdTandaTangan).toBeTruthy();

    // GET tindak-lanjut (publik)
    vi.mocked(ambilSesi).mockResolvedValue(null);
    const resGet = await daftarTindakLanjut(
      new Request(`http://localhost/api/v1/laporan/${laporanId}/tindak-lanjut`),
      ctx(laporanId)
    );
    expect(resGet.status).toBe(200);
    const bodyGet = await resGet.json();
    expect(bodyGet.meta.total).toBe(1);

    // GET verifikasi (publik zero-login) -> bukti terima & tindak lanjut SAH + sidik jari
    const resVerif = await verifikasiLaporan(
      new Request(`http://localhost/api/v1/laporan/${laporanId}/verifikasi`),
      ctx(laporanId)
    );
    expect(resVerif.status).toBe(200);
    expect(resVerif.headers.get("Cache-Control")).toBe("no-store");
    const bodyVerif = await resVerif.json();
    expect(bodyVerif.data.audit.semuaDiterima).toBe(true);
    expect(bodyVerif.data.audit.buktiTerima.status).toBe("SAH");
    expect(bodyVerif.data.audit.buktiTerima.sidikJari).toBeTruthy();
    expect(bodyVerif.data.audit.tindakLanjut[0].status).toBe("SAH");
  });

  it("GET tindak-lanjut dan verifikasi mengembalikan 400 untuk ID invalid dan 404 untuk tidak ditemukan", async () => {
    const resTl400 = await daftarTindakLanjut(
      new Request("http://localhost/api/v1/laporan/abc/tindak-lanjut"),
      ctx("abc")
    );
    expect(resTl400.status).toBe(400);

    const resVerif404 = await verifikasiLaporan(
      new Request("http://localhost/api/v1/laporan/999999/verifikasi"),
      ctx("999999")
    );
    expect(resVerif404.status).toBe(404);
    expect(resVerif404.headers.get("Content-Type")).toContain(
      "application/problem+json"
    );
  });
});
