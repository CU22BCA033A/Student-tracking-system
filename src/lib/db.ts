import 'server-only';
import postgres, { type Sql, type TransactionSql } from 'postgres';
import { dbOptions } from './db-options';

export type Tx = TransactionSql;
const store = globalThis as unknown as { __sql?: Sql };
/**
 * Full-access connection. Use only for: sign-in and sessions, public registration, logos,
 * recalculation, the online test room, and account deletion. Everything else goes through asUser.
 */
export function root(): Sql {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set');
  return (store.__sql ??= postgres(url, dbOptions(url)) as unknown as Sql);
}
/** Runs queries as the signed-in user; row-level security decides what they can see. */
export async function asUser<T>(userId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return (await root().begin(async (tx) => {
    await tx`select set_config('role', 'app_user', true), set_config('app.user_id', ${userId}, true)`;
    return fn(tx);
  })) as T;
}
