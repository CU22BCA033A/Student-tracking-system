import { registerAction } from '@/actions/account';
import { ActionForm } from '@/components/form';
import { LogoInput } from '@/components/logo-input';
import { Field, Head, Shell } from '@/components/ui';
export const metadata = { title: 'Register your college' };
export default function Page() {
  return <Shell><div className="mx-auto max-w-3xl"><Head title="Register your college" lead="For the principal or academic coordinator. We check each registration before the account opens, so nobody can register a college they do not represent. Staff, students and parents get their accounts from the college." />
    <ActionForm action={registerAction} submit="Send registration" kind="act" className="grid gap-8">
      <fieldset className="rule grid gap-4 sm:grid-cols-2"><legend className="sr-only">College</legend>
        <Field label="College name"><input name="name" required maxLength={140} autoComplete="organization" /></Field>
        <Field label="College name in Kannada (optional)"><input name="name_kn" lang="kn" maxLength={140} /></Field>
        <Field label="Short name" hint="Shown on phones and used in your sign-in link"><input name="short_name" required maxLength={24} /></Field>
        <Field label="College code"><input name="code" required maxLength={30} /></Field>
        <Field label="Town"><input name="town" required /></Field><Field label="District"><input name="district" required /></Field>
        <div className="field sm:col-span-2"><span>College logo (optional)</span><LogoInput name="" /></div>
      </fieldset>
      <fieldset className="rule grid gap-4 sm:grid-cols-2"><legend className="sr-only">Your account</legend>
        <Field label="Your name"><input name="contact" required autoComplete="name" /></Field>
        <Field label="Official phone"><input name="phone" type="tel" required autoComplete="tel" /></Field>
        <Field label="Official email" hint="You will sign in with this"><input name="email" type="email" required autoComplete="email" /></Field>
        <Field label="Password" hint="At least 10 characters"><input name="password" type="password" minLength={10} required autoComplete="new-password" /></Field>
      </fieldset>
    </ActionForm></div></Shell>;
}
