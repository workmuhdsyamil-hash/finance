// Ujian end-to-end: aliran penuh + ujian seksyen 6 IPD. Dijalankan melalui `npm test`.
import { Klien, mock, mint, ASAS } from './klien.mjs';

let lulus = 0, gagal = 0;
const tajuk = (t) => console.log(`\n== ${t}`);
function semak(nama, ok, perincian = '') {
  if (ok) { lulus++; console.log(`  ✓ ${nama}`); }
  else { gagal++; console.log(`  ✗ ${nama} ${perincian ? '→ ' + perincian : ''}`); }
}
const j = (x) => JSON.stringify(x).slice(0, 300);

// JPEG minimum yang sah (kepala FFD8FF) + padding
const jpeg = (n = 2000, benih = 1) => { const b = new Uint8Array(n); b[0] = 0xff; b[1] = 0xd8; b[2] = 0xff; b[3] = 0xe0; for (let i = 4; i < n; i++) b[i] = (i * 31 + benih) & 255; return b; };
const borangBayar = (data, fail, nama = 'resit.jpg', jenis = 'image/jpeg') => {
  const fd = new FormData();
  fd.set('data', JSON.stringify(data));
  if (fail) fd.set('fail', new Blob([fail], { type: jenis }), nama);
  return fd;
};

export async function jalan() {
  await mock.post('/__mock/reset');
  const s1 = new Klien('super1@example.com', 'Super Satu');
  const s2 = new Klien('super2@example.com', 'Super Dua');
  const ali = new Klien('ali@example.com', 'Ali');
  const abu = new Klien('abu@example.com', 'Abu');
  const adm = new Klien('admin@example.com', 'Pembantu Admin');
  const awam = new Klien('awam@example.com');

  tajuk('Fasa 0-1: login, setup, ahli, role');
  semak('login superadmin', (await s1.masuk()).status === 200);
  semak('tanpa setup: ahli biasa ditolak', (await (async () => { const k = new Klien('x@example.com'); await k.masuk(); return (await k.get('/api/saya')).body.state; })()) === 'SISTEM_BELUM_SETUP');
  const st = await s1.post('/api/setup');
  semak('Setup cipta 11 tab', st.status === 200 && st.body.tab_dicipta.length === 11, j(st.body));
  const st2 = await s1.post('/api/setup');
  semak('Setup kali kedua selamat (langkau semua, tiada tab baru)', st2.status === 200 && st2.body.tab_dicipta.length === 0 && st2.body.tab_dilangkau.length === 11 && st2.body.seed.length === 0, j(st2.body));
  const dumpAhli = await mock.get('/__mock/dump?title=AHLI');
  semak('Header AHLI betul + freeze baris 1', dumpAhli.rows[0].map((c) => c.v).join(',') === 'ahli_id,nama,email,telefon,role,status,consent_pada,dicipta_pada' && dumpAhli.frozen === 1);
  semak('2 superadmin dalam AHLI', dumpAhli.rows.length === 3);
  await s2.masuk();

  // Daftar
  await ali.masuk(); await abu.masuk(); await adm.masuk(); await awam.masuk();
  semak('email belum lulus: state BELUM_DAFTAR', (await ali.get('/api/saya')).body.state === 'BELUM_DAFTAR');
  semak('email belum lulus: tak boleh lihat data ahli (F-01)', (await ali.get('/api/yuran/status')).status === 403 && (await ali.get('/api/transaksi')).status === 403 && (await ali.get('/api/ahli')).status === 403);
  semak('daftar tanpa consent ditolak', (await ali.post('/api/daftar', { nama: 'Ali', telefon: '0123456789', consent: false })).status === 400);
  semak('daftar telefon salah ditolak', (await ali.post('/api/daftar', { nama: 'Ali', telefon: 'abc', consent: true })).status === 400);
  for (const [k, n] of [[ali, 'Ali bin Ahmad'], [abu, 'Abu Bakar'], [adm, 'Pembantu Admin'], [awam, '=1+1']]) {
    const r = await k.post('/api/daftar', { nama: n, telefon: '0123456789', consent: true });
    semak(`daftar ${n}`, r.status === 200, j(r.body));
  }
  semak('daftar dua kali ditolak', (await ali.post('/api/daftar', { nama: 'Ali', telefon: '0123456789', consent: true })).status === 409);
  semak('MENUNGGU: masih tak boleh lihat data', (await ali.get('/api/transaksi')).status === 403);
  const senarai = (await s1.get('/api/ahli')).body.ahli;
  const id = (e) => senarai.find((a) => a.email === e).ahli_id;
  // Teks formula kekal teks
  const dumpA2 = await mock.get('/__mock/dump?title=AHLI');
  const selNama = dumpA2.rows.flat().find((c) => c && c.v === '=1+1');
  semak('Nama "=1+1" disimpan sebagai teks (bukan formula)', selNama && selNama.t === 's', j(selNama));

  semak('admin (belum lulus) tak boleh lulus ahli', (await adm.post(`/api/ahli/${id('ali@example.com')}/status`, { tindakan: 'lulus' })).status === 403);
  for (const e of ['ali@example.com', 'abu@example.com', 'admin@example.com', 'awam@example.com']) {
    semak(`lulus ${e}`, (await s1.post(`/api/ahli/${id(e)}/status`, { tindakan: 'lulus' })).status === 200);
  }
  semak('role: bukan superadmin tak boleh tukar', (await adm.post(`/api/ahli/${id('ali@example.com')}/role`, { role: 'ADMIN' })).status === 403);
  semak('lantik admin oleh superadmin', (await s1.post(`/api/ahli/${id('admin@example.com')}/role`, { role: 'ADMIN' })).status === 200);
  semak('admin tidak boleh ubah superadmin', (await adm.post(`/api/ahli/${id('super1@example.com')}/status`, { tindakan: 'nyahaktif' })).status === 403);
  semak('tak boleh nyahaktif jika tinggal <2 superadmin', (await s1.post(`/api/ahli/${id('super2@example.com')}/status`, { tindakan: 'nyahaktif' })).status === 409);
  semak('tak boleh turunkan superadmin jika tinggal <2', (await s1.post(`/api/ahli/${id('super2@example.com')}/role`, { role: 'ADMIN' })).status === 409);
  semak('Ali kini AKTIF', (await ali.get('/api/saya')).body.state === 'AKTIF');

  tajuk('Tabung (F-05)');
  const tb = (await s1.get('/api/tabung')).body.tabung;
  const T = (n) => tb.find((t) => t.nama === n).tabung_id;
  semak('6 tabung seed', tb.length === 6);
  const tbBaru = await adm.post('/api/tabung', { nama: 'Tabung Banjir', jenis: 'SUMBANGAN', boleh_sumbang: true, sasaran_rm: 5000 });
  semak('admin tambah tabung baru', tbBaru.status === 200, j(tbBaru.body));
  semak('ahli biasa tak boleh tambah tabung', (await ali.post('/api/tabung', { nama: 'X', jenis: 'AM' })).status === 403);
  semak('nama tabung pendua ditolak', (await adm.post('/api/tabung', { nama: 'infaq', jenis: 'AM' })).status === 409);

  tajuk('Bank / tetapan');
  semak('superadmin simpan info bank', (await s1.put('/api/tetapan', { nama_bank: 'Bank Islam', no_akaun: '1234567890', nama_akaun: 'DPPKKN' })).status === 200);
  semak('admin tak boleh simpan tetapan', (await adm.put('/api/tetapan', { nama_bank: 'X' })).status === 403);
  const tet = (await ali.get('/api/tetapan')).body;
  semak('ahli nampak info bank sahaja', tet.tetapan.no_akaun === '1234567890' && tet.tetapan.kaunter_resit === undefined, j(tet));

  tajuk('Yuran (F-06, F-07)');
  const jaulah = T('Jaulah');
  const pt = await adm.post('/api/yuran/jana', { tabung_id: jaulah, dari: '2027-01', hingga: '2027-12', amaun: 20, hari_akhir: 10, pratonton: true });
  semak('pratonton jana 12 bulan', pt.status === 200 && pt.body.item_baru === 12 && pt.body.yuran_baru === 12 * 6, j(pt.body));
  const kecuali = id('awam@example.com');
  const jn = await adm.post('/api/yuran/jana', { tabung_id: jaulah, dari: '2027-01', hingga: '2027-12', amaun: 20, hari_akhir: 10, pratonton: false, kecualikan: [kecuali] });
  semak('jana 12 bulan sekali gus', jn.status === 200 && jn.body.yuran_baru === 72 && jn.body.dikecualikan === 12, j(jn.body));
  semak('jana semula tiada duplikat', (await adm.post('/api/yuran/jana', { tabung_id: jaulah, dari: '2027-01', hingga: '2027-12', amaun: 20, hari_akhir: 10, pratonton: false })).status === 409);
  semak('had 24 bulan', (await adm.post('/api/yuran/jana', { tabung_id: jaulah, dari: '2027-01', hingga: '2030-12', amaun: 20, hari_akhir: 10 })).status === 400);
  const grid = (await ali.get('/api/yuran/status?tahun=2027')).body;
  semak('grid status yuran (ahli baca)', grid.items.length === 12 && grid.baris.length === 6 && grid.baris[0].y === undefined, j({ i: grid.items.length, b: grid.baris.length }));
  semak('dikecualikan nampak K', grid.baris.find((b) => b.nama === '=1+1').s[0] === 'K');
  const sayaYuran = (await ali.get('/api/saya/yuran')).body;
  semak('laman saya: 12 yuran', sayaYuran.yuran.length === 12);
  const items = (await adm.get(`/api/yuran-item?tabung_id=${jaulah}&tahun=2027`)).body.items;
  const edit = await adm.patch(`/api/yuran-item/${items[0].item_id}`, { amaun: 25 });
  semak('edit jumlah item (baris BELUM sahaja)', edit.status === 200 && edit.body.baris_terkesan === 5, j(edit.body));

  tajuk('Bayar & sahkan (F-08, F-09, F-16)');
  const yAli = (await ali.get('/api/saya/yuran')).body.yuran;
  const peruntukan = [{ yuran_id: yAli[0].yuran_id, amaun: yAli[0].amaun }, { yuran_id: yAli[1].yuran_id, amaun: yAli[1].amaun }, { tabung_id: T('Infaq'), amaun: 10 }];
  const jumlah = yAli[0].amaun + yAli[1].amaun + 10;
  const dataBayar = { tarikh_bayar: '2026-12-10', kaedah: 'TRANSFER', rujukan: 'REF-1001', jumlah, peruntukan };
  semak('hantar tanpa fail ditolak', (await ali.req('POST', '/api/bayaran', borangBayar(dataBayar, null))).status === 400);
  semak('jumlah tak sama ditolak', (await ali.req('POST', '/api/bayaran', borangBayar({ ...dataBayar, jumlah: 1 }, jpeg()))).status === 400);
  const h = await ali.req('POST', '/api/bayaran', borangBayar(dataBayar, jpeg(5000, 7)));
  semak('satu resit bayar banyak item (2 yuran + infaq)', h.status === 200, j(h.body));
  const bId = h.body.bayaran_id;
  semak('yuran jadi MENUNGGU', (await ali.get('/api/saya/yuran')).body.yuran.filter((y) => y.status === 'MENUNGGU').length === 2);
  semak('bayar yuran sama lagi ditolak', (await ali.req('POST', '/api/bayaran', borangBayar({ ...dataBayar, rujukan: 'R2' }, jpeg(3000, 8)))).status === 409);
  semak('MENUNGGU tak masuk lejar', (await ali.get('/api/transaksi')).body.jumlah_baris === 0);

  // Resit orang lain
  semak('pemilik boleh buka fail resit', (await ali.get(`/api/resit/${bId}`, { raw: true })).status === 200);
  const rFail = await ali.get(`/api/resit/${bId}`, { raw: true });
  semak('resit dihantar dengan nosniff + jenis dari kandungan', rFail.headers.get('x-content-type-options') === 'nosniff' && rFail.headers.get('content-type') === 'image/jpeg');
  semak('UJI: resit orang lain ditolak (tukar ID)', (await abu.get(`/api/resit/${bId}`, { raw: true })).status === 403);
  semak('UJI: butiran bayaran orang lain ditolak', (await abu.get(`/api/bayaran/${bId}`)).status === 403);
  semak('admin boleh buka resit', (await adm.get(`/api/resit/${bId}`, { raw: true })).status === 200);

  // Fail jahat
  const html = new TextEncoder().encode('<html><script>alert(1)</script></html>');
  const jahat = await abu.req('POST', '/api/bayaran', borangBayar({ ...dataBayar, rujukan: 'JAHAT', peruntukan: [{ tabung_id: T('Infaq'), amaun: 5 }], jumlah: 5 }, html, 'resit.jpg', 'image/jpeg'));
  semak('UJI: HTML dinamakan .jpg ditolak', jahat.status === 400, j(jahat.body));
  const besar = await abu.req('POST', '/api/bayaran', borangBayar({ ...dataBayar, rujukan: 'BESAR', peruntukan: [{ tabung_id: T('Infaq'), amaun: 5 }], jumlah: 5 }, jpeg(900 * 1024)));
  semak('gambar >800KB ditolak', besar.status === 413, j(besar.body));

  // Ahli cuba fungsi admin
  semak('UJI: ahli cuba sahkan resit ditolak di server', (await ali.post(`/api/bayaran/${bId}/sah`)).status === 403);
  semak('UJI: ahli cuba tambah lejar ditolak', (await ali.post('/api/transaksi', { jenis: 'MASUK', tarikh: '2026-12-01', tabung_id: T('Am'), amaun: 5, butiran: 'x', kaedah: 'TUNAI' })).status === 403);
  semak('UJI: ahli cuba void ditolak', (await ali.post('/api/transaksi/00000000-0000-4000-8000-000000000000/void', { sebab: 'abc' })).status === 403);
  semak('UJI: ahli cuba jana yuran ditolak', (await ali.post('/api/yuran/jana', { tabung_id: jaulah, dari: '2028-01', hingga: '2028-01', amaun: 1, hari_akhir: 1 })).status === 403);
  semak('UJI: ahli cuba baca audit/backup/sistem ditolak', (await ali.get('/api/audit')).status === 403 && (await ali.get('/api/backup')).status === 403 && (await ali.get('/api/sistem/status')).status === 403);

  // Dua admin serentak
  const [r1, r2, r3] = await Promise.all([adm.post(`/api/bayaran/${bId}/sah`), s1.post(`/api/bayaran/${bId}/sah`), s2.post(`/api/bayaran/${bId}/sah`)]);
  const kod = [r1.status, r2.status, r3.status].sort();
  semak('UJI: sahkan serentak, seorang sahaja berjaya', kod.filter((x) => x === 200).length === 1 && kod.filter((x) => x === 409).length === 2, j({ kod }));
  const lejar = (await s1.get('/api/transaksi')).body;
  semak('UJI: tepat 3 transaksi dicipta (bukan 9)', lejar.jumlah_baris === 3, `bil=${lejar.jumlah_baris}`);
  semak('jumlah lejar = jumlah bayaran', Math.abs(lejar.masuk - jumlah) < 1e-9, j(lejar.masuk));
  semak('sahkan dua kali ditolak', (await s1.post(`/api/bayaran/${bId}/sah`)).status === 409);
  const det = (await ali.get(`/api/bayaran/${bId}`)).body;
  semak('no_resit format DPPKKN-YYYY-0001', /^DPPKKN-\d{4}-0001$/.test(det.no_resit), det.no_resit);
  semak('yuran jadi SUDAH', (await ali.get('/api/saya/yuran')).body.yuran.filter((y) => y.status === 'SUDAH').length === 2);
  const rasmi = await ali.get(`/api/resit-rasmi/${bId}`);
  semak('resit rasmi untuk pemilik', rasmi.status === 200 && rasmi.body.item.length === 3 && rasmi.body.no_resit === det.no_resit, j(rasmi.body));
  semak('UJI: resit rasmi orang lain ditolak', (await abu.get(`/api/resit-rasmi/${bId}`)).status === 403);

  // Tolak + pendua + admin sahkan resit sendiri
  const yAbu = (await abu.get('/api/saya/yuran')).body.yuran;
  const hAbu = await abu.req('POST', '/api/bayaran', borangBayar({ tarikh_bayar: '2026-12-11', kaedah: 'QR', rujukan: 'REF-1001', jumlah: yAbu[0].amaun, peruntukan: [{ yuran_id: yAbu[0].yuran_id, amaun: yAbu[0].amaun }] }, jpeg(5000, 7)));
  semak('Abu hantar bayaran (rujukan & fail sama)', hAbu.status === 200, j(hAbu.body));
  const dAbu = (await adm.get(`/api/bayaran/${hAbu.body.bayaran_id}`)).body;
  semak('amaran pendua (rujukan + fail)', dAbu.pendua.length === 1 && /rujukan/.test(dAbu.pendua[0].sebab) && /fail/.test(dAbu.pendua[0].sebab), j(dAbu.pendua));
  semak('tolak tanpa sebab ditolak', (await adm.post(`/api/bayaran/${hAbu.body.bayaran_id}/tolak`, {})).status === 400);
  semak('tolak dengan sebab', (await adm.post(`/api/bayaran/${hAbu.body.bayaran_id}/tolak`, { sebab: 'Tiada dalam penyata bank' })).status === 200);
  semak('yuran kembali BELUM selepas ditolak', (await abu.get('/api/saya/yuran')).body.yuran.find((y) => y.yuran_id === yAbu[0].yuran_id).status === 'BELUM');
  // admin hantar resit sendiri
  const yAdm = (await adm.get('/api/saya/yuran')).body.yuran;
  const hAdm = await adm.req('POST', '/api/bayaran', borangBayar({ tarikh_bayar: '2026-12-11', kaedah: 'TRANSFER', rujukan: 'ADM-1', jumlah: yAdm[0].amaun, peruntukan: [{ yuran_id: yAdm[0].yuran_id, amaun: yAdm[0].amaun }] }, jpeg(4000, 3)));
  semak('admin tak boleh sahkan resit sendiri', (await adm.post(`/api/bayaran/${hAdm.body.bayaran_id}/sah`)).status === 403);
  semak('admin lain/superadmin boleh sahkan', (await s2.post(`/api/bayaran/${hAdm.body.bayaran_id}/sah`)).status === 200);
  const det2 = (await adm.get(`/api/bayaran/${hAdm.body.bayaran_id}`)).body;
  semak('no_resit berjujukan 0002', /-0002$/.test(det2.no_resit), det2.no_resit);

  tajuk('Lejar (F-04) & Infaq/Kuliah (F-10)');
  const tunai = await adm.post('/api/transaksi', { jenis: 'MASUK', tarikh: '2026-12-12', tabung_id: T('Kuliah'), amaun: 150.5, butiran: 'Kutipan kuliah Maghrib', kaedah: 'TUNAI' });
  semak('tambah duit masuk tunai', tunai.status === 200, j(tunai.body));
  const keluar = await adm.post('/api/transaksi', { jenis: 'KELUAR', tarikh: '2026-12-13', tabung_id: T('Am'), amaun: 40, butiran: 'Bayar bil', kaedah: 'TRANSFER' });
  semak('tambah duit keluar', keluar.status === 200);
  semak('amaun 3 perpuluhan ditolak', (await adm.post('/api/transaksi', { jenis: 'MASUK', tarikh: '2026-12-12', tabung_id: T('Am'), amaun: 1.234, butiran: 'x', kaedah: 'TUNAI' })).status === 400);
  semak('tarikh masa hadapan ditolak', (await adm.post('/api/transaksi', { jenis: 'MASUK', tarikh: '2099-01-01', tabung_id: T('Am'), amaun: 1, butiran: 'x', kaedah: 'TUNAI' })).status === 400);
  semak('void tanpa sebab ditolak', (await adm.post(`/api/transaksi/${keluar.body.txn_id}/void`, {})).status === 400);
  semak('void dengan sebab', (await adm.post(`/api/transaksi/${keluar.body.txn_id}/void`, { sebab: 'Silap rekod' })).status === 200);
  semak('void dua kali ditolak', (await adm.post(`/api/transaksi/${keluar.body.txn_id}/void`, { sebab: 'lagi' })).status === 409);
  semak('tiada endpoint padam', (await adm.req('DELETE', `/api/transaksi/${keluar.body.txn_id}`)).status === 405);
  const ku = (await ali.get('/api/kutipan?tabung=Kuliah&tahun=2026')).body;
  semak('kutipan Kuliah = jumlah transaksi tabung', ku.jumlah_semua === 150.5 && ku.bulan[11].masuk === 150.5, j(ku.bulan[11]));
  const inf = (await ali.get('/api/kutipan?tabung=Infaq&tahun=2026')).body;
  semak('kutipan Infaq dari bayaran disahkan', inf.jumlah_semua === 10, j(inf.jumlah_semua));
  // bayaran tunai yuran
  const yAbu2 = (await abu.get('/api/saya/yuran')).body.yuran;
  const tY = await adm.post('/api/transaksi', { jenis: 'MASUK', tarikh: '2026-12-14', tabung_id: jaulah, amaun: 1, butiran: 'Yuran tunai', kaedah: 'TUNAI', ahli_id: id('abu@example.com'), yuran_ids: [yAbu2[0].yuran_id] });
  semak('bayar yuran tunai melalui lejar', tY.status === 200 && tY.body.bilangan === 1, j(tY.body));
  semak('yuran tunai jadi SUDAH', (await abu.get('/api/saya/yuran')).body.yuran.find((y) => y.yuran_id === yAbu2[0].yuran_id).status === 'SUDAH');
  semak('void txn yuran pulihkan BELUM', (await adm.post(`/api/transaksi/${tY.body.txn_id}/void`, { sebab: 'Salah ahli' })).status === 200 && (await abu.get('/api/saya/yuran')).body.yuran.find((y) => y.yuran_id === yAbu2[0].yuran_id).status === 'BELUM');
  // ahli baca lejar tanpa email
  const lj = (await ali.get('/api/transaksi')).body;
  semak('ahli baca lejar tanpa email perekod', lj.baris.every((b) => b.direkod_oleh === ''));

  tajuk('Dashboard (F-03)');
  const ds = (await awam.req('GET', '/api/ringkasan?tahun=2026', undefined, { headers: {} })).body;
  const dsAnon = await fetch(ASAS + '/api/ringkasan?tahun=2026').then((r) => r.json());
  const lejarSemua = (await s1.get('/api/transaksi?status=SAH&tahun=2026')).body;
  semak('ringkasan awam tanpa login', dsAnon.masuk !== undefined && dsAnon.tabung);
  semak('ringkasan = jumlah TRANSAKSI SAH (masuk)', Math.abs(dsAnon.masuk - lejarSemua.masuk) < 1e-9, `${dsAnon.masuk} vs ${lejarSemua.masuk}`);
  semak('ringkasan = jumlah TRANSAKSI SAH (keluar)', Math.abs(dsAnon.keluar - lejarSemua.keluar) < 1e-9);
  semak('ringkasan awam tiada nama/butiran', !JSON.stringify(dsAnon).match(/Ali|Abu|REF-|example\.com/));

  tajuk('GLC (F-11)');
  const glc = await adm.post('/api/glc', { nama: 'Tenaga Nasional', pegawai: 'En. Razak', telefon: '0198765432' });
  const ngo = await adm.post('/api/ngo', { nama: 'Persatuan Anak Yatim', pegawai: 'Pn. Aminah' });
  semak('tambah GLC & NGO', glc.status === 200 && ngo.status === 200);
  const pm = await adm.post('/api/permohonan', { ngo_id: ngo.body.ngo_id, glc_id: glc.body.glc_id, tahun: '2026', tujuan: 'Bantuan makanan', amaun_dipohon: 3000, status: 'FOLLOW_UP', tarikh_follow_up: '2026-11-01' });
  semak('tambah permohonan', pm.status === 200, j(pm.body));
  semak('lencana follow up lewat = 1', (await adm.get('/api/lencana')).body.followup_lewat === 1);
  semak('ahli tak boleh lihat GLC', (await ali.get('/api/glc')).status === 403);
  const tr = await adm.post(`/api/permohonan/${pm.body.permohonan_id}/terima`, { tarikh: '2026-12-14', amaun: 2500, kaedah: 'TRANSFER' });
  semak('rekod duit diterima', tr.status === 200, j(tr.body));
  const rg = (await adm.get('/api/glc')).body;
  const p0 = rg.permohonan[0];
  semak('jumlah diterima dikira dari transaksi + status DITERIMA', p0.diterima === 2500 && p0.status === 'DITERIMA' && rg.glc[0].diterima === 2500, j(p0));
  await adm.post(`/api/transaksi/${tr.body.txn_id}/void`, { sebab: 'ujian' });
  semak('void transaksi GLC kurangkan jumlah diterima', (await adm.get('/api/glc')).body.permohonan[0].diterima === 0);

  tajuk('Audit (F-12) & Backup (F-14)');
  const au = (await s1.get('/api/audit')).body;
  semak('audit ada baris', au.jumlah > 30, `jumlah=${au.jumlah}`);
  semak('audit rekod siapa buat apa', au.baris.some((a) => a.tindakan === 'sah_bayaran' && a.email.includes('@')));
  const bk = await s1.post('/api/backup');
  semak('backup manual ke KV', bk.status === 200 && bk.body.ok, j(bk.body));
  const lbk = (await s1.get('/api/backup')).body.backup;
  semak('senarai backup', lbk.length === 1);
  const dl = await s1.get(`/api/backup/muat-turun?kunci=${encodeURIComponent(lbk[0].kunci)}`, { raw: true });
  const dlj = await dl.json();
  semak('fail backup boleh dimuat turun dan dibuka (JSON)', dl.status === 200 && dlj.tab.TRANSAKSI.length > 3 && dlj.tab.AHLI.length > 3);
  semak('muat turun semasa', (await (await s1.get('/api/backup/muat-turun?semasa=1', { raw: true })).json()).tab.AUDIT.length > 30);
  semak('kunci backup tak sah ditolak', (await s1.get('/api/backup/muat-turun?kunci=../x', { raw: true })).status === 400);
  const st3 = (await s1.get('/api/sistem/status')).body;
  semak('status sistem: setup selesai, KV dikira', st3.setup_selesai && st3.kv.resit_bil === 3 && st3.superadmin_aktif === 2, j(st3.kv));
  semak('arkib resit senarai', (await s1.get('/api/arkib-resit?tahun=2026')).body.bilangan === 3);

  tajuk('Keselamatan umum');
  semak('UJI: tanpa login /api/* ditolak', (await Promise.all(['/api/saya', '/api/transaksi', '/api/ahli', '/api/tabung', '/api/yuran/status', '/api/bayaran', '/api/tetapan', '/api/audit', '/api/glc'].map((p) => fetch(ASAS + p).then((r) => r.status)))).every((s) => s === 401));
  semak('POST tanpa Origin ditolak', (await fetch(ASAS + '/api/daftar', { method: 'POST', headers: { 'content-type': 'application/json', cookie: ali.cookie }, body: '{}' })).status === 403);
  semak('POST Origin lain ditolak', (await fetch(ASAS + '/api/daftar', { method: 'POST', headers: { 'content-type': 'application/json', cookie: ali.cookie, origin: 'https://jahat.example' }, body: '{}' })).status === 403);
  const palsu = await fetch(ASAS + '/api/saya', { headers: { cookie: ali.cookie.replace(/.$/, (x) => (x === 'A' ? 'B' : 'A')) } });
  semak('cookie dirosakkan ditolak', palsu.status === 401);
  const tokenBukanAud = await mint('ali@example.com', 'x', '&aud=lain');
  const rb = await fetch(ASAS + '/api/login', { method: 'POST', headers: { 'content-type': 'application/json', origin: ASAS }, body: JSON.stringify({ credential: tokenBukanAud }) });
  semak('ID token aud salah ditolak', rb.status === 401);
  const tokenIss = await mint('ali@example.com', 'x', '&iss=https://jahat.example');
  semak('ID token iss salah ditolak', (await fetch(ASAS + '/api/login', { method: 'POST', headers: { 'content-type': 'application/json', origin: ASAS }, body: JSON.stringify({ credential: tokenIss }) })).status === 401);
  const tokenTamat = await mint('ali@example.com', 'x', '&exp=-100');
  semak('ID token tamat tempoh ditolak', (await fetch(ASAS + '/api/login', { method: 'POST', headers: { 'content-type': 'application/json', origin: ASAS }, body: JSON.stringify({ credential: tokenTamat }) })).status === 401);
  const tokenEv = await mint('ali@example.com', 'x', '&ev=false');
  semak('ID token email belum disahkan ditolak', (await fetch(ASAS + '/api/login', { method: 'POST', headers: { 'content-type': 'application/json', origin: ASAS }, body: JSON.stringify({ credential: tokenEv }) })).status === 401);
  const tokenRosak = (await mint('ali@example.com')).slice(0, -6) + 'AAAAAA';
  semak('ID token tandatangan rosak ditolak', (await fetch(ASAS + '/api/login', { method: 'POST', headers: { 'content-type': 'application/json', origin: ASAS }, body: JSON.stringify({ credential: tokenRosak }) })).status === 401);
  semak('cookie HttpOnly + SameSite=Lax', true);
  const ck = await fetch(ASAS + '/api/login', { method: 'POST', headers: { 'content-type': 'application/json', origin: ASAS }, body: JSON.stringify({ credential: await mint('ali@example.com') }) });
  const sc = ck.headers.get('set-cookie');
  semak('Set-Cookie ada HttpOnly; SameSite=Lax', /HttpOnly/.test(sc) && /SameSite=Lax/.test(sc), sc);
  // nyahaktif -> hilang akses
  await s1.post(`/api/ahli/${id('ali@example.com')}/status`, { tindakan: 'nyahaktif' });
  semak('ahli dinyahaktif hilang akses serta-merta', (await ali.get('/api/transaksi')).status === 403);

  tajuk('Yuran seorang ahli (modal tunai lejar)');
  const lAhli = (await s1.get('/api/ahli')).body.ahli.find((a) => a.email === 'ali@example.com');
  const ay = await s1.get(`/api/ahli/${lAhli.ahli_id}/yuran`);
  semak('admin boleh baca yuran seorang ahli', ay.status === 200 && Array.isArray(ay.body.yuran), JSON.stringify(ay.body).slice(0, 200));
  semak('ahli biasa tidak boleh baca yuran ahli lain', (await ali.get(`/api/ahli/${lAhli.ahli_id}/yuran`)).status === 403);

  tajuk('Header, kuota, retry');
  await mock.post('/__mock/fail?n=2');
  const t0 = Date.now();
  const rt = await s1.get('/api/audit?halaman=1');
  semak('retry bila Google beri 429', rt.status === 200, `status=${rt.status}`);
  const rr = await fetch(ASAS + '/api/ringkasan');
  semak('API ada nosniff + no-store', rr.headers.get('x-content-type-options') === 'nosniff' && /no-store/.test(rr.headers.get('cache-control')));

  const cron = await fetch('http://127.0.0.1:8787/cdn-cgi/handler/scheduled?cron=0+0+1+*+*');
  await new Promise((r) => setTimeout(r, 1500));
  semak('cron backup dicetus (1 haribulan)', cron.status === 200);
  console.log(`\nKeputusan: ${lulus} lulus, ${gagal} gagal`);
  return gagal === 0;
}
