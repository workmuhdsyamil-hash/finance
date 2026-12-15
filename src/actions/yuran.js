// F-06 jana & edit yuran, F-07 status yuran
import { Ralat, uuid, teks, pilih, idSah, sen, rmDariSen, tarikhSah, tempohSah, tambahBulan, bezaBulan, hariDalamBulan } from '../util.js';
import { indeks } from '../store.js';

const MAKS_BULAN = 24;
const MAKS_BARIS_BARU = 10000;
const tunggak = (y, it, hari) => y.status === 'BELUM' && it && it.tarikh_akhir && it.tarikh_akhir < hari;

async function senaraiItem(c) {
  const { TABUNG, YURAN_ITEM, YURAN } = await c.store.tabs(['TABUNG', 'YURAN_ITEM', 'YURAN']);
  const admin = c.user.role === 'ADMIN' || c.user.role === 'SUPERADMIN';
  const kira = new Map();
  if (admin) {
    for (const y of YURAN) {
      let o = kira.get(y.item_id);
      if (!o) { o = { BELUM: 0, MENUNGGU: 0, SUDAH: 0, DIKECUALIKAN: 0 }; kira.set(y.item_id, o); }
      if (o[y.status] !== undefined) o[y.status]++;
    }
  }
  const tabungId = c.query.tabung_id || '';
  const tahun = /^\d{4}$/.test(c.query.tahun || '') ? c.query.tahun : '';
  const items = YURAN_ITEM
    .filter((i) => (!tabungId || i.tabung_id === tabungId) && (!tahun || i.tempoh.startsWith(tahun)))
    .sort((a, b) => (a.tempoh + a.nama).localeCompare(b.tempoh + b.nama))
    .map((i) => ({
      item_id: i.item_id, tabung_id: i.tabung_id, nama: i.nama, tempoh: i.tempoh, amaun: i.amaun,
      tarikh_akhir: i.tarikh_akhir, aktif: i.aktif === 'Y', kira: kira.get(i.item_id) || null,
    }));
  return { items, tahun_senarai: [...new Set(YURAN_ITEM.map((i) => i.tempoh.slice(0, 4)).filter(Boolean))].sort().reverse(),
    tabung: TABUNG.filter((t) => t.jenis === 'YURAN').map((t) => ({ tabung_id: t.tabung_id, nama: t.nama, aktif: t.aktif === 'Y' })) };
}

async function jana(c) {
  const b = await c.badan();
  const tabungId = idSah(b.tabung_id, 'Tabung');
  const dari = tempohSah(b.dari, 'Bulan mula');
  const hingga = tempohSah(b.hingga, 'Bulan akhir');
  const bil = bezaBulan(dari, hingga) + 1;
  if (bil < 1) throw new Ralat(400, 'Bulan akhir mesti selepas atau sama dengan bulan mula');
  if (bil > MAKS_BULAN) throw new Ralat(400, `Maksimum ${MAKS_BULAN} bulan sekali jana`);
  const amaun = rmDariSen(sen(b.amaun, 'Jumlah yuran'));
  const hari = Number(b.hari_akhir);
  if (!Number.isInteger(hari) || hari < 1 || hari > 31) throw new Ralat(400, 'Hari tarikh akhir mesti 1 hingga 31');
  const kecuali = new Set((Array.isArray(b.kecualikan) ? b.kecualikan : []).map((x) => idSah(x, 'Ahli')));

  const { TABUNG, YURAN_ITEM, YURAN, AHLI } = await c.store.tabs(['TABUNG', 'YURAN_ITEM', 'YURAN', 'AHLI'], { fresh: true });
  const tb = indeks(TABUNG, 'tabung_id').get(tabungId);
  if (!tb || tb.jenis !== 'YURAN') throw new Ralat(400, 'Pilih tabung berjenis YURAN');
  if (tb.aktif !== 'Y') throw new Ralat(400, 'Tabung ini sudah ditutup');
  const ahliIdx = indeks(AHLI, 'ahli_id');
  for (const k of kecuali) if (!ahliIdx.has(k)) throw new Ralat(400, 'Ahli untuk dikecualikan tidak ditemui');
  const layak = AHLI.filter((a) => a.status === 'AKTIF' || a.status === 'BELUM_DAFTAR');

  const itemAda = new Map(YURAN_ITEM.filter((i) => i.tabung_id === tabungId).map((i) => [`${i.tempoh}|${i.nama}`, i]));
  const yuranAda = new Set(YURAN.map((y) => `${y.item_id}|${y.ahli_id}`));
  const itemBaru = [], yuranBaru = [];
  let itemSedia = 0, dikecualikan = 0;
  for (let n = 0; n < bil; n++) {
    const tempoh = tambahBulan(dari, n);
    const nama = `${tb.nama} ${tempoh}`;
    let it = itemAda.get(`${tempoh}|${nama}`);
    if (it) itemSedia++;
    else {
      it = { item_id: uuid(), tabung_id: tabungId, nama, tempoh, amaun, tarikh_akhir: `${tempoh}-${String(Math.min(hari, hariDalamBulan(tempoh))).padStart(2, '0')}`, aktif: 'Y' };
      itemBaru.push(it);
    }
    for (const a of layak) {
      if (yuranAda.has(`${it.item_id}|${a.ahli_id}`)) continue;
      const ex = kecuali.has(a.ahli_id);
      if (ex) dikecualikan++;
      yuranBaru.push({
        yuran_id: uuid(), item_id: it.item_id, ahli_id: a.ahli_id, amaun: it.amaun, status: ex ? 'DIKECUALIKAN' : 'BELUM',
        bayaran_id: '', txn_id: '', asal: 'SISTEM', dikemaskini_pada: c.sekarang,
      });
    }
  }
  if (yuranBaru.length > MAKS_BARIS_BARU) throw new Ralat(400, `Terlalu banyak baris (${yuranBaru.length}). Kurangkan julat bulan.`);
  const ringkas = {
    bulan: bil, item_baru: itemBaru.length, item_sedia: itemSedia, yuran_baru: yuranBaru.length,
    ahli_layak: layak.length, dikecualikan, jumlah_rm: rmDariSen(yuranBaru.filter((y) => y.status === 'BELUM').reduce((s, y) => s + Math.round(y.amaun * 100), 0)),
  };
  if (b.pratonton !== false) return { pratonton: true, ...ringkas };
  if (!yuranBaru.length && !itemBaru.length) throw new Ralat(409, 'Tiada baris baharu untuk dijana (semua sudah wujud)');
  const tx = c.tx();
  tx.ins('YURAN_ITEM', ...itemBaru);
  tx.ins('YURAN', ...yuranBaru);
  tx.audit('jana_yuran', 'YURAN', tabungId, { dari, hingga, amaun, hari_akhir: hari, ...ringkas });
  await tx.commit();
  return { pratonton: false, ...ringkas };
}

async function kemaskiniItem(c) {
  const b = await c.badan();
  const id = idSah(c.params.id);
  const { YURAN_ITEM, YURAN } = await c.store.tabs(['YURAN_ITEM', 'YURAN'], { fresh: true });
  const it = indeks(YURAN_ITEM, 'item_id').get(id);
  if (!it) throw new Ralat(404, 'Item yuran tidak ditemui');
  const patch = {};
  if (b.amaun !== undefined) patch.amaun = rmDariSen(sen(b.amaun, 'Jumlah yuran'));
  if (b.tarikh_akhir !== undefined) patch.tarikh_akhir = tarikhSah(b.tarikh_akhir, 'Tarikh akhir');
  if (b.aktif !== undefined) patch.aktif = b.aktif ? 'Y' : 'N';
  if (!Object.keys(patch).length) throw new Ralat(400, 'Tiada perubahan');
  const tx = c.tx();
  tx.upd('YURAN_ITEM', it, patch);
  let terkesan = 0;
  if (patch.amaun !== undefined && patch.amaun !== it.amaun) {
    // Hanya baris BELUM diubah. SUDAH / MENUNGGU / DIKECUALIKAN kekal.
    for (const y of YURAN) if (y.item_id === id && y.status === 'BELUM') { tx.upd('YURAN', y, { amaun: patch.amaun, dikemaskini_pada: c.sekarang }); terkesan++; }
  }
  tx.audit('kemaskini_item_yuran', 'YURAN_ITEM', id, { sebelum: { amaun: it.amaun, tarikh_akhir: it.tarikh_akhir, aktif: it.aktif }, selepas: patch, baris_BELUM_terkesan: terkesan });
  await tx.commit();
  return { ok: true, baris_terkesan: terkesan };
}

async function kemaskiniStatus(c) {
  const b = await c.badan();
  const status = pilih(b.status, ['BELUM', 'SUDAH', 'DIKECUALIKAN'], 'Status');
  if (!Array.isArray(b.yuran_ids) || !b.yuran_ids.length || b.yuran_ids.length > 500) throw new Ralat(400, 'Pilih 1 hingga 500 baris yuran');
  const ids = [...new Set(b.yuran_ids.map((x) => idSah(x, 'Yuran')))];
  const { YURAN } = await c.store.tabs(['YURAN'], { fresh: true });
  const idx = indeks(YURAN, 'yuran_id');
  const tx = c.tx();
  let bil = 0;
  for (const id of ids) {
    const y = idx.get(id);
    if (!y) throw new Ralat(404, 'Baris yuran tidak ditemui');
    if (y.status === status) continue;
    if (y.status === 'MENUNGGU') throw new Ralat(409, 'Ada yuran yang sedang menunggu pengesahan resit. Selesaikan di Semakan Resit dahulu.');
    if (y.txn_id) throw new Ralat(409, 'Yuran ini dibayar melalui sistem. Void transaksi di Lejar dahulu jika perlu batalkan.');
    tx.upd('YURAN', y, { status, dikemaskini_pada: c.sekarang });
    bil++;
  }
  if (!bil) return { ok: true, bilangan: 0 };
  tx.audit('kemaskini_status_yuran', 'YURAN', ids[0], { status, bilangan: bil, yuran_ids: ids.slice(0, 20) });
  await tx.commit();
  return { ok: true, bilangan: bil };
}

async function statusGrid(c) {
  const { TABUNG, YURAN_ITEM, YURAN, AHLI } = await c.store.tabs(['TABUNG', 'YURAN_ITEM', 'YURAN', 'AHLI']);
  const admin = c.user.role === 'ADMIN' || c.user.role === 'SUPERADMIN';
  const tbYuran = TABUNG.filter((t) => t.jenis === 'YURAN');
  const tabungId = c.query.tabung_id && tbYuran.some((t) => t.tabung_id === c.query.tabung_id) ? c.query.tabung_id : (tbYuran.find((t) => t.aktif === 'Y') || tbYuran[0])?.tabung_id;
  const semuaItem = YURAN_ITEM.filter((i) => i.tabung_id === tabungId);
  const tahunSenarai = [...new Set(semuaItem.map((i) => i.tempoh.slice(0, 4)).filter(Boolean))].sort().reverse();
  const tahunNow = c.hari.slice(0, 4);
  const tahun = /^\d{4}$/.test(c.query.tahun || '') ? c.query.tahun : (tahunSenarai.includes(tahunNow) ? tahunNow : tahunSenarai[0] || tahunNow);
  const items = semuaItem.filter((i) => i.tempoh.startsWith(tahun) && i.aktif === 'Y').sort((a, b) => a.tempoh.localeCompare(b.tempoh));
  const posItem = new Map(items.map((i, n) => [i.item_id, n]));
  const sel = new Map(); // ahli_id -> {s:[], y:[]}
  const kod = { BELUM: 'B', MENUNGGU: 'M', SUDAH: 'S', DIKECUALIKAN: 'K' };
  const tung = new Map();
  for (const y of YURAN) {
    const n = posItem.get(y.item_id);
    if (n === undefined) continue;
    let o = sel.get(y.ahli_id);
    if (!o) { o = { s: new Array(items.length).fill(''), y: new Array(items.length).fill('') }; sel.set(y.ahli_id, o); }
    const it = items[n];
    o.s[n] = tunggak(y, it, c.hari) ? 'T' : kod[y.status] || '';
    o.y[n] = y.yuran_id;
    if (o.s[n] === 'T') { const t = tung.get(y.ahli_id) || { bil: 0, sen: 0 }; t.bil++; t.sen += Math.round(y.amaun * 100); tung.set(y.ahli_id, t); }
  }
  const ahliIdx = indeks(AHLI, 'ahli_id');
  const baris = [...sel.entries()].map(([aid, o]) => {
    const a = ahliIdx.get(aid);
    const t = tung.get(aid);
    return { ahli_id: aid, nama: a?.nama || '(tiada)', tidak_aktif: a?.status === 'TIDAK_AKTIF', s: o.s, ...(admin ? { y: o.y } : {}), tunggakan_bil: t?.bil || 0, ...(admin ? { tunggakan_rm: rmDariSen(t?.sen || 0) } : {}) };
  }).sort((a, b) => a.nama.localeCompare(b.nama));
  return {
    tabung: tbYuran.map((t) => ({ tabung_id: t.tabung_id, nama: t.nama })), tabung_id: tabungId || '', tahun, tahun_senarai: tahunSenarai,
    items: items.map((i) => ({ item_id: i.item_id, nama: i.nama, tempoh: i.tempoh, amaun: i.amaun, tarikh_akhir: i.tarikh_akhir })),
    baris,
  };
}

async function yuranSaya(c) {
  const { TABUNG, YURAN_ITEM, YURAN } = await c.store.tabs(['TABUNG', 'YURAN_ITEM', 'YURAN']);
  const iIdx = indeks(YURAN_ITEM, 'item_id');
  const tIdx = indeks(TABUNG, 'tabung_id');
  const senarai = [];
  let tunggakanSen = 0, tunggakanBil = 0;
  for (const y of YURAN) {
    if (y.ahli_id !== c.user.ahli_id) continue;
    const it = iIdx.get(y.item_id);
    if (!it) continue;
    if (it.aktif !== 'Y' && y.status === 'BELUM') continue;
    const t = tunggak(y, it, c.hari);
    if (t) { tunggakanBil++; tunggakanSen += Math.round(y.amaun * 100); }
    senarai.push({
      yuran_id: y.yuran_id, nama: it.nama, tabung: tIdx.get(it.tabung_id)?.nama || '', tabung_id: it.tabung_id, tempoh: it.tempoh, amaun: y.amaun,
      status: y.status, tunggakan: !!t, tarikh_akhir: it.tarikh_akhir, bayaran_id: y.bayaran_id,
    });
  }
  senarai.sort((a, b) => b.tempoh.localeCompare(a.tempoh));
  return { yuran: senarai, tunggakan_bil: tunggakanBil, tunggakan_rm: rmDariSen(tunggakanSen) };
}

async function yuranAhli(c) {
  const id = idSah(c.params.id);
  const { YURAN_ITEM, YURAN } = await c.store.tabs(['YURAN_ITEM', 'YURAN']);
  const iIdx = indeks(YURAN_ITEM, 'item_id');
  const yuran = YURAN.filter((y) => y.ahli_id === id && y.status === 'BELUM')
    .map((y) => ({ y, it: iIdx.get(y.item_id) })).filter((x) => x.it && x.it.aktif === 'Y')
    .sort((a, b) => a.it.tempoh.localeCompare(b.it.tempoh))
    .map(({ y, it }) => ({ yuran_id: y.yuran_id, nama: it.nama, tabung_id: it.tabung_id, tempoh: it.tempoh, amaun: y.amaun }));
  return { yuran };
}

export const laluan = [
  { m: 'GET', p: '/api/ahli/:id/yuran', akses: 'admin', fn: yuranAhli },
  { m: 'GET', p: '/api/yuran-item', akses: 'ahli', fn: senaraiItem },
  { m: 'POST', p: '/api/yuran/jana', akses: 'admin', tulis: true, fn: jana },
  { m: 'PATCH', p: '/api/yuran-item/:id', akses: 'admin', tulis: true, fn: kemaskiniItem },
  { m: 'POST', p: '/api/yuran/kemaskini', akses: 'admin', tulis: true, fn: kemaskiniStatus },
  { m: 'GET', p: '/api/yuran/status', akses: 'ahli', fn: statusGrid },
  { m: 'GET', p: '/api/saya/yuran', akses: 'ahli', fn: yuranSaya },
];
