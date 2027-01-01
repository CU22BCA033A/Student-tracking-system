import Link from 'next/link';
import { asUser, isWide, has, requireUser } from '@/lib/auth';
import { Empty, EXAM, Head, range } from '@/components/ui';
import { redirect } from 'next/navigation';
import { isStaff } from '@/lib/auth';
export const metadata = { title: 'Students' };
type P = { searchParams: Promise<{ q?: string; section?: string; support?: string }> };
export default async function Page({ searchParams }: P) {
  const s = await requireUser(), f = await searchParams;
  if (!isStaff(s)) redirect('/home');
  const d = await asUser(s.userId, async (tx) => ({
    sections: await tx`select distinct c.id, c.name, c.class_year from sections c join students s on s.section_id = c.id order by c.class_year, c.name`,
    rows: await tx`select s.id, s.roll_no, s.name, c.name as section, p.exam_code, p.low, p.high, t.goal_score, (f.student_id is not null) as flag, r.pct from students s join sections c on c.id = s.section_id left join student_targets t on t.student_id = s.id and t.is_primary
      left join lateral (select exam_code, low, high from predictions p where p.student_id = s.id and p.exam_code = t.exam_code order by made_on desc limit 1) p on true left join support_flags f on f.student_id = s.id
      left join lateral (select 100 * sum(marks) / nullif(sum(max_marks), 0) as pct from results r join (select id from tests where held_on > current_date - 60) t on t.id = r.test_id where r.student_id = s.id) r on true
      where s.active ${f.section ? tx`and s.section_id::text = ${f.section}` : tx``} ${f.q ? tx`and (s.name ilike ${`%${f.q}%`} or s.roll_no ilike ${`${f.q}%`})` : tx``} ${f.support ? tx`and f.student_id is not null` : tx``} order by c.name, s.roll_no limit 1000`,
  }));
  const full = isWide(s) || has(s, 'mentor');
  return <><Head title={`${d.rows.length} student${d.rows.length === 1 ? '' : 's'}`}>{has(s, 'admin') && <><Link className="btn btn-main" href="/admin/students#add">Add a student</Link><Link className="btn" href="/admin/students#import">Add many from PDF, Excel or CSV</Link></>}{f.section && full && <><Link className="btn" href={`/reports?section=${f.section}`}>Report cards</Link><Link className="btn" href={`/reports?section=${f.section}&lang=kn`}>Report cards in Kannada</Link></>}{f.section && <a className="btn" href={`/reports/export?section=${f.section}`}>Excel</a>}</Head>
    <form className="mb-5 flex flex-wrap items-end gap-3"><label className="field"><span>Name or roll number</span><input name="q" type="search" defaultValue={f.q} /></label><label className="field"><span>Section</span><select name="section" defaultValue={f.section ?? ''}><option value="">All</option>{d.sections.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label><label className="flex min-h-10 items-center gap-2"><input type="checkbox" name="support" value="1" defaultChecked={!!f.support} />Needs support</label><button className="btn">Show</button></form>
    {d.rows.length ? <div className="scroll" tabIndex={0}><table className="table"><thead><tr><th>Roll</th><th>Name</th><th>Section</th><th className="num">Last 60 days</th>{full && <><th>Predicted range</th><th className="num">Goal</th></>}<th />{has(s, 'admin') && <th />}</tr></thead><tbody>{d.rows.map((r) => <tr key={r.id}><td>{r.roll_no}</td><td><Link href={`/students/${r.id}`}>{r.name}</Link></td><td>{r.section}</td><td className="num">{r.pct == null ? '—' : `${Math.round(r.pct)}%`}</td>{full && <><td>{r.exam_code ? `${EXAM[r.exam_code]} ${range(r.low, r.high)}` : '—'}</td><td className="num">{r.goal_score ?? '—'}</td></>}<td>{r.flag && <span className="tag" style={{ background: 'var(--act)', color: 'var(--on-act)' }}>Needs support</span>}</td>{has(s, 'admin') && <td className="num"><Link className="btn btn-sm" href={`/admin/students/${r.id}`} aria-label={`Edit ${r.name}`}>Edit</Link></td>}</tr>)}</tbody></table></div> : <Empty>{f.q || f.section || f.support ? 'No students match this choice.' : has(s, 'admin') ? 'No students yet. Use the buttons above to add them.' : 'No students are assigned to you yet. Please ask your college admin.'}</Empty>}</>;
}
