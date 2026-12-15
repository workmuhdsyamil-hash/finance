// F-04 lejar, F-10 Infaq & Kuliah
import { Ralat, uuid, teks, pilih, idSah, sen, rmDariSen, tarikhSah, hariIni, senDari } from '../util.js';
import { indeks } from '../store.js';
import { ENUM } from '../schema.js';
import { senTxn, NAMA_BULAN } from '../kira.js';

const PER_HALAMAN = 50;

export function paparTxn(r, { ahli, tabung, permohonan }, penuh) {
  return {
    txn_id: r.txn_id, tarikh: r.tarikh, jenis: r.jenis,
    tabung_id: r.tabung_id, tabung: tabung.get(r.tabung_id)?.nama || '',
    ahli_id: r.ahli_id, ahli: r.ahli_id ? ahli.get(r.ahli_id)?.nama || '' : '',
    permohonan_id: r.permohonan_id, bayaran_id: r.bayaran_id, yuran_id: r.yuran_id,
    butiran: r.butiran, amaun: r.amaun, kaedah: r.kaedah, status: r.status, sebab_void: r.sebab_void,
    direkod_oleh: penuh ? r.direkod_oleh : '', direkod_pada: r.direkod_pada,
  };
}

async function senarai(c) {
  const { TRANSAKSI, TABUNG, AHLI } = await c.store.tabs(['TRANSAKSI', 'TABUNG', 'AHLI']);
  const q = c.query;
  const tahun = /^\d{4}$/.test(q.tahun || '') ? q.tahun : '';
  const bulan = /^(0[1-9]|1[0-2])$/.test(q.bulan || '') ? q.bulan : '';
  const jenis = ENUM.jenisTxn.includes(q.jenis) ? q.jenis : '';
  const status = ENUM.statusTxn.includes(q.status) ? q.status : '';
  const tabungId = q.tabung_id || '';
  const cari = String(q.q || '').toLowerCase().trim().slice(0, 60);
  const ahliIdx = indeks(AHLI, 'ahli_id');
  const tbIdx = indeks(TABUNG, 'tabung_id');
  const ctx = { ahli: ahliIdx, tabung: tbIdx };
  const penuh = c.user.role === 'ADMIN' || c.user.role === 'SUPERADMIN';

  const padan = [];
  let masuk = 0, keluar = 0;
  for (const r of TRANSAKSI) {
    if (tahun && r.tarikh.slice(0, 4) !== tahun) continue;
    if (bulan && r.tarikh.slice(5, 7) !== bulan) continue;
    if (jenis && r.jenis !== jenis) continue;
    if (status && r.status !== status) continue;
    if (tabungId && r.tabung_id !== tabungId) continue;
    if (cari) {
      const h = `${r.butiran} ${ahliIdx.get(r.ahli_id)?.nama || ''}`.toLowerCase();
      if (!h.includes(cari)) continue;
    }
    padan.push(r);
    if (r.status === 'SAH') { if (r.jenis === 'MASUK') masuk += senTxn(r); else keluar += senTxn(r); }
  }
  padan.sort((a, b) => (a.tarikh < b.tarikh ? 1 : a.tarikh > b.tarikh ? -1 : (b.direkod_pada || '').localeCompare(a.direkod_pada || '')));
  const halaman = Math.max(1, parseInt(q.halaman, 10) || 1);
  const mula = (halaman - 1) * PER_HALAMAN;
  return {
    jumlah_baris: padan.length, halaman, per_halaman: PER_HALAMAN,
    masuk: rmDariSen(masuk), keluar: rmDariSen(keluar),
    baris: padan.slice(mula, mula + PER_HALAMAN).map((r) => paparTxn(r, ctx, penuh)),
    tahun_senarai: [...new Set(TRANSAKSI.map((r) => r.tarikh.slice(0, 4)))].sort().reverse(),
  };
}

export function sahkanTarikhTxn(v) {
  const t = tarikhSah(v, 'Tarikh');
  const had = new Date(Date.now() + 8 * 3600e3 + 24 * 3600e3).toISOString().slice(0, 10);
  if (t > had) throw new Ralat(400, 'Tarikh tidak boleh pada masa hadapan');
  return t;
}

async function tambah(c) {
  const b = await c.badan();
  const jenis = pilih(b.jenis, ENUM.jenisTxn, 'Jenis');
  const tarikh = sahkanTarikhTxn(b.tarikh);
  const kaedah = pilih(b.kaedah, ENUM.kaedahTxn, 'Kaedah');
  const butiran = teks(b.butiran, { nama: 'Butiran', wajib: true, max: 200 });
  const tabungId = idSah(b.tabung_id, 'Tabung');
  const { TABUNG, AHLI, PERMOHONAN, YURAN, YURAN_ITEM } = await c.store.tabs(
    ['TABUNG', 'AHLI', 'PERMOHONAN', 'YURAN', 'YURAN_ITEM'], { fresh: true },
  );
  const tb = indeks(TABUNG, 'tabung_id').get(tabungId);
  if (!tb) throw new Ralat(400, 'Tabung tidak ditemui');
  if (tb.aktif !== 'Y') throw new Ralat(400, 'Tabung ini sudah ditutup');
  let ahliId = '';
  if (b.ahli_id) {
    ahliId = idSah(b.ahli_id, 'Ahli');
    if (!indeks(AHLI, 'ahli_id').has(ahliId)) throw new Ralat(400, 'Ahli tidak ditemui');
  }
  let permId = '';
  if (b.permohonan_id) {
    permId = idSah(b.permohonan_id, 'Permohonan');
    if (!indeks(PERMOHONAN, 'permohonan_id').has(permId)) throw new Ralat(400, 'Permohonan tidak ditemui');
  }

  const tx = c.tx();
  const asas = { tarikh, jenis, tabung_id: tabungId, ahli_id: ahliId, permohonan_id: permId, bayaran_id: '', kaedah, status: 'SAH', sebab_void: '', direkod_oleh: c.user.email, direkod_pada: c.sekarang };

  // Bayaran tunai yuran ahli: satu transaksi bagi setiap yuran, yuran jadi SUDAH.
  const yIds = Array.isArray(b.yuran_ids) ? b.yuran_ids.map((x) => idSah(x, 'Yuran')) : [];
  if (yIds.length) {
    if (jenis !== 'MASUK' || !ahliId) throw new Ralat(400, 'Bayaran yuran mesti duit MASUK dan pilih ahli');
    if (new Set(yIds).size !== yIds.length || yIds.length > 36) throw new Ralat(400, 'Senarai yuran tidak sah');
    const yIdx = indeks(YURAN, 'yuran_id');
    const iIdx = indeks(YURAN_ITEM, 'item_id');
    const baris = [];
    for (const yid of yIds) {
      const y = yIdx.get(yid);
      if (!y || y.ahli_id !== ahliId) throw new Ralat(400, 'Yuran tidak sepadan dengan ahli');
      if (y.status !== 'BELUM') throw new Ralat(409, 'Yuran sudah dibayar / sedang menunggu pengesahan / dikecualikan');
      const it = iIdx.get(y.item_id);
      if (!it || it.tabung_id !== tabungId) throw new Ralat(400, 'Yuran bukan untuk tabung yang dipilih');
      const t = { ...asas, txn_id: uuid(), yuran_id: y.yuran_id, butiran: `${butiran} (${it.nama})`.slice(0, 200), amaun: y.amaun };
      baris.push(t);
      tx.upd('YURAN', y, { status: 'SUDAH', txn_id: t.txn_id, dikemaskini_pada: c.sekarang });
    }
    tx.ins('TRANSAKSI', ...baris);
    tx.audit('tambah_txn_yuran', 'TRANSAKSI', baris[0].txn_id, { bilangan: baris.length, ahli_id: ahliId, jumlah: rmDariSen(baris.reduce((s, x) => s + senDari(x.amaun), 0)) });
    await tx.commit();
    return { ok: true, txn_id: baris[0].txn_id, bilangan: baris.length };
  }

  const row = { ...asas, txn_id: uuid(), yuran_id: '', butiran, amaun: rmDariSen(sen(b.amaun, 'Amaun')) };
  tx.ins('TRANSAKSI', row);
  tx.audit('tambah_txn', 'TRANSAKSI', row.txn_id, { selepas: { jenis, tarikh, tabung: tb.nama, amaun: row.amaun, butiran } });
  await tx.commit();
  return { ok: true, txn_id: row.txn_id };
}

async function voidTxn(c) {
  const b = await c.badan();
  const sebab = teks(b.sebab, { nama: 'Sebab void', wajib: true, min: 3, max: 200 });
  const id = idSah(c.params.id);
  const { TRANSAKSI, YURAN } = await c.store.tabs(['TRANSAKSI', 'YURAN'], { fresh: true });
  const t = indeks(TRANSAKSI, 'txn_id').get(id);
  if (!t) throw new Ralat(404, 'Transaksi tidak ditemui');
  if (t.status !== 'SAH') throw new Ralat(409, 'Transaksi ini sudah di-void');
  const tx = c.tx();
  tx.upd('TRANSAKSI', t, { status: 'VOID', sebab_void: sebab });
  if (t.yuran_id) {
    const y = indeks(YURAN, 'yuran_id').get(t.yuran_id);
    if (y && y.txn_id === t.txn_id) tx.upd('YURAN', y, { status: 'BELUM', txn_id: '', bayaran_id: '', dikemaskini_pada: c.sekarang });
  }
  tx.audit('void_txn', 'TRANSAKSI', id, { sebelum: { status: 'SAH', amaun: t.amaun }, sebab });
  await tx.commit();
  return { ok: true };
}

// F-10: kutipan bulanan bagi satu tabung (contoh Infaq, Kuliah)
async function kutipan(c) {
  const nama = String(c.query.tabung || '').toLowerCase();
  const { TABUNG, TRANSAKSI, AHLI } = await c.store.tabs(['TABUNG', 'TRANSAKSI', 'AHLI']);
  const tb = TABUNG.find((t) => t.nama.toLowerCase() === nama);
  if (!tb) throw new Ralat(404, 'Tabung tidak ditemui');
  const tahunSet = new Set();
  const semua = TRANSAKSI.filter((r) => r.tabung_id === tb.tabung_id && r.status === 'SAH');
  let masukAll = 0, keluarAll = 0;
  for (const r of semua) { tahunSet.add(r.tarikh.slice(0, 4)); if (r.jenis === 'MASUK') masukAll += senTxn(r); else keluarAll += senTxn(r); }
  const tahun = /^\d{4}$/.test(c.query.tahun || '') ? c.query.tahun : (([...tahunSet].sort().pop()) || String(new Date().getFullYear()));
  const bln = Array.from({ length: 12 }, (_, i) => ({ bulan: i + 1, label: NAMA_BULAN[i], masuk: 0, keluar: 0, bilangan: 0 }));
  const senaraiTxn = [];
  const ahliIdx = indeks(AHLI, 'ahli_id');
  const penuh = c.user.role === 'ADMIN' || c.user.role === 'SUPERADMIN';
  for (const r of semua) {
    if (r.tarikh.slice(0, 4) !== tahun) continue;
    const o = bln[Number(r.tarikh.slice(5, 7)) - 1];
    if (r.jenis === 'MASUK') o.masuk += senTxn(r); else o.keluar += senTxn(r);
    o.bilangan++;
    senaraiTxn.push(r);
  }
  senaraiTxn.sort((a, b) => (a.tarikh < b.tarikh ? 1 : -1));
  const tbIdx = indeks(TABUNG, 'tabung_id');
  return {
    tabung: { tabung_id: tb.tabung_id, nama: tb.nama, aktif: tb.aktif === 'Y' },
    tahun, tahun_senarai: [...tahunSet].sort().reverse(),
    bulan: bln.map((o) => ({ ...o, masuk: rmDariSen(o.masuk), keluar: rmDariSen(o.keluar) })),
    jumlah_tahun: rmDariSen(bln.reduce((s, o) => s + o.masuk - o.keluar, 0)),
    jumlah_semua: rmDariSen(masukAll - keluarAll),
    transaksi: senaraiTxn.slice(0, 500).map((r) => paparTxn(r, { ahli: ahliIdx, tabung: tbIdx }, penuh)),
  };
}

export const laluan = [
  { m: 'GET', p: '/api/transaksi', akses: 'ahli', fn: senarai },
  { m: 'POST', p: '/api/transaksi', akses: 'admin', tulis: true, fn: tambah },
  { m: 'POST', p: '/api/transaksi/:id/void', akses: 'admin', tulis: true, fn: voidTxn },
  { m: 'GET', p: '/api/kutipan', akses: 'ahli', fn: kutipan },
];
