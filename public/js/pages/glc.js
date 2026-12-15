// S-11 GLC: senarai GLC, NGO, permohonan, follow up, duit diterima
import { h, fmtRM, fmtTarikh, badge, jadual, modal, medan, pilihan, butang, toast, kosongkan, hariIni, kosongDgnButang } from '../dom.js';
import { api } from '../api.js';

const STATUS = ['BELUM_HANTAR', 'DIHANTAR', 'FOLLOW_UP', 'LULUS', 'DITOLAK', 'DITERIMA'];
const NAMA_STATUS = { BELUM_HANTAR: 'Belum hantar', DIHANTAR: 'Dihantar', FOLLOW_UP: 'Follow up', LULUS: 'Lulus', DITOLAK: 'Ditolak', DITERIMA: 'Diterima' };

export default async function ({ query }) {
  let d, tab = ['permohonan', 'glc', 'ngo'].includes(query.tab) ? query.tab : 'permohonan';
  let fStatus = '', fTahun = '', fGlc = '';
  const isi = h('div'), tabBar = h('div', { class: 'tab-bar', role: 'tablist' });
  async function muat() { d = await api.get('/api/glc'); lukis(); }
  const input = (nilai = '', props = {}) => h('input', { type: 'text', value: nilai, maxlength: '120', ...props });

  function lukis() {
    kosongkan(tabBar).append(...[['permohonan', 'Permohonan'], ['glc', 'Senarai GLC'], ['ngo', 'NGO']].map(([k, t]) => h('button', { role: 'tab', 'aria-selected': String(k === tab), onclick: () => { tab = k; lukis(); } }, t)));
    kosongkan(isi);
    if (tab === 'permohonan') isi.append(...papanPermohonan());
    else if (tab === 'glc') isi.append(...papanGlc());
    else isi.append(...papanNgo());
  }

  function papanPermohonan() {
    const tahun = [...new Set(d.permohonan.map((p) => p.tahun))].sort().reverse();
    const baris = d.permohonan.filter((p) => (!fStatus || p.status === fStatus) && (!fTahun || p.tahun === fTahun) && (!fGlc || p.glc_id === fGlc));
    return [
      h('div', { class: 'kad-ringkas' },
        h('div', { class: 'kad' }, h('div', { class: 'label' }, 'Jumlah diterima daripada GLC'), h('div', { class: 'jumlah masuk' }, fmtRM(d.jumlah_diterima)), h('div', { class: 'nota' }, 'Dikira daripada transaksi')),
        h('div', { class: 'kad' }, h('div', { class: 'label' }, 'Diserahkan semula kepada NGO'), h('div', { class: 'jumlah keluar' }, fmtRM(d.jumlah_diserahkan)), h('div', { class: 'nota' }, 'Duit keluar berpaut permohonan')),
        h('div', { class: 'kad' }, h('div', { class: 'label' }, 'Follow up lewat'), h('div', { class: `jumlah ${d.lewat ? 'keluar' : ''}` }, String(d.lewat)), h('div', { class: 'nota' }, 'permohonan'))),
      h('div', { class: 'tapis' },
        medan('Tahun', pilihan([['', 'Semua'], ...tahun.map((t) => [t, t])], fTahun, { onchange: (e) => { fTahun = e.target.value; lukis(); } })),
        medan('Status', pilihan([['', 'Semua'], ...STATUS.map((s) => [s, NAMA_STATUS[s]])], fStatus, { onchange: (e) => { fStatus = e.target.value; lukis(); } })),
        medan('GLC', pilihan([['', 'Semua'], ...d.glc.map((g) => [g.glc_id, g.nama])], fGlc, { onchange: (e) => { fGlc = e.target.value; lukis(); } })),
        butang('Tambah permohonan', { ikonNama: 'plus', onclick: () => formPermohonan() })),
      jadual({
        lajur: [
          { label: 'NGO', papar: (p) => p.ngo }, { label: 'GLC', papar: (p) => p.glc }, { label: 'Tahun', papar: (p) => p.tahun },
          { label: 'Dipohon', rm: true, papar: (p) => fmtRM(p.amaun_dipohon) }, { label: 'Lulus', rm: true, papar: (p) => fmtRM(p.amaun_lulus) },
          { label: 'Diterima', rm: true, papar: (p) => fmtRM(p.diterima) },
          { label: 'Status', papar: (p) => h('div', null, badge(p.status), p.lewat ? h('div', null, h('span', { class: 'badge bahaya' }, 'Follow up lewat')) : null) },
          { label: 'Follow up', papar: (p) => fmtTarikh(p.tarikh_follow_up) },
          { label: '', kelas: 'tindakan', papar: (p) => h('div', { class: 'baris-btn' }, butang('Kemaskini', { kelas: 'sekunder kecil', onclick: () => formPermohonan(p) }), butang('Duit diterima', { kelas: 'kecil', onclick: () => formTerima(p) })) },
        ], baris, kosong: kosongDgnButang('Belum ada permohonan.', butang('Tambah permohonan', { onclick: () => formPermohonan() })),
      })];
  }
  function formPermohonan(p) {
    if (!d.glc.length || !d.ngo.length) { modal({ tajuk: 'Tambah permohonan', kandungan: h('p', null, 'Tambah sekurang-kurangnya satu GLC dan satu NGO dahulu (tab Senarai GLC dan NGO).') }); return; }
    const ngo = pilihan(d.ngo.map((n) => [n.ngo_id, n.nama]), p?.ngo_id), glc = pilihan(d.glc.map((g) => [g.glc_id, g.nama]), p?.glc_id);
    const tahun = h('input', { type: 'text', maxlength: '4', value: p?.tahun || hariIni().slice(0, 4), inputmode: 'numeric' });
    const tujuan = input(p?.tujuan, { maxlength: '300' });
    const dipohon = h('input', { type: 'number', min: '0', step: '0.01', value: p?.amaun_dipohon ?? '' });
    const lulus = h('input', { type: 'number', min: '0', step: '0.01', value: p?.amaun_lulus ?? '' });
    const status = pilihan(STATUS.map((s) => [s, NAMA_STATUS[s]]), p?.status || 'BELUM_HANTAR');
    const hantar = h('input', { type: 'date', value: p?.tarikh_hantar || '' }), fu = h('input', { type: 'date', value: p?.tarikh_follow_up || '' });
    const pic = pilihan([['', '(tiada)'], ...d.ahli.map((a) => [a.ahli_id, a.nama])], p?.pic_ahli_id || '');
    const catatan = h('textarea', { maxlength: '500' }, p?.catatan || '');
    modal({ tajuk: p ? 'Kemaskini permohonan' : 'Tambah permohonan', lebar: true, kandungan: h('div', null,
      h('div', { class: 'grid2' }, medan('NGO', ngo), medan('GLC', glc)), h('div', { class: 'grid2' }, medan('Tahun', tahun), medan('Status', status)),
      medan('Tujuan', tujuan), h('div', { class: 'grid2' }, medan('Amaun dipohon (RM)', dipohon), medan('Amaun diluluskan (RM)', lulus)),
      h('div', { class: 'grid2' }, medan('Tarikh hantar', hantar), medan('Tarikh follow up', fu)), medan('PIC (ahli)', pic), medan('Catatan', catatan)),
    butang: [{ teks: 'Simpan', onclick: async () => {
      const b = { ngo_id: ngo.value, glc_id: glc.value, tahun: tahun.value, tujuan: tujuan.value, amaun_dipohon: dipohon.value, amaun_lulus: lulus.value, status: status.value, tarikh_hantar: hantar.value, tarikh_follow_up: fu.value, pic_ahli_id: pic.value, catatan: catatan.value };
      if (p) await api.patch(`/api/permohonan/${p.permohonan_id}`, b); else await api.post('/api/permohonan', b);
      toast('Permohonan disimpan'); await muat();
    } }] });
  }
  function formTerima(p) {
    const tarikh = h('input', { type: 'date', value: hariIni(), max: hariIni() });
    const amaun = h('input', { type: 'number', min: '0.01', step: '0.01', value: p.amaun_lulus ? String(Math.max(0, p.amaun_lulus - p.diterima)) : '' });
    const kaedah = pilihan([['TRANSFER', 'Transfer'], ['TUNAI', 'Tunai'], ['CEK', 'Cek'], ['QR', 'QR'], ['LAIN', 'Lain-lain']], 'TRANSFER');
    modal({ tajuk: 'Rekod duit diterima', kandungan: h('div', null, h('p', null, `${p.ngo} / ${p.glc} (${p.tahun})`), p.diterima ? h('p', { class: 'kecil' }, `Sudah diterima sebelum ini: ${fmtRM(p.diterima)}`) : null,
      medan('Tarikh diterima', tarikh), medan('Amaun (RM)', amaun), medan('Kaedah', kaedah), h('div', { class: 'kotak-info' }, 'Transaksi MASUK dicipta dalam tabung GLC dan dipaut pada permohonan ini.')),
    butang: [{ teks: 'Rekod', onclick: async () => { await api.post(`/api/permohonan/${p.permohonan_id}/terima`, { tarikh: tarikh.value, amaun: amaun.value, kaedah: kaedah.value }); toast('Duit diterima direkod'); await muat(); } }] });
  }
  function papanGlc() {
    return [h('div', { class: 'tapis' }, butang('Tambah GLC', { ikonNama: 'plus', onclick: () => formGlc() })),
      jadual({ lajur: [{ label: 'GLC', papar: (g) => g.nama }, { label: 'Pegawai', papar: (g) => g.pegawai }, { label: 'Telefon', papar: (g) => g.telefon }, { label: 'Email', papar: (g) => g.email },
        { label: 'Permohonan', rm: true, papar: (g) => g.bil_permohonan }, { label: 'Dipohon', rm: true, papar: (g) => fmtRM(g.dipohon) }, { label: 'Diterima', rm: true, papar: (g) => fmtRM(g.diterima) },
        { label: '', kelas: 'tindakan', papar: (g) => butang('Sunting', { kelas: 'sekunder kecil', onclick: () => formGlc(g) }) }], baris: d.glc, kosong: kosongDgnButang('Belum ada GLC.', butang('Tambah GLC', { onclick: () => formGlc() })) })];
  }
  function formGlc(g) {
    const nama = input(g?.nama), peg = input(g?.pegawai, { maxlength: '100' }), tel = h('input', { type: 'tel', value: g?.telefon || '', maxlength: '20' }), em = h('input', { type: 'email', value: g?.email || '' }), cat = h('textarea', { maxlength: '500' }, g?.catatan || '');
    modal({ tajuk: g ? 'Sunting GLC' : 'Tambah GLC', kandungan: h('div', null, medan('Nama GLC', nama), medan('Pegawai dihubungi', peg), medan('Telefon', tel), medan('Email', em), medan('Catatan', cat)),
      butang: [{ teks: 'Simpan', onclick: async () => { const b = { nama: nama.value, pegawai: peg.value, telefon: tel.value, email: em.value, catatan: cat.value }; if (g) await api.patch(`/api/glc/${g.glc_id}`, b); else await api.post('/api/glc', b); toast('GLC disimpan'); await muat(); } }] });
  }
  function papanNgo() {
    return [h('div', { class: 'tapis' }, butang('Tambah NGO', { ikonNama: 'plus', onclick: () => formNgo() })),
      jadual({ lajur: [{ label: 'NGO', papar: (n) => n.nama }, { label: 'Pegawai', papar: (n) => n.pegawai }, { label: 'Telefon', papar: (n) => n.telefon },
        { label: '', kelas: 'tindakan', papar: (n) => butang('Sunting', { kelas: 'sekunder kecil', onclick: () => formNgo(n) }) }], baris: d.ngo, kosong: kosongDgnButang('Belum ada NGO.', butang('Tambah NGO', { onclick: () => formNgo() })) })];
  }
  function formNgo(n) {
    const nama = input(n?.nama), peg = input(n?.pegawai, { maxlength: '100' }), tel = h('input', { type: 'tel', value: n?.telefon || '', maxlength: '20' });
    modal({ tajuk: n ? 'Sunting NGO' : 'Tambah NGO', kandungan: h('div', null, medan('Nama NGO (rekod nama sahaja, tiada login)', nama), medan('Pegawai', peg), medan('Telefon', tel)),
      butang: [{ teks: 'Simpan', onclick: async () => { const b = { nama: nama.value, pegawai: peg.value, telefon: tel.value }; if (n) await api.patch(`/api/ngo/${n.ngo_id}`, b); else await api.post('/api/ngo', b); toast('NGO disimpan'); await muat(); } }] });
  }
  await muat();
  return h('div', null, h('h1', null, 'GLC'), tabBar, isi);
}
