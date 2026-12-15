// S-09 Semakan resit: sahkan / tolak. Amaran pendua. Admin tak boleh sahkan resit sendiri.
import { h, fmtRM, fmtTarikh, fmtMasa, badge, jadual, modal, medan, butang, toast, kosongkan, kosongDgnButang, ikon } from '../dom.js';
import { api } from '../api.js';
import { muatLencana } from '../state.js';

export default async function ({ query }) {
  let status = ['MENUNGGU', 'SAH', 'DITOLAK'].includes(query.status) ? query.status : 'MENUNGGU';
  const isi = h('div');
  const tabBar = h('div', { class: 'tab-bar', role: 'tablist' });

  async function muat() {
    const d = await api.get(`/api/bayaran?skop=semua&status=${status}`);
    kosongkan(tabBar).append(...[['MENUNGGU', `Menunggu${d.menunggu ? ` (${d.menunggu})` : ''}`], ['SAH', 'Disahkan'], ['DITOLAK', 'Ditolak']].map(([k, t]) => h('button', { role: 'tab', 'aria-selected': String(k === status), onclick: () => { status = k; muat().catch(salah); } }, t)));
    kosongkan(isi).append(jadual({
      lajur: [
        { label: 'Dihantar', papar: (r) => fmtMasa(r.dihantar_pada) }, { label: 'Ahli', papar: (r) => r.ahli },
        { label: 'Item', papar: (r) => r.peruntukan.map((p) => p.yuran || `Sumbangan ${p.tabung}`).join(', ') },
        { label: 'Jumlah', rm: true, papar: (r) => fmtRM(r.jumlah) }, { label: 'Rujukan', papar: (r) => r.rujukan },
        { label: 'Status', papar: (r) => badge(r.status) },
        { label: '', kelas: 'tindakan', papar: (r) => butang(status === 'MENUNGGU' ? 'Semak' : 'Lihat', { kelas: status === 'MENUNGGU' ? '' : 'sekunder', onclick: () => butiran(r.bayaran_id) }) },
      ],
      baris: d.bayaran,
      kosong: kosongDgnButang(status === 'MENUNGGU' ? 'Tiada resit menunggu.' : 'Tiada rekod.'),
    }));
  }
  const salah = (e) => kosongkan(isi).append(h('div', { class: 'kotak-ralat' }, e.message));

  async function selepas() { await muat(); await muatLencana(); window.dispatchEvent(new Event('sesi-berubah')); }

  async function butiran(id) {
    const d = await api.get(`/api/bayaran/${id}`);
    const fail = d.fail_jenis === 'application/pdf'
      ? h('div', { class: 'kotak-info' }, ikon('file-pdf'), ' Resit PDF. ', h('a', { href: `/api/resit/${id}`, target: '_blank', rel: 'noopener' }, 'Buka PDF dalam tab baharu'))
      : h('a', { href: `/api/resit/${id}`, target: '_blank', rel: 'noopener', 'aria-label': 'Buka resit saiz penuh' }, h('img', { src: `/api/resit/${id}`, alt: 'Gambar resit', class: 'pratonton-img' }));
    const kandungan = h('div', null,
      d.sendiri && d.status === 'MENUNGGU' ? h('div', { class: 'kotak-amaran' }, 'Ini resit anda sendiri. Superadmin atau admin lain mesti mengesahkannya.') : null,
      d.pendua?.length ? h('div', { class: 'kotak-amaran' }, h('strong', null, 'Amaran: kemungkinan resit pendua'), d.pendua.map((p) => h('div', null, `${p.ahli}, ${fmtTarikh(p.tarikh_bayar)}, ${fmtRM(p.jumlah)} (${p.status}${p.no_resit ? ' ' + p.no_resit : ''}): ${p.sebab}`))) : null,
      h('div', { class: 'grid2' },
        h('div', null, fail),
        h('div', null,
          h('dl', { class: 'meta-resit' },
            h('dt', null, 'Ahli'), h('dd', null, d.ahli), h('dt', null, 'Tarikh bayar'), h('dd', null, fmtTarikh(d.tarikh_bayar)),
            h('dt', null, 'Jumlah'), h('dd', null, fmtRM(d.jumlah)), h('dt', null, 'Kaedah'), h('dd', null, d.kaedah), h('dt', null, 'Rujukan'), h('dd', null, d.rujukan),
            h('dt', null, 'Status'), h('dd', null, badge(d.status)), d.no_resit ? [h('dt', null, 'No. resit'), h('dd', null, d.no_resit)] : null,
            d.sebab_tolak ? [h('dt', null, 'Sebab tolak'), h('dd', null, d.sebab_tolak)] : null),
          h('table', { class: 'jadual' }, h('tbody', null, d.peruntukan.map((p) => h('tr', null, h('td', null, p.yuran || `Sumbangan ${p.tabung}`), h('td', { class: 'rm' }, fmtRM(p.amaun)))))))),
      d.status === 'MENUNGGU' ? h('p', { class: 'kecil' }, `Semak penyata bank: pastikan ${fmtRM(d.jumlah)} dengan rujukan "${d.rujukan}" telah masuk sebelum mengesahkan.`) : null);
    const btns = [];
    if (d.status === 'MENUNGGU' && !d.sendiri) {
      btns.push({ teks: 'Tolak', kelas: 'bahaya', onclick: () => { tolak(id, d); return true; } });
      btns.push({ teks: 'Sahkan', onclick: async () => { const r = await api.post(`/api/bayaran/${id}/sah`); toast(`Disahkan. No. resit ${r.no_resit}`); await selepas(); } });
    }
    modal({ tajuk: `Resit ${d.ahli}`, kandungan, butang: btns, lebar: true, tutupLabel: 'Tutup' });
  }
  function tolak(id, d) {
    const sebab = h('input', { type: 'text', maxlength: '200', placeholder: 'Contoh: Tiada dalam penyata bank' });
    modal({ tajuk: 'Tolak resit', kandungan: h('div', null, h('p', null, `${d.ahli}, ${fmtRM(d.jumlah)}`), h('p', { class: 'kecil' }, 'Yuran yang berkaitan akan kembali kepada status BELUM.'), medan('Sebab tolak (wajib, ahli akan nampak)', sebab)),
      butang: [{ teks: 'Tolak resit', kelas: 'bahaya', onclick: async () => { await api.post(`/api/bayaran/${id}/tolak`, { sebab: sebab.value }); toast('Resit ditolak'); await selepas(); } }] });
  }
  await muat().catch(salah);
  return h('div', null, h('h1', null, 'Semakan resit'), tabBar, isi);
}
