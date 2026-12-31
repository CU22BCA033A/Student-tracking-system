import type { Options, PostgresType } from 'postgres';

/** Shared by the app and the scripts. prepare:false keeps transaction poolers (Supabase, Neon) working. */
export function dbOptions(url: string, max = 5): Options<Record<string, PostgresType>> {
  const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
  return {
    max, prepare: false, idle_timeout: 20, connect_timeout: 15, onnotice: () => {},
    ssl: local ? false : 'require',
    types: {
      number: { to: 1700, from: [20, 1700], serialize: String, parse: Number },
      day: { to: 1082, from: [1082], serialize: String, parse: (x: string) => x },
    } as unknown as Record<string, PostgresType>,
  };
}
