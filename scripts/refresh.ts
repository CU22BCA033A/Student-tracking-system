// After an update: works out paths for students whose marks were entered before paths existed.
// A problem here is reported but does not stop a deployment; the next marks entry fills them in too.
import { connect } from './connect';
import { recomputeStudents } from '../src/lib/recompute';
const sql = connect();
try {
  const rows = await sql`select distinct r.college_id, r.student_id from results r where not exists (select from student_paths p where p.student_id = r.student_id)`;
  for (const [college, l] of Map.groupBy(rows, (r) => r.college_id as string)) for (let i = 0; i < l.length; i += 200) await sql.begin(async (tx) => { await tx`select pg_advisory_xact_lock(hashtext(${college}))`; await recomputeStudents(tx, college, l.slice(i, i + 200).map((r) => r.student_id as string)); });
  console.log(rows.length ? `worked out paths for ${rows.length} students` : 'paths are up to date');
} catch (e) { console.warn('Could not update student paths:', e instanceof Error ? e.message : e); } finally { await sql.end(); }
