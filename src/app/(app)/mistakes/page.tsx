import Link from 'next/link';
import { asUser, requireUser } from '@/lib/auth';
import { plusDays, today } from '@/lib/student';
import { scoreAnswer } from '@/engine/scoring';
import { toQuestion } from '@/lib/recompute';
import { REVIEW_DAYS } from '@/engine/plan';
import { Retry } from '@/components/retry';
import { day, Empty, Head, Section, SubjectName } from '@/components/ui';
export const metadata = { title: 'Mistake notebook' };
export default async function Page({ searchParams }: { searchParams: Promise<{ chapter?: string }> }) {
  const s = await requireUser('student'), now = today(), { chapter } = await searchParams;
  const rows = await asUser(s.userId, (tx) => tx`select q.*, t.name as test, t.held_on, r.answers, m.stage, m.due_on, c.name as chapter from responses r join tests t on t.id = r.test_id and t.released join questions q on q.test_id = r.test_id and q.subject_code = r.subject_code left join chapters c on c.id = q.chapter_id left join mistake_reviews m on m.question_id = q.id and m.student_id = r.student_id order by q.subject_code, c.seq, t.held_on, q.no`);
  const only = chapter ? rows.find((q) => q.chapter_id === chapter)?.chapter as string | undefined : undefined;
  const all = rows.filter((q) => !chapter || q.chapter_id === chapter).filter((q) => scoreAnswer(toQuestion(q), q.answers[q.no]).outcome === 'wrong').map((q) => ({ q, due: (q.due_on ?? plusDays(q.held_on, REVIEW_DAYS[0])) as string, learned: (q.stage ?? 0) >= 3 }));
  const open = all.filter((m) => !m.learned), due = open.filter((m) => m.due <= now).sort((a, b) => a.due.localeCompare(b.due)), learned = all.length - open.length;
  // Correct answers are never sent before a try
  const row = ({ q }: (typeof all)[number]) => <Retry key={q.id} q={{ id: q.id, no: q.no, test: q.test, testId: q.test_id, kind: q.kind, body: q.body, options: q.options, chapter: q.chapter ?? 'Not tagged' }} />;
  return <div className="grid gap-9"><Head title={due.length ? `Try ${Math.min(15, due.length)} question${due.length === 1 ? '' : 's'} again today` : all.length ? 'Nothing to retry today' : 'Your mistake notebook'} lead={chapter ? <>{only ?? 'This chapter'} only{!all.length && ': no wrong answers collected here'}. <Link href="/mistakes">Show every chapter</Link></> : all.length ? `${all.length} questions collected, ${learned} learned. Each one comes back after 3, 7 and 21 days.` : undefined} />
    {!all.length ? chapter ? null : <Empty>Questions you get wrong are collected here once a test with full answers is released.</Empty> : <>
      {due.length > 0 && <Section title="Try these now" how="mistakes"><ul>{due.slice(0, 15).map(row)}</ul>{due.length > 15 && <p className="hint mt-2">{due.length - 15} more after these. Fifteen at a time is enough.</p>}</Section>}
      <Section title="All mistakes by chapter">{[...Map.groupBy(open, (m) => `${m.q.subject_code}|${m.q.chapter ?? 'Not tagged'}`)].map(([k, l]) => <details key={k} className="border-t border-line py-2"><summary className="flex justify-between gap-3"><span><strong>{k.split('|')[1]}</strong> <span className="text-soft"><SubjectName code={k.split('|')[0]} /></span></span><span>{l.length}</span></summary><ul>{l.map(({ q, due }) => <li key={q.id} className="border-t border-line py-1.5 pl-4"><Link href={`/tests/${q.test_id}`}>{q.test}</Link>, Q{q.no} <span className="hint">{due <= now ? 'ready to try' : `next try ${day(due)}`}</span></li>)}</ul></details>)}</Section></>}</div>;
}
