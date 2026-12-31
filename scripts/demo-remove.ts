import { connect } from './connect';
export async function removeDemo(sql: ReturnType<typeof connect>) {
  const rows = await sql.begin(async (tx) => {
    const ids = (await tx`select id from colleges where is_demo`).map((r) => r.id as string);
    if (!ids.length) return [];
    // interventions and tests hold links that do not cascade, so they go first
    await tx`delete from interventions where college_id in ${tx(ids)}`;
    await tx`delete from tests where college_id in ${tx(ids)}`;
    await tx`delete from students where college_id in ${tx(ids)}`;
    await tx`delete from sections where college_id in ${tx(ids)}`;
    return tx`delete from colleges where id in ${tx(ids)} returning name`;
  });
  await sql`delete from users where login = 'owner@demo.local'`;
  return rows.map((r) => r.name as string);
}
if (process.argv[1]?.endsWith('demo-remove.ts')) {
  const sql = connect();
  console.log('Removed:', (await removeDemo(sql)).join(', ') || 'nothing (no demo colleges found)');
  await sql.end();
}
