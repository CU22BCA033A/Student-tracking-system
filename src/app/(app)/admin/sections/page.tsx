import { asUser, requireUser } from '@/lib/auth';
import { removeSection, saveSection, saveYear } from '@/actions/admin';
import { ActionForm } from '@/components/form';
import { day, Empty, Field, Head, Section, STREAM } from '@/components/ui';
export const metadata = { title: 'Sections' };
export default async function Page() {
  const s = await requireUser('admin');
  const { years, sections } = await asUser(s.userId, async (tx) => ({ years: await tx`select * from academic_years order by starts_on desc`, sections: await tx`select s.*, (select count(*) from students where section_id = s.id and active) as n from sections s join academic_years y on y.id = s.year_id where y.is_current order by class_year, name` }));
  const current = years.find((y) => y.is_current), y = new Date().getMonth() >= 4 ? new Date().getFullYear() : new Date().getFullYear() - 1;
  return <div className="grid gap-10"><Head title="Academic year and sections" />
    <Section title={current ? `Current year: ${current.name}` : 'Add the academic year'}>{current && <p className="mb-4 text-soft">{day(current.starts_on, true)} to {day(current.ends_on, true)}</p>}
      <details open={!current}><summary className="link mb-3">{current ? 'Start a new year' : 'Year details'}</summary><ActionForm action={saveYear} submit="Save year" className="grid items-end gap-4 sm:grid-cols-4"><Field label="Name"><input name="name" defaultValue={current ? '' : `${y}–${String(y + 1).slice(2)}`} required /></Field><Field label="Starts"><input name="starts_on" type="date" defaultValue={current ? '' : `${y}-06-01`} required /></Field><Field label="Ends"><input name="ends_on" type="date" defaultValue={current ? '' : `${y + 1}-04-30`} required /></Field></ActionForm></details></Section>
    {current && <Section title="Sections"><ActionForm action={saveSection} submit="Add section" reset className="mb-6 grid items-end gap-4 sm:grid-cols-4"><Field label="Name"><input name="name" placeholder="PCMB-A" required /></Field><Field label="Class"><select name="class_year"><option value="1">I PUC</option><option value="2">II PUC</option></select></Field><Field label="Stream"><select name="stream"><option value="PCMB">PCMB</option><option value="PCMC">PCMCs</option></select></Field></ActionForm>
      {sections.length ? <table className="table"><thead><tr><th>Section</th><th>Class</th><th>Stream</th><th className="num">Students</th><th /></tr></thead><tbody>{sections.map((x) => <tr key={x.id}><td>{x.name}</td><td>{x.class_year === 1 ? 'I PUC' : 'II PUC'}</td><td>{STREAM[x.stream]}</td><td className="num">{x.n}</td><td className="num">{x.n === 0 && <ActionForm action={removeSection} submit="Remove" kind="plain" small hidden={{ id: x.id }} confirm={`Remove ${x.name}?`} />}</td></tr>)}</tbody></table> : <Empty>No sections yet. Add your first one above.</Empty>}</Section>}</div>;
}
