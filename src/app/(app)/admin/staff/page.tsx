import { asUser, requireUser } from '@/lib/auth';
import { addStaff, assignMentor, assignTeaching, resetPassword, unassignTeaching, updateStaff } from '@/actions/admin';
import { ActionForm } from '@/components/form';
import { Empty, Field, Head, Section, SUBJECT } from '@/components/ui';
export const metadata = { title: 'Staff' };
const ROLES = ['lecturer', 'mentor', 'principal', 'admin'];
const Roles = ({ on = [] as string[] }) => <fieldset className="field"><legend className="font-semibold">Roles</legend><div className="flex flex-wrap gap-x-4 gap-y-2">{ROLES.map((r) => <label key={r} className="flex items-center gap-1.5 capitalize"><input type="checkbox" name="roles" value={r} defaultChecked={on.includes(r)} />{r}</label>)}</div></fieldset>;
export default async function Page() {
  const s = await requireUser('admin');
  const { staff, sections, teaching, mentors } = await asUser(s.userId, async (tx) => ({
    staff: await tx`select id, name, login, phone, roles, active from users where roles && '{admin,principal,lecturer,mentor}' order by active desc, name`,
    sections: await tx`select s.* from sections s join academic_years y on y.id = s.year_id where y.is_current order by class_year, s.name`,
    teaching: await tx`select t.*, u.name, s.name as section from teaching_assignments t join users u on u.id = t.user_id join sections s on s.id = t.section_id order by s.name, t.subject_code`,
    mentors: await tx`select u.name, count(*) as n from mentor_assignments m join users u on u.id = m.user_id group by u.name order by 1`,
  }));
  const pick = (role: string) => staff.filter((x) => x.active && x.roles.includes(role)).map((x) => <option key={x.id} value={x.id}>{x.name}</option>);
  const secs = sections.map((x) => <option key={x.id} value={x.id}>{x.name}</option>);
  return <div className="grid gap-10"><Head title="Staff" lead="A lecturer sees only their own subject in their own sections. A mentor sees every subject for assigned students." />
    <Section title="Add a staff member"><ActionForm action={addStaff} submit="Add" reset render="credentials" className="grid gap-4 sm:grid-cols-3"><Field label="Name"><input name="name" required /></Field><Field label="Email"><input name="email" type="email" required /></Field><Field label="Phone (optional)"><input name="phone" /></Field><Roles on={['lecturer']} /></ActionForm></Section>
    <Section title="Who teaches what">{sections.length === 0 ? <Empty>Add sections first.</Empty> : <><ActionForm action={assignTeaching} submit="Assign" className="mb-5 grid items-end gap-4 sm:grid-cols-4"><Field label="Lecturer"><select name="user_id" required>{pick('lecturer')}</select></Field><Field label="Section"><select name="section_id">{secs}</select></Field><Field label="Subject"><select name="subject_code">{Object.entries(SUBJECT).map(([k, v]) => <option key={k} value={k}>{v.name}</option>)}</select></Field></ActionForm>
      <div className="scroll" tabIndex={0}><table className="table"><thead><tr><th>Section</th><th>Subject</th><th>Lecturer</th><th /></tr></thead><tbody>{teaching.map((t) => <tr key={`${t.user_id}${t.section_id}${t.subject_code}`}><td>{t.section}</td><td>{SUBJECT[t.subject_code].name}</td><td>{t.name}</td><td className="num"><ActionForm action={unassignTeaching} submit="Remove" kind="plain" small hidden={{ user_id: t.user_id, section_id: t.section_id, subject_code: t.subject_code }} /></td></tr>)}</tbody></table></div></>}</Section>
    <Section title="Mentors">{mentors.length > 0 && <p className="mb-3">{mentors.map((m) => `${m.name}: ${m.n} students`).join(' · ')}</p>}<ActionForm action={assignMentor} submit="Assign students" className="grid items-end gap-4 sm:grid-cols-4"><Field label="Mentor"><select name="user_id" required>{pick('mentor')}</select></Field><Field label="Section"><select name="section_id">{secs}</select></Field><Field label="Roll numbers (blank = whole section)"><input name="rolls" placeholder="1001, 1002" /></Field></ActionForm></Section>
    <Section title="Everyone">{staff.map((u) => <details key={u.id} className="border-t border-line py-2.5"><summary><strong>{u.name}</strong> <span className="text-soft">{u.login} · {u.roles.join(', ')}{!u.active && ' · cannot sign in'}</span></summary><div className="mt-3 flex flex-wrap items-start gap-6"><ActionForm action={updateStaff} hidden={{ id: u.id }}><Roles on={u.roles} /><label className="flex items-center gap-2"><input type="checkbox" name="active" defaultChecked={u.active} />Can sign in</label></ActionForm>{u.id !== s.userId && <ActionForm action={resetPassword} submit="Make a new password" kind="plain" render="credentials" hidden={{ id: u.id }} />}</div></details>)}</Section></div>;
}
