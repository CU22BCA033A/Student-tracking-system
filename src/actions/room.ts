'use server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { act, message, Problem, type State } from '@/lib/action';
import { asUser, requireUser } from '@/lib/auth';
import { root } from '@/lib/db';
import { GRACE_SECONDS, submit } from '@/lib/room';
async function me(testId: string) {
  const s = await requireUser('student'), id = z.uuid().parse(testId);
  const r = await asUser(s.userId, async (tx) => ({ st: (await tx`select id, extra_time_pct from students where user_id = ${s.userId} and active`)[0], t: (await tx`select id, online, opens_at, closes_at, duration_min from tests where id = ${id} and online and not released`)[0] }));
  if (!r.st || !r.t) throw new Problem('This test is not open to you.');
  return { s, st: r.st as unknown as { id: string; extra_time_pct: number }, t: r.t as unknown as { id: string; opens_at: Date; closes_at: Date; duration_min: number } };
}
export const startTest = act(async (f) => {
  const { s, st, t } = await me(String(f.get('test_id'))), now = Date.now();
  if (now < +t.opens_at) throw new Problem('This test has not opened yet.');
  if (now >= +t.closes_at) throw new Problem('This test has closed.');
  if ((await root()`select 1 from test_entries where test_id = ${t.id} and student_id = ${st.id}`).length) throw new Problem('Marks for you are already entered in this test. Please ask your lecturer.');
  const extra = (t.duration_min * st.extra_time_pct) / 100, ends = new Date(Math.min(now + (t.duration_min + extra) * 60000, +t.closes_at + extra * 60000));
  await root()`insert into online_attempts (college_id, test_id, student_id, ends_at) values (${s.college.id}, ${t.id}, ${st.id}, ${ends}) on conflict do nothing`;
  revalidatePath(`/tests/${t.id}/room`);
});
const payload = z.object({ answers: z.record(z.string().regex(/^\d{1,3}$/), z.string().max(20)), marked: z.array(z.number().int()).max(300), times: z.record(z.string().regex(/^\d{1,3}$/), z.number().min(0).max(36000)) });
export async function saveAttempt(testId: string, data: unknown, final: boolean): Promise<State<{ left: number; closed?: boolean }>> {
  try {
    const { s, st, t } = await me(testId), d = payload.parse(data);
    const [r] = await root()`update online_attempts set answers = ${root().json(d.answers)}, marked = ${root().json(d.marked)}, times = ${root().json(d.times)}, saved_at = now() where test_id = ${t.id} and student_id = ${st.id} and submitted_at is null and ends_at > now() - ${GRACE_SECONDS} * interval '1 second' returning extract(epoch from ends_at - now())::float8 as left`;
    if (!final && r) return { ok: 'Saved', data: { left: r.left } };
    await submit(s.college.id, t.id, [st.id]);
    revalidatePath('/tests');
    return { ok: r ? 'Submitted' : 'Time was already over, so the last saved answers were submitted.', data: { left: 0, closed: true } };
  } catch (e) { return { error: message(e) }; }
}
