// F-11 GLC, NGO, permohonan, duit diterima
import { Ralat, uuid, teks, pilih, idSah, sen, rmDariSen, tarikhSah, telefonSah, emailSah } from '../util.js';
import { indeks } from '../store.js';
import { ENUM } from '../schema.js';
import { senTxn } from '../kira.js';
import { sahkanTarikhTxn } from './transaksi.js';

const opsyenal = (v) => (v === undefined || v === null || v === '' ? '' : v);

async function ringkas(c) {
  const T = await c.store.tabs(['GLC', 'NGO', 'PERMOHONAN', 'TRANSAKSI', 'AHLI']);
  const diterima = new Map(), diserah = new Map();
  for (const t of T.TRANSAKSI) {
    if (!t.permohonan_id || t.status !== 'SAH') continue;
    const m = t.jenis === 'MASUK' ? diterima : diserah;
    m.set(t.permohonan_id, (m.get(t.permohonan_id) || 0) + senTxn(t));
  }
  const gIdx = indeks(T.GLC, 'glc_id'), nIdx = indeks(T.NGO, 'ngo_id'), aIdx = indeks(T.AHLI, 'ahli_id');
  const perm = T.PERMOHONAN.map((p) => ({
    permohonan_id: p.permohonan_id, ngo_id: p.ngo_id, ngo: nIdx.get(p.ngo_id)?.nama || '', glc_id: p.glc_id, glc: gIdx.get(p.glc_id)?.nama || '',
    tahun: p.tahun, tujuan: p.tujuan, amaun_dipohon: p.amaun_dipohon, status: p.status, amaun_lulus: p.amaun_lulus,
    tarikh_hantar: p.tarikh_hantar, tarikh_follow_up: p.tarikh_follow_up, pic_ahli_id: p.pic_ahli_id, pic: aIdx.get(p.pic_ahli_id)?.nama || '',
    catatan: p.catatan, diterima: rmDariSen(diterima.get(p.permohonan_id) || 0), diserahkan: rmDariSen(diserah.get(p.permohonan_id) || 0),
    lewat: !!p.tarikh_follow_up && p.tarikh_follow_up < c.hari && (p.status === 'DIHANTAR' || p.status === 'FOLLOW_UP'),
  })).sort((a, b) => (b.tahun + b.glc).localeCompare(a.tahun + a.glc));
  const perGlc = new Map();
  for (const p of perm) {
    const o = perGlc.get(p.glc_id) || { dipohon: 0, diterima: 0, bil: 0 };
    o.dipohon += Math.round((p.amaun_dipohon || 0) * 100); o.diterima += Math.round(p.diterima * 100); o.bil++;
    perGlc.set(p.glc_id, o);
  }
  return {
    glc: T.GLC.map((g) => ({ ...g, _r: undefined, dipohon: rmDariSen(perGlc.get(g.glc_id)?.dipohon || 0), diterima: rmDariSen(perGlc.get(g.glc_id)?.diterima || 0), bil_permohonan: perGlc.get(g.glc_id)?.bil || 0 })),
    ngo: T.NGO.map((n) => ({ ...n, _r: undefined })),
    permohonan: perm,
    jumlah_diterima: rmDariSen([...diterima.values()].reduce((s, x) => s + x, 0)),
    jumlah_diserahkan: rmDariSen([...diserah.values()].reduce((s, x) => s + x, 0)),
    lewat: perm.filter((p) => p.lewat).length,
    ahli: T.AHLI.filter((a) => a.status === 'AKTIF').map((a) => ({ ahli_id: a.ahli_id, nama: a.nama })),
  };
}

async function tambahGlc(c) {
  const b = await c.badan();
  const { GLC } = await c.store.tabs(['GLC'], { fresh: true });
  const nama = teks(b.nama, { nama: 'Nama GLC', wajib: true, max: 120 });
  if (GLC.some((g) => g.nama.toLowerCase() === nama.toLowerCase())) throw new Ralat(409, 'GLC ini sudah wujud');
  const row = { glc_id: uuid(), nama, pegawai: teks(b.pegawai, { nama: 'Pegawai', max: 100 }), telefon: telefonSah(b.telefon), email: b.email ? emailSah(b.email) : '', catatan: teks(b.catatan, { nama: 'Catatan', max: 500 }) };
  const tx = c.tx(); tx.ins('GLC', row); tx.audit('tambah_glc', 'GLC', row.glc_id, { selepas: row }); await tx.commit();
  return { ok: true, glc_id: row.glc_id };
}
async function suntingGlc(c) {
  const b = await c.badan(); const id = idSah(c.params.id);
  const { GLC } = await c.store.tabs(['GLC'], { fresh: true });
  const g = indeks(GLC, 'glc_id').get(id); if (!g) throw new Ralat(404, 'GLC tidak ditemui');
  const patch = {};
  if (b.nama !== undefined) patch.nama = teks(b.nama, { nama: 'Nama GLC', wajib: true, max: 120 });
  if (b.pegawai !== undefined) patch.pegawai = teks(b.pegawai, { nama: 'Pegawai', max: 100 });
  if (b.telefon !== undefined) patch.telefon = telefonSah(b.telefon);
  if (b.email !== undefined) patch.email = b.email ? emailSah(b.email) : '';
  if (b.catatan !== undefined) patch.catatan = teks(b.catatan, { nama: 'Catatan', max: 500 });
  if (!Object.keys(patch).length) throw new Ralat(400, 'Tiada perubahan');
  const tx = c.tx(); tx.upd('GLC', g, patch); tx.audit('sunting_glc', 'GLC', id, { sebelum: g.nama, selepas: patch }); await tx.commit();
  return { ok: true };
}
async function tambahNgo(c) {
  const b = await c.badan();
  const { NGO } = await c.store.tabs(['NGO'], { fresh: true });
  const nama = teks(b.nama, { nama: 'Nama NGO', wajib: true, max: 120 });
  if (NGO.some((g) => g.nama.toLowerCase() === nama.toLowerCase())) throw new Ralat(409, 'NGO ini sudah wujud');
  const row = { ngo_id: uuid(), nama, pegawai: teks(b.pegawai, { nama: 'Pegawai', max: 100 }), telefon: telefonSah(b.telefon) };
  const tx = c.tx(); tx.ins('NGO', row); tx.audit('tambah_ngo', 'NGO', row.ngo_id, { selepas: row }); await tx.commit();
  return { ok: true, ngo_id: row.ngo_id };
}
async function suntingNgo(c) {
  const b = await c.badan(); const id = idSah(c.params.id);
  const { NGO } = await c.store.tabs(['NGO'], { fresh: true });
  const g = indeks(NGO, 'ngo_id').get(id); if (!g) throw new Ralat(404, 'NGO tidak ditemui');
  const patch = {};
  if (b.nama !== undefined) patch.nama = teks(b.nama, { nama: 'Nama NGO', wajib: true, max: 120 });
  if (b.pegawai !== undefined) patch.pegawai = teks(b.pegawai, { nama: 'Pegawai', max: 100 });
  if (b.telefon !== undefined) patch.telefon = telefonSah(b.telefon);
  if (!Object.keys(patch).length) throw new Ralat(400, 'Tiada perubahan');
  const tx = c.tx(); tx.upd('NGO', g, patch); tx.audit('sunting_ngo', 'NGO', id, { sebelum: g.nama, selepas: patch }); await tx.commit();
  return { ok: true };
}

function sahPermohonan(b, T, { baru }) {
  const o = {};
  if (baru || b.ngo_id !== undefined) { o.ngo_id = idSah(b.ngo_id, 'NGO'); if (!indeks(T.NGO, 'ngo_id').has(o.ngo_id)) throw new Ralat(400, 'NGO tidak ditemui'); }
  if (baru || b.glc_id !== undefined) { o.glc_id = idSah(b.glc_id, 'GLC'); if (!indeks(T.GLC, 'glc_id').has(o.glc_id)) throw new Ralat(400, 'GLC tidak ditemui'); }
  if (baru || b.tahun !== undefined) { o.tahun = teks(String(b.tahun ?? ''), { nama: 'Tahun', wajib: true, max: 4 }); if (!/^\d{4}$/.test(o.tahun)) throw new Ralat(400, 'Tahun tidak sah'); }
  if (b.tujuan !== undefined || baru) o.tujuan = teks(b.tujuan, { nama: 'Tujuan', max: 300 });
  if (b.amaun_dipohon !== undefined || baru) o.amaun_dipohon = b.amaun_dipohon === '' || b.amaun_dipohon == null ? null : rmDariSen(sen(b.amaun_dipohon, 'Amaun dipohon', { min: 0 }));
  if (b.amaun_lulus !== undefined) o.amaun_lulus = b.amaun_lulus === '' || b.amaun_lulus == null ? null : rmDariSen(sen(b.amaun_lulus, 'Amaun lulus', { min: 0 }));
  if (b.status !== undefined || baru) o.status = pilih(b.status || 'BELUM_HANTAR', ENUM.statusPermohonan, 'Status');
  if (b.tarikh_hantar !== undefined) o.tarikh_hantar = b.tarikh_hantar ? tarikhSah(b.tarikh_hantar, 'Tarikh hantar') : '';
  if (b.tarikh_follow_up !== undefined) o.tarikh_follow_up = b.tarikh_follow_up ? tarikhSah(b.tarikh_follow_up, 'Tarikh follow up') : '';
  if (b.pic_ahli_id !== undefined) {
    o.pic_ahli_id = b.pic_ahli_id ? idSah(b.pic_ahli_id, 'PIC') : '';
    if (o.pic_ahli_id && !indeks(T.AHLI, 'ahli_id').has(o.pic_ahli_id)) throw new Ralat(400, 'PIC tidak ditemui');
  }
  if (b.catatan !== undefined) o.catatan = teks(b.catatan, { nama: 'Catatan', max: 500 });
  return o;
}

async function tambahPermohonan(c) {
  const b = await c.badan();
  const T = await c.store.tabs(['NGO', 'GLC', 'AHLI'], { fresh: true });
  const o = sahPermohonan(b, T, { baru: true });
  const row = { permohonan_id: uuid(), tarikh_hantar: '', tarikh_follow_up: '', pic_ahli_id: '', catatan: '', amaun_lulus: null, ...o };
  const tx = c.tx(); tx.ins('PERMOHONAN', row); tx.audit('tambah_permohonan', 'PERMOHONAN', row.permohonan_id, { selepas: o }); await tx.commit();
  return { ok: true, permohonan_id: row.permohonan_id };
}
async function suntingPermohonan(c) {
  const b = await c.badan(); const id = idSah(c.params.id);
  const T = await c.store.tabs(['NGO', 'GLC', 'AHLI', 'PERMOHONAN'], { fresh: true });
  const p = indeks(T.PERMOHONAN, 'permohonan_id').get(id); if (!p) throw new Ralat(404, 'Permohonan tidak ditemui');
  const o = sahPermohonan(b, T, { baru: false });
  if (!Object.keys(o).length) throw new Ralat(400, 'Tiada perubahan');
  const tx = c.tx(); tx.upd('PERMOHONAN', p, o);
  tx.audit('sunting_permohonan', 'PERMOHONAN', id, { sebelum: { status: p.status, amaun_lulus: p.amaun_lulus, follow_up: p.tarikh_follow_up }, selepas: o });
  await tx.commit();
  return { ok: true };
}

// "Rekod duit diterima": transaksi MASUK dalam tabung GLC, dipaut pada permohonan
async function terima(c) {
  const b = await c.badan(); const id = idSah(c.params.id);
  const tarikh = sahkanTarikhTxn(b.tarikh);
  const amaun = rmDariSen(sen(b.amaun, 'Amaun diterima'));
  const kaedah = pilih(b.kaedah || 'TRANSFER', ENUM.kaedahTxn, 'Kaedah');
  const T = await c.store.tabs(['PERMOHONAN', 'TABUNG', 'GLC', 'NGO'], { fresh: true });
  const p = indeks(T.PERMOHONAN, 'permohonan_id').get(id); if (!p) throw new Ralat(404, 'Permohonan tidak ditemui');
  if (p.status === 'DITOLAK') throw new Ralat(409, 'Permohonan ini berstatus DITOLAK. Tukar status dahulu jika duit sebenarnya diterima.');
  const tb = T.TABUNG.find((t) => t.jenis === 'GLC' && t.aktif === 'Y');
  if (!tb) throw new Ralat(409, 'Tiada tabung berjenis GLC yang aktif. Tambah di Tabung & yuran.');
  const glc = indeks(T.GLC, 'glc_id').get(p.glc_id), ngo = indeks(T.NGO, 'ngo_id').get(p.ngo_id);
  const row = {
    txn_id: uuid(), tarikh, jenis: 'MASUK', tabung_id: tb.tabung_id, ahli_id: '', permohonan_id: id, bayaran_id: '', yuran_id: '',
    butiran: teks(b.butiran, { nama: 'Butiran', max: 200 }) || `Sumbangan ${glc?.nama || 'GLC'} untuk ${ngo?.nama || 'NGO'} (${p.tahun})`.slice(0, 200),
    amaun, kaedah, status: 'SAH', sebab_void: '', direkod_oleh: c.user.email, direkod_pada: c.sekarang,
  };
  const tx = c.tx();
  tx.ins('TRANSAKSI', row);
  if (p.status !== 'DITERIMA') tx.upd('PERMOHONAN', p, { status: 'DITERIMA' });
  tx.audit('terima_glc', 'PERMOHONAN', id, { txn_id: row.txn_id, amaun, tarikh });
  await tx.commit();
  return { ok: true, txn_id: row.txn_id };
}

async function lencana(c) {
  const T = await c.store.tabs(['BAYARAN', 'PERMOHONAN']);
  return {
    resit_menunggu: T.BAYARAN.filter((b) => b.status === 'MENUNGGU').length,
    followup_lewat: T.PERMOHONAN.filter((p) => p.tarikh_follow_up && p.tarikh_follow_up < c.hari && (p.status === 'DIHANTAR' || p.status === 'FOLLOW_UP')).length,
  };
}

export const laluan = [
  { m: 'GET', p: '/api/glc', akses: 'admin', fn: ringkas },
  { m: 'POST', p: '/api/glc', akses: 'admin', tulis: true, fn: tambahGlc },
  { m: 'PATCH', p: '/api/glc/:id', akses: 'admin', tulis: true, fn: suntingGlc },
  { m: 'POST', p: '/api/ngo', akses: 'admin', tulis: true, fn: tambahNgo },
  { m: 'PATCH', p: '/api/ngo/:id', akses: 'admin', tulis: true, fn: suntingNgo },
  { m: 'POST', p: '/api/permohonan', akses: 'admin', tulis: true, fn: tambahPermohonan },
  { m: 'PATCH', p: '/api/permohonan/:id', akses: 'admin', tulis: true, fn: suntingPermohonan },
  { m: 'POST', p: '/api/permohonan/:id/terima', akses: 'admin', tulis: true, fn: terima },
  { m: 'GET', p: '/api/lencana', akses: 'admin', fn: lencana },
];
