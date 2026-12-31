import 'server-only';
import { createTransport } from 'nodemailer';
import { headers } from 'next/headers';
import { PRODUCT } from './product';

export const mailReady = () => !!process.env.SMTP_URL && !!process.env.MAIL_FROM;
/** false when email is not configured or could not be sent; callers must say so rather than pretend. */
export async function sendMail(to: string, subject: string, text: string): Promise<boolean> {
  if (!mailReady()) return false;
  try {
    await createTransport(process.env.SMTP_URL!).sendMail({ from: process.env.MAIL_FROM, to, subject, text: `${text}\n\n${PRODUCT}` });
    return true;
  } catch (e) {
    console.error('Email failed:', (e as Error).message);
    return false;
  }
}
export async function siteUrl(path: string) {
  const base = process.env.APP_URL ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : `http://${(await headers()).get('host')}`);
  return new URL(path, base).toString();
}
