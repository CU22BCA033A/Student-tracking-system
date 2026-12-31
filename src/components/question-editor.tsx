'use client';
import { useState, useTransition } from 'react';
import { saveQuestions } from '@/actions/tests';
export type EditQ = { id: string; no: number; subject_code: string; kind: 'mcq' | 'num'; chapter_id: string | null; topic_id: string | null; difficulty: string | null; skill: string | null; correct: string; status: string; marks: number; negative: number; body: string | null; options: string[] | null };
type Ch = { id: string; name: string; subject_code: string; class_year: number; topics: { id: string; name: string }[] };
const DIFF = ['easy', 'medium', 'hard'], SKILL = ['recall', 'concept', 'application', 'calculation'];
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
export function QuestionEditor({ testId, initial, chapters, subjects }: { testId: string; initial: EditQ[]; chapters: Ch[]; subjects: Record<string, string> }) {
  const [qs, setQs] = useState(initial), [changed, setChanged] = useState(new Set<string>()), [msg, setMsg] = useState<{ ok?: string; error?: string }>({}), [busy, go] = useTransition();
  const [bulk, setBulk] = useState({ range: '', chapter: '', topic: '', difficulty: '', skill: '' });
  const [show, setShow] = useState('all');
  const patch = (ids: Set<string>, p: Partial<EditQ>) => { setQs((all) => all.map((q) => (ids.has(q.id) ? { ...q, ...p } : q))); setChanged((c) => new Set([...c, ...ids])); setMsg({}); };
  const options = (subject: string) => [1, 2].map((y) => <optgroup key={y} label={y === 1 ? 'I PUC' : 'II PUC'}>{chapters.filter((c) => c.subject_code === subject && c.class_year === y).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>);
  const bulkSubject = chapters.find((c) => c.id === bulk.chapter)?.subject_code;
  function tag() {
    const nos = new Set<number>();
    for (const part of bulk.range.split(',')) { const m = /^\s*(\d+)\s*(?:[-–]\s*(\d+))?\s*$/.exec(part); if (!m) return setMsg({ error: 'Write question numbers like 1-15 or 1-5, 9, 12.' }); for (let i = Number(m[1]); i <= Number(m[2] ?? m[1]) && i <= 1000; i++) nos.add(i); }
    const hit = qs.filter((q) => nos.has(q.no) && (!bulkSubject || q.subject_code === bulkSubject));
    if (!hit.length) return setMsg({ error: bulkSubject ? `None of those are ${subjects[bulkSubject]} questions.` : 'No questions have those numbers.' });
    if (!bulk.chapter && !bulk.difficulty && !bulk.skill) return setMsg({ error: 'Choose what to apply to these questions.' });
    patch(new Set(hit.map((q) => q.id)), { ...(bulk.chapter && { chapter_id: bulk.chapter, topic_id: bulk.topic || null }), ...(bulk.difficulty && { difficulty: bulk.difficulty }), ...(bulk.skill && { skill: bulk.skill }) });
    setMsg({ ok: `${hit.length} questions tagged. Save when you are ready.${hit.length < nos.size ? ` ${nos.size - hit.length} numbers were skipped because they are in another subject or do not exist.` : ''}` });
  }
  const list = qs.filter((q) => show === 'all' || (show === 'untagged' ? !q.chapter_id : show === 'nokey' ? !q.correct && q.status === 'normal' : q.subject_code === show));
  const untagged = qs.filter((q) => !q.chapter_id).length, nokey = qs.filter((q) => !q.correct && q.status === 'normal').length;
  return <div className="grid gap-5">
    <div className="panel grid gap-3"><h3>Tag many questions at once</h3><div className="grid items-end gap-3 sm:grid-cols-3 lg:grid-cols-6">
      <label className="field"><span>Questions</span><input value={bulk.range} placeholder="1-15" onChange={(e) => setBulk({ ...bulk, range: e.target.value })} /></label>
      <label className="field lg:col-span-2"><span>Chapter</span><select value={bulk.chapter} onChange={(e) => setBulk({ ...bulk, chapter: e.target.value, topic: '' })}><option value="">Leave as it is</option>{[...new Set(qs.map((q) => q.subject_code))].flatMap((s) => [<option key={s} disabled>── {subjects[s]} ──</option>, ...chapters.filter((c) => c.subject_code === s).map((c) => <option key={c.id} value={c.id}>{c.name} ({c.class_year === 1 ? 'I' : 'II'} PUC)</option>)])}</select></label>
      <label className="field"><span>Topic</span><select value={bulk.topic} disabled={!bulk.chapter} onChange={(e) => setBulk({ ...bulk, topic: e.target.value })}><option value="">Whole chapter</option>{chapters.find((c) => c.id === bulk.chapter)?.topics.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
      <label className="field"><span>Difficulty</span><select value={bulk.difficulty} onChange={(e) => setBulk({ ...bulk, difficulty: e.target.value })}><option value="">Leave</option>{DIFF.map((d) => <option key={d} value={d}>{cap(d)}</option>)}</select></label>
      <label className="field"><span>Skill</span><select value={bulk.skill} onChange={(e) => setBulk({ ...bulk, skill: e.target.value })}><option value="">Leave</option>{SKILL.map((d) => <option key={d} value={d}>{cap(d)}</option>)}</select></label>
    </div><button type="button" className="btn justify-self-start" onClick={tag}>Apply to these questions</button></div>
    <div className="sticky top-0 z-[2] flex flex-wrap items-center gap-3 border-b border-line bg-paper py-2"><button className="btn btn-main" disabled={busy || !changed.size} onClick={() => go(async () => { const res = await saveQuestions(testId, qs.filter((q) => changed.has(q.id)).map(({ no: _n, subject_code: _s, kind: _k, ...q }) => q)).catch(() => ({ error: 'No connection. Your changes are still here; try again.' } as { ok?: string; error?: string })); setMsg(res); if (res.ok) setChanged(new Set()); })}>{busy ? 'Saving…' : changed.size ? `Save ${changed.size} changed` : 'No changes'}</button>
      <label className="flex items-center gap-2">Show <select className="!w-auto" value={show} onChange={(e) => setShow(e.target.value)}><option value="all">All {qs.length}</option><option value="untagged">Without a chapter ({untagged})</option><option value="nokey">Without a key ({nokey})</option>{[...new Set(qs.map((q) => q.subject_code))].map((s) => <option key={s} value={s}>{subjects[s]}</option>)}</select></label>
      <span role="status" className={msg.error ? 'text-bad' : 'text-good'}>{msg.error ?? msg.ok}</span></div>
    <div className="scroll" tabIndex={0}><table className="table"><thead><tr><th>Q</th><th>Correct answer</th><th className="min-w-56">Chapter</th><th className="min-w-40">Topic</th><th>Difficulty</th><th>Skill</th><th>Marks</th><th>Counts as</th></tr></thead><tbody>{list.map((q) => { const one = new Set([q.id]); return <tr key={q.id} className={changed.has(q.id) ? 'bg-act-soft' : ''}>
      <td><strong>{q.no}</strong><details><summary className="link text-sm">Text</summary><div className="grid w-72 gap-2 py-2"><textarea aria-label={`Question ${q.no} text`} rows={4} placeholder="Question text, needed only for online tests" value={q.body ?? ''} onChange={(e) => patch(one, { body: e.target.value || null })} />{q.kind === 'mcq' && [0, 1, 2, 3].map((i) => <input key={i} aria-label={`Question ${q.no} option ${'ABCD'[i]}`} placeholder={`Option ${'ABCD'[i]}`} value={q.options?.[i] ?? ''} onChange={(e) => { const o = [0, 1, 2, 3].map((j) => (j === i ? e.target.value : q.options?.[j] ?? '')); patch(one, { options: o.some(Boolean) ? o : null }); }} />)}</div></details></td>
      <td><input aria-label={`Question ${q.no} answer`} className="!w-24 uppercase" value={q.correct} placeholder={q.kind === 'num' ? 'Number' : 'A–D'} onChange={(e) => patch(one, { correct: e.target.value })} /></td>
      <td><select aria-label={`Question ${q.no} chapter`} value={q.chapter_id ?? ''} onChange={(e) => patch(one, { chapter_id: e.target.value || null, topic_id: null })}><option value="">Not tagged ({subjects[q.subject_code]})</option>{options(q.subject_code)}</select></td>
      <td><select aria-label={`Question ${q.no} topic`} value={q.topic_id ?? ''} disabled={!q.chapter_id} onChange={(e) => patch(one, { topic_id: e.target.value || null })}><option value="">—</option>{chapters.find((c) => c.id === q.chapter_id)?.topics.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></td>
      <td><select aria-label={`Question ${q.no} difficulty`} className="!w-28" value={q.difficulty ?? ''} onChange={(e) => patch(one, { difficulty: e.target.value || null })}><option value="">—</option>{DIFF.map((d) => <option key={d} value={d}>{cap(d)}</option>)}</select></td>
      <td><select aria-label={`Question ${q.no} skill`} className="!w-32" value={q.skill ?? ''} onChange={(e) => patch(one, { skill: e.target.value || null })}><option value="">—</option>{SKILL.map((d) => <option key={d} value={d}>{cap(d)}</option>)}</select></td>
      <td className="whitespace-nowrap">+{q.marks} / −{q.negative}</td>
      <td><select aria-label={`Question ${q.no} counts as`} className="!w-44" value={q.status} onChange={(e) => patch(one, { status: e.target.value })}><option value="normal">Normal</option><option value="bonus">Dropped: full marks to all</option><option value="removed">Removed from the test</option></select></td></tr>; })}</tbody></table></div>
    <p className="hint">For more than one correct option, write A,C. Changes to a test that already has marks recalculate every result and are recorded in the audit log.</p>
  </div>;
}
