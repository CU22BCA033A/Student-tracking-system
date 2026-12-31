import Link from 'next/link';
import { asUser, requireUser } from '@/lib/auth';
import { Head } from '@/components/ui';
export const metadata = { title: 'Setup guide' };
export default async function Page() {
  const s = await requireUser('admin');
  const [c] = await asUser(s.userId, (tx) => tx`select (select count(*) from academic_years where is_current) as years, (select count(*) from sections) as sections, (select count(*) from teaching_assignments) as teaching, (select count(*) from users where roles && '{lecturer}') as staff, (select count(*) from students) as students, (select count(*) from tests where not is_template) as tests`);
  const steps: [string, string, boolean, string][] = [
    ['Check the college name and logo', '/admin/college', true, s.college.logo_version ? 'Logo added' : 'No logo yet; the initials are shown'],
    ['Add the academic year', '/admin/sections', c.years > 0, c.years ? 'Done' : 'For example 2026–27'], ['Add sections', '/admin/sections', c.sections > 0, `${c.sections} added`],
    ['Add staff', '/admin/staff', c.staff > 0, `${c.staff} lecturers`], ['Say who teaches which subject', '/admin/staff', c.teaching > 0, `${c.teaching} assignments`],
    ['Add students', '/admin/students', c.students > 0, `${c.students} students`], ['Record the first test', '/tests/new', c.tests > 0, `${c.tests} tests`],
  ];
  const next = steps.find((x) => !x[2]);
  return <div><Head title={next ? `Next: ${next[0].toLowerCase()}` : 'Setup is complete'} lead={<>You can leave at any point and come back. Your sign-in link: <strong>/c/{s.college.slug}</strong></>}>{next && <Link className="btn btn-act" href={next[1]}>Continue</Link>}</Head>
    <ol>{steps.map(([t, href, done, note], i) => <li key={t} className="flex items-center gap-4 border-t border-line py-3"><span className={`tag ${done ? 'band-strong' : ''}`}>{done ? '✓ Done' : i + 1}</span><Link href={href} className="font-semibold">{t}</Link><span className="text-soft">{note}</span></li>)}</ol></div>;
}
