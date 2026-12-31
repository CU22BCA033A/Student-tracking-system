import { asUser, audit, requireUser } from '@/lib/auth';
import { toXlsx } from '@/lib/sheet';
import { SUBJECT } from '@/components/ui';
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, s = await requireUser('admin', 'principal', 'lecturer', 'mentor'), sec = new URL(req.url).searchParams.get('section');
  if (![id, sec ?? id].every((x) => /^[0-9a-f-]{36}$/.test(x))) return new Response('Not found', { status: 404 });
  const d = await asUser(s.userId, async (tx) => {
    const [t] = await tx`select * from tests where id = ${id}`;
    if (!t) return null;
    await audit(tx, s, 'test.exported', { test: t.name });
    return { t, st: await tx`select s.id, s.roll_no, s.name, c.name as section, e.status from students s join sections c on c.id = s.section_id join test_sections ts on ts.section_id = s.section_id and ts.test_id = ${id} left join test_entries e on e.student_id = s.id and e.test_id = ${id} where s.active ${sec ? tx`and s.section_id = ${sec}` : tx``} order by c.name, s.roll_no`, r: await tx`select * from results where test_id = ${id}` };
  });
  if (!d) return new Response('Not found', { status: 404 });
  const subs = [...new Set(d.r.map((r) => r.subject_code as string))];
  const rows = d.st.map((x) => { const r = d.r.filter((y) => y.student_id === x.id); return [x.roll_no, x.name, x.section, ...subs.map((c) => x.status === 'absent' ? 'AB' : r.find((y) => y.subject_code === c)?.marks ?? ''), x.status === 'absent' ? 'AB' : r.length ? r.reduce((a, y) => a + y.marks, 0) : '', r.length ? r.reduce((a, y) => a + y.max_marks, 0) : '']; });
  const file = await toXlsx([{ name: d.t.name, rows: [[d.t.name], [`Held on ${d.t.held_on}`], ['Roll number', 'Name', 'Section', ...subs.map((c) => SUBJECT[c].name), 'Total', 'Out of'], ...rows] }], d.t.name);
  return new Response(file, { headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': `attachment; filename="${String(d.t.name).replace(/[^\w-]/g, '_')}.xlsx"`, 'Cache-Control': 'no-store' } });
}
