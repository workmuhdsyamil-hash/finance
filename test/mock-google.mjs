// Mock Google untuk ujian local: OAuth token, JWKS (ID token Log Masuk Google) dan Sheets API v4 (subset).
// Hanya untuk ujian. Tidak dihantar ke production.
import http from 'node:http';
import crypto from 'node:crypto';

export function mulaMock({ port = 9099, klienId = 'test-client-id', kunciAwamSA }) {
  const kp = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = kp.publicKey.export({ format: 'jwk' });
  const KID = 'kunci-ujian-1';
  const b64u = (b) => Buffer.from(b).toString('base64url');

  let sheets = [];
  let nextId = 1;
  const stat = { permintaan: 0, batchUpdate: 0, batchGet: 0, tokenSA: 0 };
  let gagal429 = 0;

  const cell = (uev) => {
    if (!uev) return {};
    if (uev.numberValue !== undefined) return { v: uev.numberValue, t: 'n' };
    if (uev.stringValue !== undefined) return { v: uev.stringValue, t: 's' };
    if (uev.formulaValue !== undefined) return { v: uev.formulaValue, t: 'f' };
    return {};
  };
  const tajuk = (t) => sheets.find((s) => s.title === t);
  const nilaiLuar = (c) => (c && c.v !== undefined ? c.v : undefined);

  function ruang(s, r, c) { while (s.rows.length <= r) s.rows.push([]); const row = s.rows[r]; while (row.length <= c) row.push({}); return row; }

  function terap(req, salinan) {
    if (req.addSheet) {
      const p = req.addSheet.properties || {};
      if (salinan.some((s) => s.title === p.title)) throw Object.assign(new Error(`Sheet "${p.title}" already exists`), { kod: 400 });
      const id = p.sheetId ?? nextId++;
      if (salinan.some((s) => s.sheetId === id)) throw Object.assign(new Error('duplicate sheetId'), { kod: 400 });
      salinan.push({ sheetId: id, title: p.title, frozen: p.gridProperties?.frozenRowCount || 0, rowCount: p.gridProperties?.rowCount || 1000, colCount: p.gridProperties?.columnCount || 26, rows: [] });
    } else if (req.appendCells) {
      const a = req.appendCells; const s = salinan.find((x) => x.sheetId === a.sheetId);
      if (!s) throw Object.assign(new Error('sheetId tidak wujud'), { kod: 400 });
      for (const r of a.rows) s.rows.push((r.values || []).map((v) => ({ ...cell(v.userEnteredValue), bold: v.userEnteredFormat?.textFormat?.bold })));
    } else if (req.updateCells) {
      const u = req.updateCells; const s = salinan.find((x) => x.sheetId === u.start.sheetId);
      if (!s) throw Object.assign(new Error('sheetId tidak wujud'), { kod: 400 });
      u.rows.forEach((r, i) => (r.values || []).forEach((v, j) => {
        const row = ruang(s, u.start.rowIndex + i, u.start.columnIndex + j);
        row[u.start.columnIndex + j] = cell(v.userEnteredValue);
      }));
    } else if (req.updateSheetProperties) {
      const u = req.updateSheetProperties; const s = salinan.find((x) => x.sheetId === u.properties.sheetId);
      if (u.properties.gridProperties?.frozenRowCount !== undefined) s.frozen = u.properties.gridProperties.frozenRowCount;
    } else throw Object.assign(new Error('permintaan tidak disokong mock: ' + Object.keys(req)[0]), { kod: 400 });
  }

  function nilaiRange(s) {
    const rows = s.rows.map((r) => { const o = r.map(nilaiLuar); while (o.length && o[o.length - 1] === undefined) o.pop(); return o.map((x) => (x === undefined ? '' : x)); });
    while (rows.length && rows[rows.length - 1].length === 0) rows.pop();
    return rows;
  }
  const parseRange = (r) => { const m = r.match(/^'((?:[^']|'')+)'!/); return m ? m[1].replace(/''/g, "'") : r.split('!')[0]; };

  const server = http.createServer(async (req, res) => {
    stat.permintaan++;
    const u = new URL(req.url, `http://127.0.0.1:${port}`);
    const kirim = (kod, o) => { res.writeHead(kod, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
    const badan = await new Promise((ok) => { const b = []; req.on('data', (d) => b.push(d)); req.on('end', () => ok(Buffer.concat(b).toString())); });
    try {
      // ---------- kawalan ujian ----------
      if (u.pathname === '/__mock/reset') { sheets = []; nextId = 1; for (const k in stat) stat[k] = 0; return kirim(200, { ok: true }); }
      if (u.pathname === '/__mock/stat') return kirim(200, stat);
      if (u.pathname === '/__mock/fail') { gagal429 = Number(u.searchParams.get('n') || 0); return kirim(200, { ok: true }); }
      if (u.pathname === '/__mock/mint') {
        const now = Math.floor(Date.now() / 1000);
        const hdr = b64u(JSON.stringify({ alg: 'RS256', kid: KID, typ: 'JWT' }));
        const cl = b64u(JSON.stringify({ iss: u.searchParams.get('iss') || 'https://accounts.google.com', aud: u.searchParams.get('aud') || klienId, email: u.searchParams.get('email'), email_verified: u.searchParams.get('ev') !== 'false', name: u.searchParams.get('name') || '', iat: now, exp: now + Number(u.searchParams.get('exp') || 3600) }));
        const sig = crypto.sign('RSA-SHA256', Buffer.from(`${hdr}.${cl}`), kp.privateKey).toString('base64url');
        return kirim(200, { token: `${hdr}.${cl}.${sig}` });
      }
      if (u.pathname === '/__mock/seed') {
        const d = JSON.parse(badan);
        const s = tajuk(d.title) || (sheets.push({ sheetId: nextId++, title: d.title, frozen: 0, rowCount: 1000, colCount: 26, rows: [] }), sheets[sheets.length - 1]);
        s.rows = d.values.map((r, i) => r.map((v, j) => {
          const c = typeof v === 'number' ? { v, t: 'n' } : v === '' || v === null ? {} : { v, t: 's' };
          const bg = d.bg?.[i]?.[j]; if (bg) c.bg = bg; return c;
        }));
        return kirim(200, { ok: true, sheetId: s.sheetId });
      }
      if (u.pathname === '/__mock/dump') {
        const s = tajuk(u.searchParams.get('title'));
        if (!s) return kirim(404, { ralat: 'tiada' });
        return kirim(200, { frozen: s.frozen, rows: s.rows.map((r) => r.map((c) => (c.v === undefined ? null : { v: c.v, t: c.t }))) });
      }
      if (u.pathname === '/__mock/tulis-masa') { // elak: ganti isi tab terus (simulasi suntingan manual)
        const d = JSON.parse(badan); const s = tajuk(d.title); s.rows[d.r][d.c] = { v: d.v, t: typeof d.v === 'number' ? 'n' : 's' }; return kirim(200, { ok: true });
      }

      // ---------- OAuth & JWKS ----------
      if (u.pathname === '/certs') return kirim(200, { keys: [{ ...jwk, kid: KID, alg: 'RS256', use: 'sig' }] });
      if (u.pathname === '/token') {
        stat.tokenSA++;
        const p = new URLSearchParams(badan); const jwt = p.get('assertion') || '';
        const [h, c, sg] = jwt.split('.');
        const ok = kunciAwamSA && crypto.verify('RSA-SHA256', Buffer.from(`${h}.${c}`), kunciAwamSA, Buffer.from(sg || '', 'base64url'));
        if (!ok) return kirim(400, { error: 'invalid_grant' });
        return kirim(200, { access_token: 'token-mock', expires_in: 3600 });
      }

      // ---------- Sheets ----------
      if (!u.pathname.startsWith('/v4/spreadsheets/')) return kirim(404, { error: { message: 'tiada' } });
      if (req.headers.authorization !== 'Bearer token-mock') return kirim(401, { error: { message: 'unauthorized' } });
      if (gagal429 > 0) { gagal429--; return kirim(429, { error: { message: 'Quota exceeded' } }); }
      const rest = u.pathname.slice('/v4/spreadsheets/'.length);
      const mm = rest.match(/^([^/:]+)(.*)$/); const idSheet = mm[1]; const aksi = mm[2];
      if (decodeURIComponent(idSheet) !== 'testsheet') return kirim(404, { error: { message: 'Requested entity was not found.' } });

      if (!aksi && req.method === 'GET') {
        if (u.searchParams.get('includeGridData') === 'true') {
          const t = parseRange(u.searchParams.get('ranges'));
          const s = tajuk(t); if (!s) return kirim(400, { error: { message: 'Unable to parse range' } });
          const rowData = s.rows.map((r) => ({ values: r.map((c) => ({ formattedValue: c.v === undefined ? undefined : String(c.v), effectiveValue: c.v === undefined ? undefined : (c.t === 'n' ? { numberValue: c.v } : { stringValue: c.v }), effectiveFormat: { backgroundColor: c.bg || { red: 1, green: 1, blue: 1 } } })) }));
          return kirim(200, { sheets: [{ properties: { title: t }, data: [{ startRow: 0, startColumn: 0, rowData }] }] });
        }
        return kirim(200, { sheets: sheets.map((s, i) => ({ properties: { sheetId: s.sheetId, title: s.title, index: i, gridProperties: { rowCount: s.rowCount, columnCount: s.colCount, frozenRowCount: s.frozen } } })) });
      }
      if (aksi === '/values:batchGet') {
        stat.batchGet++;
        const ranges = u.searchParams.getAll('ranges');
        const out = [];
        for (const r of ranges) {
          const s = tajuk(parseRange(r)); if (!s) return kirim(400, { error: { message: `Unable to parse range: ${r}` } });
          const vals = nilaiRange(s);
          out.push({ range: r, majorDimension: 'ROWS', ...(vals.length ? { values: vals } : {}) });
        }
        return kirim(200, { spreadsheetId: 'testsheet', valueRanges: out });
      }
      if (aksi === ':batchUpdate' && req.method === 'POST') {
        stat.batchUpdate++;
        const { requests } = JSON.parse(badan);
        const salinan = structuredClone(sheets); const nid = nextId;
        try { for (const r of requests) terap(r, salinan); } catch (e) { nextId = nid; return kirim(e.kod || 400, { error: { message: e.message } }); }
        sheets = salinan;
        return kirim(200, { spreadsheetId: 'testsheet', replies: requests.map(() => ({})) });
      }
      return kirim(404, { error: { message: 'laluan mock tiada: ' + rest } });
    } catch (e) {
      console.error('mock ralat', e);
      kirim(500, { error: { message: String(e.message) } });
    }
  });

  return new Promise((ok) => server.listen(port, '127.0.0.1', () => ok({ server, tutup: () => server.close(), stat })));
}
