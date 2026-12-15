// Selesaikan siapa pengguna + role semasa dari tab AHLI (cache max 30s, dibatalkan bila ada tulisan).
import { indeks } from './store.js';

export function senaraiSuper(env) {
  return String(env.SUPERADMIN_EMAILS || '').split(/[,;\s]+/).map((e) => e.trim().toLowerCase()).filter(Boolean);
}

export async function selesaiPengguna(env, store, email, namaGoogle = '') {
  if (!email) return { email: '', nama: '', state: 'AWAM', role: null, ahli: null, adaEnv: false };
  const adaEnv = senaraiSuper(env).includes(email);
  if (!(await store.adaTab('AHLI'))) {
    return {
      email, nama: namaGoogle, ahli: null, adaEnv,
      state: adaEnv ? 'BOOTSTRAP' : 'SISTEM_BELUM_SETUP',
      role: adaEnv ? 'SUPERADMIN' : null,
    };
  }
  const rows = await store.tab('AHLI');
  const ahli = indeks(rows, 'email').get(email) || null;
  if (!ahli) return { email, nama: namaGoogle, ahli: null, adaEnv, state: 'BELUM_DAFTAR', role: null };
  return {
    email, nama: ahli.nama, ahli, ahli_id: ahli.ahli_id, adaEnv,
    state: ahli.status, // MENUNGGU | AKTIF | TIDAK_AKTIF
    role: ahli.status === 'AKTIF' ? ahli.role : null,
  };
}

export function benar(akses, u) {
  const aktif = u.state === 'AKTIF';
  switch (akses) {
    case 'awam': return true;
    case 'sesi': return !!u.email;
    case 'ahli': return aktif;
    case 'admin': return aktif && (u.role === 'ADMIN' || u.role === 'SUPERADMIN');
    case 'super': return aktif && u.role === 'SUPERADMIN';
    case 'setup': return (aktif && u.role === 'SUPERADMIN') || (u.adaEnv && ['BOOTSTRAP', 'AKTIF', 'BELUM_DAFTAR', 'MENUNGGU', 'TIDAK_AKTIF'].includes(u.state));
    default: return false;
  }
}
export const adalahAdmin = (u) => u.role === 'ADMIN' || u.role === 'SUPERADMIN';
