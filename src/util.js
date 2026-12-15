// Utiliti am: ralat, validasi, tarikh, duit.

export class Ralat extends Error {
  constructor(status, mesej, tambahan) {
    super(mesej);
    this.status = status;
    this.tambahan = tambahan;
  }
}

const MYT = 8 * 3600 * 1000;
export const sekarang = () => new Date().toISOString();
export const hariIni = () => new Date(Date.now() + MYT).toISOString().slice(0, 10);
export const uuid = () => crypto.randomUUID();

export function jsonResp(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', ...headers },
  });
}

// ---------- base64url ----------
export function b64uDariBytes(bytes) {
  let s = '';
  const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function bytesDariB64u(s) {
  s = s.replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
export const b64uTeks = (t) => b64uDariBytes(new TextEncoder().encode(t));
export const teksDariB64u = (s) => new TextDecoder().decode(bytesDariB64u(s));

export function samaSelamat(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export async function sha256Hex(buf) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', buf));
  return [...h].map((x) => x.toString(16).padStart(2, '0')).join('');
}

// ---------- validasi ----------
export function teks(v, { nama = 'Medan', min = 0, max = 200, wajib = false } = {}) {
  if (v === undefined || v === null || v === '') {
    if (wajib) throw new Ralat(400, `${nama} diperlukan`);
    return '';
  }
  if (typeof v !== 'string') throw new Ralat(400, `${nama} mesti teks`);
  const s = v.normalize('NFC').replace(/[\u0000-\u001F\u007F\u2028\u2029]/g, ' ').trim();
  if (wajib && !s) throw new Ralat(400, `${nama} diperlukan`);
  if (s.length < min) throw new Ralat(400, `${nama} terlalu pendek (minimum ${min} aksara)`);
  if (s.length > max) throw new Ralat(400, `${nama} terlalu panjang (maksimum ${max} aksara)`);
  return s;
}

export function pilih(v, senarai, nama = 'Pilihan') {
  if (!senarai.includes(v)) throw new Ralat(400, `${nama} tidak sah`);
  return v;
}

export function idSah(v, nama = 'ID') {
  if (typeof v !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)) {
    throw new Ralat(400, `${nama} tidak sah`);
  }
  return v.toLowerCase();
}

// Duit: terima nombor atau teks nombor, maksimum 2 titik perpuluhan. Pulangkan sen (integer).
export function sen(v, nama = 'Amaun', { min = 1, max = 1_000_000_000 } = {}) {
  if (v === '' || v === null || v === undefined) throw new Ralat(400, `${nama} diperlukan`);
  const n = typeof v === 'number' ? v : Number(String(v).replace(/,/g, '').trim());
  if (!Number.isFinite(n)) throw new Ralat(400, `${nama} mesti nombor`);
  const s = Math.round(n * 100);
  if (Math.abs(n * 100 - s) > 1e-6) throw new Ralat(400, `${nama} maksimum 2 titik perpuluhan`);
  if (s < min) throw new Ralat(400, `${nama} mesti lebih daripada RM0`);
  if (s > max) throw new Ralat(400, `${nama} terlalu besar`);
  return s;
}
export const rmDariSen = (s) => Math.round(s) / 100;
export const senDari = (rm) => Math.round((Number(rm) || 0) * 100);

export function tarikhSah(v, nama = 'Tarikh') {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new Ralat(400, `${nama} mesti format YYYY-MM-DD`);
  const d = new Date(v + 'T00:00:00Z');
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v) throw new Ralat(400, `${nama} tidak wujud`);
  const y = d.getUTCFullYear();
  if (y < 2000 || y > 2100) throw new Ralat(400, `${nama} di luar julat`);
  return v;
}
export function tempohSah(v, nama = 'Tempoh') {
  if (typeof v !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(v)) throw new Ralat(400, `${nama} mesti format YYYY-MM`);
  const y = Number(v.slice(0, 4));
  if (y < 2000 || y > 2100) throw new Ralat(400, `${nama} di luar julat`);
  return v;
}
export function emailSah(v) {
  const e = String(v || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) || e.length > 254) throw new Ralat(400, 'Email tidak sah');
  return e;
}
export function telefonSah(v, { wajib = false } = {}) {
  const s = teks(v, { nama: 'Telefon', max: 20, wajib });
  if (s && !/^\+?[0-9][0-9 \-]{6,18}[0-9]$/.test(s)) throw new Ralat(400, 'No. telefon tidak sah (contoh: 0123456789)');
  return s;
}

export function hariDalamBulan(tempoh) {
  const [y, m] = tempoh.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}
export function tambahBulan(tempoh, n) {
  const [y, m] = tempoh.split('-').map(Number);
  const t = y * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
}
export function bezaBulan(a, b) {
  const [y1, m1] = a.split('-').map(Number);
  const [y2, m2] = b.split('-').map(Number);
  return (y2 - y1) * 12 + (m2 - m1);
}

export const normNama = (s) =>
  String(s || '').normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export async function bacaJson(req, had = 256 * 1024) {
  const ab = await req.arrayBuffer();
  if (ab.byteLength > had) throw new Ralat(413, 'Data terlalu besar');
  if (!ab.byteLength) return {};
  try {
    const o = JSON.parse(new TextDecoder().decode(ab));
    if (o === null || typeof o !== 'object') throw new Error();
    return o;
  } catch {
    throw new Ralat(400, 'Data JSON tidak sah');
  }
}
