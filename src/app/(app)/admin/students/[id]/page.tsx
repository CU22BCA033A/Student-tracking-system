import Link from 'next/link';
import { notFound } from 'next/navigation';
import { asUser, requireUser } from '@/lib/auth';
import { deleteStudent, resetPassword, saveConsent, updateStudent, withdrawConsent } from '@/actions/admin';
import { ActionForm } from '@/components/form';
import { Targets } from '@/components/targets';
import { day, Field, Head, Section } from '@/components/ui';
export const metadata = { title: 'Student details' };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireUser('admin');
  const d = await asUser(s.userId, async (tx) => ({
    st: (await tx`select s.*, c.stream from students s join sections c on c.id = s.section_id where s.id = ${id}`)[0], sections: await tx`select id, name from sections order by name`, exams: await tx`select * from exams order by sort`,
    targets: await tx`select * from student_targets where student_id = ${id}`, consents: await tx`select * from consents where student_id = ${id} order by given_on desc`,
    logins: await tx`select u.id, u.login, u.name from users u where u.id in (select user_id from students where id = ${id} union select user_id from guardians where student_id = ${id})`,
  }));
  if (!d.st) notFound();
  const { st } = d;
  return <div className="grid gap-10"><Head title={`Edit ${st.name}`} lead={`Roll number ${st.roll_no}`}><Link className="btn" href="/admin/students#all">All students</Link><Link className="btn" href={`/students/${id}`}>See progress</Link><a className="btn" href={`/students/${id}/export`}>Download all data</a></Head>
    <Section title="Details"><ActionForm action={updateStudent} submit="Save changes" hidden={{ id }} className="grid gap-4 sm:grid-cols-3"><Field label="Name"><input name="name" defaultValue={st.name} required /></Field><Field label="Roll number"><input name="roll_no" defaultValue={st.roll_no} required /></Field><Field label="Section"><select name="section_id" defaultValue={st.section_id}>{d.sections.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field><Field label="Extra time in online tests (%)" hint="Do not record a reason here"><input name="extra_time_pct" type="number" min={0} max={100} defaultValue={st.extra_time_pct} /></Field>
      <div className="grid content-center gap-2 sm:col-span-2"><label className="flex items-center gap-2"><input type="checkbox" name="extra_biology" defaultChecked={st.extra_biology} />Studies Biology as an additional subject</label><label className="flex items-center gap-2"><input type="checkbox" name="active" defaultChecked={st.active} />Studying here now</label></div></ActionForm></Section>
    <Section title="Exams and goals"><Targets student={st} exams={d.exams} targets={d.targets} admin /></Section>
    <Section title="Parent consent">{d.consents.map((c) => <div key={c.id} className="mb-2">{c.guardian_name}, {day(c.given_on, true)}: {c.purpose}. {c.withdrawn_on ? <strong>Withdrawn {day(c.withdrawn_on, true)}</strong> : <ActionForm action={withdrawConsent} submit="Record withdrawal" kind="plain" small hidden={{ id: c.id }} confirm="Record that the parent has withdrawn consent?" />}</div>)}
      <ActionForm action={saveConsent} submit="Record consent" reset hidden={{ student_id: id }} className="grid gap-4 sm:grid-cols-3"><Field label="Parent or guardian"><input name="guardian_name" required /></Field><Field label="Date given"><input name="given_on" type="date" required /></Field><Field label="Purpose"><input name="purpose" defaultValue="Recording test marks and using them to plan study support" required /></Field></ActionForm></Section>
    {d.logins.length > 0 && <Section title="Logins">{d.logins.map((u) => <div key={u.id} className="flex flex-wrap items-center gap-3 border-t border-line py-2"><span>{u.name}: <code>{u.login}</code></span><ActionForm action={resetPassword} submit="Make a new password" kind="plain" small render="credentials" hidden={{ id: u.id }} /></div>)}</Section>}
    <Section title="Delete this student"><p className="mb-3">This permanently removes their marks, predictions, notes and logins, and recalculates class averages. Download their data first if it may be needed.</p><ActionForm action={deleteStudent} submit="Delete permanently" kind="plain" hidden={{ id }} confirm={`Permanently delete ${st.name}?`}><Field label={`Type ${st.roll_no} to confirm`} className="max-w-xs"><input name="typed" autoComplete="off" required /></Field></ActionForm></Section></div>;
}
