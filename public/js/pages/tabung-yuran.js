// S-10 Tabung & yuran: urus tabung, jana yuran bulanan, ubah item
import { h, fmtRM, fmtTarikh, fmtTempoh, badge, jadual, modal, medan, pilihan, butang, toast, kosongkan, hariIni, kosongDgnButang } from '../dom.js';
import { api } from '../api.js';

const JENIS = [['YURAN', 'Yuran (bulanan, berjadual)'], ['SUMBANGAN', 'Sumbangan / kutipan'], ['BELIAN', 'Belian (contoh baju)'], ['GLC', 'GLC'], ['AM', 'Am']];
const bulanIni = () => hariIni().slice(0, 7);

export default async function ({ query }) {
  let tab = query.tab === 'yuran' ? 'yuran' : 'tabung';
  let tb, yi, tahun = '';
  const isi = h('div'), tabBar = h('div', { class: 'tab-bar', role: 'tablist' });

  async function muat() {
    tb = (await api.get('/api/tabung')).tabung;
    yi = await api.get('/api/yuran-item' + (tahun ? `?tahun=${tahun}` : ''));
    lukis();
  }
  function lukis() {
    kosongkan(tabBar).append(...[['tabung', 'Tabung'], ['yuran', 'Yuran bulanan']].map(([k, t]) => h('button', { role: 'tab', 'aria-selected': String(k === tab), onclick: () => { tab = k; lukis(); } }, t)));
    kosongkan(isi).append(...(tab === 'tabung' ? papanTabung() : papanYuran()));
  }

  // ---------- Tabung ----------
  function papanTabung() {
    return [
      h('div', { class: 'tapis' }, butang('Tambah tabung', { ikonNama: 'plus', onclick: () => formTabung() })),
      jadual({
        lajur: [
          { label: 'Tabung', papar: (t) => h('span', null, t.nama, t.aktif ? '' : h('span', { class: 'badge neutral' }, 'Ditutup')) },
          { label: 'Jenis', papar: (t) => (JENIS.find((j) => j[0] === t.jenis) || [, t.jenis])[1].split(' (')[0] },
          { label: 'Boleh disumbang', papar: (t) => (t.boleh_sumbang ? 'Ya' : 'Tidak') },
          { label: 'Sasaran', rm: true, papar: (t) => (t.sasaran_rm ? fmtRM(t.sasaran_rm) : '') },
          { label: 'Masuk', rm: true, papar: (t) => fmtRM(t.masuk) }, { label: 'Keluar', rm: true, papar: (t) => fmtRM(t.keluar) },
          { label: 'Baki', rm: true, papar: (t) => fmtRM(Math.round((t.masuk - t.keluar) * 100) / 100) },
          { label: '', kelas: 'tindakan', papar: (t) => butang('Sunting', { kelas: 'sekunder kecil', onclick: () => formTabung(t) }) },
        ], baris: tb, kosong: kosongDgnButang('Belum ada tabung.'),
      })];
  }
  function formTabung(t) {
    const nama = h('input', { type: 'text', value: t?.nama || '', maxlength: '60' });
    const jenis = pilihan(JENIS, t?.jenis || 'SUMBANGAN', t ? { disabled: true } : {});
    const sasaran = h('input', { type: 'number', min: '0', step: '0.01', value: t?.sasaran_rm || '' });
    const sumbang = h('input', { type: 'checkbox', checked: t ? t.boleh_sumbang : true });
    const aktif = h('input', { type: 'checkbox', checked: t ? t.aktif : true });
    modal({ tajuk: t ? 'Sunting tabung' : 'Tambah tabung', kandungan: h('div', null,
      medan('Nama tabung', nama), medan('Jenis', jenis, t ? 'Jenis tidak boleh diubah selepas dicipta.' : 'Pilih YURAN untuk yuran bulanan seperti Jaulah.'),
      medan('Sasaran (RM, kosong jika tiada)', sasaran),
      h('label', { class: 'semak' }, sumbang, ' Ahli boleh menyumbang ke tabung ini (muncul dalam borang Bayar / Sumbang)'),
      t ? h('label', { class: 'semak' }, aktif, ' Aktif (nyahtanda untuk menutup tabung; sejarah kekal)') : null),
    butang: [{ teks: 'Simpan', onclick: async () => {
      const b = { nama: nama.value, sasaran_rm: sasaran.value, boleh_sumbang: sumbang.checked };
      if (t) { b.aktif = aktif.checked; await api.patch(`/api/tabung/${t.tabung_id}`, b); } else { b.jenis = jenis.value; await api.post('/api/tabung', b); }
      toast('Tabung disimpan'); await muat();
    } }] });
  }

  // ---------- Yuran ----------
  function papanYuran() {
    const tYuran = yi.tabung.filter((t) => t.aktif);
    return [
      h('div', { class: 'tapis' },
        medan('Tahun', pilihan([['', 'Semua'], ...yi.tahun_senarai.map((t) => [t, t])], tahun, { onchange: async (e) => { tahun = e.target.value; await muat(); } })),
        butang('Jana yuran bulanan', { ikonNama: 'plus', onclick: () => formJana(tYuran) })),
      h('p', { class: 'muted' }, 'Jana yuran untuk semua ahli aktif dan rekod lama dalam satu tindakan. Jana semula tidak akan menggandakan baris yang sudah ada.'),
      jadual({
        lajur: [
          { label: 'Item', papar: (i) => h('span', null, i.nama, i.aktif ? '' : h('span', { class: 'badge neutral' }, 'Tidak aktif')) },
          { label: 'Bulan', papar: (i) => fmtTempoh(i.tempoh) }, { label: 'Yuran', rm: true, papar: (i) => fmtRM(i.amaun) },
          { label: 'Tarikh akhir', papar: (i) => fmtTarikh(i.tarikh_akhir) },
          { label: 'Belum', rm: true, papar: (i) => i.kira?.BELUM ?? 0 }, { label: 'Menunggu', rm: true, papar: (i) => i.kira?.MENUNGGU ?? 0 },
          { label: 'Sudah', rm: true, papar: (i) => i.kira?.SUDAH ?? 0 }, { label: 'Dikecualikan', rm: true, papar: (i) => i.kira?.DIKECUALIKAN ?? 0 },
          { label: '', kelas: 'tindakan', papar: (i) => butang('Ubah', { kelas: 'sekunder kecil', onclick: () => formItem(i) }) },
        ], baris: yi.items, kosong: kosongDgnButang('Belum ada yuran dijana.', butang('Jana yuran bulanan', { onclick: () => formJana(tYuran) })),
      })];
  }
  function formItem(i) {
    const amaun = h('input', { type: 'number', min: '0.01', step: '0.01', value: i.amaun });
    const akhir = h('input', { type: 'date', value: i.tarikh_akhir });
    const aktif = h('input', { type: 'checkbox', checked: i.aktif });
    modal({ tajuk: `Ubah ${i.nama}`, kandungan: h('div', null,
      medan('Yuran (RM)', amaun, 'Hanya baris BELUM yang berubah. Baris yang sudah dibayar, menunggu atau dikecualikan kekal.'),
      medan('Tarikh akhir', akhir), h('label', { class: 'semak' }, aktif, ' Aktif')),
    butang: [{ teks: 'Simpan', onclick: async () => {
      const b = { tarikh_akhir: akhir.value, aktif: aktif.checked }; if (Number(amaun.value) !== Number(i.amaun)) b.amaun = amaun.value;
      const r = await api.patch(`/api/yuran-item/${i.item_id}`, b); toast(r.baris_terkesan ? `Disimpan. ${r.baris_terkesan} baris BELUM dikemaskini` : 'Disimpan'); await muat();
    } }] });
  }
  async function formJana(tYuran) {
    if (!tYuran.length) { modal({ tajuk: 'Jana yuran', kandungan: h('p', null, 'Tiada tabung berjenis YURAN yang aktif. Tambah di tab Tabung dahulu.') }); return; }
    let ahli = [];
    try { ahli = (await api.get('/api/ahli')).ahli.filter((a) => a.status === 'AKTIF' || a.status === 'BELUM_DAFTAR'); } catch { /* admin sahaja, abaikan */ }
    const sel = pilihan(tYuran.map((t) => [t.tabung_id, t.nama]), tYuran[0].tabung_id);
    const dari = h('input', { type: 'month', value: bulanIni() }), hingga = h('input', { type: 'month', value: bulanIni() });
    const amaun = h('input', { type: 'number', min: '0.01', step: '0.01', placeholder: 'Contoh 10' });
    const hari = h('input', { type: 'number', min: '1', max: '31', value: '15' });
    const kecuali = h('select', { multiple: true, size: '5', 'aria-label': 'Ahli dikecualikan' }, ahli.sort((a, b) => a.nama.localeCompare(b.nama)).map((a) => h('option', { value: a.ahli_id }, a.nama)));
    const pratonton = h('div', { class: 'pratonton-pasang', 'aria-live': 'polite' }, 'Tekan "Semak pratonton" untuk lihat berapa baris akan dicipta.');
    const badan = () => ({ tabung_id: sel.value, dari: dari.value, hingga: hingga.value, amaun: amaun.value, hari_akhir: hari.value, kecualikan: [...kecuali.selectedOptions].map((o) => o.value) });
    const ringkasTeks = (r) => `${r.bulan} bulan, ${r.item_baru} item baharu (${r.item_sedia} sudah wujud), ${r.yuran_baru} baris yuran untuk ${r.ahli_layak} ahli, ${r.dikecualikan} dikecualikan. Jumlah belum bayar yang dicipta: ${fmtRM(r.jumlah_rm)}.`;
    modal({ tajuk: 'Jana yuran bulanan', lebar: true, kandungan: h('div', null,
      medan('Tabung', sel), h('div', { class: 'grid2' }, medan('Dari bulan', dari), medan('Hingga bulan', hingga)),
      h('div', { class: 'grid2' }, medan('Jumlah yuran sebulan (RM)', amaun), medan('Tarikh akhir (hari dalam bulan)', hari)),
      ahli.length ? medan('Kecualikan ahli (tahan Ctrl / Cmd untuk pilih ramai)', kecuali, 'Ahli dikecualikan dapat baris berstatus DIKECUALIKAN, tidak dikira tunggakan.') : null,
      pratonton),
    butang: [
      { teks: 'Semak pratonton', kelas: 'sekunder', onclick: async () => { const r = await api.post('/api/yuran/jana', { ...badan(), pratonton: true }); pratonton.textContent = 'Pratonton: ' + ringkasTeks(r); return false; } },
      { teks: 'Jana sekarang', onclick: async () => { const r = await api.post('/api/yuran/jana', { ...badan(), pratonton: false }); toast(`Dijana: ${r.yuran_baru} baris yuran`); await muat(); } },
    ] });
  }
  await muat();
  return h('div', null, h('h1', null, 'Tabung & yuran'), tabBar, isi);
}
