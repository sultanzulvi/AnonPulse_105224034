# Catatan Bukti Praktikum Modul 9

## Bagian 1 — Layanan Eksternal (`GET /api/v1/cuaca`)

### 1. Kondisi Normal (`200 OK`)

Perintah:
```bash
curl.exe -i http://localhost:3000/api/v1/cuaca
```

Keluaran:
```http
HTTP/1.1 200 OK
vary: rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch
cache-control: no-store
content-type: application/json
Date: Thu, 10 Dec 2026 07:52:05 GMT
Connection: keep-alive
Keep-Alive: timeout=5
Transfer-Encoding: chunked

{"suhuC":30.6,"waktu":"2026-12-10T14:45"}
```

### 2. Kondisi Gagal Layanan (`503 Service Unavailable`)

`CUACA_API_URL` di `.env.local` diubah sementara menjadi `https://api.open-meteo.invalid/v1/forecast`, lalu server dimulai ulang.

Perintah:
```bash
curl.exe -sS -i http://localhost:3000/api/v1/cuaca
```

Keluaran:
```http
HTTP/1.1 503 Service Unavailable
vary: rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch
content-type: application/problem+json
Date: Thu, 10 Dec 2026 07:56:30 GMT
Connection: keep-alive
Keep-Alive: timeout=5
Transfer-Encoding: chunked

{"type":"about:blank","title":"Service Unavailable","status":503,"detail":"Layanan cuaca belum dapat dihubungi. Coba lagi beberapa saat."}
```

Log terminal server (`npm run dev`):
```text
cuaca: gagal TypeError
 GET /api/v1/cuaca 503 in 547ms (next.js: 402ms, application-code: 146ms)
```

### 3. Validasi OpenAPI (`npx @redocly/cli lint docs/api/openapi.yaml`)

```text
validating docs\api\openapi.yaml...
docs\api\openapi.yaml: validated in 108ms

Woohoo! Your API description is valid.
You have 1 warning. (operation-4xx-response pada GET /cuaca)
```

---

## Bagian 4 — Pengujian Route Handler dengan Vitest

### 1. Keluaran `npm run test:run`

```text
> anonpulse@0.1.0 test:run
> vitest run

 RUN  v5.1.2 C:/Kuliah/Sem5/Aplikasi/anonpulse

 ✓ tests/api/laporan-id.test.ts (8 tests) 434ms
 ✓ tests/api/laporan.test.ts (6 tests) 414ms

 Test Files  2 passed (2)
      Tests  14 passed (14)
   Duration  2.08s
```

### 2. Verifikasi Isolasi Basis Data Pengembangan (`anonpulse_db`)

```text
DEV_DB (anonpulse_db) Laporan count BEFORE: 6
DEV_DB (anonpulse_db) Laporan count AFTER:  6
```
*(Seluruh pengujian hanya berjalan pada basis data uji `produk_test` via `.env.test`.)*

---

## Bagian 5 — Tiruan Layanan Eksternal & Uji Mutasi

### 1. Uji Mutasi (Status Validasi POST Diubah Sementara dari `422` ke `400`)

```text
 ❯ tests/api/laporan.test.ts (6 tests | 2 failed) 535ms
   ❯ POST /api/v1/laporan menolak masukan salah (3)
     ✓ JSON rusak 7ms
     × judul kosong 16ms
     × kategori di luar pilihan 6ms

FAIL  tests/api/laporan.test.ts > POST /api/v1/laporan menolak masukan salah > judul kosong
FAIL  tests/api/laporan.test.ts > POST /api/v1/laporan menolak masukan salah > kategori di luar pilihan
AssertionError: expected 400 to be 422 // Object.is equality

- Expected
+ Received

- 422
+ 400

 Test Files  1 failed | 3 passed (4)
      Tests  2 failed | 18 passed (20)
```

### 2. Setelah Kode Dikembalikan (Verifikasi Akhir 20 Uji Lulus)

```text
> anonpulse@0.1.0 test:run
> vitest run

 ✓ tests/api/laporan-id.test.ts (8 tests)
 ✓ tests/api/laporan.test.ts (6 tests)
 ✓ tests/eksternal/cuaca.test.ts (4 tests)
 ✓ tests/api/cuaca.test.ts (2 tests)

 Test Files  4 passed (4)
      Tests  20 passed (20)
```


