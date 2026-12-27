import { Suspense } from "react";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ambilSesi } from "@/lib/dal";
import { ambilLaporanDetail } from "@/lib/data";
import { boleh } from "@/lib/otorisasi";
import { hapusTindakLanjut } from "../tindak-lanjut-actions";
import { hapusLaporan } from "../actions";
import FormTindakLanjut from "@/components/FormTindakLanjut";
import {
  VERSI_ALUR_V03,
  verifikasiBuktiDanTindakLanjut,
  type PayloadBuktiTerima,
  type PayloadTindakLanjut,
} from "@/lib/crypto/alur-laporan";
import { muatKonteksKunciServer } from "@/lib/crypto/runtime-kunci";
import type { StatusVerifikasiKebijakan } from "@/lib/crypto/manajemen-kunci";

function gayaBadgeVerifikasi(status: StatusVerifikasiKebijakan): string {
  switch (status) {
    case "SAH":
      return "border-emerald-800 bg-emerald-950/70 text-emerald-300";
    case "SAH_ARSIP":
    case "SAH_SEBELUM_KOMPROMI":
      return "border-sky-800 bg-sky-950/70 text-sky-300";
    case "MENCURIGAKAN_KOMPROMI":
      return "border-amber-800 bg-amber-950/70 text-amber-300";
    default:
      return "border-red-800 bg-red-950/70 text-red-300";
  }
}

export default function DetailLaporan({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <p className="text-sm text-zinc-400">Memuat detail laporan...</p>
      }
    >
      <KontenDetailLaporan params={params} />
    </Suspense>
  );
}

async function KontenDetailLaporan({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const resolvedParams = await params;
  const id = Number(resolvedParams.id);

  if (!Number.isInteger(id) || id <= 0) {
    notFound();
  }

  const [laporan, sesi] = await Promise.all([
    ambilLaporanDetail(id),
    ambilSesi(),
  ]);
  if (!laporan) {
    notFound();
  }

  const adalahAdmin = Boolean(sesi && boleh(sesi, "laporan:kelola-semua"));
  const bolehKelolaLaporan = Boolean(
    adalahAdmin || (sesi && laporan.pemilikId === sesi.id)
  );

  const { registri } = muatKonteksKunciServer();

  // Parse bukti terima jika tersedia pada laporan v0.3
  let buktiTerimaObj: { payload: PayloadBuktiTerima; tandaTangan: string } | null = null;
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

  // Siapkan daftar tindak lanjut bertanda tangan untuk verifikasi kebijakan siklus hidup
  const tlBertandaTangan = laporan.tindakLanjut
    .filter((tl) => tl.tandaTangan && tl.keyIdTandaTangan && tl.ditandatanganiPada)
    .map((tl) => ({
      id: tl.id,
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
    daftarTindakLanjut: tlBertandaTangan.map(({ payload, tandaTangan }) => ({
      payload,
      tandaTangan,
    })),
  });

  const petaVerifikasiTl = new Map(
    tlBertandaTangan.map((item, idx) => [item.id, hasilAudit.tindakLanjut[idx]])
  );

  return (
    <div className="space-y-6">
      <Link
        href="/pantau"
        className="inline-flex items-center text-sm text-zinc-400 hover:text-white transition-colors"
      >
        &larr; Kembali ke Daftar Pantau
      </Link>

      <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-6 shadow-sm">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-emerald-950/60 px-3 py-1 text-xs font-medium text-emerald-400 border border-emerald-800/50">
              {laporan.kategori.replace("_", " ").toUpperCase()}
            </span>
            <span
              className={`rounded-full px-3 py-1 text-xs font-medium border ${
                laporan.tersedia
                  ? "bg-zinc-900 text-zinc-300 border-zinc-700"
                  : "bg-amber-950/60 text-amber-300 border-amber-800/50"
              }`}
            >
              {laporan.tersedia ? "Tersedia" : "Sementara tidak tersedia"}
            </span>
          </div>
          <span className="font-mono text-xs text-zinc-400">Token: {laporan.token}</span>
        </div>
        <h1 className="mt-4 text-2xl font-bold text-white">{laporan.judul}</h1>
        <p className="mt-1 text-xs text-zinc-500">
          Waktu Lapor: {new Date(laporan.dibuatPada).toLocaleString("id-ID")}
        </p>
        {/* AMAN: React meng-escape teks; baris baru diatur oleh CSS */}
        <p className="mt-4 whitespace-pre-line text-sm text-zinc-300 leading-relaxed">
          {laporan.deskripsi}
        </p>

        {/* Panel Verifikasi Kriptografi Kunci Publik (v0.3) */}
        {(hasilAudit.buktiTerima || laporan.keyIdEnkripsi) && (
          <div className="mt-5 rounded-lg border border-zinc-800 bg-zinc-900/50 p-4 text-xs space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-zinc-200">
                Verifikasi Kriptografi Kunci Publik (X25519 &amp; Ed25519)
              </span>
              {hasilAudit.buktiTerima && (
                <span
                  className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-medium ${gayaBadgeVerifikasi(
                    hasilAudit.buktiTerima.status
                  )}`}
                >
                  {hasilAudit.buktiTerima.status}
                </span>
              )}
            </div>
            {laporan.keyIdEnkripsi && (
              <p className="text-zinc-400">
                Kunci Enkripsi Hibrida (<code className="text-zinc-200">kid</code>):{" "}
                <span className="font-mono text-zinc-200">{laporan.keyIdEnkripsi}</span>
              </p>
            )}
            {hasilAudit.buktiTerima && (
              <>
                <p className="text-zinc-400">
                  Kunci Bukti Terima (<code className="text-zinc-200">kid</code>):{" "}
                  <span className="font-mono text-zinc-200">
                    {hasilAudit.buktiTerima.kid}
                  </span>{" "}
                  — {hasilAudit.buktiTerima.pesan}
                </p>
                {hasilAudit.buktiTerima.sidikJari && (
                  <p className="text-zinc-400 break-all">
                    Sidik Jari Kunci Publik (SHA-256):{" "}
                    <span className="font-mono text-emerald-300">
                      {hasilAudit.buktiTerima.sidikJari}
                    </span>
                  </p>
                )}
              </>
            )}
          </div>
        )}

        {bolehKelolaLaporan && (
          <div className="mt-4 pt-3 border-t border-zinc-800/60">
            <Link
              href={`/pantau/${laporan.id}/edit`}
              className="text-xs font-medium text-emerald-400 hover:text-emerald-300 underline"
            >
              Ubah Data / Status Laporan
            </Link>
          </div>
        )}
      </div>

      <div className="space-y-4">
        <h2 className="text-lg font-semibold text-white">
          Riwayat Tindak Lanjut ({laporan.tindakLanjut.length})
        </h2>

        {laporan.tindakLanjut.length === 0 ? (
          <p className="text-sm text-zinc-500">Belum ada catatan tindak lanjut dari petugas.</p>
        ) : (
          <ul className="space-y-3">
            {laporan.tindakLanjut.map((tl) => {
              const verif = petaVerifikasiTl.get(tl.id);
              return (
                <li
                  key={tl.id}
                  className="rounded-lg border border-zinc-800/80 bg-zinc-900/40 p-4"
                >
                  <div className="flex flex-wrap justify-between items-center gap-2">
                    <span className="font-medium text-sm text-zinc-200">{tl.petugas}</span>
                    <div className="flex items-center gap-2">
                      {verif && (
                        <span
                          className={`text-[11px] font-mono border px-2 py-0.5 rounded-full ${gayaBadgeVerifikasi(
                            verif.status
                          )}`}
                        >
                          Ed25519: {verif.status} ({verif.kid})
                        </span>
                      )}
                      <span className="text-xs bg-blue-950 text-blue-400 border border-blue-800/50 px-2.5 py-0.5 rounded-full">
                        Tahap {tl.tahap}/5
                      </span>
                    </div>
                  </div>
                  <p className="mt-2 text-sm text-zinc-400">{tl.catatan}</p>
                  {verif?.sidikJari && (
                    <p className="mt-2 font-mono text-[11px] text-zinc-500 break-all">
                      Sidik Jari Penanda Tangan: {verif.sidikJari}
                    </p>
                  )}
                  {adalahAdmin && (
                    <form
                      action={hapusTindakLanjut.bind(null, tl.id, laporan.id)}
                      className="mt-3"
                    >
                      <button
                        type="submit"
                        className="text-xs text-red-400 hover:text-red-300 underline"
                      >
                        Hapus Catatan Ini
                      </button>
                    </form>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {adalahAdmin && <FormTindakLanjut laporanId={laporan.id} />}

        {bolehKelolaLaporan && (
          <form
            action={hapusLaporan.bind(null, laporan.id)}
            className="pt-6 border-t border-zinc-800"
          >
            <button
              type="submit"
              className="rounded-lg bg-red-900/80 px-4 py-2 text-sm font-medium text-red-200 hover:bg-red-800 border border-red-700/50 transition-colors"
            >
              Hapus Laporan Ini Beserta Riwayat
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
