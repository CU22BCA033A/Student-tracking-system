'use client';
import { useState, useTransition } from 'react';
import { planItem } from '@/actions/follow';
type Item = { id: string; name: string; subject: string; color: string; kind: string; minutes: number; reason: string; done: boolean };
const WORD: Record<string, string> = { learn: 'Learn', revise: 'Revise', practise: 'Practise' };
export function PlanItem({ item, edit }: { item: Item; edit: boolean }) {
  const [error, setError] = useState(''), [busy, go] = useTransition();
  const run = (c: 'done' | 'undone' | 'remove') => go(async () => { const r = await planItem(item.id, c).catch(() => ({ error: 'No connection. Try again.' })); setError(r.error ?? ''); });
  return <li className="flex gap-3 border-b border-line py-2.5"><input type="checkbox" className="mt-1" aria-label={`${item.name} done`} checked={item.done} disabled={!edit || busy} onChange={(e) => run(e.target.checked ? 'done' : 'undone')} /><span className="flex-1"><span className={item.done ? 'text-soft line-through' : ''}><strong>{WORD[item.kind]}</strong> {item.name}</span><span className="flex items-center gap-1.5 text-sm text-soft"><span className="dot" style={{ background: item.color }} />{item.subject} · {item.minutes} min</span><span className="hint block">{item.reason}</span>{error && <span className="text-sm text-bad">{error}</span>}</span>{edit && <button className="link self-start text-sm" disabled={busy} aria-label={`Remove ${item.name}`} onClick={() => run('remove')}>Remove</button>}</li>;
}
