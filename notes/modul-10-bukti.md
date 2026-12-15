# Catatan Bukti Pengujian Modul 10 — Autentikasi dan Otorisasi

Catatan sementara untuk Dokumen Teknis Modul 10 (tanpa nilai rahasia / cookie sesi asli).

## 1. Checkpoint 1 — `GET /api/auth/get-session` tanpa sesi

```http
HTTP/1.1 200 OK
vary: rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch
cache-control: no-store
content-type: application/json
pragma: no-cache

null
```

## 2. Checkpoint 2 — Promosi ADMIN & Uji Injeksi `role: "ADMIN"`

### Promosi ADMIN via server script
```text
npx tsx prisma/jadikan-admin.ts admin@contoh.test
Peran diperbarui: { email: 'admin@contoh.test', role: 'ADMIN' }
```

### Uji injeksi peran (`POST /api/auth/sign-up/email` dengan `"role": "ADMIN"`)
```bash
curl -i -X POST http://localhost:3000/api/auth/sign-up/email \
  -H "Content-Type: application/json" \
  -H "Origin: http://localhost:3000" \
  -d '{"name":"Penyusup","email":"penyusup@contoh.test","password":"rahasia-uji-123","role":"ADMIN"}'
```

```http
HTTP/1.1 200 OK
content-type: application/json
set-cookie: better-auth.session_token=<REDACTED>; Max-Age=604800; Path=/; HttpOnly; SameSite=Lax

{"token":"<REDACTED>","user":{"name":"Penyusup","email":"penyusup@contoh.test","emailVerified":false,"image":null,"createdAt":"2026-12-15T07:12:39.212Z","updatedAt":"2026-12-15T07:12:39.212Z","role":"PENGGUNA","id":"aGY6NnRsSHx5tdeECGvDzfDkz6uWIyDc"}}
```

Verifikasi tabel `"user"` di PostgreSQL: `penyusup@contoh.test` tersimpan dengan `role = "PENGGUNA"` (bukan `"ADMIN"`).

## 3. Checkpoint 3 — Pengujian `src/proxy.ts` dan Cookie Palsu

- Tamu tanpa cookie ke `GET /dasbor` -> `HTTP 307 Temporary Redirect` ke `/masuk` (dari `src/proxy.ts`).
- Cookie palsu `Cookie: better-auth.session_token=palsu` ke `GET /dasbor` -> lolos `src/proxy.ts`, tetapi ditolak `sesiWajib()` di `src/lib/dal.ts` dan tetap dialihkan ke `/masuk` tanpa membocorkan data laporan.
- Sesi `PENGGUNA` (`b@contoh.test`) ke `GET /dasbor` -> `HTTP 200`, peran aktif `PENGGUNA`, hanya menampilkan laporan milik sendiri (`Belum ada laporan dalam cakupan Anda.`).
- Sesi `ADMIN` (`admin@contoh.test`) ke `GET /dasbor` -> `HTTP 200`, peran aktif `ADMIN`, menampilkan seluruh 6 laporan di basis data.

## 4. Checkpoint 4 — Pengujian `curl -i` ke `GET /api/v1/pengguna`

### 4a. Tanpa sesi (diharapkan `401`)
```bash
curl -i http://localhost:3000/api/v1/pengguna
```

```http
HTTP/1.1 401 Unauthorized
vary: rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch
content-type: application/problem+json
Date: Tue, 15 Dec 2026 07:25:28 GMT
Connection: keep-alive
Keep-Alive: timeout=5
Transfer-Encoding: chunked

{"type":"about:blank","title":"Unauthorized","status":401,"detail":"Silakan masuk terlebih dahulu."}
```

### 4b. Sesi `PENGGUNA` (`a@contoh.test`, diharapkan `403`)
```bash
curl -i http://localhost:3000/api/v1/pengguna \
  -H "Cookie: better-auth.session_token=<nilai-cookie-PENGGUNA>"
```

```http
HTTP/1.1 403 Forbidden
vary: rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch
content-type: application/problem+json
Date: Tue, 15 Dec 2026 07:25:31 GMT
Connection: keep-alive
Keep-Alive: timeout=5
Transfer-Encoding: chunked

{"type":"about:blank","title":"Forbidden","status":403,"detail":"Peran Anda tidak memiliki izin ini."}
```

### 4c. Sesi `ADMIN` (`admin@contoh.test`, diharapkan `200`)
```bash
curl -i http://localhost:3000/api/v1/pengguna \
  -H "Cookie: better-auth.session_token=<nilai-cookie-ADMIN>"
```

```http
HTTP/1.1 200 OK
vary: rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch
content-type: application/json
Date: Tue, 15 Dec 2026 07:25:31 GMT
Connection: keep-alive
Keep-Alive: timeout=5
Transfer-Encoding: chunked

{"data":[{"id":"haYIhRexG726FbEluE1rT51lS8Z1YXuU","name":"Pengguna A","email":"a@contoh.test","role":"PENGGUNA"},{"id":"oz99b9qpEKqquSoEcCEgVpIhXzIjmEoY","name":"Pengguna B","email":"b@contoh.test","role":"PENGGUNA"},{"id":"2qcMtqTac5rtr8KjlLVDSq2aQTxV8hz2","name":"Admin Uji","email":"admin@contoh.test","role":"ADMIN"},{"id":"aGY6NnRsSHx5tdeECGvDzfDkz6uWIyDc","name":"Penyusup","email":"penyusup@contoh.test","role":"PENGGUNA"}]}
```

## 5. Checkpoint 5 — Uji Akses Tidak Sah & Uji Regresi IDOR (Vitest)

### 5a. Keluaran Uji Regresi (saat `cakupanLaporan` diubah sementara menjadi `() => ({})`)
```text
 ❯ tests/api/akses-laporan.test.ts (7 tests | 1 failed) 506ms
   ❯ DELETE /api/v1/laporan/{id} (4)
     ✓ tanpa sesi menghasilkan 401 384ms
     × pengguna lain (IDOR) menghasilkan 404 33ms
     ✓ pemilik menghasilkan 204 15ms
     ✓ admin menghasilkan 204 14ms
   ✓ GET /api/v1/pengguna (3)
     ✓ sesi null menghasilkan 401 14ms
     ✓ sesi { id: 'uji-a', peran: 'PENGGUNA' } menghasilkan 403 14ms
     ✓ sesi { id: 'uji-admin', peran: 'ADMIN' } menghasilkan 200 29ms
 ❯ tests/aksi/hapus-laporan.test.ts (3 tests | 1 failed) 547ms
   ❯ Server Action hapusLaporan dipanggil langsung (3)
     ✓ tanpa sesi 495ms
     × pengguna lain (IDOR) 30ms
     ✓ pemilik 16ms

FAIL  tests/aksi/hapus-laporan.test.ts > Server Action hapusLaporan dipanggil langsung > pengguna lain (IDOR)
AssertionError: expected 'Laporan dihapus.' to be 'Laporan tidak ditemukan.'

FAIL  tests/api/akses-laporan.test.ts > DELETE /api/v1/laporan/{id} > pengguna lain (IDOR) menghasilkan 404
AssertionError: expected 204 to be 404

 Test Files  2 failed (2)
      Tests  2 failed | 8 passed (10)
```

### 5b. Keluaran `npx vitest run` (setelah `cakupanLaporan` dikembalikan)
```text
 RUN  v5.1.2 C:/Kuliah/Sem5/Aplikasi/anonpulse

 ✓ tests/aksi/hapus-laporan.test.ts (3 tests)
 ✓ tests/api/akses-laporan.test.ts (7 tests)
 ✓ tests/api/laporan-id.test.ts (8 tests)
 ✓ tests/api/laporan.test.ts (6 tests)
 ✓ tests/eksternal/cuaca.test.ts (4 tests)
 ✓ tests/api/cuaca.test.ts (2 tests)

 Test Files  6 passed (6)
      Tests  30 passed (30)
```
