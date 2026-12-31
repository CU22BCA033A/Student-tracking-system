import 'server-only';
import { createHash, randomBytes } from 'node:crypto';
import { cache } from 'react';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { root, asUser, type Tx } from './db';
import { verifyPassword } from './password';
import { mergeSettings } from './settings';
import type { Settings } from '../engine/types';

export type Role = 'owner' | 'admin' | 'principal' | 'lecturer' | 'mentor' | 'student' | 'parent';
export type College = { id: string; slug: string; name: string; name_kn: string | null; short_name: string; accent: string; logo_version: number; status: string; is_demo: boolean; settings: Settings };
export type Session = { userId: string; name: string; login: string; roles: Role[]; lang: 'en' | 'kn'; mustChange: boolean; emailVerified: boolean; college: College | null };

const COOKIE = 'abhyasa_session';
export const tokenHash = (t: string) => createHash('sha256').update(t).digest('hex');
const STAFF: Role[] = ['owner', 'admin', 'principal', 'lecturer', 'mentor'];
export const isStaff = (s: Session) => s.roles.some((r) => STAFF.includes(r) && r !== 'owner');
export const isWide = (s: Session) => s.roles.some((r) => r === 'admin' || r === 'principal');
export const has = (s: Session, ...r: Role[]) => s.roles.some((x) => r.includes(x));

/** Counts an attempt; false once the limit is reached. */
export async function allow(key: string, limit: number, minutes: number) {
  const [r] = await root()`insert into rate_limits (key, count, resets_at) values (${key}, 1, now() + ${minutes} * interval '1 minute')
    on conflict (key) do update set count = case when rate_limits.resets_at < now() then 1 else rate_limits.count + 1 end,
      resets_at = case when rate_limits.resets_at < now() then excluded.resets_at else rate_limits.resets_at end returning count`;
  return r.count <= limit;
}
export async function clientIp() {
  return (await headers()).get('x-forwarded-for')?.split(',')[0].trim() ?? 'local';
}

let dummy: Promise<string> | undefined;
export async function signIn(login: string, password: string, slug?: string): Promise<string | null> {
  const key = login.trim().toLowerCase();
  const names = slug ? [key, `${slug}-${key}`] : [key];
  const wait = 'Too many attempts. Please wait 15 minutes and try again.';
  if (!(await allow(`ip:${await clientIp()}`, 60, 15)) || !(await allow(`login:${names.at(-1)}`, 8, 15))) return wait;
  const [u] = await root()`select u.id, u.password_hash, u.roles, u.active, c.slug, c.status from users u left join colleges c on c.id = u.college_id
    where lower(u.login) in ${root()(names)} ${slug ? root()`and c.slug = ${slug}` : root()``} limit 1`;
  // Same work for unknown logins, so response time does not reveal which exist
  const { hashPassword } = await import('./password');
  const good = await verifyPassword(password, u?.password_hash ?? (await (dummy ??= hashPassword('no such account'))));
  if (!u || !good || !u.active) return 'The login or password is not correct.';
  if (u.status === 'suspended') return 'This college account is suspended. Please contact the platform owner.';
  if (u.status === 'rejected') return 'This college registration was not approved. Please check your email or contact the platform owner.';
  await root()`delete from rate_limits where key = ${`login:${names.at(-1)}`}`;
  await startSession(u.id, u.roles);
  return null;
}
export async function startSession(userId: string, roles: Role[]) {
  const token = randomBytes(32).toString('base64url');
  const hours = roles.some((r) => STAFF.includes(r)) ? 12 : 24 * 30;
  await root()`insert into sessions (token_hash, user_id, expires_at) values (${tokenHash(token)}, ${userId}, now() + ${hours} * interval '1 hour')`;
  await root()`delete from sessions where expires_at < now()`;
  (await cookies()).set(COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === 'production' && !process.env.INSECURE_COOKIES, sameSite: 'lax', path: '/', maxAge: hours * 3600 });
}
export async function endSession() {
  const jar = await cookies();
  const t = jar.get(COOKIE)?.value;
  if (t) await root()`delete from sessions where token_hash = ${tokenHash(t)}`;
  jar.delete(COOKIE);
}

export const getSession = cache(async (): Promise<Session | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  // Staff sessions close after 2 hours without use
  const [r] = await root()`update sessions s set last_seen_at = now() from users u left join colleges c on c.id = u.college_id
    where s.token_hash = ${tokenHash(token)} and u.id = s.user_id and u.active and s.expires_at > now()
      and (not u.roles && ${STAFF}::text[] or s.last_seen_at > now() - interval '2 hours')
    returning u.id, u.name, u.login, u.roles, u.lang, u.must_change_password, u.email_verified, c.id as cid, c.slug, c.name as cname, c.name_kn, c.short_name, c.accent, c.logo_version, c.status, c.is_demo, c.settings`;
  if (!r) return null;
  return {
    userId: r.id, name: r.name, login: r.login, roles: r.roles, lang: r.lang, mustChange: r.must_change_password, emailVerified: r.email_verified,
    college: r.cid ? { id: r.cid, slug: r.slug, name: r.cname, name_kn: r.name_kn, short_name: r.short_name, accent: r.accent, logo_version: r.logo_version, status: r.status, is_demo: r.is_demo, settings: mergeSettings(r.settings) } : null,
  };
});

export type CollegeSession = Session & { college: College };
/** Signed-in member of an approved college, optionally with one of the given roles. */
export async function requireUser(...roles: Role[]): Promise<CollegeSession> {
  const s = await getSession();
  if (!s) redirect('/signin');
  if (!s.college) redirect('/platform');
  if (s.college.status !== 'approved') redirect('/pending');
  if (s.mustChange) redirect('/password');
  if (roles.length && !has(s, ...roles)) redirect('/home');
  return s as CollegeSession;
}
export async function requireOwner() {
  const s = await getSession();
  if (!s) redirect('/signin');
  if (!has(s, 'owner')) redirect('/home');
  return s;
}
export async function audit(tx: Tx, s: Session, action: string, detail: Record<string, unknown> = {}) {
  await tx`insert into audit_log (college_id, user_id, user_name, action, detail) values (${s.college?.id ?? null}, ${s.userId}, ${s.name}, ${action}, ${tx.json(detail as never)})`;
}
export { asUser };
