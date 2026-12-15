// Google: token service account (JWT RS256, WebCrypto) + pengesahan ID token Log Masuk Google.
import { Ralat, b64uDariBytes, b64uTeks, bytesDariB64u, teksDariB64u } from './util.js';

const mem = { token: null, tamat: 0, certs: null, certsTamat: 0 };

export const URL_TOKEN = (env) => env.TOKEN_URL || 'https://oauth2.googleapis.com/token';
const URL_CERTS = (env) => env.CERTS_URL || 'https://www.googleapis.com/oauth2/v3/certs';

// Terima kunci dalam beberapa bentuk: PEM biasa, PEM dengan "\n" literal, atau seluruh fail JSON.
export function normalKunci(raw) {
  let s = String(raw || '').trim();
  if (s.startsWith('{')) {
    try { s = JSON.parse(s).private_key || ''; } catch { /* abaikan */ }
  }
  s = s.replace(/\\n/g, '\n').replace(/\r/g, '');
  return s;
}
export function emailSA(env) {
  const raw = String(env.GOOGLE_SA_EMAIL || '').trim();
  if (raw.startsWith('{')) {
    try { return JSON.parse(raw).client_email || ''; } catch { /* abaikan */ }
  }
  return raw;
}

async function importKunciPrivat(pem) {
  const b64 = pem.replace(/-----[A-Z ]+-----/g, '').replace(/\s+/g, '');
  if (!b64) throw new Ralat(500, 'GOOGLE_SA_PRIVATE_KEY kosong atau tidak sah');
  const der = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  return crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
}

export async function tokenAkses(env) {
  if (mem.token && Date.now() < mem.tamat - 60_000) return mem.token;
  const iat = Math.floor(Date.now() / 1000);
  const hdr = b64uTeks(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const klaim = b64uTeks(JSON.stringify({
    iss: emailSA(env),
    scope: 'https://www.googleapis.com/auth/spreadsheets',
    aud: URL_TOKEN(env),
    iat,
    exp: iat + 3600,
  }));
  const kunci = await importKunciPrivat(normalKunci(env.GOOGLE_SA_PRIVATE_KEY));
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', kunci, new TextEncoder().encode(`${hdr}.${klaim}`));
  const jwt = `${hdr}.${klaim}.${b64uDariBytes(sig)}`;
  const r = await fetch(URL_TOKEN(env), {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwt }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) {
    console.error('token SA gagal', r.status, JSON.stringify(j).slice(0, 300));
    throw new Ralat(502, 'Gagal sambung ke Google (semak GOOGLE_SA_EMAIL dan GOOGLE_SA_PRIVATE_KEY)');
  }
  mem.token = j.access_token;
  mem.tamat = Date.now() + (j.expires_in || 3600) * 1000;
  return mem.token;
}
export const lupaToken = () => { mem.token = null; mem.tamat = 0; };

async function ambilCerts(env, paksa) {
  if (!paksa && mem.certs && Date.now() < mem.certsTamat) return mem.certs;
  const r = await fetch(URL_CERTS(env));
  if (!r.ok) throw new Ralat(502, 'Gagal ambil kunci awam Google');
  const j = await r.json();
  mem.certs = j.keys || [];
  mem.certsTamat = Date.now() + 3600_000;
  return mem.certs;
}

// Sahkan ID token: tandatangan, aud, iss, exp, email_verified.
export async function sahkanIdToken(env, idToken) {
  const gagal = () => new Ralat(401, 'Token Google tidak sah');
  if (typeof idToken !== 'string' || idToken.length > 4096) throw gagal();
  const bhg = idToken.split('.');
  if (bhg.length !== 3) throw gagal();
  let hdr, claims;
  try {
    hdr = JSON.parse(teksDariB64u(bhg[0]));
    claims = JSON.parse(teksDariB64u(bhg[1]));
  } catch { throw gagal(); }
  if (hdr.alg !== 'RS256' || !hdr.kid) throw gagal();

  let jwk = (await ambilCerts(env, false)).find((k) => k.kid === hdr.kid);
  if (!jwk) jwk = (await ambilCerts(env, true)).find((k) => k.kid === hdr.kid);
  if (!jwk) throw gagal();
  const kunci = await crypto.subtle.importKey(
    'jwk', { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: 'RS256', ext: true },
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify'],
  );
  const ok = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5', kunci, bytesDariB64u(bhg[2]), new TextEncoder().encode(`${bhg[0]}.${bhg[1]}`),
  );
  if (!ok) throw gagal();

  const now = Math.floor(Date.now() / 1000);
  if (!env.GOOGLE_CLIENT_ID) throw new Ralat(500, 'GOOGLE_CLIENT_ID belum diset');
  if (claims.aud !== String(env.GOOGLE_CLIENT_ID).trim()) throw gagal();
  if (claims.iss !== 'accounts.google.com' && claims.iss !== 'https://accounts.google.com') throw gagal();
  if (typeof claims.exp !== 'number' || claims.exp + 30 < now) throw new Ralat(401, 'Token Google tamat tempoh, cuba lagi');
  if (typeof claims.iat === 'number' && claims.iat - 300 > now) throw gagal();
  if (claims.email_verified !== true && claims.email_verified !== 'true') throw new Ralat(401, 'Email Google belum disahkan');
  if (typeof claims.email !== 'string') throw gagal();
  return { email: claims.email.trim().toLowerCase(), nama: String(claims.name || '').slice(0, 100) };
}
