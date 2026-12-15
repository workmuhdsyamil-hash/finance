# PRD: Sistem Kewangan & Sumbangan DPPKKN
Tarikh: 15/12/2026 | Versi: 1.0 | Pemilik: DPPKKN (dijaga 1 exco)

## 1. Overview
Web app untuk rekod kewangan DPPKKN, yuran Jaulah, sumbangan ahli (dengan upload resit) dan kutipan daripada GLC. Menggantikan sistem sedia ada (HTML + Apps Script + CSV published). Sasaran guna 3 hingga 5 tahun.

## 2. Masalah Semasa
- Endpoint Apps Script tiada login, sesiapa boleh ubah data.
- Sheet di-publish to web, nama dan status bayaran ahli terdedah.
- Status bayaran Jaulah guna warna hijau, sistem tak boleh baca.
- Susunan data melebar (satu column setiap bulan), susah dikembangkan.
- Angka Infaq di dua tab tak sama.
- Ahli tak boleh hantar bayaran atau resit sendiri.

## 3. Product Goal
1. Semua duit disahkan direkod di satu tempat (`TRANSAKSI`), baki boleh disemak dengan penyata bank.
2. Ahli boleh hantar bayaran dan resit dalam masa bawah 2 minit.
3. Exco boleh sahkan satu resit dalam masa bawah 1 minit.
4. Status setiap permohonan GLC dan jumlah diterima boleh dilihat di satu skrin.
5. Kos hosting RM0 pada skala semasa.

## 4. Pengguna & Role
| ID | Role | Siapa | Apa mereka buat |
|----|------|-------|-----------------|
| R-01 | Superadmin | Exco utama + 1 pengganti | Semua, termasuk urus admin dan setup |
| R-02 | Admin | Pembantu yang dilantik | Rekod kewangan, sahkan resit, urus yuran dan GLC |
| R-03 | Ahli | Ahli yang diluluskan | Lihat status, bayar, sumbang, upload resit |
| R-04 | Awam | Sesiapa | Lihat ringkasan jumlah sahaja |

## 5. Features
| ID | Feature | Penerangan | Role | Keutamaan | Hasil |
|----|---------|-----------|------|-----------|-------|
| F-01 | Login & daftar | Login Google, daftar, tunggu kelulusan | R-01, R-02, R-03 | Wajib | Tiada password disimpan |
| F-02 | Urus ahli & role | Lulus, nyahaktif, lantik admin, padankan dengan rekod lama | R-01 (role), R-02 (lulus ahli) | Wajib | Akses terkawal |
| F-03 | Dashboard | Jumlah masuk, keluar, baki, carta, tapis tahun/bulan | Semua | Wajib | Gambaran kewangan |
| F-04 | Lejar | Tambah duit masuk/keluar, void, tapis | R-01, R-02 (R-03 baca) | Wajib | Satu rekod kewangan |
| F-05 | Urus tabung | Tambah atau tutup tabung, sasaran | R-01, R-02 | Wajib | Tabung baru tanpa ubah code |
| F-06 | Jana & edit yuran | Jana beberapa bulan sekali gus, edit jumlah/tarikh, kecualikan ahli | R-01, R-02 | Wajib | Yuran akan datang tersedia |
| F-07 | Status yuran | Jadual ahli lawan bulan, cari, kemaskini manual, tunggakan | R-01, R-02 (R-03 baca) | Wajib | Ganti Tabung Jaulah |
| F-08 | Bayar & sumbang | Pilih yuran atau tabung, upload resit | R-03, R-02, R-01 | Wajib | Satu resit boleh bayar banyak item |
| F-09 | Sahkan resit | Sah atau tolak dengan sebab, amaran pendua | R-01, R-02 | Wajib | Hanya duit disahkan masuk lejar |
| F-10 | Infaq & Kuliah | Rekod dan paparan kutipan bulanan | R-01, R-02 (R-03 baca) | Wajib | Ganti dua tab lama |
| F-11 | GLC | Senarai GLC, NGO, permohonan, follow up, duit diterima | R-01, R-02 | Wajib | Kutipan GLC dipantau |
| F-12 | Audit log | Siapa buat apa dan bila | R-01 | Penting | Boleh dijejak bila tukar exco |
| F-13 | Migrasi data lama | Import dari tab sedia ada dengan preview | R-01 | Wajib | Data lama tak hilang |
| F-14 | Backup | Backup bulanan automatik + download | R-01 | Penting | Boleh pulih |
| F-15 | toyyibPay | Bayar FPX, sah automatik | R-03 | Tambahan | Buat bila gateway dah daftar |
| F-16 | Resit rasmi | Resit DPPKKN boleh print/simpan PDF selepas disahkan | R-01, R-02, R-03 | Penting | Bukti bayaran |

## 6. Di Luar Skop
Payment gateway (fasa kemudian, F-15), login untuk NGO atau GLC, akaun perakaunan penuh (double entry), app Play Store, WhatsApp automatik.

## 7. Kriteria Penerimaan
| Feature | Siap bila |
|---------|-----------|
| F-01 | Email belum diluluskan tak boleh lihat apa-apa data ahli |
| F-02 | Hanya superadmin boleh tukar role; sekurang-kurangnya 2 superadmin |
| F-03 | Jumlah sama dengan jumlah `TRANSAKSI` berstatus SAH |
| F-04 | Rekod tak boleh dipadam, hanya void dengan sebab |
| F-05 | Tabung baru terus muncul dalam borang bayar |
| F-06 | Jana 12 bulan sekali gus; edit jumlah tak ubah rekod yang dah dibayar |
| F-07 | Status betul tanpa bergantung pada warna |
| F-08 | Resit gambar/PDF diterima dari telefon |
| F-09 | Sahkan sekali, tak boleh sahkan dua kali |
| F-10 | Jumlah tabung sama dengan jumlah transaksi tabung tu |
| F-11 | Jumlah diterima setiap GLC dikira dari transaksi |
| F-12 | Setiap tindakan tulis ada satu baris log |
| F-13 | Jumlah selepas import sepadan dengan angka yang bendahari sahkan |
| F-14 | Fail backup boleh didownload dan dibuka |
| F-16 | Resit ada nombor unik, hanya pemilik dan admin boleh buka |

## 8. Andaian
1. Ahli yang diluluskan boleh lihat status yuran semua ahli, macam sistem sekarang.
2. Awam nampak jumlah dan carta sahaja, tiada nama atau butiran item.
3. Semua duit GLC masuk akaun DPPKKN (disahkan).
4. NGO direkod sebagai nama sahaja, tak perlu login.
5. Kadar yuran Jaulah diisi sendiri oleh admin dalam sistem.

## 9. Soalan Terbuka
1. Antara tab kewangan dan tab Infaq, angka mana betul (Mei, Jun, Julai 2025)?
2. Kutipan Kuliah dah termasuk dalam tab kewangan atau belum?
3. Duit GLC untuk NGO diserahkan semula kepada NGO? Kalau ya, ia direkod sebagai duit keluar.
4. Kadar yuran Jaulah sekarang berapa?

## 10. Changelog
| Tarikh | Perubahan |
|--------|-----------|
| 15/12/2026 | Versi 1.0 |
