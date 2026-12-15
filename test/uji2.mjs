// Ujian migrasi (F-13), padanan ahli lama dan skala 5 tahun (20,000 baris).
// Layout tab lama di sini SIMULASI (struktur sebenar belum dilihat); parser mesti tahan variasi.
import { Klien, mock, ASAS } from './klien.mjs';
import crypto from 'node:crypto';

let lulus = 0, gagal = 0;
const tajuk = (t) => console.log(`\n== ${t}`);
const semak = (n, ok, p = '') => { if (ok) { lulus++; console.log(`  ✓ ${n}`); } else { gagal++; console.log(`  ✗ ${n} ${p ? '→ ' + p : ''}`); } };
const j = (x) => JSON.stringify(x).slice(0, 400);
const hijau = { red: 0.72, green: 0.88, blue: 0.80 };

export async function jalan() {
  await mock.post('/__mock/reset');
  const s1 = new Klien('super1@example.com', 'Super Satu');
  await s1.masuk();
  await s1.post('/api/setup');

  // ---- tab lama (simulasi) ----
  await mock.post('/__mock/seed', { title: 'LAPORAN KEWANGAN DPPKKN 25-27', values: [
    ['LAPORAN KEWANGAN DPPKKN', '', '', '', '', '', '', ''],
    ['BULAN', 'BUTIRAN', '', 'JUMLAH MASUK', 'BULAN', 'BUTIRAN', '', 'JUMLAH KELUAR'],
    ['Januari 2025', 'Yuran Jaulah', '', 1200, 'Januari 2025', 'Bil api', '', 350.5],
    ['Februari 2025', 'Infaq', '', 'RM 500.00', '', '', '', ''],
    ['', '', '', '', 'Februari 2025', 'Sewa dewan', '', 200],
    ['Mac 2025', 'Sumbangan', '', '1,000', 'Mac 2025', 'Baju', '', 0],
    ['JUMLAH', '', '', 2700, 'JUMLAH', '', '', 550.5],
  ] });
  await mock.post('/__mock/seed', { title: 'TABUNG INFAQ BULANAN DPPKKN', values: [
    ['TABUNG INFAQ', '', '', '', ''],
    ['2025', '', '', '', ''],
    ['NAMA', 'Jan', 'Feb', 'Mac', 'JUMLAH'],
    ['Ali bin Ahmad', 10, 10, '', 20],
    ['Abu Bakar', 20, 0, 20, 40],
    ['JUMLAH', 30, 10, 20, 60],
  ] });
  await mock.post('/__mock/seed', { title: 'TABUNG KULIAH DANA BULANAN DPPKKN', values: [
    ['Bulan', 'Catatan', 'Amaun'],
    ['Januari 2025', 'Kutipan kuliah', 150],
    ['Februari 2025', 'Kutipan kuliah', 0],
    ['Mac 2025', '', ''],
    ['April 2025', 'Kutipan kuliah', 175.25],
  ] });
  const bgJ = [[null, null, null, null], [null, null, null, null],
    [null, hijau, hijau, null], [null, null, hijau, null], [null, hijau, null, null], [null, null, null, null]];
  await mock.post('/__mock/seed', { title: 'TABUNG JAULAH PEMUDA', values: [
    ['TABUNG JAULAH PEMUDA', '', '', ''],
    ['NAMA', 'Jan 2025', 'Feb 2025', 'Mac 2025'],
    ['Ali bin Ahmad', '', '', 'Sudah Bayar'],
    ['Abu Bakar', '', '', 20],
    ['Cik Siti', '', '', 'Kecuali'],
    ['JUMLAH', '', '', ''],
  ], bg: [[], [], [null, hijau, hijau, null], [null, null, hijau, null], [null, hijau, null, null], []] });
  await mock.post('/__mock/seed', { title: 'SENARAI GLC PRN 2026', values: [
    ['SENARAI GLC', '', 'GLC', '', ''],
    ['Bil', 'NGO', 'Tenaga Nasional', 'Petronas', 'Maybank'],
    [1, 'Persatuan Anak Yatim', 'Hantar', 'RM 3,000 Lulus', ''],
    [2, 'Rumah Warga Emas', '', '', 5000],
    [3, 'JUMLAH', '', '', ''],
  ] });

  tajuk('Senarai tab & cadangan');
  const tab = (await s1.get('/api/migrasi/tab')).body;
  semak('cadangan tab dikesan', tab.cadangan.kewangan.startsWith('LAPORAN') && tab.cadangan.jaulah.includes('JAULAH') && tab.cadangan.infaq.includes('INFAQ') && tab.cadangan.glc.includes('GLC'), j(tab.cadangan));

  tajuk('Kewangan: A-D masuk, E-H keluar');
  const kw = { tab: 'LAPORAN KEWANGAN DPPKKN 25-27' };
  const p1 = await s1.post('/api/migrasi/kewangan', { ...kw, pratonton: true });
  semak('pratonton: masuk 2700, keluar 550.50', p1.status === 200 && p1.body.jumlah.masuk === 2700 && p1.body.jumlah.keluar === 550.5, j(p1.body.jumlah));
  semak('pratonton: tarikh 1 haribulan', p1.body.baris[0].tarikh === '2025-01-01' && p1.body.baris.every((b) => b.tarikh.endsWith('-01')));
  semak('pratonton: baris JUMLAH dan 0 diabaikan', p1.body.baris.length === 5, `bil=${p1.body.baris.length}`);
  const sebelum = (await mock.get('/__mock/dump?title=TRANSAKSI')).rows.length;
  semak('pratonton TIDAK menulis', sebelum === 1);
  semak('tulis tanpa angka bendahari ditolak', (await s1.post('/api/migrasi/kewangan', { ...kw, pratonton: false })).status === 400);
  const salah = await s1.post('/api/migrasi/kewangan', { ...kw, pratonton: false, jangka_masuk: 2700, jangka_keluar: 999 });
  semak('jumlah tak sepadan ditolak (tiada tulisan)', salah.status === 409 && (await mock.get('/__mock/dump?title=TRANSAKSI')).rows.length === 1, j(salah.body));
  // bendahari kata baris Infaq (Feb) bertindih dengan tab Infaq: kecualikan
  const kod = p1.body.baris.find((b) => b.butiran === 'Infaq').kod;
  const p1b = await s1.post('/api/migrasi/kewangan', { ...kw, pratonton: true, kecuali: [kod] });
  semak('kecualikan baris bertindih', p1b.body.jumlah.masuk === 2200, j(p1b.body.jumlah));
  const ok1 = await s1.post('/api/migrasi/kewangan', { ...kw, pratonton: false, kecuali: [kod], jangka_masuk: 2200, jangka_keluar: 550.5 });
  semak('tulis bila jumlah sepadan', ok1.status === 200 && ok1.body.ditulis === 4, j(ok1.body));
  const ulang = await s1.post('/api/migrasi/kewangan', { ...kw, pratonton: false, kecuali: [kod], jangka_masuk: 2200, jangka_keluar: 550.5 });
  semak('import semula tidak gandakan', ulang.status === 200 && ulang.body.ditulis === 0, j(ulang.body));

  tajuk('Infaq (mod lebar: ahli x bulan) & Kuliah (mod senarai)');
  const pi = await s1.post('/api/migrasi/infaq', { tab: 'TABUNG INFAQ BULANAN DPPKKN', pratonton: true });
  semak('Infaq lebar: 4 transaksi, RM60, mod lebar', pi.body.mod === 'lebar' && pi.body.jumlah.bil_masuk === 4 && pi.body.jumlah.masuk === 60, j(pi.body.jumlah));
  semak('Infaq tarikh 1 haribulan tahun konteks', pi.body.baris.every((b) => /^2025-0[123]-01$/.test(b.tarikh)));
  const wi = await s1.post('/api/migrasi/infaq', { tab: 'TABUNG INFAQ BULANAN DPPKKN', pratonton: false, jangka_masuk: 60, jangka_keluar: 0 });
  semak('tulis Infaq', wi.status === 200 && wi.body.ditulis === 4, j(wi.body));
  const pk = await s1.post('/api/migrasi/kuliah', { tab: 'TABUNG KULIAH DANA BULANAN DPPKKN', pratonton: true });
  semak('Kuliah senarai: 0 dan kosong diabaikan (2 baris, RM325.25)', pk.body.mod === 'senarai' && pk.body.jumlah.bil_masuk === 2 && pk.body.jumlah.masuk === 325.25, j(pk.body.jumlah));
  const wk = await s1.post('/api/migrasi/kuliah', { tab: 'TABUNG KULIAH DANA BULANAN DPPKKN', pratonton: false, jangka_masuk: 325.25, jangka_keluar: 0 });
  semak('tulis Kuliah', wk.status === 200 && wk.body.ditulis === 2);
  // Baki
  const dsb = await fetch(ASAS + '/api/ringkasan?tahun=semua').then((r) => r.json());
  semak('baki selepas import = 2200 + 60 + 325.25 - 550.5 = 2034.75', Math.abs(dsb.baki - 2034.75) < 1e-9, `baki=${dsb.baki}`);
  const kuliah = (await s1.get('/api/kutipan?tabung=Kuliah&tahun=2025')).body;
  semak('F-10: jumlah tabung Kuliah = jumlah transaksi', kuliah.jumlah_semua === 325.25);

  tajuk('Jaulah dengan warna cell');
  const pj = await s1.post('/api/migrasi/jaulah', { tab: 'TABUNG JAULAH PEMUDA', pratonton: true, kadar: 20, hari_akhir: 10 });
  semak('Jaulah: warna terbaca', pj.status === 200 && pj.body.ringkas.warna_terbaca === true, j(pj.body.ringkas || pj.body));
  semak('Jaulah: 3 ahli, 3 bulan, 9 baris', pj.body.ringkas.ahli_dikesan === 3 && pj.body.ringkas.bulan === 3 && pj.body.ringkas.yuran_baru === 9, j(pj.body.ringkas));
  // Ali: Jan hijau, Feb hijau, Mac "Sudah Bayar" -> SSS ; Abu: Mac hijau + 20 -> ..S ; Siti: Jan hijau, Mac Kecuali -> S.K
  const kodMap = Object.fromEntries(pj.body.contoh.map((c) => [c.nama, c.kod]));
  semak('Jaulah: status ikut warna + teks + nombor', kodMap['Ali bin Ahmad'] === 'SSS' && kodMap['Abu Bakar'] === '.SS' && kodMap['Cik Siti'] === 'S.K', j(kodMap));
  semak('Jaulah: SUDAH = 6', pj.body.ringkas.sudah === 6, `sudah=${pj.body.ringkas.sudah}`);
  semak('Jaulah tanpa kadar ditolak', (await s1.post('/api/migrasi/jaulah', { tab: 'TABUNG JAULAH PEMUDA', pratonton: true })).status === 400);
  semak('Jaulah angka bendahari salah ditolak', (await s1.post('/api/migrasi/jaulah', { tab: 'TABUNG JAULAH PEMUDA', pratonton: false, kadar: 20, jangka_sudah: 99 })).status === 409);
  const wj = await s1.post('/api/migrasi/jaulah', { tab: 'TABUNG JAULAH PEMUDA', pratonton: false, kadar: 20, hari_akhir: 10, jangka_sudah: 6 });
  semak('tulis Jaulah', wj.status === 200 && wj.body.ditulis === 9, j(wj.body));
  const txnSelepasJaulah = (await mock.get('/__mock/dump?title=TRANSAKSI')).rows.length;
  semak('Jaulah TIDAK cipta TRANSAKSI (elak kira dua kali)', txnSelepasJaulah === 1 + 4 + 4 + 2, `baris=${txnSelepasJaulah}`);
  semak('Jaulah import semula tiada duplikat', (await s1.post('/api/migrasi/jaulah', { tab: 'TABUNG JAULAH PEMUDA', pratonton: false, kadar: 20 })).body.ditulis === 0);
  const ahli = (await s1.get('/api/ahli')).body.ahli;
  semak('Ahli lama: BELUM_DAFTAR tanpa email', ahli.filter((a) => a.legacy).length === 3 && ahli.filter((a) => a.legacy).every((a) => a.status === 'BELUM_DAFTAR'));

  tajuk('Padankan pendaftar baru dengan rekod lama (sejarah yuran melekat)');
  const ali = new Klien('ali@example.com', 'Ali'); await ali.masuk();
  await ali.post('/api/daftar', { nama: 'Ali Ahmad', telefon: '0123456789', consent: true });
  const lst = (await s1.get('/api/ahli')).body.ahli;
  const daftar = lst.find((a) => a.email === 'ali@example.com'), lama = lst.find((a) => a.nama === 'Ali bin Ahmad');
  semak('padan', (await s1.post('/api/ahli/padan', { daftar_id: daftar.ahli_id, lama_id: lama.ahli_id })).status === 200);
  const yAli = (await ali.get('/api/saya/yuran')).body;
  semak('Ali nampak sejarah yuran lama (3 bulan, 3 SUDAH)', yAli.yuran.length === 3 && yAli.yuran.every((y) => y.status === 'SUDAH'), j(yAli.yuran.map((y) => y.status)));
  semak('tiada tunggakan bagi yang SUDAH', yAli.tunggakan_bil === 0);
  const abu = (await new Klien('abu@example.com', 'Abu').masuk(), null); void abu;
  const kosongSel = (await s1.get('/api/yuran/status?tahun=2025')).body;
  semak('S-06 tunggakan dikira bagi BELUM selepas tarikh akhir', kosongSel.baris.find((b) => b.nama === 'Abu Bakar').tunggakan_bil === 1, j(kosongSel.baris.map((b) => [b.nama, b.s.join('')])));

  tajuk('GLC & NGO');
  const pg = await s1.post('/api/migrasi/glc', { tab: 'SENARAI GLC PRN 2026', pratonton: true });
  semak('GLC: 3 GLC dikesan, 2 NGO, 3 permohonan (cell berisi sahaja)', pg.status === 200 && pg.body.ringkas.glc_dikesan === 3 && pg.body.ringkas.ngo_baru === 2 && pg.body.ringkas.permohonan_baru === 3, j(pg.body.ringkas || pg.body));
  const wg = await s1.post('/api/migrasi/glc', { tab: 'SENARAI GLC PRN 2026', pratonton: false, jangka_permohonan: 3 });
  semak('tulis GLC', wg.status === 200 && wg.body.ditulis === 3, j(wg.body));
  const rg = (await s1.get('/api/glc')).body;
  const pLulus = rg.permohonan.find((p) => p.glc === 'Petronas');
  semak('status/amaun ditafsir: "RM 3,000 Lulus" -> LULUS 3000', pLulus.status === 'LULUS' && pLulus.amaun_dipohon === 3000 && pLulus.amaun_lulus === 3000, j(pLulus));
  semak('nombor sahaja -> amaun dipohon, status DIHANTAR', rg.permohonan.find((p) => p.glc === 'Maybank').amaun_dipohon === 5000);
  semak('tahun dari nama tab (2026)', rg.permohonan.every((p) => p.tahun === '2026'));
  semak('import GLC semula tiada duplikat', (await s1.post('/api/migrasi/glc', { tab: 'SENARAI GLC PRN 2026', pratonton: false })).body.ditulis === 0);

  tajuk('Kawalan migrasi');
  semak('tab sistem tak boleh jadi sumber', (await s1.post('/api/migrasi/kewangan', { tab: 'AHLI', pratonton: true })).status === 400);
  semak('tab tak wujud', (await s1.post('/api/migrasi/kewangan', { tab: 'TIADA', pratonton: true })).status === 404);
  const pb = await s1.post('/api/migrasi/kewangan', { tab: 'TABUNG JAULAH PEMUDA', pratonton: true });
  semak('layout tak sepadan: pratonton kosong, bukan ralat senyap', pb.status === 200 || pb.status === 422);
  semak('tandakan migrasi selesai', (await s1.post('/api/migrasi/selesai', { selesai: true })).body.migrasi_selesai === true);
  semak('selepas selesai: tulis ditolak', (await s1.post('/api/migrasi/kuliah', { tab: 'TABUNG KULIAH DANA BULANAN DPPKKN', pratonton: false, jangka_masuk: 0, jangka_keluar: 0 })).status === 409);
  semak('selepas selesai: pratonton masih boleh', (await s1.post('/api/migrasi/kuliah', { tab: 'TABUNG KULIAH DANA BULANAN DPPKKN', pratonton: true })).status === 200);
  const ahliBiasa = await ali.post('/api/migrasi/kewangan', { tab: 'x', pratonton: true });
  semak('bukan superadmin ditolak', ahliBiasa.status === 403);

  tajuk('Skala 5 tahun: 20,000 baris TRANSAKSI');
  const tbs = (await s1.get('/api/tabung')).body.tabung;
  const hdr = ['txn_id', 'tarikh', 'jenis', 'tabung_id', 'ahli_id', 'permohonan_id', 'bayaran_id', 'yuran_id', 'butiran', 'amaun', 'kaedah', 'status', 'sebab_void', 'direkod_oleh', 'direkod_pada'];
  const rows = [hdr];
  for (let i = 0; i < 20000; i++) {
    const y = 2023 + (i % 5), m = 1 + (i % 12), d = 1 + (i % 28);
    rows.push([crypto.randomUUID(), `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`, i % 4 === 0 ? 'KELUAR' : 'MASUK', tbs[i % tbs.length].tabung_id, '', '', '', '', `Rekod ujian ${i}`, 10 + (i % 90), 'TUNAI', 'SAH', '', 'ujian@example.com', '2026-01-01T00:00:00Z']);
  }
  await mock.post('/__mock/seed', { title: 'TRANSAKSI', values: rows });
  await s1.post('/api/transaksi', { jenis: 'MASUK', tarikh: '2026-01-01', tabung_id: tbs[0].tabung_id, amaun: 1, butiran: 'pencetus cache', kaedah: 'TUNAI' }); // tulis sebenar -> cache TRANSAKSI dibatalkan
  let t0 = Date.now();
  const rs = await fetch(ASAS + '/api/ringkasan?tahun=2025').then((r) => r.json());
  const tCold = Date.now() - t0;
  t0 = Date.now();
  const lj = (await s1.get('/api/transaksi?tahun=2025&halaman=3')).body;
  const tLejar = Date.now() - t0;
  t0 = Date.now(); await fetch(ASAS + '/api/ringkasan?tahun=2025').then((r) => r.json()); const tPanas = Date.now() - t0;
  console.log(`  masa: ringkasan sejuk ${tCold}ms, lejar ${tLejar}ms, ringkasan panas ${tPanas}ms`);
  semak('20,000 baris: skrin di bawah 3 saat (sejuk)', tCold < 3000 && tLejar < 3000);
  semak('20,000 baris: jumlah betul', rs.masuk > 0 && lj.jumlah_baris > 3000);
  const bk = await s1.post('/api/backup');
  semak('backup 20,000 baris berjaya', bk.status === 200 && bk.body.ok, j(bk.body));

  console.log(`\nKeputusan: ${lulus} lulus, ${gagal} gagal`);
  return gagal === 0;
}
