# Risk Register & Rencana Mitigasi — AnonPulse

> [!IMPORTANT]
> Dokumen ini merupakan penunjuk resmi (*pointer*) agar tidak terjadi duplikasi atau perbedaan skor risiko antar-milestone.
> **Sumber kebenaran tunggal (*Single Source of Truth*)** yang memuat tabel ancaman `TH-01`–`TH-10`, daftar risiko prioritas **`R-01`–`R-06`**, kontrol mitigasi `sec-0.2` dan `sec-0.3`, bukti pengujian nyata, serta analisis risiko tersisa berada di:
>
> 👉 **[`security/risk-register.md`](security/risk-register.md)**

Ringkasan pemetaan ID Risiko Prioritas pada [`security/risk-register.md`](security/risk-register.md):
- **`R-01` (`TH-08`):** Eksposur Langsung Aplikasi (`app:3000`), DoS Flooding, dan Ketersediaan Data
- **`R-02` (`TH-09`):** Enumerasi Tracking Token & Bypass Kontrol Lapisan Proxy
- **`R-03` (`TH-05`):** Eksposur Basis Data (`5432`), Penyadapan Trafik Tanpa TLS/HSTS, dan Kebocoran Secrets/Kunci
- **`R-04` (`TH-01`):** Brute-Force Akun Pengelola & Kebocoran Data Kredensial/PII
- **`R-05` (`TH-06`):** Residu Data Sensitif, Kepatuhan UU PDP, & Korupsi/Kehilangan Data Tanpa Backup
- **`R-06` (`TH-10`):** Privilege Escalation, Container Escape, & Penyalahgunaan Hak Akses Database
