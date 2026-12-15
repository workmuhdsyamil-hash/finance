// F-05 urus tabung, F-03 ringkasan awam
import { Ralat, uuid, teks, pilih, idSah, sen, rmDariSen, hariIni } from '../util.js';
import { indeks } from '../store.js';
import { ENUM } from '../schema.js';
import { totalTabung, ringkasan } from '../kira.js';

async function senarai(c) {
  const { TABUNG, TRANSAKSI } = await c.store.tabs(['TABUNG', 'TRANSAKSI']);
  const jum = await c.store.memo('totalTabung', async () => totalTabung(TRANSAKSI));
  return {
    tabung: TABUNG.map((t) => ({
      tabung_id: t.tabung_id, nama: t.nama, jenis: t.jenis, sasaran_rm: t.sasaran_rm || 0,
      aktif: t.aktif === 'Y', boleh_sumbang: t.boleh_sumbang === 'Y',
      masuk: rmDariSen(jum.get(t.tabung_id)?.masuk || 0), keluar: rmDariSen(jum.get(t.tabung_id)?.keluar || 0),
    })),
  };
}

function sasaran(v) {
  if (v === undefined || v === null || v === '' || Number(v) === 0) return null;
  return rmDariSen(sen(v, 'Sasaran', { min: 1 }));
}

async function tambah(c) {
  const b = await c.badan();
  const nama = teks(b.nama, { nama: 'Nama tabung', wajib: true, max: 60 });
  const jenis = pilih(b.jenis, ENUM.jenisTabung, 'Jenis tabung');
  const { TABUNG } = await c.store.tabs(['TABUNG'], { fresh: true });
  if (TABUNG.some((t) => t.nama.toLowerCase() === nama.toLowerCase())) throw new Ralat(409, 'Nama tabung sudah wujud');
  const row = {
    tabung_id: uuid(), nama, jenis, sasaran_rm: sasaran(b.sasaran_rm), aktif: 'Y',
    boleh_sumbang: b.boleh_sumbang === true || b.boleh_sumbang === 'Y' ? 'Y' : 'N',
  };
  const tx = c.tx();
  tx.ins('TABUNG', row);
  tx.audit('tambah_tabung', 'TABUNG', row.tabung_id, { selepas: row });
  await tx.commit();
  return { ok: true, tabung_id: row.tabung_id };
}

async function kemaskini(c) {
  const b = await c.badan();
  const id = idSah(c.params.id);
  const { TABUNG } = await c.store.tabs(['TABUNG'], { fresh: true });
  const t = indeks(TABUNG, 'tabung_id').get(id);
  if (!t) throw new Ralat(404, 'Tabung tidak ditemui');
  const patch = {};
  if (b.nama !== undefined) {
    patch.nama = teks(b.nama, { nama: 'Nama tabung', wajib: true, max: 60 });
    if (TABUNG.some((x) => x !== t && x.nama.toLowerCase() === patch.nama.toLowerCase())) throw new Ralat(409, 'Nama tabung sudah wujud');
  }
  if (b.sasaran_rm !== undefined) patch.sasaran_rm = sasaran(b.sasaran_rm);
  if (b.aktif !== undefined) patch.aktif = b.aktif ? 'Y' : 'N';
  if (b.boleh_sumbang !== undefined) patch.boleh_sumbang = b.boleh_sumbang ? 'Y' : 'N';
  if (!Object.keys(patch).length) throw new Ralat(400, 'Tiada perubahan');
  const tx = c.tx();
  tx.upd('TABUNG', t, patch);
  tx.audit('kemaskini_tabung', 'TABUNG', id, { sebelum: { nama: t.nama, sasaran_rm: t.sasaran_rm, aktif: t.aktif, boleh_sumbang: t.boleh_sumbang }, selepas: patch });
  await tx.commit();
  return { ok: true };
}

// R-04 Awam: jumlah dan carta sahaja, tiada nama atau butiran item.
async function ringkasanAwam(c) {
  const { TRANSAKSI, TABUNG } = await c.store.tabs(['TRANSAKSI', 'TABUNG']);
  let tahun = c.query.tahun || String(new Date(Date.now() + 8 * 3600e3).getUTCFullYear());
  if (tahun !== 'semua' && !/^\d{4}$/.test(tahun)) throw new Ralat(400, 'Tahun tidak sah');
  const bulan = c.query.bulan || '';
  if (bulan && !/^(0[1-9]|1[0-2])$/.test(bulan)) throw new Ralat(400, 'Bulan tidak sah');
  return c.store.memo(`ringkasan:${tahun}:${bulan}`, async () => ringkasan(TRANSAKSI, TABUNG, { tahun, bulan }));
}

export const laluan = [
  { m: 'GET', p: '/api/ringkasan', akses: 'awam', fn: ringkasanAwam },
  { m: 'GET', p: '/api/tabung', akses: 'ahli', fn: senarai },
  { m: 'POST', p: '/api/tabung', akses: 'admin', tulis: true, fn: tambah },
  { m: 'PATCH', p: '/api/tabung/:id', akses: 'admin', tulis: true, fn: kemaskini },
];
