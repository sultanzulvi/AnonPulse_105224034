#!/usr/bin/env node
/**
 * Skrip Simulasi Serangan & Aktivitas Benign Terkendali — AnonPulse (sec-0.3)
 *
 * ATURAN ETIKA:
 * - HANYA menargetkan URL lab lokal milik sendiri (`https://anonpulse.test` atau `http://127.0.0.1:3000`).
 * - HANYA menggunakan akun uji sintetis (`@contoh.test`), tanpa menyentuh sistem eksternal.
 * - Digunakan untuk memverifikasi ke-3 aturan deteksi (DET-01, DET-02, DET-03) serta 1 skenario benign.
 *
 * Cara jalan:
 *   node security/detection/simulate-attacks.mjs
 */

import { appendFileSync, mkdirSync } from "node:fs";
import net from "node:net";
import path from "node:path";
import https from "node:https";

const BASE_URL = process.env.SIM_TARGET_URL ?? "https://anonpulse.test";
const parsedUrl = new URL(BASE_URL);
const ALLOWED_HOSTS = new Set(["localhost", "127.0.0.1", "anonpulse.test"]);
if (!ALLOWED_HOSTS.has(parsedUrl.hostname)) {
  console.error(
    `[BATAL] Target '${parsedUrl.hostname}' bukan lingkungan lab lokal yang diizinkan.`
  );
  process.exit(1);
}

// Izinkan sertifikat internal Caddy lokal (tls internal) hanya untuk host lab anonpulse.test
if (parsedUrl.hostname === "anonpulse.test") {
  process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";
}

const LOG_UFW_PATH = path.resolve(process.cwd(), "monitoring/logs/ufw-lab.log");

function requestHttp(method, pathname, { headers = {}, body } = {}) {
  const url = new URL(pathname, BASE_URL);
  const payload = body ? JSON.stringify(body) : undefined;
  const reqHeaders = {
    Host: parsedUrl.host,
    ...(payload ? { "Content-Type": "application/json" } : {}),
    ...headers,
  };

  if (url.protocol === "https:") {
    return new Promise((resolve, reject) => {
      const req = https.request(
        {
          hostname: "127.0.0.1",
          port: Number(url.port || 443),
          path: url.pathname + url.search,
          method,
          servername: parsedUrl.hostname,
          rejectUnauthorized: false,
          headers: reqHeaders,
        },
        (res) => {
          const chunks = [];
          res.on("data", (c) => chunks.push(c));
          res.on("end", () => {
            resolve({
              status: res.statusCode ?? 0,
              setCookies: res.headers["set-cookie"] ?? [],
              body: Buffer.concat(chunks).toString("utf8"),
            });
          });
        }
      );
      req.on("error", reject);
      if (payload) req.write(payload);
      req.end();
    });
  }

  return fetch(url, { method, headers: reqHeaders, body: payload }).then(
    async (res) => ({
      status: res.status,
      setCookies: res.headers.getSetCookie ? res.headers.getSetCookie() : [],
      body: await res.text(),
    })
  );
}

function gabungCookie(setCookies) {
  return setCookies
    .map((c) => c.split(";")[0])
    .filter(Boolean)
    .join("; ");
}

async function pastikanAkunSintetis(name, email, password) {
  const signUp = await requestHttp("POST", "/api/auth/sign-up/email", {
    headers: { "x-forwarded-for": "198.51.100.10" },
    body: { name, email, password },
  });
  return signUp.status;
}

function probePortTcp(host, port, timeoutMs = 150) {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    let selesai = false;
    const akhiri = (status) => {
      if (selesai) return;
      selesai = true;
      socket.destroy();
      resolve({ port, status });
    };
    socket.setTimeout(timeoutMs);
    socket.on("connect", () => akhiri("OPEN"));
    socket.on("timeout", () => akhiri("FILTERED"));
    socket.on("error", () => akhiri("BLOCKED_OR_CLOSED"));
    socket.connect(port, host);
  });
}

async function main() {
  const mulaiUtc = new Date().toISOString();
  console.log(`=== Simulasi Keamanan Terkendali AnonPulse (UTC: ${mulaiUtc}) ===`);
  console.log(`Target Lab: ${BASE_URL}\n`);

  // Siapkan akun uji sintetis
  const benignEmail = "sim-benign@contoh.test";
  const benignPass = "SimulasiBenign-2026!";
  const attackerEmail = "sim-target@contoh.test";
  await pastikanAkunSintetis("Pengguna Benign", benignEmail, benignPass);
  await pastikanAkunSintetis("Target Uji", attackerEmail, "SimulasiTarget-2026!");

  // ------------------------------------------------------------------
  // 0. SKENARIO BENIGN: 3x salah kata sandi lalu berhasil (<= 10 dalam 5m)
  // ------------------------------------------------------------------
  console.log("[0] Skenario BENIGN: 3x typo password lalu login berhasil...");
  const benignStatuses = [];
  for (let i = 1; i <= 3; i++) {
    const r = await requestHttp("POST", "/api/auth/sign-in/email", {
      headers: { "x-forwarded-for": "203.0.113.50" },
      body: { email: benignEmail, password: `typo-salah-${i}` },
    });
    benignStatuses.push(r.status);
  }
  const loginOk = await requestHttp("POST", "/api/auth/sign-in/email", {
    headers: { "x-forwarded-for": "203.0.113.50" },
    body: { email: benignEmail, password: benignPass },
  });
  benignStatuses.push(loginOk.status);
  const cookieBenign = gabungCookie(loginOk.setCookies);
  console.log(`    Status respons (3 gagal + 1 sukses): ${benignStatuses.join(", ")}`);

  // ------------------------------------------------------------------
  // 1. SKENARIO DET-01: Password Guessing (> 10 auth.login_failed / 5m)
  // ------------------------------------------------------------------
  console.log("\n[1] Skenario DET-01: Mengirim 12 percobaan login gagal beruntun...");
  const det01Statuses = [];
  for (let i = 1; i <= 12; i++) {
    const r = await requestHttp("POST", "/api/auth/sign-in/email", {
      headers: { "x-forwarded-for": "198.51.100.77" },
      body: { email: attackerEmail, password: `tebak-sandi-${i}` },
    });
    det01Statuses.push(r.status);
  }
  console.log(`    Status 12 percobaan DET-01: ${det01Statuses.join(", ")}`);

  // ------------------------------------------------------------------
  // 2. SKENARIO DET-02: Akses Tidak Sah & IDOR Berulang (> 3 authz.denied / 10m)
  // ------------------------------------------------------------------
  console.log("\n[2] Skenario DET-02: Mengirim 6 permintaan tidak sah & IDOR ke rute admin/laporan...");
  const det02Results = [];
  // 2a. Akses tanpa sesi ke /api/v1/pengguna (401) dan /dasbor (redirect / log authz.denied)
  for (let i = 1; i <= 2; i++) {
    const r1 = await requestHttp("GET", "/api/v1/pengguna", {
      headers: { "x-forwarded-for": "198.51.100.88" },
    });
    det02Results.push(`GET /api/v1/pengguna(anon)=${r1.status}`);
  }
  // 2b. Akses PENGGUNA biasa ke endpoint khusus ADMIN (403) dan percobaan IDOR PATCH (404)
  if (cookieBenign) {
    for (let i = 1; i <= 2; i++) {
      const r2 = await requestHttp("GET", "/api/v1/pengguna", {
        headers: {
          "x-forwarded-for": "198.51.100.88",
          Cookie: cookieBenign,
        },
      });
      det02Results.push(`GET /api/v1/pengguna(user)=${r2.status}`);

      const r3 = await requestHttp("PATCH", `/api/v1/laporan/${990 + i}`, {
        headers: {
          "x-forwarded-for": "198.51.100.88",
          Cookie: cookieBenign,
        },
        body: { tersedia: false },
      });
      det02Results.push(`PATCH /api/v1/laporan/${990 + i}(idor)=${r3.status}`);
    }
  }
  console.log(`    Status DET-02: ${det02Results.join(" | ")}`);

  // ------------------------------------------------------------------
  // 3. SKENARIO DET-03: Port Scanning ke Layanan Internal (> 20 port / 5m)
  // ------------------------------------------------------------------
  console.log("\n[3] Skenario DET-03: Memindai 24 port lokal (termasuk 3000 & 5432) + menulis log UFW BLOCK...");
  const daftarPort = [
    21, 22, 23, 25, 110, 143, 445, 1433, 1521, 3000, 3306, 3389, 5432, 5900,
    6379, 8000, 8080, 8081, 8443, 8888, 9000, 9090, 9200, 27017,
  ];
  mkdirSync(path.dirname(LOG_UFW_PATH), { recursive: true });
  const hasilScan = [];
  for (const port of daftarPort) {
    const res = await probePortTcp("127.0.0.1", port);
    hasilScan.push(`${port}:${res.status}`);
    const tsUtc = new Date().toISOString();
    // Catat format standar Linux UFW BLOCK berstempel UTC ke monitoring/logs/ufw-lab.log untuk Alloy -> Loki
    appendFileSync(
      LOG_UFW_PATH,
      `${tsUtc} anonpulse-vm kernel: [UFW BLOCK] IN=eth0 OUT= MAC=00:00:00:00:00:00 SRC=198.51.100.99 DST=172.18.0.10 LEN=60 TOS=0x00 PREC=0x00 TTL=64 ID=54321 DF PROTO=TCP SPT=${41000 + port} DPT=${port} WINDOW=64240 SYN URGP=0\n`,
      "utf8"
    );
  }
  console.log(`    Port dipindai (${hasilScan.length}): ${hasilScan.slice(0, 8).join(", ")} ...`);
  console.log(`    Log UFW BLOCK tertulis ke: ${path.relative(process.cwd(), LOG_UFW_PATH)}`);
  console.log(`\n=== Simulasi Selesai (UTC: ${new Date().toISOString()}) ===`);
}

main().catch((err) => {
  console.error("Simulasi gagal:", err);
  process.exit(1);
});
