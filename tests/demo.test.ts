// The engine is not told which pattern each demo student follows. This reports what it finds.
import { afterAll, beforeAll, expect, it } from 'vitest';
import { connect } from '../scripts/connect';
import { migrate } from '../scripts/migrate';
import { seedDemo, type Pattern } from '../scripts/demo-seed';
import { removeDemo } from '../scripts/demo-remove';

const URL_ = (process.env.TEST_DATABASE_URL ?? 'postgres://abhyasa:local@localhost:5544/abhyasa_test').replace(/_test$/, '_demo_test');
let sql: ReturnType<typeof connect>, main: Awaited<ReturnType<typeof seedDemo>>;
beforeAll(async () => {
  const admin = connect(URL_.replace(/\/[^/]+$/, '/postgres'));
  if (!(await admin`select 1 from pg_database where datname = ${new URL(URL_).pathname.slice(1)}`).length) await admin.unsafe(`create database ${new URL(URL_).pathname.slice(1)}`);
  await admin.end();
  await migrate(URL_, () => {});
  sql = connect(URL_);
  main = await seedDemo(sql, 'test-password');
}, 60000);
afterAll(() => sql?.end());

it('finds the hidden patterns', async () => {
  const flags = new Map((await sql`select student_id, reasons from support_flags where college_id = ${main.cid}`).map((r) => [r.student_id, r.reasons as { kind: string }[]]));
  const causes = await sql`select student_id, subject_code, chapter_id, cause, score, band from mastery where college_id = ${main.cid}`;
  const preds = new Map((await sql`select student_id, confidence from predictions where college_id = ${main.cid} and exam_code in ('NEET','JEE_MAIN')`).map((r) => [r.student_id, r.confidence]));
  const results = await sql`select r.student_id, t.held_on, avg(100 * r.marks / r.max_marks - c.avg_pct) as rel from results r join tests t on t.id = r.test_id join students s on s.id = r.student_id join cohort_stats c on c.test_id = r.test_id and c.section_id = s.section_id and c.subject_code = r.subject_code where r.college_id = ${main.cid} group by 1, 2 order by 2`;
  const of = (id: string) => causes.filter((c) => c.student_id === id);
  const n = (id: string, cause: string) => of(id).filter((c) => c.cause === cause).length;
  const mean = (id: string, s: string) => { const r = of(id).filter((c) => c.subject_code === s && c.score != null); return r.reduce((a, c) => a + c.score, 0) / r.length; };
  const has = (id: string, k: string) => !!flags.get(id)?.some((f) => f.kind === k);
  const found: Record<Exclude<Pattern, 'typical'>, (id: string) => boolean> = {
    improver: (id) => { const r = results.filter((x) => x.student_id === id).map((x) => Number(x.rel)); const k = Math.floor(r.length / 3); return r.slice(-k).reduce((a, b) => a + b, 0) / k - r.slice(0, k).reduce((a, b) => a + b, 0) / k > 10; },
    careless: (id) => n(id, 'careless') >= 2, overguess: (id) => n(id, 'overguess') >= 2, underattempt: (id) => n(id, 'underattempt') >= 2,
    faller: (id) => has(id, 'fall') || has(id, 'sudden'), absent: (id) => has(id, 'absence'),
    bio_strong: (id) => mean(id, 'BIO') - mean(id, 'PHY') > 15, newcomer: (id) => preds.get(id) === 'none',
    forgetting: (id) => of(id).some((c) => ['PHY-2-01', 'PHY-2-02', 'PHY-2-03'].includes(c.chapter_id) && c.cause === 'forgetting'),
  };
  let hit = 0, all = 0;
  const lines = (Object.keys(found) as (keyof typeof found)[]).map((p) => {
    const s = main.students.filter((x) => x.pattern === p), ok = s.filter((x) => found[p](x.id));
    hit += ok.length; all += s.length;
    return `${p.padEnd(13)} ${ok.length} of ${s.length}${ok.length < s.length ? `  missed: ${s.filter((x) => !ok.includes(x)).map((x) => x.roll).join(', ')}` : ''}`;
  });
  const typical = main.students.filter((s) => s.pattern === 'typical');
  lines.push(`flagged for falling among ${typical.length} typical students: ${typical.filter((s) => has(s.id, 'fall') || has(s.id, 'sudden')).length}`, `any flag: ${typical.filter((s) => flags.has(s.id)).length}`);
  console.log(lines.join('\n'));
  expect(hit / all).toBeGreaterThan(0.85);
});
it('a demo college can be removed completely', async () => {
  expect(await removeDemo(sql)).toHaveLength(2);
  for (const t of ['students', 'users', 'tests', 'responses', 'mastery', 'audit_log'] as const) expect(await sql`select 1 from ${sql(t)} limit 1`, t).toHaveLength(0);
}, 20000);
