'use server';
import { randomBytes } from 'node:crypto';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { act, Problem } from '@/lib/action';
import { allow, clientIp, endSession, getSession, requireOwner, signIn, startSession, tokenHash, asUser, audit } from '@/lib/auth';
import { root } from '@/lib/db';
import { hashPassword, verifyPassword } from '@/lib/password';
import { mailReady, sendMail, siteUrl } from '@/lib/mail';
import { processLogo } from '@/lib/logo';
import { PRODUCT } from '@/lib/product';

const text = (label: string, max = 120, min = 1) => z.string().trim().min(min, `${label} is needed.`).max(max, `${label} is too long.`);
const password = z.string().min(10, 'Use a password of at least 10 characters.').max(200);
const slugify = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);

export const signInAction = act(async (f) => {
  const problem = await signIn(String(f.get('login') ?? ''), String(f.get('password') ?? ''), f.get('slug') ? String(f.get('slug')) : undefined);
  if (problem) throw new Problem(problem);
  redirect('/home');
});
export async function signOutAction() {
  const s = await getSession();
  await endSession();
  redirect(s?.college ? `/c/${s.college.slug}` : '/signin');
}

async function token(userId: string, kind: 'verify' | 'reset', hours: number) {
  const t = randomBytes(32).toString('base64url');
  await root()`delete from email_tokens where user_id = ${userId} and kind = ${kind}`;
  await root()`insert into email_tokens values (${tokenHash(t)}, ${userId}, ${kind}, now() + ${hours} * interval '1 hour')`;
  return t;
}
async function sendVerification(userId: string, email: string) {
  return mailReady() && sendMail(email, `Confirm your email for ${PRODUCT}`, `Please confirm this email address by opening the link below. It works for 48 hours.\n\n${await siteUrl(`/verify?token=${await token(userId, 'verify', 48)}`)}\n\nIf you did not register a college, ignore this message.`);
}

export const registerAction = act(async (f) => {
  if (!(await allow(`register:${await clientIp()}`, 5, 60))) throw new Problem('Too many registrations from this connection. Please try again in an hour.');
  const d = z.object({
    name: text('College name', 140, 3), name_kn: z.string().trim().max(140), short_name: text('Short name', 24, 2), code: text('College code', 30), town: text('Town'), district: text('District'),
    contact: text('Your name'), email: z.email('Enter a valid email address.').trim().toLowerCase(), phone: z.string().trim().regex(/^[+\d][\d\s-]{7,16}$/, 'Enter a valid phone number.'), password,
  }).parse(Object.fromEntries(f));
  const file = f.get('logo') as File | null;
  let logo: Awaited<ReturnType<typeof processLogo>> | null = null;
  if (file?.size) logo = await processLogo(Buffer.from(await file.arrayBuffer()), cropOf(f)).catch((e) => { throw new Problem(e.message); });
  const base = slugify(d.short_name) || slugify(d.code) || 'college';
  const hash = await hashPassword(d.password);
  const user = await root().begin(async (tx) => {
    if ((await tx`select 1 from users where lower(login) = ${d.email}`).length) throw new Problem('An account with this email already exists. Please sign in instead.');
    let slug = base;
    for (let i = 2; (await tx`select 1 from colleges where slug = ${slug}`).length; i++) slug = `${base}-${i}`;
    const [c] = await tx`insert into colleges (slug, name, name_kn, short_name, code, town, district, email, phone, logo_version) values (${slug}, ${d.name}, ${d.name_kn || null}, ${d.short_name}, ${d.code}, ${d.town}, ${d.district}, ${d.email}, ${d.phone}, ${logo ? 1 : 0}) returning id`;
    if (logo) await tx`insert into college_logos (college_id, full_webp, icon_png) values (${c.id}, ${logo.full}, ${logo.icon})`;
    const [u] = await tx`insert into users (college_id, login, email, phone, name, password_hash, roles) values (${c.id}, ${d.email}, ${d.email}, ${d.phone}, ${d.contact}, ${hash}, '{admin}') returning id`;
    await tx`insert into audit_log (college_id, user_id, user_name, action, detail) values (${c.id}, ${u.id}, ${d.contact}, 'college.registered', '{}')`;
    return u;
  });
  await sendVerification(user.id, d.email);
  await startSession(user.id, ['admin']);
  redirect('/pending');
});
function cropOf(f: FormData) {
  const n = (k: string) => Number(f.get(k));
  const c = { left: n('crop_left'), top: n('crop_top'), width: n('crop_width'), height: n('crop_height') };
  return c.width > 0 && c.width <= 1 && c.height > 0 && c.height <= 1 && (c.width < 0.999 || c.height < 0.999) ? c : undefined;
}
export const resendAction = act(async () => {
  const s = await getSession();
  if (!s?.college || s.emailVerified) throw new Problem('Your email is already confirmed.');
  if (!(await allow(`resend:${s.userId}`, 3, 60))) throw new Problem('Please wait an hour before asking again.');
  if (!(await sendVerification(s.userId, s.login))) throw new Problem('The email could not be sent. The platform owner can still approve your college.');
  return { ok: 'Sent. Please check your inbox and spam folder.' };
});
export const verifyAction = act(async (f) => {
  const [t] = await root()`delete from email_tokens where token_hash = ${tokenHash(String(f.get('token')))} and kind = 'verify' and expires_at > now() returning user_id`;
  if (!t) throw new Problem('This link has expired or was already used. Sign in to get a new one.');
  await root()`update users set email_verified = true where id = ${t.user_id}`;
  redirect('/home');
});
export const forgotAction = act(async (f) => {
  if (!mailReady()) throw new Problem('Email is not set up here. Please ask your college admin to reset your password.');
  const login = String(f.get('login') ?? '').trim().toLowerCase();
  const done = { ok: 'If that account has an email address, a link has been sent. It works for 1 hour. Otherwise, ask your college admin to reset your password.' };
  if (!(await allow(`forgot:${await clientIp()}`, 10, 60)) || !(await allow(`forgot:${login}`, 3, 60))) return done;
  const [u] = await root()`select id, email from users where lower(login) = ${login} and active and email is not null`;
  if (u) await sendMail(u.email, `Reset your ${PRODUCT} password`, `Open this link to choose a new password. It works for 1 hour.\n\n${await siteUrl(`/reset?token=${await token(u.id, 'reset', 1)}`)}\n\nIf you did not ask for this, ignore this message.`);
  return done;
});
export const resetAction = act(async (f) => {
  const pw = password.parse(f.get('password'));
  const [t] = await root()`delete from email_tokens where token_hash = ${tokenHash(String(f.get('token')))} and kind = 'reset' and expires_at > now() returning user_id`;
  if (!t) throw new Problem('This link has expired or was already used. Please ask for a new one.');
  await root()`update users set password_hash = ${await hashPassword(pw)}, must_change_password = false, email_verified = true where id = ${t.user_id}`;
  await root()`delete from sessions where user_id = ${t.user_id}`;
  redirect('/signin?reset=1');
});
export const changePasswordAction = act(async (f) => {
  const s = await getSession();
  if (!s) redirect('/signin');
  if (!(await allow(`change:${s.userId}`, 10, 15))) throw new Problem('Too many attempts. Please wait 15 minutes.');
  const pw = password.parse(f.get('password'));
  const [u] = await root()`select password_hash from users where id = ${s.userId}`;
  if (!(await verifyPassword(String(f.get('current') ?? ''), u.password_hash))) throw new Problem('Your current password is not correct.');
  if (pw === f.get('current')) throw new Problem('Please choose a password you have not used here before.');
  await root()`update users set password_hash = ${await hashPassword(pw)}, must_change_password = false where id = ${s.userId}`;
  await root()`delete from sessions where user_id = ${s.userId}`;
  await startSession(s.userId, s.roles);
  redirect('/home');
});
export async function setLanguage(f: FormData) {
  const s = await getSession();
  if (s) await root()`update users set lang = ${f.get('lang') === 'kn' ? 'kn' : 'en'} where id = ${s.userId}`;
  revalidatePath('/', 'layout');
}
export const decideAction = act(async (f) => {
  const s = await requireOwner();
  const status = z.enum(['approved', 'rejected', 'suspended']).parse(f.get('status'));
  const note = String(f.get('note') ?? '').trim();
  if (status === 'rejected' && !note) throw new Problem('Please give the college a reason.');
  const id = z.uuid().parse(f.get('id'));
  const c = await asUser(s.userId, async (tx) => {
    const [c] = await tx`select * from app.owner_colleges() where id = ${id}`;
    if (!c) throw new Problem('This college was not found.');
    await tx`select app.decide_college(${id}, ${status}, ${note || null})`;
    await audit(tx, s, `college.${status}`, { college: c.name, note });
    return c;
  });
  const words = { approved: `Your college has been approved. Sign in to finish the setup:\n\n${await siteUrl(`/c/${c.slug}`)}`, rejected: `We could not approve your college registration.\n\nReason: ${note}`, suspended: `Your college account has been suspended. Your data is kept.${note ? `\n\nReason: ${note}` : ''}` }[status];
  const sent = await sendMail(c.email, `${c.name}: ${status}`, words);
  revalidatePath('/platform');
  return { ok: `${c.name} is now ${status}. ${sent ? 'They have been told by email.' : `Email was not sent, so please tell them yourself (${c.phone}).`}` };
});
