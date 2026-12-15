// Kiraan agregat daripada TRANSAKSI (hanya status SAH). Semua dalam sen.
import { rmDariSen } from './util.js';

export const senTxn = (r) => Math.round((r.amaun || 0) * 100);

export function totalTabung(txn) {
  const m = new Map();
  for (const r of txn) {
    if (r.status !== 'SAH') continue;
    let o = m.get(r.tabung_id);
    if (!o) { o = { masuk: 0, keluar: 0 }; m.set(r.tabung_id, o); }
    if (r.jenis === 'MASUK') o.masuk += senTxn(r); else if (r.jenis === 'KELUAR') o.keluar += senTxn(r);
  }
  return m;
}

const BULAN = ['Jan', 'Feb', 'Mac', 'Apr', 'Mei', 'Jun', 'Jul', 'Ogo', 'Sep', 'Okt', 'Nov', 'Dis'];
export const NAMA_BULAN = BULAN;

export function ringkasan(txn, tabung, { tahun, bulan }) {
  const tahunSet = new Set();
  let masukAll = 0, keluarAll = 0;
  let masuk = 0, keluar = 0;
  const siri = new Map();
  const tb = new Map();
  const semua = tahun === 'semua';
  for (const r of txn) {
    if (r.status !== 'SAH') continue;
    const y = r.tarikh.slice(0, 4);
    const m = r.tarikh.slice(5, 7);
    tahunSet.add(y);
    const a = senTxn(r);
    const msk = r.jenis === 'MASUK';
    if (msk) masukAll += a; else keluarAll += a;
    if (!semua && y !== tahun) continue;
    // siri carta (tidak ditapis bulan)
    const label = semua ? y : m;
    let s = siri.get(label);
    if (!s) { s = { masuk: 0, keluar: 0 }; siri.set(label, s); }
    if (msk) s.masuk += a; else s.keluar += a;
    if (bulan && m !== bulan) continue;
    if (msk) masuk += a; else keluar += a;
    let t = tb.get(r.tabung_id);
    if (!t) { t = { masuk: 0, keluar: 0 }; tb.set(r.tabung_id, t); }
    if (msk) t.masuk += a; else t.keluar += a;
  }
  const namaTb = new Map(tabung.map((t) => [t.tabung_id, t.nama]));
  let labels;
  if (semua) labels = [...siri.keys()].sort();
  else labels = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'));
  return {
    tahun, bulan: bulan || '',
    tahun_senarai: [...tahunSet].sort().reverse(),
    masuk: rmDariSen(masuk), keluar: rmDariSen(keluar), bersih: rmDariSen(masuk - keluar),
    baki: rmDariSen(masukAll - keluarAll),
    siri: labels.map((l) => ({
      label: semua ? l : BULAN[Number(l) - 1],
      masuk: rmDariSen(siri.get(l)?.masuk || 0), keluar: rmDariSen(siri.get(l)?.keluar || 0),
    })),
    tabung: [...tb.entries()]
      .map(([id, v]) => ({ nama: namaTb.get(id) || '(tabung dipadam)', masuk: rmDariSen(v.masuk), keluar: rmDariSen(v.keluar) }))
      .sort((a, b) => b.masuk - a.masuk),
  };
}
