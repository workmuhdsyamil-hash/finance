# Panduan Setup Step by Step

Panduan ini untuk bahagian yang mesti dibuat sendiri (IPD Fasa 0, cutover, serahan). Kod semua fasa sudah siap dalam repo ini. Nama menu Google dan Cloudflare kadang-kadang berubah sedikit, tapi ikut urutan dan perkataan utama akan jumpa.

**Peraturan emas:** fail JSON service account itu rahsia. Jangan hantar WhatsApp, jangan upload GitHub, jangan screenshot. Fail `.gitignore` dalam repo sudah halang `service-account*.json` dan `.dev.vars`, tapi jangan bergantung pada itu sahaja.

Anggaran masa: 1.5 hingga 2 jam untuk bahagian A hingga F kali pertama.

---

## A. Akaun (IPD 0.1 hingga 0.3)

1. **Gmail rasmi DPPKKN**, hidupkan 2-Step Verification (myaccount.google.com > Security). Guna email organisasi, bukan peribadi, supaya bila exco bertukar akses tidak hilang.
2. Daftar **GitHub** dan **Cloudflare** guna Gmail tu.
3. Tentukan **2 email superadmin** (contoh: pengerusi dan bendahari). Sistem menolak nyahaktif superadmin kalau tinggal kurang daripada 2.

## B. Google Cloud (IPD 0.3 hingga 0.9)

Semua di console.cloud.google.com, login dengan Gmail rasmi.

1. **0.3** Project > New Project > nama `dppkkn-sistem`.
2. **0.4** APIs & Services > Library > cari "Google Sheets API" > Enable.
3. **0.5** IAM & Admin > Service Accounts > Create service account > nama `sheet-bot` > Done. Tak perlu pilih role.
4. **0.6** Klik `sheet-bot` > tab Keys > Add key > Create new key > JSON > Create. Satu fail `.json` akan turun. Simpan di tempat selamat. Dalam fail tu ada `client_email` (email service account) dan `private_key`.
5. **0.7** Buat **salinan Sheet** dahulu (File > Make a copy) untuk ujian. Buka salinan > Share > tampal `client_email` tadi > role **Editor** > hantar (matikan "notify" kalau ada).
6. **0.8** Menu "Google Auth Platform" (atau APIs & Services > OAuth consent screen) > Get started > App name `Sistem Kewangan DPPKKN`, email sokongan Gmail rasmi > Audience **External** > Create. Kemudian pastikan status **In production** (Publish app). Kalau kekal "Testing", hanya test users boleh login dan token tamat cepat.
7. **0.9** Credentials > Create credentials > OAuth client ID > Application type **Web application** > nama `dppkkn-web`.
   - **Authorized JavaScript origins** biar kosong dahulu. Anda isi selepas langkah D (bila dah tahu URL workers.dev).
   - Authorized redirect URIs: tak perlu.
   - Salin **Client ID** (berakhir `.apps.googleusercontent.com`). Ini bukan rahsia, tapi kita simpan sebagai secret juga.

## C. Cloudflare KV, sebelum deploy (IPD 0.11)

Langkah ini saya alihkan **sebelum** sambung repo, sebab `wrangler.jsonc` perlu ID KV, kalau tidak deploy pertama gagal.

1. dash.cloudflare.com > Storage & databases > Workers KV > Create instance/namespace > nama `dppkkn-fail`.
2. Salin **Namespace ID** (rentetan 32 aksara).
3. Dalam repo, edit `wrangler.jsonc`, gantikan `ISI_ID_KV_DI_SINI` dengan ID tadi. Simpan.

## D. GitHub dan deploy (IPD 0.2, 0.10)

1. **0.2** github.com > New repository > nama `dppkkn-kewangan` > **Private**.
2. Letak kod dalam repo. Dua cara:
   - Kalau repo dilampirkan pada sesi Claude ini, saya boleh push. Beritahu saya.
   - Atau muat naik sendiri: dalam repo GitHub > Add file > Upload files > seret semua kandungan folder projek **kecuali** `node_modules` dan `.wrangler`. Kalau GitHub kata terlalu banyak fail (had 100 sekali upload), muat naik dalam 2 hingga 3 kelompok (`public`, `src`, kemudian fail akar).
   - Semak: **jangan ada** `.dev.vars` atau fail JSON service account dalam repo.
3. **0.10** Cloudflare > Workers & Pages > Create > **Import a repository** (Workers Builds) > pilih `dppkkn-kewangan`.
   - Build command: kosongkan.
   - Deploy command: `npx wrangler deploy`.
   - Root directory: biar kosong.
4. Tunggu deploy siap. Dapat URL macam `https://dppkkn-kewangan.<akaun-anda>.workers.dev`. **Salin URL ni.**
5. Kembali ke Google Cloud > Credentials > klik `dppkkn-web` > Authorized JavaScript origins > Add URI > tampal URL workers.dev (tanpa `/` di hujung) > Save. Kadang-kadang ambil beberapa minit untuk berkesan.

Kalau deploy gagal dengan mesej tentang KV: semak ID dalam `wrangler.jsonc`. Kalau gagal tentang Durable Object: lihat bahagian Masalah lazim di bawah.

## E. Secrets (IPD 0.12)

Cloudflare > Workers & Pages > `dppkkn-kewangan` > Settings > Variables and Secrets > Add. Pilih jenis **Secret** untuk kesemuanya.

| Nama | Nilai |
|------|-------|
| `SHEET_ID` | ID salinan Sheet. Dalam URL Sheet: `docs.google.com/spreadsheets/d/`**`INI_IDNYA`**`/edit` |
| `GOOGLE_SA_EMAIL` | `client_email` daripada fail JSON |
| `GOOGLE_SA_PRIVATE_KEY` | Tampal **seluruh kandungan fail JSON**, atau hanya nilai `private_key` (bermula `-----BEGIN PRIVATE KEY-----`). Kedua-duanya diterima |
| `SESSION_SECRET` | Rentetan rawak panjang. Jana dengan: `openssl rand -base64 48` di terminal, atau guna pengurus kata laluan (minimum 32 aksara) |
| `SUPERADMIN_EMAILS` | Dua email dipisah koma, contoh `pengerusi@gmail.com,bendahari@gmail.com`. Mesti email Google sebenar masing-masing |
| `GOOGLE_CLIENT_ID` | Client ID daripada langkah B.7 |

Tekan **Deploy** selepas simpan (Cloudflare akan minta deploy semula versi). Lepas tu fail JSON: simpan di tempat selamat luar sistem (contoh pengurus kata laluan bendahari), atau padam kalau yakin boleh jana semula.

## F. Setup sistem dan semakan pertama

1. Buka URL workers.dev > Log masuk dengan Google (guna salah satu email superadmin).
2. Anda akan nampak "Sistem belum disetup". Tekan **Pergi ke Sistem**.
3. Skrin **Sistem** papar checklist. Semua baris mesti "Siap". Kalau ada yang merah:
   - "Worker tidak boleh akses Google Sheet": Sheet belum dikongsi kepada `client_email`, atau Sheets API belum Enable, atau `SHEET_ID` salah.
   - GOOGLE_CLIENT_ID belum: secret belum disimpan atau belum redeploy.
4. Tekan **Setup sistem**. Ia cipta 11 tab baharu dalam Sheet (tab lama tak disentuh), isi senarai tabung, dan daftar kedua-dua superadmin.
5. Isi **Maklumat bank** (nama bank, no. akaun, nama pemegang akaun DPPKKN) dan simpan. Ahli akan nampak ini bila nak bayar.
6. Log masuk dengan email superadmin kedua (browser lain atau incognito) untuk pastikan dua-dua boleh masuk.

## G. Soalan untuk bendahari (PRD seksyen 9)

Dapatkan jawapan **sebelum** migrasi:

1. Antara tab kewangan dan tab Infaq, angka mana betul (Mei, Jun, Julai 2025)?
2. Kutipan Kuliah dah termasuk dalam tab kewangan atau belum? (Kalau sudah, jangan import tab Kuliah sebagai transaksi, nanti kira dua kali.)
3. Duit GLC untuk NGO diserahkan semula kepada NGO? Kalau ya, ia direkod sebagai duit keluar (guna Lejar > Tambah rekod > Keluar).
4. Kadar yuran Jaulah sekarang berapa? (Diperlukan semasa migrasi Jaulah dan jana yuran.)

## H. Migrasi data lama (guna salinan Sheet dahulu)

Skrin Sistem > Migrasi data lama. Untuk setiap jenis: pilih jenis dan tab, tekan **Pratonton**, semak, tanda baris yang tidak mahu diimport, isi jumlah yang bendahari sahkan, kemudian **Tulis ke Sheet**. Pratonton tidak menulis apa-apa. Menulis dua kali tidak menggandakan data.

Urutan disyorkan:
1. **Lejar kewangan** (tab laporan kewangan). Bendahari beri jumlah masuk dan keluar. Kalau tak sama, sistem tolak dan tunjuk angka dikira.
2. **Infaq** dan **Kuliah** (ikut jawapan soalan 2).
3. **Yuran Jaulah**. Isi kadar. Sel berwarna hijau dikira SUDAH. Ahli lama dicipta sebagai "Belum daftar" dan akan dipadankan bila dia mendaftar (Ahli > Padankan).
4. **GLC / NGO**.
5. Bila semua dah sah: **Tandakan migrasi selesai**.

**Penting, jujur:** saya tak pernah nampak susun atur tab lama sebenar. Pembaca tab (parser) bersifat agak pintar tapi tekaan. Kalau pratonton nampak salah (lajur tersasar, jumlah tak sama), jangan tulis. Hantar kepada saya 5 hingga 10 baris atas setiap tab (screenshot, buang nama sebenar kalau perlu) dan saya laraskan parser.

## I. Ujian dunia sebenar sebelum cutover (IPD seksyen 6)

Ujian automatik (mock) sudah lulus, tapi benda ini hanya boleh disahkan di persekitaran sebenar:

- [ ] Login Google betul-betul berjaya di telefon (bukan komputer sahaja).
- [ ] Daftar akaun ahli ujian, lulus, hantar bayaran dengan **gambar resit sebenar daripada kamera telefon** dan PDF.
- [ ] Sahkan resit, semak no. resit `DPPKKN-2026-0001` keluar dan baris baharu betul dalam Sheet (tab BAYARAN, TRANSAKSI, YURAN, AUDIT).
- [ ] Dua admin tekan Sahkan serentak: hanya satu berjaya.
- [ ] Prestasi dengan data banyak: kalau lejar anda besar (10 hingga 20 ribu baris), buka Dashboard dan Lejar, pastikan tak ada ralat 1102 / "exceeded CPU". Kalau ada, beritahu saya, ada pilihan (Workers Paid, USD5 sebulan, adalah sandaran dalam IPD risiko).
- [ ] Backup: tekan **Backup sekarang**, muat turun, buka fail JSON.
- [ ] Padam salinan ujian bila puas hati, atau kekalkan sebagai sandbox.

## J. Cutover (IPD seksyen 7)

Buat ini bila ujian lulus dan bendahari sahkan jumlah.

1. Kongsi **Sheet sebenar** kepada `client_email` service account (Editor).
2. Cloudflare > Variables and Secrets > tukar `SHEET_ID` kepada Sheet sebenar > deploy semula.
3. Skrin Sistem > Setup sistem, kemudian migrasi (bahagian H).
4. Bendahari sahkan jumlah di Dashboard dan Lejar sama dengan Sheet lama.
5. Sheet > File > Share > Publish to web > **Stop publishing**.
6. Apps Script > Deploy > Manage deployments > **Archive** semua deployment.
7. Sheet > Share > buang "Anyone with the link".
8. Hantar pautan sistem baharu kepada ahli (WhatsApp group).

Sebelum cutover, Publish to web dan Apps Script lama masih terbuka. Kalau risau, hentikan lebih awal dan rekod terus dalam Sheet sementara.

Selepas cutover, **jangan edit tab sistem terus dalam Sheet** (BAYARAN, TRANSAKSI, YURAN dan lain-lain). Sistem semak header setiap kali baca, dan baris yang disunting tangan tidak masuk audit.

## K. Serahan dan jangka panjang (IPD seksyen 9)

- Link sistem, dan akaun rasmi (Gmail, GitHub, Cloudflare, Google Cloud) diserahkan **secara bersemuka**, bukan melalui WhatsApp.
- Satu sesi training untuk admin: semak resit (lihat penyata bank dahulu), void kesilapan, jana yuran bulanan, backup.
- Manual ringkas ahli: log masuk Google, daftar, bayar, muat naik resit.
- **Checklist tukar exco:** (1) tambah superadmin baharu di Ahli > Role, (2) pastikan sentiasa 2 superadmin aktif, (3) tukar kata laluan Gmail rasmi dan semak 2-Step, (4) padam akses lama di GitHub dan Cloudflare, (5) bendahari baharu muat turun backup, (6) kemas kini maklumat bank kalau berubah.
- Setiap awal tahun: muat turun **Arkib resit** tahun lepas (Sistem > Backup dan arkib), simpan di Drive luar. Sistem beri amaran bila KV capai 70% daripada 1 GB.
- Backup automatik berjalan 1hb setiap bulan (8 pagi waktu Malaysia), simpan 12 bulan. Simpan salinan luar sekurang-kurangnya sekali setahun.

---

## Masalah lazim

| Gejala | Punca biasa |
|--------|-------------|
| Butang Google tak keluar / "GOOGLE_CLIENT_ID kosong" | Secret belum disimpan atau belum deploy semula |
| Pop-up Google ralat `origin_mismatch` | URL workers.dev belum ditambah di Authorized JavaScript origins, atau ada `/` di hujung, atau baru tambah (tunggu beberapa minit) |
| "Sistem belum disetup" untuk ahli biasa | Superadmin belum tekan Setup sistem |
| Sheets 403 / "The caller does not have permission" | Sheet belum dikongsi kepada `client_email` sebagai Editor |
| Sheets 404 | `SHEET_ID` salah |
| "Header tab ... tidak sepadan" semasa setup | Ada tab lama bernama sama dengan tab sistem (contoh `AHLI`). Namakan semula tab lama dahulu |
| Deploy gagal: Durable Objects | Pastikan `migrations` dalam `wrangler.jsonc` tidak diubah. Kalau akaun Cloudflare anda mengehadkan DO pada pelan percuma, semak Cloudflare docs semasa atau naik taraf ke Workers Paid |
| Gambar resit ditolak | Hanya JPG, PNG, PDF. Gambar dikecilkan automatik di telefon. PDF maksimum 1 MB |
| Ahli log masuk tetapi "Menunggu kelulusan" | Admin perlu lulus di Ahli (atau Padankan jika dia ahli lama) |

## Jalankan ujian di komputer (pilihan, untuk pembangun)

```bash
npm install
node test/run.mjs smoke     # asas
node test/run.mjs uji       # e2e penuh (128 semakan)
node test/run.mjs uji2      # migrasi + 20,000 baris (47 semakan)
node test/run.mjs browser   # UI sebenar dengan Playwright (33 semakan)
```
Ujian menggunakan mock Google tempatan, bukan Google sebenar.
