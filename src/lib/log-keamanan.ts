import "server-only";

import {
  ambilIpDariHeaders,
  anonimkanAkun,
  bentukEntriLogKeamanan,
  samarkanEmail,
  type EntriLogKeamanan,
  type JenisLogKeamanan,
  type MasukanLogKeamanan,
} from "./log-format";

export { ambilIpDariHeaders, anonimkanAkun, samarkanEmail };
export type { EntriLogKeamanan, JenisLogKeamanan, MasukanLogKeamanan };

/**
 * Mencatat event keamanan dalam format JSON satu baris ke stdout (UTC ISO 8601).
 * Seluruh field sensitif (kata sandi, cookie, token, secret, plaintext laporan, email lengkap)
 * otomatis disaring agar tidak pernah bocor ke log.
 */
export function catatKejadian(
  jenis: JenisLogKeamanan,
  data: MasukanLogKeamanan = {}
): EntriLogKeamanan {
  const entri = bentukEntriLogKeamanan(jenis, data);
  console.log(JSON.stringify(entri));
  return entri;
}
