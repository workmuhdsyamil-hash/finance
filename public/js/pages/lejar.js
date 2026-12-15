// S-07 Lejar: masuk/keluar, tambah, void
import { h, fmtRM, fmtTarikh, badge, jadual, medan, pilihan, butang, kosongDgnButang, halamanKawalan, debounce, qs, BULAN_PENUH, ikon, kosongkan } from '../dom.js';
import { api } from '../api.js';
import { adalahAdmin } from '../state.js';
import { modalTambah, modalVoid } from './_txn.js';

export default async function () {
  const admin = adalahAdmin();
  const tb = await api.get('/api/tabung');
  const f = { tahun: '', bulan: '', jenis: '', tabung_id: '', status: '', q: '', halaman: 1 };
  const isi = h('div');
  const ringkas = h('div');
  let tahunSenarai = [];

  async function muat() {
    const d = await api.get('/api/transaksi' + qs({ ...f, halaman: f.halaman }));
    tahunSenarai = d.tahun_senarai;
    kosongkan(isi).append(
      h('div', { class: 'kad-ringkas' },
        h('div', { class: 'kad' }, h('div', { class: 'label' }, 'Jumlah masuk (ikut tapisan)'), h('div', { class: 'jumlah masuk' }, fmtRM(d.masuk))),
        h('div', { class: 'kad' }, h('div', { class: 'label' }, 'Jumlah keluar (ikut tapisan)'), h('div', { class: 'jumlah keluar' }, fmtRM(d.keluar))),
        h('div', { class: 'kad' }, h('div', { class: 'label' }, 'Beza'), h('div', { class: 'jumlah' }, fmtRM(d.masuk - d.keluar)), h('div', { class: 'nota' }, 'Hanya rekod SAH dikira'))),
      jadual({
        lajur: [
          { label: 'Tarikh', papar: (r) => fmtTarikh(r.tarikh) },
          { label: 'Butiran', papar: (r) => h('div', null, r.butiran, r.ahli ? h('div', { class: 'kecil' }, r.ahli) : null, r.status === 'VOID' ? h('div', { class: 'kecil' }, `Sebab void: ${r.sebab_void}`) : null) },
          { label: 'Tabung', papar: (r) => r.tabung },
          { label: 'Jenis', papar: (r) => badge(r.jenis) },
          { label: 'Amaun', rm: true, papar: (r) => fmtRM(r.amaun) },
          { label: 'Status', papar: (r) => badge(r.status) },
          ...(admin ? [{ label: '', kelas: 'tindakan', papar: (r) => (r.status === 'SAH' ? butang('Void', { kelas: 'sekunder kecil', onclick: () => modalVoid(r, muat) }) : '') }] : []),
        ],
        baris: d.baris.map((r) => ({ ...r, _kelas: r.status === 'VOID' ? 'void' : '' })),
        kosong: kosongDgnButang('Tiada rekod sepadan dengan tapisan.', admin ? butang('Tambah rekod', { onclick: () => modalTambah({ selepas: muat }) }) : null),
      }),
      halamanKawalan({ halaman: d.halaman, jumlahBaris: d.jumlah_baris, perHalaman: d.per_halaman, tukar: (n) => { f.halaman = n; muat(); } }));
    tapis();
  }

  const tapisEl = h('div', { class: 'tapis' });
  function tapis() {
    const s = (label, kunci, list) => medan(label, pilihan(list, f[kunci], { onchange: (e) => { f[kunci] = e.target.value; f.halaman = 1; muat(); } }));
    const cari = h('input', { type: 'search', value: f.q, placeholder: 'Cari butiran / nama', oninput: debounce((e) => { f.q = e.target.value; f.halaman = 1; muat(); }) });
    if (tapisEl.dataset.siap) return;
    tapisEl.dataset.siap = '1';
    tapisEl.append(
      s('Tahun', 'tahun', [['', 'Semua'], ...tahunSenarai.map((t) => [t, t])]),
      s('Bulan', 'bulan', [['', 'Semua'], ...BULAN_PENUH.map((b, i) => [String(i + 1).padStart(2, '0'), b])]),
      s('Jenis', 'jenis', [['', 'Semua'], ['MASUK', 'Masuk'], ['KELUAR', 'Keluar']]),
      s('Tabung', 'tabung_id', [['', 'Semua'], ...tb.tabung.map((t) => [t.tabung_id, t.nama])]),
      s('Status', 'status', [['', 'Semua'], ['SAH', 'Sah'], ['VOID', 'Void']]),
      medan('Cari', cari));
  }
  await muat();
  return h('div', null,
    h('div', { class: 'baris-btn' }, h('h1', null, 'Lejar'), admin ? butang('Tambah rekod', { ikonNama: 'plus', onclick: () => modalTambah({ selepas: muat }) }) : null),
    h('p', { class: 'muted' }, 'Semua duit masuk dan keluar yang disahkan. Rekod tidak boleh dipadam; kesilapan di-void dengan sebab.'),
    tapisEl, ringkas, isi);
}
