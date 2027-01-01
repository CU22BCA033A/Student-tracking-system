import Link from 'next/link';
import { asUser, has, isWide, requireUser } from '@/lib/auth';
import { loadStudent, type Material } from '@/lib/student';
import { chapterNames, needs } from '@/lib/classes';
import { addMaterial, removeMaterial } from '@/actions/follow';
import { ActionForm } from '@/components/form';
import { LEVEL, MaterialList } from '@/components/path';
import { Empty, Field, Head, Section, SUBJECT, SubjectName } from '@/components/ui';
export const metadata = { title: 'Learn' };
export default async function Page({ searchParams }: { searchParams: Promise<{ chapter?: string }> }) {
  const s = await requireUser('admin', 'principal', 'lecturer', 'mentor', 'student'), f = await searchParams;
  if (has(s, 'student')) {
    const v = await asUser(s.userId, async (tx) => { const [me] = await tx`select id from students where user_id = ${s.userId}`; return me ? loadStudent(tx, s, me.id) : null; });
    if (!v) return <Empty>Your student record was not found. Please ask your college office.</Empty>;
    const at = new Map(v.next.map((n, i) => [n.id, i])), list = [...Map.groupBy(v.materials, (m) => m.chapter_id)].flatMap(([id, l]) => { const c = v.chapters.find((x) => x.id === id); return c ? [{ c, l }] : []; }).sort((a, b) => (at.get(a.c.id) ?? 999) - (at.get(b.c.id) ?? 999));
    return <div className="grid gap-9"><Head title={list.length ? `Start with ${list[0].c.name}` : 'Learn'} lead={list.length ? 'Material from your lecturers, with the chapters that can bring you the most marks first.' : undefined} />
      {list.length ? list.map(({ c, l }) => <Section key={c.id} id={c.id} title={c.name}><p className="mb-2 text-soft"><SubjectName code={c.subject} /> · <Link href={`/students/${v.st.id}/chapters/${c.id}`}>Your results in this chapter</Link></p><MaterialList list={l} path={v.pathOf(c.subject)} /></Section>) : <Empty>Your lecturers have not added any material yet. Your <Link href="/plan">study plan</Link> and <Link href="/mistakes">mistake notebook</Link> are ready to use.</Empty>}</div>;
  }
  const d = await asUser(s.userId, async (tx) => {
    const chapters = await tx`select id, name, subject_code, app.may_add_material(subject_code) as ok from chapters order by subject_code, seq`, names = await chapterNames(tx);
    const list = (await tx`select m.*, u.name as author from study_materials m left join users u on u.id = m.created_by order by m.created_at`) as unknown as (Material & { created_by: string; author: string | null })[];
    return { chapters, list, want: needs(await tx`select * from mastery`, names).filter((n) => n.low && chapters.some((c) => c.id === n.chapter && c.ok) && !list.some((m) => m.chapter_id === n.chapter)).slice(0, 4) };
  });
  const may = d.chapters.filter((c) => c.ok), by = Map.groupBy(d.list, (m) => m.chapter_id);
  return <div className="grid gap-10"><Head title="Learning material" lead="Notes, worked examples and links. Each student sees them beside the chapters they need, basics first or hard questions first to suit their path." />
    {d.want.length > 0 && <Section title="Most useful to add next"><ul>{d.want.map((n) => <li key={n.chapter} className="flex flex-wrap items-center justify-between gap-2 border-t border-line py-2"><span><strong>{n.name}</strong> <span className="text-soft">{n.low} of {n.of} students are below Steady, and there is no material yet</span></span><Link className="btn btn-sm" href={`/materials?chapter=${n.chapter}#add`}>Choose</Link></li>)}</ul></Section>}
    {may.length > 0 && <Section id="add" title="Add material"><ActionForm key={f.chapter} action={addMaterial} submit="Add" reset className="grid max-w-3xl gap-4 sm:grid-cols-2"><Field label="Chapter"><select name="chapter_id" defaultValue={may.some((c) => c.id === f.chapter) ? f.chapter : ''} required><option value="">Choose</option>{[...Map.groupBy(may, (c) => c.subject_code as string)].map(([k, l]) => <optgroup key={k} label={SUBJECT[k].name}>{l.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>)}</select></Field><Field label="Level"><select name="level">{Object.entries(LEVEL).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></Field><Field label="Title" className="sm:col-span-2"><input name="title" maxLength={120} required /></Field><Field label="Notes or worked example" className="sm:col-span-2"><textarea name="body" rows={6} maxLength={6000} /></Field><Field label="Link (optional)" hint="For example a video or a PDF" className="sm:col-span-2"><input name="url" type="url" placeholder="https://" maxLength={500} /></Field></ActionForm></Section>}
    <Section title="Added so far">{d.list.length ? [...by].map(([id, l]) => <div key={id} className="mb-5"><h3 className="mb-1">{d.chapters.find((c) => c.id === id)?.name}</h3><MaterialList list={l} path="pass" remove={(m) => <><span className="hint">{(m as (typeof l)[number]).author}</span>{(isWide(s) || (m as (typeof l)[number]).created_by === s.userId) && <ActionForm action={removeMaterial} submit="Remove" kind="plain" small hidden={{ id: m.id }} confirm={`Remove "${m.title}"? Students will no longer see it.`} />}</>} /></div>) : <Empty>Nothing has been added yet.</Empty>}</Section></div>;
}
