// F-08 bayar & sumbang, F-09 sahkan resit, F-16 resit rasmi
import { Ralat, uuid, teks, pilih, idSah, sen, rmDariSen, senDari, tarikhSah, sha256Hex } from '../util.js';
import { indeks } from '../store.js';
import { ENUM, TETAPAN_AWAM_AHLI } from '../schema.js';
import { sahkanTarikhTxn } from './transaksi.js';

const HAD_GAMBAR = 800 * 1024; // sasaran 300 KB (dikecilkan di browser); had keras 800 KB
const HAD_PDF = 1024 * 1024;
const HAD_UPLOAD_SEJAM = 10;

const adalahAdmin = (u) => u.role === 'ADMIN' || u.role === 'SUPERADMIN';

// Semak jenis fail dari KANDUNGAN, bukan nama atau Content-Type yang dihantar.
export function kenalJenis(b) {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return 'image/png';
  if (b.length >= 5 && b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46 && b[4] === 0x2d) return 'application/pdf';
  return null;
}
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'application/pdf': 'pdf' };

function ujiPeruntukan(p) {
  try { const a = JSON.parse(p); return Array.isArray(a) ? a : []; } catch { return []; }
}

async function hantar(c) {
  const ahliId = c.user.ahli_id;
  c.had(`upload:${ahliId}`, HAD_UPLOAD_SEJAM, 3600_000);
  let fd;
  try { fd = await c.req.formData(); } catch { throw new Ralat(400, 'Borang tidak sah'); }
  const dataStr = fd.get('data');
  const fail = fd.get('fail');
  if (typeof dataStr !== 'string' || dataStr.length > 20000) throw new Ralat(400, 'Data bayaran tidak sah');
  if (!fail || typeof fail === 'string' || typeof fail.arrayBuffer !== 'function') throw new Ralat(400, 'Sila lampirkan resit (gambar atau PDF)');
  let b;
  try { b = JSON.parse(dataStr); } catch { throw new Ralat(400, 'Data bayaran tidak sah'); }
  if (!b || typeof b !== 'object') throw new Ralat(400, 'Data bayaran tidak sah');

  const ab = await fail.arrayBuffer();
  if (ab.byteLength === 0) throw new Ralat(400, 'Fail resit kosong');
  const bytes = new Uint8Array(ab);
  const jenisFail = kenalJenis(bytes);
  if (!jenisFail) throw new Ralat(400, 'Jenis fail tidak dibenarkan. Hanya gambar JPG/PNG atau PDF.');
  if (jenisFail === 'application/pdf' ? ab.byteLength > HAD_PDF : ab.byteLength > HAD_GAMBAR) {
    throw new Ralat(413, `Fail terlalu besar (${Math.round(ab.byteLength / 1024)} KB). Had: ${jenisFail === 'application/pdf' ? '1 MB untuk PDF' : '800 KB untuk gambar'}.`);
  }

  const tarikhBayar = sahkanTarikhTxn(b.tarikh_bayar);
  const kaedah = pilih(b.kaedah, ENUM.kaedahBayaran, 'Kaedah');
  const rujukan = teks(b.rujukan, { nama: 'No. rujukan', wajib: true, max: 60 });
  if (!Array.isArray(b.peruntukan) || !b.peruntukan.length || b.peruntukan.length > 50) throw new Ralat(400, 'Pilih sekurang-kurangnya satu item untuk dibayar');

  const { TABUNG, YURAN, YURAN_ITEM } = await c.store.tabs(['TABUNG', 'YURAN', 'YURAN_ITEM'], { fresh: true });
  const tbIdx = indeks(TABUNG, 'tabung_id');
  const yIdx = indeks(YURAN, 'yuran_id');
  const iIdx = indeks(YURAN_ITEM, 'item_id');
  const peruntukan = [];
  const tx = c.tx();
  const bayaranId = uuid();
  const yuranIds = new Set(), tabungSumbang = new Set();
  let jumlahSen = 0;
  for (const p of b.peruntukan) {
    if (!p || typeof p !== 'object') throw new Ralat(400, 'Item bayaran tidak sah');
    if (p.yuran_id) {
      const yid = idSah(p.yuran_id, 'Yuran');
      if (yuranIds.has(yid)) throw new Ralat(400, 'Yuran yang sama dipilih dua kali');
      yuranIds.add(yid);
      const y = yIdx.get(yid);
      if (!y || y.ahli_id !== ahliId) throw new Ralat(400, 'Yuran tidak ditemui');
      if (y.status !== 'BELUM') throw new Ralat(409, 'Yuran ini sudah dibayar atau sedang menunggu pengesahan');
      const it = iIdx.get(y.item_id);
      if (!it || it.aktif !== 'Y') throw new Ralat(400, 'Yuran ini tidak lagi aktif');
      if (senDari(p.amaun) !== senDari(y.amaun)) throw new Ralat(400, `Amaun untuk ${it.nama} mesti RM${y.amaun.toFixed(2)}`);
      peruntukan.push({ tabung_id: it.tabung_id, yuran_id: yid, amaun: y.amaun });
      jumlahSen += senDari(y.amaun);
      tx.upd('YURAN', y, { status: 'MENUNGGU', bayaran_id: bayaranId, dikemaskini_pada: c.sekarang });
    } else {
      const tid = idSah(p.tabung_id, 'Tabung');
      if (tabungSumbang.has(tid)) throw new Ralat(400, 'Tabung yang sama dipilih dua kali');
      tabungSumbang.add(tid);
      const t = tbIdx.get(tid);
      if (!t || t.aktif !== 'Y' || t.boleh_sumbang !== 'Y') throw new Ralat(400, 'Tabung ini tidak menerima sumbangan');
      const a = sen(p.amaun, `Amaun sumbangan ${t.nama}`);
      peruntukan.push({ tabung_id: tid, yuran_id: '', amaun: rmDariSen(a) });
      jumlahSen += a;
    }
  }
  if (senDari(b.jumlah) !== jumlahSen || jumlahSen <= 0) throw new Ralat(400, 'Jumlah tidak sama dengan jumlah item');

  const hash = await sha256Hex(ab);
  const tahun = c.hari.slice(0, 4);
  const kunci = `resit/${tahun}/${bayaranId}`;
  await c.env.FAIL.put(kunci, ab, { metadata: { jenis: jenisFail, saiz: ab.byteLength, hash } });
  const row = {
    bayaran_id: bayaranId, ahli_id: ahliId, tarikh_bayar: tarikhBayar, jumlah: rmDariSen(jumlahSen), kaedah, rujukan,
    resit_key: kunci, resit_hash: hash, peruntukan: JSON.stringify(peruntukan), status: 'MENUNGGU', sebab_tolak: '',
    no_resit: '', disahkan_oleh: '', disahkan_pada: '', dihantar_pada: c.sekarang,
  };
  tx.ins('BAYARAN', row);
  tx.audit('hantar_bayaran', 'BAYARAN', bayaranId, { jumlah: row.jumlah, kaedah, rujukan, item: peruntukan.length, saiz_fail: ab.byteLength });
  try {
    await tx.commit();
  } catch (e) {
    await c.env.FAIL.delete(kunci).catch(() => {});
    throw e;
  }
  return { ok: true, bayaran_id: bayaranId, status: 'MENUNGGU' };
}

async function bina(c, rows, { TABUNG, AHLI, YURAN, YURAN_ITEM }, penuh) {
  const aIdx = indeks(AHLI, 'ahli_id'), tIdx = indeks(TABUNG, 'tabung_id'), yIdx = indeks(YURAN, 'yuran_id'), iIdx = indeks(YURAN_ITEM, 'item_id');
  return rows.map((b) => ({
    bayaran_id: b.bayaran_id, ahli_id: b.ahli_id, ahli: aIdx.get(b.ahli_id)?.nama || '',
    tarikh_bayar: b.tarikh_bayar, jumlah: b.jumlah, kaedah: b.kaedah, rujukan: b.rujukan, status: b.status,
    sebab_tolak: b.sebab_tolak, no_resit: b.no_resit, disahkan_pada: b.disahkan_pada, dihantar_pada: b.dihantar_pada,
    disahkan_oleh: penuh ? b.disahkan_oleh : '',
    peruntukan: ujiPeruntukan(b.peruntukan).map((p) => ({
      tabung: tIdx.get(p.tabung_id)?.nama || '', amaun: p.amaun,
      yuran: p.yuran_id ? (iIdx.get(yIdx.get(p.yuran_id)?.item_id)?.nama || 'Yuran') : '',
    })),
  }));
}

async function senarai(c) {
  const T = await c.store.tabs(['BAYARAN', 'TABUNG', 'AHLI', 'YURAN', 'YURAN_ITEM']);
  const admin = adalahAdmin(c.user);
  const semua = admin && c.query.skop === 'semua';
  let rows = T.BAYARAN.filter((b) => (semua || b.ahli_id === c.user.ahli_id));
  if (ENUM.statusBayaran.includes(c.query.status)) rows = rows.filter((b) => b.status === c.query.status);
  rows.sort((a, b) => b.dihantar_pada.localeCompare(a.dihantar_pada));
  const menunggu = admin ? T.BAYARAN.filter((b) => b.status === 'MENUNGGU').length : undefined;
  return { jumlah: rows.length, menunggu, bayaran: await bina(c, rows.slice(0, 200), T, admin) };
}

async function maklumatFail(c, kunci) {
  try {
    const r = await c.env.FAIL.getWithMetadata(kunci, 'stream');
    if (r.value) r.value.cancel().catch(() => {});
    return r.metadata || null;
  } catch { return null; }
}

async function butiran(c) {
  const id = idSah(c.params.id);
  const T = await c.store.tabs(['BAYARAN', 'TABUNG', 'AHLI', 'YURAN', 'YURAN_ITEM']);
  const b = indeks(T.BAYARAN, 'bayaran_id').get(id);
  if (!b) throw new Ralat(404, 'Bayaran tidak ditemui');
  const admin = adalahAdmin(c.user);
  if (!admin && b.ahli_id !== c.user.ahli_id) throw new Ralat(403, 'Anda tiada kebenaran untuk melihat bayaran ini');
  const [o] = await bina(c, [b], T, admin);
  const meta = await maklumatFail(c, b.resit_key);
  o.fail_jenis = meta?.jenis || '';
  o.fail_saiz = meta?.saiz || 0;
  if (admin) {
    const ruj = b.rujukan.trim().toLowerCase();
    const aIdx = indeks(T.AHLI, 'ahli_id');
    o.pendua = T.BAYARAN.filter((x) => x.bayaran_id !== b.bayaran_id && ((ruj && x.rujukan.trim().toLowerCase() === ruj) || (b.resit_hash && x.resit_hash === b.resit_hash)))
      .map((x) => ({
        bayaran_id: x.bayaran_id, ahli: aIdx.get(x.ahli_id)?.nama || '', tarikh_bayar: x.tarikh_bayar, jumlah: x.jumlah, status: x.status, no_resit: x.no_resit,
        sebab: [x.rujukan.trim().toLowerCase() === ruj ? 'no. rujukan sama' : '', x.resit_hash === b.resit_hash ? 'fail sama' : ''].filter(Boolean).join(' + '),
      }));
    o.sendiri = b.ahli_id === c.user.ahli_id;
  }
  return o;
}

async function kauntiResit(tetapan, tahun, c) {
  const baris = tetapan.find((t) => t.kunci === 'kaunter_resit');
  let n = 1;
  if (baris && baris.nilai) {
    const [y, x] = String(baris.nilai).split(':');
    if (y === tahun && Number.isInteger(Number(x))) n = Number(x) + 1;
  }
  return { baris, n, nilai: `${tahun}:${n}`, no: `DPPKKN-${tahun}-${String(n).padStart(4, '0')}` };
}

async function sah(c) {
  const id = idSah(c.params.id);
  const T = await c.store.tabs(['BAYARAN', 'YURAN', 'YURAN_ITEM', 'TABUNG', 'AHLI', 'TETAPAN'], { fresh: true });
  const b = indeks(T.BAYARAN, 'bayaran_id').get(id);
  if (!b) throw new Ralat(404, 'Bayaran tidak ditemui');
  if (b.status !== 'MENUNGGU') throw new Ralat(409, `Resit ini sudah ${b.status === 'SAH' ? 'disahkan' : 'ditolak'}`);
  if (b.ahli_id === c.user.ahli_id) throw new Ralat(403, 'Anda tidak boleh sahkan resit sendiri. Minta superadmin atau admin lain sahkan.');
  const aIdx = indeks(T.AHLI, 'ahli_id'), tIdx = indeks(T.TABUNG, 'tabung_id'), yIdx = indeks(T.YURAN, 'yuran_id'), iIdx = indeks(T.YURAN_ITEM, 'item_id');
  const ahli = aIdx.get(b.ahli_id);
  const tahunNo = c.hari.slice(0, 4);
  const k = await kauntiResit(T.TETAPAN, tahunNo, c);
  const peruntukan = ujiPeruntukan(b.peruntukan);
  if (!peruntukan.length) throw new Ralat(409, 'Data peruntukan bayaran rosak');
  if (peruntukan.reduce((s, p) => s + senDari(p.amaun), 0) !== senDari(b.jumlah)) throw new Ralat(409, 'Jumlah peruntukan tidak sama dengan jumlah bayaran');

  const tx = c.tx();
  const txns = [];
  for (const p of peruntukan) {
    const txnId = uuid();
    let ket;
    if (p.yuran_id) {
      const y = yIdx.get(p.yuran_id);
      if (!y || y.bayaran_id !== b.bayaran_id || y.status !== 'MENUNGGU') throw new Ralat(409, 'Status yuran tidak konsisten dengan bayaran. Semak tab YURAN.');
      ket = `Yuran ${iIdx.get(y.item_id)?.nama || ''}`.trim();
      tx.upd('YURAN', y, { status: 'SUDAH', txn_id: txnId, bayaran_id: b.bayaran_id, dikemaskini_pada: c.sekarang });
    } else {
      ket = `Sumbangan ${tIdx.get(p.tabung_id)?.nama || ''}`.trim();
    }
    txns.push({
      txn_id: txnId, tarikh: b.tarikh_bayar, jenis: 'MASUK', tabung_id: p.tabung_id, ahli_id: b.ahli_id, permohonan_id: '',
      bayaran_id: b.bayaran_id, yuran_id: p.yuran_id || '', butiran: `${ket} - ${ahli?.nama || ''} (${k.no})`.slice(0, 200),
      amaun: p.amaun, kaedah: b.kaedah, status: 'SAH', sebab_void: '', direkod_oleh: c.user.email, direkod_pada: c.sekarang,
    });
  }
  tx.ins('TRANSAKSI', ...txns);
  tx.upd('BAYARAN', b, { status: 'SAH', no_resit: k.no, disahkan_oleh: c.user.email, disahkan_pada: c.sekarang });
  if (k.baris) tx.upd('TETAPAN', k.baris, { nilai: k.nilai });
  else tx.ins('TETAPAN', { kunci: 'kaunter_resit', nilai: k.nilai });
  tx.audit('sah_bayaran', 'BAYARAN', b.bayaran_id, { no_resit: k.no, jumlah: b.jumlah, txn: txns.length, ahli_id: b.ahli_id });
  await tx.commit();
  return { ok: true, no_resit: k.no, transaksi: txns.length };
}

async function tolak(c) {
  const bd = await c.badan();
  const sebab = teks(bd.sebab, { nama: 'Sebab tolak', wajib: true, min: 3, max: 200 });
  const id = idSah(c.params.id);
  const { BAYARAN, YURAN } = await c.store.tabs(['BAYARAN', 'YURAN'], { fresh: true });
  const b = indeks(BAYARAN, 'bayaran_id').get(id);
  if (!b) throw new Ralat(404, 'Bayaran tidak ditemui');
  if (b.status !== 'MENUNGGU') throw new Ralat(409, `Resit ini sudah ${b.status === 'SAH' ? 'disahkan' : 'ditolak'}`);
  if (b.ahli_id === c.user.ahli_id) throw new Ralat(403, 'Anda tidak boleh tolak resit sendiri. Minta superadmin atau admin lain semak.');
  const tx = c.tx();
  let pulih = 0;
  for (const y of YURAN) {
    if (y.bayaran_id === id && y.status === 'MENUNGGU') { tx.upd('YURAN', y, { status: 'BELUM', bayaran_id: '', dikemaskini_pada: c.sekarang }); pulih++; }
  }
  tx.upd('BAYARAN', b, { status: 'DITOLAK', sebab_tolak: sebab, disahkan_oleh: c.user.email, disahkan_pada: c.sekarang });
  tx.audit('tolak_bayaran', 'BAYARAN', id, { sebab, yuran_dipulih: pulih });
  await tx.commit();
  return { ok: true };
}

async function failResit(c) {
  const id = idSah(c.params.id);
  const { BAYARAN } = await c.store.tabs(['BAYARAN']);
  const b = indeks(BAYARAN, 'bayaran_id').get(id);
  if (!b) throw new Ralat(404, 'Resit tidak ditemui');
  if (!adalahAdmin(c.user) && b.ahli_id !== c.user.ahli_id) throw new Ralat(403, 'Anda tiada kebenaran untuk melihat resit ini');
  const r = await c.env.FAIL.getWithMetadata(b.resit_key, 'arrayBuffer');
  if (!r.value) throw new Ralat(404, 'Fail resit tidak ditemui');
  const jenis = r.metadata?.jenis;
  if (!EXT[jenis]) throw new Ralat(500, 'Jenis fail resit tidak sah');
  return new Response(r.value, {
    headers: {
      'content-type': jenis,
      'content-disposition': `inline; filename="resit-${(b.no_resit || b.bayaran_id).replace(/[^A-Za-z0-9-]/g, '')}.${EXT[jenis]}"`,
      'x-content-type-options': 'nosniff',
      'cache-control': 'private, no-store',
      'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'self'",
    },
  });
}

// F-16 data resit rasmi (S-14)
async function resitRasmi(c) {
  const id = idSah(c.params.id);
  const T = await c.store.tabs(['BAYARAN', 'TRANSAKSI', 'AHLI', 'TABUNG', 'TETAPAN']);
  const b = indeks(T.BAYARAN, 'bayaran_id').get(id);
  if (!b) throw new Ralat(404, 'Resit tidak ditemui');
  if (!adalahAdmin(c.user) && b.ahli_id !== c.user.ahli_id) throw new Ralat(403, 'Anda tiada kebenaran untuk melihat resit ini');
  if (b.status !== 'SAH') throw new Ralat(409, 'Resit rasmi hanya tersedia selepas bayaran disahkan');
  const aIdx = indeks(T.AHLI, 'ahli_id'), tIdx = indeks(T.TABUNG, 'tabung_id');
  const txn = T.TRANSAKSI.filter((t) => t.bayaran_id === id);
  const pengesah = [...aIdx.values()].find((a) => a.email === b.disahkan_oleh);
  const bank = {};
  for (const t of T.TETAPAN) if (TETAPAN_AWAM_AHLI.includes(t.kunci)) bank[t.kunci] = t.nilai;
  return {
    no_resit: b.no_resit, bayaran_id: b.bayaran_id, ahli: aIdx.get(b.ahli_id)?.nama || '', tarikh_bayar: b.tarikh_bayar,
    tarikh_sah: b.disahkan_pada, kaedah: b.kaedah, rujukan: b.rujukan, jumlah: b.jumlah, disahkan_oleh: pengesah?.nama || '',
    item: txn.map((t) => ({ butiran: t.butiran, tabung: tIdx.get(t.tabung_id)?.nama || '', amaun: t.amaun, status: t.status })),
    ada_void: txn.some((t) => t.status === 'VOID'), organisasi: bank.nama_akaun || 'DPPKKN',
  };
}

export const laluan = [
  { m: 'POST', p: '/api/bayaran', akses: 'ahli', tulis: true, fn: hantar },
  { m: 'GET', p: '/api/bayaran', akses: 'ahli', fn: senarai },
  { m: 'GET', p: '/api/bayaran/:id', akses: 'ahli', fn: butiran },
  { m: 'POST', p: '/api/bayaran/:id/sah', akses: 'admin', tulis: true, fn: sah },
  { m: 'POST', p: '/api/bayaran/:id/tolak', akses: 'admin', tulis: true, fn: tolak },
  { m: 'GET', p: '/api/resit/:id', akses: 'ahli', fn: failResit },
  { m: 'GET', p: '/api/resit-rasmi/:id', akses: 'ahli', fn: resitRasmi },
];
