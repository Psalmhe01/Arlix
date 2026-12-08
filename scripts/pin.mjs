import { randomBytes, scryptSync } from 'node:crypto';
if (process.stdin.isTTY) console.log('Enter Rejoice’s new four-digit profile PIN, then press Enter. Input is visible in this local terminal.');
let pin = '';
for await (const data of process.stdin) { pin += data; if (pin.includes('\n')) break; }
pin = pin.trim();
if (!/^\d{4}$/.test(pin)) { console.error('Use exactly four digits.'); process.exit(1); }
const salt = randomBytes(16).toString('hex');
console.log(`ARLIX_REJOICE_PIN_HASH=scrypt$${salt}$${scryptSync(pin, salt, 64).toString('hex')}`);
console.log(`ARLIX_SESSION_SECRET=${randomBytes(48).toString('hex')}`);
