import { requireUser } from '@/lib/auth';
import { saveAnalysis, standardRules } from '@/actions/admin';
import { ActionForm } from '@/components/form';
import { Field, Head, Section } from '@/components/ui';
import { DEFAULTS } from '@/engine/types';
export const metadata = { title: 'Calculation rules' };
export default async function Page() {
  const s = await requireUser('admin'), a = s.college.settings;
  const standard = (['halfLifeDays', 'k', 'targetAccuracy'] as const).every((x) => a[x] === DEFAULTS[x]) && (['strong', 'steady', 'needs'] as const).every((x) => a.bands[x] === DEFAULTS.bands[x]);
  return <div className="grid gap-8"><Head title={standard ? 'The standard rules are in use' : 'Your college has changed the rules'} lead="Most colleges never need this page. The standard rules work for every student." />
    {!standard && <ActionForm action={standardRules} submit="Go back to the standard rules" kind="act" />}
    <Section title="Change the rules" how="mastery"><details><summary className="link">Show the numbers</summary><ActionForm action={saveAnalysis} className="mt-4 grid gap-4 sm:grid-cols-3">
      <Field label="Half-life of old results (days)" hint="A test this old counts half as much"><input name="halfLifeDays" type="number" defaultValue={a.halfLifeDays} /></Field>
      <Field label="Small-sample strength (k)" hint="Higher means small tests change mastery less"><input name="k" type="number" defaultValue={a.k} /></Field>
      <Field label="Target accuracy (%)" hint="Used to work out possible gains"><input name="targetAccuracy" type="number" defaultValue={a.targetAccuracy * 100} /></Field>
      <Field label="Strong from"><input name="strong" type="number" defaultValue={a.bands.strong} /></Field><Field label="Steady from"><input name="steady" type="number" defaultValue={a.bands.steady} /></Field><Field label="Needs work from" hint="Below this is Weak"><input name="needs" type="number" defaultValue={a.bands.needs} /></Field>
    </ActionForm></details></Section></div>;
}
