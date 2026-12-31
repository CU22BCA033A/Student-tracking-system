import Link from 'next/link';
import { notFound } from 'next/navigation';
import { asUser, audit, requireUser } from '@/lib/auth';
import { loadStudent } from '@/lib/student';
import { PrintButton } from '@/components/form';
import { ReportCard } from '@/components/report-card';
export const metadata = { title: 'Report card' };
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ lang?: string }> }) {
  const { id } = await params, lang = (await searchParams).lang === 'kn' ? 'kn' : 'en', s = await requireUser();
  const v = await asUser(s.userId, async (tx) => { const v = await loadStudent(tx, s, id, undefined, true); if (v) await audit(tx, s, 'report.opened', { roll: v.st.roll_no }); return v; });
  if (!v?.full) notFound();
  return <><div className="no-print mb-6 flex flex-wrap items-center gap-3"><PrintButton>{lang === 'kn' ? 'ಮುದ್ರಿಸಿ ಅಥವಾ PDF ಉಳಿಸಿ' : 'Print or save as PDF'}</PrintButton><Link className="btn" href={`?lang=${lang === 'kn' ? 'en' : 'kn'}`}>{lang === 'kn' ? 'English' : 'ಕನ್ನಡ'}</Link><span className="hint">Only released tests are listed.</span></div><ReportCard v={v} college={s.college} lang={lang} /></>;
}
