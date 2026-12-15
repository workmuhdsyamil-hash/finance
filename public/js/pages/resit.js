// S-14 Resit rasmi DPPKKN (cetak / simpan PDF)
import { h, fmtRM, fmtTarikh, fmtMasa, butang, ikon } from '../dom.js';
import { api } from '../api.js';

export default async function ({ params }) {
  const r = await api.get(`/api/resit-rasmi/${encodeURIComponent(params.id)}`);
  return h('div', null,
    h('div', { class: 'baris-btn tiada-cetak' }, h('a', { class: 'btn sekunder', href: '#/saya' }, ikon('arrow-left'), 'Kembali'), butang('Cetak / simpan PDF', { ikonNama: 'printer', onclick: () => window.print() })),
    r.ada_void ? h('div', { class: 'kotak-amaran tiada-cetak' }, 'Perhatian: sebahagian transaksi bagi resit ini telah di-void kemudian oleh admin.') : null,
    h('div', { class: 'resit', style: null },
      h('div', { class: 'kepala-resit' }, h('h1', null, r.organisasi || 'DPPKKN'), h('div', null, 'RESIT RASMI'), h('div', { class: 'no' }, r.no_resit)),
      h('dl', { class: 'meta-resit' },
        h('dt', null, 'Diterima daripada'), h('dd', null, r.ahli),
        h('dt', null, 'Tarikh bayar'), h('dd', null, fmtTarikh(r.tarikh_bayar)),
        h('dt', null, 'Kaedah'), h('dd', null, r.kaedah === 'QR' ? 'DuitNow QR' : 'Transfer bank'),
        h('dt', null, 'No. rujukan'), h('dd', null, r.rujukan),
        h('dt', null, 'Disahkan pada'), h('dd', null, `${fmtMasa(r.tarikh_sah)}${r.disahkan_oleh ? ' oleh ' + r.disahkan_oleh : ''}`)),
      h('table', null, h('thead', null, h('tr', null, h('th', null, 'Butiran'), h('th', { class: 'rm' }, 'Amaun'))),
        h('tbody', null, r.item.map((i) => h('tr', null, h('td', null, i.butiran), h('td', { class: 'rm' }, fmtRM(i.amaun)))))),
      h('div', { class: 'jumlah-besar' }, `Jumlah: ${fmtRM(r.jumlah)}`),
      h('p', { class: 'kecil' }, 'Resit ini dijana oleh Sistem Kewangan DPPKKN selepas bayaran disahkan. Tiada tandatangan diperlukan.')));
}
