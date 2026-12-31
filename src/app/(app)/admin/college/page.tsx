import { asUser, requireUser } from '@/lib/auth';
import { removeLogo, saveAnalysis, saveCollege } from '@/actions/admin';
import { ActionForm } from '@/components/form';
import { LogoInput } from '@/components/logo-input';
import { Field, Head, Logo, Section } from '@/components/ui';
import { ACCENTS } from '@/lib/settings';
export const metadata = { title: 'College' };
export default async function Page() {
  const s = await requireUser('admin');
  const [c] = await asUser(s.userId, (tx) => tx`select * from colleges`);
  const a = s.college.settings;
  return <div className="grid gap-10"><Head title="College name and logo" />
    <ActionForm action={saveCollege} className="grid gap-4 sm:grid-cols-2">
      <Field label="College name"><input name="name" defaultValue={c.name} required /></Field><Field label="Name in Kannada (optional)"><input name="name_kn" lang="kn" defaultValue={c.name_kn ?? ''} /></Field>
      <Field label="Short name"><input name="short_name" defaultValue={c.short_name} maxLength={24} required /></Field><Field label="College code"><input name="code" defaultValue={c.code} required /></Field>
      <Field label="Town"><input name="town" defaultValue={c.town} required /></Field><Field label="District"><input name="district" defaultValue={c.district} required /></Field>
      <Field label="Official email"><input name="email" type="email" defaultValue={c.email} required /></Field><Field label="Phone"><input name="phone" defaultValue={c.phone} required /></Field>
      <fieldset className="sm:col-span-2"><legend className="mb-2 font-semibold">Header colour</legend><div className="flex flex-wrap gap-4">{Object.entries(ACCENTS).map(([k, v]) => <label key={k} className="flex items-center gap-2 capitalize"><input type="radio" name="accent" value={k} defaultChecked={c.accent === k} /><span className="inline-block h-6 w-10 rounded-sm" style={{ background: v }} />{k}</label>)}</div></fieldset>
      <div className="field sm:col-span-2"><span className="flex items-center gap-3">Logo <Logo college={s.college} /></span><LogoInput name={c.name} accent={c.accent} /></div>
    </ActionForm>
    {s.college.logo_version > 0 && <ActionForm action={removeLogo} submit="Remove the logo" kind="plain" small />}
    <Section title="How results are analysed" how="mastery"><ActionForm action={saveAnalysis} className="grid gap-4 sm:grid-cols-3">
      <Field label="Half-life of old results (days)" hint="A test this old counts half as much"><input name="halfLifeDays" type="number" defaultValue={a.halfLifeDays} /></Field>
      <Field label="Small-sample strength (k)" hint="Higher means small tests change mastery less"><input name="k" type="number" defaultValue={a.k} /></Field>
      <Field label="Target accuracy (%)" hint="Used to work out possible gains"><input name="targetAccuracy" type="number" defaultValue={a.targetAccuracy * 100} /></Field>
      <Field label="Strong from"><input name="strong" type="number" defaultValue={a.bands.strong} /></Field><Field label="Steady from"><input name="steady" type="number" defaultValue={a.bands.steady} /></Field><Field label="Needs work from" hint="Below this is Weak"><input name="needs" type="number" defaultValue={a.bands.needs} /></Field>
      <label className="flex items-center gap-2 sm:col-span-3"><input type="checkbox" name="showRank" defaultChecked={a.showRank} />Let each student see their own rank in the section</label>
    </ActionForm></Section></div>;
}
