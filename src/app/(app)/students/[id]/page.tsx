import Link from 'next/link';
import { notFound } from 'next/navigation';
import { asUser, audit, has, isStaff, requireUser } from '@/lib/auth';
import { loadStudent } from '@/lib/student';
import { Profile } from '@/components/profile';
import { Targets } from '@/components/targets';
import { Section } from '@/components/ui';
export const metadata = { title: 'Student progress' };
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ exam?: string }> }) {
  const { id } = await params, { exam } = await searchParams, s = await requireUser();
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const v = await asUser(s.userId, async (tx) => { const v = await loadStudent(tx, s, id, exam); if (v && isStaff(s)) await audit(tx, s, 'student.viewed', { roll: v.st.roll_no }); return v; });
  if (!v) notFound();
  const staff = isStaff(s), manage = has(s, 'admin') || (has(s, 'mentor') && v.full);
  return <>{staff && <div className="no-print mb-5 flex flex-wrap gap-2"><Link className="btn btn-sm" href={`/students?section=${v.st.section_id}`}>{v.st.section}</Link>{has(s, 'admin') && <Link className="btn btn-sm" href={`/admin/students/${id}`}>Edit details</Link>}{v.full && <><Link className="btn btn-sm" href={`/students/${id}/report`}>Report card</Link><Link className="btn btn-sm" href={`/plan?student=${id}`}>Study plan</Link></>}<Link className="btn btn-sm" href={`/support/new?students=${id}`}>Plan extra help</Link>{has(s, 'admin') && <Link className="btn btn-sm" href={`/admin/students/${id}`}>Edit details</Link>}</div>}
    <Profile v={v} s={s} base={`/students/${id}`} />
    {manage && <div className="mt-10"><Section title="Exams and goals"><Targets student={v.st} exams={v.exams} targets={v.targets} admin={has(s, 'admin')} /></Section></div>}</>;
}
