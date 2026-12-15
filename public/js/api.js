// Panggilan API. Papar mesej sebenar dari server; jangan kata berjaya jika server tak sahkan.
export class RalatApi extends Error {
  constructor(status, mesej, data) { super(mesej); this.status = status; this.data = data; }
}

async function panggil(kaedah, url, body) {
  const opt = { method: kaedah, credentials: 'same-origin', headers: {} };
  if (body instanceof FormData) opt.body = body;
  else if (body !== undefined) { opt.headers['content-type'] = 'application/json'; opt.body = JSON.stringify(body); }
  let r;
  try { r = await fetch(url, opt); } catch { throw new RalatApi(0, 'Tiada sambungan ke pelayan. Semak internet anda dan cuba lagi.'); }
  let data = null;
  const ct = r.headers.get('content-type') || '';
  if (ct.includes('application/json')) data = await r.json().catch(() => null);
  if (!r.ok) {
    if (r.status === 401 && !url.startsWith('/api/login')) window.dispatchEvent(new CustomEvent('sesi-tamat'));
    throw new RalatApi(r.status, data?.ralat || `Ralat pelayan (${r.status})`, data);
  }
  return data;
}

export const api = {
  get: (u) => panggil('GET', u),
  post: (u, b = {}) => panggil('POST', u, b),
  patch: (u, b) => panggil('PATCH', u, b),
  put: (u, b) => panggil('PUT', u, b),
  hantarBorang: (u, fd) => panggil('POST', u, fd),
};
