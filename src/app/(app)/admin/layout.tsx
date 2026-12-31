import { Nav } from '@/components/nav';
import { requireUser } from '@/lib/auth';
export default async function Layout({ children }: { children: React.ReactNode }) {
  await requireUser('admin');
  return <div className="grid gap-6"><div className="-mt-3"><Nav items={[['/admin/guide', 'Setup guide'], ['/admin/college', 'College'], ['/admin/sections', 'Sections'], ['/admin/staff', 'Staff'], ['/admin/students', 'Students'], ['/admin/exams', 'Exam data'], ['/admin/audit', 'Audit log']]} /></div>{children}</div>;
}
