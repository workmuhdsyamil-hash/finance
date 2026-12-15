// Klien HTTP ringkas untuk ujian: simpan cookie, hantar Origin.
export const ASAS = process.env.UJI_ASAS || 'http://127.0.0.1:8787';
const MOCK = 'http://127.0.0.1:9099';

export async function mint(email, nama = '', lain = '') {
  const r = await fetch(`${MOCK}/__mock/mint?email=${encodeURIComponent(email)}&name=${encodeURIComponent(nama)}${lain}`);
  return (await r.json()).token;
}
export const mock = {
  async post(p, b) { const r = await fetch(MOCK + p, { method: 'POST', body: JSON.stringify(b ?? {}) }); return r.json(); },
  async get(p) { const r = await fetch(MOCK + p); return r.json(); },
};

export class Klien {
  constructor(email, nama) { this.email = email; this.nama = nama || email.split('@')[0]; this.cookie = ''; }
  async masuk() {
    const credential = await mint(this.email, this.nama);
    const r = await fetch(ASAS + '/api/login', { method: 'POST', headers: { 'content-type': 'application/json', origin: ASAS }, body: JSON.stringify({ credential }) });
    const sc = r.headers.get('set-cookie');
    if (sc) this.cookie = sc.split(';')[0];
    return { status: r.status, body: await r.json() };
  }
  async req(kaedah, path, body, { raw = false, headers = {} } = {}) {
    const h = { origin: ASAS, ...headers };
    if (this.cookie) h.cookie = this.cookie;
    let b;
    if (body instanceof FormData) b = body;
    else if (body !== undefined) { h['content-type'] = 'application/json'; b = JSON.stringify(body); }
    const r = await fetch(ASAS + path, { method: kaedah, headers: h, body: b });
    if (raw) return r;
    const t = await r.text();
    let j; try { j = JSON.parse(t); } catch { j = t; }
    return { status: r.status, body: j };
  }
  get(p, o) { return this.req('GET', p, undefined, o); }
  post(p, b, o) { return this.req('POST', p, b ?? {}, o); }
  patch(p, b) { return this.req('PATCH', p, b); }
  put(p, b) { return this.req('PUT', p, b); }
}
