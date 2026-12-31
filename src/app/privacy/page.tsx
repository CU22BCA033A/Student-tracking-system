import { PRODUCT } from '@/lib/product';
import { Shell } from '@/components/ui';
import { getSession } from '@/lib/auth';
export const metadata = { title: 'Privacy' };
export default async function Page() {
  const s = await getSession();
  return <Shell college={s?.college}><div className="mx-auto max-w-3xl [&_h2]:mt-7 [&_h2]:mb-1.5 [&_li]:mb-1 [&_ul]:list-disc [&_ul]:pl-5"><h1>Privacy</h1><p className="mt-2">Your college decides what is recorded in {PRODUCT} and is the first point of contact about it.</p>
    <h2>What is recorded</h2><ul><li>Students: name, roll number, section, target exams, tests and answers, and results worked out from them</li><li>Parents: login and a consent record</li><li>Staff: name, email, phone if given, and roles</li></ul><p>{PRODUCT} has no fields for Aadhaar number, caste, religion or health details.</p>
    <h2>Who can see it</h2><ul><li>A student sees only their own record. A parent sees only their own child’s.</li><li>A lecturer sees their own subject in their own sections. A mentor sees the students assigned to them.</li><li>The principal and admin see their own college only.</li><li>The platform owner sees colleges and counts, not marks, in the app. Whoever runs the database can technically reach all data, so that access must be limited.</li></ul>
    <h2>How it is used</h2><p>For teaching and study support only. There is no advertising and no third-party tracker. One cookie keeps you signed in and another remembers light or dark mode.</p>
    <h2>Your choices</h2><p>Ask the college office to see, correct, download or delete a student’s record, or to withdraw consent. The admin can do each of these.</p></div></Shell>;
}
