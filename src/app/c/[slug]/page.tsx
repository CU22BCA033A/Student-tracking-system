import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { getSession } from '@/lib/auth';
import { root } from '@/lib/db';
import { SignInFields } from '@/components/sign-in';
import { Logo, Shell } from '@/components/ui';
type P = { params: Promise<{ slug: string }> };
const load = async (slug: string) => (await root()`select slug, name, name_kn, short_name, accent, logo_version, is_demo, status from colleges where slug = ${slug} and status in ('approved','suspended')`)[0];
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const c = await load((await params).slug);
  return c ? { title: { absolute: `Sign in · ${c.name}` }, icons: c.logo_version ? `/logo/${c.slug}/icon?v=${c.logo_version}` : undefined } : {};
}
export default async function Page({ params }: P) {
  const c = await load((await params).slug);
  if (!c) notFound();
  if (await getSession()) redirect('/home');
  const brand = c as unknown as Parameters<typeof Logo>[0]['college'] & { accent: string };
  return <Shell college={brand}><div className="mx-auto my-6 max-w-md"><div className="mb-5 grid justify-items-center gap-2 text-center"><Logo college={brand} size={88} /><h1>{c.name}</h1>{c.name_kn && <p lang="kn" className="text-lg">{c.name_kn}</p>}</div>
    <div className="panel">{c.status === 'suspended' ? <p className="note note-bad">This college account is suspended. Please contact your college office.</p> : <SignInFields slug={c.slug} />}</div></div></Shell>;
}
