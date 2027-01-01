import Link from 'next/link';
import { notFound } from 'next/navigation';
import { asUser, requireUser } from '@/lib/auth';
import { loadGrid } from '@/lib/grid';
import { MarksImport } from '@/components/marks-import';
import { ResultUpload } from '@/components/result-upload';
import { Head } from '@/components/ui';
export const metadata = { title: 'Import marks' };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, s = await requireUser('admin', 'lecturer'), g = await loadGrid(s, id);
  if (!g) notFound();
  // One column for each subject: read the sheet by subject. Chapters and answers need their own columns
  const simple = g.cols.length > 0 && g.cols.every((c) => !c.questions) && new Set(g.cols.map((c) => c.code)).size === g.cols.length;
  const offers = simple ? await asUser(s.userId, async (tx) => {
    const [p] = await tx`select sections from exam_patterns where exam_code = ${g.test.exam_code} order by year desc limit 1`, all = (await tx`select code, name from subjects order by sort`).map((x) => ({ code: x.code as string, name: x.name as string }));
    return g.test.exam_code === 'BOARD' || !p ? all : all.filter((x) => (p.sections as { subject: string }[]).some((y) => y.subject === x.code));
  }) : [];
  return <><Head title={`Import: ${g.test.name}`} lead="Every row is checked before anything is saved. If one row has a problem, none are saved."><Link className="btn" href={`/tests/${id}/marks`}>Type them instead</Link></Head>{simple ? <ResultUpload subjects={[]} patterns={[]} today="" existing={{ id, held_on: g.test.held_on, offers, parts: g.cols.map((c) => ({ id: c.id, code: c.code!, label: c.label, max: c.max!, min: c.min ?? 0 })) }} /> : <MarksImport testId={id} cols={g.cols} rows={g.rows} />}</>;
}
