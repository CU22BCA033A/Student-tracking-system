import Link from 'next/link';
import { asUser, requireUser } from '@/lib/auth';
import { draftMessages, updateMessage } from '@/actions/follow';
import { ActionForm } from '@/components/form';
import { MessageCard } from '@/components/message-card';
import { day, Empty, Field, Head, Section } from '@/components/ui';
export const metadata = { title: 'Parent messages' };
export const maxDuration = 60;
export default async function Page() {
  const s = await requireUser('admin', 'principal', 'mentor');
  const d = await asUser(s.userId, async (tx) => ({ sections: await tx`select distinct c.id, c.name from sections c join students s on s.section_id = c.id order by c.name`, rows: await tx`select m.*, s.name, s.roll_no, c.name as section from parent_messages m join students s on s.id = m.student_id join sections c on c.id = s.section_id order by m.updated_at desc, s.roll_no limit 400` }));
  const open = d.rows.filter((r) => r.status !== 'sent').sort((a, b) => a.roll_no.localeCompare(b.roll_no)), sent = d.rows.filter((r) => r.status === 'sent');
  return <div className="grid gap-10"><Head title={open.length ? `${open.length} messages to review` : 'Parent messages'} lead="Nothing is ever sent by this app. You read each message, send it yourself by phone or email, then mark it as sent." />
    <Section title="Prepare messages"><ActionForm action={draftMessages} submit="Prepare" className="grid items-end gap-4 sm:grid-cols-4"><Field label="Section"><select name="section_id">{d.sections.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field><Field label="Language"><select name="lang"><option value="en">English</option><option value="kn">ಕನ್ನಡ (Kannada)</option></select></Field></ActionForm><p className="hint mt-2">Uses released results only. Please read Kannada messages carefully before sending.</p></Section>
    <Section title="To review and send">{open.length ? <ul className="grid gap-4 lg:grid-cols-2">{open.map((m) => <li key={m.id} className="panel"><p className="mb-2 flex justify-between"><Link href={`/students/${m.student_id}`}><strong>{m.name}</strong></Link><span className="text-soft">{m.section} · {m.status === 'reviewed' ? '✓ Reviewed' : 'Not reviewed'}</span></p><MessageCard key={m.status} id={m.id} body={m.body} lang={m.lang} status={m.status} action={updateMessage} /></li>)}</ul> : <Empty>No messages are waiting.</Empty>}</Section>
    {sent.length > 0 && <Section title="Sent"><ul>{sent.slice(0, 50).map((m) => <li key={m.id} className="border-t border-line py-2">{day(m.updated_at, true)} · {m.name} ({m.section})</li>)}</ul></Section>}</div>;
}
