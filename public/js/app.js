// Shell aplikasi: router hash, navigasi mengikut role, lencana, sesi.
import { h, ikon, kosongkan, toast, skeleton, butang } from './dom.js';
import { api } from './api.js';
import { ses, muatSesi, muatLencana, adalahAdmin, adalahSuper, adalahAhli, resetSesi } from './state.js';

const LALUAN = [
  { p: '/', modul: 'dashboard', akses: 'awam', tajuk: 'Dashboard' },
  { p: '/masuk', modul: 'masuk', akses: 'awam', tajuk: 'Log masuk' },
  { p: '/saya', modul: 'saya', akses: 'ahli', tajuk: 'Laman saya' },
  { p: '/bayar', modul: 'bayar', akses: 'ahli', tajuk: 'Bayar / Sumbang' },
  { p: '/status-yuran', modul: 'status-yuran', akses: 'ahli', tajuk: 'Status yuran' },
  { p: '/lejar', modul: 'lejar', akses: 'ahli', tajuk: 'Lejar' },
  { p: '/kutipan', modul: 'kutipan', akses: 'ahli', tajuk: 'Infaq & Kuliah' },
  { p: '/semakan', modul: 'semakan', akses: 'admin', tajuk: 'Semakan resit' },
  { p: '/tabung-yuran', modul: 'tabung-yuran', akses: 'admin', tajuk: 'Tabung & yuran' },
  { p: '/glc', modul: 'glc', akses: 'admin', tajuk: 'GLC' },
  { p: '/ahli', modul: 'ahli', akses: 'admin', tajuk: 'Ahli' },
  { p: '/sistem', modul: 'sistem', akses: 'sistem', tajuk: 'Sistem' },
  { p: '/resit/:id', modul: 'resit', akses: 'ahli', tajuk: 'Resit rasmi' },
];

const NAV = [
  { p: '/saya', label: 'Laman saya', ikon: 'user', akses: 'ahli' },
  { p: '/bayar', label: 'Bayar / Sumbang', ikon: 'wallet', akses: 'ahli' },
  { p: '/status-yuran', label: 'Status yuran', ikon: 'list-checks', akses: 'ahli' },
  { p: '/lejar', label: 'Lejar', ikon: 'book-open', akses: 'ahli' },
  { p: '/kutipan', label: 'Infaq & Kuliah', ikon: 'heart', akses: 'ahli' },
  { p: '/', label: 'Dashboard', ikon: 'chart-bar', akses: 'awam' },
  { grup: 'Pentadbir', akses: 'admin' },
  { p: '/semakan', label: 'Semakan resit', ikon: 'receipt', akses: 'admin', lencana: 'resit_menunggu' },
  { p: '/tabung-yuran', label: 'Tabung & yuran', ikon: 'coins', akses: 'admin' },
  { p: '/glc', label: 'GLC', ikon: 'handshake', akses: 'admin', lencana: 'followup_lewat' },
  { p: '/ahli', label: 'Ahli', ikon: 'users', akses: 'admin' },
  { grup: 'Superadmin', akses: 'super' },
  { p: '/sistem', label: 'Sistem', ikon: 'gear', akses: 'super' },
];

const boleh = (akses) => ({
  awam: () => true, sesi: () => ses.state !== 'AWAM', ahli: adalahAhli, admin: adalahAdmin, super: adalahSuper,
  sistem: () => adalahSuper() || ses.state === 'BOOTSTRAP' || ses.super_env,
}[akses] || (() => false))();

function padan(hash) {
  const [lalu, qstr] = hash.replace(/^#/, '').split('?');
  const path = lalu || '/';
  for (const r of LALUAN) {
    const re = new RegExp('^' + r.p.replace(/:([a-z]+)/g, '([^/]+)') + '/?$');
    const m = re.exec(path);
    if (m) return { r, params: Object.fromEntries([...r.p.matchAll(/:([a-z]+)/g)].map((x, i) => [x[1], decodeURIComponent(m[i + 1])])), query: Object.fromEntries(new URLSearchParams(qstr || '')), path };
  }
  return { r: null, path, params: {}, query: {} };
}

const app = document.getElementById('app');
let utama, sisi, laluanSemasa = null;
let tokenRender = 0;

function binaCangkang() {
  kosongkan(app);
  const nav = h('nav', { 'aria-label': 'Menu utama' });
  sisi = h('aside', { class: 'sisi', id: 'sisi' },
    h('div', { class: 'jenama' }, 'Sistem Kewangan', h('small', null, 'DPPKKN')),
    nav,
    h('div', { class: 'pengguna' }));
  utama = h('main', { class: 'utama', id: 'utama', tabindex: '-1' }, h('div', { class: 'kandungan' }));
  const tabir = h('div', { class: 'tabir', onclick: () => tutupMenu() });
  const barAtas = h('header', { class: 'bar-atas' },
    h('button', { type: 'button', 'aria-label': 'Buka menu', 'aria-controls': 'sisi', onclick: () => app.classList.toggle('menu-buka') }, ikon('list')),
    h('div', { class: 'tajuk-app' }, 'Sistem Kewangan DPPKKN'));
  app.append(barAtas, sisi, tabir, utama);
  isiNav();
}
const tutupMenu = () => app.classList.remove('menu-buka');

function isiNav() {
  if (!sisi) return;
  const nav = sisi.querySelector('nav');
  kosongkan(nav);
  const awam = ses.state === 'AWAM' || !adalahAhli();
  for (const n of NAV) {
    if (n.grup) { if (boleh(n.akses)) nav.append(h('div', { class: 'kumpulan' }, n.grup)); continue; }
    if (!boleh(n.akses)) continue;
    if (n.p === '/' && !awam) { /* Dashboard kekal untuk ahli */ }
    const a = h('a', { class: 'nav', href: '#' + n.p, 'data-p': n.p, onclick: tutupMenu }, ikon(n.ikon), h('span', null, n.label));
    if (n.lencana && ses.lencana[n.lencana] > 0) a.append(h('span', { class: 'lencana', 'aria-label': `${ses.lencana[n.lencana]} perlu perhatian` }, String(ses.lencana[n.lencana])));
    nav.append(a);
  }
  if (ses.state === 'BOOTSTRAP' || (ses.super_env && !adalahSuper())) nav.append(h('a', { class: 'nav', href: '#/sistem', 'data-p': '/sistem', onclick: tutupMenu }, ikon('gear'), h('span', null, 'Sistem (setup)')));
  if (ses.state === 'AWAM') nav.append(h('a', { class: 'nav', href: '#/masuk', 'data-p': '/masuk', onclick: tutupMenu }, ikon('sign-in'), h('span', null, 'Log masuk')));

  const p = sisi.querySelector('.pengguna');
  kosongkan(p);
  if (ses.state !== 'AWAM') {
    p.append(h('div', { class: 'nama' }, ses.nama || ses.email), h('div', { class: 'kecil', style: null }, ses.email),
      butang('Log keluar', { kelas: 'gelap kecil', ikonNama: 'sign-out', onclick: logKeluar }));
  } else p.append(h('div', { class: 'kecil' }, 'Anda melihat ringkasan awam.'));
  tandaNav();
}
function tandaNav() {
  if (!sisi) return;
  const cur = '/' + (laluanSemasa?.path || '/').split('/').filter(Boolean)[0];
  const aktif = cur === '/' ? '/' : cur;
  sisi.querySelectorAll('a.nav').forEach((a) => { if (a.dataset.p === aktif) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
}

async function logKeluar() {
  try { await api.post('/api/logout'); } catch { /* abaikan */ }
  window.google?.accounts?.id?.disableAutoSelect?.();
  resetSesi();
  isiNav();
  location.hash = '#/';
  toast('Anda telah log keluar');
}

async function render() {
  const token = ++tokenRender;
  const hash = location.hash || '#/';
  const m = padan(hash);
  laluanSemasa = m;
  tutupMenu();
  if (!ses.dimuat) await muatSesi();
  if (!utama) binaCangkang();

  if (!m.r) { location.hash = '#/'; return; }
  if (!boleh(m.r.akses)) {
    if (ses.state === 'AWAM') { location.hash = '#/masuk'; return; }
    if (ses.state !== 'AKTIF' && ses.state !== 'BOOTSTRAP') { location.hash = '#/masuk'; return; }
    toast('Anda tiada kebenaran untuk halaman ini', 'ralat');
    location.hash = adalahAhli() ? '#/saya' : '#/';
    return;
  }
  document.title = `${m.r.tajuk} | Sistem Kewangan DPPKKN`;
  const kand = utama.querySelector('.kandungan');
  kosongkan(kand).append(skeleton());
  tandaNav();
  try {
    const modul = await import(`./pages/${m.r.modul}.js`);
    const el = await modul.default({ params: m.params, query: m.query, muatSemula: render });
    if (token !== tokenRender) return;
    kosongkan(kand);
    if (el) kand.append(el);
    utama.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  } catch (e) {
    if (token !== tokenRender) return;
    kosongkan(kand).append(h('div', { class: 'kad' }, h('h1', null, 'Ralat'), h('div', { class: 'kotak-ralat' }, e.message || String(e)), butang('Cuba lagi', { onclick: render })));
    console.error(e);
  }
  muatLencana().then(() => { if (token === tokenRender) isiNav(); });
}

window.addEventListener('hashchange', render);
window.addEventListener('sesi-tamat', () => {
  if (ses.state === 'AWAM') return;
  resetSesi(); isiNav();
  toast('Sesi anda telah tamat. Sila log masuk semula.', 'ralat');
  location.hash = '#/masuk';
});

// pages memanggil ini selepas login/logout untuk refresh nav
window.addEventListener('sesi-berubah', () => { isiNav(); });

(async () => {
  try { ses.cfg = await api.get('/api/config'); } catch { /* abaikan */ }
  await muatSesi().catch(() => {});
  binaCangkang();
  render();
})();
