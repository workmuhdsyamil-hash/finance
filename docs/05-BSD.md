# BSD: Sistem Kewangan & Sumbangan DPPKKN

## 1. Overview
Google Sheets, fail yang sama. Tab baru ditambah; tab lama kekal sebagai arkib dan sistem tak menulis padanya. Anggaran 5 tahun: beberapa ribu hingga belasan ribu baris.

Peraturan am: ID dijana server (UUID), dan baris dicari ikut ID, bukan nombor baris. Tarikh disimpan `YYYY-MM-DD` (dipapar DD/MM/YYYY). Duit dalam RM 2 titik perpuluhan, dikira dalam sen.

## 2. Data Model
```mermaid
erDiagram
  AHLI ||--o{ YURAN : ada
  YURAN_ITEM ||--o{ YURAN : jana
  TABUNG ||--o{ YURAN_ITEM : ada
  AHLI ||--o{ BAYARAN : hantar
  BAYARAN ||--o{ TRANSAKSI : jadi
  TABUNG ||--o{ TRANSAKSI : terima
  GLC ||--o{ PERMOHONAN : terima
  NGO ||--o{ PERMOHONAN : buat
  PERMOHONAN ||--o{ TRANSAKSI : bayar
```

## 3. Tab

### `AHLI` (F-01, F-02)
| Field | Penerangan |
|-------|-----------|
| ahli_id | PK |
| nama | wajib, maks 100 |
| email | unik; kosong untuk rekod migrasi |
| telefon | |
| role | SUPERADMIN / ADMIN / AHLI |
| status | BELUM_DAFTAR / MENUNGGU / AKTIF / TIDAK_AKTIF |
| consent_pada, dicipta_pada | masa |

### `TABUNG` (F-05, F-10)
tabung_id, nama, jenis (YURAN / SUMBANGAN / BELIAN / GLC / AM), sasaran_rm, aktif (Y/N), boleh_sumbang (Y/N).
Seed: Am, Jaulah, Infaq, Kuliah, Baju Korporat, Sumbangan GLC.

### `YURAN_ITEM` (F-06)
item_id, tabung_id, nama, tempoh (`YYYY-MM` atau kosong), amaun, tarikh_akhir, aktif.
Unik: tabung_id + tempoh + nama.

### `YURAN` (F-06, F-07)
yuran_id, item_id, ahli_id, amaun, status (BELUM / MENUNGGU / SUDAH / DIKECUALIKAN), bayaran_id, txn_id, asal (SISTEM / MIGRASI), dikemaskini_pada.
- Unik: item_id + ahli_id.
- TUNGGAKAN tak disimpan; dikira bila BELUM dan lepas tarikh_akhir.
- Edit amaun item hanya ubah baris BELUM.

### `BAYARAN` (F-08, F-09, F-16)
bayaran_id, ahli_id, tarikh_bayar, jumlah, kaedah (TRANSFER / QR), rujukan, resit_key, resit_hash, peruntukan (JSON: tabung_id, yuran_id, amaun), status (MENUNGGU / SAH / DITOLAK), sebab_tolak, no_resit, disahkan_oleh, disahkan_pada, dihantar_pada.
- jumlah > 0 dan sama dengan jumlah peruntukan.
- Hanya MENUNGGU boleh disahkan atau ditolak.
- `no_resit`: `DPPKKN-2027-0001`, dijana dalam barisan tulis.

### `TRANSAKSI` (F-03, F-04, F-10)
txn_id, tarikh, jenis (MASUK / KELUAR), tabung_id, ahli_id, permohonan_id, bayaran_id, yuran_id, butiran, amaun, kaedah (TUNAI / TRANSFER / QR / CEK / LAIN), status (SAH / VOID), sebab_void, direkod_oleh, direkod_pada.
- Hanya duit yang betul-betul diterima atau dibayar. Resit MENUNGGU tak masuk sini.
- Baki = jumlah MASUK SAH tolak jumlah KELUAR SAH.

### `GLC` (F-11)
glc_id, nama, pegawai, telefon, email, catatan.

### `NGO` (F-11)
ngo_id, nama, pegawai, telefon.

### `PERMOHONAN` (F-11)
permohonan_id, ngo_id, glc_id, tahun, tujuan, amaun_dipohon, status (BELUM_HANTAR / DIHANTAR / FOLLOW_UP / LULUS / DITOLAK / DITERIMA), amaun_lulus, tarikh_hantar, tarikh_follow_up, pic_ahli_id, catatan.
Jumlah diterima dikira dari `TRANSAKSI`.

### `AUDIT` (F-12)
masa, email, tindakan, tab, rekod_id, butiran (sebelum/selepas). Tambah sahaja.

### `TETAPAN` (F-13, F-14)
kunci, nilai. Contoh: nama_bank, no_akaun, nama_akaun, versi_skema, migrasi_selesai, kaunter_resit.

## 4. Access Control
C = cipta, R = baca, U = ubah, V = void. Tiada siapa boleh padam baris melalui sistem.

| Tab | R-01 | R-02 | R-03 | R-04 |
|-----|------|------|------|------|
| AHLI | CRU | R, U (lulus/status) | R/U rekod sendiri (telefon); R nama | C (daftar) |
| TABUNG | CRU | CRU | R | nama sahaja melalui ringkasan |
| YURAN_ITEM | CRU | CRU | R | - |
| YURAN | CRU | CRU | R (nama + status) | - |
| BAYARAN | R, U | R, U | C, R sendiri | - |
| TRANSAKSI | CR, V | CR, V | R (tanpa telefon/email) | jumlah agregat |
| GLC, NGO, PERMOHONAN | CRU | CRU | - | - |
| AUDIT | R | - | - | - |
| TETAPAN | CRU | R | R (info akaun bank) | - |

Server semak role dalam setiap route `/api/*`. Admin tak boleh sahkan resit sendiri (superadmin atau admin lain kena sahkan).

## 5. Storan Fail
Workers KV, key `resit/{tahun}/{bayaran_id}`. Gambar dikecilkan di browser (maks 1600px, sasaran 300 KB), PDF maks 1 MB. Server semak jenis dan saiz. Akses melalui `/api/resit/{id}`: pemilik atau admin sahaja. Backup: `backup/{YYYY-MM}`, simpan 12.

## 6. Setup Function
Butang **"Setup Sistem"** di S-13 (`POST /api/setup`, superadmin), dijalankan SEKALI dahulu:
1. Cipta semua 11 tab di atas jika belum ada, dengan header di baris 1, freeze header.
2. Seed TABUNG, TETAPAN, dan superadmin dari `SUPERADMIN_EMAILS`.
3. Selamat dijalankan semula: tak padam atau timpa data sedia ada.
4. Lapor tab mana dicipta atau dilangkau.

## 7. Migrasi Data (F-13)
Setiap langkah ada **preview** dan jumlah semakan sebelum tulis.

| Tab lama | Jadi | Nota |
|----------|------|------|
| LAPORAN KEWANGAN DPPKKN 25-27 | TRANSAKSI | A-D = MASUK, E-H = KELUAR; tarikh = 1 haribulan |
| TABUNG JAULAH PEMUDA | AHLI, YURAN_ITEM, YURAN | Baca warna latar cell (`includeGridData`); hijau atau "Sudah Bayar" = SUDAH. Tiada TRANSAKSI dicipta, elak kira dua kali |
| TABUNG INFAQ BULANAN DPPKKN | TRANSAKSI (tabung Infaq) | Bendahari mesti tentukan dulu baris yang bertindih dengan tab kewangan |
| TABUNG KULIAH DANA BULANAN DPPKKN | TRANSAKSI (tabung Kuliah) | Sama; baris kosong atau 0 diabaikan |
| SENARAI GLC ... 2026 | GLC, NGO | Header 2 baris; GLC di column C ke kanan. Permohonan hanya dicipta jika cell berisi |

Semakan: jumlah masuk, keluar dan baki selepas import mesti sama dengan angka yang bendahari sahkan.

## 8. Backup & Retention
Backup bulanan automatik (JSON semua tab) ke KV + download manual. Resit disimpan dalam KV sahaja, jadi superadmin download arkib resit setiap tahun. Rekod kewangan disimpan 7 tahun (perlu disahkan).
