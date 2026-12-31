import { forgotAction } from '@/actions/account';
import { ActionForm } from '@/components/form';
import { Field, Shell } from '@/components/ui';
import { mailReady } from '@/lib/mail';
export const metadata = { title: 'Forgot password' };
export default async function Page() {
  return <Shell><div className="mx-auto my-8 grid max-w-md gap-4"><h1>Forgot your password?</h1><p><strong>Students and parents:</strong> ask your college office for a new password.</p>{mailReady() ? <ActionForm action={forgotAction} submit="Send a reset link"><Field label="Staff email"><input name="login" type="email" required /></Field></ActionForm> : <p><strong>Staff:</strong> ask your college admin to reset it.</p>}</div></Shell>;
}
export const dynamic = 'force-dynamic';
