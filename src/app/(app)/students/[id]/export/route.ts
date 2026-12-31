import { asUser, audit, requireUser } from '@/lib/auth';
/** Everything held about one student, for access requests under the data protection law. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, s = await requireUser('admin');
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response('Not found', { status: 404 });
  const data = await asUser(s.userId, async (tx) => {
    const [student] = await tx`select s.*, c.name as section from students s join sections c on c.id = s.section_id where s.id = ${id}`;
    if (!student) return null;
    const out: Record<string, unknown> = { exported_at: new Date().toISOString(), college: s.college.name, student, logins: await tx`select login, name, phone, email, roles from users where id in (select user_id from students where id = ${id} union select user_id from guardians where student_id = ${id})` };
    for (const t of ['student_targets', 'consents', 'test_entries', 'part_marks', 'responses', 'error_reasons', 'results', 'mastery', 'predictions', 'support_flags', 'actual_results', 'intervention_students', 'study_plan_items', 'mentor_notes', 'parent_messages', 'online_attempts']) out[t] = await tx`select * from ${tx(t)} where student_id = ${id}`;
    out.tests = await tx`select id, name, held_on, exam_code from tests where id in (select test_id from test_entries where student_id = ${id})`;
    await audit(tx, s, 'student.exported', { roll: student.roll_no });
    return { out, roll: student.roll_no as string };
  });
  if (!data) return new Response('Not found', { status: 404 });
  return new Response(JSON.stringify(data.out, null, 2), { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': `attachment; filename="student-${data.roll.replace(/[^\w-]/g, '_')}.json"`, 'Cache-Control': 'no-store' } });
}
