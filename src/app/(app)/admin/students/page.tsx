import Link from 'next/link';
import { asUser, requireUser } from '@/lib/auth';
import { addStudent, createLogins } from '@/actions/admin';
import { ActionForm } from '@/components/form';
import { StudentImport } from '@/components/student-import';
import { Empty, Field, Head, Section } from '@/components/ui';
export const metadata = { title: 'Students' };
export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string; section?: string }> }) {
  const s = await requireUser('admin'), f = await searchParams;
  const { sections, students } = await asUser(s.userId, async (tx) => ({
    sections: await tx`select s.id, s.name from sections s join academic_years y on y.id = s.year_id where y.is_current order by class_year, s.name`,
    students: await tx`select s.id, s.section_id, s.roll_no, s.name, s.active, s.user_id is not null as login, c.name as section, exists (select from guardians g where g.student_id = s.id) as parent, exists (select from consents k where k.student_id = s.id and k.withdrawn_on is null) as consent from students s join sections c on c.id = s.section_id order by c.name, s.roll_no`,
  }));
  if (!sections.length) return <><Head title="Students" /><Empty action={<Link href="/admin/sections" className="btn btn-main">Add sections</Link>}>Add your sections first.</Empty></>;
  const missing = students.filter((x) => x.active && !x.consent).length;
  const q = (f.q ?? '').trim().toLowerCase(), shown = students.filter((x) => (!q || x.name.toLowerCase().includes(q) || x.roll_no.toLowerCase().startsWith(q)) && (!f.section || x.section_id === f.section));
  return <div className="grid gap-10"><Head title={`${students.length} students`} lead={missing ? `Parent consent has not been recorded for ${missing} students.` : undefined}><a className="btn btn-main" href="#add">Add a student</a><a className="btn" href="#import">Add many from Excel</a></Head>
    <div className="grid gap-8 lg:grid-cols-2"><Section id="add" title="Add one student"><ActionForm action={addStudent} submit="Add student" reset className="grid gap-4 sm:grid-cols-2"><Field label="Name"><input name="name" required /></Field><Field label="Roll number"><input name="roll_no" required /></Field><Field label="Section"><select name="section">{sections.map((x) => <option key={x.id}>{x.name}</option>)}</select></Field></ActionForm></Section>
      <Section id="import" title="Add many from Excel"><StudentImport /></Section></div>
    <Section title="Make logins for a section"><p className="mb-3 text-soft">Makes logins only for people who do not have one yet, and shows the passwords once so that you can print them.</p><ActionForm action={createLogins} submit="Make logins" render="credentials" className="grid items-end gap-4 sm:grid-cols-4"><Field label="Section"><select name="section_id">{sections.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field><Field label="For"><select name="who"><option value="students">Students</option><option value="parents">Parents</option></select></Field></ActionForm></Section>
    <Section id="all" title="All students">{students.length > 0 && <form action="/admin/students#all" className="mb-4 flex flex-wrap items-end gap-3"><Field label="Name or roll number"><input name="q" type="search" defaultValue={f.q} /></Field><Field label="Section"><select name="section" defaultValue={f.section ?? ''}><option value="">All</option>{sections.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field><button className="btn">Show</button></form>}{students.length && !shown.length ? <Empty>No students match this choice.</Empty> : students.length ? <div className="scroll" tabIndex={0}><table className="table"><thead><tr><th>Roll</th><th>Name</th><th>Section</th><th>Logins</th><th>Consent</th><th /></tr></thead><tbody>{shown.map((x) => <tr key={x.id}><td>{x.roll_no}</td><td><Link href={`/admin/students/${x.id}`}>{x.name}</Link>{!x.active && ' (left)'}</td><td>{x.section}</td><td>{[x.login && 'student', x.parent && 'parent'].filter(Boolean).join(', ') || 'none'}</td><td>{x.consent ? 'Recorded' : 'Missing'}</td><td className="num"><Link className="btn btn-sm" href={`/admin/students/${x.id}`} aria-label={`Edit ${x.name}`}>Edit</Link></td></tr>)}</tbody></table></div> : <Empty>No students yet. Import a file or add one above.</Empty>}</Section></div>;
}
