// S-02 Log masuk & daftar, S-03 Menunggu kelulusan
import { h, medan, butang, kosongkan, toast } from '../dom.js';
import { api } from '../api.js';
import { ses, muatSesi } from '../state.js';

function muatGIS() {
  return new Promise((ok, tidak) => {
    if (window.google?.accounts?.id) return ok();
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => ok();
    s.onerror = () => tidak(new Error('Tidak dapat memuatkan Log Masuk Google. Semak internet atau cuba lagi.'));
    document.head.append(s);
  });
}

const NOTIS_PDPA = 'Dengan mendaftar, anda bersetuju DPPKKN menyimpan nama, email, no. telefon dan resit pembayaran anda (resit mungkin mengandungi no. akaun bank) untuk tujuan pengurusan kewangan dan keahlian. Maklumat ini hanya boleh dilihat oleh admin yang dilantik, tidak dikongsi dengan pihak luar, dan rekod kewangan disimpan sehingga 7 tahun. Anda boleh meminta semakan atau pembetulan maklumat melalui admin.';

export default async function ({ muatSemula }) {
  const s = ses.state;
  if (s === 'AKTIF') { location.hash = '#/saya'; return null; }
  const kad = h('div', { class: 'kad' });
  const bungkus = h('div', { class: 'tengah-skrin' }, kad);
  const segarkan = async () => { await muatSesi(); window.dispatchEvent(new Event('sesi-berubah')); muatSemula(); };

  if (s === 'AWAM') {
    const butangG = h('div', { id: 'butang-google' });
    const ralat = h('div', { class: 'kotak-ralat hilang', role: 'alert' });
    kad.append(h('h1', null, 'Log masuk'),
      h('p', { class: 'muted' }, 'Log masuk menggunakan akaun Google anda. Tiada kata laluan disimpan dalam sistem ini.'),
      ralat, butangG,
      h('p', { class: 'kecil' }, 'Belum ada akaun? Log masuk dengan Google, kemudian isi borang pendaftaran ringkas. Admin akan meluluskan akaun anda.'));
    try {
      if (!ses.cfg?.google_client_id) throw new Error('Log masuk Google belum disetup (GOOGLE_CLIENT_ID kosong). Hubungi superadmin.');
      await muatGIS();
      window.google.accounts.id.initialize({
        client_id: ses.cfg.google_client_id, auto_select: false,
        callback: async (resp) => {
          try {
            ralat.classList.add('hilang');
            await api.post('/api/login', { credential: resp.credential });
            await segarkan();
          } catch (e) { ralat.textContent = e.message; ralat.classList.remove('hilang'); }
        },
      });
      window.google.accounts.id.renderButton(butangG, { theme: 'outline', size: 'large', text: 'signin_with', shape: 'rectangular', locale: 'ms', width: 280 });
    } catch (e) { ralat.textContent = e.message; ralat.classList.remove('hilang'); }
    return bungkus;
  }

  if (s === 'BOOTSTRAP') {
    kad.append(h('h1', null, 'Sistem belum disetup'),
      h('p', null, 'Anda log masuk sebagai superadmin (daripada SUPERADMIN_EMAILS). Teruskan ke skrin Sistem dan tekan "Setup Sistem" untuk mencipta tab dalam Google Sheet.'),
      h('a', { class: 'btn', href: '#/sistem' }, 'Pergi ke Sistem'));
    return bungkus;
  }
  if (s === 'SISTEM_BELUM_SETUP') {
    kad.append(h('h1', null, 'Sistem belum sedia'), h('p', null, 'Sistem belum disetup oleh superadmin. Sila cuba semula nanti.'), logKeluarBtn());
    return bungkus;
  }
  if (s === 'MENUNGGU') {
    kad.append(h('h1', null, 'Menunggu kelulusan'),
      h('p', null, `Terima kasih, ${ses.ahli?.nama || ses.nama}. Pendaftaran anda telah dihantar. Admin akan menyemak dan meluluskan akaun anda.`),
      h('p', { class: 'kecil' }, 'Selagi belum diluluskan, anda tidak boleh melihat data ahli.'),
      h('div', { class: 'baris-btn' }, butang('Semak semula', { onclick: segarkan }), logKeluarBtn()));
    return bungkus;
  }
  if (s === 'TIDAK_AKTIF') {
    kad.append(h('h1', null, 'Akaun tidak aktif'), h('p', null, 'Akaun anda telah dinyahaktifkan. Sila hubungi admin DPPKKN jika ini satu kesilapan.'), logKeluarBtn());
    return bungkus;
  }

  // BELUM_DAFTAR: borang daftar
  const nama = h('input', { type: 'text', value: ses.nama || '', maxlength: '100', autocomplete: 'name', required: true });
  const tel = h('input', { type: 'tel', maxlength: '20', autocomplete: 'tel', placeholder: '0123456789', required: true });
  const setuju = h('input', { type: 'checkbox', id: 'setuju' });
  const ralat = h('div', { class: 'kotak-ralat hilang', role: 'alert' });
  kad.append(h('h1', null, 'Daftar sebagai ahli'),
    h('p', { class: 'muted' }, `Log masuk sebagai ${ses.email}.`), ralat,
    medan('Nama penuh', nama), medan('No. telefon', tel),
    h('div', { class: 'kotak-info' }, h('strong', null, 'Notis Perlindungan Data (PDPA)'), h('p', { class: 'kecil' }, NOTIS_PDPA)),
    h('div', { class: 'pilih-baris' }, setuju, h('label', { for: 'setuju' }, 'Saya bersetuju dengan notis di atas.')),
    h('div', { class: 'baris-btn' },
      butang('Hantar pendaftaran', { onclick: async () => {
        ralat.classList.add('hilang');
        try { await api.post('/api/daftar', { nama: nama.value, telefon: tel.value, consent: setuju.checked }); await segarkan(); }
        catch (e) { ralat.textContent = e.message; ralat.classList.remove('hilang'); }
      } }), logKeluarBtn()));
  return bungkus;
}

function logKeluarBtn() {
  return butang('Log keluar', { kelas: 'sekunder', onclick: async () => {
    await api.post('/api/logout').catch(() => {});
    await muatSesi(); window.dispatchEvent(new Event('sesi-berubah')); location.hash = '#/'; toast('Anda telah log keluar');
  } });
}
