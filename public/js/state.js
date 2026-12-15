import { api } from './api.js';

export const ses = { dimuat: false, state: 'AWAM', role: null, nama: '', email: '', ahli: null, bank: {}, lencana: { resit_menunggu: 0, followup_lewat: 0 }, cfg: {} };

export const adalahAdmin = () => ses.state === 'AKTIF' && (ses.role === 'ADMIN' || ses.role === 'SUPERADMIN');
export const adalahSuper = () => ses.state === 'AKTIF' && ses.role === 'SUPERADMIN';
export const adalahAhli = () => ses.state === 'AKTIF';

export function resetSesi() {
  Object.assign(ses, { state: 'AWAM', role: null, nama: '', email: '', ahli: null, bank: {}, lencana: { resit_menunggu: 0, followup_lewat: 0 } });
}

export async function muatSesi() {
  try {
    const d = await api.get('/api/saya');
    resetSesi();
    Object.assign(ses, d);
  } catch (e) {
    if (e.status === 401) resetSesi(); else throw e;
  }
  ses.dimuat = true;
}

export async function muatLencana() {
  if (!adalahAdmin()) return;
  try { Object.assign(ses.lencana, await api.get('/api/lencana')); } catch { /* abaikan */ }
}
