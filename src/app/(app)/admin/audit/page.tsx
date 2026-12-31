import { asUser, requireUser } from '@/lib/auth';
import { Empty, Head } from '@/components/ui';
export const metadata = { title: 'Audit log' };
export default async function Page() {
  const s = await requireUser('admin');
  const rows = await asUser(s.userId, (tx) => tx`select * from audit_log order by at desc limit 300`);
  return <><Head title="Audit log" lead="Who viewed, changed or exported records. Entries cannot be edited or removed. The latest 300 are shown." />{rows.length ? <div className="scroll" tabIndex={0}><table className="table"><thead><tr><th>When</th><th>Who</th><th>What</th><th>Details</th></tr></thead><tbody>{rows.map((r) => <tr key={r.id}><td className="whitespace-nowrap">{new Date(r.at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })}</td><td>{r.user_name}</td><td>{r.action.replace(/[._]/g, ' ')}</td><td className="hint break-all">{Object.entries(r.detail).map(([k, v]) => `${k}: ${v}`).join(', ')}</td></tr>)}</tbody></table></div> : <Empty>Nothing recorded yet.</Empty>}</>;
}
