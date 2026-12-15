// S-12 Ahli: lulus, nyahaktif, lantik admin, padankan dengan rekod lama
import { h, badge, jadual, modal, medan, pilihan, butang, toast, kosongkan, debounce, fmtTarikh, kosongDgnButang } from '../dom.js';
import { api } from '../api.js';
import { adalahSuper, ses } from '../state.js';

export default async function () {
  const sup = adalahSuper();
  let senarai = [], tapis = 'semua', cari = '';
  const isi = h('div');

  async function muat() { senarai = (await api.get('/api/ahli')).ahli; lukis(); }
  const tindak = (id, tindakan, msg) => async () => { await api.post(`/api/ahli/${id}/status`, { tindakan }); toast(msg); await muat(); };

  function lukis() {
    const q = cari.toLowerCase();
    const baris = senarai.filter((a) => (tapis === 'semua' || (tapis === 'lama' ? a.legacy && a.status === 'BELUM_DAFTAR' : a.status === tapis)) && (!q || `${a.nama} ${a.email}`.toLowerCase().includes(q)))
      .sort((a, b) => ({ MENUNGGU: 0, AKTIF: 1, BELUM_DAFTAR: 2, TIDAK_AKTIF: 3 }[a.status] - { MENUNGGU: 0, AKTIF: 1, BELUM_DAFTAR: 2, TIDAK_AKTIF: 3 }[b.status]) || a.nama.localeCompare(b.nama));
    const menunggu = senarai.filter((a) => a.status === 'MENUNGGU').length;
    kosongkan(isi).append(
      menunggu ? h('div', { class: 'kotak-amaran' }, `${menunggu} pendaftar menunggu kelulusan.`) : null,
      h('div', { class: 'tapis' },
        medan('Papar', pilihan([['semua', 'Semua'], ['MENUNGGU', 'Menunggu kelulusan'], ['AKTIF', 'Aktif'], ['lama', 'Rekod lama (belum daftar)'], ['TIDAK_AKTIF', 'Tidak aktif']], tapis, { onchange: (e) => { tapis = e.target.value; lukis(); } })),
        medan('Cari', h('input', { type: 'search', value: cari, oninput: debounce((e) => { cari = e.target.value; lukis(); }, 200) }))),
      jadual({
        lajur: [
          { label: 'Nama', papar: (a) => a.nama }, { label: 'Email', papar: (a) => a.email || h('span', { class: 'muted' }, '(rekod lama)') }, { label: 'Telefon', papar: (a) => a.telefon },
          { label: 'Role', papar: (a) => badge(a.role) }, { label: 'Status', papar: (a) => badge(a.status) },
          { label: 'Daftar', papar: (a) => fmtTarikh(a.dicipta_pada) },
          { label: '', kelas: 'tindakan', papar: (a) => h('div', { class: 'baris-btn' }, ...tindakan(a)) },
        ], baris: baris, kosong: kosongDgnButang('Tiada ahli sepadan.'),
      }));
  }
  function tindakan(a) {
    const bt = [];
    const diri = a.email === ses.email;
    if (a.status === 'MENUNGGU') {
      bt.push(butang('Lulus', { kelas: 'kecil', onclick: tindak(a.ahli_id, 'lulus', 'Ahli diluluskan') }));
      bt.push(butang('Padankan', { kelas: 'sekunder kecil', onclick: () => padan(a) }));
      bt.push(butang('Tolak', { kelas: 'sekunder kecil', onclick: tindak(a.ahli_id, 'tolak', 'Pendaftaran ditolak') }));
    } else if (!diri && (sup || a.role !== 'SUPERADMIN')) {
      if (a.status === 'TIDAK_AKTIF') bt.push(butang('Aktifkan', { kelas: 'sekunder kecil', onclick: tindak(a.ahli_id, 'aktifkan', 'Ahli diaktifkan') }));
      else bt.push(butang('Nyahaktif', { kelas: 'sekunder kecil', onclick: () => sahkanNyahaktif(a) }));
    }
    if (sup && a.status === 'AKTIF' && a.email && !diri) bt.push(butang('Role', { kelas: 'sekunder kecil', onclick: () => tukarRole(a) }));
    if (sup) bt.push(butang('Sunting', { kelas: 'sekunder kecil', onclick: () => sunting(a) }));
    return bt;
  }
  function sahkanNyahaktif(a) {
    modal({ tajuk: 'Nyahaktif ahli', kandungan: h('p', null, `Nyahaktifkan ${a.nama}? Akses akan hilang dalam masa kurang seminit. Sejarah bayaran kekal.`), butang: [{ teks: 'Nyahaktif', kelas: 'bahaya', onclick: tindak(a.ahli_id, 'nyahaktif', 'Ahli dinyahaktifkan') }] });
  }
  function tukarRole(a) {
    const sel = pilihan([['AHLI', 'Ahli'], ['ADMIN', 'Admin'], ['SUPERADMIN', 'Superadmin']], a.role);
    modal({ tajuk: 'Tukar role', kandungan: h('div', null, h('p', null, a.nama), medan('Role', sel), h('p', { class: 'kecil' }, 'Mesti sentiasa ada sekurang-kurangnya 2 superadmin aktif.')), butang: [{ teks: 'Simpan', onclick: async () => { await api.post(`/api/ahli/${a.ahli_id}/role`, { role: sel.value }); toast('Role dikemaskini'); await muat(); } }] });
  }
  function sunting(a) {
    const nama = h('input', { type: 'text', value: a.nama, maxlength: '100' }), tel = h('input', { type: 'tel', value: a.telefon, maxlength: '20' });
    modal({ tajuk: 'Sunting ahli', kandungan: h('div', null, medan('Nama', nama), medan('Telefon', tel)), butang: [{ teks: 'Simpan', onclick: async () => { await api.patch(`/api/ahli/${a.ahli_id}`, { nama: nama.value, telefon: tel.value }); toast('Dikemaskini'); await muat(); } }] });
  }
  function padan(d) {
    const lama = senarai.filter((a) => a.legacy && a.status === 'BELUM_DAFTAR').sort((a, b) => a.nama.localeCompare(b.nama));
    if (!lama.length) { modal({ tajuk: 'Padankan', kandungan: h('p', null, 'Tiada rekod lama (belum daftar) untuk dipadankan. Jalankan migrasi Jaulah dahulu jika perlu.') }); return; }
    const sel = pilihan(lama.map((a) => [a.ahli_id, a.nama]), lama[0].ahli_id);
    modal({ tajuk: 'Padankan dengan rekod lama', kandungan: h('div', null, h('p', null, `Pendaftar baharu: ${d.nama} (${d.email})`), medan('Rekod lama dalam sheet', sel), h('div', { class: 'kotak-info' }, 'Selepas dipadankan, akaun ini diaktifkan dan sejarah yuran rekod lama melekat pada akaun ini. Rekod pendaftar asal ditanda tidak aktif [digabung].')),
      butang: [{ teks: 'Padankan dan aktifkan', onclick: async () => { await api.post('/api/ahli/padan', { daftar_id: d.ahli_id, lama_id: sel.value }); toast('Dipadankan'); await muat(); } }] });
  }
  await muat();
  return h('div', null, h('h1', null, 'Ahli'), isi);
}
