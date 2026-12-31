import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { loadGrid } from '@/lib/grid';
import { MarksImport } from '@/components/marks-import';
import { Head } from '@/components/ui';
export const metadata = { title: 'Import marks' };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, s = await requireUser('admin', 'lecturer'), g = await loadGrid(s, id);
  if (!g) notFound();
  return <><Head title={`Import: ${g.test.name}`} lead="Every row is checked before anything is saved. If one row has a problem, none are saved."><Link className="btn" href={`/tests/${id}/marks`}>Type them instead</Link></Head><MarksImport testId={id} cols={g.cols} rows={g.rows} /></>;
}
