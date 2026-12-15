// F-01 daftar, F-02 urus ahli & role
import { Ralat, uuid, teks, telefonSah, pilih, idSah } from '../util.js';
import { indeks } from '../store.js';
import { ENUM, TETAPAN_AWAM_AHLI } from '../schema.js';

const bilSuper = (rows) => rows.filter((r) => r.role === 'SUPERADMIN' && r.status === 'AKTIF').length;
const awamAhli = (a) => ({
  ahli_id: a.ahli_id, nama: a.nama, email: a.email, telefon: a.telefon, role: a.role, status: a.status,
  consent_pada: a.consent_pada, dicipta_pada: a.dicipta_pada, legacy: !a.email,
});

async function maklumatBank(c) {
  const t = await c.store.tab('TETAPAN');
  const o = {};
  for (const r of t) if (TETAPAN_AWAM_AHLI.includes(r.kunci)) o[r.kunci] = r.nilai;
  return o;
}

async function saya(c) {
  const u = c.user;
  const out = {
    email: u.email, nama: u.nama, state: u.state, role: u.role,
    ahli: u.ahli ? { ahli_id: u.ahli.ahli_id, nama: u.ahli.nama, telefon: u.ahli.telefon, status: u.ahli.status } : null,
    super_env: !!u.adaEnv,
  };
  if (u.state === 'AKTIF') out.bank = await maklumatBank(c);
  return out;
}

async function daftar(c) {
  if (c.user.state !== 'BELUM_DAFTAR') throw new Ralat(409, 'Anda sudah mendaftar');
  const b = await c.badan();
  if (b.consent !== true) throw new Ralat(400, 'Sila bersetuju dengan notis perlindungan data (PDPA) untuk mendaftar');
  const nama = teks(b.nama, { nama: 'Nama', wajib: true, max: 100 });
  const telefon = telefonSah(b.telefon, { wajib: true });
  const { AHLI } = await c.store.tabs(['AHLI'], { fresh: true });
  if (indeks(AHLI, 'email').has(c.user.email)) throw new Ralat(409, 'Anda sudah mendaftar');
  const row = {
    ahli_id: uuid(), nama, email: c.user.email, telefon, role: 'AHLI', status: 'MENUNGGU',
    consent_pada: c.sekarang, dicipta_pada: c.sekarang,
  };
  const tx = c.tx();
  tx.ins('AHLI', row);
  tx.audit('daftar', 'AHLI', row.ahli_id, { selepas: { nama, status: 'MENUNGGU' } });
  await tx.commit();
  return { ok: true, state: 'MENUNGGU' };
}

async function kemaskiniSaya(c) {
  const b = await c.badan();
  const telefon = telefonSah(b.telefon, { wajib: true });
  const { AHLI } = await c.store.tabs(['AHLI'], { fresh: true });
  const a = indeks(AHLI, 'ahli_id').get(c.user.ahli_id);
  if (!a) throw new Ralat(404, 'Rekod tidak ditemui');
  const tx = c.tx();
  tx.upd('AHLI', a, { telefon });
  tx.audit('kemaskini_telefon', 'AHLI', a.ahli_id, { sebelum: { telefon: a.telefon }, selepas: { telefon } });
  await tx.commit();
  return { ok: true, telefon };
}

async function senarai(c) {
  const { AHLI } = await c.store.tabs(['AHLI']);
  return { ahli: AHLI.map(awamAhli) };
}

async function tukarStatus(c) {
  const b = await c.badan();
  const tindakan = pilih(b.tindakan, ['lulus', 'tolak', 'nyahaktif', 'aktifkan'], 'Tindakan');
  const id = idSah(c.params.id);
  const { AHLI } = await c.store.tabs(['AHLI'], { fresh: true });
  const t = indeks(AHLI, 'ahli_id').get(id);
  if (!t) throw new Ralat(404, 'Ahli tidak ditemui');
  if (t.ahli_id === c.user.ahli_id) throw new Ralat(400, 'Anda tidak boleh ubah status akaun sendiri');
  if (t.role === 'SUPERADMIN' && c.user.role !== 'SUPERADMIN') throw new Ralat(403, 'Hanya superadmin boleh ubah superadmin');

  let baru;
  if (tindakan === 'lulus') {
    if (t.status !== 'MENUNGGU') throw new Ralat(409, 'Ahli ini bukan dalam status MENUNGGU');
    if (!t.email) throw new Ralat(409, 'Rekod ini tiada email');
    baru = 'AKTIF';
  } else if (tindakan === 'tolak') {
    if (t.status !== 'MENUNGGU') throw new Ralat(409, 'Ahli ini bukan dalam status MENUNGGU');
    baru = 'TIDAK_AKTIF';
  } else if (tindakan === 'nyahaktif') {
    if (t.status === 'TIDAK_AKTIF') throw new Ralat(409, 'Ahli sudah tidak aktif');
    if (t.role === 'SUPERADMIN' && t.status === 'AKTIF' && bilSuper(AHLI) - 1 < 2) {
      throw new Ralat(409, 'Mesti ada sekurang-kurangnya 2 superadmin aktif. Lantik superadmin lain dahulu.');
    }
    baru = 'TIDAK_AKTIF';
  } else {
    if (t.status !== 'TIDAK_AKTIF') throw new Ralat(409, 'Ahli ini sudah aktif');
    baru = t.email ? 'AKTIF' : 'BELUM_DAFTAR';
  }
  const tx = c.tx();
  tx.upd('AHLI', t, { status: baru });
  tx.audit(`ahli_${tindakan}`, 'AHLI', t.ahli_id, { sebelum: { status: t.status }, selepas: { status: baru } });
  await tx.commit();
  return { ok: true, status: baru };
}

async function tukarRole(c) {
  const b = await c.badan();
  const role = pilih(b.role, ENUM.role, 'Role');
  const id = idSah(c.params.id);
  const { AHLI } = await c.store.tabs(['AHLI'], { fresh: true });
  const t = indeks(AHLI, 'ahli_id').get(id);
  if (!t) throw new Ralat(404, 'Ahli tidak ditemui');
  if (t.status !== 'AKTIF' || !t.email) throw new Ralat(409, 'Hanya ahli AKTIF yang sudah log masuk boleh diberi role');
  if (t.role === role) throw new Ralat(409, 'Role sama seperti sedia ada');
  if (t.role === 'SUPERADMIN' && bilSuper(AHLI) - 1 < 2) {
    throw new Ralat(409, 'Mesti ada sekurang-kurangnya 2 superadmin aktif. Lantik superadmin lain dahulu.');
  }
  const tx = c.tx();
  tx.upd('AHLI', t, { role });
  tx.audit('tukar_role', 'AHLI', t.ahli_id, { sebelum: { role: t.role }, selepas: { role } });
  await tx.commit();
  return { ok: true, role };
}

async function sunting(c) {
  const b = await c.badan();
  const id = idSah(c.params.id);
  const { AHLI } = await c.store.tabs(['AHLI'], { fresh: true });
  const t = indeks(AHLI, 'ahli_id').get(id);
  if (!t) throw new Ralat(404, 'Ahli tidak ditemui');
  const patch = {};
  if (b.nama !== undefined) patch.nama = teks(b.nama, { nama: 'Nama', wajib: true, max: 100 });
  if (b.telefon !== undefined) patch.telefon = telefonSah(b.telefon);
  if (!Object.keys(patch).length) throw new Ralat(400, 'Tiada perubahan');
  const tx = c.tx();
  tx.upd('AHLI', t, patch);
  tx.audit('sunting_ahli', 'AHLI', t.ahli_id, { sebelum: { nama: t.nama, telefon: t.telefon }, selepas: patch });
  await tx.commit();
  return { ok: true };
}

// Padankan pendaftar baru (MENUNGGU) dengan rekod lama (BELUM_DAFTAR, tiada email) supaya sejarah yuran melekat.
async function padan(c) {
  const b = await c.badan();
  const dId = idSah(b.daftar_id, 'ID pendaftar');
  const lId = idSah(b.lama_id, 'ID rekod lama');
  const { AHLI } = await c.store.tabs(['AHLI'], { fresh: true });
  const idx = indeks(AHLI, 'ahli_id');
  const d = idx.get(dId), l = idx.get(lId);
  if (!d || !l) throw new Ralat(404, 'Rekod tidak ditemui');
  if (d.status !== 'MENUNGGU' || !d.email || d.role !== 'AHLI') throw new Ralat(409, 'Pendaftar mesti berstatus MENUNGGU (belum diluluskan)');
  if (l.status !== 'BELUM_DAFTAR' || l.email) throw new Ralat(409, 'Rekod lama mesti belum didaftar (tiada email)');
  const tx = c.tx();
  tx.upd('AHLI', l, { email: d.email, telefon: d.telefon || l.telefon, status: 'AKTIF', consent_pada: d.consent_pada, role: 'AHLI' });
  tx.upd('AHLI', d, { email: '', status: 'TIDAK_AKTIF', nama: `${d.nama} [digabung]`.slice(0, 100) });
  tx.audit('padan_ahli', 'AHLI', l.ahli_id, { daftar_id: d.ahli_id, email: d.email, nama_lama: l.nama, nama_daftar: d.nama });
  await tx.commit();
  return { ok: true, ahli_id: l.ahli_id };
}

export const laluan = [
  { m: 'GET', p: '/api/saya', akses: 'sesi', fn: saya },
  { m: 'POST', p: '/api/daftar', akses: 'sesi', tulis: true, fn: daftar },
  { m: 'PATCH', p: '/api/saya', akses: 'ahli', tulis: true, fn: kemaskiniSaya },
  { m: 'GET', p: '/api/ahli', akses: 'admin', fn: senarai },
  { m: 'POST', p: '/api/ahli/padan', akses: 'admin', tulis: true, fn: padan },
  { m: 'POST', p: '/api/ahli/:id/status', akses: 'admin', tulis: true, fn: tukarStatus },
  { m: 'POST', p: '/api/ahli/:id/role', akses: 'super', tulis: true, fn: tukarRole },
  { m: 'PATCH', p: '/api/ahli/:id', akses: 'super', tulis: true, fn: sunting },
];
