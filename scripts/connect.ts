import postgres from 'postgres';
import { existsSync } from 'node:fs';
import { dbOptions } from '../src/lib/db-options';

export function databaseUrl() {
  if (!process.env.DATABASE_URL && existsSync('.env.local')) process.loadEnvFile('.env.local');
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set. Copy .env.example to .env.local, or add it in Vercel → Settings → Environment Variables.');
  return url;
}
export const connect = (url = databaseUrl()) => postgres(url, dbOptions(url, 1)) as unknown as postgres.Sql;
export const isLocal = (url: string) => ['localhost', '127.0.0.1', '::1'].includes(new URL(url).hostname);
