#!/usr/bin/env bash
# ============================================================
# Skrip Uji Pemulihan (Restore Test) Terisolasi — AnonPulse
# Milestone: sec-0.3 (Tugas 3 KKS Bagian A2)
# ============================================================
# Cara kerja:
#   1. Mengambil arsip backup terenkripsi terbaru di BACKUP_DIR.
#   2. Menyalakan container PostgreSQL sementara terpisah (`uji-restore`, tanpa menyentuh DB utama).
#   3. Mendekripsi arsip (`age -d` atau fallback `openssl enc -d`) dan memulihkan via `pg_restore`.
#   4. Memverifikasi jumlah baris tabel utama ("Laporan", "TindakLanjut", "user") & mencatat durasi pemulihan.
#   5. Menghapus container sementara `uji-restore` (trap EXIT).
# ============================================================

set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-.backups}"
TEST_CONTAINER="uji-restore"
PG_IMAGE="${PG_IMAGE:-postgres:17-alpine}"
AGE_IDENTITY_FILE="${AGE_IDENTITY_FILE:-.secrets/age-private.key}"
BACKUP_PASSPHRASE_FILE="${BACKUP_PASSPHRASE_FILE:-.secrets/backup_passphrase.txt}"

cleanup() {
  docker rm -f "$TEST_CONTAINER" >/dev/null 2>&1 || true
}
trap cleanup EXIT

LATEST_BACKUP="$(ls -t "${BACKUP_DIR}"/anonpulse-*.dump.age "${BACKUP_DIR}"/anonpulse-*.dump.enc 2>/dev/null | head -n 1 || true)"
if [[ -z "$LATEST_BACKUP" ]]; then
  echo "[restore-test] GALAT: Tidak ditemukan berkas backup di '${BACKUP_DIR}'." >&2
  exit 1
fi

echo "[restore-test] Berkas backup terbaru: ${LATEST_BACKUP}"
START_EPOCH="$(date +%s)"
echo "[restore-test] Waktu mulai (UTC): $(date -u +%Y-%m-%dT%H:%M:%SZ)"

# 1. Jalankan container PostgreSQL sementara terpisah
docker rm -f "$TEST_CONTAINER" >/dev/null 2>&1 || true
docker run -d --name "$TEST_CONTAINER" \
  -e POSTGRES_USER=praktikum \
  -e POSTGRES_PASSWORD=uji-restore-sementara \
  -e POSTGRES_DB=anonpulse_restore \
  "$PG_IMAGE" >/dev/null

# Tunggu PostgreSQL siap
for _ in $(seq 1 20); do
  if docker exec "$TEST_CONTAINER" pg_isready -U praktikum -d anonpulse_restore >/dev/null 2>&1; then
    break
  fi
  sleep 1
done

# 2. Dekripsi & pulihkan langsung via stream ke pg_restore (--no-owner --no-privileges karena role dibuat lewat db-least-privilege.sql)
if [[ "$LATEST_BACKUP" == *.age ]]; then
  age -d -i "$AGE_IDENTITY_FILE" "$LATEST_BACKUP" \
    | docker exec -i "$TEST_CONTAINER" pg_restore -U praktikum -d anonpulse_restore --clean --if-exists --no-owner --no-privileges
else
  openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass "file:${BACKUP_PASSPHRASE_FILE}" -in "$LATEST_BACKUP" \
    | docker exec -i "$TEST_CONTAINER" pg_restore -U praktikum -d anonpulse_restore --clean --if-exists --no-owner --no-privileges
fi

# 3. Verifikasi jumlah baris tabel utama
echo "[restore-test] Verifikasi jumlah baris tabel utama:"
docker exec "$TEST_CONTAINER" psql -U praktikum -d anonpulse_restore -c \
  'SELECT '\''Laporan'\'' AS tabel, COUNT(*) AS jumlah_baris FROM "Laporan"
   UNION ALL SELECT '\''TindakLanjut'\'', COUNT(*) FROM "TindakLanjut"
   UNION ALL SELECT '\''user'\'', COUNT(*) FROM "user";'

END_EPOCH="$(date +%s)"
ELAPSED="$((END_EPOCH - START_EPOCH))"
echo "[restore-test] Waktu selesai (UTC): $(date -u +%Y-%m-%dT%H:%M:%SZ)"
echo "[restore-test] Total durasi pemulihan: ${ELAPSED} detik"
