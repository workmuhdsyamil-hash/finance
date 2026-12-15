// Lapisan data: Google Sheets sebagai database.
// - Sheets: klien API (retry 429, token)
// - Store : baca tab -> objek (cache 30s), semak header
// - Tx    : kumpul tulisan + AUDIT, hantar sebagai SATU spreadsheets.batchUpdate (atomik)
import { tokenAkses, lupaToken } from './google.js';
import { Ralat, sekarang, uuid } from './util.js';
import { LAJUR, JENIS_LAJUR, NAMA_TAB } from './schema.js';

const TTL_CACHE = 30_000;
const TTL_META = 60_000;
const kutip = (t) => `'${String(t).replace(/'/g, "''")}'`;
const tunggu = (ms) => new Promise((r) => setTimeout(r, ms));

export class Sheets {
  constructor(env) {
    this.env = env;
    this.id = String(env.SHEET_ID || '').trim();
    this.base = `${env.SHEETS_BASE || 'https://sheets.googleapis.com'}/v4/spreadsheets/${encodeURIComponent(this.id)}`;
  }

  async api(path, { method = 'GET', body, query = [] } = {}) {
    if (!this.id) throw new Ralat(500, 'SHEET_ID belum diset');
    const qs = query.length ? '?' + query.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&') : '';
    let dilaras401 = false;
    for (let cuba = 0; ; cuba++) {
      const r = await fetch(this.base + path + qs, {
        method,
        headers: { authorization: `Bearer ${await tokenAkses(this.env)}`, 'content-type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
      });
      if (r.ok) return r.json();
      if (r.status === 401 && !dilaras401) { dilaras401 = true; lupaToken(); continue; }
      if ((r.status === 429 || r.status >= 500) && cuba < 4) { await tunggu(400 * 2 ** cuba + Math.random() * 200); continue; }
      const j = await r.json().catch(() => ({}));
      const msg = j?.error?.message || r.statusText;
      console.error('Sheets API', r.status, method, path, msg);
      if (r.status === 403) throw new Ralat(502, 'Google Sheets tolak akses. Pastikan Sheet dikongsi (Editor) dengan email service account.');
      if (r.status === 404) throw new Ralat(502, 'Sheet tidak ditemui. Semak secret SHEET_ID.');
      if (r.status === 429) throw new Ralat(503, 'Had Google Sheets dicapai. Cuba lagi sebentar lagi.');
      throw new Ralat(502, `Google Sheets: ${msg}`);
    }
  }

  async meta() {
    const j = await this.api('', { query: [['fields', 'sheets.properties(sheetId,title,gridProperties)']] });
    return (j.sheets || []).map((s) => s.properties);
  }
  async batchGet(titles, render = 'UNFORMATTED_VALUE') {
    if (!titles.length) return {};
    const j = await this.api('/values:batchGet', {
      query: [...titles.map((t) => ['ranges', `${kutip(t)}!A:AZ`]), ['valueRenderOption', render], ['majorDimension', 'ROWS']],
    });
    const out = {};
    titles.forEach((t, i) => { out[t] = j.valueRanges?.[i]?.values || []; });
    return out;
  }
  batchUpdate(requests) {
    return this.api(':batchUpdate', { method: 'POST', body: { requests } });
  }
  // Warna latar cell (untuk migrasi Jaulah)
  async gridData(title, julat) {
    const j = await this.api('', {
      query: [
        ['ranges', `${kutip(title)}!${julat}`],
        ['includeGridData', 'true'],
        ['fields', 'sheets(properties.title,data(startRow,startColumn,rowData(values(formattedValue,effectiveValue,effectiveFormat.backgroundColor))))'],
      ],
    });
    return j.sheets?.[0]?.data?.[0] || { rowData: [] };
  }
}

const peta = new WeakMap();
export function indeks(rows, medan) {
  let m = peta.get(rows);
  if (!m) { m = new Map(); peta.set(rows, m); }
  let idx = m.get(medan);
  if (!idx) {
    idx = new Map();
    for (const r of rows) if (r[medan] !== '' && r[medan] != null) idx.set(r[medan], r);
    m.set(medan, idx);
  }
  return idx;
}

function jadiObjek(tab, values) {
  const cols = LAJUR[tab];
  const hdr = values[0] || [];
  for (let i = 0; i < cols.length; i++) {
    if (String(hdr[i] ?? '').trim() !== cols[i]) {
      throw new Ralat(500, `Header tab ${tab} rosak (lajur ${i + 1} sepatutnya "${cols[i]}"). Jangan ubah baris 1 tab sistem.`);
    }
  }
  const jenis = cols.map((c) => JENIS_LAJUR[tab][c]);
  const rows = [];
  for (let r = 1; r < values.length; r++) {
    const a = values[r];
    if (!a || !a.length) continue;
    if (a[0] === undefined || a[0] === '' || a[0] === null) continue;
    const o = { _r: r };
    for (let i = 0; i < cols.length; i++) {
      const v = a[i];
      if (jenis[i] === 'n') o[cols[i]] = v === undefined || v === '' || v === null ? null : Number(v);
      else o[cols[i]] = v === undefined || v === null ? '' : String(v);
    }
    rows.push(o);
  }
  return rows;
}

export class Store {
  constructor(env) {
    this.env = env;
    this.s = new Sheets(env);
    this.cache = new Map();
    this._meta = null;
    this._metaAt = 0;
  }

  async meta(paksa = false) {
    if (paksa || !this._meta || Date.now() - this._metaAt > TTL_META) {
      this._meta = await this.s.meta();
      this._metaAt = Date.now();
    }
    return this._meta;
  }
  async adaTab(title) {
    let m = await this.meta();
    if (!m.some((x) => x.title === title)) m = await this.meta(true);
    return m.some((x) => x.title === title);
  }
  async sheetId(title) {
    let m = await this.meta();
    let p = m.find((x) => x.title === title);
    if (!p) { m = await this.meta(true); p = m.find((x) => x.title === title); }
    if (!p) throw new Ralat(503, `Tab ${title} belum wujud. Jalankan "Setup Sistem" dahulu.`);
    return p.sheetId;
  }

  invalidate(...tabs) {
    this.versi = (this.versi || 0) + 1;
    if (!tabs.length) { this.cache.clear(); return; }
    for (const t of tabs) this.cache.delete(t);
  }

  // Cache hasil kiraan (dibatalkan bila ada tulisan atau lepas 30s)
  async memo(kunci, fn) {
    this.memoPeta = this.memoPeta || new Map();
    const m = this.memoPeta.get(kunci);
    if (m && m.versi === (this.versi || 0) && Date.now() - m.at < TTL_CACHE) return m.nilai;
    const versi = this.versi || 0;
    const nilai = await fn();
    this.memoPeta.set(kunci, { at: Date.now(), versi, nilai });
    if (this.memoPeta.size > 200) this.memoPeta.clear();
    return nilai;
  }

  // Baca tab sistem -> { NAMA: [objek,...] }. fresh = abaikan cache.
  async tabs(names, { fresh = false } = {}) {
    const perlu = names.filter((n) => {
      const c = this.cache.get(n);
      return fresh || !c || Date.now() - c.at > TTL_CACHE;
    });
    if (perlu.length) {
      const m = await this.meta();
      let ada = new Set(m.map((x) => x.title));
      if (perlu.some((n) => !ada.has(n))) ada = new Set((await this.meta(true)).map((x) => x.title));
      for (const n of perlu) {
        if (!ada.has(n)) throw new Ralat(503, `Tab ${n} belum wujud. Superadmin perlu tekan "Setup Sistem" dahulu.`);
      }
      const mentah = await this.s.batchGet(perlu);
      for (const n of perlu) this.cache.set(n, { at: Date.now(), rows: jadiObjek(n, mentah[n]) });
    }
    const out = {};
    for (const n of names) out[n] = this.cache.get(n).rows;
    return out;
  }
  async tab(name, opts) { return (await this.tabs([name], opts))[name]; }

  tx(user) { return new Tx(this, user); }
}

function sel(v, jenis) {
  if (v === null || v === undefined || v === '') return {};
  if (jenis === 'n') {
    const n = Number(v);
    if (!Number.isFinite(n)) throw new Error('nilai duit tidak sah');
    return { userEnteredValue: { numberValue: n } };
  }
  // stringValue: tidak ditafsir sebagai formula
  return { userEnteredValue: { stringValue: String(v).slice(0, 45000) } };
}
export function barisKeSel(tab, obj) {
  return LAJUR[tab].map((c) => sel(obj[c], JENIS_LAJUR[tab][c]));
}

export class Tx {
  constructor(store, user) {
    this.store = store;
    this.user = user;
    this.op = [];
    this.audit_ = [];
    this.tabSentuh = new Set();
  }
  ins(tab, ...objs) {
    if (!objs.length) return;
    this.op.push({ k: 'ins', tab, objs });
    this.tabSentuh.add(tab);
  }
  upd(tab, baris, patch) {
    if (baris?._r === undefined) throw new Error('upd: baris tiada _r');
    this.op.push({ k: 'upd', tab, obj: { ...baris, ...patch } });
    this.tabSentuh.add(tab);
  }
  audit(tindakan, tab, rekodId, butiran) {
    let b = '';
    try { b = JSON.stringify(butiran ?? ''); } catch { b = ''; }
    if (b.length > 3000) b = b.slice(0, 3000) + '…';
    this.audit_.push({
      masa: sekarang(), email: this.user?.email || 'sistem', tindakan, tab, rekod_id: rekodId || '', butiran: b,
    });
  }
  get kosong() { return this.op.length === 0; }

  async commit() {
    if (!this.audit_.length) throw new Error('Tx tanpa AUDIT');
    const reqs = [];
    for (const o of this.op) {
      const sheetId = await this.store.sheetId(o.tab);
      if (o.k === 'ins') {
        reqs.push({ appendCells: { sheetId, rows: o.objs.map((x) => ({ values: barisKeSel(o.tab, x) })), fields: 'userEnteredValue' } });
      } else {
        reqs.push({
          updateCells: {
            start: { sheetId, rowIndex: o.obj._r, columnIndex: 0 },
            rows: [{ values: barisKeSel(o.tab, o.obj) }],
            fields: 'userEnteredValue',
          },
        });
      }
    }
    const idAudit = await this.store.sheetId('AUDIT');
    reqs.push({ appendCells: { sheetId: idAudit, rows: this.audit_.map((a) => ({ values: barisKeSel('AUDIT', a) })), fields: 'userEnteredValue' } });
    try {
      await this.store.s.batchUpdate(reqs);
    } finally {
      this.store.invalidate(...this.tabSentuh, 'AUDIT');
    }
    return { ditulis_pada: Date.now() };
  }
}

// Setup: cipta tab yang belum ada (header + freeze). Pulangkan {dicipta, dilangkau, rosak}.
export async function cipta11Tab(store) {
  const meta = await store.meta(true);
  const ada = new Map(meta.map((m) => [m.title, m]));
  const guna = new Set(meta.map((m) => m.sheetId));
  const dicipta = [], dilangkau = [], rosak = [];
  const reqs = [];
  const lajurJadual = {};
  for (const tab of NAMA_TAB) {
    if (ada.has(tab)) {
      const [hdr] = (await store.s.batchGet([tab]))[tab];
      const betul = LAJUR[tab].every((c, i) => String((hdr || [])[i] ?? '').trim() === c);
      (betul ? dilangkau : rosak).push(tab);
      continue;
    }
    let sid; do { sid = 100000 + Math.floor(Math.random() * 800000); } while (guna.has(sid));
    guna.add(sid);
    lajurJadual[tab] = sid;
    reqs.push({ addSheet: { properties: { sheetId: sid, title: tab, gridProperties: { rowCount: 1000, columnCount: Math.max(LAJUR[tab].length, 8), frozenRowCount: 1 } } } });
    reqs.push({
      appendCells: {
        sheetId: sid,
        rows: [{ values: LAJUR[tab].map((c) => ({ userEnteredValue: { stringValue: c }, userEnteredFormat: { textFormat: { bold: true } } })) }],
        fields: 'userEnteredValue,userEnteredFormat.textFormat.bold',
      },
    });
    dicipta.push(tab);
  }
  if (reqs.length) await store.s.batchUpdate(reqs);
  store.invalidate();
  await store.meta(true);
  return { dicipta, dilangkau, rosak };
}
export { uuid };
