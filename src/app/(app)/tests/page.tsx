import Link from 'next/link';
import { asUser, has, isStaff, requireUser } from '@/lib/auth';
import { closeExpired } from '@/lib/room';
import { day, Empty, EXAM, Head, round } from '@/components/ui';
export const metadata = { title: 'Tests' };
export default async function Page() {
  const s = await requireUser();
  await closeExpired(s.college.id);
  const now = Date.now();
  if (!isStaff(s)) {
    const rows = await asUser(s.userId, (tx) => tx`select t.*, (select 100 * sum(marks) / nullif(sum(max_marks), 0) from results r where r.test_id = t.id) as pct, (select status from test_entries e where e.test_id = t.id) as entry, exists (select from online_attempts o where o.test_id = t.id and o.submitted_at is not null) as submitted from tests t order by held_on desc`);
    return <><Head title="Your tests" />{rows.length ? <ul>{rows.map((t) => { const open = t.online && t.opens_at <= now && t.closes_at > now; return <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-line py-3"><div><strong>{t.name}</strong><br /><span className="text-soft">{day(t.held_on, true)} · {EXAM[t.exam_code]}</span></div>{t.released ? t.entry === 'absent' ? <span className="text-soft">Absent</span> : t.pct != null ? <Link className="btn" href={`/tests/${t.id}`}>{round(t.pct)}% · See what to learn</Link> : <span className="text-soft">No marks entered</span> : t.submitted ? <span className="text-soft">Submitted. Results are not out yet.</span> : open ? <Link className="btn btn-act" href={`/tests/${t.id}/room`}>Open the test</Link> : <span className="text-soft">{t.online && t.opens_at > now ? `Opens ${new Date(t.opens_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })}` : 'Results not released yet'}</span>}</li>; })}</ul> : <Empty>No tests yet. Your results will appear here after your first test.</Empty>}</>;
  }
  const rows = await asUser(s.userId, (tx) => tx`select t.*, (select string_agg(x.name, ', ' order by x.name) from test_sections ts join sections x on x.id = ts.section_id where ts.test_id = t.id) as sections,
    (select count(*) from test_entries e where e.test_id = t.id) as entered, (select count(*) from students st join test_sections ts on ts.section_id = st.section_id where ts.test_id = t.id and st.active) as expected, t.id in (select app.editable_tests()) as editable from tests t where not is_template order by held_on desc, created_at desc`);
  const can = has(s, 'admin', 'lecturer');
  return <><Head title="Tests">{can && <Link href="/tests/new" className="btn btn-main">New test</Link>}</Head>{rows.length ? <div className="scroll" tabIndex={0}><table className="table"><thead><tr><th>Date</th><th>Test</th><th>Sections</th><th className="num">Entered</th><th /></tr></thead><tbody>{rows.map((t) => <tr key={t.id}><td className="whitespace-nowrap">{day(t.held_on)}</td><td><Link href={`/tests/${t.id}`}><strong>{t.name}</strong></Link><br /><span className="hint">{EXAM[t.exam_code]}{t.online && ' · online'}{!t.released && ' · not released to students'}</span></td><td>{t.sections}</td><td className="num">{t.entered} of {t.expected}</td><td className="num">{can && t.editable && <Link href={`/tests/${t.id}/marks`} className={`btn btn-sm ${t.entered < t.expected ? 'btn-act' : ''}`}>{t.entered < t.expected ? 'Enter marks' : 'Edit marks'}</Link>}</td></tr>)}</tbody></table></div> : <Empty action={can && <Link href="/tests/new" className="btn btn-main">Record your first test</Link>}>No tests yet.</Empty>}</>;
}
