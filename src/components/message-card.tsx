'use client';
import { useState } from 'react';
import { ActionForm, type FormAction } from './form';
export function MessageCard({ id, body, lang, status, action }: { id: string; body: string; lang: string; status: string; action: FormAction }) {
  const [text, setText] = useState(body), [note, setNote] = useState('');
  return <div className="grid gap-3"><textarea aria-label="Message" lang={lang} rows={9} value={text} readOnly={status === 'reviewed'} onChange={(e) => setText(e.target.value)} /><div className="flex flex-wrap items-start gap-2">{status === 'reviewed' ? <><button className="btn btn-main btn-sm" onClick={async () => { try { await navigator.clipboard.writeText(text); setNote('Copied'); } catch { setNote('Select the text and copy it by hand.'); } }}>Copy message</button><ActionForm action={action} submit="Mark as sent" kind="plain" small hidden={{ id, step: 'sent' }} confirm="Have you sent this message to the parent?" /><ActionForm action={action} submit="Edit again" kind="plain" small hidden={{ id, step: 'draft', body: text }} /></> : <ActionForm action={action} submit="Mark as reviewed" small hidden={{ id, step: 'reviewed', body: text }} />}<ActionForm action={action} submit="Delete" kind="plain" small hidden={{ id, step: 'delete' }} confirm="Delete this message?" /><span role="status">{note}</span></div></div>;
}
