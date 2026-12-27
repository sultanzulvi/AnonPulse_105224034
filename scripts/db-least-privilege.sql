-- ============================================================
-- Database Least Privilege — Pemisahan Role PostgreSQL AnonPulse
-- Milestone: sec-0.3 (Tugas 3 KKS Bagian A2)
-- Rujukan Risiko: R-03 (TH-05), R-04 (TH-01), R-06 (TH-10)
-- ============================================================
-- Tujuan:
--   1. `app_owner`   : Hanya dipakai saat migrasi skema (DDL: CREATE/ALTER/DROP).
--   2. `app_runtime` : Dipakai proses aplikasi Next.js di produksi;
--                      hanya memiliki CONNECT, USAGE, SELECT/INSERT/UPDATE/DELETE,
--                      dan DILARANG menjalankan DROP, CREATE, atau ALTER.
--
-- Catatan: Ganti kata sandi via variabel psql (-v owner_pass=... -v runtime_pass=...)
--          atau ubah langsung dari secrets store di luar repositori.
-- ============================================================

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_owner') THEN
    CREATE ROLE app_owner LOGIN PASSWORD 'ganti-sandi-owner-dari-secret-store';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_runtime') THEN
    CREATE ROLE app_runtime LOGIN PASSWORD 'ganti-sandi-runtime-dari-secret-store';
  END IF;
END
$$;

-- Cabut izin publik bawaan pada schema public (PostgreSQL hardening)
REVOKE CREATE ON SCHEMA public FROM PUBLIC;

-- Beri kepemilikan schema public & hak DDL kepada app_owner (migrasi Prisma)
GRANT USAGE, CREATE ON SCHEMA public TO app_owner;

-- Beri hak minimum (least privilege) kepada app_runtime
GRANT CONNECT ON DATABASE anonpulse TO app_runtime;
GRANT USAGE ON SCHEMA public TO app_runtime;
REVOKE CREATE ON SCHEMA public FROM app_runtime;

-- Hak DML saja pada seluruh tabel & sequence yang ada
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_runtime;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO app_runtime;

-- Pastikan tabel & sequence baru yang dibuat oleh app_owner otomatis mewariskan hak DML saja
ALTER DEFAULT PRIVILEGES FOR ROLE app_owner IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_runtime;

ALTER DEFAULT PRIVILEGES FOR ROLE app_owner IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO app_runtime;
