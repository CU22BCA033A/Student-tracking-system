import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth';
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
  return <><Head title={`Import: ${g.test.name}`} lead="Every row is checked before anything is saved. If one row has a problem, none are saved."><Link className="btn" href={`/tests/${id}/marks`}>Type them instead</Link></Head>{simple ? <ResultUpload subjects={[]} patterns={[]} today="" existing={{ id, held_on: g.test.held_on, parts: g.cols.map((c) => ({ id: c.id, code: c.code!, label: c.label, max: c.max!, min: c.min ?? 0 })) }} /> : <MarksImport testId={id} cols={g.cols} rows={g.rows} />}</>;
}
