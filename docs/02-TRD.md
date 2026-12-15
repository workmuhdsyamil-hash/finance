# TRD: Sistem Kewangan & Sumbangan DPPKKN

## 1. Overview
Satu Cloudflare Worker hidangkan frontend (static assets) dan API pada domain yang sama, jadi tiada isu CORS. Worker baca/tulis Google Sheet guna service account. Resit disimpan dalam Workers KV. Kod di GitHub (repo private), deploy automatik ke Cloudflare.

## 2. Technical Goals
- Mesra telefon, desktop pun selesa.
- Sehingga beratus ahli, beberapa admin serentak.
- Tiada build step, tiada framework.
- Kos RM0 pada free tier.

## 3. Technology Stack
| Layer | Teknologi | Fungsi | Sebab |
|-------|-----------|--------|-------|
| Frontend | HTML, CSS, JavaScript biasa | UI | Senang dijaga 3-5 tahun |
| Carta | Chart.js (versi dipin, fail dalam repo) | Carta | Tak bergantung CDN |
| Backend | Cloudflare Worker (JavaScript) | API, auth, role | Free tier |
| Barisan tulis | Durable Object (SQLite-backed) | Tulisan satu demi satu | Elak dua admin timpa data |
| Database | Google Sheets API v4 | Data | Sheet sama, exco boleh baca |
| Auth | Google Identity Services | Login | Tiada password |
| Hosting | Workers static assets | Hos | Satu projek sahaja |
| Fail | Workers KV | Resit, backup | Percuma, private |
| Jadual | Cron Trigger | Backup bulanan | Automatik |

Jangan guna `cdn.tailwindcss.com` (bukan untuk production).

## 4. Seni Bina
```
Browser --HTTPS--> Worker (static + /api/*)
                     |-- semak session & role
                     |-- Google OAuth token (JWT service account, RS256, WebCrypto)
                     |-- Sheets API  (baca: batchGet + cache 30s)
                     |-- Durable Object "Penulis" --> spreadsheets.batchUpdate
                     |-- KV: RESIT, BACKUP
```

## 5. Authentication & Authorization
1. Browser dapat ID token Google, hantar ke `POST /api/login`.
2. Worker verify signature (kunci awam Google), `aud`, `iss`, `exp`, `email_verified`.
3. Cari email dalam `AHLI`. Kalau tiada, masuk aliran daftar (status MENUNGGU).
4. Set cookie session: ditandatangani HMAC, `HttpOnly`, `Secure`, `SameSite=Lax`, tamat 12 jam.
5. Setiap request: semak cookie, kemudian baca role dan status semasa dari `AHLI` (cache maksimum 60 saat). Ahli dinyahaktif hilang akses dalam 1 minit.
6. Request tulis mesti lepas semakan header `Origin`.
7. Superadmin pertama ditentukan oleh secret `SUPERADMIN_EMAILS` (2 email).

## 6. Keselamatan
**Secrets (Cloudflare, jangan sekali-kali masuk GitHub):** `GOOGLE_SA_EMAIL`, `GOOGLE_SA_PRIVATE_KEY`, `SHEET_ID`, `SESSION_SECRET`, `SUPERADMIN_EMAILS`. `GOOGLE_CLIENT_ID` boleh public.

- Sheet private; share hanya kepada email service account (Editor) dan exco.
- Semua input disahkan di server (jenis, panjang, julat, ID wujud).
- Tulis ke Sheet sebagai `stringValue`/`numberValue`, bukan formula (elak formula injection).
- Frontend guna `textContent`, bukan `innerHTML` untuk data.
- Header: Content-Security-Policy, `X-Content-Type-Options: nosniff`, `Referrer-Policy`.
- Resit: had saiz, semak jenis fail dari kandungan (JPG, PNG, PDF sahaja), hanya pemilik dan admin boleh buka, dihantar dengan `nosniff`.
- Rate limit untuk login dan upload (contoh 10 upload sejam setiap ahli).
- PDPA: simpan nama, email, telefon, resit (mungkin ada no. akaun bank). Notis persetujuan semasa daftar. Tempoh simpan rekod kewangan dicadang 7 tahun (perlu disahkan).
- Backup: bulanan ke KV (simpan 12 terakhir) + superadmin download. Sebulan sekali juga buat salinan manual Sheet.

## 7. Had & Kuota
| Perkara | Had free | Kesan / tindakan |
|---------|----------|------------------|
| Sheets API | 60 baca dan 60 tulis seminit untuk satu user (service account dikira satu) | Guna `batchGet`, cache, retry bila 429 |
| Workers | 100,000 request sehari, 10 ms CPU | Test dengan data 5 tahun; kalau kena had, Workers Paid USD5 sebulan |
| KV | 1 GB, 1,000 write sehari | Kecilkan gambar ke bawah 300 KB (lebih kurang 3,000 resit); amaran pada 70% |
| Durable Objects | Ada free tier | Had semasa perlu disahkan masa setup |

## 8. Integrasi
Google Sheets API, Google Sign-In. toyyibPay kemudian (F-15): callback akan disahkan di server sebelum transaksi direkod.

## 9. Deployment & Environment
- Akaun: satu Gmail rasmi DPPKKN pegang Sheet, Google Cloud, Cloudflare, GitHub. 2-Step Verification wajib.
- Deploy: push ke GitHub `main`, Cloudflare build dan deploy.
- Domain: `*.workers.dev` percuma; domain sendiri pilihan.
- Ujian guna salinan Sheet, bukan Sheet sebenar.

## 10. Andaian & Soalan Terbuka
- Akaun Gmail biasa (bukan Workspace), jadi service account key boleh dicipta.
- Cookie `SameSite=Lax` supaya link dari WhatsApp kekal login.
