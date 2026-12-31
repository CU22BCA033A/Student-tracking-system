'use client';
import { useState, useTransition } from 'react';
import Link from 'next/link';
import { retryMistake } from '@/actions/follow';
type Q = { id: string; no: number; test: string; testId: string; kind: string; body: string | null; options: string[] | null; chapter: string };
export function Retry({ q }: { q: Q }) {
  const [a, setA] = useState(''), [res, setRes] = useState<{ correct: boolean; key: string; due: string | null }>(), [error, setError] = useState(''), [busy, go] = useTransition();
  return <li className="grid gap-2 border-t border-line py-3"><p><strong>{q.chapter}</strong> <span className="text-soft">Question {q.no}, <Link href={`/tests/${q.testId}`}>{q.test}</Link></span></p>{q.body ? <p className="max-w-3xl whitespace-pre-wrap">{q.body}</p> : <p className="hint">Use your printed question paper for the question.</p>}
    {res ? <p role="status" className={`note ${res.correct ? 'note-good' : ''}`}>{res.correct ? `Correct. ${res.due ? `It comes back on ${res.due.split('-').reverse().join('-')}.` : 'Learned: you got it right three times.'}` : `Not yet. The answer is ${res.key}. Look at the chapter notes, then try again in 3 days.`}</p>
      : <form className="flex flex-wrap items-center gap-3" onSubmit={(e) => { e.preventDefault(); go(async () => { const r = await retryMistake(q.id, a).catch(() => ({ error: 'No connection. Try again.', data: undefined })); if (r.data) setRes(r.data); setError(r.error ?? ''); }); }}>{q.kind === 'num' ? <input className="!w-32" inputMode="decimal" aria-label={`Answer to question ${q.no}`} value={a} onChange={(e) => setA(e.target.value)} /> : <fieldset className="flex flex-wrap gap-x-5 gap-y-2"><legend className="sr-only">Answer to question {q.no}</legend>{'ABCD'.split('').map((o, i) => <label key={o} className="flex min-h-8 items-center gap-1.5"><input type="radio" name={q.id} checked={a === o} onChange={() => setA(o)} />{o}{q.options?.[i] && `. ${q.options[i]}`}</label>)}</fieldset>}<button className="btn btn-sm" disabled={busy || !a}>Check</button>{error && <span className="text-bad">{error}</span>}</form>}</li>;
}
