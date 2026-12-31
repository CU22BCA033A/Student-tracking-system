import { verifyAction } from '@/actions/account';
import { ActionForm } from '@/components/form';
import { Shell } from '@/components/ui';
export const metadata = { title: 'Confirm your email' };
// A button, not an automatic visit: some mail scanners open links and would use them up
export default async function Page({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  return <Shell><div className="mx-auto my-8 grid max-w-md gap-4"><h1>Confirm your email</h1><ActionForm action={verifyAction} submit="Confirm my email" hidden={{ token: (await searchParams).token }} /></div></Shell>;
}
