#!/usr/bin/env bash
# ============================================================
# Skrip Backup Terenkripsi Database AnonPulse (Strategi 3-2-1)
# Milestone: sec-0.3 (Tugas 3 KKS Bagian A2)
# Rujukan Risiko: R-01, R-03, R-06
# ============================================================
# Cara kerja:
#   1. Menjalankan pg_dump format custom (-Fc) dari container `anonpulse-db`.
#   2. Mengenkripsi arsip secara asimetris dengan `age` (hanya KUNCI PUBLIK di server;
#      kunci privat disimpan offsite di luar server & luar repositori).
#      Fallback terdokumentasi: `openssl enc -aes-256-cbc -pbkdf2` bila `age` belum terpasang.
#   3. Menghapus salinan backup lokal yang lebih tua dari RETENTION_DAYS (default 14 hari).
# ============================================================

set -euo pipefail

DB_CONTAINER="${DB_CONTAINER:-anonpulse-db}"
DB_USER="${DB_USER:-praktikum}"
DB_NAME="${DB_NAME:-anonpulse}"
BACKUP_DIR="${BACKUP_DIR:-.backups}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
AGE_PUBLIC_KEY="${AGE_PUBLIC_KEY:-}"
BACKUP_PASSPHRASE_FILE="${BACKUP_PASSPHRASE_FILE:-.secrets/backup_passphrase.txt}"

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR" 2>/dev/null || true

STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
BASE_NAME="anonpulse-${STAMP}.dump"

echo "[backup] Memulai pg_dump dari container '${DB_CONTAINER}' (db=${DB_NAME})..."

if command -v age >/dev/null 2>&1 && [[ -n "$AGE_PUBLIC_KEY" ]]; then
  OUT_FILE="${BACKUP_DIR}/${BASE_NAME}.age"
  docker exec "$DB_CONTAINER" pg_dump -U "$DB_USER" -d "$DB_NAME" -Fc \
    | age -r "$AGE_PUBLIC_KEY" -o "$OUT_FILE"
  chmod 600 "$OUT_FILE" 2>/dev/null || true
  echo "[backup] Enkripsi asimetris (age) selesai: ${OUT_FILE}"
else
  # Fallback terdokumentasi: enkripsi simetris AES-256-CBC + PBKDF2 melalui OpenSSL
  if [[ ! -f "$BACKUP_PASSPHRASE_FILE" ]]; then
    echo "[backup] GALAT: AGE_PUBLIC_KEY tidak disetel dan '${BACKUP_PASSPHRASE_FILE}' tidak ditemukan." >&2
    exit 1
  fi
  OUT_FILE="${BACKUP_DIR}/${BASE_NAME}.enc"
  docker exec "$DB_CONTAINER" pg_dump -U "$DB_USER" -d "$DB_NAME" -Fc \
    | openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -pass "file:${BACKUP_PASSPHRASE_FILE}" -out "$OUT_FILE"
  chmod 600 "$OUT_FILE" 2>/dev/null || true
  echo "[backup] Enkripsi fallback (OpenSSL AES-256-CBC PBKDF2) selesai: ${OUT_FILE}"
fi

sha256sum "$OUT_FILE" > "${OUT_FILE}.sha256" 2>/dev/null || true

# Retensi otomatis: hapus arsip backup lokal yang lebih tua dari RETENTION_DAYS hari
find "$BACKUP_DIR" -type f \( -name "anonpulse-*.age*" -o -name "anonpulse-*.enc*" \) -mtime +"$RETENTION_DAYS" -delete
echo "[backup] Retensi lokal (${RETENTION_DAYS} hari) selesai diterapkan."
