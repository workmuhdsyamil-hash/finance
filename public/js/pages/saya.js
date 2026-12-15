// S-04 Laman saya: yuran saya, tunggakan, sejarah bayaran
import { h, fmtRM, fmtTarikh, fmtTempoh, fmtMasa, badge, jadual, medan, pilihan, butang, kosongDgnButang, toast, ikon } from '../dom.js';
import { api } from '../api.js';
import { ses } from '../state.js';

export default async function ({ muatSemula }) {
  const [y, b] = await Promise.all([api.get('/api/saya/yuran'), api.get('/api/bayaran')]);
  const menunggu = b.bayaran.filter((x) => x.status === 'MENUNGGU');
  const belum = y.yuran.filter((x) => x.status === 'BELUM');
  let tapis = 'perlu';
  const bhgYuran = h('div');
  const lukis = () => {
    const senarai = y.yuran.filter((x) => (tapis === 'semua') || (tapis === 'perlu' && (x.status === 'BELUM' || x.status === 'MENUNGGU')) || (tapis === 'tunggakan' && x.tunggakan));
    bhgYuran.replaceChildren(jadual({
      lajur: [
        { label: 'Yuran', papar: (r) => r.nama }, { label: 'Tarikh akhir', papar: (r) => fmtTarikh(r.tarikh_akhir) },
        { label: 'Amaun', rm: true, papar: (r) => fmtRM(r.amaun) },
        { label: 'Status', papar: (r) => (r.tunggakan ? badge('TUNGGAKAN') : badge(r.status)) },
      ],
      baris: senarai,
      kosong: kosongDgnButang(tapis === 'perlu' ? 'Tiada yuran yang perlu dibayar. Terima kasih!' : 'Tiada rekod untuk paparan ini.'),
    }));
  };
  lukis();

  const tel = h('input', { type: 'tel', maxlength: '20', value: ses.ahli?.telefon || '' });
  return h('div', null,
    h('h1', null, `Salam, ${ses.ahli?.nama || ses.nama}`),
    h('div', { class: 'kad-ringkas' },
      h('div', { class: 'kad' }, h('div', { class: 'label' }, 'Tunggakan'), h('div', { class: `jumlah ${y.tunggakan_bil ? 'keluar' : 'masuk'}` }, fmtRM(y.tunggakan_rm)), h('div', { class: 'nota' }, `${y.tunggakan_bil} bulan lewat bayar`)),
      h('div', { class: 'kad' }, h('div', { class: 'label' }, 'Belum dibayar'), h('div', { class: 'jumlah' }, String(belum.length)), h('div', { class: 'nota' }, 'yuran')),
      h('div', { class: 'kad' }, h('div', { class: 'label' }, 'Menunggu pengesahan'), h('div', { class: 'jumlah' }, String(menunggu.length)), h('div', { class: 'nota' }, 'resit dihantar'))),
    h('div', { class: 'baris-btn' }, h('a', { class: 'btn', href: '#/bayar' }, ikon('wallet'), 'Bayar / Sumbang')),
    h('h2', null, 'Yuran saya'),
    h('div', { class: 'tapis' }, medan('Papar', pilihan([['perlu', 'Perlu dibayar'], ['tunggakan', 'Tunggakan sahaja'], ['semua', 'Semua']], tapis, { onchange: (e) => { tapis = e.target.value; lukis(); } }))),
    bhgYuran,
    h('h2', null, 'Sejarah bayaran'),
    jadual({
      lajur: [
        { label: 'Dihantar', papar: (r) => fmtMasa(r.dihantar_pada) }, { label: 'Tarikh bayar', papar: (r) => fmtTarikh(r.tarikh_bayar) },
        { label: 'Butiran', papar: (r) => r.peruntukan.map((p) => p.yuran || `Sumbangan ${p.tabung}`).join(', ') },
        { label: 'Jumlah', rm: true, papar: (r) => fmtRM(r.jumlah) },
        { label: 'Status', papar: (r) => h('div', null, badge(r.status), r.status === 'DITOLAK' ? h('div', { class: 'kecil' }, `Sebab: ${r.sebab_tolak}`) : null) },
        { label: 'Resit', kelas: 'tindakan', papar: (r) => (r.status === 'SAH' ? h('a', { href: `#/resit/${r.bayaran_id}` }, r.no_resit) : '') },
      ],
      baris: b.bayaran,
      kosong: kosongDgnButang('Belum ada bayaran dihantar.', h('a', { class: 'btn', href: '#/bayar' }, 'Hantar bayaran pertama')),
    }),
    h('h2', null, 'Maklumat saya'),
    h('div', { class: 'kad' }, h('p', null, `Email: ${ses.email}`), medan('No. telefon', tel),
      butang('Simpan telefon', { kelas: 'sekunder', onclick: async () => { await api.patch('/api/saya', { telefon: tel.value }); ses.ahli.telefon = tel.value; toast('Telefon dikemaskini'); } })));
}
