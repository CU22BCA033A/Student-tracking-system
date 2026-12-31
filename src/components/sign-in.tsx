import Link from 'next/link';
import { ActionForm } from './form';
import { Field } from './ui';
import { signInAction } from '@/actions/account';
export function SignInFields({ slug }: { slug?: string }) {
  return <><ActionForm action={signInAction} submit="Sign in" hidden={{ slug }}>
    <Field label="Login" hint={slug ? 'Staff: your email. Students: your roll number. Parents: p followed by the roll number.' : 'Staff: your email. Students and parents: the login your college gave you.'}><input name="login" autoComplete="username" autoCapitalize="none" required /></Field>
    <Field label="Password"><input name="password" type="password" autoComplete="current-password" required /></Field>
  </ActionForm><p className="mt-4 text-sm"><Link href="/forgot">Forgot your password?</Link></p></>;
}
