// Jadual laluan API. Setiap laluan ada paras akses: awam | sesi | ahli | admin | super | setup
import * as ahli from './actions/ahli.js';
import * as tabung from './actions/tabung.js';
import * as transaksi from './actions/transaksi.js';
import * as yuran from './actions/yuran.js';
import * as bayaran from './actions/bayaran.js';
import * as glc from './actions/glc.js';
import * as sis from './sistem.js';
import * as migrasi from './migrasi.js';

const sistem = [
  { m: 'POST', p: '/api/setup', akses: 'setup', tulis: true, fn: sis.setup },
  { m: 'GET', p: '/api/sistem/status', akses: 'setup', fn: sis.status },
  { m: 'GET', p: '/api/tetapan', akses: 'ahli', fn: sis.bacaTetapan },
  { m: 'PUT', p: '/api/tetapan', akses: 'super', tulis: true, fn: sis.simpanTetapan },
  { m: 'GET', p: '/api/audit', akses: 'super', fn: sis.senaraiAudit },
  { m: 'GET', p: '/api/backup', akses: 'super', fn: sis.senaraiBackup },
  { m: 'POST', p: '/api/backup', akses: 'super', tulis: true, fn: sis.backupSekarang },
  { m: 'GET', p: '/api/backup/muat-turun', akses: 'super', fn: sis.muatTurunBackup },
  { m: 'GET', p: '/api/arkib-resit', akses: 'super', fn: sis.senaraiArkibResit },
];

export const LALUAN = [
  ...ahli.laluan, ...tabung.laluan, ...transaksi.laluan, ...yuran.laluan, ...bayaran.laluan, ...glc.laluan, ...sistem, ...migrasi.laluan,
].map((r) => {
  const nama = [];
  const re = new RegExp('^' + r.p.replace(/:([a-z_]+)/g, (_, k) => { nama.push(k); return '([^/]+)'; }) + '/?$');
  return { ...r, re, nama, statik: !r.p.includes(':') };
});

export function padanLaluan(method, path) {
  // laluan statik didahulukan supaya /api/ahli/padan tidak ditelan /api/ahli/:id
  for (const pass of [true, false]) {
    for (const r of LALUAN) {
      if (r.m !== method || r.statik !== pass) continue;
      const m = r.re.exec(path);
      if (m) return { ...r, params: Object.fromEntries(r.nama.map((k, i) => [k, decodeURIComponent(m[i + 1])])) };
    }
  }
  return null;
}
