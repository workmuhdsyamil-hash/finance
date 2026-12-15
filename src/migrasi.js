// F-13 Migrasi data lama (BSD seksyen 7). Setiap langkah: PRATONTON dahulu, baru TULIS.
// Struktur tab lama tidak dikunci: parser guna pengesanan automatik + parameter yang boleh dilaras
// dalam skrin. Sentiasa semak pratonton dan jumlah dengan bendahari sebelum tulis.
import { Ralat, uuid, teks, pilih, idSah, rmDariSen, tempohSah, hariDalamBulan, normNama, hariIni } from './util.js';
import { indeks } from './store.js';
import { NAMA_TAB } from './schema.js';

// ---------------------------------------------------------------- utiliti sel
const BULAN = {
  jan: 1, januari: 1, january: 1, feb: 2, februari: 2, february: 2, mac: 3, mar: 3, march: 3, apr: 4, april: 4,
  mei: 5, may: 5, jun: 6, june: 6, jul: 7, julai: 7, july: 7, ogo: 8, ogos: 8, aug: 8, august: 8,
  sep: 9, sept: 9, september: 9, okt: 10, oct: 10, oktober: 10, october: 10, nov: 11, november: 11,
  dis: 12, dec: 12, disember: 12, december: 12,
};
const kosong = (v) => v === undefined || v === null || String(v).trim() === '';
export const teksSel = (v) => (kosong(v) ? '' : String(v).trim());

export function nombor(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : NaN;
  if (kosong(v)) return NaN;
  let s = String(v).trim().toLowerCase().replace(/^rm\s*/, '').replace(/\s+/g, '');
  if (s === '-' || s === '–') return 0;
  let neg = false;
  if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
  s = s.replace(/,/g, '');
  if (!/^-?\d+(\.\d+)?$/.test(s)) return NaN;
  const n = Number(s);
  return neg ? -n : n;
}
const senDariSel = (v) => { const n = nombor(v); return Number.isFinite(n) ? Math.round(n * 100) : NaN; };

const serialKeTarikh = (n) => new Date(Math.round((n - 25569) * 86400000)).toISOString().slice(0, 10);
const adaSerial = (v) => typeof v === 'number' && Number.isInteger(v) && v >= 40000 && v <= 60000;

// Pulangkan {y, m} (y boleh null) atau null
export function bulanDariSel(v) {
  if (kosong(v)) return null;
  if (typeof v === 'number') {
    if (!adaSerial(v)) return null;
    const t = serialKeTarikh(v);
    return { y: Number(t.slice(0, 4)), m: Number(t.slice(5, 7)) };
  }
  const s = String(v).trim().toLowerCase().replace(/[’'`]/g, ' ').replace(/\s+/g, ' ');
  let m;
  if ((m = s.match(/^(20\d\d)[-\/.](\d{1,2})(?:[-\/.]\d{1,2})?$/)) && +m[2] >= 1 && +m[2] <= 12) return { y: +m[1], m: +m[2] };
  if ((m = s.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{2}|\d{4})$/)) && +m[2] >= 1 && +m[2] <= 12) return { y: +m[3] < 100 ? 2000 + +m[3] : +m[3], m: +m[2] };
  if ((m = s.match(/^(\d{1,2})[-\/.](20\d\d)$/)) && +m[1] >= 1 && +m[1] <= 12) return { y: +m[2], m: +m[1] };
  if ((m = s.match(/^(?:\d{1,2}\s+)?([a-z]+)[\s\-\/.]*(\d{2}|\d{4})?$/)) && BULAN[m[1]]) {
    return { y: m[2] ? (m[2].length === 2 ? 2000 + +m[2] : +m[2]) : null, m: BULAN[m[1]] };
  }
  return null;
}
const tahunDariSel = (v) => {
  const m = String(v ?? '').trim().match(/^(?:tahun\s*)?(20\d\d)$/i);
  return m ? +m[1] : null;
};
const tempohStr = (y, m) => `${y}-${String(m).padStart(2, '0')}`;
const JUMLAH_RE = /^(jumlah|jum\b|total|baki|sub\s?total|jumlah\s)/i;

// ---------------------------------------------------------------- baca tab lama
async function bacaTabLama(c, judul) {
  judul = teks(judul, { nama: 'Nama tab', wajib: true, max: 120 });
  if (NAMA_TAB.includes(judul)) throw new Ralat(400, 'Tab sistem tidak boleh dijadikan sumber migrasi');
  const meta = await c.store.meta(true);
  if (!meta.some((m) => m.title === judul)) throw new Ralat(404, `Tab "${judul}" tiada dalam Sheet`);
  const v = (await c.store.s.batchGet([judul]))[judul];
  return v;
}
const atas = (v) => v.slice(0, 8).map((r) => r.slice(0, 10).map((x) => String(x ?? '').slice(0, 30)));

async function semakMigrasiTamat(c) {
  const { TETAPAN } = await c.store.tabs(['TETAPAN'], { fresh: true });
  if (TETAPAN.find((t) => t.kunci === 'migrasi_selesai')?.nilai === 'Y') {
    throw new Ralat(409, 'Migrasi sudah ditandakan SELESAI. Tukar semula kepada "belum selesai" di skrin Sistem jika perlu import lagi.');
  }
}

// Tahun lalai: parameter > dalam nama tab > tahun semasa
function tahunLalai(b, judul) {
  if (b.tahun_lalai) { const y = Number(b.tahun_lalai); if (!Number.isInteger(y) || y < 2000 || y > 2100) throw new Ralat(400, 'Tahun lalai tidak sah'); return y; }
  const m = String(judul).match(/20\d\d/);
  return m ? +m[0] : +hariIni().slice(0, 4);
}

// ---------------------------------------------------------------- pecah satu "blok" lajur kepada transaksi
function parseBlok(cells, konteks) {
  let bln = null, amaunSen = null;
  const teksBhg = [];
  let tahunSaja = null;
  for (const v of cells) {
    if (kosong(v)) continue;
    const b = bulanDariSel(v);
    if (b && !bln && (typeof v !== 'number' || true)) { bln = b; continue; }
    const ty = tahunDariSel(v);
    if (ty && cells.filter((x) => !kosong(x)).length === 1) { tahunSaja = ty; continue; }
    const n = senDariSel(v);
    if (Number.isFinite(n) && !(typeof v === 'string' && /[a-z]/i.test(v.replace(/^rm/i, '')))) { amaunSen = n; continue; }
    teksBhg.push(String(v).trim());
  }
  return { bln, amaunSen, teks: teksBhg.join(' - '), tahunSaja };
}

// ---------------------------------------------------------------- 1. KEWANGAN (A-D masuk, E-H keluar) & mod senarai
function janaSenarai(v, { tahun, bloks, tabungId, label }) {
  const baris = [], langkau = [];
  const konteks = {};
  let thn = tahun;
  v.forEach((row, i) => {
    const rno = i + 1;
    // baris tahun sahaja (contoh "2026") tetapkan konteks tahun
    const tidakKosong = row.filter((x) => !kosong(x));
    if (tidakKosong.length === 1 && tahunDariSel(tidakKosong[0])) { thn = tahunDariSel(tidakKosong[0]); return; }
    for (const bl of bloks) {
      const cells = row.slice(bl.c0, bl.c1 + 1);
      if (!cells.some((x) => !kosong(x))) continue;
      const p = parseBlok(cells);
      const kunciK = bl.jenis;
      if (p.bln) konteks[kunciK] = p.bln;
      if (p.amaunSen === null || p.amaunSen === 0 || Number.isNaN(p.amaunSen)) continue; // tajuk / baris kosong / 0 diabaikan
      if (JUMLAH_RE.test(p.teks)) continue;
      if (p.amaunSen < 0) { langkau.push({ kod: `${rno}:${bl.kod}`, r: rno, sebab: 'amaun negatif', teks: cells.join(' | ').slice(0, 120) }); continue; }
      const b = p.bln || konteks[kunciK];
      if (!b) { langkau.push({ kod: `${rno}:${bl.kod}`, r: rno, sebab: 'tarikh/bulan tiada', teks: cells.join(' | ').slice(0, 120) }); continue; }
      const y = b.y || thn;
      baris.push({
        kod: `${rno}:${bl.kod}`, r: rno, jenis: bl.jenis, tarikh: `${tempohStr(y, b.m)}-01`, butiran: (p.teks || label).slice(0, 190), amaunSen: p.amaunSen,
        tabung_id: tabungId, ahli_id: '',
      });
    }
  });
  return { baris, langkau };
}

// ---------------------------------------------------------------- mod lebar (ahli x bulan), Infaq / Kuliah / Jaulah
function imbasLebar(v, tahun) {
  const seksyen = [];
  let thn = tahun, semasa = null;
  v.forEach((row, i) => {
    const bulan = [];
    row.forEach((x, c) => {
      if (c === 0) return;
      const b = bulanDariSel(x);
      if (b) bulan.push({ c, y: b.y, m: b.m });
    });
    const tidakKosong = row.filter((x) => !kosong(x));
    if (bulan.length >= 3) {
      // pengepala bulan
      let yr = thn;
      semasa = { r: i, kolum: bulan.map((b) => ({ c: b.c, tempoh: tempohStr(b.y || yr, b.m) })), baris: [] };
      // jika tiada tahun dalam sel dan bulan jatuh (Dis -> Jan), tahun naik
      let prev = 0;
      for (const k of semasa.kolum) {
        const m = Number(k.tempoh.slice(5));
        const sel = bulan.find((b) => b.c === k.c);
        if (!sel.y && prev && m < prev) { yr += 1; k.tempoh = tempohStr(yr, m); }
        prev = m;
      }
      seksyen.push(semasa);
      return;
    }
    if (tidakKosong.length === 1 && tahunDariSel(tidakKosong[0])) { thn = tahunDariSel(tidakKosong[0]); return; }
    if (semasa && tidakKosong.length) semasa.baris.push(i);
  });
  return seksyen;
}
function namaBaris(row) {
  for (let c = 0; c < 2; c++) {
    const t = teksSel(row[c]);
    if (t && !Number.isFinite(nombor(t)) && !JUMLAH_RE.test(t) && !/^(nama|bil|no\.?|catatan)$/i.test(t)) return t.slice(0, 100);
  }
  return '';
}

function janaKutipanLebar(v, { tahun, tabungId, label, ahliByNama }) {
  const sek = imbasLebar(v, tahun);
  if (!sek.length) return null;
  const baris = [], langkau = [];
  for (const s of sek) {
    for (const i of s.baris) {
      const nama = namaBaris(v[i]);
      if (!nama) continue;
      for (const k of s.kolum) {
        const x = v[i][k.c];
        if (kosong(x)) continue;
        const n = senDariSel(x);
        if (!Number.isFinite(n)) { langkau.push({ kod: `${i + 1}:${k.c}`, r: i + 1, sebab: 'bukan nombor', teks: `${nama}: ${String(x).slice(0, 40)}` }); continue; }
        if (n <= 0) continue;
        const a = ahliByNama.get(normNama(nama));
        baris.push({
          kod: `${i + 1}:${k.c}`, r: i + 1, jenis: 'MASUK', tarikh: `${k.tempoh}-01`, butiran: `${label} - ${nama} (${k.tempoh})`.slice(0, 190),
          amaunSen: n, tabung_id: tabungId, ahli_id: a?.ahli_id || '',
        });
      }
    }
  }
  return { baris, langkau };
}

// ---------------------------------------------------------------- penulisan transaksi (kewangan/infaq/kuliah)
async function migrasiTransaksi(c, jenisSumber) {
  const b = await c.badan(1024 * 1024);
  const pratonton = b.pratonton !== false;
  if (!pratonton) await semakMigrasiTamat(c);
  const v = await bacaTabLama(c, b.tab);
  const tahun = tahunLalai(b, b.tab);
  const T = await c.store.tabs(['TABUNG', 'AHLI', 'TRANSAKSI'], { fresh: true });
  const namaTabung = { kewangan: 'am', infaq: 'infaq', kuliah: 'kuliah' }[jenisSumber];
  const tb = b.tabung_id ? indeks(T.TABUNG, 'tabung_id').get(idSah(b.tabung_id, 'Tabung')) : T.TABUNG.find((t) => t.nama.toLowerCase() === namaTabung);
  if (!tb) throw new Ralat(400, `Tabung ${namaTabung} tidak ditemui. Pilih tabung.`);
  const label = { kewangan: 'Migrasi', infaq: 'Infaq', kuliah: 'Kuliah' }[jenisSumber];
  const ahliByNama = new Map(T.AHLI.map((a) => [normNama(a.nama), a]));

  let hasil = null, mod = 'senarai';
  if (jenisSumber !== 'kewangan') { hasil = janaKutipanLebar(v, { tahun, tabungId: tb.tabung_id, label, ahliByNama }); if (hasil) mod = 'lebar'; }
  if (!hasil) {
    const bloks = jenisSumber === 'kewangan'
      ? [{ jenis: 'MASUK', c0: 0, c1: 3, kod: 'M' }, { jenis: 'KELUAR', c0: 4, c1: 7, kod: 'K' }]
      : [{ jenis: 'MASUK', c0: 0, c1: Math.max(3, Math.min(9, Math.max(0, ...v.slice(0, 50).map((r) => r.length)) - 1)), kod: 'M' }];
    hasil = janaSenarai(v, { tahun, bloks, tabungId: tb.tabung_id, label });
  }

  // Tapis ikut baris dikecualikan bendahari
  const kecuali = new Set(Array.isArray(b.kecuali) ? b.kecuali.map(String) : []);
  const dipilih = hasil.baris.filter((x) => !kecuali.has(x.kod));

  // Elak import dua kali: padan dengan rekod MIGRASI sedia ada (multiset)
  const ada = new Map();
  for (const t of T.TRANSAKSI) {
    if (t.direkod_oleh !== 'MIGRASI' || t.status !== 'SAH') continue;
    const k = `${t.tarikh}|${t.jenis}|${t.tabung_id}|${Math.round(t.amaun * 100)}|${t.butiran}`;
    ada.set(k, (ada.get(k) || 0) + 1);
  }
  const baru = [];
  let sudahAda = 0;
  for (const x of dipilih) {
    const k = `${x.tarikh}|${x.jenis}|${x.tabung_id}|${x.amaunSen}|${x.butiran}`;
    if ((ada.get(k) || 0) > 0) { ada.set(k, ada.get(k) - 1); sudahAda++; x.sudah_ada = true; } else baru.push(x);
  }
  const jum = (arr, j) => arr.filter((x) => x.jenis === j).reduce((s, x) => s + x.amaunSen, 0);
  const jumlah = {
    masuk: rmDariSen(jum(dipilih, 'MASUK')), keluar: rmDariSen(jum(dipilih, 'KELUAR')),
    bil_masuk: dipilih.filter((x) => x.jenis === 'MASUK').length, bil_keluar: dipilih.filter((x) => x.jenis === 'KELUAR').length,
    baru_masuk: rmDariSen(jum(baru, 'MASUK')), baru_keluar: rmDariSen(jum(baru, 'KELUAR')), sudah_ada: sudahAda,
  };
  jumlah.baki = rmDariSen(Math.round(jumlah.masuk * 100) - Math.round(jumlah.keluar * 100));

  if (pratonton) {
    return {
      pratonton: true, mod, tabung: tb.nama, tahun_lalai: tahun, jumlah, mentah_atas: atas(v),
      baris: hasil.baris.slice(0, 3000).map((x) => ({ kod: x.kod, r: x.r, jenis: x.jenis, tarikh: x.tarikh, butiran: x.butiran, amaun: rmDariSen(x.amaunSen), ahli: !!x.ahli_id, dikecualikan: kecuali.has(x.kod), sudah_ada: !!x.sudah_ada })),
      lebih: hasil.baris.length > 3000,
      dilangkau: hasil.langkau.slice(0, 200),
    };
  }

  // Semakan jumlah dengan angka bendahari (wajib)
  const dari = (k) => {
    if (b[k] === undefined || b[k] === '' || b[k] === null) throw new Ralat(400, 'Masukkan angka jumlah masuk dan keluar yang bendahari sahkan (isi 0 jika tiada)');
    const n = Number(String(b[k]).replace(/,/g, ''));
    if (!Number.isFinite(n) || n < 0) throw new Ralat(400, 'Angka jangkaan tidak sah');
    return Math.round(n * 100);
  };
  const jM = dari('jangka_masuk'), jK = dari('jangka_keluar');
  const dM = Math.round(jumlah.masuk * 100), dK = Math.round(jumlah.keluar * 100);
  if (jM !== dM || jK !== dK) {
    throw new Ralat(409, `Jumlah tidak sepadan. Dikira: masuk RM${jumlah.masuk.toFixed(2)}, keluar RM${jumlah.keluar.toFixed(2)}. Angka bendahari: masuk RM${rmDariSen(jM).toFixed(2)}, keluar RM${rmDariSen(jK).toFixed(2)}. Semak baris dikecualikan atau parameter, kemudian cuba lagi.`,
      { dikira: { masuk: jumlah.masuk, keluar: jumlah.keluar }, bendahari: { masuk: rmDariSen(jM), keluar: rmDariSen(jK) } });
  }
  if (!baru.length) return { pratonton: false, ditulis: 0, jumlah, mesej: 'Semua baris sudah pernah diimport. Tiada apa-apa ditulis.' };

  const tx = c.tx();
  const rows = baru.map((x) => ({
    txn_id: uuid(), tarikh: x.tarikh, jenis: x.jenis, tabung_id: x.tabung_id, ahli_id: x.ahli_id, permohonan_id: '', bayaran_id: '', yuran_id: '',
    butiran: x.butiran, amaun: rmDariSen(x.amaunSen), kaedah: 'LAIN', status: 'SAH', sebab_void: '', direkod_oleh: 'MIGRASI', direkod_pada: c.sekarang,
  }));
  tx.ins('TRANSAKSI', ...rows);
  tx.audit('migrasi_transaksi', 'TRANSAKSI', '', { sumber: jenisSumber, tab: b.tab, bilangan: rows.length, masuk: jumlah.baru_masuk, keluar: jumlah.baru_keluar });
  await tx.commit();
  return { pratonton: false, ditulis: rows.length, jumlah };
}

// ---------------------------------------------------------------- 2. JAULAH (warna cell)
function hijau(bg) {
  if (!bg) return false;
  const r = bg.red || 0, g = bg.green || 0, bl = bg.blue || 0;
  const mx = Math.max(r, g, bl), mn = Math.min(r, g, bl);
  if (mx - mn < 0.05 * Math.max(mx, 0.01) || mx === 0) return false; // putih / kelabu / hitam
  const s = (mx - mn) / mx;
  if (s < 0.06) return false;
  let h;
  if (mx === g) h = 60 * (2 + (bl - r) / (mx - mn));
  else if (mx === r) h = 60 * (((g - bl) / (mx - mn)) % 6);
  else h = 60 * (4 + (r - g) / (mx - mn));
  if (h < 0) h += 360;
  return h >= 70 && h <= 170;
}
function statusSelJaulah(v, bg) {
  const t = teksSel(v).toLowerCase();
  if (t && /kecuali|exempt|n\/a|tiada\s*yuran/.test(t)) return 'DIKECUALIKAN';
  if (hijau(bg)) return 'SUDAH';
  if (t && /belum|tunggak|x$/.test(t) && !/sudah/.test(t)) return 'BELUM';
  if (t && /sudah|bayar|paid|lunas|✓|✔|^ok$/.test(t)) return 'SUDAH';
  const n = nombor(v);
  if (Number.isFinite(n) && n > 0) return 'SUDAH';
  return 'BELUM';
}

async function migrasiJaulah(c) {
  const b = await c.badan(1024 * 1024);
  const pratonton = b.pratonton !== false;
  if (!pratonton) await semakMigrasiTamat(c);
  const judul = teks(b.tab, { nama: 'Nama tab', wajib: true, max: 120 });
  const v = await bacaTabLama(c, judul);
  const tahun = tahunLalai(b, judul);
  const kadar = rmDariSen(Math.round(Number(b.kadar) * 100));
  if (!Number.isFinite(Number(b.kadar)) || Number(b.kadar) <= 0) throw new Ralat(400, 'Isi kadar yuran Jaulah (RM sebulan)');
  const hari = Number(b.hari_akhir ?? 15);
  if (!Number.isInteger(hari) || hari < 1 || hari > 31) throw new Ralat(400, 'Hari tarikh akhir mesti 1 hingga 31');

  const sek = imbasLebar(v, tahun);
  if (!sek.length) throw new Ralat(422, 'Tidak jumpa baris pengepala bulan (sekurang-kurangnya 3 bulan). Semak nama tab dan "Tahun lalai". Lihat sampel tab di bawah.', { mentah_atas: atas(v) });

  // warna cell
  let grid = null, warnaTerbaca = false;
  try {
    const bilBaris = Math.min(v.length + 2, 1500);
    grid = await c.store.s.gridData(judul, `A1:AZ${bilBaris}`);
    warnaTerbaca = true;
  } catch (e) { console.error('gridData gagal', e.message); }
  const warna = (r, col) => grid?.rowData?.[r]?.values?.[col]?.effectiveFormat?.backgroundColor;

  const T = await c.store.tabs(['TABUNG', 'AHLI', 'YURAN_ITEM', 'YURAN'], { fresh: true });
  const tb = b.tabung_id ? indeks(T.TABUNG, 'tabung_id').get(idSah(b.tabung_id, 'Tabung')) : T.TABUNG.find((t) => t.nama.toLowerCase() === 'jaulah');
  if (!tb || tb.jenis !== 'YURAN') throw new Ralat(400, 'Tabung Jaulah (jenis YURAN) tidak ditemui');

  const ahliAda = new Map(T.AHLI.map((a) => [normNama(a.nama), a]));
  const tempohSemua = new Map(); // tempoh -> {sudah, belum, kecuali}
  const senarai = []; // {nama, sel:[{tempoh,status}]}
  const dilihat = new Set();
  for (const s of sek) {
    for (const i of s.baris) {
      const nama = namaBaris(v[i]);
      if (!nama) continue;
      const nn = normNama(nama);
      if (dilihat.has(nn)) continue; // nama sama dalam seksyen lain: gunakan kali pertama
      dilihat.add(nn);
      const sel = s.kolum.map((k) => ({ tempoh: k.tempoh, status: statusSelJaulah(v[i][k.c], warna(i, k.c)) }));
      senarai.push({ nama, r: i + 1, sel });
    }
  }
  // gabung nama yang muncul dalam beberapa seksyen (tahun berlainan)
  const gabung = new Map();
  for (const s of sek) {
    for (const i of s.baris) {
      const nama = namaBaris(v[i]); if (!nama) continue;
      const nn = normNama(nama);
      const o = gabung.get(nn) || { nama, r: i + 1, sel: new Map() };
      for (const k of s.kolum) {
        const st = statusSelJaulah(v[i][k.c], warna(i, k.c));
        if (!o.sel.has(k.tempoh)) o.sel.set(k.tempoh, st);
      }
      gabung.set(nn, o);
    }
  }
  const semuaAhli = [...gabung.values()];
  for (const a of semuaAhli) for (const [t, st] of a.sel) {
    const o = tempohSemua.get(t) || { SUDAH: 0, BELUM: 0, DIKECUALIKAN: 0 };
    o[st]++; tempohSemua.set(t, o);
  }
  const tempohSenarai = [...tempohSemua.keys()].sort();
  for (const t of tempohSenarai) tempohSah(t);
  if (tempohSenarai.length > 60) throw new Ralat(400, 'Terlalu banyak bulan dikesan (>60). Semak tab.');

  const itemAda = new Map(T.YURAN_ITEM.filter((i) => i.tabung_id === tb.tabung_id).map((i) => [i.tempoh, i]));
  const yuranAda = new Set(T.YURAN.map((y) => `${y.item_id}|${y.ahli_id}`));
  const ahliBaru = [], itemBaru = [], yuranBaru = [];
  for (const t of tempohSenarai) {
    if (!itemAda.has(t)) {
      const it = { item_id: uuid(), tabung_id: tb.tabung_id, nama: `${tb.nama} ${t}`, tempoh: t, amaun: kadar, tarikh_akhir: `${t}-${String(Math.min(hari, hariDalamBulan(t))).padStart(2, '0')}`, aktif: 'Y' };
      itemBaru.push(it); itemAda.set(t, it);
    }
  }
  for (const a of semuaAhli) {
    let rekod = ahliAda.get(normNama(a.nama));
    if (!rekod) {
      rekod = { ahli_id: uuid(), nama: a.nama, email: '', telefon: '', role: 'AHLI', status: 'BELUM_DAFTAR', consent_pada: '', dicipta_pada: c.sekarang };
      ahliBaru.push(rekod); ahliAda.set(normNama(a.nama), rekod);
    }
    for (const [t, st] of a.sel) {
      const it = itemAda.get(t);
      if (yuranAda.has(`${it.item_id}|${rekod.ahli_id}`)) continue;
      yuranBaru.push({ yuran_id: uuid(), item_id: it.item_id, ahli_id: rekod.ahli_id, amaun: it.amaun, status: st, bayaran_id: '', txn_id: '', asal: 'MIGRASI', dikemaskini_pada: c.sekarang });
    }
  }
  if (yuranBaru.length > 10000) throw new Ralat(400, `Terlalu banyak baris yuran (${yuranBaru.length})`);
  const sudahBil = yuranBaru.filter((y) => y.status === 'SUDAH').length;
  const ringkas = {
    ahli_dikesan: semuaAhli.length, ahli_baru: ahliBaru.length, item_baru: itemBaru.length, yuran_baru: yuranBaru.length,
    sudah: sudahBil, belum: yuranBaru.filter((y) => y.status === 'BELUM').length, dikecualikan: yuranBaru.filter((y) => y.status === 'DIKECUALIKAN').length,
    kadar, bulan: tempohSenarai.length, warna_terbaca: warnaTerbaca,
    warna_hijau_dikesan: grid ? semuaAhli.reduce((s, a) => s + [...a.sel.values()].filter((x) => x === 'SUDAH').length, 0) : 0,
  };
  if (pratonton) {
    return {
      pratonton: true, tahun_lalai: tahun, ringkas,
      mengikut_bulan: tempohSenarai.map((t) => ({ tempoh: t, ...tempohSemua.get(t) })),
      contoh: semuaAhli.slice(0, 300).map((a) => ({ nama: a.nama, baru: !T.AHLI.some((x) => normNama(x.nama) === normNama(a.nama)), kod: tempohSenarai.map((t) => ({ SUDAH: 'S', BELUM: '.', DIKECUALIKAN: 'K' }[a.sel.get(t)] || ' ')).join('') })),
      mentah_atas: atas(v),
    };
  }
  if (b.jangka_sudah !== undefined && b.jangka_sudah !== '' && Number(b.jangka_sudah) !== sudahBil) {
    throw new Ralat(409, `Bilangan SUDAH dikira ${sudahBil}, tetapi angka bendahari ${b.jangka_sudah}. Semak warna/teks dalam Sheet atau tab yang dipilih.`);
  }
  if (!yuranBaru.length && !ahliBaru.length && !itemBaru.length) return { pratonton: false, ditulis: 0, ringkas, mesej: 'Semua sudah pernah diimport.' };
  const tx = c.tx();
  tx.ins('AHLI', ...ahliBaru);
  tx.ins('YURAN_ITEM', ...itemBaru);
  tx.ins('YURAN', ...yuranBaru);
  tx.audit('migrasi_jaulah', 'YURAN', '', { tab: judul, ...ringkas });
  await tx.commit();
  return { pratonton: false, ditulis: yuranBaru.length, ringkas };
}

// ---------------------------------------------------------------- 3. GLC & NGO
const STATUS_TEKS = [
  [/tolak|reject|gagal|tak lulus/, 'DITOLAK'], [/terima|received|masuk akaun/, 'DITERIMA'], [/lulus|approve|berjaya/, 'LULUS'],
  [/follow|susul|tunggu|pending/, 'FOLLOW_UP'], [/hantar|submit|sent|mohon/, 'DIHANTAR'],
];
function tafsirSelGlc(v) {
  const t = teksSel(v);
  if (!t) return null;
  const n = nombor(v);
  const ada = { status: 'DIHANTAR', amaun: null, catatan: '' };
  if (Number.isFinite(n)) { ada.amaun = Math.round(n * 100); return ada; }
  const lc = t.toLowerCase();
  for (const [re, st] of STATUS_TEKS) if (re.test(lc)) { ada.status = st; break; }
  const m = t.match(/rm\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?/i);
  if (m) ada.amaun = Math.round(Number(m[1].replace(/,/g, '') + (m[2] ? '.' + m[2] : '')) * 100);
  ada.catatan = t.slice(0, 480);
  return ada;
}

async function migrasiGlc(c) {
  const b = await c.badan(1024 * 1024);
  const pratonton = b.pratonton !== false;
  if (!pratonton) await semakMigrasiTamat(c);
  const judul = teks(b.tab, { nama: 'Nama tab', wajib: true, max: 120 });
  const v = await bacaTabLama(c, judul);
  const tahun = tahunLalai(b, judul);
  const hdr = Number(b.baris_header ?? 2), mula = Number(b.lajur_glc_mula ?? 3) - 1;
  if (!Number.isInteger(hdr) || hdr < 1 || hdr > 5 || !Number.isInteger(mula) || mula < 1 || mula > 20) throw new Ralat(400, 'Parameter baris header / lajur GLC tidak sah');

  const T = await c.store.tabs(['GLC', 'NGO', 'PERMOHONAN'], { fresh: true });
  const lebar = Math.max(0, ...v.slice(0, 200).map((r) => r.length));
  const glcKol = [];
  for (let col = mula; col < lebar; col++) {
    let nama = '';
    for (let r = hdr - 1; r >= 0; r--) { const t = teksSel(v[r]?.[col]); if (t) { nama = t; break; } }
    if (nama) glcKol.push({ col, nama: nama.slice(0, 120) });
  }
  if (!glcKol.length) throw new Ralat(422, 'Tiada nama GLC dikesan pada baris header. Semak "Bilangan baris header" dan "Lajur GLC bermula".', { mentah_atas: atas(v) });
  // lajur nama NGO: A atau B, mana lebih banyak teks bukan nombor
  const kiraTeks = [0, 0];
  for (const r of v.slice(hdr)) for (let k = 0; k < Math.min(2, mula); k++) { const t = teksSel(r[k]); if (t && !Number.isFinite(nombor(t))) kiraTeks[k]++; }
  const kolNgo = b.lajur_ngo ? Number(b.lajur_ngo) - 1 : (kiraTeks[1] > kiraTeks[0] ? 1 : 0);

  const kecuali = new Set(Array.isArray(b.kecuali) ? b.kecuali.map(String) : []);
  const ngoAda = new Map(T.NGO.map((n) => [normNama(n.nama), n]));
  const glcAda = new Map(T.GLC.map((g) => [normNama(g.nama), g]));
  const permAda = new Set(T.PERMOHONAN.map((p) => `${p.ngo_id}|${p.glc_id}|${p.tahun}`));
  const ngoBaru = [], glcBaru = [], permBaru = [], senaraiPratonton = [];
  for (let r = hdr; r < v.length; r++) {
    const nama = teksSel(v[r]?.[kolNgo]);
    if (!nama || Number.isFinite(nombor(nama)) || JUMLAH_RE.test(nama)) continue;
    for (const g of glcKol) {
      const ts = tafsirSelGlc(v[r]?.[g.col]);
      if (!ts) continue;
      const kod = `${r + 1}:${g.col}`;
      const dk = kecuali.has(kod);
      let ngo = ngoAda.get(normNama(nama)), glc = glcAda.get(normNama(g.nama));
      const sudah = !!(ngo && glc && permAda.has(`${ngo.ngo_id}|${glc.glc_id}|${tahun}`));
      senaraiPratonton.push({ kod, r: r + 1, ngo: nama, glc: g.nama, status: ts.status, amaun: ts.amaun === null ? null : rmDariSen(ts.amaun), catatan: ts.catatan, dikecualikan: dk, sudah_ada: sudah });
      if (dk || sudah) continue;
      if (!pratonton || true) {
        if (!ngo) { ngo = { ngo_id: uuid(), nama: nama.slice(0, 120), pegawai: '', telefon: '' }; ngoBaru.push(ngo); ngoAda.set(normNama(nama), ngo); }
        if (!glc) { glc = { glc_id: uuid(), nama: g.nama, pegawai: '', telefon: '', email: '', catatan: '' }; glcBaru.push(glc); glcAda.set(normNama(g.nama), glc); }
        permAda.add(`${ngo.ngo_id}|${glc.glc_id}|${tahun}`);
        const lulus = (ts.status === 'LULUS' || ts.status === 'DITERIMA') && ts.amaun !== null;
        permBaru.push({
          permohonan_id: uuid(), ngo_id: ngo.ngo_id, glc_id: glc.glc_id, tahun: String(tahun), tujuan: '', amaun_dipohon: ts.amaun === null ? null : rmDariSen(ts.amaun),
          status: ts.status, amaun_lulus: lulus ? rmDariSen(ts.amaun) : null, tarikh_hantar: '', tarikh_follow_up: '', pic_ahli_id: '', catatan: ts.catatan,
        });
      }
    }
  }
  const ringkas = { glc_dikesan: glcKol.length, glc_baru: glcBaru.length, ngo_baru: ngoBaru.length, permohonan_baru: permBaru.length, permohonan_sudah_ada: senaraiPratonton.filter((x) => x.sudah_ada).length };
  if (pratonton) return { pratonton: true, tahun_lalai: tahun, ringkas, glc_nama: glcKol.map((g) => g.nama), baris: senaraiPratonton.slice(0, 2000), mentah_atas: atas(v) };
  if (b.jangka_permohonan !== undefined && b.jangka_permohonan !== '' && Number(b.jangka_permohonan) !== permBaru.length + ringkas.permohonan_sudah_ada) {
    throw new Ralat(409, `Bilangan permohonan dikira ${permBaru.length + ringkas.permohonan_sudah_ada}, angka anda ${b.jangka_permohonan}. Semak baris dikecualikan.`);
  }
  if (!permBaru.length && !ngoBaru.length && !glcBaru.length) return { pratonton: false, ditulis: 0, ringkas, mesej: 'Semua sudah pernah diimport.' };
  const tx = c.tx();
  tx.ins('GLC', ...glcBaru); tx.ins('NGO', ...ngoBaru); tx.ins('PERMOHONAN', ...permBaru);
  tx.audit('migrasi_glc', 'PERMOHONAN', '', { tab: judul, ...ringkas });
  await tx.commit();
  return { pratonton: false, ditulis: permBaru.length, ringkas };
}

// ---------------------------------------------------------------- laluan
async function senaraiTab(c) {
  const meta = await c.store.meta(true);
  const tahan = (t) => t.toLowerCase();
  const teka = (re) => meta.find((m) => !NAMA_TAB.includes(m.title) && re.test(tahan(m.title)))?.title || '';
  const { TETAPAN } = await c.store.tabs(['TETAPAN']);
  return {
    tab: meta.map((m) => ({ nama: m.title, sistem: NAMA_TAB.includes(m.title), baris: m.gridProperties?.rowCount || 0 })),
    cadangan: { kewangan: teka(/laporan kewangan/), jaulah: teka(/jaulah/), infaq: teka(/infaq/), kuliah: teka(/kuliah/), glc: teka(/glc/) },
    migrasi_selesai: TETAPAN.find((t) => t.kunci === 'migrasi_selesai')?.nilai === 'Y',
  };
}
async function tandaSelesai(c) {
  const b = await c.badan();
  const nilai = b.selesai === true ? 'Y' : 'N';
  const { TETAPAN } = await c.store.tabs(['TETAPAN'], { fresh: true });
  const baris = TETAPAN.find((t) => t.kunci === 'migrasi_selesai');
  const tx = c.tx();
  if (baris) tx.upd('TETAPAN', baris, { nilai }); else tx.ins('TETAPAN', { kunci: 'migrasi_selesai', nilai });
  tx.audit('tanda_migrasi_selesai', 'TETAPAN', '', { nilai });
  await tx.commit();
  return { ok: true, migrasi_selesai: nilai === 'Y' };
}

export const laluan = [
  { m: 'GET', p: '/api/migrasi/tab', akses: 'super', fn: senaraiTab },
  { m: 'POST', p: '/api/migrasi/selesai', akses: 'super', tulis: true, fn: tandaSelesai },
  { m: 'POST', p: '/api/migrasi/kewangan', akses: 'super', tulis: true, fn: (c) => migrasiTransaksi(c, 'kewangan') },
  { m: 'POST', p: '/api/migrasi/infaq', akses: 'super', tulis: true, fn: (c) => migrasiTransaksi(c, 'infaq') },
  { m: 'POST', p: '/api/migrasi/kuliah', akses: 'super', tulis: true, fn: (c) => migrasiTransaksi(c, 'kuliah') },
  { m: 'POST', p: '/api/migrasi/jaulah', akses: 'super', tulis: true, fn: migrasiJaulah },
  { m: 'POST', p: '/api/migrasi/glc', akses: 'super', tulis: true, fn: migrasiGlc },
];
