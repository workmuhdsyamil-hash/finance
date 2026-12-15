// Durable Object "Penulis" (SQLite-backed). SATU instance ('utama') mengendalikan semua data:
//  - bacaan: cache dalam memori (konsisten, dibatalkan serta-merta bila ada tulisan)
//  - tulisan: dijalankan SATU demi satu (mutex) supaya dua admin tak timpa data
//  - rate limit: kaunter dalam SQLite
// Worker (src/index.js) hanya semak sesi, Origin, saiz, kemudian hantar ke sini.
import { Store } from './store.js';
import { Ralat, jsonResp, sekarang, hariIni, bacaJson } from './util.js';
import { selesaiPengguna, benar } from './pengguna.js';
import { LALUAN, padanLaluan } from './laluan.js';
import { jalankanBackup } from './sistem.js';

export class Penulis {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.store = new Store(env);
    this.rantai = Promise.resolve();
    ctx.storage.sql.exec(
      'CREATE TABLE IF NOT EXISTS had (kunci TEXT NOT NULL, tetingkap INTEGER NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (kunci, tetingkap))',
    );
  }

  // Giliran tulis: satu demi satu
  giliran(fn) {
    const jalan = this.rantai.then(fn);
    this.rantai = jalan.then(() => {}, () => {});
    return jalan;
  }

  had(kunci, maks, tetingkapMs) {
    const tw = Math.floor(Date.now() / tetingkapMs);
    this.ctx.storage.sql.exec(
      'INSERT INTO had (kunci, tetingkap, n) VALUES (?, ?, 1) ON CONFLICT(kunci, tetingkap) DO UPDATE SET n = n + 1',
      kunci, tw,
    );
    const n = this.ctx.storage.sql.exec('SELECT n FROM had WHERE kunci = ? AND tetingkap = ?', kunci, tw).one().n;
    if (Math.random() < 0.02) this.ctx.storage.sql.exec('DELETE FROM had WHERE tetingkap < ?', tw - 2);
    if (n > maks) throw new Ralat(429, 'Terlalu banyak percubaan. Cuba lagi sebentar lagi.');
  }

  async fetch(request) {
    const url = new URL(request.url);
    try {
      if (url.pathname.startsWith('/__')) return await this.dalaman(request, url);

      const email = request.headers.get('x-pengguna') || '';
      const namaGoogle = decodeURIComponent(request.headers.get('x-nama') || '');
      const ip = request.headers.get('x-ip') || '';
      const laluan = padanLaluan(request.method, url.pathname);
      if (!laluan) throw new Ralat(404, 'Laluan tidak wujud');

      const user = await selesaiPengguna(this.env, this.store, email, namaGoogle);
      if (!benar(laluan.akses, user)) {
        if (!email) throw new Ralat(401, 'Sila log masuk');
        throw new Ralat(403, user.state === 'MENUNGGU' ? 'Akaun anda masih menunggu kelulusan' : 'Anda tiada kebenaran untuk tindakan ini');
      }

      const c = {
        env: this.env, store: this.store, user, ip, req: request, url,
        params: laluan.params,
        query: Object.fromEntries(url.searchParams),
        sekarang: sekarang(), hari: hariIni(),
        badan: (had) => bacaJson(request, had),
        tx: () => this.store.tx(user),
        had: (k, m, w) => this.had(k, m, w),
      };
      const jalan = () => laluan.fn(c);
      const hasil = laluan.tulis ? await this.giliran(jalan) : await jalan();
      return hasil instanceof Response ? hasil : jsonResp(hasil);
    } catch (e) {
      return this.ralat(e);
    }
  }

  ralat(e) {
    if (e instanceof Ralat) return jsonResp({ ralat: e.message, ...(e.tambahan || {}) }, e.status);
    console.error('Ralat dalaman:', e?.stack || e);
    return jsonResp({ ralat: 'Ralat dalaman pelayan. Cuba lagi; jika berulang, hubungi superadmin.' }, 500);
  }

  // Laluan dalaman (hanya Worker boleh panggil melalui binding)
  async dalaman(request, url) {
    if (url.pathname === '/__had') {
      const { kunci, maks, tetingkap } = await request.json();
      this.had(String(kunci), Number(maks), Number(tetingkap));
      return jsonResp({ ok: true });
    }
    if (url.pathname === '/__cron/backup') {
      const h = await this.giliran(() => jalankanBackup(this.env, this.store, { email: 'cron' }));
      return jsonResp(h);
    }
    return jsonResp({ ralat: 'tiada' }, 404);
  }
}
