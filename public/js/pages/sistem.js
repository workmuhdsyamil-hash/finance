// S-13 Sistem (superadmin): setup, tetapan bank, migrasi data lama, audit, backup & arkib resit
import { h, fmtRM, fmtNum, fmtMasa, fmtTarikh, badge, jadual, modal, medan, pilihan, butang, toast, kosongkan, ikon, hariIni, kosongDgnButang } from '../dom.js';
import { api } from '../api.js';
import { ses, resetSesi, muatSesi } from '../state.js';
import { binaZip, muatTurunBlob } from '../zip.js';

const SEMAK_NAMA = {
  SHEET_ID: 'SHEET_ID (ID Google Sheet)', GOOGLE_SA_EMAIL: 'GOOGLE_SA_EMAIL (email service account)', GOOGLE_SA_PRIVATE_KEY: 'GOOGLE_SA_PRIVATE_KEY (kunci service account)',
  SESSION_SECRET: 'SESSION_SECRET', GOOGLE_CLIENT_ID: 'GOOGLE_CLIENT_ID (login Google)', KV_FAIL: 'KV untuk resit dan backup (binding FAIL)',
};
const fmtSaiz = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
const tik = (ok) => h('span', { class: ok ? 'ok-teks' : 'gagal-teks' }, ikon(ok ? 'check-circle' : 'x-circle'), ok ? ' Siap' : ' Belum');

export default async function ({ muatSemula }) {
  const st = await api.get('/api/sistem/status');
  const setupSiap = !!st.setup_selesai;
  const akar = h('div');

  // ---------- 1. Status & setup ----------
  const semakan = h('ul', { class: 'senarai-semak' },
    ...Object.entries(SEMAK_NAMA).map(([k, label]) => h('li', null, tik(!!st.semak[k]), ' ', label)),
    h('li', null, tik(st.semak.SUPERADMIN_EMAILS >= 2), ` SUPERADMIN_EMAILS (${st.semak.SUPERADMIN_EMAILS} email, mesti sekurang-kurangnya 2)`),
    h('li', null, tik(!!st.sheet?.ok), st.sheet?.ok ? ' Worker boleh baca Google Sheet' : ` Worker tidak boleh akses Google Sheet: ${st.sheet?.ralat || ''}`),
    h('li', null, tik(setupSiap), setupSiap ? ' 11 tab sistem wujud' : ` Tab belum wujud: ${(st.tab?.tiada || []).join(', ') || 'semua'}`));
  const kadStatus = h('section', { class: 'kad' }, h('h2', null, 'Status sistem'), semakan,
    !st.sheet?.ok ? h('div', { class: 'kotak-amaran' }, 'Semak bahawa Sheet sudah dikongsi (Editor) dengan email service account, dan Google Sheets API sudah diaktifkan.') : null,
    !setupSiap && st.sheet?.ok ? h('div', null, h('p', null, 'Tekan butang ini sekali sahaja. Ia mencipta 11 tab sistem dalam Sheet, memasukkan senarai tabung asal, dan mendaftar superadmin. Tab lama anda tidak disentuh.'),
      butang('Setup sistem', { onclick: async (e) => {
        const b = e.currentTarget; b.setAttribute('disabled', ''); b.classList.add('memuat');
        try {
          const r = await api.post('/api/setup');
          toast('Setup selesai'); if (r.amaran?.length) toast(r.amaran.join(' '), 'ralat');
          resetSesi(); await muatSesi(); window.dispatchEvent(new Event('sesi-berubah')); await muatSemula();
        } catch (er) { toast(er.message, 'ralat'); b.removeAttribute('disabled'); b.classList.remove('memuat'); }
      } })) : null,
    setupSiap ? h('p', { class: 'muted' }, `Superadmin aktif: ${st.superadmin_aktif}. Versi skema kod: ${st.versi_skema_kod}.`) : null,
    st.kv && !st.kv.ralat ? h('div', { class: st.kv.amaran ? 'kotak-amaran' : 'kotak-info' }, `Simpanan resit: ${st.kv.resit_bil} fail, ${fmtSaiz(st.kv.resit_bait)} daripada ${fmtSaiz(st.kv.had_bait)} (${st.kv.peratus}%).${st.kv.amaran ? ' Hampir penuh. Muat turun arkib resit tahun lama (di bawah) dan rancang tindakan.' : ''}`) : null);
  akar.append(h('h1', null, 'Sistem'), kadStatus);
  if (!setupSiap) return akar;

  // ---------- 2. Tetapan bank ----------
  const tet = await api.get('/api/tetapan');
  const t = tet.tetapan;
  const nBank = h('input', { type: 'text', value: t.nama_bank || '', maxlength: '100' }), nAk = h('input', { type: 'text', value: t.no_akaun || '', maxlength: '40', inputmode: 'numeric' }), nNama = h('input', { type: 'text', value: t.nama_akaun || '', maxlength: '100' });
  akar.append(h('section', { class: 'kad' }, h('h2', null, 'Maklumat bank untuk bayaran'),
    h('p', { class: 'muted' }, 'Dipaparkan kepada ahli pada skrin Bayar / Sumbang. Pastikan sama dengan akaun rasmi DPPKKN.'),
    h('div', { class: 'grid2' }, medan('Nama bank', nBank), medan('No. akaun', nAk)), medan('Nama pemegang akaun', nNama),
    butang('Simpan maklumat bank', { onclick: async () => { await api.put('/api/tetapan', { nama_bank: nBank.value, no_akaun: nAk.value, nama_akaun: nNama.value }); toast('Disimpan'); ses.bank = { nama_bank: nBank.value, no_akaun: nAk.value, nama_akaun: nNama.value }; } })));

  // ---------- 3. Migrasi ----------
  akar.append(await binaMigrasi());
  // ---------- 4. Backup & arkib ----------
  akar.append(await binaBackup());
  // ---------- 5. Audit ----------
  akar.append(binaAudit());
  return akar;

  // ============================================================ migrasi
  async function binaMigrasi() {
    const info = await api.get('/api/migrasi/tab');
    const kad = h('section', { class: 'kad' }, h('h2', null, 'Migrasi data lama'));
    if (info.migrasi_selesai) {
      kad.append(h('div', { class: 'kotak-info' }, 'Migrasi sudah ditandakan SELESAI. Import baharu disekat. Jika perlu import lagi, batalkan tanda selesai di bawah.'),
        butang('Batalkan tanda selesai', { kelas: 'sekunder', onclick: async () => { await api.post('/api/migrasi/selesai', { selesai: false }); toast('Tanda dibatalkan'); await muatSemula(); } }));
      return kad;
    }
    const JENIS = { kewangan: 'Lejar kewangan (masuk / keluar)', infaq: 'Infaq', kuliah: 'Kuliah', jaulah: 'Yuran Jaulah (status ahli ikut bulan)', glc: 'Kutipan GLC / permohonan NGO' };
    let jenis = 'kewangan', hasil = null, kecuali = new Set();
    const selJenis = pilihan(Object.entries(JENIS), jenis, { onchange: (e) => { jenis = e.target.value; hasil = null; kecuali = new Set(); ubahTabLalai(); lukisParam(); lukisHasil(); } });
    const tabNama = info.tab.filter((x) => !x.sistem).map((x) => x.nama);
    const selTab = pilihan([['', '(pilih tab)'], ...tabNama.map((n) => [n, n])], '', { onchange: () => { hasil = null; lukisHasil(); } });
    const ubahTabLalai = () => { const c = info.cadangan[jenis]; if (c) selTab.value = c; };
    ubahTabLalai();
    const tahun = h('input', { type: 'number', min: '2000', max: '2100', placeholder: 'ikut nama tab' });
    const paramEl = h('div'), hasilEl = h('div'), semakEl = h('div');
    const p = { kadar: h('input', { type: 'number', min: '0.01', step: '0.01' }), hari: h('input', { type: 'number', min: '1', max: '31', value: '15' }),
      hdr: h('input', { type: 'number', min: '1', max: '5', value: '2' }), mulaGlc: h('input', { type: 'number', min: '1', max: '20', value: '3' }) };
    function lukisParam() {
      kosongkan(paramEl);
      if (jenis === 'jaulah') paramEl.append(h('div', { class: 'grid2' }, medan('Kadar yuran Jaulah (RM sebulan)', p.kadar), medan('Hari tarikh akhir', p.hari)));
      if (jenis === 'glc') paramEl.append(h('div', { class: 'grid2' }, medan('Bilangan baris header', p.hdr), medan('Lajur GLC bermula (nombor lajur, C = 3)', p.mulaGlc)));
    }
    const badanAsas = (pratonton) => {
      const b = { tab: selTab.value, pratonton, kecuali: [...kecuali] };
      if (tahun.value) b.tahun_lalai = tahun.value;
      if (jenis === 'jaulah') { b.kadar = p.kadar.value; b.hari_akhir = p.hari.value; }
      if (jenis === 'glc') { b.baris_header = p.hdr.value; b.lajur_glc_mula = p.mulaGlc.value; }
      return b;
    };
    async function pratonton() {
      if (!selTab.value) { toast('Pilih tab dahulu', 'ralat'); return; }
      kosongkan(hasilEl).append(h('p', { class: 'muted' }, 'Membaca tab...'));
      try { hasil = await api.post(`/api/migrasi/${jenis}`, badanAsas(true)); } catch (e) { hasil = null; kosongkan(hasilEl).append(h('div', { class: 'kotak-ralat' }, e.message), e.data?.mentah_atas ? mentah(e.data.mentah_atas) : null); kosongkan(semakEl); return; }
      lukisHasil();
    }
    const mentah = (rows) => h('details', null, h('summary', null, 'Sampel baris atas tab (untuk semak susunan)'), h('div', { class: 'mentah' }, h('table', null, h('tbody', null, rows.map((r) => h('tr', null, r.map((c) => h('td', null, c))))))));
    function lukisHasil() {
      kosongkan(hasilEl); kosongkan(semakEl);
      if (!hasil) return;
      const r = hasil;
      if (jenis === 'kewangan' || jenis === 'infaq' || jenis === 'kuliah') {
        const j = r.jumlah;
        hasilEl.append(h('div', { class: 'kotak-info' }, `Tabung: ${r.tabung}. Mod bacaan: ${r.mod}. Tahun lalai: ${r.tahun_lalai}.`),
          h('div', { class: 'kad-ringkas' },
            h('div', { class: 'kad' }, h('div', { class: 'label' }, `Masuk (${j.bil_masuk} baris)`), h('div', { class: 'jumlah masuk' }, fmtRM(j.masuk))),
            h('div', { class: 'kad' }, h('div', { class: 'label' }, `Keluar (${j.bil_keluar} baris)`), h('div', { class: 'jumlah keluar' }, fmtRM(j.keluar))),
            h('div', { class: 'kad' }, h('div', { class: 'label' }, 'Baki'), h('div', { class: 'jumlah' }, fmtRM(j.baki)), h('div', { class: 'nota' }, j.sudah_ada ? `${j.sudah_ada} baris sudah diimport` : 'Belum ada diimport'))),
          r.dilangkau?.length ? h('details', null, h('summary', null, `${r.dilangkau.length} baris dilangkau`), h('ul', null, r.dilangkau.map((x) => h('li', null, typeof x === 'string' ? x : JSON.stringify(x))))) : null,
          jadualBaris(r.baris, [
            { label: 'Baris', papar: (x) => x.r }, { label: 'Tarikh', papar: (x) => fmtTarikh(x.tarikh) }, { label: 'Butiran', papar: (x) => x.butiran },
            { label: 'Jenis', papar: (x) => badge(x.jenis) }, { label: 'Amaun', rm: true, papar: (x) => fmtRM(x.amaun) }, { label: 'Padan ahli', papar: (x) => (x.ahli ? 'Ya' : '') },
          ]), r.lebih ? h('p', { class: 'kecil' }, 'Hanya 3000 baris pertama dipaparkan, tetapi jumlah di atas melibatkan semua baris.') : null, mentah(r.mentah_atas || []));
        const jm = h('input', { type: 'text', inputmode: 'decimal', placeholder: 'Jumlah masuk daripada bendahari' }), jk = h('input', { type: 'text', inputmode: 'decimal', placeholder: 'Jumlah keluar daripada bendahari (0 jika tiada)' });
        semakEl.append(h('div', { class: 'langkah-migrasi' }, h('h3', null, 'Semak dengan bendahari, kemudian tulis'), h('p', null, 'Tanya bendahari jumlah masuk dan keluar yang dia sahkan untuk tab ini. Sistem menolak penulisan jika tidak sama.'),
          h('div', { class: 'grid2' }, medan('Jumlah masuk (RM)', jm), medan('Jumlah keluar (RM)', jk)),
          butang('Tulis ke Sheet', { onclick: () => tulis({ jangka_masuk: jm.value, jangka_keluar: jk.value }, `${j.bil_masuk + j.bil_keluar - j.sudah_ada} baris baharu`) })));
      } else if (jenis === 'jaulah') {
        const s = r.ringkas;
        hasilEl.append(h('div', { class: 'kad-ringkas' }, ...[['Ahli dikesan', s.ahli_dikesan], ['Ahli baharu (belum daftar)', s.ahli_baru], ['Bulan', s.bulan], ['Baris SUDAH', s.sudah], ['Baris BELUM', s.belum], ['Dikecualikan', s.dikecualikan]].map(([l, n]) => h('div', { class: 'kad' }, h('div', { class: 'label' }, l), h('div', { class: 'jumlah' }, fmtNum(n))))),
          h('div', { class: s.warna_terbaca && s.warna_hijau_dikesan ? 'kotak-info' : 'kotak-amaran' }, s.warna_terbaca ? `Warna sel dibaca. ${s.warna_hijau_dikesan} sel hijau dikesan sebagai SUDAH.` : 'Warna sel tidak dapat dibaca. Status hanya berdasarkan teks/nombor dalam sel.'),
          jadualBaris(r.mengikut_bulan, [{ label: 'Bulan', papar: (x) => x.tempoh }, ...['SUDAH', 'BELUM', 'DIKECUALIKAN'].map((k) => ({ label: k, rm: true, papar: (x) => x[k] ?? '' }))]),
          h('p', { class: 'kecil' }, 'Kod: S = sudah, titik = belum, K = dikecualikan. Rekod yang tiada email dicipta sebagai "Belum daftar" dan dipadankan apabila ahli mendaftar.'),
          jadualBaris(r.contoh, [{ label: 'Nama', papar: (x) => x.nama }, { label: 'Baharu', papar: (x) => (x.baru ? 'Ya' : '') }, { label: 'Status ikut bulan', papar: (x) => h('span', { class: 'mono' }, x.kod) }]), mentah(r.mentah_atas || []));
        const js = h('input', { type: 'number', min: '0', placeholder: `Bilangan SUDAH (dikira ${s.sudah})` });
        semakEl.append(h('div', { class: 'langkah-migrasi' }, h('h3', null, 'Semak, kemudian tulis'), medan('Bilangan SUDAH yang bendahari sahkan (pilihan tetapi disyorkan)', js),
          h('p', { class: 'kecil' }, 'Jaulah tidak mencipta transaksi kewangan. Hanya status yuran.'), butang('Tulis ke Sheet', { onclick: () => tulis({ jangka_sudah: js.value }, `${s.yuran_baru} baris yuran`) })));
      } else {
        const s = r.ringkas;
        hasilEl.append(h('div', { class: 'kad-ringkas' }, ...[['GLC dikesan', s.glc_dikesan], ['GLC baharu', s.glc_baru], ['NGO baharu', s.ngo_baru], ['Permohonan baharu', s.permohonan_baru], ['Sudah ada', s.permohonan_sudah_ada]].map(([l, n]) => h('div', { class: 'kad' }, h('div', { class: 'label' }, l), h('div', { class: 'jumlah' }, fmtNum(n))))),
          jadualBaris(r.baris, [{ label: 'NGO', papar: (x) => x.ngo }, { label: 'GLC', papar: (x) => x.glc }, { label: 'Status', papar: (x) => badge(x.status) }, { label: 'Amaun', rm: true, papar: (x) => (x.amaun === null ? '' : fmtRM(x.amaun)) }, { label: 'Nota sel', papar: (x) => x.catatan }]), mentah(r.mentah_atas || []));
        const jp = h('input', { type: 'number', min: '0', placeholder: `Bilangan permohonan (dikira ${s.permohonan_baru + s.permohonan_sudah_ada})` });
        semakEl.append(h('div', { class: 'langkah-migrasi' }, h('h3', null, 'Semak, kemudian tulis'), medan('Bilangan permohonan yang anda jangka', jp),
          butang('Tulis ke Sheet', { onclick: () => tulis({ jangka_permohonan: jp.value }, `${s.permohonan_baru} permohonan`) })));
      }
    }
    // jadual dengan kotak "kecualikan" untuk jenis yang menyokongnya
    function jadualBaris(baris, lajur) {
      const boleh = (jenis === 'kewangan' || jenis === 'infaq' || jenis === 'kuliah' || jenis === 'glc') && baris.length && baris[0].kod !== undefined;
      const lj = boleh ? [{ label: 'Kecualikan', papar: (x) => h('input', { type: 'checkbox', checked: kecuali.has(x.kod), 'aria-label': 'Kecualikan baris ini', onchange: (e) => { if (e.target.checked) kecuali.add(x.kod); else kecuali.delete(x.kod); } }) }, ...lajur] : lajur;
      return h('div', null, boleh ? h('div', { class: 'baris-btn' }, h('span', { class: 'kecil' }, 'Tanda baris yang tidak mahu diimport, kemudian tekan "Kira semula".'), butang('Kira semula', { kelas: 'sekunder kecil', onclick: pratonton })) : null, jadual({ lajur: lj, baris, kosong: h('p', { class: 'muted' }, 'Tiada baris dikesan.') }));
    }
    function tulis(jangka, ringkasTeks) {
      modal({ tajuk: 'Sahkan penulisan', kandungan: h('div', null, h('p', null, `Menulis ${ringkasTeks} ke Google Sheet.`), h('p', { class: 'kecil' }, 'Selamat diulang: baris yang sama tidak akan diimport dua kali. Tindakan dicatat dalam audit.')),
        butang: [{ teks: 'Ya, tulis', onclick: async () => {
          try {
            const r = await api.post(`/api/migrasi/${jenis}`, { ...badanAsas(false), ...jangka });
            toast(r.mesej || `Selesai: ${r.ditulis} baris ditulis`); hasil = null; lukisHasil();
            kosongkan(hasilEl).append(h('div', { class: 'kotak-info' }, r.mesej || `Selesai. ${r.ditulis} baris ditulis. Semak Lejar / Status yuran, kemudian bandingkan dengan Sheet lama.`));
          } catch (e) { toast(e.message, 'ralat'); throw e; }
        } }] });
    }
    lukisParam();
    kad.append(h('p', { class: 'muted' }, 'Langkah: pilih jenis dan tab, tekan Pratonton, semak, tanda baris yang perlu dikecualikan, isi jumlah daripada bendahari, kemudian tulis. Tiada apa-apa ditulis semasa pratonton.'),
      h('div', { class: 'grid2' }, medan('Jenis data', selJenis), medan('Tab dalam Sheet', selTab)), medan('Tahun lalai (jika nama tab tiada tahun)', tahun), paramEl,
      butang('Pratonton', { kelas: 'sekunder', onclick: pratonton }), hasilEl, semakEl,
      h('hr'), h('p', null, 'Bila semua data lama sudah masuk dan disahkan bendahari, tandakan selesai supaya tiada import tersilap selepas ini.'),
      butang('Tandakan migrasi selesai', { kelas: 'sekunder', onclick: () => modal({ tajuk: 'Tandakan selesai', kandungan: h('p', null, 'Import baharu akan disekat sehingga anda batalkan tanda ini. Teruskan?'), butang: [{ teks: 'Tandakan selesai', onclick: async () => { await api.post('/api/migrasi/selesai', { selesai: true }); toast('Migrasi ditandakan selesai'); await muatSemula(); } }] }) }));
    return kad;
  }

  // ============================================================ backup & arkib
  async function binaBackup() {
    const d = await api.get('/api/backup');
    const kad = h('section', { class: 'kad' }, h('h2', null, 'Backup dan arkib'));
    const senarai = h('div');
    const lukis = (rows) => kosongkan(senarai).append(jadual({ lajur: [
      { label: 'Backup', papar: (b) => b.kunci.replace('backup/', '') }, { label: 'Dibuat', papar: (b) => fmtMasa(b.dibuat_pada) }, { label: 'Saiz', rm: true, papar: (b) => fmtSaiz(b.saiz) },
      { label: '', kelas: 'tindakan', papar: (b) => h('a', { class: 'btn sekunder kecil', href: `/api/backup/muat-turun?kunci=${encodeURIComponent(b.kunci)}`, download: '' }, 'Muat turun') },
    ], baris: rows, kosong: kosongDgnButang('Belum ada backup bulanan. Ia dibuat automatik pada 1hb setiap bulan.') }));
    lukis(d.backup);
    const tahunSel = pilihan(Array.from({ length: 6 }, (_, i) => { const y = String(Number(hariIni().slice(0, 4)) - i); return [y, y]; }), hariIni().slice(0, 4));
    const progres = h('p', { class: 'kecil', 'aria-live': 'polite' });
    kad.append(h('p', { class: 'muted' }, 'Backup automatik disimpan 12 bulan terakhir. Simpan salinan di luar sistem (Google Drive peribadi atau komputer bendahari) sekurang-kurangnya sekali setahun.'),
      h('div', { class: 'baris-btn' },
        butang('Backup sekarang', { ikonNama: 'archive', onclick: async (e) => { const b = e.currentTarget; b.setAttribute('disabled', ''); try { const r = await api.post('/api/backup'); if (!r.ok) throw new Error(r.mesej); toast(`Backup siap (${fmtSaiz(r.saiz)})`); lukis((await api.get('/api/backup')).backup); } catch (er) { toast(er.message, 'ralat'); } finally { b.removeAttribute('disabled'); } } }),
        h('a', { class: 'btn sekunder', href: '/api/backup/muat-turun?semasa=1', download: '' }, ikon('download-simple'), ' Muat turun data semasa (JSON)')),
      senarai, h('h3', null, 'Arkib resit setahun (ZIP)'),
      h('p', { class: 'muted' }, 'Muat turun semua fail resit bagi satu tahun untuk simpanan luar sistem. Ruang simpanan resit terhad, jadi arkibkan tahun lama.'),
      h('div', { class: 'baris-btn' }, tahunSel, butang('Muat turun ZIP', { ikonNama: 'download-simple', onclick: async (e) => {
        const b = e.currentTarget; b.setAttribute('disabled', '');
        try {
          const l = await api.get(`/api/arkib-resit?tahun=${tahunSel.value}`);
          if (!l.baris.length) { progres.textContent = 'Tiada resit bagi tahun ini.'; return; }
          const fail = [], indeksCsv = ['no_resit,bayaran_id,ahli,tarikh_bayar,status,fail'];
          for (let i = 0; i < l.baris.length; i++) {
            const x = l.baris[i]; progres.textContent = `Memuat turun ${i + 1} / ${l.baris.length}...`;
            const r = await fetch(`/api/resit/${x.bayaran_id}`, { credentials: 'same-origin' });
            if (!r.ok) throw new Error(`Gagal ambil resit ${x.no_resit || x.bayaran_id} (${r.status})`);
            const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'application/pdf': 'pdf' }[r.headers.get('content-type')] || 'bin';
            const nama = `${(x.no_resit || 'menunggu-' + x.bayaran_id.slice(0, 8)).replace(/[^A-Za-z0-9-]/g, '')}-${x.bayaran_id.slice(0, 8)}.${ext}`;
            fail.push({ nama, data: new Uint8Array(await r.arrayBuffer()) });
            indeksCsv.push([x.no_resit, x.bayaran_id, `"${String(x.ahli).replace(/"/g, '""')}"`, x.tarikh_bayar, x.status, nama].join(','));
          }
          fail.push({ nama: 'indeks.csv', data: new TextEncoder().encode(indeksCsv.join('\n')) });
          muatTurunBlob(binaZip(fail), `resit-dppkkn-${tahunSel.value}.zip`);
          progres.textContent = `Siap: ${l.baris.length} resit dimasukkan dalam ZIP.`;
        } catch (er) { progres.textContent = ''; toast(er.message, 'ralat'); } finally { b.removeAttribute('disabled'); }
      } })), progres);
    return kad;
  }

  // ============================================================ audit
  function binaAudit() {
    const kad = h('section', { class: 'kad' }, h('h2', null, 'Log audit'));
    const isi = h('div'); let halaman = 1, q = '';
    async function muat() {
      const d = await api.get(`/api/audit?halaman=${halaman}&q=${encodeURIComponent(q)}`);
      const jumHal = Math.max(1, Math.ceil(d.jumlah / d.per_halaman));
      kosongkan(isi).append(jadual({ lajur: [
        { label: 'Masa', papar: (a) => fmtMasa(a.masa) }, { label: 'Pengguna', papar: (a) => a.email }, { label: 'Tindakan', papar: (a) => a.tindakan }, { label: 'Tab', papar: (a) => a.tab },
        { label: 'Butiran', papar: (a) => h('span', { class: 'mono' }, String(a.butiran || '').slice(0, 160)) },
      ], baris: d.baris, kosong: kosongDgnButang('Tiada rekod audit.') }),
      h('div', { class: 'baris-btn' }, butang('Lebih baharu', { kelas: 'sekunder kecil', onclick: () => { halaman = Math.max(1, halaman - 1); muat(); } }), h('span', null, `Halaman ${d.halaman} / ${jumHal} (${d.jumlah} rekod)`), butang('Lebih lama', { kelas: 'sekunder kecil', onclick: () => { if (halaman < jumHal) { halaman++; muat(); } } })));
    }
    const cari = h('input', { type: 'search', placeholder: 'Cari email / tindakan / tab' });
    cari.addEventListener('keydown', (e) => { if (e.key === 'Enter') { q = cari.value; halaman = 1; muat(); } });
    kad.append(h('p', { class: 'muted' }, 'Setiap perubahan dicatat. Rekod audit tidak boleh dipadam.'), medan('Cari (tekan Enter)', cari), isi);
    muat().catch((e) => kosongkan(isi).append(h('div', { class: 'kotak-ralat' }, e.message)));
    return kad;
  }
}
