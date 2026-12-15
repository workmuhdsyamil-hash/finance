// Pembantu DOM. Semua data pengguna dimasukkan melalui textContent / textNode (tiada innerHTML).
const NS = 'http://www.w3.org/2000/svg';

export function h(tag, props, ...anak) {
  const el = document.createElement(tag);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v === undefined || v === null || v === false) continue;
      if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === 'class') el.className = v;
      else if (k === 'data') for (const [dk, dv] of Object.entries(v)) el.dataset[dk] = dv;
      else if (k === 'value') el.value = v;
      else if (k === 'checked' || k === 'disabled' || k === 'selected' || k === 'required' || k === 'multiple') el[k] = !!v;
      else el.setAttribute(k, v === true ? '' : String(v));
    }
  }
  tambah(el, anak);
  return el;
}
function tambah(el, anak) {
  for (const a of anak.flat(Infinity)) {
    if (a === null || a === undefined || a === false) continue;
    el.append(a instanceof Node ? a : document.createTextNode(String(a)));
  }
}
export function kosongkan(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }

export function ikon(nama, kelas = '') {
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('class', 'ikon ' + kelas);
  s.setAttribute('aria-hidden', 'true');
  const u = document.createElementNS(NS, 'use');
  u.setAttribute('href', `/icons/sprite.svg#${nama}`);
  s.append(u);
  return s;
}

// ---------- format ----------
const fRM = new Intl.NumberFormat('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const fmtRM = (n) => (n === null || n === undefined || n === '' ? '' : `RM ${fRM.format(Number(n))}`);
export const fmtNum = (n) => fRM.format(Number(n) || 0);
export function fmtTarikh(t) {
  if (!t) return '';
  const m = String(t).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : String(t);
}
export function fmtMasa(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kuala_Lumpur', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(d);
  const g = (t) => p.find((x) => x.type === t).value;
  return `${g('day')}/${g('month')}/${g('year')} ${g('hour')}:${g('minute')}`;
}
export const hariIni = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
export const BULAN_PENUH = ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember'];
export const fmtTempoh = (t) => (t ? `${BULAN_PENUH[Number(t.slice(5, 7)) - 1] || t.slice(5)} ${t.slice(0, 4)}` : '');

// ---------- badge status (sentiasa ada teks) ----------
const STATUS = {
  SAH: ['Sah', 'berjaya'], SUDAH: ['Sudah', 'berjaya'], AKTIF: ['Aktif', 'berjaya'], LULUS: ['Lulus', 'berjaya'], DITERIMA: ['Diterima', 'berjaya'],
  MENUNGGU: ['Menunggu', 'amaran'], FOLLOW_UP: ['Follow up', 'amaran'], DIHANTAR: ['Dihantar', 'amaran'],
  TUNGGAKAN: ['Tunggakan', 'bahaya'], DITOLAK: ['Ditolak', 'bahaya'], VOID: ['Void', 'bahaya'],
  BELUM: ['Belum', 'neutral'], DIKECUALIKAN: ['Dikecualikan', 'neutral'], BELUM_DAFTAR: ['Belum daftar', 'neutral'],
  TIDAK_AKTIF: ['Tidak aktif', 'neutral'], BELUM_HANTAR: ['Belum hantar', 'neutral'],
  MASUK: ['Masuk', 'berjaya'], KELUAR: ['Keluar', 'bahaya'], SUPERADMIN: ['Superadmin', 'accent'], ADMIN: ['Admin', 'accent'], AHLI: ['Ahli', 'neutral'],
};
export function badge(s, teksLain) {
  const [t, k] = STATUS[s] || [s, 'neutral'];
  return h('span', { class: `badge ${k}` }, teksLain || t);
}

// ---------- toast ----------
export function toast(mesej, jenis = 'ok') {
  const t = h('div', { class: `toast ${jenis}`, role: jenis === 'ralat' ? 'alert' : 'status' }, mesej);
  document.getElementById('toast').append(t);
  setTimeout(() => t.remove(), jenis === 'ralat' ? 8000 : 4000);
}

// ---------- butang dengan keadaan memuat ----------
export function butang(teks, { kelas = '', ikonNama, onclick, jenis = 'button', title } = {}) {
  const b = h('button', { class: `btn ${kelas}`, type: jenis, title }, ikonNama ? ikon(ikonNama) : null, teks);
  if (onclick) {
    b.addEventListener('click', async (e) => {
      if (b.classList.contains('memuat')) return;
      b.classList.add('memuat');
      try { await onclick(e, b); } catch (er) { toast(er.message || String(er), 'ralat'); } finally { b.classList.remove('memuat'); }
    });
  }
  return b;
}

// ---------- modal ----------
export function modal({ tajuk, kandungan, butang: btns = [], lebar = false, tutupLabel = 'Batal' }) {
  const ralat = h('div', { class: 'kotak-ralat hilang', role: 'alert' });
  const badan = h('div', { class: 'badan' }, ralat, kandungan);
  const tabir = h('div', { class: 'modal-tabir' });
  const tutup = () => { tabir.remove(); document.removeEventListener('keydown', esc); };
  const esc = (e) => { if (e.key === 'Escape') tutup(); };
  const semuaBtn = [];
  const kaki = h('div', { class: 'kaki' },
    h('button', { class: 'btn sekunder', type: 'button', onclick: tutup }, tutupLabel),
    ...btns.map((b) => {
      const el = h('button', { class: `btn ${b.kelas || ''}`, type: 'button' }, b.teks);
      semuaBtn.push(el);
      el.addEventListener('click', async () => {
        if (el.classList.contains('memuat')) return;
        ralat.classList.add('hilang');
        semuaBtn.forEach((x) => x.setAttribute('disabled', ''));
        el.classList.add('memuat');
        try {
          const r = await b.onclick({ tutup, ralat: (m) => { ralat.textContent = m; ralat.classList.remove('hilang'); } });
          if (r !== false) tutup();
        } catch (er) {
          ralat.textContent = er.message || String(er);
          ralat.classList.remove('hilang');
          ralat.scrollIntoView({ block: 'nearest' });
        } finally {
          el.classList.remove('memuat');
          semuaBtn.forEach((x) => x.removeAttribute('disabled'));
        }
      });
      return el;
    }));
  const kotak = h('div', { class: `modal${lebar ? ' lebar' : ''}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': tajuk },
    h('div', { class: 'kepala' }, h('h2', null, tajuk), h('button', { class: 'tutup-x', type: 'button', 'aria-label': 'Tutup', onclick: tutup }, ikon('x'))),
    badan, btns.length ? kaki : h('div', { class: 'kaki' }, h('button', { class: 'btn sekunder', type: 'button', onclick: tutup }, 'Tutup')));
  tabir.append(kotak);
  tabir.addEventListener('mousedown', (e) => { if (e.target === tabir) tutup(); });
  document.addEventListener('keydown', esc);
  document.body.append(tabir);
  const f = kotak.querySelector('input,select,textarea');
  if (f) f.focus();
  return { tutup, el: kotak };
}

export function sahkanModal({ tajuk, mesej, teksButang = 'Teruskan', kelas = '', onclick }) {
  return modal({ tajuk, kandungan: h('p', null, mesej), butang: [{ teks: teksButang, kelas, onclick }] });
}

// ---------- borang ----------
export function medan(label, input, nota) {
  const id = 'f' + Math.random().toString(36).slice(2, 8);
  input.id = input.id || id;
  return h('div', { class: 'medan' }, h('label', { for: input.id }, label), input, nota ? h('div', { class: 'kecil' }, nota) : null);
}
export function pilihan(pilihanList, nilai, props = {}) {
  const s = h('select', props);
  for (const [v, t] of pilihanList) s.append(h('option', { value: v, selected: String(v) === String(nilai) }, t));
  return s;
}

// ---------- jadual (jadi kad di telefon) ----------
export function jadual({ lajur, baris, kosong, kelas = '' }) {
  if (!baris.length) return kosong || h('div', { class: 'kosong' }, 'Tiada rekod.');
  const t = h('table', { class: `jadual kad-t ${kelas}` },
    h('thead', null, h('tr', null, lajur.map((l) => h('th', { class: l.rm ? 'rm' : '' }, l.label)))),
    h('tbody', null, baris.map((b) => h('tr', { class: b._kelas || '' }, lajur.map((l) => {
      const v = l.papar ? l.papar(b) : b[l.kunci];
      return h('td', { 'data-label': l.label || '', class: [l.rm ? 'rm' : '', l.kelas || ''].join(' ').trim() }, v);
    })))));
  return h('div', { class: 'bungkus-jadual kad-telefon' }, t);
}

export function kosongDgnButang(mesej, btn) {
  return h('div', { class: 'kosong' }, h('p', null, mesej), btn || null);
}

export function skeleton(n = 3) {
  return h('div', { 'aria-busy': 'true' }, h('div', { class: 'skeleton besar' }), Array.from({ length: n }, () => h('div', { class: 'skeleton' })));
}

export function halamanKawalan({ halaman, jumlahBaris, perHalaman, tukar }) {
  const jum = Math.max(1, Math.ceil(jumlahBaris / perHalaman));
  if (jum <= 1) return null;
  return h('div', { class: 'halaman' },
    h('span', { class: 'kecil' }, `Halaman ${halaman} / ${jum} (${jumlahBaris} rekod)`),
    h('button', { class: 'btn sekunder kecil', disabled: halaman <= 1, onclick: () => tukar(halaman - 1) }, 'Sebelum'),
    h('button', { class: 'btn sekunder kecil', disabled: halaman >= jum, onclick: () => tukar(halaman + 1) }, 'Seterusnya'));
}

export function debounce(fn, ms = 300) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }
export function qs(obj) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(obj)) if (v !== '' && v !== undefined && v !== null) p.set(k, v);
  const s = p.toString();
  return s ? `?${s}` : '';
}
