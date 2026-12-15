import { Klien, mock } from './klien.mjs';
export async function jalan() {
  const s1 = new Klien('super1@example.com', 'Super Satu');
  console.log('login', JSON.stringify(await s1.masuk()));
  console.log('saya', JSON.stringify(await s1.get('/api/saya')));
  console.log('status', JSON.stringify(await s1.get('/api/sistem/status')));
  console.log('setup', JSON.stringify(await s1.post('/api/setup')));
  console.log('saya2', JSON.stringify(await s1.get('/api/saya')));
  console.log('ringkasan', JSON.stringify(await new Klien('x@y.z').get('/api/ringkasan')));
  return true;
}
