import Link from 'next/link';
import { asUser, requireUser } from '@/lib/auth';
import { renderWidget } from '@/lib/widget-data';
import { defaults, type Widget } from '@/lib/widgets';
import { DashboardEditor } from '@/components/dashboard-editor';
import { Head } from '@/components/ui';
export const metadata = { title: 'Dashboards' };
export default async function Page({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const f = await searchParams, s = await requireUser('admin', 'principal', 'lecturer', 'mentor');
  const d = await asUser(s.userId, async (tx) => {
    const list = await tx`select * from dashboards order by name`, current = list.find((x) => x.id === f.id) ?? null, widgets = (current?.widgets ?? defaults(s.roles)) as Widget[];
    const parts = []; for (const w of widgets) parts.push(await renderWidget(tx, s, w));
    return { list, current, widgets, parts, sections: await tx`select distinct c.id, c.name from sections c join students x on x.section_id = c.id order by c.name`, chapters: await tx`select id, name, subject_code from chapters order by subject_code, seq` };
  });
  return <><Head title={d.current?.name ?? 'Your dashboard'} lead={d.current ? undefined : 'This is the usual view for your role. Change it and save it under a name of your own.'} />
    {d.list.length > 0 && <nav aria-label="Saved dashboards" className="-mt-2 mb-5 flex flex-wrap gap-2"><Link className={`btn btn-sm ${!d.current ? 'btn-main' : ''}`} href="/dashboards">Usual view</Link>{d.list.map((x) => <Link key={x.id} className={`btn btn-sm ${x.id === d.current?.id ? 'btn-main' : ''}`} href={`/dashboards?id=${x.id}`}>{x.name}</Link>)}</nav>}
    <DashboardEditor key={d.current?.id ?? 'default'} id={d.current?.id ?? null} name={d.current?.name ?? ''} widgets={d.widgets} parts={d.parts} sections={d.sections as unknown as { id: string; name: string }[]} chapters={JSON.parse(JSON.stringify(d.chapters))} /></>;
}
