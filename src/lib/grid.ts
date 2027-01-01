import 'server-only';
import { asUser, has, type CollegeSession } from './auth';
import { formatAnswers } from '@/engine/answers';
import type { Col, GridRow } from '@/components/marks-grid';
import { SUBJECT } from '@/components/ui';
/** Columns and rows a person may fill in for a test. */
export async function loadGrid(s: CollegeSession, id: string) {
  return asUser(s.userId, async (tx) => {
    const [test] = await tx`select * from tests where id = ${id} and not is_template and id in (select app.editable_tests())`;
    if (!test) return null;
    const mine = new Set((await tx`select section_id, subject_code from teaching_assignments where user_id = ${s.userId}`).map((r) => r.subject_code as string));
    const ok = (sub: string) => has(s, 'admin') || mine.has(sub);
    const qs = await tx`select no, subject_code, kind, marks, negative from questions where test_id = ${id} order by no`;
    const parts = await tx`select * from test_parts where test_id = ${id} order by seq`;
    const negative = test.exam_code === 'NEET' || test.exam_code === 'JEE_MAIN';
    const cols: Col[] = qs.length
      ? [...new Set(qs.map((q) => q.subject_code as string))].filter(ok).map((c) => ({ id: c, label: SUBJECT[c].name, group: '', questions: qs.filter((q) => q.subject_code === c).map((q) => ({ no: q.no, kind: q.kind })) }))
      : parts.filter((p) => ok(p.subject_code)).map((p) => ({ id: p.id, code: p.subject_code as string, label: p.label, group: p.label === SUBJECT[p.subject_code].name ? '' : SUBJECT[p.subject_code].name, max: p.max_marks, min: negative && p.component === 'theory' ? -Math.ceil(p.max_marks / 4) : 0 }));
    const students = await tx`select s.id, s.roll_no, s.name, c.name as section, e.status from students s join sections c on c.id = s.section_id join test_sections ts on ts.section_id = s.section_id and ts.test_id = ${id} left join test_entries e on e.student_id = s.id and e.test_id = ${id} where s.active order by c.name, s.roll_no`;
    const answers = new Map((await tx`select * from responses where test_id = ${id}`).map((r) => [`${r.student_id}|${r.subject_code}`, r.answers]));
    const marks = new Map((await tx`select m.* from part_marks m join test_parts p on p.id = m.part_id where p.test_id = ${id}`).map((r) => [`${r.student_id}|${r.part_id}`, r.marks]));
    const rows: GridRow[] = students.map((st) => ({ id: st.id, roll: st.roll_no, name: st.name, section: st.section, cells: cols.map((c, i) => {
      if (st.status === 'absent') return i === 0 ? 'AB' : '';
      const k = `${st.id}|${c.id}`;
      return c.questions ? answers.has(k) ? formatAnswers(answers.get(k), c.questions) : '' : marks.has(k) ? String(marks.get(k)) : '';
    }) }));
    return { test, cols, rows };
  });
}
