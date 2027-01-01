import type { Metadata } from 'next';
import Link from 'next/link';
import { getSession, has, isStaff, isWide, requireUser } from '@/lib/auth';
import { signOutAction } from '@/actions/account';
import { Nav } from '@/components/nav';
import { Shell } from '@/components/ui';
export async function generateMetadata(): Promise<Metadata> {
  const c = (await getSession())?.college;
  return c ? { title: { default: c.name, template: `%s · ${c.short_name}` }, icons: c.logo_version ? `/logo/${c.slug}/icon?v=${c.logo_version}` : undefined } : {};
}
export default async function Layout({ children }: { children: React.ReactNode }) {
  const s = await requireUser();
  const staff = isStaff(s), kn = has(s, 'parent') && s.lang === 'kn';
  const items: [string, string][] = staff
    ? [['/home', 'Overview'], ['/students', 'Students'], ['/groups', 'Groups'], ...(has(s, 'admin', 'principal', 'lecturer') ? [['/tests', 'Tests'], ['/chapters', 'Chapters']] as [string, string][] : []), ['/support', 'Extra help'], ['/materials', 'Learning material'], ...(isWide(s) || has(s, 'mentor') ? [['/messages', 'Messages']] as [string, string][] : []), ['/calendar', 'Calendar'], ['/dashboards', 'Dashboards'], ...(isWide(s) ? [['/accuracy', 'Prediction check']] as [string, string][] : []), ...(has(s, 'admin') ? [['/admin', 'Settings']] as [string, string][] : [])]
    : has(s, 'student') ? [['/home', 'My progress'], ['/tests', 'Tests'], ['/plan', 'Study plan'], ['/materials', 'Learn'], ['/mistakes', 'Mistakes'], ['/calendar', 'Calendar']]
    : [['/home', kn ? 'ಪ್ರಗತಿ' : 'Progress'], ['/calendar', kn ? 'ದಿನಾಂಕಗಳು' : 'Dates']];
  return <Shell college={s.college} nav={<Nav items={items} />} right={<><Link href="/password" style={{ color: '#fff' }} className="hidden sm:inline" title="Change password">{s.name}</Link><form action={signOutAction}><button className="underline">{kn ? 'ಹೊರಹೋಗಿ' : 'Sign out'}</button></form></>}>{children}</Shell>;
}
