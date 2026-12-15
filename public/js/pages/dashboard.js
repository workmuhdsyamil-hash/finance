// S-01 Dashboard: jumlah masuk, keluar, baki, carta, tapis tahun/bulan. Awam nampak jumlah dan carta sahaja.
import { h, fmtRM, kosongkan, medan, pilihan, skeleton, qs, BULAN_PENUH } from '../dom.js';
import { api } from '../api.js';

let chartMuat = null;
function muatChart() {
  if (window.Chart) return Promise.resolve();
  if (!chartMuat) chartMuat = new Promise((ok, tidak) => {
    const s = document.createElement('script');
    s.src = '/js/vendor/chart-4.4.7.umd.js';
    s.onload = ok; s.onerror = () => tidak(new Error('Gagal memuatkan carta'));
    document.head.append(s);
  });
  return chartMuat;
}
const WARNA = ['#047857', '#0F172A', '#7E22CE', '#B45309', '#0369A1', '#BE123C', '#64748B', '#65A30D'];
let cartaBar, cartaDonut;

export default async function () {
  const tahunNow = String(new Date(Date.now() + 8 * 3600e3).getUTCFullYear());
  const q = { tahun: tahunNow, bulan: '' };
  const akar = h('div');
  const isi = h('div');

  async function muat() {
    kosongkan(isi).append(skeleton(2));
    const d = await api.get('/api/ringkasan' + qs(q));
    const tahunList = [...new Set([tahunNow, ...d.tahun_senarai])].sort().reverse();
    const sel = (label, list, kunci) => {
      const s = pilihan(list, q[kunci], { onchange: (e) => { q[kunci] = e.target.value; muat().catch(ralat); } });
      return medan(label, s);
    };
    const tapis = h('div', { class: 'tapis' },
      sel('Tahun', [['semua', 'Semua tahun'], ...tahunList.map((t) => [t, t])], 'tahun'),
      q.tahun === 'semua' ? null : sel('Bulan', [['', 'Semua bulan'], ...BULAN_PENUH.map((b, i) => [String(i + 1).padStart(2, '0'), b])], 'bulan'));
    const tempoh = q.tahun === 'semua' ? 'semua tahun' : (q.bulan ? `${BULAN_PENUH[Number(q.bulan) - 1]} ${q.tahun}` : `tahun ${q.tahun}`);
    const cBar = h('canvas', { role: 'img', 'aria-label': 'Carta bar masuk dan keluar' });
    const cDonut = h('canvas', { role: 'img', 'aria-label': 'Carta doughnut kutipan mengikut tabung' });
    kosongkan(isi).append(tapis,
      h('div', { class: 'kad-ringkas' },
        kadJum('Jumlah masuk', d.masuk, 'masuk', tempoh), kadJum('Jumlah keluar', d.keluar, 'keluar', tempoh),
        kadJum('Lebihan / (kurang)', d.bersih, d.bersih >= 0 ? 'masuk' : 'keluar', tempoh), kadJum('Baki semasa', d.baki, '', 'keseluruhan, semua tahun')),
      h('div', { class: 'grid2' },
        h('div', { class: 'kad' }, h('h3', null, q.tahun === 'semua' ? 'Masuk dan keluar mengikut tahun' : `Masuk dan keluar mengikut bulan, ${q.tahun}`), h('div', { class: 'carta-bungkus' }, cBar)),
        h('div', { class: 'kad' }, h('h3', null, `Kutipan mengikut tabung (${tempoh})`), h('div', { class: 'carta-bungkus doughnut' }, cDonut))),
      jadualTabung(d));
    await muatChart();
    cartaBar?.destroy(); cartaDonut?.destroy();
    cartaBar = new window.Chart(cBar, {
      type: 'bar',
      data: { labels: d.siri.map((x) => x.label), datasets: [{ label: 'Masuk', data: d.siri.map((x) => x.masuk), backgroundColor: '#047857' }, { label: 'Keluar', data: d.siri.map((x) => x.keluar), backgroundColor: '#BE123C' }] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } }, scales: { y: { beginAtZero: true, ticks: { callback: (v) => 'RM ' + v } } } },
    });
    const tb = d.tabung.filter((t) => t.masuk > 0);
    cartaDonut = new window.Chart(cDonut, {
      type: 'doughnut',
      data: { labels: tb.map((t) => t.nama), datasets: [{ data: tb.map((t) => t.masuk), backgroundColor: tb.map((_, i) => WARNA[i % WARNA.length]) }] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } } },
    });
  }
  const ralat = (e) => { kosongkan(isi).append(h('div', { class: 'kotak-ralat' }, e.message)); };
  akar.append(h('h1', null, 'Dashboard'), h('p', { class: 'muted' }, 'Ringkasan kewangan DPPKKN. Jumlah dikira daripada transaksi yang telah disahkan.'), isi);
  await muat().catch(ralat);
  return akar;
}

function kadJum(label, nilai, kelas, nota) {
  return h('div', { class: 'kad' }, h('div', { class: 'label' }, label), h('div', { class: `jumlah ${kelas}` }, fmtRM(nilai)), h('div', { class: 'nota' }, nota));
}
function jadualTabung(d) {
  if (!d.tabung.length) return h('div', { class: 'kad kosong' }, 'Tiada transaksi disahkan bagi tempoh ini.');
  return h('div', { class: 'kad' }, h('h3', null, 'Ringkasan mengikut tabung'),
    h('div', { class: 'bungkus-jadual kad-telefon' }, h('table', { class: 'jadual kad-t' },
      h('thead', null, h('tr', null, h('th', null, 'Tabung'), h('th', { class: 'rm' }, 'Masuk'), h('th', { class: 'rm' }, 'Keluar'))),
      h('tbody', null, d.tabung.map((t) => h('tr', null, h('td', { 'data-label': 'Tabung' }, t.nama), h('td', { class: 'rm', 'data-label': 'Masuk' }, fmtRM(t.masuk)), h('td', { class: 'rm', 'data-label': 'Keluar' }, fmtRM(t.keluar))))))));
}
