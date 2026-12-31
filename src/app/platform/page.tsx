import { asUser, requireOwner } from '@/lib/auth';
import { mailReady } from '@/lib/mail';
import { decideAction, signOutAction } from '@/actions/account';
import { ActionForm } from '@/components/form';
import { day, Empty, Head, Section, Shell } from '@/components/ui';
export const metadata = { title: 'Colleges' };
export default async function Page() {
  const s = await requireOwner();
  const rows = await asUser(s.userId, (tx) => tx`select * from app.owner_colleges()`);
  const pending = rows.filter((r) => r.status === 'pending'), rest = rows.filter((r) => r.status !== 'pending');
  return <Shell right={<><span>{s.name}</span><form action={signOutAction}><button className="underline">Sign out</button></form></>}><Head title={pending.length ? `${pending.length} college${pending.length > 1 ? 's are' : ' is'} waiting for approval` : 'No colleges are waiting'} lead="You see accounts and usage counts only. Student marks are never shown here." />
    {!mailReady() && <p className="note note-act mb-6">Email is not set up, so colleges cannot confirm their address or be told of your decision automatically. Set SMTP_URL and MAIL_FROM to turn it on.</p>}
    <div className="grid gap-8">
      {pending.map((c) => <article key={c.id} className="panel grid gap-3"><div><h2>{c.name}</h2><p className="text-soft">Code {c.code} · {c.town}, {c.district} · registered {day(c.created_at, true)}</p></div>
        <p>{c.contact} · {c.email} {c.email_verified ? <span className="tag">Email confirmed</span> : <span className="tag">Email not confirmed</span>} · {c.phone}</p><p className="hint">Check that these details belong to the college, for example by phoning the number published on its website.</p>
        <div className="flex flex-wrap items-start gap-3"><ActionForm action={decideAction} submit="Approve" hidden={{ id: c.id, status: 'approved' }} />
          <details><summary className="btn">Reject</summary><ActionForm action={decideAction} submit="Reject registration" kind="plain" className="mt-3 grid gap-2" hidden={{ id: c.id, status: 'rejected' }}><label className="field"><span>Reason, sent to the college</span><textarea name="note" required /></label></ActionForm></details></div></article>)}
      <Section title="All colleges">{rest.length ? <div className="scroll" tabIndex={0}><table className="table"><thead><tr><th>College</th><th>Status</th><th className="num">Students</th><th className="num">Staff</th><th className="num">Tests</th><th>Last activity</th><th /></tr></thead><tbody>{rest.map((c) => <tr key={c.id}><td><strong>{c.name}</strong><br /><span className="hint">{c.town} · {c.contact} · {c.phone}</span></td><td className="capitalize">{c.status}</td><td className="num">{c.students}</td><td className="num">{c.staff}</td><td className="num">{c.tests}</td><td>{day(c.last_activity, true)}</td><td>{c.status === 'approved' ? <ActionForm action={decideAction} small kind="plain" submit="Suspend" confirm={`Suspend ${c.name}? Everyone there will be signed out. Data is kept.`} hidden={{ id: c.id, status: 'suspended' }} /> : <ActionForm action={decideAction} small kind="plain" submit={c.status === 'suspended' ? 'Restore' : 'Approve'} hidden={{ id: c.id, status: 'approved' }} />}</td></tr>)}</tbody></table></div> : <Empty>No approved colleges yet.</Empty>}</Section>
    </div></Shell>;
}
