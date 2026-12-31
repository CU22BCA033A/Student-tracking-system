// Clears the sign-up and sign-in limits left by earlier test runs. Local databases only.
import { connect, databaseUrl, isLocal } from '../scripts/connect';
const url = databaseUrl();
if (!isLocal(url)) throw new Error('Local databases only');
const sql = connect(url); await sql`delete from rate_limits`; await sql.end();
