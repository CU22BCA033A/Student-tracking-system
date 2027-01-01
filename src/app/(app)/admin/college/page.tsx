import Link from 'next/link';
import { asUser, requireUser } from '@/lib/auth';
import { removeLogo, saveCollege, saveShowRank } from '@/actions/admin';
import { ActionForm } from '@/components/form';
import { LogoInput } from '@/components/logo-input';
import { Field, Head, Logo, Section } from '@/components/ui';
import { ACCENTS } from '@/lib/settings';
export const metadata = { title: 'College' };
export default async function Page() {
  const s = await requireUser('admin');
  const [c] = await asUser(s.userId, (tx) => tx`select * from colleges`);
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
    <Section title="What students can see"><ActionForm action={saveShowRank}><label className="flex items-center gap-2"><input type="checkbox" name="showRank" defaultChecked={s.college.settings.showRank} />Let each student see their own rank in the section</label></ActionForm></Section>
    <p className="text-soft">Results are analysed automatically from the tests. There is nothing to set up. <Link href="/admin/rules">Calculation rules (optional)</Link></p></div>;
}
