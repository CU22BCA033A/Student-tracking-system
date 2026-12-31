import { asUser, audit, requireUser } from '@/lib/auth';
import { toXlsx } from '@/lib/sheet';
import { EXAM, SUBJECT } from '@/components/ui';
export async function GET(req: Request) {
  const s = await requireUser('admin', 'principal', 'lecturer', 'mentor'), id = new URL(req.url).searchParams.get('section') ?? '';
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response('Not found', { status: 404 });
  const d = await asUser(s.userId, async (tx) => {
    const [sec] = await tx`select name from sections where id = ${id}`;
    if (!sec) return null;
    const students = await tx`select id, roll_no, name from students where section_id = ${id} and active order by roll_no`;
    const tests = await tx`select t.id, t.name, t.held_on from tests t join test_sections x on x.test_id = t.id where x.section_id = ${id} and not is_template order by held_on`;
    const res = await tx`select r.* from results r join students s on s.id = r.student_id where s.section_id = ${id}`, ent = await tx`select e.* from test_entries e join students s on s.id = e.student_id where s.section_id = ${id}`;
    const preds = await tx`select distinct on (p.student_id, p.exam_code) p.* from predictions p join students s on s.id = p.student_id where s.section_id = ${id} order by p.student_id, p.exam_code, p.made_on desc`;
    await audit(tx, s, 'section.exported', { section: sec.name });
    return { sec, students, tests, res, ent, preds };
  });
  if (!d) return new Response('Not found', { status: 404 });
  const absent = new Set(d.ent.filter((e) => e.status === 'absent').map((e) => `${e.student_id}|${e.test_id}`)), by = Map.groupBy(d.res, (r) => `${r.student_id}|${r.test_id}`);
  const subs = [...new Set(d.res.map((r) => r.subject_code as string))].sort();
  const cell = (st: string, t: string, sub?: string) => { if (absent.has(`${st}|${t}`)) return 'AB'; const r = (by.get(`${st}|${t}`) ?? []).filter((x) => !sub || x.subject_code === sub); return r.length ? Math.round((1000 * r.reduce((a, x) => a + x.marks, 0)) / r.reduce((a, x) => a + x.max_marks, 0)) / 10 : ''; };
  const head = ['Roll number', 'Name', ...d.tests.map((t) => `${t.name} (${t.held_on})`)];
  const exams = [...new Set(d.preds.map((p) => p.exam_code as string))];
  const file = await toXlsx([{ name: 'All subjects %', rows: [head, ...d.students.map((x) => [x.roll_no, x.name, ...d.tests.map((t) => cell(x.id, t.id))])] }, ...subs.map((c) => ({ name: `${SUBJECT[c].name} %`, rows: [head, ...d.students.map((x) => [x.roll_no, x.name, ...d.tests.map((t) => cell(x.id, t.id, c))])] })),
    ...(exams.length ? [{ name: 'Predicted ranges', rows: [['Estimates, not guarantees'], ['Roll number', 'Name', ...exams.flatMap((e) => [`${EXAM[e]} low`, `${EXAM[e]} high`, `${EXAM[e]} confidence`])], ...d.students.map((x) => [x.roll_no, x.name, ...exams.flatMap((e) => { const p = d.preds.find((q) => q.student_id === x.id && q.exam_code === e); return [p?.low ?? '', p?.high ?? '', p ? (p.confidence === 'none' ? 'Not enough data' : p.confidence) : '']; })])] }] : [])], d.sec.name);
  return new Response(file, { headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': `attachment; filename="${String(d.sec.name).replace(/[^\w-]/g, '_')}.xlsx"`, 'Cache-Control': 'no-store' } });
}
