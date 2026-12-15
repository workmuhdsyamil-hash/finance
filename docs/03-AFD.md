# AFD: Sistem Kewangan & Sumbangan DPPKKN

## 1. Overview
Pelawat terus nampak dashboard ringkasan. Butang "Log masuk" bawa ahli ke laman sendiri; admin dapat menu tambahan.

## 2. Senarai Skrin
| ID | Skrin | Role | Feature | Tujuan | Data (BSD) |
|----|-------|------|---------|--------|-----------|
| S-01 | Dashboard | semua | F-03 | Jumlah, carta, tapis | TRANSAKSI, TABUNG |
| S-02 | Log masuk & daftar | semua | F-01 | Login Google, notis PDPA, nama, telefon | AHLI |
| S-03 | Menunggu kelulusan | R-03 baru | F-01 | Maklum status | AHLI |
| S-04 | Laman saya | R-03, R-02, R-01 | F-07, F-16 | Yuran saya, tunggakan, sejarah bayaran | YURAN, BAYARAN |
| S-05 | Bayar / Sumbang | R-03, R-02, R-01 | F-08 | Pilih item, upload resit | YURAN_ITEM, TABUNG, BAYARAN |
| S-06 | Status yuran | R-01, R-02, R-03 (baca) | F-07 | Jadual ahli lawan item | AHLI, YURAN |
| S-07 | Lejar | R-01, R-02, R-03 (baca) | F-04 | Masuk/keluar, tambah, void | TRANSAKSI |
| S-08 | Infaq & Kuliah | R-01, R-02, R-03 (baca) | F-10 | Kutipan bulanan | TRANSAKSI, TABUNG |
| S-09 | Semakan resit | R-01, R-02 | F-09 | Sah / tolak | BAYARAN, fail resit |
| S-10 | Tabung & yuran | R-01, R-02 | F-05, F-06 | Urus tabung, jana yuran | TABUNG, YURAN_ITEM, YURAN, TETAPAN |
| S-11 | GLC | R-01, R-02 | F-11 | Permohonan dan follow up | GLC, NGO, PERMOHONAN, TRANSAKSI |
| S-12 | Ahli | R-01, R-02 | F-02 | Lulus, role, padankan rekod | AHLI |
| S-13 | Sistem | R-01 | F-12, F-13, F-14 | Setup, migrasi, audit, backup | AUDIT, TETAPAN |
| S-14 | Resit rasmi | R-01, R-02, R-03 (sendiri) | F-16 | Print / PDF | BAYARAN, TRANSAKSI |

## 3. Key User Journeys

### Daftar (R-03)
1. S-02: login Google, baca notis, isi nama dan telefon.
2. S-03: menunggu.
3. Admin di S-12 luluskan, atau padankan dengan nama sedia ada dari sheet lama supaya sejarah bayaran melekat.

### Bayar yuran / sumbang (R-03)
1. S-04: tekan "Bayar".
2. S-05: tanda yuran (boleh beberapa bulan) dan/atau pilih tabung serta isi jumlah.
3. Sistem papar jumlah dan butiran akaun bank DPPKKN.
4. Ahli transfer, upload resit, isi tarikh dan no. rujukan.
5. Status MENUNGGU. Kalau fail terlalu besar atau jenis salah, papar sebab.

### Sahkan resit (R-02)
1. S-09: buka resit, semak dengan penyata bank.
2. Amaran kalau no. rujukan atau fail sama pernah dihantar.
3. Sah: transaksi dicipta, yuran jadi SUDAH. Tolak: isi sebab, yuran balik BELUM.

### Duit tunai atau duit keluar (R-02)
1. S-07: "Tambah rekod", pilih masuk/keluar, tabung, jumlah, butiran.
2. Silap: "Void" + sebab, kemudian rekod semula.

### Jana yuran (R-02)
1. S-10: pilih tabung Jaulah, julat bulan (contoh 01/2027 hingga 12/2027), jumlah, hari tarikh akhir.
2. Preview bilangan baris, sahkan.

### Permohonan GLC (R-02)
1. S-11: tambah permohonan (NGO, GLC, RM dipohon).
2. Kemaskini status dan tarikh follow up.
3. Bila duit masuk, "Rekod duit diterima": transaksi dicipta dan dipaut pada permohonan.

## 4. App Flow Diagram
```mermaid
flowchart TD
  S01[S-01 Dashboard] --> S02[S-02 Log masuk]
  S02 -->|belum lulus| S03[S-03 Menunggu]
  S02 -->|lulus| S04[S-04 Laman saya]
  S04 --> S05[S-05 Bayar/Sumbang]
  S05 -->|hantar| S04
  S04 --> S14[S-14 Resit]
  S04 --> S06[S-06 Status yuran]
  S04 --> S07[S-07 Lejar]
  S07 --> S08[S-08 Infaq & Kuliah]
  S04 -->|admin| S09[S-09 Semakan resit]
  S09 -->|sah atau tolak| S09
  S04 -->|admin| S10[S-10 Tabung & yuran]
  S04 -->|admin| S11[S-11 GLC]
  S04 -->|admin| S12[S-12 Ahli]
  S04 -->|superadmin| S13[S-13 Sistem]
```

## 5. Navigasi
- Awam: Dashboard, Log masuk.
- Ahli: Laman saya, Bayar, Status yuran, Lejar, Infaq & Kuliah, Dashboard.
- Admin: tambah Semakan resit (dengan badge bilangan), Tabung & yuran, GLC, Ahli.
- Superadmin: tambah Sistem.
- Telefon: menu hamburger.

## 6. Keadaan Khas
- Loading: skeleton, butang dikunci semasa hantar.
- Kosong: ayat jelas dan butang tindakan (contoh "Tiada resit menunggu").
- Ralat: papar mesej sebenar dari server. Jangan kata berjaya kalau server tak sahkan.
- Sesi tamat: bawa ke S-02.
- Jadual lebar (S-06): column nama kekal, boleh tapis ikut tahun.

## 7. Notifikasi & Automasi
Tiada email atau WhatsApp automatik dalam versi ini. Badge dalam app untuk resit menunggu dan follow up GLC yang lewat. Backup berjalan setiap 1 haribulan.
