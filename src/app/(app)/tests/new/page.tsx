import Link from 'next/link';
import { asUser, has, requireUser } from '@/lib/auth';
import { NewTest } from '@/components/new-test';
import { Empty, Head } from '@/components/ui';
export const metadata = { title: 'New test' };
export default async function Page() {
  const s = await requireUser('admin', 'lecturer');
  const d = await asUser(s.userId, async (tx) => ({
    sections: await tx`select s.id, s.name from sections s join academic_years y on y.id = s.year_id where y.is_current ${has(s, 'admin') ? tx`` : tx`and s.id in (select section_id from teaching_assignments where user_id = ${s.userId})`} order by class_year, s.name`,
    patterns: await tx`select distinct on (exam_code) exam_code, duration_min, sections from exam_patterns order by exam_code, year desc`, subjects: await tx`select code, name, board_theory as board from subjects order by sort`, templates: await tx`select id, name from tests where is_template order by created_at desc`,
  }));
  return <><Head title="New test" />{d.sections.length ? <NewTest {...(JSON.parse(JSON.stringify(d)))} today={new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date())} /> : <Empty action={has(s, 'admin') && <Link href="/admin/sections" className="btn btn-main">Add sections</Link>}>{has(s, 'admin') ? 'Add a section first.' : 'You have not been assigned to a section yet. Please ask your college admin.'}</Empty>}</>;
}
