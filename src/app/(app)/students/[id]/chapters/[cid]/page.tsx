import Link from 'next/link';
import { notFound } from 'next/navigation';
import { asUser, has, requireUser } from '@/lib/auth';
import { ADVICE, loadStudent } from '@/lib/student';
import { toQuestion } from '@/lib/recompute';
import { scoreAnswer } from '@/engine/scoring';
import { CAUSE_TEXT } from '@/engine/mastery';
import { correctCause } from '@/actions/follow';
import { ActionForm } from '@/components/form';
import { Bar } from '@/components/profile';
import { BandTag, cause, day, Empty, Head, round, Section, SUBJECT } from '@/components/ui';
import { REASONS } from '@/lib/reasons';
import { MaterialList } from '@/components/path';
export const metadata = { title: 'Chapter' };
const WORD: Record<string, string> = { correct: '✓ Correct', wrong: '✗ Wrong', blank: '– Blank', bonus: '✓ Full marks to all', excluded: 'Not counted' };
export default async function Page({ params, searchParams }: { params: Promise<{ id: string; cid: string }>; searchParams: Promise<{ exam?: string }> }) {
  const { id, cid } = await params, { exam } = await searchParams, s = await requireUser();
  const d = await asUser(s.userId, async (tx) => {
    const v = await loadStudent(tx, s, id, exam);
    if (!v) return null;
    const [chapter] = await tx`select * from chapters where id = ${cid}`;
    if (!chapter || !v.visible.includes(chapter.subject_code)) return null;
    return { v, chapter, topics: await tx`select * from topics where chapter_id = ${cid} order by seq`, needs: await tx`select c.id, c.name, m.band from chapter_prerequisites p join chapters c on c.id = p.requires_id left join mastery m on m.chapter_id = c.id and m.student_id = ${id} where p.chapter_id = ${cid}`,
      m: (await tx`select * from mastery where student_id = ${id} and chapter_id = ${cid}`)[0],
      qs: await tx`select q.*, t.name as test, t.held_on, r.answers, e.reason from questions q join responses r on r.test_id = q.test_id and r.subject_code = q.subject_code and r.student_id = ${id} join tests t on t.id = q.test_id left join error_reasons e on e.question_id = q.id and e.student_id = ${id} where q.chapter_id = ${cid} order by t.held_on, q.no`,
      parts: await tx`select p.max_marks, m.marks, t.id as test_id, t.name as test, t.held_on from test_parts p join part_marks m on m.part_id = p.id and m.student_id = ${id} join tests t on t.id = p.test_id where p.chapter_id = ${cid} order by t.held_on` };
  });
  if (!d) notFound();
  const c = d.v.chapters.find((x) => x.id === cid), band = d.m?.band ?? 'untested', why = (d.m?.cause_override ?? d.m?.cause) as keyof typeof CAUSE_TEXT | null;
  const seen = d.qs.map((q) => ({ q, o: scoreAnswer(toQuestion(q), q.answers[q.no]) })).filter((x) => x.o.outcome !== 'excluded');
  const tests = [...Map.groupBy(seen, (x) => x.q.test_id as string)].map(([, l]) => ({ id: l[0].q.test_id, name: l[0].q.test, at: l[0].q.held_on, got: l.filter((x) => x.o.outcome === 'correct' || x.o.outcome === 'bonus').length, of: l.length, unit: 'correct' })).concat(d.parts.map((p) => ({ id: p.test_id, name: p.test, at: p.held_on, got: p.marks, of: p.max_marks, unit: 'marks' }))).sort((a, b) => a.at.localeCompare(b.at));
  const learn = d.v.materials.filter((m) => m.chapter_id === cid), adds = has(s, 'admin', 'principal', 'lecturer');
  const canCorrect = has(s, 'admin', 'lecturer') || (has(s, 'mentor') && d.v.full);
  return <div className="grid gap-9"><Head title={d.chapter.name} lead={<>{SUBJECT[d.chapter.subject_code].name} · {d.chapter.class_year === 1 ? 'I' : 'II'} PUC · <Link href={d.v.own ? '/home' : `/students/${id}`}>{d.v.own ? 'Back to my progress' : d.v.st.name}</Link></>} />
    <div className="grid gap-8 lg:grid-cols-2"><Section title="Level" how="mastery"><p className="flex flex-wrap items-center gap-3 text-2xl font-semibold"><BandTag band={band} />{d.m?.score != null && <span>{round(d.m.score)} of 100</span>}</p><p className="mt-2">{!d.m ? 'This chapter has not been tested yet.' : d.m.score == null ? `Only ${d.m.questions} question${d.m.questions === 1 ? '' : 's'} attempted so far. At least 5 are needed.` : `Based on ${d.m.questions} questions in ${d.m.tests} test${d.m.tests === 1 ? '' : 's'}, ${d.m.confidence} confidence.`}</p>{c && <p className="text-soft">Worth about {round(c.weight, 1)} {d.v.exam.code === 'BOARD' ? 'marks' : 'questions'} in {d.v.exam.short_name}{!d.v.weightsVerified && ' if all chapters count equally (weightage not verified)'}.</p>}
      {d.needs.length > 0 && <p className="mt-3">Builds on {d.needs.map((n, i) => <span key={n.id}>{i > 0 && ', '}<Link href={`/students/${id}/chapters/${n.id}`}>{n.name}</Link> <BandTag band={n.band ?? 'untested'} /></span>)}</p>}</Section>
      <Section title="Likely reason marks are lost" how="cause">{why ? <><p className="text-lg font-semibold">{cause(why)}</p><p className="text-soft">{d.m.cause_override ? 'Set by a lecturer.' : `${d.m.cause_evidence}.`}</p><p className="mt-2">{ADVICE[why]}</p></> : <p className="text-soft">{d.m?.score != null && d.m.score >= 75 ? 'This chapter is strong.' : 'No clear pattern yet. This needs at least 8 attempted questions with difficulty tags.'}</p>}
        {canCorrect && d.m && <ActionForm action={correctCause} submit="Save" kind="plain" small hidden={{ student_id: id, chapter_id: cid }} className="mt-4 flex flex-wrap items-end gap-3"><label className="field"><span>Change the reason</span><select name="cause" defaultValue={d.m.cause_override ?? ''}><option value="">Use the calculated reason</option>{Object.entries(CAUSE_TEXT).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label></ActionForm>}</Section></div>
    {(learn.length > 0 || adds) && <Section id="learn" title="Learn this chapter">{learn.length ? <MaterialList list={learn} path={d.v.pathOf(d.chapter.subject_code)} /> : <p className="text-soft">No material has been added for this chapter.</p>}{adds && <p className="mt-3"><Link href={`/materials?chapter=${cid}#add`}>Add notes or a link</Link></p>}</Section>}
    <Section title="Tests">{tests.length ? <dl className="grid max-w-2xl gap-3">{tests.map((t, i) => <div key={i}><dt className="flex justify-between gap-3"><span><Link href={`/tests/${t.id}`}>{t.name}</Link> <span className="text-soft">{day(t.at)}</span></span><span>{round(t.got, 1)} of {round(t.of)} {t.unit}</span></dt><dd><Bar value={(100 * t.got) / t.of} color={SUBJECT[d.chapter.subject_code].color} label={`${t.got} of ${t.of}`} /></dd></div>)}</dl> : <Empty>No tests on this chapter yet.</Empty>}</Section>
    <Section title="Topics">{d.topics.length ? <table className="table max-w-2xl"><thead><tr><th>Topic</th><th className="num">Correct</th><th className="num">Seen</th></tr></thead><tbody>{d.topics.map((t) => { const l = seen.filter((x) => x.q.topic_id === t.id); return <tr key={t.id}><td>{t.name}</td><td className="num">{l.length ? l.filter((x) => x.o.outcome === 'correct').length : '—'}</td><td className="num">{l.length || 'Not tested'}</td></tr>; })}</tbody></table> : <p className="text-soft">This chapter has no topic list.</p>}</Section>
    {seen.length > 0 && <Section title="Past questions"><div className="scroll" tabIndex={0}><table className="table"><thead><tr><th>Test</th><th>Question</th><th>Difficulty</th><th>Answer</th><th>Correct answer</th><th>Result</th><th>Reason noted</th></tr></thead><tbody>{[...seen].reverse().map(({ q, o }) => <tr key={q.id}><td>{q.test}</td><td>Q{q.no}</td><td className="capitalize">{q.difficulty ?? '—'}</td><td>{q.answers[q.no] || '–'}</td><td>{q.correct.join(' or ')}</td><td>{WORD[o.outcome]}</td><td>{q.reason ? REASONS[q.reason] : ''}</td></tr>)}</tbody></table></div></Section>}</div>;
}
