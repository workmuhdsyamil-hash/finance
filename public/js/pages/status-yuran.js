// S-06 Status yuran: jadual ahli lawan bulan. Status ada teks, bukan warna sahaja.
import { h, fmtRM, fmtTarikh, fmtTempoh, medan, pilihan, modal, toast, kosongkan, debounce, kosongDgnButang, ikon } from '../dom.js';
import { api } from '../api.js';
import { adalahAdmin } from '../state.js';

const TEKS = { S: 'Sudah', B: 'Belum', T: 'Tunggakan', M: 'Menunggu', K: 'Kecuali', '': '-' };
const BULAN3 = ['Jan', 'Feb', 'Mac', 'Apr', 'Mei', 'Jun', 'Jul', 'Ogo', 'Sep', 'Okt', 'Nov', 'Dis'];

export default async function ({ query }) {
  const admin = adalahAdmin();
  let tabungId = query.tabung_id || '', tahun = query.tahun || '', cari = '';
  const isi = h('div');

  async function muat() {
    const d = await api.get(`/api/yuran/status?tabung_id=${tabungId}&tahun=${tahun}`);
    tabungId = d.tabung_id; tahun = d.tahun;
    lukis(d);
  }
  function lukis(d) {
    const q = cari.toLowerCase();
    const baris = d.baris.filter((b) => !q || b.nama.toLowerCase().includes(q));
    const bil = { S: 0, B: 0, T: 0 };
    d.baris.forEach((b) => b.s.forEach((x) => { if (bil[x] !== undefined) bil[x]++; }));
    kosongkan(isi).append(
      h('div', { class: 'tapis' },
        d.tabung.length > 1 ? medan('Tabung', pilihan(d.tabung.map((t) => [t.tabung_id, t.nama]), d.tabung_id, { onchange: (e) => { tabungId = e.target.value; muat(); } })) : null,
        medan('Tahun', pilihan((d.tahun_senarai.length ? d.tahun_senarai : [d.tahun]).map((t) => [t, t]), d.tahun, { onchange: (e) => { tahun = e.target.value; muat(); } })),
        medan('Cari nama', h('input', { type: 'search', value: cari, oninput: debounce((e) => { cari = e.target.value; lukis(d); }, 200) }))),
      h('div', { class: 'legenda' }, ...['S', 'B', 'T', 'M', 'K'].map((k) => h('span', null, h('span', { class: `sel-status ${k}` }, TEKS[k]), ' ', { S: 'dibayar', B: 'belum, belum lewat', T: 'belum dan lewat tarikh akhir', M: 'resit menunggu pengesahan', K: 'dikecualikan' }[k])),
        h('span', null, `Jumlah sel: ${bil.S} sudah, ${bil.B} belum, ${bil.T} tunggakan`)),
      !d.items.length ? kosongDgnButang(`Tiada yuran dijana untuk tahun ${d.tahun}.`, admin ? h('a', { class: 'btn', href: '#/tabung-yuran' }, 'Jana yuran') : null)
        : h('div', { class: 'bungkus-jadual' }, h('table', { class: 'jadual lebar' },
          h('thead', null, h('tr', null, h('th', null, 'Nama'), ...d.items.map((i) => h('th', { class: 'tengah', title: `${i.nama}: ${fmtRM(i.amaun)}, akhir ${fmtTarikh(i.tarikh_akhir)}` }, BULAN3[Number(i.tempoh.slice(5, 7)) - 1])), h('th', { class: 'tengah' }, 'Tunggakan'))),
          h('tbody', null, baris.map((b) => h('tr', null,
            h('td', null, b.nama, b.tidak_aktif ? h('div', { class: 'kecil' }, '(tidak aktif)') : null),
            ...b.s.map((s, n) => {
              const sel = h('span', { class: `sel-status ${s || 'B'}` }, TEKS[s]);
              return h('td', { class: 'sel' }, admin && b.y && b.y[n] && s !== 'M' ? h('button', { type: 'button', 'aria-label': `${b.nama} ${BULAN3[Number(d.items[n].tempoh.slice(5, 7)) - 1]}: ${TEKS[s]}. Ubah status`, onclick: () => ubah(b, d.items[n], s, b.y[n]) }, sel) : sel);
            }),
            h('td', { class: 'tengah' }, b.tunggakan_bil ? h('span', { class: 'badge bahaya' }, admin ? `${b.tunggakan_bil} · ${fmtRM(b.tunggakan_rm)}` : `${b.tunggakan_bil} bulan`) : '-')))))),
      admin ? h('p', { class: 'kecil' }, 'Klik pada sel untuk mengubah status secara manual. Tukar manual tidak mencipta transaksi; untuk rekod tunai gunakan Lejar > Tambah rekod.') : null);
  }
  function ubah(b, item, s, yid) {
    const sel = pilihan([['BELUM', 'Belum'], ['SUDAH', 'Sudah (tanpa transaksi, contoh rekod lama)'], ['DIKECUALIKAN', 'Dikecualikan']], s === 'S' ? 'SUDAH' : s === 'K' ? 'DIKECUALIKAN' : 'BELUM');
    modal({ tajuk: 'Ubah status yuran', kandungan: h('div', null, h('p', null, `${b.nama}, ${item.nama} (${fmtRM(item.amaun)})`), medan('Status', sel)),
      butang: [{ teks: 'Simpan', onclick: async () => { await api.post('/api/yuran/kemaskini', { yuran_ids: [yid], status: sel.value }); toast('Status dikemaskini'); await muat(); } }] });
  }
  await muat();
  return h('div', null, h('h1', null, 'Status yuran'), isi);
}
