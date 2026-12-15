# IPD: Sistem Kewangan & Sumbangan DPPKKN

## 1. Overview
Bina ikut fasa, uji guna salinan Sheet, kemudian tukar sekali terus pada satu tarikh.

## 2. Goals
Semua feature Wajib dan Penting siap, lulus ujian, live, dan sistem lama dimatikan.

## 3. Prasyarat
| Perkara | Siapa |
|---------|-------|
| Gmail rasmi DPPKKN + 2-Step Verification | Exco |
| Akaun GitHub, Cloudflare, Google Cloud (guna Gmail tu) | Exco |
| Salinan Sheet untuk ujian | Exco |
| 2 email superadmin | Exco |
| Nama bank, no. akaun, nama akaun DPPKKN | Exco |
| Keputusan soalan terbuka PRD seksyen 9 | Bendahari |

## 4. Fasa Pelaksanaan
| Fasa | Kerja | Feature | Boleh diuji | Anggaran |
|------|-------|---------|-------------|----------|
| 0 | Akaun, key, repo, deploy kosong | - | Laman "hello" live | 2 jam |
| 1 | Login, role, Setup Sistem, ahli | F-01, F-02, F-12 | Daftar dan lulus | 5 jam |
| 2 | Migrasi | F-13 | Jumlah sepadan | 4 jam |
| 3 | Dashboard, lejar, tabung, Infaq/Kuliah | F-03, F-04, F-05, F-10 | Baki betul | 5 jam |
| 4 | Yuran | F-06, F-07 | Jana 12 bulan | 4 jam |
| 5 | Bayar, resit, sahkan | F-08, F-09, F-16 | Aliran penuh dari telefon | 6 jam |
| 6 | GLC | F-11 | Permohonan hingga diterima | 3 jam |
| 7 | Backup, ujian keselamatan, cutover | F-14 | Live | 4 jam |
| Kemudian | toyyibPay | F-15 | Bayar FPX | selepas daftar |

Anggaran masa termasuk testing, lebih kurang 33 jam. Ini tekaan, bukan janji.

## 5. Task Terperinci

### Fasa 0 (buat sendiri, ikut satu demi satu)
Nama menu mungkin sedikit berbeza.
- [ ] 0.1 Cipta Gmail rasmi, hidupkan 2-Step Verification.
- [ ] 0.2 github.com > New repository > nama `dppkkn-kewangan` > **Private**.
- [ ] 0.3 console.cloud.google.com > New Project > `dppkkn-sistem`.
- [ ] 0.4 APIs & Services > Library > "Google Sheets API" > Enable.
- [ ] 0.5 IAM & Admin > Service Accounts > Create > `sheet-bot` > Done (tak perlu role).
- [ ] 0.6 Klik service account > Keys > Add key > JSON. Fail ni rahsia: jangan hantar WhatsApp, jangan upload GitHub.
- [ ] 0.7 Buka salinan Sheet > Share > tampal email service account > Editor.
- [ ] 0.8 Google Auth Platform (OAuth consent) > External > isi nama app > publish.
- [ ] 0.9 Credentials > Create OAuth client ID > Web application. Authorized JavaScript origin = URL workers.dev (isi lepas 0.10).
- [ ] 0.10 dash.cloudflare.com > Workers & Pages > Create > sambung repo GitHub.
- [ ] 0.11 Workers KV > Create namespace > `dppkkn-fail`, bind pada Worker.
- [ ] 0.12 Worker > Settings > Variables and Secrets > masukkan secrets (TRD seksyen 6). Lepas tu simpan fail JSON di tempat selamat atau padam.

### Fasa 1
- [ ] 1.1 Struktur repo: `public/`, `src/` (auth, sheets, penulis, routes), `wrangler.jsonc` (F-01)
- [ ] 1.2 Token service account, baca/tulis Sheets, Durable Object Penulis (BSD 1)
- [ ] 1.3 S-02, S-03, session cookie (F-01)
- [ ] 1.4 `/api/setup` dan S-13 (BSD 6)
- [ ] 1.5 S-12 (F-02); AUDIT untuk setiap tulisan (F-12)

### Fasa 2
- [ ] 2.1 Import tab kewangan, Infaq, Kuliah dengan preview (F-13)
- [ ] 2.2 Import Jaulah termasuk warna cell (F-13)
- [ ] 2.3 Import GLC dan NGO (F-13)

### Fasa 3
- [ ] 3.1 S-01 dengan API agregat tanpa data peribadi (F-03)
- [ ] 3.2 S-07 tambah dan void (F-04)
- [ ] 3.3 Bahagian tabung dalam S-10 (F-05)
- [ ] 3.4 S-08 (F-10)

### Fasa 4
- [ ] 4.1 Jana dan edit yuran di S-10 (F-06)
- [ ] 4.2 S-06 dan bahagian yuran S-04 (F-07)

### Fasa 5
- [ ] 5.1 S-05, kecilkan gambar, simpan KV (F-08)
- [ ] 5.2 S-09, satu `batchUpdate` untuk BAYARAN, TRANSAKSI, YURAN (F-09)
- [ ] 5.3 S-14 resit rasmi (F-16)

### Fasa 6
- [ ] 6.1 S-11 penuh, rekod duit diterima (F-11)

### Fasa 7
- [ ] 7.1 Cron backup + download (F-14)
- [ ] 7.2 Jalankan semua ujian seksyen 6
- [ ] 7.3 Cutover (seksyen 7)

## 6. Pelan Testing
| Ujian | Cara | Lulus bila |
|-------|------|-----------|
| Tanpa login | Panggil `/api/*` terus | Ditolak kecuali ringkasan awam |
| Ahli cuba fungsi admin | Panggil API sahkan resit | Ditolak di server |
| Resit orang lain | Tukar ID dalam URL | Ditolak |
| Dua admin serentak | Sahkan resit sama | Seorang sahaja berjaya, satu transaksi |
| Fail jahat | Upload HTML dinamakan .jpg | Ditolak |
| Teks formula | Nama `=1+1` | Kekal sebagai teks |
| Data 5 tahun | Isi 20,000 baris ujian | Tiada ralat CPU, skrin di bawah 3 saat |
| Mobile | Telefon sebenar | Tiada skrol mendatar kecuali jadual yuran |

## 7. Deployment & Cutover
1. Share Sheet sebenar kepada service account.
2. Tukar secret `SHEET_ID` kepada Sheet sebenar.
3. Tekan Setup Sistem, kemudian migrasi.
4. Bendahari sahkan jumlah.
5. Sheet > File > Share > Publish to web > **Stop publishing**.
6. Apps Script > Deploy > Manage deployments > **Archive** semua.
7. Sheet > Share: buang "anyone with the link".
8. Hantar link baru kepada ahli.

## 8. Milestone (cadangan, boleh ubah)
| Milestone | Sasaran | Status |
|-----------|---------|--------|
| Fasa 0-1 | 22/12/2026 | Belum |
| Fasa 2-4 | 31/12/2026 | Belum |
| Fasa 5-6 | 08/01/2027 | Belum |
| Cutover | 15/01/2027 | Belum |

Publish to web dan Apps Script lama masih terbuka sehingga cutover. Kalau risau, hentikan lebih awal dan rekod terus dalam Sheet buat sementara.

## 9. Serahan
Link sistem, akaun rasmi (serahan secara bersemuka), manual ringkas ahli dan admin, satu sesi training, checklist tukar exco.

## 10. Risiko
| Risiko | Kawalan |
|--------|---------|
| Orang edit Sheet terus dan rosakkan header | Tab sistem diberi amaran; semak header semasa baca |
| Resit palsu | Padankan dengan penyata bank |
| Exco bertukar | Gmail organisasi, 2 superadmin |
| Had free tier | Ujian 20,000 baris; bajet USD5 sebulan sebagai sandaran |
| KV penuh | Amaran 70%, arkib tahunan |

---

## Arahan untuk AI coding tool
> Baca 01-PRD.md hingga 06-IPD.md. Bina sistem mengikut IPD, mulakan dengan Fasa 0 (pandu saya satu langkah demi satu) dan Fasa 1. Selepas setiap fasa, berhenti, ringkaskan apa yang siap dan cara test, dan tunggu saya sahkan. Jangan ubah skop atau skema tanpa tanya.
