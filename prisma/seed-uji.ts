import { prisma } from "@/lib/prisma";
import { bersihkanDb, buatAkunUji, buatLaporanUji } from "../tests/fixture";

async function main() {
  await bersihkanDb();

  const p1 = await buatAkunUji("pengguna1", "PENGGUNA");
  const p2 = await buatAkunUji("pengguna2", "PENGGUNA");
  await buatAkunUji("admin", "ADMIN");

  await buatLaporanUji(p1.id, "Panel surya atap gedung A", "fasilitas", 9001);
  await buatLaporanUji(p2.id, "Komposter kampus gedung B", "lainnya", 9002);

  // Majukan sequence autoincrement agar pembuatan laporan baru di E2E tidak bentrok dengan 9001/9002
  await prisma.$executeRaw`
    SELECT setval(
      pg_get_serial_sequence('"Laporan"', 'id'),
      GREATEST((SELECT COALESCE(MAX(id), 1) FROM "Laporan"), 1)
    )
  `;

  console.log("Seed uji selesai: 3 akun dan 2 laporan sintetis (ID 9001 & 9002).");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
