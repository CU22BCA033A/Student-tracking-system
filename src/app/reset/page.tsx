import { resetAction } from '@/actions/account';
import { ActionForm } from '@/components/form';
import { Field, Shell } from '@/components/ui';
export const metadata = { title: 'Choose a new password' };
export default async function Page({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  return <Shell><div className="mx-auto my-8 grid max-w-md gap-4"><h1>Choose a new password</h1><ActionForm action={resetAction} submit="Save new password" hidden={{ token: (await searchParams).token }}><Field label="New password" hint="At least 10 characters"><input name="password" type="password" minLength={10} required autoComplete="new-password" /></Field></ActionForm></div></Shell>;
}
