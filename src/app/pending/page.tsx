import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth';
import { mailReady } from '@/lib/mail';
import { resendAction, signOutAction } from '@/actions/account';
import { ActionForm } from '@/components/form';
import { Shell } from '@/components/ui';
export const metadata = { title: 'Waiting for approval' };
export default async function Page() {
  const s = await getSession();
  if (!s) redirect('/signin');
  if (s.college?.status !== 'pending') redirect('/home');
  return <Shell college={s.college} right={<form action={signOutAction}><button className="underline">Sign out</button></form>}><div className="mx-auto my-8 grid max-w-xl gap-5"><h1>Your registration is waiting for approval</h1>
    <p>We have received the details for <strong>{s.college.name}</strong>. The platform owner checks that each registration really comes from the college. {mailReady() ? `We will email ${s.login} with the decision.` : 'Sign in again later to see the decision.'}</p>
    <ol className="grid gap-2"><li>✓ Registration received</li><li>{s.emailVerified ? '✓ Email confirmed' : mailReady() ? '○ Confirm your email using the link we sent' : '○ Email could not be confirmed automatically, so the owner will contact you'}</li><li>○ Approval by the platform owner</li></ol>
    {!s.emailVerified && mailReady() && <ActionForm action={resendAction} submit="Send the email again" kind="plain" />}
  </div></Shell>;
}
