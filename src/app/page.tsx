import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth';
import { SignInFields } from '@/components/sign-in';
import { Shell } from '@/components/ui';
export default async function Home() {
  if (await getSession()) redirect('/home');
  return (
    <Shell>
      <div className="grid gap-10 py-6 md:grid-cols-[1.2fr_1fr] md:py-14">
        <div className="max-w-xl">
          <h1 className="!text-4xl">From test marks to what to teach next</h1>
          <p className="mt-4 text-lg text-soft">For Pre-University science colleges. Enter the marks of a test and see which chapters need work, why marks are being lost, and whether extra help made a difference.</p>
          <ol className="mt-7 grid gap-3">{['Test: enter totals, chapter marks or full answers', 'Diagnosis: weak chapters with the evidence behind them', 'Action: study plans and remedial classes', 'Retest: compare with similar students to see what worked'].map((t, i) => <li key={t} className="flex gap-3 border-t border-line pt-3"><span className="font-bold text-teal">{i + 1}</span>{t}</li>)}</ol>
          <p className="mt-8"><Link href="/register" className="btn btn-act">Register your college</Link></p>
        </div>
        <div className="panel self-start"><h2 className="mb-4">Sign in</h2><SignInFields /></div>
      </div>
    </Shell>
  );
}
