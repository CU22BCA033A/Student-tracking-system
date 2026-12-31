import { randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';

// scrypt with OWASP's recommended cost (N=2^17, r=8, p=1)
const N = 2 ** 17, r = 8, p = 1;
const scrypt = (pw: string, salt: Buffer, n = N) =>
  new Promise<Buffer>((ok, fail) => scryptCb(pw.normalize('NFKC'), salt, 32, { N: n, r, p, maxmem: 256 * n * r }, (e, k) => (e ? fail(e) : ok(k))));

/** Random one-time passwords can use a lower cost, so that importing a whole section stays quick. */
export async function hashPassword(pw: string, n = N) {
  const salt = randomBytes(16);
  return `scrypt$${n}$${salt.toString("base64")}$${(await scrypt(pw, salt, n)).toString("base64")}`;
}
export async function verifyPassword(pw: string, stored: string) {
  const [, n, salt, key] = stored.split('$');
  const want = Buffer.from(key, 'base64');
  return timingSafeEqual(await scrypt(pw, Buffer.from(salt, 'base64'), Number(n)), want);
}
/** Readable one-time password without look-alike characters. */
export function temporaryPassword() {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  const pick = () => { let b; do { b = randomBytes(1)[0]; } while (b >= 248); return chars[b % 31]; };
  return Array.from({ length: 10 }, pick).join('').replace(/(.{5})/, '$1-');
}
