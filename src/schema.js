// Skema 11 tab (BSD seksyen 3). Jenis: s = teks, n = duit (RM).
// JANGAN ubah susunan/nama lajur tanpa kemaskini BSD dan versi_skema.

export const VERSI_SKEMA = '1';

export const TAB = {
  AHLI: [['ahli_id'], ['nama'], ['email'], ['telefon'], ['role'], ['status'], ['consent_pada'], ['dicipta_pada']],
  TABUNG: [['tabung_id'], ['nama'], ['jenis'], ['sasaran_rm', 'n'], ['aktif'], ['boleh_sumbang']],
  YURAN_ITEM: [['item_id'], ['tabung_id'], ['nama'], ['tempoh'], ['amaun', 'n'], ['tarikh_akhir'], ['aktif']],
  YURAN: [['yuran_id'], ['item_id'], ['ahli_id'], ['amaun', 'n'], ['status'], ['bayaran_id'], ['txn_id'], ['asal'], ['dikemaskini_pada']],
  BAYARAN: [
    ['bayaran_id'], ['ahli_id'], ['tarikh_bayar'], ['jumlah', 'n'], ['kaedah'], ['rujukan'], ['resit_key'], ['resit_hash'],
    ['peruntukan'], ['status'], ['sebab_tolak'], ['no_resit'], ['disahkan_oleh'], ['disahkan_pada'], ['dihantar_pada'],
  ],
  TRANSAKSI: [
    ['txn_id'], ['tarikh'], ['jenis'], ['tabung_id'], ['ahli_id'], ['permohonan_id'], ['bayaran_id'], ['yuran_id'],
    ['butiran'], ['amaun', 'n'], ['kaedah'], ['status'], ['sebab_void'], ['direkod_oleh'], ['direkod_pada'],
  ],
  GLC: [['glc_id'], ['nama'], ['pegawai'], ['telefon'], ['email'], ['catatan']],
  NGO: [['ngo_id'], ['nama'], ['pegawai'], ['telefon']],
  PERMOHONAN: [
    ['permohonan_id'], ['ngo_id'], ['glc_id'], ['tahun'], ['tujuan'], ['amaun_dipohon', 'n'], ['status'], ['amaun_lulus', 'n'],
    ['tarikh_hantar'], ['tarikh_follow_up'], ['pic_ahli_id'], ['catatan'],
  ],
  AUDIT: [['masa'], ['email'], ['tindakan'], ['tab'], ['rekod_id'], ['butiran']],
  TETAPAN: [['kunci'], ['nilai']],
};

export const NAMA_TAB = Object.keys(TAB);
export const LAJUR = Object.fromEntries(NAMA_TAB.map((t) => [t, TAB[t].map((c) => c[0])]));
export const JENIS_LAJUR = Object.fromEntries(
  NAMA_TAB.map((t) => [t, Object.fromEntries(TAB[t].map((c) => [c[0], c[1] || 's']))]),
);

export const ENUM = {
  role: ['SUPERADMIN', 'ADMIN', 'AHLI'],
  statusAhli: ['BELUM_DAFTAR', 'MENUNGGU', 'AKTIF', 'TIDAK_AKTIF'],
  jenisTabung: ['YURAN', 'SUMBANGAN', 'BELIAN', 'GLC', 'AM'],
  statusYuran: ['BELUM', 'MENUNGGU', 'SUDAH', 'DIKECUALIKAN'],
  statusBayaran: ['MENUNGGU', 'SAH', 'DITOLAK'],
  kaedahBayaran: ['TRANSFER', 'QR'],
  jenisTxn: ['MASUK', 'KELUAR'],
  kaedahTxn: ['TUNAI', 'TRANSFER', 'QR', 'CEK', 'LAIN'],
  statusTxn: ['SAH', 'VOID'],
  statusPermohonan: ['BELUM_HANTAR', 'DIHANTAR', 'FOLLOW_UP', 'LULUS', 'DITOLAK', 'DITERIMA'],
};

// Tabung seed (BSD seksyen 3, TABUNG)
export const SEED_TABUNG = [
  { nama: 'Am', jenis: 'AM', boleh_sumbang: 'N' },
  { nama: 'Jaulah', jenis: 'YURAN', boleh_sumbang: 'N' },
  { nama: 'Infaq', jenis: 'SUMBANGAN', boleh_sumbang: 'Y' },
  { nama: 'Kuliah', jenis: 'SUMBANGAN', boleh_sumbang: 'Y' },
  { nama: 'Baju Korporat', jenis: 'BELIAN', boleh_sumbang: 'N' },
  { nama: 'Sumbangan GLC', jenis: 'GLC', boleh_sumbang: 'N' },
];

// Kunci TETAPAN yang boleh disunting superadmin (selebihnya diurus sistem)
export const TETAPAN_BOLEH_EDIT = ['nama_bank', 'no_akaun', 'nama_akaun'];
export const TETAPAN_AWAM_AHLI = ['nama_bank', 'no_akaun', 'nama_akaun'];
