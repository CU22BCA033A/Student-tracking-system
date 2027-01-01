import Link from 'next/link';
import { ADVICE, change, goalSplit, type StudentView } from '@/lib/student';
import { isWide, has, type CollegeSession } from '@/lib/auth';
import { cause, day, Empty, EXAM, How, range, round, Section, STREAM, SUBJECT, SubjectName } from './ui';
import { Trend } from './charts';
import { SyllabusMap } from './syllabus-map';
import { WhatIf } from './what-if';
import { ActionForm } from './form';
import { PathPanel, TopicGaps } from './path';
import { addNote } from '@/actions/follow';

export function Bar({ value, color = 'var(--teal-ink)', mark, label }: { value: number; color?: string; mark?: number | null; label: string }) {
  return <span className="relative block h-3 w-full rounded-[2px] bg-sunk" role="img" aria-label={label}><span className="absolute inset-y-0 left-0 rounded-r-[3px]" style={{ width: `${Math.max(0, Math.min(100, value))}%`, background: color }} />{mark != null && <span className="absolute -inset-y-1 w-0.5 bg-ink" style={{ left: `${Math.max(0, Math.min(100, mark))}%` }} />}</span>;
}
export const rankText = (r: NonNullable<StudentView['preds'][number]['rank']>) => r.kind === 'percentile' ? `about ${round(Math.min(r.from, r.to), 1)} to ${round(Math.max(r.from, r.to), 1)} percentile` : `rank about ${round(Number(r.from.toPrecision(2)))} to ${round(Number(r.to.toPrecision(2)))}`;

export function PredictionLine({ p }: { p: StudentView['preds'][number] }) {
  const d = p.detail;
  if (p.low == null) return <div><p className="text-2xl font-semibold">Not enough data yet</p><ul className="mt-1 list-disc pl-5 text-soft">{d.missing.map((m) => <li key={m}>{m.replace(/in (PHY|CHE|MAT|BIO|CSC)/, (_, c) => `in ${SUBJECT[c].name}`)}</li>)}</ul></div>;
  return <div><p className="text-3xl font-semibold">{EXAM[p.exam]} {range(p.low, p.high)}<span className="text-lg font-normal text-soft"> of {p.max}{p.exam === 'BOARD' && ' (theory)'}</span></p>
    <p className="mt-1">{p.confidence[0].toUpperCase() + p.confidence.slice(1)} confidence, from {d.tests} tests{d.mocks ? ` including ${d.mocks} full mock${d.mocks > 1 ? 's' : ''}` : ''}. {round(100 * d.coverage)}% of the syllabus has been tested.</p>
    {!d.weightsVerified && p.exam !== 'BOARD' && <p className="hint">Chapter weightage is not loaded, so questions are spread equally over chapters.</p>}{!d.patternVerified && <p className="hint">The {EXAM[p.exam]} {d.patternYear} pattern has not been verified against an official document.</p>}</div>;
}

export function Profile({ v, s, base }: { v: StudentView; s: CollegeSession; base: string }) {
  const { st, own, chapters, points } = v;
  const p = v.preds.find((x) => x.exam === v.exam.code), names = Object.fromEntries(v.visible.map((c) => [c, SUBJECT[c]]));
  const byId = new Map(chapters.map((c) => [c.id, c]));
  const top = v.next.slice(0, 3), strong = chapters.filter((c) => c.band === 'strong').sort((a, b) => b.score! - a.score!).slice(0, 5);
  const ups = v.visible.flatMap((c) => { const x = change(points, c); return x && x.by >= 4 ? [`${SUBJECT[c].name} is up ${round(x.by)} points since ${day(x.since)}`] : []; });
  const causes = Object.entries(chapters.reduce<Record<string, number>>((a, c) => (c.cause ? { ...a, [c.cause]: (a[c.cause] ?? 0) + 1 } : a), {})).sort((a, b) => b[1] - a[1]);
  const split = p && goalSplit(p), staff = has(s, 'admin', 'principal', 'lecturer', 'mentor');
  const lost = v.lost.wrong + v.lost.negative + v.lost.blank;
  const biggest = [['wrong answers', v.lost.wrong], ['negative marking', v.lost.negative], ['blank questions', v.lost.blank]].sort((a, b) => Number(b[1]) - Number(a[1]))[0];
  const bands = v.preds.filter((x) => x.low != null).map((x) => ({ exam: x.exam, name: EXAM[x.exam], low: (100 * x.low!) / x.max, high: (100 * x.high!) / x.max, goal: x.goal == null ? null : (100 * x.goal) / x.max, subjects: Object.fromEntries(x.detail.perSubject.map((r) => [r.subject, [(100 * r.low) / r.max, (100 * r.high) / r.max] as [number, number]])) }));
  const timeline = [...points.map((t) => ({ at: t.date, text: t.absent ? `${t.name}: absent` : `${t.name}${t.pct.ALL != null ? `: ${round(t.pct.ALL)}%` : ''}`, href: `/tests/${t.id}`, kind: 'Test' })), ...v.interventions.map((i) => ({ at: String(i.done_on ?? i.due_on), text: `${i.chapter}: ${{ remedial: 'remedial class', practice: 'practice set', one_to_one: 'one-to-one help', mentor: 'mentor meeting' }[i.action as 'remedial']}${i.done_on ? '' : ' planned'}`, href: staff ? `/support/${i.id}` : '', kind: 'Extra help' })), ...v.notes.map((n) => ({ at: new Date(n.created_at).toISOString().slice(0, 10), text: `${n.author ?? 'Staff'}: ${n.body}`, href: '', kind: n.shared ? 'Note' : 'Private note' }))].sort((a, b) => b.at.localeCompare(a.at));
  const tested = chapters.filter((c) => c.score != null);
  return <div className="grid gap-10">
    <header className="grid gap-6 lg:grid-cols-[1fr_1.1fr]">
      <div><p className="text-soft">{st.section} · Roll {st.roll_no} · {STREAM[st.stream]}</p><h1 className="mt-1">{st.name}</h1>
        <nav aria-label="Exam" className="no-print mt-4 flex flex-wrap gap-2">{v.targets.map((t) => <Link key={t.exam_code} scroll={false} href={`${base}?exam=${t.exam_code}`} aria-current={t.exam_code === v.exam.code ? 'true' : undefined} className={`btn btn-sm ${t.exam_code === v.exam.code ? 'btn-main' : ''}`}>{EXAM[t.exam_code]}{t.is_primary && ' · main'}</Link>)}</nav>
        <p className="mt-3 text-soft">{v.daysLeft != null ? <><strong className="text-ink">{v.daysLeft} days</strong> to {v.exam.short_name} on {day(v.examDay, true)}</> : `The ${v.exam.short_name} ${v.year} date has not been added to the college calendar.`}</p></div>
      <div className="panel">{!v.full ? <p className="text-soft">You see {v.visible.map((c) => SUBJECT[c].name).join(' and ') || 'no subjects'} for this student. Predictions use every subject, so only mentors, the principal and the admin see them.</p> : p ? <><PredictionLine p={p} />
        {p.rank && <p className="mt-2">{rankText(p.rank)}: an estimate based on {p.rank.year} data{!p.rank.verified && ' that is not verified'}. <How id="rank">About this</How></p>}
        {p.exam !== 'BOARD' && p.low != null && !p.rank && <p className="hint mt-2">No rank is shown: the college has not loaded past score and rank data that covers these marks.</p>}
        {p.detail.merit && <p className="mt-2">Engineering merit <strong>{round(p.detail.merit.low, 1)}–{round(p.detail.merit.high, 1)}%</strong>: half from KCET, half from an estimated {p.detail.merit.boardLow}–{p.detail.merit.boardHigh} of 300 in board Physics, Chemistry and Mathematics{p.detail.merit.practicalAssumed && ' (practical marks not entered are assumed to match theory)'}.</p>}
        {p.exam === 'KCET' && v.kcetBlanks > 0 && <p className="note note-act mt-2">{v.kcetBlanks} question{v.kcetBlanks > 1 ? 's were' : ' was'} left blank in KCET tests. KCET has no negative marking, so answer every question.</p>}
        {p.exam === 'BOARD' && p.detail.internal && <p className="mt-2 text-soft">Practical or internal marks: {p.detail.internal.map((i) => `${SUBJECT[i.subject].name} ${i.marks == null ? 'not entered' : `${i.marks} of ${i.max}`}`).join(' · ')}</p>}
        {p.goal != null && <p className="mt-2">Goal: <strong>{p.goal}</strong>{p.high != null && (p.low! >= p.goal ? ', and the whole range is above it.' : p.high >= p.goal ? ', which is inside the range.' : `, ${round(p.goal - p.high)} marks above the range.`)}</p>}
        {split && <details className="mt-1"><summary className="link text-sm">Marks needed in each subject</summary><table className="table"><tbody>{split.map((r) => <tr key={r.subject}><td><SubjectName code={r.subject} /></td><td className="num">now about {round(r.now)}</td><td className="num">needs about <strong>{round(r.need)}</strong> of {r.max}</td></tr>)}</tbody></table></details>}
        <p className="mt-2"><How id="prediction" /></p></> : <p>No target exam has been chosen yet.</p>}</div>
    </header>

    <PathPanel v={v} />

    {staff && v.flags.length > 0 && <section className="note note-act"><h2>Needs support</h2><ul className="list-disc pl-5">{v.flags.map((f) => <li key={f.text}>{f.text}</li>)}</ul><p className="hint">Only staff see this. <How id="support" /></p></section>}

    <Section title="Do this next" how="priority">{top.length ? <ol className="grid gap-3 lg:grid-cols-3">{top.map((a, i) => { const c = byId.get(a.id)!, weak = v.gaps.filter((g) => g.chapter === a.id).slice(0, 3), learn = v.materials.filter((m) => m.chapter_id === a.id).length; return <li key={a.id} className="panel !border-l-4" style={{ borderLeftColor: 'var(--act)' }}><p className="text-sm text-soft">{i + 1} · {SUBJECT[a.subject].name}</p><h3 className="!text-lg"><Link href={`/students/${st.id}/chapters/${a.id}?exam=${v.exam.code}`}>{a.name}</Link></h3><p className="mt-1">{c.cause ? ADVICE[c.cause] : 'Review recent mistakes, then practise 15 questions.'}</p>{weak.length > 0 && <p className="mt-2">Topics: {weak.map((g) => `${g.name} (${g.right} of ${g.seen} right)`).join(', ')}</p>}<p className="hint mt-2">{a.reason}</p>{(learn > 0 || own) && <p className="no-print mt-2 flex flex-wrap gap-x-4">{learn > 0 && <Link href={own ? `/materials#${a.id}` : `/students/${st.id}/chapters/${a.id}#learn`}>Learn ({learn})</Link>}{own && <Link href={`/mistakes?chapter=${a.id}`}>Retry mistakes</Link>}</p>}</li>; })}</ol> : <Empty>There is not enough chapter-level data yet. Suggestions appear once tests with chapter marks or full answers are entered.</Empty>}
      {v.next.length > 3 && <details className="mt-3"><summary className="link text-sm">Next in line</summary><ul className="mt-2 list-disc pl-5">{v.next.slice(3, 8).map((a) => <li key={a.id}>{a.reason}</li>)}</ul></details>}</Section>

    <Section title={v.paths.get('ALL')?.path === 'top' ? 'Topics where marks are still left' : 'Topics to work on'} how="topics"><TopicGaps v={v} /></Section>

    <Section title="Progress over time" how="scores"><Trend points={points} subjects={names} exams={EXAM} bands={bands} own={own} /></Section>

    <Section title={tested.length ? `Syllabus map: ${tested.filter((c) => c.band === 'strong' || c.band === 'steady').length} of ${chapters.length} chapters are steady or strong` : 'Syllabus map'} how="mastery"><SyllabusMap chapters={chapters} board={v.exam.code === 'BOARD'} equal={!v.weightsVerified} href={(c) => `/students/${st.id}/chapters/${c}?exam=${v.exam.code}`} /></Section>

    <div className="grid gap-10 lg:grid-cols-2">
      <Section title={lost ? `Most marks are lost to ${biggest[0]}` : 'Where marks are lost'} how="lost">{lost ? <><dl className="grid gap-3">{([['Wrong answers', v.lost.wrong, 'marks those questions were worth'], ['Negative marking', v.lost.negative, 'taken off for wrong answers'], ['Left blank', v.lost.blank, 'marks those questions were worth']] as const).map(([t, n, d]) => <div key={t}><dt className="flex justify-between gap-3"><span>{t} <span className="hint">{d}</span></span><strong>{round(n)}</strong></dt><dd><Bar value={(100 * n) / lost} label={`${t}: ${round(n)} marks`} /></dd></div>)}</dl><p className="hint mt-2">Out of {round(v.lost.max)} marks in {v.lost.tests} tests with full answers.</p></> : <Empty>This needs a test entered with each answer.</Empty>}
        {causes.length > 0 && <><h3 className="mt-5 mb-1">Likely reasons</h3><ul>{causes.map(([c, n]) => <li key={c} className="flex justify-between border-t border-line py-1.5"><span>{cause(c)}</span><span className="text-soft">{n} chapter{n > 1 ? 's' : ''}</span></li>)}</ul></>}</Section>
      <Section title="Subjects compared with the class" how="scores"><dl className="grid gap-4">{v.balance.map((b) => <div key={b.subject}><dt className="mb-1 flex justify-between"><SubjectName code={b.subject} />{b.pct == null ? <span className="text-soft">No marks yet</span> : <span><strong>{round(b.pct)}%</strong>{b.avg != null && <span className="text-soft"> · class {round(b.avg)}%</span>}</span>}</dt><dd>{b.pct != null && <Bar value={b.pct} color={SUBJECT[b.subject].color} mark={b.avg} label={`${SUBJECT[b.subject].name}: ${round(b.pct)}%${b.avg != null ? `, class average ${round(b.avg)}%` : ''}`} />}</dd></div>)}</dl><p className="hint mt-3">Average of up to the last 5 tests in each subject. The dark line is the class average.</p>
        <h3 className="mt-5 mb-2">Correct answers by difficulty</h3>{Object.values(v.level).some((l) => l.n) ? <dl className="grid gap-3">{(['easy', 'medium', 'hard'] as const).map((l) => { const x = v.level[l]; return <div key={l}><dt className="flex justify-between capitalize"><span>{l}</span>{x.n ? <span><strong>{round((100 * x.correct) / x.n)}%</strong> <span className="text-soft normal-case">of {x.n} attempted</span></span> : <span className="text-soft normal-case">No questions yet</span>}</dt><dd>{x.n > 0 && <Bar value={(100 * x.correct) / x.n} label={`${l}: ${round((100 * x.correct) / x.n)}%`} />}</dd></div>; })}</dl> : <p className="text-soft">Shown once test questions are tagged with a difficulty.</p>}</Section>
    </div>

    <Section title="What is going well">{strong.length || ups.length ? <ul className="grid gap-1.5">{ups.map((u) => <li key={u}>↑ {u}</li>)}{strong.map((c) => <li key={c.id}>● Strong in {c.name} <span className="text-soft">({SUBJECT[c.subject].name}, from {c.questions} questions)</span></li>)}</ul> : <p className="text-soft">No chapter has reached the Strong level yet. Steady chapters: {chapters.filter((c) => c.band === 'steady').length}.</p>}</Section>

    {v.full && p?.low != null && tested.length > 0 && <Section title="What if accuracy improves?" how="whatif"><WhatIf key={v.exam.code} exam={v.exam.short_name} board={v.exam.code === 'BOARD'} low={p.low} high={p.high!} max={p.max} rows={[...tested].sort((a, b) => v.next.findIndex((n) => n.id === a.id) - v.next.findIndex((n) => n.id === b.id)).filter((c) => p.detail.perSubject.some((x) => x.subject === c.subject)).map((c) => ({ id: c.id, name: `${c.name} (${SUBJECT[c.subject].name})`, subject: c.subject, weight: c.weight, accuracy: c.score! / 100, attempt: c.attemptRate ?? 1, ...v.marksOf(c.subject) }))} /></Section>}

    <Section title="Timeline">{timeline.length ? <ol>{timeline.slice(0, 12).map((t, i) => <li key={i} className="grid grid-cols-[4.5rem_1fr] gap-3 border-t border-line py-2"><span className="text-soft">{day(t.at)}</span><span>{t.href ? <Link href={t.href}>{t.text}</Link> : t.text} <span className="hint">{t.kind}</span></span></li>)}</ol> : <Empty>Tests, extra help and notes will appear here.</Empty>}
      {(isWide(s) || (has(s, 'mentor') && v.full)) && <ActionForm action={addNote} submit="Add note" kind="plain" reset hidden={{ student_id: st.id }} className="mt-4 grid max-w-2xl gap-3"><label className="field"><span>Add a note</span><textarea name="body" rows={2} required maxLength={2000} /></label><label className="flex items-center gap-2"><input type="checkbox" name="shared" />Student and parent can read this note</label></ActionForm>}</Section>
  </div>;
}
