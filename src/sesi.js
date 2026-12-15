// Cookie session: payload base64url + HMAC-SHA256. HttpOnly, Secure, SameSite=Lax, 12 jam.
import { b64uDariBytes, b64uTeks, teksDariB64u, samaSelamat } from './util.js';

const NAMA = 'dppkkn_sesi';
const TAMAT_SAAT = 12 * 3600;

async function hmac(env, data) {
  if (!env.SESSION_SECRET || String(env.SESSION_SECRET).length < 16) throw new Error('SESSION_SECRET belum diset / terlalu pendek');
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.SESSION_SECRET),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64uDariBytes(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(data)));
}

export async function cookieSesi(env, req, { email, nama }) {
  const bhg = b64uTeks(JSON.stringify({ e: email, n: nama || '', x: Math.floor(Date.now() / 1000) + TAMAT_SAAT }));
  const nilai = `${bhg}.${await hmac(env, bhg)}`;
  return binaCookie(req, nilai, TAMAT_SAAT);
}
export const cookieKosong = (req) => binaCookie(req, '', 0);

function binaCookie(req, nilai, maxAge) {
  const https = new URL(req.url).protocol === 'https:';
  return `${NAMA}=${nilai}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${https ? '; Secure' : ''}`;
}

export async function bacaSesi(env, req) {
  const c = req.headers.get('cookie') || '';
  const m = c.match(new RegExp(`(?:^|;\\s*)${NAMA}=([^;]+)`));
  if (!m) return null;
  const [bhg, sig] = m[1].split('.');
  if (!bhg || !sig) return null;
  if (!samaSelamat(sig, await hmac(env, bhg))) return null;
  try {
    const p = JSON.parse(teksDariB64u(bhg));
    if (typeof p.e !== 'string' || p.x < Date.now() / 1000) return null;
    return { email: p.e, nama: p.n || '' };
  } catch { return null; }
}
