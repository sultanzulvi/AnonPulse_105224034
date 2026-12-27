# Kebijakan Firewall, Segmentasi Jaringan, dan TLS — AnonPulse

- **Tanggal:** 2026-12-27
- **Versi Rilis:** `sec-0.3` (Tugas 3 KKS — Bagian A1)
- **Rujukan Risk Register:** [`security/risk-register.md`](risk-register.md)

---

## 1. Tabel Allow-List Layanan & Segmentasi Jaringan

Prinsip yang diterapkan adalah ***default deny incoming*** dan ***least exposure***: hanya *reverse proxy* TLS (`caddy:2.9-alpine`) yang boleh mempublikasikan port ke host (`80/tcp` dan `443/tcp`), sedangkan container aplikasi (`app:3000`) dan basis data (`db:5432`) sepenuhnya terisolasi di jaringan internal Docker.

| Layanan | Port / Protokol | Kebijakan | Sumber yang Diizinkan | Alasan Teknis | Rujukan Risk ID |
| :--- | :---: | :---: | :--- | :--- | :---: |
| **HTTPS (`proxy` Caddy)** | `443/tcp` | **ALLOW** | Jaringan pengguna / klien web | Satu-satunya pintu masuk aplikasi dengan terminasi TLS 1.2/1.3 dan HSTS (`max-age=63072000; includeSubDomains`). | **R-03**, **R-05** |
| **HTTP (`proxy` Caddy)** | `80/tcp` | **ALLOW (Redirect)** | Jaringan pengguna / klien web | Hanya digunakan untuk pengalihan permanen (`308`) ke HTTPS `443/tcp` dan tantangan ACME bila menggunakan sertifikat publik. | **R-03** |
| **SSH Administrasi VM** | `22/tcp` | **ALLOW (Terbatas)** | Subnet host-only / VPN admin (`192.168.56.0/24`) | Akses pemeliharaan server terbatas dari jaringan admin, dikombinasikan dengan SSH key-only (`PasswordAuthentication no`, `PermitRootLogin no`). | **R-04**, **R-06** |
| **Next.js (`app`)** | `3000/tcp` | **DENY (Eksternal)** | Hanya container `proxy` via jaringan `frontend` | Mencegah bypass TLS/HSTS dan serangan langsung ke server aplikasi; tidak mempublikasikan `ports:` di `compose.yaml`. | **R-01**, **R-02**, **R-06** |
| **PostgreSQL (`db`)** | `5432/tcp` | **DENY (Eksternal)** | Hanya container `app` via jaringan `backend` (`internal: true`) | Melindungi basis data laporan & kredensial dari pemindaian/akses luar dan memutus jalur keluar (*egress*) DB ke internet. | **R-03**, **R-04**, **R-06** |
| **Seluruh port lainnya** | `*` | **DEFAULT DENY** | Tidak ada (`deny incoming`) | Meminimalkan *attack surface* host terhadap layanan tak terduga. | **R-01**, **R-06** |

---

## 2. Arsitektur Segmentasi Docker Compose (`compose.yaml`)

```text
[Klien / Browser] --(80/443 HTTPS TLS 1.2/1.3)--> [proxy: caddy:2.9-alpine]
                                                         |
                                                (jaringan: frontend)
                                                         |
                                                         v
                                               [app: Next.js :3000]  (tanpa ports host)
                                                         |
                                           (jaringan: backend, internal: true)
                                                         |
                                                         v
                                               [db: PostgreSQL :5432] (tanpa ports host, tanpa egress internet)
```

---

## 3. Aturan Firewall Host (`ufw`)

Perintah pengerasan firewall pada host VM Linux (Ubuntu 24.04 LTS):

```bash
# 1. Reset dan tetapkan kebijakan default deny incoming, allow outgoing
sudo ufw default deny incoming
sudo ufw default allow outgoing

# 2. Izinkan SSH hanya dari subnet host-only / VPN admin (ganti sesuai subnet lab VM)
sudo ufw allow from 192.168.56.0/24 to any port 22 proto tcp comment "SSH admin terbatas"

# 3. Izinkan HTTP (redirect) dan HTTPS menuju reverse proxy Caddy
sudo ufw allow 80/tcp comment "HTTP redirect ke HTTPS"
sudo ufw allow 443/tcp comment "HTTPS TLS 1.2/1.3 AnonPulse"

# 4. Pastikan port internal 3000 & 5432 ditolak dari luar
sudo ufw deny 3000/tcp comment "Tolak akses langsung Next.js"
sudo ufw deny 5432/tcp comment "Tolak akses langsung PostgreSQL"

# 5. Aktifkan firewall dan verifikasi status
sudo ufw --force enable
sudo ufw status verbose
```

---

## 4. Jebakan Port Docker Melewati `ufw` & Mitigasinya

> [!WARNING]
> **Mengapa `ufw deny 3000` atau `ufw deny 5432` saja TIDAK CUKUP saat memakai Docker?**
> Secara bawaan, Docker menulis aturan NAT (`PREROUTING` / `DOCKER` chain) langsung ke `iptables`/`nftables` pada *hook* yang dievaluasi **sebelum** rantai `INPUT` milik `ufw`. Akibatnya, setiap layanan di `compose.yaml` yang memiliki `ports: - "3000:3000"` atau `"5432:5432"` akan tetap terekspos ke semua antarmuka host (`0.0.0.0`) dan **melewati aturan `ufw deny`**!

**Mitigasi berlapis yang diterapkan pada AnonPulse (`sec-0.3`):**
1. **Menghapus `ports:` pada `app` dan `db`** di [`compose.yaml`](../compose.yaml) sehingga Docker tidak pernah membuat aturan `DNAT` host untuk port `3000` maupun `5432`.
2. **Isolasi Jaringan `backend: { internal: true }`:** Container `db` hanya terhubung ke jaringan `backend` bertipe `internal: true` (tidak terhubung ke *bridge* eksternal dan tidak memiliki rute *default gateway* ke internet).
3. **Satu Pintu Masuk (`proxy`):** Hanya container `proxy` (`caddy:2.9-alpine`) yang menerbitkan port `80` & `443`, sekaligus menegakkan TLS 1.2/1.3, pengalihan HTTP→HTTPS, dan header `Strict-Transport-Security`.
4. **Rujukan Bukti Verifikasi:**
   - Pemindaian sebelum kontrol: [`security/scan-before.txt`](scan-before.txt)
   - Pemindaian sesudah kontrol (termasuk uji negatif port `3000` & `5432`): [`security/scan-after.txt`](scan-after.txt)
   - Uji protokol TLS 1.3, penolakan TLS 1.1, HSTS, dan redirect HTTP→HTTPS: [`security/tls-check.txt`](tls-check.txt)
