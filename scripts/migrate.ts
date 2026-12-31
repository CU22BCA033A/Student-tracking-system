import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { connect } from './connect';
import { seedReference } from '../db/reference/seed';
import { hashPassword } from '../src/lib/password';

export async function migrate(url?: string, log = console.log) {
  const sql = connect(url);
  try {
    await sql`create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())`;
    await sql`alter table schema_migrations enable row level security`;
    const dir = join(import.meta.dirname, '../db/migrations');
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
      const done = await sql`select 1 from schema_migrations where name = ${file}`;
      if (done.length) continue;
      await sql.begin(async (tx) => {
        await tx.unsafe(readFileSync(join(dir, file), 'utf8'));
        await tx`insert into schema_migrations (name) values (${file})`;
      });
      log(`applied ${file}`);
    }
    await seedReference(sql);
    log('reference data up to date');
    const email = process.env.PLATFORM_OWNER_EMAIL?.trim().toLowerCase();
    const password = process.env.PLATFORM_OWNER_PASSWORD;
    if (email && password) {
      if (password.length < 10) throw new Error('PLATFORM_OWNER_PASSWORD must have at least 10 characters');
      const rows = await sql`insert into users (login, email, email_verified, name, password_hash, roles)
        select ${email}, ${email}, true, ${process.env.PLATFORM_OWNER_NAME || 'Platform owner'}, ${await hashPassword(password)}, '{owner}'
        where not exists (select from users where lower(login) = ${email}) returning id`;
      if (rows.length) log(`created platform owner ${email}`);
    }
  } finally {
    await sql.end();
  }
}
if (process.argv[1]?.endsWith('migrate.ts')) {
  migrate().catch((e) => { console.error(e.message); process.exit(1); });
}
