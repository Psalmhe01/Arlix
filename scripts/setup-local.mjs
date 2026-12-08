import { randomBytes, scryptSync } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
const file = '.env.local';
let source = existsSync(file) ? readFileSync(file, 'utf8') : '';
let changed = false;
if (!/^ARLIX_SESSION_SECRET=.+$/m.test(source)) {
  source += `\nARLIX_SESSION_SECRET=${randomBytes(48).toString('hex')}\n`;
  changed = true;
}
if (!/^ARLIX_REJOICE_PIN_HASH=.+$/m.test(source)) {
  const salt = randomBytes(16).toString('hex');
  source += `\nARLIX_REJOICE_PIN_HASH=scrypt$${salt}$${scryptSync('1211', salt, 64).toString('hex')}\n`;
  changed = true;
  console.log('Initialized the local Rejoice profile PIN. Use npm run pin to change it.');
}
if (changed) writeFileSync(file, source.replace(/^\n/, ''));
else console.log('Existing server and profile PIN settings have been preserved.');
console.log('Run npm run dev, then choose a profile. Her people does not require a PIN.');
