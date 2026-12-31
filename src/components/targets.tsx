import { saveTargets } from '@/actions/admin';
import { targetProblem } from '@/engine/eligibility';
import { ActionForm } from './form';
import { Field } from './ui';
type R = Record<string, any>; // eslint-disable-line
export function Targets({ student, exams, targets, admin }: { student: R; exams: R[]; targets: R[]; admin: boolean }) {
  const has = (c: string) => targets.find((t) => t.exam_code === c);
  return <ActionForm action={saveTargets} hidden={{ student_id: student.id }}>
    <Field label="Exam year" className="max-w-40"><input name="year" type="number" defaultValue={targets[0]?.exam_year ?? new Date().getFullYear() + 1} /></Field>
    <table className="table"><thead><tr><th>Exam</th><th>Main exam</th><th>Goal (marks)</th></tr></thead><tbody>{exams.map((e) => {
      const problem = targetProblem(e as never, student.stream, student.extra_biology && admin, 'note');
      return <tr key={e.code}><td><label className="flex items-center gap-2"><input type="checkbox" name={`on_${e.code}`} defaultChecked={!!has(e.code)} disabled={!!problem} />{e.short_name}</label>{problem && <small className="hint block max-w-md">{problem}</small>}</td><td><input type="radio" name="primary" value={e.code} aria-label={`${e.short_name} is the main exam`} defaultChecked={has(e.code)?.is_primary} disabled={!!problem} /></td><td><input name={`goal_${e.code}`} type="number" min={0} aria-label={`${e.short_name} goal`} defaultValue={has(e.code)?.goal_score ?? ''} disabled={!!problem} className="max-w-28" /></td></tr>;
    })}</tbody></table>
    {student.stream !== 'PCMB' && student.extra_biology && <Field label="Note explaining why NEET is allowed"><input name="override_note" defaultValue={targets.find((t) => t.override_note)?.override_note ?? ''} disabled={!admin} /></Field>}
  </ActionForm>;
}
