import { asUser, requireUser } from '@/lib/auth';
import { toXlsx } from '@/lib/sheet';
import { SUBJECT } from '@/components/ui';
export async function GET(req: Request) {
  const s = await requireUser('admin');
  const exam = new URL(req.url).searchParams.get('exam') ?? 'NEET';
  const rows = await asUser(s.userId, (tx) => tx`select id, subject_code, class_year, name from chapters where ${exam} = any(exams) order by subject_code, seq`);
  const file = await toXlsx([{ name: 'Weightage', rows: [['Chapter code', 'Subject', 'Class', 'Chapter', 'Expected questions'], ...rows.map((r) => [r.id, SUBJECT[r.subject_code].name, r.class_year === 1 ? 'I PUC' : 'II PUC', r.name, ''])] }], 'Chapter weightage');
  return new Response(file, { headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': `attachment; filename="weightage-${exam.replace(/\W/g, '')}.xlsx"` } });
}
