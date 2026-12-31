import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth';
import { changePasswordAction } from '@/actions/account';
import { ActionForm } from '@/components/form';
import { Field, Shell } from '@/components/ui';
export const metadata = { title: 'Change password' };
export default async function Page() {
  const s = await getSession();
  if (!s) redirect('/signin');
  return <Shell college={s.college}><div className="mx-auto my-8 grid max-w-md gap-4"><h1>{s.mustChange ? 'Set your own password' : 'Change password'}</h1>{s.mustChange && <p>You signed in with a temporary password. Choose one that only you know.</p>}<ActionForm action={changePasswordAction} submit="Save password"><Field label={s.mustChange ? 'Temporary password' : 'Current password'}><input name="current" type="password" required autoComplete="current-password" /></Field><Field label="New password" hint="At least 10 characters"><input name="password" type="password" minLength={10} required autoComplete="new-password" /></Field></ActionForm></div></Shell>;
}
