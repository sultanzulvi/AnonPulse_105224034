import { createHash } from "node:crypto";

export type JenisLogKeamanan =
  | "auth.login_failed"
  | "auth.login_success"
  | "authz.denied"
  | "admin.action"
  | "crypto.verify_failed"
  | "login_gagal"
  | "akses_ditolak";

export type EventLogStandar =
  | "auth.login_failed"
  | "auth.login_success"
  | "authz.denied"
  | "admin.action"
  | "crypto.verify_failed";

export type LevelLog = "info" | "warn" | "error";
export type HasilLog = "success" | "failure" | "denied";

export interface EntriLogKeamanan {
  time: string;
  level: LevelLog;
  event: EventLogStandar;
  account: string;
  ip: string;
  route: string;
  result: HasilLog;
  reason: string;
  targetId?: number | string;
  kid?: string;
}

export type MasukanLogKeamanan = Record<
  string,
  string | number | boolean | null | undefined
>;

const PEMETAAN_EVENT: Record<JenisLogKeamanan, EventLogStandar> = {
  "auth.login_failed": "auth.login_failed",
  "auth.login_success": "auth.login_success",
  "authz.denied": "authz.denied",
  "admin.action": "admin.action",
  "crypto.verify_failed": "crypto.verify_failed",
  login_gagal: "auth.login_failed",
  akses_ditolak: "authz.denied",
};

const LEVEL_BAWAAN: Record<EventLogStandar, LevelLog> = {
  "auth.login_failed": "warn",
  "auth.login_success": "info",
  "authz.denied": "warn",
  "admin.action": "info",
  "crypto.verify_failed": "warn",
};

const HASIL_BAWAAN: Record<EventLogStandar, HasilLog> = {
  "auth.login_failed": "failure",
  "auth.login_success": "success",
  "authz.denied": "denied",
  "admin.action": "success",
  "crypto.verify_failed": "failure",
};

const ALASAN_BAWAAN: Record<EventLogStandar, string> = {
  "auth.login_failed": "invalid_credentials",
  "auth.login_success": "authenticated",
  "authz.denied": "forbidden_or_unauthenticated",
  "admin.action": "administrative_operation",
  "crypto.verify_failed": "verification_failed",
};

/**
 * Mengubah identitas pengguna (terutama email PII) menjadi pengenal anonim non-reversibel
 * agar log tidak pernah menyimpan email lengkap atau PII.
 */
export function anonimkanAkun(identitas?: string | null): string {
  if (!identitas) return "anonymous";
  const bersih = identitas.replace(/[\r\n\t]/g, "").trim();
  if (!bersih) return "anonymous";
  if (bersih.includes("@")) {
    const digest = createHash("sha256")
      .update(bersih.toLowerCase())
      .digest("hex")
      .slice(0, 12);
    return `acct_${digest}`;
  }
  return bersih.slice(0, 48);
}

// dipertahankan untuk kompatibilitas modul uji lama: ani@contoh.test -> a***@contoh.test
export const samarkanEmail = (email: string) =>
  email.replace(/^(.).*@/, "$1***@");

/**
 * Menyaring newline (anti log injection) serta pola rahasia/token/PII dari nilai teks log.
 */
export function bersihkanTeksLog(nilai: unknown, batas = 160): string {
  const mentah = String(nilai ?? "")
    .replace(/[\r\n\t]+/g, " ")
    .trim();
  if (!mentah) return "-";

  const disaring = mentah
    .replace(/-----BEGIN [A-Z ]+-----[\s\S]*?-----END [A-Z ]+-----/g, "[REDACTED_KEY]")
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer [REDACTED]")
    .replace(/better-auth\.session_token=[^\s;]+/gi, "better-auth.session_token=[REDACTED]")
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[REDACTED_EMAIL]")
    .replace(/\b[0-9a-fA-F]{32,}\b/g, "[REDACTED_HEX]");

  return disaring.slice(0, batas);
}

/**
 * Mengambil IP klien secara aman dari header HTTP standar proxy.
 */
export function ambilIpDariHeaders(
  headers?: Pick<Headers, "get"> | null
): string {
  if (!headers) return "unknown";
  const xff = headers.get("x-forwarded-for");
  if (xff) {
    const hopPertama = xff.split(",")[0]?.trim();
    if (hopPertama) return bersihkanTeksLog(hopPertama, 64);
  }
  const realIp = headers.get("x-real-ip")?.trim();
  if (realIp) return bersihkanTeksLog(realIp, 64);
  return "unknown";
}

/**
 * Membentuk entri log keamanan JSON terstruktur UTC dengan skema standar & redaction ketat.
 * Kunci sensitif (password, cookie, token, secret, deskripsi, email mentah) TIDAK PERNAH dimasukkan.
 */
export function bentukEntriLogKeamanan(
  jenis: JenisLogKeamanan,
  data: MasukanLogKeamanan = {}
): EntriLogKeamanan {
  const event = PEMETAAN_EVENT[jenis];
  const level: LevelLog =
    data.level === "info" || data.level === "warn" || data.level === "error"
      ? data.level
      : LEVEL_BAWAAN[event];

  const sumberAkun =
    typeof data.account === "string"
      ? data.account
      : typeof data.userId === "string"
        ? data.userId
        : typeof data.email === "string"
          ? data.email
          : undefined;

  const account = anonimkanAkun(sumberAkun);
  const ip =
    typeof data.ip === "string" && data.ip.trim().length > 0
      ? bersihkanTeksLog(data.ip, 64)
      : "unknown";
  const route = bersihkanTeksLog(data.route ?? data.rute ?? "unknown", 120);

  const result: HasilLog =
    data.result === "success" ||
    data.result === "failure" ||
    data.result === "denied"
      ? data.result
      : HASIL_BAWAAN[event];

  const reason = bersihkanTeksLog(data.reason ?? ALASAN_BAWAAN[event], 160);

  const entri: EntriLogKeamanan = {
    time: new Date().toISOString(),
    level,
    event,
    account,
    ip,
    route,
    result,
    reason,
  };

  const targetId = data.targetId ?? data.laporanId;
  if (typeof targetId === "number" && Number.isFinite(targetId)) {
    entri.targetId = targetId;
  } else if (typeof targetId === "string" && targetId.trim().length > 0) {
    entri.targetId = bersihkanTeksLog(targetId, 48);
  }

  if (typeof data.kid === "string" && /^[a-zA-Z0-9._-]{2,48}$/.test(data.kid)) {
    entri.kid = data.kid;
  }

  return entri;
}
