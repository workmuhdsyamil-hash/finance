// Modal tambah rekod lejar dan void (dikongsi S-07 dan S-08)
import { h, fmtRM, modal, medan, pilihan, hariIni, toast, fmtTempoh } from '../dom.js';
import { api } from '../api.js';

export async function modalTambah({ tabungAwal, jenisAwal = 'MASUK', selepas }) {
  const [tb, ah, gl] = await Promise.all([api.get('/api/tabung'), api.get('/api/ahli'), api.get('/api/glc')]);
  const tabung = tb.tabung.filter((t) => t.aktif);
  const jenis = pilihan([['MASUK', 'Duit masuk'], ['KELUAR', 'Duit keluar']], jenisAwal);
  const tarikh = h('input', { type: 'date', value: hariIni(), max: hariIni() });
  const tabungSel = pilihan(tabung.map((t) => [t.tabung_id, t.nama]), tabungAwal || tabung[0]?.tabung_id);
  const amaun = h('input', { type: 'number', min: '0.01', step: '0.01', inputmode: 'decimal' });
  const butiran = h('input', { type: 'text', maxlength: '200', placeholder: 'Contoh: Kutipan kuliah Maghrib' });
  const kaedah = pilihan([['TUNAI', 'Tunai'], ['TRANSFER', 'Transfer'], ['QR', 'QR'], ['CEK', 'Cek'], ['LAIN', 'Lain-lain']], 'TUNAI');
  const ahliSel = pilihan([['', '(tiada / tidak berkaitan)'], ...ah.ahli.filter((a) => a.status !== 'TIDAK_AKTIF').sort((a, b) => a.nama.localeCompare(b.nama)).map((a) => [a.ahli_id, a.nama])], '');
  const permSel = pilihan([['', '(tiada)'], ...gl.permohonan.map((p) => [p.permohonan_id, `${p.ngo} / ${p.glc} (${p.tahun})`])], '');
  const blokYuran = h('div', { class: 'hilang' });
  const blokPerm = h('div', { class: 'hilang' }, medan('Berkaitan permohonan GLC (contoh: duit diserahkan semula kepada NGO)', permSel));
  const cbYuran = new Map();
  let yuranDipilih = () => [...cbYuran.entries()].filter(([, c]) => c.checked).map(([id]) => id);

  async function segar() {
    const t = tabung.find((x) => x.tabung_id === tabungSel.value);
    blokPerm.classList.toggle('hilang', jenis.value !== 'KELUAR');
    blokYuran.replaceChildren(); cbYuran.clear();
    const boleh = jenis.value === 'MASUK' && ahliSel.value && t?.jenis === 'YURAN';
    blokYuran.classList.toggle('hilang', !boleh);
    amaun.disabled = false;
    if (!boleh) return;
    const d = await api.get(`/api/ahli/${ahliSel.value}/yuran`);
    const lst = d.yuran.filter((y) => y.tabung_id === t.tabung_id);
    if (!lst.length) { blokYuran.append(h('div', { class: 'kotak-info' }, 'Ahli ini tiada yuran BELUM bagi tabung ini.')); return; }
    blokYuran.append(h('div', { class: 'label' }, 'Bayar yuran ahli (pilihan)'), h('div', { class: 'kecil' }, 'Jika dipilih, satu transaksi dicipta bagi setiap yuran dan yuran ditanda SUDAH. Amaun mengikut yuran.'),
      lst.map((y) => { const c = h('input', { type: 'checkbox', id: 'ty' + y.yuran_id, onchange: () => { amaun.disabled = yuranDipilih().length > 0; } }); cbYuran.set(y.yuran_id, c); return h('div', { class: 'pilih-baris' }, c, h('label', { for: c.id }, y.nama), h('span', { class: 'rm' }, fmtRM(y.amaun))); }));
  }
  for (const e of [jenis, tabungSel, ahliSel]) e.addEventListener('change', () => segar().catch((er) => toast(er.message, 'ralat')));
  await segar();

  const k = h('div', null,
    h('div', { class: 'grid2' }, medan('Jenis', jenis), medan('Tarikh', tarikh)),
    medan('Tabung', tabungSel), medan('Ahli (pilihan)', ahliSel), blokYuran, blokPerm,
    medan('Jumlah (RM)', amaun), medan('Butiran', butiran), medan('Kaedah', kaedah));
  modal({ tajuk: 'Tambah rekod', kandungan: k, butang: [{ teks: 'Simpan rekod', onclick: async () => {
    const ids = yuranDipilih();
    const r = await api.post('/api/transaksi', { jenis: jenis.value, tarikh: tarikh.value, tabung_id: tabungSel.value, ahli_id: ahliSel.value, permohonan_id: permSel.value, amaun: amaun.value, butiran: butiran.value, kaedah: kaedah.value, yuran_ids: ids.length ? ids : undefined });
    toast(r.bilangan > 1 ? `${r.bilangan} rekod disimpan` : 'Rekod disimpan');
    selepas?.();
  } }] });
}

export function modalVoid(txn, selepas) {
  const sebab = h('input', { type: 'text', maxlength: '200', placeholder: 'Contoh: Silap jumlah' });
  modal({ tajuk: 'Void rekod', kandungan: h('div', null,
    h('p', null, `${txn.butiran} (${fmtRM(txn.amaun)}, ${txn.jenis === 'MASUK' ? 'masuk' : 'keluar'})`),
    h('div', { class: 'kotak-amaran' }, 'Rekod tidak dipadam. Ia ditanda VOID dan tidak dikira dalam baki. Selepas itu rekodkan semula dengan betul.'),
    medan('Sebab void (wajib)', sebab)),
  butang: [{ teks: 'Void rekod', kelas: 'bahaya', onclick: async () => { await api.post(`/api/transaksi/${txn.txn_id}/void`, { sebab: sebab.value }); toast('Rekod di-void'); selepas?.(); } }] });
}
