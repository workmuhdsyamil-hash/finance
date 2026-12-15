// S-05 Bayar / Sumbang: pilih yuran dan/atau tabung, upload resit
import { h, fmtRM, fmtTarikh, fmtNum, medan, pilihan, butang, hariIni, toast, kosongDgnButang, ikon } from '../dom.js';
import { api } from '../api.js';
import { sediakanFail, fmtSaiz } from '../fail.js';

export default async function ({ query }) {
  const [y, tb, tet] = await Promise.all([api.get('/api/saya/yuran'), api.get('/api/tabung'), api.get('/api/tetapan')]);
  const bank = tet.tetapan;
  const belum = y.yuran.filter((x) => x.status === 'BELUM');
  const pra = new Set((query.yuran || '').split(',').filter(Boolean));
  const tabungSumbang = tb.tabung.filter((t) => t.aktif && t.boleh_sumbang);

  const pilYuran = new Map(); // yuran_id -> checkbox
  const inpSumbang = new Map(); // tabung_id -> input
  const jumEl = h('div', { class: 'jumlah', 'aria-live': 'polite' }, 'RM 0.00');
  const kira = () => {
    let s = 0;
    for (const [id, cb] of pilYuran) if (cb.checked) s += Math.round(belum.find((x) => x.yuran_id === id).amaun * 100);
    for (const i of inpSumbang.values()) { const n = Number(i.value); if (Number.isFinite(n) && n > 0) s += Math.round(n * 100); }
    jumEl.textContent = fmtRM(s / 100);
    return s;
  };

  const blokYuran = belum.length ? h('div', { class: 'kad' }, h('h2', null, 'Yuran belum dibayar'),
    h('div', { class: 'baris-btn' },
      butang('Pilih semua tunggakan', { kelas: 'sekunder kecil', onclick: () => { belum.forEach((x) => { if (x.tunggakan) pilYuran.get(x.yuran_id).checked = true; }); kira(); } }),
      butang('Pilih semua', { kelas: 'sekunder kecil', onclick: () => { pilYuran.forEach((c) => (c.checked = true)); kira(); } }),
      butang('Kosongkan', { kelas: 'sekunder kecil', onclick: () => { pilYuran.forEach((c) => (c.checked = false)); kira(); } })),
    belum.map((x) => {
      const cb = h('input', { type: 'checkbox', id: 'y' + x.yuran_id, checked: pra.has(x.yuran_id), onchange: kira });
      pilYuran.set(x.yuran_id, cb);
      return h('div', { class: 'pilih-baris' }, cb, h('label', { for: cb.id }, `${x.nama} `, x.tunggakan ? h('span', { class: 'badge bahaya' }, 'Tunggakan') : null, h('span', { class: 'kecil' }, ` (akhir ${fmtTarikh(x.tarikh_akhir)})`)), h('span', { class: 'rm' }, fmtRM(x.amaun)));
    })) : h('div', { class: 'kad' }, h('h2', null, 'Yuran belum dibayar'), h('p', { class: 'muted' }, 'Tiada yuran belum dibayar. Anda masih boleh menyumbang ke tabung di bawah.'));

  const blokSumbang = h('div', { class: 'kad' }, h('h2', null, 'Sumbangan'),
    tabungSumbang.length ? tabungSumbang.map((t) => {
      const i = h('input', { type: 'number', min: '0', step: '0.01', inputmode: 'decimal', placeholder: '0.00', 'aria-label': `Jumlah sumbangan ${t.nama} (RM)`, oninput: kira });
      inpSumbang.set(t.tabung_id, i);
      return h('div', { class: 'pilih-baris' }, h('label', null, t.nama), h('div', null, i));
    }) : h('p', { class: 'muted' }, 'Tiada tabung sumbangan dibuka buat masa ini.'));

  const tarikh = h('input', { type: 'date', value: hariIni(), max: hariIni() });
  const kaedah = pilihan([['TRANSFER', 'Transfer bank'], ['QR', 'DuitNow QR']], 'TRANSFER');
  const rujukan = h('input', { type: 'text', maxlength: '60', placeholder: 'No. rujukan pada resit' });
  const inpGambar = h('input', { type: 'file', accept: 'image/*', capture: 'environment', class: 'hilang' });
  const inpFail = h('input', { type: 'file', accept: 'image/jpeg,image/png,application/pdf', class: 'hilang' });
  const preview = h('div', { class: 'kecil' }, 'Belum ada resit dipilih.');
  let fail = null;
  const pilihFail = async (f) => {
    if (!f) return;
    try {
      preview.replaceChildren('Memproses...');
      fail = await sediakanFail(f);
      preview.replaceChildren(
        fail.jenis === 'application/pdf' ? h('div', null, ikon('file-pdf'), ` ${f.name} (${fmtSaiz(fail.blob.size)})`) : h('div', null, h('img', { src: URL.createObjectURL(fail.blob), alt: 'Pratonton resit', class: 'pratonton-img' }), h('div', { class: 'kecil' }, `Resit sedia dihantar (${fmtSaiz(fail.blob.size)})`)));
    } catch (e) { fail = null; preview.replaceChildren(h('div', { class: 'mesej-ralat' }, e.message)); }
  };
  inpGambar.addEventListener('change', () => pilihFail(inpGambar.files[0]));
  inpFail.addEventListener('change', () => pilihFail(inpFail.files[0]));
  const ralat = h('div', { class: 'kotak-ralat hilang', role: 'alert' });

  const hantar = butang('Hantar bayaran', { ikonNama: 'upload-simple', onclick: async () => {
    ralat.classList.add('hilang');
    try {
      const peruntukan = [];
      for (const [id, cb] of pilYuran) if (cb.checked) peruntukan.push({ yuran_id: id, amaun: belum.find((x) => x.yuran_id === id).amaun });
      for (const [id, i] of inpSumbang) { const n = Number(i.value); if (i.value !== '' && (!Number.isFinite(n) || n < 0)) throw new Error('Jumlah sumbangan tidak sah'); if (n > 0) peruntukan.push({ tabung_id: id, amaun: n }); }
      if (!peruntukan.length) throw new Error('Pilih sekurang-kurangnya satu yuran atau isi jumlah sumbangan.');
      if (!rujukan.value.trim()) throw new Error('Isi no. rujukan (rujuk resit transfer anda).');
      if (!fail) throw new Error('Sila lampirkan resit (ambil gambar atau pilih fail).');
      const jumlah = kira() / 100;
      const fd = new FormData();
      fd.set('data', JSON.stringify({ tarikh_bayar: tarikh.value, kaedah: kaedah.value, rujukan: rujukan.value, jumlah, peruntukan }));
      fd.set('fail', fail.blob, fail.nama);
      await api.hantarBorang('/api/bayaran', fd);
      toast('Bayaran dihantar. Menunggu pengesahan admin.');
      location.hash = '#/saya';
    } catch (e) { ralat.textContent = e.message; ralat.classList.remove('hilang'); ralat.scrollIntoView({ block: 'center' }); }
  } });
  kira();

  const salin = (t) => navigator.clipboard?.writeText(t).then(() => toast('Disalin'));
  return h('div', null, h('h1', null, 'Bayar / Sumbang'),
    h('div', { class: 'kad' }, h('h3', null, 'Langkah 1: transfer ke akaun DPPKKN'),
      bank.no_akaun ? h('div', null, h('div', null, `${bank.nama_bank || ''} · ${bank.nama_akaun || ''}`), h('div', { class: 'salin' }, h('strong', { class: 'mono' }, bank.no_akaun), butang('Salin no. akaun', { kelas: 'sekunder kecil', onclick: () => salin(bank.no_akaun) })))
        : h('div', { class: 'kotak-amaran' }, 'Butiran akaun bank belum diisi. Hubungi admin sebelum membuat pindahan.')),
    blokYuran, blokSumbang,
    h('div', { class: 'kad' }, h('h3', null, 'Jumlah perlu dibayar'), jumEl),
    h('div', { class: 'kad' }, h('h3', null, 'Langkah 2: hantar resit'), ralat,
      h('div', { class: 'grid2' }, medan('Tarikh bayar', tarikh), medan('Kaedah', kaedah)),
      medan('No. rujukan', rujukan),
      h('div', { class: 'label', style: null }, 'Resit (gambar atau PDF)'),
      h('div', { class: 'baris-btn' },
        butang('Ambil gambar', { kelas: 'sekunder', ikonNama: 'camera', onclick: () => inpGambar.click() }),
        butang('Pilih fail', { kelas: 'sekunder', ikonNama: 'image', onclick: () => inpFail.click() }), inpGambar, inpFail),
      h('div', { class: 'kotak-info' }, preview),
      hantar));
}
