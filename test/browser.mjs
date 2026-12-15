// Ujian browser (Playwright + Chromium): aliran sebenar dalam UI dengan GIS di-stub.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { mint, mock, ASAS } from './klien.mjs';
const require = createRequire('/opt/node-tools/node_modules/');
const { chromium } = require('playwright');

const SS = process.env.UJI_SS || '/tmp/claude-0/s/282846675439/scratchpad/ss';
let lulus = 0, gagal = 0;
const tajuk = (t) => console.log(`\n== ${t}`);
const semak = (n, ok, p = '') => { if (ok) { lulus++; console.log(`  ✓ ${n}`); } else { gagal++; console.log(`  ✗ ${n} ${p ? '→ ' + p : ''}`); } };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

const GIS = `window.google={accounts:{id:{initialize(c){window.__cb=c.callback},renderButton(el){const b=document.createElement('button');b.id='stub-google';b.type='button';b.textContent='Masuk Google';b.onclick=()=>window.__cb({credential:window.__TOKEN});el.append(b)}}}};`;
const ralatKonsol = [];

async function sesi(browser, email, nama, { mobile = false } = {}) {
  const ctx = await browser.newContext({ viewport: mobile ? { width: 375, height: 760 } : { width: 1280, height: 900 }, deviceScaleFactor: 1, baseURL: ASAS });
  const token = await mint(email, nama);
  await ctx.addInitScript((t) => { window.__TOKEN = t; }, token);
  await ctx.route('https://accounts.google.com/gsi/client', (r) => r.fulfill({ contentType: 'text/javascript', body: GIS }));
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) ralatKonsol.push(`[${email}] ${m.text()}`); });
  page.on('pageerror', (e) => ralatKonsol.push(`[${email}] pageerror ${e.message}`));
  await page.goto('/#/masuk');
  await page.click('#stub-google');
  await page.waitForFunction(() => !document.querySelector('#stub-google'), null, { timeout: 8000 });
  return { ctx, page };
}
const ke = async (page, hash) => { await page.goto('/#' + hash); await page.waitForSelector('.kandungan h1', { timeout: 8000 }); await page.waitForTimeout(150); };
const gambar = (page, nama) => page.screenshot({ path: `${SS}/${nama}.png`, fullPage: true });
const teks = (page) => page.locator('.kandungan').innerText();
const tiadaSkrol = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

export async function jalan() {
  await mock.post('/__mock/reset');
  await mock.post('/__mock/seed', { title: 'LAPORAN KEWANGAN DPPKKN 25-27', values: [
    ['LAPORAN KEWANGAN DPPKKN', '', '', '', '', '', '', ''], ['BULAN', 'BUTIRAN', '', 'JUMLAH MASUK', 'BULAN', 'BUTIRAN', '', 'JUMLAH KELUAR'],
    ['Januari 2025', 'Yuran Jaulah', '', 1200, 'Januari 2025', 'Bil api', '', 350.5], ['Februari 2025', 'Infaq', '', 'RM 500.00', '', '', '', ''],
    ['', '', '', '', 'Februari 2025', 'Sewa dewan', '', 200], ['JUMLAH', '', '', 1700, 'JUMLAH', '', '', 550.5] ] });
  const browser = await chromium.launch();
  try {
    // ---------- superadmin: setup ----------
    tajuk('Superadmin: bootstrap dan setup');
    const S = await sesi(browser, 'super1@example.com', 'Super Satu');
    let p = S.page;
    await ke(p, '/sistem');
    semak('skrin Sistem papar status secrets', (await teks(p)).includes('GOOGLE_CLIENT_ID'));
    await p.getByRole('button', { name: 'Setup sistem' }).click();
    await p.waitForSelector('text=Maklumat bank untuk bayaran', { timeout: 15000 });
    semak('selepas setup, bahagian bank/migrasi/backup/audit muncul', (await teks(p)).includes('Migrasi data lama') && (await teks(p)).includes('Log audit'));
    const bank = p.locator('section', { hasText: 'Maklumat bank untuk bayaran' });
    await bank.locator('input').nth(0).fill('Bank Contoh');
    await bank.locator('input').nth(1).fill('1234567890');
    await bank.locator('input').nth(2).fill('DPPKKN');
    await bank.getByRole('button', { name: 'Simpan maklumat bank' }).click();
    await p.waitForSelector('.toast', { timeout: 5000 });
    await gambar(p, '01-sistem');

    // ---------- migrasi UI ----------
    tajuk('Migrasi: pratonton dan tulis');
    const mig = p.locator('section', { hasText: 'Migrasi data lama' }).first();
    await mig.getByRole('button', { name: 'Pratonton', exact: true }).click();
    await p.waitForSelector('text=Semak dengan bendahari', { timeout: 10000 });
    semak('pratonton papar jumlah masuk RM 1,700.00', (await mig.innerText()).includes('1,700.00'), (await mig.innerText()).slice(0, 300));
    await mig.getByPlaceholder('Jumlah masuk daripada bendahari').fill('1700');
    await mig.getByPlaceholder(/Jumlah keluar/).fill('999');
    await mig.getByRole('button', { name: 'Tulis ke Sheet' }).click();
    await p.getByRole('button', { name: 'Ya, tulis' }).click();
    await p.waitForSelector('.modal .kotak-ralat:not(.hilang)', { timeout: 8000 });
    semak('jumlah salah ditolak dengan mesej', (await p.locator('.modal .kotak-ralat').innerText()).includes('tidak sepadan'));
    await p.keyboard.press('Escape');
    await mig.getByPlaceholder(/Jumlah keluar/).fill('550.5');
    await mig.getByRole('button', { name: 'Tulis ke Sheet' }).click();
    await p.getByRole('button', { name: 'Ya, tulis' }).click();
    await p.waitForSelector('text=baris ditulis', { timeout: 10000 });
    semak('jumlah betul berjaya ditulis', true);

    // ---------- ahli daftar ----------
    tajuk('Ahli: daftar dan menunggu');
    const A = await sesi(browser, 'ahli1@example.com', 'Ahmad Ali');
    const pa = A.page;
    await pa.waitForSelector('text=Daftar sebagai ahli', { timeout: 8000 });
    await pa.getByRole('button', { name: 'Hantar pendaftaran' }).click();
    await pa.waitForSelector('.kotak-ralat:not(.hilang)');
    semak('daftar tanpa persetujuan PDPA ditolak', true);
    await pa.locator('input[type=tel]').fill('0123456789');
    await pa.locator('#setuju').check();
    await pa.getByRole('button', { name: 'Hantar pendaftaran' }).click();
    await pa.waitForSelector('text=Menunggu kelulusan', { timeout: 8000 });
    semak('papar skrin menunggu kelulusan', true);

    // ---------- super lulus ----------
    tajuk('Superadmin: lulus ahli, tabung, jana yuran');
    await ke(p, '/ahli');
    await p.getByRole('button', { name: 'Lulus' }).first().click();
    await p.waitForSelector('.toast', { timeout: 5000 });
    await p.waitForTimeout(300);
    semak('ahli diluluskan jadi Aktif', (await teks(p)).includes('Aktif'));
    await gambar(p, '02-ahli');

    await ke(p, '/tabung-yuran?tab=yuran');
    await p.getByRole('button', { name: 'Jana yuran bulanan' }).first().click();
    const m = p.locator('.modal');
    await m.locator('input[type=number]').nth(0).fill('10');
    await m.getByRole('button', { name: 'Semak pratonton' }).click();
    await p.waitForSelector('text=Pratonton:', { timeout: 8000 });
    semak('pratonton jana yuran papar baris', (await m.innerText()).includes('baris yuran'));
    await m.getByRole('button', { name: 'Jana sekarang' }).click();
    await p.waitForSelector('.toast', { timeout: 8000 });
    await p.waitForTimeout(300);
    semak('yuran dijana muncul dalam jadual', (await teks(p)).includes('Jaulah'));
    await gambar(p, '03-tabung-yuran');

    // ---------- ahli aktif bayar ----------
    tajuk('Ahli: bayar dengan resit');
    await pa.getByRole('button', { name: 'Semak semula' }).click();
    await pa.waitForSelector('text=Laman saya, h1', { timeout: 8000 }).catch(() => {});
    await ke(pa, '/bayar');
    semak('maklumat bank dipaparkan', (await teks(pa)).includes('1234567890'));
    await pa.locator('.pilih-baris input[type=checkbox]').first().check();
    await pa.locator('input[type=file]').nth(1).setInputFiles({ name: 'resit.png', mimeType: 'image/png', buffer: PNG });
    await pa.waitForSelector('text=Resit sedia dihantar', { timeout: 8000 });
    await pa.getByPlaceholder('No. rujukan pada resit').fill('REF12345');
    await gambar(pa, '04-bayar');
    await pa.getByRole('button', { name: 'Hantar bayaran' }).click();
    await pa.waitForSelector('.toast', { timeout: 10000 });
    semak('bayaran dihantar', true);

    // ---------- super sahkan ----------
    tajuk('Superadmin: semakan resit');
    await ke(p, '/semakan');
    await p.getByRole('button', { name: 'Semak', exact: true }).first().click();
    await p.waitForSelector('.modal img.pratonton-img', { timeout: 8000 });
    semak('gambar resit dipaparkan dalam modal', true);
    await gambar(p, '05-semakan-modal');
    await p.getByRole('button', { name: 'Sahkan' }).click();
    await p.waitForSelector('.toast', { timeout: 8000 });
    semak('resit disahkan dan no. resit keluar', (await p.locator('.toast').first().innerText()).includes('DPPKKN-'), await p.locator('.toast').first().innerText());

    // ---------- ahli: status, resit rasmi ----------
    tajuk('Ahli: status yuran dan resit rasmi');
    await ke(pa, '/saya');
    await gambar(pa, '06-saya');
    semak('laman saya papar nama', (await teks(pa)).includes('Ahmad'));
    await ke(pa, '/status-yuran');
    await ke(pa, '/lejar');
    semak('lejar papar rekod', (await teks(pa)).includes('RM'));

    // ---------- dashboard awam ----------
    tajuk('Dashboard awam');
    const awam = await browser.newContext({ viewport: { width: 1280, height: 900 }, baseURL: ASAS });
    const pw = await awam.newPage();
    pw.on('console', (x) => { if (x.type() === 'error' && !/Failed to load resource/.test(x.text())) ralatKonsol.push(`[awam] ${x.text()}`); });
    pw.on('pageerror', (e) => ralatKonsol.push(`[awam] pageerror ${e.message}`));
    await pw.goto('/#/');
    await pw.waitForSelector('canvas, .kad', { timeout: 10000 });
    await pw.waitForTimeout(800);
    semak('dashboard awam tiada nama ahli', !(await pw.locator('body').innerText()).includes('Ahmad'));
    await gambar(pw, '07-dashboard-awam');

    // ---------- semua halaman: mobile ----------
    tajuk('Mobile 375px: tiada skrol mendatar');
    const M = await sesi(browser, 'super2@example.com', 'Super Dua', { mobile: true });
    const pm = M.page;
    for (const hash of ['/', '/saya', '/bayar', '/status-yuran', '/lejar', '/kutipan', '/semakan', '/tabung-yuran', '/glc', '/ahli', '/sistem']) {
      await ke(pm, hash).catch(() => {});
      const ok = await tiadaSkrol(pm);
      // status-yuran dibenar skrol dalam bungkus jadual sahaja
      semak(`mobile ${hash}: halaman tidak skrol mendatar`, ok);
      await gambar(pm, `m${hash.replace(/\//g, '-') || '-dash'}`);
    }
    // pastikan tiada halaman paparkan ralat
    for (const hash of ['/glc', '/semakan', '/ahli', '/sistem']) {
      await ke(pm, hash);
      semak(`halaman ${hash} tiada kotak ralat`, (await pm.locator('.kandungan .kotak-ralat:not(.hilang)').count()) === 0);
    }
  } catch (e) {
    gagal++; console.log('  ✗ RALAT UJIAN BROWSER', e.message.split('\n').slice(0, 6).join(' | '));
  } finally { await browser.close(); }

  tajuk('Ralat konsol (CSP dll)');
  const unik = [...new Set(ralatKonsol)];
  semak('tiada ralat konsol / CSP', unik.length === 0, unik.slice(0, 5).join(' || '));
  console.log(`\nLULUS ${lulus}, GAGAL ${gagal}`);
  return gagal === 0;
}
