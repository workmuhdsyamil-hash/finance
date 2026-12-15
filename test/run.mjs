// Pelari ujian: mulakan mock Google + `wrangler dev`, jalankan suite, tutup semua.
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mulaMock } from './mock-google.mjs';

const akar = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const suite = process.argv[2] || 'uji';

const kp = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const pem = kp.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString().trim();
const mock = await mulaMock({ kunciAwamSA: kp.publicKey });

const devVars = `
SHEET_ID="testsheet"
GOOGLE_SA_EMAIL="sheet-bot@dppkkn-test.iam.gserviceaccount.com"
GOOGLE_SA_PRIVATE_KEY="${pem.replace(/\n/g, '\\n')}"
SESSION_SECRET="rahsia-ujian-yang-panjang-1234567890abcdef"
SUPERADMIN_EMAILS="super1@example.com,super2@example.com"
GOOGLE_CLIENT_ID="test-client-id"
SHEETS_BASE="http://127.0.0.1:9099"
TOKEN_URL="http://127.0.0.1:9099/token"
CERTS_URL="http://127.0.0.1:9099/certs"
`;
const fDev = path.join(akar, '.dev.vars');
const adaAsal = fs.existsSync(fDev) ? fs.readFileSync(fDev) : null;
fs.writeFileSync(fDev, devVars);

const persist = path.join(akar, 'test', '.tmp', 'wrangler-state');
fs.rmSync(path.join(akar, 'test', '.tmp'), { recursive: true, force: true });
fs.mkdirSync(persist, { recursive: true });

const w = spawn('npx', ['wrangler', 'dev', '--local', '--test-scheduled', '--port', '8787', '--persist-to', persist, '--log-level', 'warn'], { cwd: akar, env: { ...process.env, NO_PROXY: '127.0.0.1,localhost', no_proxy: '127.0.0.1,localhost' }, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
let log = '';
w.stdout.on('data', (d) => { log += d; if (process.env.UJI_LOG) process.stdout.write(d); });
w.stderr.on('data', (d) => { log += d; if (process.env.UJI_LOG) process.stderr.write(d); });

async function tutup(kod) {
  try { process.kill(-w.pid, 'SIGKILL'); } catch { /* sudah mati */ }
  mock.tutup();
  if (adaAsal) fs.writeFileSync(fDev, adaAsal); else fs.rmSync(fDev, { force: true });
  setTimeout(() => process.exit(kod), 500);
}
process.on('SIGINT', () => tutup(130));

let siap = false;
for (let i = 0; i < 120; i++) {
  try { const r = await fetch('http://127.0.0.1:8787/api/config'); if (r.ok) { siap = true; break; } } catch { /* belum */ }
  await new Promise((r) => setTimeout(r, 500));
}
if (!siap) { console.error('wrangler dev tidak bermula:\n' + log.slice(-3000)); await tutup(2); }
else {
  let kod = 0;
  try {
    const m = await import(`./${suite}.mjs`);
    kod = (await m.jalan({ logWrangler: () => log })) ? 0 : 1;
  } catch (e) { console.error('RALAT PELARI', e); kod = 1; }
  if (kod && process.env.UJI_LOG_GAGAL) console.error('--- log wrangler ---\n' + log.slice(-4000));
  await tutup(kod);
}
