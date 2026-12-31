import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth';
import { SignInFields } from '@/components/sign-in';
import { Shell } from '@/components/ui';
export const metadata = { title: 'Sign in' };
export default async function Page({ searchParams }: { searchParams: Promise<{ reset?: string }> }) {
  if (await getSession()) redirect('/home');
  return <Shell><div className="panel mx-auto my-8 max-w-md"><h1 className="mb-4">Sign in</h1>{(await searchParams).reset && <p className="note note-good mb-4">Your password is changed. Please sign in.</p>}<SignInFields /></div></Shell>;
}
