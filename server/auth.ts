import { createHmac, randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import type { IncomingMessage } from 'node:http';
const scrypt = promisify(scryptCallback);
export const COOKIE = 'arlix_session';
export const SESSION_SECONDS = 60 * 60 * 12;
export type ProfileId = 'rejoice' | 'guests';
export interface ProfileSession { profile: ProfileId; exp: number }
export const isProfileId = (value: unknown): value is ProfileId => value === 'rejoice' || value === 'guests';
export const isDeployed = () => process.env.VERCEL === '1' || process.env.NODE_ENV === 'production';
const hashPattern = /^scrypt\$[a-f0-9]{32}\$[a-f0-9]{128}$/;
export function configurationReady() { return (process.env.ARLIX_SESSION_SECRET?.length ?? 0) >= 32; }
export function redisRestCredentials() {
  const env = process.env;
  if (env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN) {
    return { url: env.UPSTASH_REDIS_REST_URL, token: env.UPSTASH_REDIS_REST_TOKEN };
  }
  if (env.KV_REST_API_URL && env.KV_REST_API_TOKEN) {
    return { url: env.KV_REST_API_URL, token: env.KV_REST_API_TOKEN };
  }
}
export function pinConfigurationReady() {
  return hashPattern.test(process.env.ARLIX_REJOICE_PIN_HASH ?? '') &&
    (!isDeployed() || Boolean(redisRestCredentials()));
}
export async function hashPin(pin: string) {
  if (!/^\d{4}$/.test(pin)) throw new Error('Use exactly four digits for the profile PIN.');
  const salt = randomBytes(16).toString('hex');
  const digest = await scrypt(pin, salt, 64) as Buffer;
  return `scrypt$${salt}$${digest.toString('hex')}`;
}
export async function verifyPin(pin: unknown) {
  const hash = process.env.ARLIX_REJOICE_PIN_HASH ?? '';
  if (typeof pin !== 'string' || !/^\d{4}$/.test(pin) || !hashPattern.test(hash)) return false;
  const [, salt, hex] = hash.split('$');
  const digest = await scrypt(pin, salt, 64) as Buffer;
  const expected = Buffer.from(hex, 'hex');
  return expected.length === digest.length && timingSafeEqual(expected, digest);
}
function sign(value: string) { return createHmac('sha256', process.env.ARLIX_SESSION_SECRET!).update(value).digest('base64url'); }
export function createSession(profile: ProfileId, now = Date.now()) {
  if (!isProfileId(profile)) throw new Error('Unknown profile.');
  const payload = Buffer.from(JSON.stringify({ v: 2, profile, exp: Math.floor(now / 1000) + SESSION_SECONDS, nonce: randomBytes(16).toString('hex') })).toString('base64url');
  return `${payload}.${sign(payload)}`;
}
export function getSession(req: IncomingMessage, now = Date.now()): ProfileSession | null {
  if (!configurationReady()) return null;
  try {
    const raw = req.headers.cookie?.split(';').map(value => value.trim()).find(value => value.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
    if (!raw || raw.length > 1024) return null;
    const [payload, signature, extra] = raw.split('.');
    if (!payload || !signature || extra) return null;
    const actual = Buffer.from(signature), expected = Buffer.from(sign(payload));
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
    const value = JSON.parse(Buffer.from(payload, 'base64url').toString());
    if (value.v !== 2 || !isProfileId(value.profile) || !Number.isInteger(value.exp) ||
        value.exp <= Math.floor(now / 1000) || value.exp > Math.floor(now / 1000) + SESSION_SECONDS) return null;
    return { profile: value.profile, exp: value.exp };
  } catch { return null; }
}
export function authenticated(req: IncomingMessage, now = Date.now()) { return getSession(req, now) !== null; }
export function sessionCookie(value: string, clear = false) {
  return `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${clear ? 0 : SESSION_SECONDS}${isDeployed() ? '; Secure' : ''}`;
}
export function sameOrigin(req: IncomingMessage) {
  try { return new URL(req.headers.origin ?? '').host === req.headers.host; } catch { return false; }
}
