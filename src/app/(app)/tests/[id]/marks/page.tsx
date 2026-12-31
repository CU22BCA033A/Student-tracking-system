import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { loadGrid } from '@/lib/grid';
import { MarksGrid } from '@/components/marks-grid';
import { Empty, Head } from '@/components/ui';
export const metadata = { title: 'Enter marks' };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, s = await requireUser('admin', 'lecturer'), g = await loadGrid(s, id);
  if (!g) notFound();
  const answers = !!g.cols[0]?.questions;
  return <><Head title={g.test.name} lead={answers ? 'Type each student’s answers in order, for example ABCD-AC, with - for a blank. Type AB if the student was absent.' : 'Type marks and press Enter to move down. Type AB if the student was absent. You can paste a block from Excel.'}><Link className="btn" href={`/tests/${id}/import`}>Import a file</Link><Link className="btn btn-main" href={`/tests/${id}`}>See the report</Link></Head>
    {!g.cols.length ? <Empty action={<Link className="btn" href={`/tests/${id}/edit`}>Set up the test</Link>}>There is nothing to fill in yet. Either the test has no chapters, or none of its subjects are yours.</Empty> : !g.rows.length ? <Empty>There are no students in these sections yet.</Empty> : <>{answers && g.cols.reduce((n, c) => n + c.questions!.length, 0) > 60 && <p className="note mb-3">This is a long test to type by hand. Importing the OMR file is much faster.</p>}<MarksGrid testId={id} cols={g.cols} rows={g.rows} /></>}</>;
}
