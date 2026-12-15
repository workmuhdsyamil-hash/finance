// Worker: pintu masuk. Semak sesi, Origin, saiz, rate limit login; selebihnya dihantar ke Durable Object.
import { Ralat, jsonResp, bacaJson } from './util.js';
import { sahkanIdToken } from './google.js';
import { cookieSesi, cookieKosong, bacaSesi } from './sesi.js';

export { Penulis } from './penulis.js';

const HAD_BADAN = 300 * 1024;
const HAD_UPLOAD = 1_600_000;

const tambahHeader = (resp) => {
  const r = new Response(resp.body, resp);
  r.headers.set('X-Content-Type-Options', 'nosniff');
  r.headers.set('Referrer-Policy', 'same-origin');
  r.headers.set('X-Frame-Options', 'DENY');
  if (!r.headers.has('Cache-Control')) r.headers.set('Cache-Control', 'no-store');
  if (!r.headers.has('Content-Security-Policy')) r.headers.set('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
  return r;
};

const utama = (env) => env.PENULIS.get(env.PENULIS.idFromName('utama'));

async function hadDO(env, kunci, maks, tetingkap) {
  const r = await utama(env).fetch('https://do/__had', {
    method: 'POST', body: JSON.stringify({ kunci, maks, tetingkap }),
  });
  if (r.status === 429) throw new Ralat(429, 'Terlalu banyak percubaan. Cuba lagi sebentar lagi.');
}

async function api(request, env, url) {
  const m = request.method;
  const tulis = !['GET', 'HEAD'].includes(m);
  if (!['GET', 'HEAD', 'POST', 'PATCH', 'PUT'].includes(m)) throw new Ralat(405, 'Kaedah tidak dibenarkan');

  if (tulis) {
    const o = request.headers.get('origin');
    if (!o || o !== url.origin) throw new Ralat(403, 'Origin tidak dibenarkan');
  }

  if (url.pathname === '/api/config' && m === 'GET') {
    return jsonResp({ google_client_id: env.GOOGLE_CLIENT_ID || '', nama: 'Sistem Kewangan DPPKKN' });
  }

  const ip = request.headers.get('cf-connecting-ip') || 'tiada-ip';

  if (url.pathname === '/api/login' && m === 'POST') {
    await hadDO(env, `login:${ip}`, 20, 10 * 60_000);
    const { credential } = await bacaJson(request, 8 * 1024);
    const g = await sahkanIdToken(env, credential);
    return jsonResp({ ok: true, email: g.email }, 200, { 'set-cookie': await cookieSesi(env, request, g) });
  }
  if (url.pathname === '/api/logout' && m === 'POST') {
    return jsonResp({ ok: true }, 200, { 'set-cookie': cookieKosong(request) });
  }

  const sesi = await bacaSesi(env, request);
  const awam = url.pathname === '/api/ringkasan' && m === 'GET';
  if (!sesi && !awam) throw new Ralat(401, 'Sila log masuk');

  if (tulis) {
    const len = Number(request.headers.get('content-length'));
    const had = url.pathname === '/api/bayaran' ? HAD_UPLOAD : HAD_BADAN;
    if (!Number.isFinite(len)) throw new Ralat(411, 'Content-Length diperlukan');
    if (len > had) throw new Ralat(413, url.pathname === '/api/bayaran' ? 'Fail terlalu besar (maksimum lebih kurang 1.5 MB)' : 'Data terlalu besar');
  }

  const h = new Headers();
  if (sesi) { h.set('x-pengguna', sesi.email); h.set('x-nama', encodeURIComponent(sesi.nama || '')); }
  h.set('x-ip', ip);
  const ct = request.headers.get('content-type');
  if (ct) h.set('content-type', ct);
  const dlm = new Request(`https://do${url.pathname}${url.search}`, { method: m, headers: h, body: tulis ? request.body : undefined });
  return utama(env).fetch(dlm);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    try {
      return tambahHeader(await api(request, env, url));
    } catch (e) {
      if (e instanceof Ralat) return tambahHeader(jsonResp({ ralat: e.message }, e.status));
      console.error('Worker ralat:', e?.stack || e);
      return tambahHeader(jsonResp({ ralat: 'Ralat dalaman pelayan.' }, 500));
    }
  },
  async scheduled(event, env, ctx) {
    ctx.waitUntil(utama(env).fetch('https://do/__cron/backup', { method: 'POST' }).then(async (r) => {
      if (!r.ok) console.error('Backup cron gagal', r.status, await r.text());
    }));
  },
};
