// S-13: setup, status, tetapan, audit, backup, arkib resit (F-12, F-14)
import { Ralat, uuid, teks, hariIni, sekarang } from './util.js';
import { cipta11Tab } from './store.js';
import { indeks } from './store.js';
import { NAMA_TAB, SEED_TABUNG, VERSI_SKEMA, TETAPAN_BOLEH_EDIT, TETAPAN_AWAM_AHLI } from './schema.js';
import { senaraiSuper } from './pengguna.js';

const HAD_KV_BYTE = 1024 * 1024 * 1024;
const TETAPAN_ASAL = { nama_bank: '', no_akaun: '', nama_akaun: '', versi_skema: VERSI_SKEMA, migrasi_selesai: 'N', kaunter_resit: '' };

// ---------------- Setup Sistem (BSD seksyen 6) ----------------
export async function setup(c) {
  const supers = senaraiSuper(c.env);
  const { dicipta, dilangkau, rosak } = await cipta11Tab(c.store);
  if (rosak.length) {
    throw new Ralat(409, `Header tab ${rosak.join(', ')} tidak sepadan dengan skema. Setup berhenti supaya tiada data ditimpa. Betulkan baris 1 tab tersebut atau namakan semula tab itu, kemudian cuba lagi.`);
  }
  const tx = c.tx();
  const lapor = { tab_dicipta: dicipta, tab_dilangkau: dilangkau, seed: [] };

  const { TABUNG, TETAPAN, AHLI } = await c.store.tabs(['TABUNG', 'TETAPAN', 'AHLI'], { fresh: true });
  if (dicipta.includes('TABUNG') || TABUNG.length === 0) {
    tx.ins('TABUNG', ...SEED_TABUNG.map((t) => ({ tabung_id: uuid(), nama: t.nama, jenis: t.jenis, sasaran_rm: null, aktif: 'Y', boleh_sumbang: t.boleh_sumbang })));
    lapor.seed.push(`TABUNG: ${SEED_TABUNG.length} tabung`);
  }
  const adaKunci = new Set(TETAPAN.map((t) => t.kunci));
  const tetBaru = Object.entries(TETAPAN_ASAL).filter(([k]) => !adaKunci.has(k)).map(([kunci, nilai]) => ({ kunci, nilai }));
  if (tetBaru.length) { tx.ins('TETAPAN', ...tetBaru); lapor.seed.push(`TETAPAN: ${tetBaru.map((t) => t.kunci).join(', ')}`); }

  const emailAda = indeks(AHLI, 'email');
  const adminBaru = [];
  for (const e of supers) {
    if (emailAda.has(e)) continue;
    adminBaru.push({
      ahli_id: uuid(), nama: (e === c.user.email && c.user.nama) ? c.user.nama.slice(0, 100) : e.split('@')[0].slice(0, 100), email: e, telefon: '',
      role: 'SUPERADMIN', status: 'AKTIF', consent_pada: '', dicipta_pada: c.sekarang,
    });
  }
  if (adminBaru.length) { tx.ins('AHLI', ...adminBaru); lapor.seed.push(`AHLI (superadmin): ${adminBaru.map((a) => a.email).join(', ')}`); }

  tx.audit('setup', 'TETAPAN', '', lapor);
  await tx.commit();
  const amaran = [];
  if (supers.length < 2) amaran.push('SUPERADMIN_EMAILS kurang daripada 2 email. PRD mahu sekurang-kurangnya 2 superadmin.');
  return { ok: true, ...lapor, amaran };
}

// ---------------- Status & semakan ----------------
async function penggunaanKv(env) {
  let bait = 0, bil = 0, cursor;
  for (let i = 0; i < 20; i++) {
    const r = await env.FAIL.list({ prefix: 'resit/', cursor, limit: 1000 });
    for (const k of r.keys) { bil++; bait += Number(k.metadata?.saiz) || 0; }
    if (r.list_complete) break;
    cursor = r.cursor;
  }
  const peratus = Math.round((bait / HAD_KV_BYTE) * 1000) / 10;
  return { resit_bil: bil, resit_bait: bait, had_bait: HAD_KV_BYTE, peratus, amaran: peratus >= 70 };
}

export async function status(c) {
  const env = c.env;
  const semak = {
    SHEET_ID: !!env.SHEET_ID, GOOGLE_SA_EMAIL: !!env.GOOGLE_SA_EMAIL, GOOGLE_SA_PRIVATE_KEY: !!env.GOOGLE_SA_PRIVATE_KEY,
    SESSION_SECRET: !!env.SESSION_SECRET, SUPERADMIN_EMAILS: senaraiSuper(env).length, GOOGLE_CLIENT_ID: !!env.GOOGLE_CLIENT_ID, KV_FAIL: !!env.FAIL,
  };
  const out = { semak, versi_skema_kod: VERSI_SKEMA, bootstrap: c.user.state === 'BOOTSTRAP' };
  try {
    const meta = await c.store.meta(true);
    const ada = new Set(meta.map((m) => m.title));
    out.sheet = { ok: true, tab_semua: meta.map((m) => m.title) };
    out.tab = { ada: NAMA_TAB.filter((t) => ada.has(t)), tiada: NAMA_TAB.filter((t) => !ada.has(t)) };
    out.setup_selesai = out.tab.tiada.length === 0;
  } catch (e) {
    out.sheet = { ok: false, ralat: e.message };
    out.setup_selesai = false;
  }
  if (out.setup_selesai) {
    const { TETAPAN, AHLI } = await c.store.tabs(['TETAPAN', 'AHLI']);
    out.tetapan = Object.fromEntries(TETAPAN.map((t) => [t.kunci, t.nilai]));
    out.superadmin_aktif = AHLI.filter((a) => a.role === 'SUPERADMIN' && a.status === 'AKTIF').length;
  }
  if (env.FAIL) { try { out.kv = await penggunaanKv(env); } catch (e) { out.kv = { ralat: e.message }; } }
  return out;
}

// ---------------- Tetapan ----------------
export async function bacaTetapan(c) {
  const { TETAPAN } = await c.store.tabs(['TETAPAN']);
  const admin = c.user.role === 'ADMIN' || c.user.role === 'SUPERADMIN';
  const o = {};
  for (const t of TETAPAN) if (admin || TETAPAN_AWAM_AHLI.includes(t.kunci)) o[t.kunci] = t.nilai;
  return { tetapan: o, boleh_edit: c.user.role === 'SUPERADMIN' };
}
export async function simpanTetapan(c) {
  const b = await c.badan();
  const { TETAPAN } = await c.store.tabs(['TETAPAN'], { fresh: true });
  const tx = c.tx();
  const perubahan = {};
  for (const k of TETAPAN_BOLEH_EDIT) {
    if (b[k] === undefined) continue;
    const nilai = teks(b[k], { nama: k, max: k === 'no_akaun' ? 40 : 100 });
    const baris = TETAPAN.find((t) => t.kunci === k);
    if (baris) { if (baris.nilai !== nilai) { tx.upd('TETAPAN', baris, { nilai }); perubahan[k] = { sebelum: baris.nilai, selepas: nilai }; } }
    else { tx.ins('TETAPAN', { kunci: k, nilai }); perubahan[k] = { selepas: nilai }; }
  }
  if (!Object.keys(perubahan).length) return { ok: true, tiada_perubahan: true };
  tx.audit('simpan_tetapan', 'TETAPAN', '', perubahan);
  await tx.commit();
  return { ok: true };
}

// ---------------- Audit (F-12) ----------------
export async function senaraiAudit(c) {
  const { AUDIT } = await c.store.tabs(['AUDIT']);
  const q = String(c.query.q || '').toLowerCase().slice(0, 60);
  let rows = AUDIT;
  if (q) rows = rows.filter((a) => `${a.email} ${a.tindakan} ${a.tab} ${a.rekod_id}`.toLowerCase().includes(q));
  const per = 100;
  const halaman = Math.max(1, parseInt(c.query.halaman, 10) || 1);
  const total = rows.length;
  const mula = Math.max(0, total - halaman * per);
  const tamat = total - (halaman - 1) * per;
  return { jumlah: total, halaman, per_halaman: per, baris: rows.slice(mula, tamat).reverse().map(({ _r, ...x }) => x) };
}

// ---------------- Backup (F-14) ----------------
async function gzip(teksJson) {
  return new Response(new Blob([teksJson]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
}
async function gunzip(buf) {
  return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
}
async function eksportSemua(store) {
  const mentah = await store.s.batchGet(NAMA_TAB);
  return JSON.stringify({ sistem: 'DPPKKN Kewangan', versi_skema: VERSI_SKEMA, dibuat_pada: sekarang(), tab: mentah });
}
export async function jalankanBackup(env, store, user) {
  if (!(await store.adaTab('AUDIT'))) return { ok: false, mesej: 'Sistem belum disetup, backup dilangkau' };
  const json = await eksportSemua(store);
  const gz = await gzip(json);
  const bulan = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 7);
  const kunci = `backup/${bulan}`;
  await env.FAIL.put(kunci, gz, { metadata: { saiz_asal: json.length, dibuat_pada: sekarang(), saiz: gz.byteLength } });
  const senarai = (await env.FAIL.list({ prefix: 'backup/' })).keys.map((k) => k.name).sort();
  const buang = senarai.slice(0, Math.max(0, senarai.length - 12));
  for (const k of buang) await env.FAIL.delete(k);
  const tx = store.tx(user);
  tx.audit('backup', 'SISTEM', kunci, { saiz_asal: json.length, saiz_mampat: gz.byteLength, dibuang: buang });
  await tx.commit();
  return { ok: true, kunci, saiz: gz.byteLength, dibuang: buang };
}
export async function backupSekarang(c) { return jalankanBackup(c.env, c.store, c.user); }
export async function senaraiBackup(c) {
  const r = await c.env.FAIL.list({ prefix: 'backup/' });
  return { backup: r.keys.map((k) => ({ kunci: k.name, saiz: k.metadata?.saiz || 0, dibuat_pada: k.metadata?.dibuat_pada || '' })).sort((a, b) => b.kunci.localeCompare(a.kunci)) };
}
export async function muatTurunBackup(c) {
  let isi, nama;
  if (c.query.semasa === '1') {
    isi = await eksportSemua(c.store);
    nama = `dppkkn-backup-${hariIni()}.json`;
  } else {
    const k = String(c.query.kunci || '');
    if (!/^backup\/\d{4}-\d{2}$/.test(k)) throw new Ralat(400, 'Kunci backup tidak sah');
    const r = await c.env.FAIL.get(k, 'arrayBuffer');
    if (!r) throw new Ralat(404, 'Backup tidak ditemui');
    isi = await gunzip(r);
    nama = `dppkkn-${k.replace('/', '-')}.json`;
  }
  return new Response(isi, { headers: {
    'content-type': 'application/json; charset=utf-8', 'content-disposition': `attachment; filename="${nama}"`,
    'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff',
  } });
}

// Senarai resit setahun (untuk muat turun arkib di browser)
export async function senaraiArkibResit(c) {
  const tahun = String(c.query.tahun || '');
  if (!/^\d{4}$/.test(tahun)) throw new Ralat(400, 'Tahun tidak sah');
  const { BAYARAN, AHLI } = await c.store.tabs(['BAYARAN', 'AHLI']);
  const aIdx = indeks(AHLI, 'ahli_id');
  const baris = BAYARAN.filter((b) => b.resit_key.startsWith(`resit/${tahun}/`))
    .map((b) => ({ bayaran_id: b.bayaran_id, no_resit: b.no_resit, ahli: aIdx.get(b.ahli_id)?.nama || '', tarikh_bayar: b.tarikh_bayar, status: b.status }));
  return { tahun, bilangan: baris.length, baris };
}
