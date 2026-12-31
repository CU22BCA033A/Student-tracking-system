import { notFound } from 'next/navigation';
import { asUser, audit, requireUser } from '@/lib/auth';
import { loadStudent, type StudentView } from '@/lib/student';
import { PrintButton } from '@/components/form';
import { ReportCard } from '@/components/report-card';
export const metadata = { title: 'Report cards' };
export const maxDuration = 60;
export default async function Page({ searchParams }: { searchParams: Promise<{ section?: string; lang?: string }> }) {
  const f = await searchParams, s = await requireUser('admin', 'principal', 'mentor');
  if (!/^[0-9a-f-]{36}$/.test(f.section ?? '')) notFound();
  const list = await asUser(s.userId, async (tx) => {
    const out: StudentView[] = [];
    for (const r of await tx`select id from students where section_id = ${f.section!} and active order by roll_no`) { const v = await loadStudent(tx, s, r.id, undefined, true); if (v?.full) out.push(v); }
    await audit(tx, s, 'report.section_opened', { section: out[0]?.st.section, students: out.length });
    return out;
  });
  return <><div className="no-print mb-6 flex items-center gap-3"><PrintButton /><span>{list.length} report cards, one page each. Only released tests are listed.</span></div>{list.map((v) => <ReportCard key={v.st.id} v={v} college={s.college} lang={f.lang === 'kn' ? 'kn' : 'en'} />)}</>;
}
