import Link from 'next/link';
import { notFound } from 'next/navigation';
import { asUser, requireUser } from '@/lib/auth';
import { root } from '@/lib/db';
import { closeExpired } from '@/lib/room';
import { startTest } from '@/actions/room';
import { ActionForm } from '@/components/form';
import { Room, type RoomQuestion } from '@/components/room';
import { Head, SUBJECT } from '@/components/ui';
export const metadata = { title: 'Online test' };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, s = await requireUser('student');
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  await closeExpired(s.college.id);
  const d = await asUser(s.userId, async (tx) => ({ t: (await tx`select * from tests where id = ${id} and online`)[0], st: (await tx`select id, extra_time_pct from students where user_id = ${s.userId}`)[0], a: (await tx`select *, extract(epoch from ends_at - now())::float8 as left from online_attempts where test_id = ${id}`)[0] }));
  if (!d.t || !d.st) notFound();
  const done = (text: string, title = d.t.name as string) => <div className="mx-auto max-w-xl"><Head title={title} lead={text} /><Link className="btn" href="/tests">Back to tests</Link></div>;
  if (d.a?.submitted_at) return done(d.t.released ? `${d.t.name}. The results are out.` : `${d.t.name}. Your lecturer will release the results.`, 'Your test is submitted');
  if (!d.a && d.t.closes_at < new Date()) return done('This test has closed.');
  if (!d.a && d.t.opens_at > new Date()) return done(`Opens ${d.t.opens_at.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })}.`);
  // Only what the student needs to answer: the key and tags stay on the server
  const qs = await root()`select no, subject_code, kind, marks, negative, body, options from questions where test_id = ${id} and college_id = ${s.college.id} and status <> 'removed' order by no`;
  if (!d.a) return <div className="mx-auto max-w-xl"><Head title={d.t.name} lead={`${qs.length} questions in ${Math.round(d.t.duration_min * (1 + d.st.extra_time_pct / 100))} minutes`} /><ul className="mb-6 list-disc pl-5"><li>The clock starts when you press Start and does not stop if you close the page.</li><li>Answers save by themselves. If the connection drops, keep going: they are kept on this device and sent later.</li><li>You can mark a question and come back to it.</li><li>The test is handed in when time runs out.</li>{qs.some((q) => !q.body) && <li>Some questions have no text here. Keep your printed question paper with you.</li>}</ul><ActionForm action={startTest} submit="Start the test" kind="act" hidden={{ test_id: id }} /></div>;
  return <Room testId={id} owner={d.st.id} name={d.t.name} left={d.a.left} savedAt={d.a.saved_at ? +d.a.saved_at : 0} initial={{ answers: d.a.answers, marked: d.a.marked, times: d.a.times }} questions={qs.map((q) => ({ no: q.no, subject: SUBJECT[q.subject_code].name, kind: q.kind, marks: q.marks, negative: q.negative, body: q.body, options: q.options }) as RoomQuestion)} />;
}
