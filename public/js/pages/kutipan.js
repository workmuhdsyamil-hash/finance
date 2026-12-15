// S-08 Infaq & Kuliah: kutipan bulanan
import { h, fmtRM, fmtTarikh, jadual, medan, pilihan, butang, kosongkan, badge } from '../dom.js';
import { api } from '../api.js';
import { adalahAdmin } from '../state.js';
import { modalTambah } from './_txn.js';

const TAB = ['Infaq', 'Kuliah'];

export default async function ({ query }) {
  let tabung = TAB.includes(query.tabung) ? query.tabung : 'Infaq';
  let tahun = query.tahun || '';
  const admin = adalahAdmin();
  const isi = h('div');
  const tabBar = h('div', { class: 'tab-bar accent', role: 'tablist' });

  async function muat() {
    const d = await api.get(`/api/kutipan?tabung=${encodeURIComponent(tabung)}${tahun ? '&tahun=' + tahun : ''}`);
    tahun = d.tahun;
    kosongkan(tabBar).append(...TAB.map((t) => h('button', { role: 'tab', 'aria-selected': String(t === tabung), onclick: () => { tabung = t; tahun = ''; muat().catch(salah); } }, t)));
    const maks = Math.max(1, ...d.bulan.map((b) => b.masuk));
    kosongkan(isi).append(
      h('div', { class: 'kad-ringkas' },
        h('div', { class: 'kad' }, h('div', { class: 'label' }, `Jumlah ${tabung} tahun ${d.tahun}`), h('div', { class: 'jumlah masuk' }, fmtRM(d.jumlah_tahun))),
        h('div', { class: 'kad' }, h('div', { class: 'label' }, `Jumlah ${tabung} keseluruhan`), h('div', { class: 'jumlah' }, fmtRM(d.jumlah_semua)), h('div', { class: 'nota' }, 'Sama dengan jumlah transaksi tabung ini'))),
      h('div', { class: 'tapis' }, medan('Tahun', pilihan((d.tahun_senarai.length ? d.tahun_senarai : [d.tahun]).map((t) => [t, t]), d.tahun, { onchange: (e) => { tahun = e.target.value; muat().catch(salah); } })),
        admin && d.tabung.aktif ? butang(`Tambah kutipan ${tabung}`, { ikonNama: 'plus', onclick: async () => { const tb = await api.get('/api/tabung'); modalTambah({ tabungAwal: tb.tabung.find((x) => x.nama === tabung)?.tabung_id, selepas: () => muat().catch(salah) }); } }) : null),
      h('h2', null, 'Kutipan bulanan'),
      jadual({ lajur: [
        { label: 'Bulan', papar: (b) => b.label }, { label: 'Bil. rekod', rm: true, papar: (b) => b.bilangan },
        { label: 'Jumlah masuk', rm: true, papar: (b) => fmtRM(b.masuk) },
        { label: '', papar: (b) => h('div', { class: 'bar-progres', role: 'img', 'aria-label': `${b.label}: ${fmtRM(b.masuk)}` }, h('div', { class: 'bar-isi', 'data-lebar': Math.round((b.masuk / maks) * 100) })) },
      ], baris: d.bulan }),
      h('h2', null, `Transaksi ${tabung} ${d.tahun}`),
      jadual({ lajur: [
        { label: 'Tarikh', papar: (r) => fmtTarikh(r.tarikh) }, { label: 'Butiran', papar: (r) => r.butiran },
        { label: 'Jenis', papar: (r) => badge(r.jenis) }, { label: 'Amaun', rm: true, papar: (r) => fmtRM(r.amaun) },
      ], baris: d.transaksi, kosong: h('div', { class: 'kosong' }, `Tiada transaksi ${tabung} bagi tahun ini.`) }));
    isi.querySelectorAll('.bar-isi').forEach((e) => { e.style.width = e.dataset.lebar + '%'; });
  }
  const salah = (e) => kosongkan(isi).append(h('div', { class: 'kotak-ralat' }, e.message));
  await muat().catch(salah);
  return h('div', { class: 'aksen-accent' }, h('h1', null, 'Infaq & Kuliah'), h('p', { class: 'muted' }, 'Kutipan bulanan Infaq dan Kuliah, dikira daripada transaksi yang disahkan.'), tabBar, isi);
}
