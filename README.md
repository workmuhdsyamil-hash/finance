# Sistem Kewangan & Sumbangan DPPKKN

Aplikasi web untuk rekod kewangan, yuran Jaulah, sumbangan ahli dengan muat naik resit, dan kutipan GLC. Menggantikan sistem lama (HTML + Apps Script + published CSV).

- **Hosting:** Cloudflare Worker (API) + static assets (`public/`), tiada build step.
- **Pangkalan data:** Google Sheets (11 tab sistem), diakses melalui service account.
- **Tulis:** Durable Object `Penulis` menyusun semua tulis satu demi satu, cache baca 30 saat.
- **Resit dan backup:** Workers KV.
- **Login:** Google Identity Services, sesi cookie HMAC.
- **Frontend:** vanilla JS (ES modules), tanpa framework.

Dokumen reka bentuk ada dalam `docs/` (PRD, TRD, AFD, DBD, BSD, IPD).

## Mula

Ikut **[PANDUAN-SETUP.md](PANDUAN-SETUP.md)** dari awal sampai akhir.

## Struktur

```
src/            Worker: index.js (pintu masuk), penulis.js (DO), actions/, sistem.js, migrasi.js
public/         Frontend (index.html, css/, js/pages/, icons/)
test/           Mock Google + ujian e2e + ujian browser
docs/           PRD, TRD, AFD, DBD, BSD, IPD
wrangler.jsonc  Konfigurasi (isi ID KV sebelum deploy pertama)
```

## Tidak termasuk

F-15 (bayaran dalam talian melalui toyyibPay) ditandakan "Kemudian" dalam PRD dan tidak dibina.

## Keselamatan

Jangan commit `.dev.vars`, fail JSON service account atau `*.pem`. Rahsia hanya dalam Cloudflare Secrets.
