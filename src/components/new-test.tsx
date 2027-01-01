'use client';
import { useState } from 'react';
import { createTest } from '@/actions/tests';
import { ActionForm } from './form';
import { ResultUpload, type Pattern } from './result-upload';
type Props = { sections: { id: string; name: string }[]; patterns: Pattern[]; subjects: { code: string; name: string; board: number }[]; templates: { id: string; name: string }[]; today: string };
/** Two ways to begin: a finished result sheet, or setting the test up by hand. */
export function NewTest(props: Props) {
  const [read, setRead] = useState(false);
  return <div className="grid gap-10"><ResultUpload subjects={props.subjects} patterns={props.patterns} today={props.today} onRead={setRead} />
    {!read && <section className="rule"><h2 className="mb-4">No result sheet? Set up the test and type the marks</h2><ByHand {...props} /></section>}</div>;
}
function ByHand({ sections, patterns, subjects, templates, today }: Props) {
  const [exam, setExam] = useState('NEET'), [level, setLevel] = useState('responses'), [kind, setKind] = useState('chapter'), [tpl, setTpl] = useState('');
  const p = patterns.find((x) => x.exam_code === exam)!, rule = p.sections[0];
  const list = subjects.filter((s) => p.sections.some((x) => x.subject === s.code));
  const count = (s: string, k?: string) => p.sections.filter((x) => x.subject === s && (!k || x.kind === k)).reduce((a, x) => a + x.count, 0);
  const levels: [string, string, string][] = [['totals', 'Total marks', 'Fastest. Shows trends and a rough prediction.'], ['chapters', 'Marks for each chapter', 'Also shows weak chapters.'], ['responses', 'Each answer (A, B, C, D or blank)', 'Full diagnosis: accuracy, blanks, negative marks and causes.']];
  return <ActionForm action={createTest} submit="Continue" className="grid max-w-3xl gap-6">
    {templates.length > 0 && <label className="field"><span>Start from a saved paper (optional)</span><select name="template" value={tpl} onChange={(e) => setTpl(e.target.value)}><option value="">No, start a new one</option>{templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>}
    <div className="grid gap-4 sm:grid-cols-3"><label className="field sm:col-span-2"><span>Test name</span><input name="name" required placeholder="Electrostatics chapter test" /></label><label className="field"><span>Date held</span><input name="held_on" type="date" defaultValue={today} required /></label></div>
    <fieldset><legend className="mb-2 font-semibold">Sections that take this test</legend><div className="flex flex-wrap gap-4">{sections.map((s) => <label key={s.id} className="flex items-center gap-2"><input type="checkbox" name="sections" value={s.id} defaultChecked={sections.length === 1} />{s.name}</label>)}</div></fieldset>
    <div className={tpl ? 'hidden' : 'contents'}>
      <fieldset><legend className="mb-2 font-semibold">What will you enter?</legend><div className="grid gap-2">{levels.map(([v, t, d]) => <label key={v} className={`flex cursor-pointer gap-3 rounded border p-3 ${level === v ? 'border-teal bg-surface' : 'border-line'}`}><input type="radio" name="level" value={v} checked={level === v} onChange={() => setLevel(v)} /><span><strong>{t}</strong><br /><span className="text-soft">{d}</span></span></label>)}</div></fieldset>
      <div className="grid gap-4 sm:grid-cols-3"><label className="field"><span>Pattern</span><select name="exam_code" value={exam} onChange={(e) => setExam(e.target.value)}><option value="NEET">NEET</option><option value="JEE_MAIN">JEE Main</option><option value="KCET">KCET</option><option value="BOARD">Board</option></select></label>
        <label className="field"><span>Type of test</span><select name="kind" value={kind} onChange={(e) => setKind(e.target.value)}><option value="chapter">Chapter test</option><option value="part">Part syllabus</option><option value="full">Full-length mock</option></select></label>
        <label className="field"><span>Duration (minutes)</span><input key={`${exam}${kind}`} name="duration_min" type="number" min={1} defaultValue={kind === 'full' ? p.duration_min : 60} required /></label></div>
      {level === 'chapters' ? <p className="note">Next you choose the chapters, or whole subjects, and their maximum marks. For a full mock with one mark per subject, Total marks is quicker.</p> : <fieldset key={`${exam}${kind}${level}`}><legend className="mb-2 font-semibold">{level === 'totals' ? 'Maximum marks for each subject' : 'Number of questions for each subject'}</legend><p className="hint mb-3">Leave a subject empty if it is not in this test.</p>
        <div className="grid gap-4 sm:grid-cols-3">{list.map((s) => <div key={s.code} className="field"><span>{s.name}</span><input name={`n_${s.code}`} aria-label={s.name} type="number" min={0} defaultValue={kind !== 'full' ? '' : level === 'totals' ? exam === 'BOARD' ? s.board : count(s.code) * rule.marks : count(s.code) || ''} />{level === 'responses' && exam === 'JEE_MAIN' && <label className="hint">of which numerical <input name={`num_${s.code}`} type="number" min={0} defaultValue={kind === 'full' ? count(s.code, 'num') : 0} /></label>}</div>)}</div>
        {level === 'responses' && <div className="mt-4 grid gap-4 sm:grid-cols-3"><label className="field"><span>Marks for a correct answer</span><input name="marks" type="number" step="0.5" min={0.5} defaultValue={exam === 'BOARD' ? 1 : rule.marks} /></label><label className="field"><span>Marks taken off for a wrong answer</span><input name="negative" type="number" step="0.25" min={0} defaultValue={rule.negative} /></label></div>}</fieldset>}
    </div>
  </ActionForm>;
}
