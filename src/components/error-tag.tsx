'use client';
import { useState } from 'react';
import { tagError } from '@/actions/tests';
import { REASONS } from '@/lib/reasons';
export function ErrorTag({ question, student, value, no }: { question: string; student: string; value: string | null; no: number }) {
  const [v, setV] = useState(value ?? ''), [note, setNote] = useState('');
  return <span className="inline-flex items-center gap-2"><select aria-label={`Why question ${no} went wrong`} className="!min-h-8 !w-auto !py-0" value={v} onChange={async (e) => { const old = v, next = e.target.value; setV(next); const r = await tagError(question, student, next || null).catch(() => ({ error: 'No connection' })); if (r.error) { setV(old); setNote(r.error); } else setNote('Saved'); }}><option value="">Choose</option>{Object.entries(REASONS).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select><small role="status" className="text-soft">{note}</small></span>;
}
