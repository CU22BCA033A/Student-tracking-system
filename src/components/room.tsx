'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { saveAttempt } from '@/actions/room';
export type RoomQuestion = { no: number; subject: string; kind: 'mcq' | 'num'; marks: number; negative: number; body: string | null; options: string[] | null };
type Work = { answers: Record<string, string>; marked: number[]; times: Record<string, number> };
export function Room({ testId, owner, name, left, savedAt, initial, questions }: { testId: string; owner: string; name: string; left: number; savedAt: number; initial: Work; questions: RoomQuestion[] }) {
  const store = `abhyasa-room:${testId}:${owner}`;
  const [work, setWork] = useState(initial), [at, setAt] = useState(0), [seconds, setSeconds] = useState(Math.max(0, Math.round(left))), [status, setStatus] = useState('Saved'), [ended, setEnded] = useState(''), [ask, setAsk] = useState(false);
  const live = useRef(initial), end = useRef(0), dirty = useRef(false), busy = useRef(false), since = useRef(0), cur = useRef(0), finishing = useRef(false), visited = useRef(new Set<number>([questions[0]?.no]));
  const clock = useCallback(() => { const n = Date.now(), no = questions[cur.current]?.no; if (since.current && no) live.current = { ...live.current, times: { ...live.current.times, [no]: (live.current.times[no] ?? 0) + (n - since.current) / 1000 } }; since.current = n; }, [questions]);
  const keep = useCallback(() => { try { localStorage.setItem(store, JSON.stringify({ at: Date.now(), work: live.current })); } catch { /* storage may be full or blocked; the server copy remains */ } }, [store]);
  const send = useCallback(async (final: boolean) => {
    if (busy.current && !final) return;
    busy.current = true; clock(); keep(); dirty.current = false; setStatus(final ? 'Submitting…' : 'Saving…');
    const r = await saveAttempt(testId, live.current, final).catch(() => null);
    busy.current = false;
    if (r?.data?.closed) { localStorage.removeItem(store); setEnded(r.ok ?? 'Submitted'); return; }
    if (r?.data) { setStatus('Saved'); end.current = Date.now() + r.data.left * 1000; return; }
    dirty.current = true;
    setStatus(r?.error ?? 'No connection. Your answers are kept on this device.');
    if (final) setTimeout(() => send(true), 4000);
  }, [clock, keep, store, testId]);
  useEffect(() => {
    end.current = Date.now() + left * 1000; since.current = Date.now();
    // after a lost connection the copy on this device can be newer than the server's
    try { const saved = JSON.parse(localStorage.getItem(store) ?? 'null') as { at: number; work: Work } | null; if (saved && saved.at > savedAt) { live.current = saved.work; dirty.current = true; setWork(saved.work); } } catch { /* unreadable copy is ignored */ }
    const tick = setInterval(() => { const s = Math.max(0, Math.round((end.current - Date.now()) / 1000)); setSeconds(s); if (!s && !finishing.current) { finishing.current = true; send(true); } }, 500);
    const auto = setInterval(() => { if (!finishing.current) { if (dirty.current) send(false); else { clock(); keep(); } } }, 5000);
    const again = () => dirty.current && !finishing.current && send(false), warn = (e: BeforeUnloadEvent) => { keep(); if (dirty.current) e.preventDefault(); };
    addEventListener('online', again); addEventListener('beforeunload', warn);
    return () => { clearInterval(tick); clearInterval(auto); removeEventListener('online', again); removeEventListener('beforeunload', warn); };
  }, []); // eslint-disable-line
  const change = (w: Partial<Work>) => { clock(); live.current = { ...live.current, ...w }; dirty.current = true; setWork(live.current); keep(); };
  const go = (i: number) => { if (i < 0 || i >= questions.length) return; clock(); cur.current = i; visited.current.add(questions[i].no); setAt(i); if (dirty.current) send(false); };
  if (ended) return <div className="mx-auto max-w-xl"><h1>{ended === 'Submitted' ? 'Your test is submitted' : 'Your test is over'}</h1><p className="my-4">{ended === 'Submitted' ? 'Your lecturer will release the results.' : ended}</p><Link className="btn btn-main" href="/tests">Back to tests</Link></div>;
  const q = questions[at], a = work.answers[q.no] ?? '', done = questions.filter((x) => work.answers[x.no]).length, m = Math.floor(seconds / 60);
  const state = (x: RoomQuestion) => { const ans = !!work.answers[x.no], mk = work.marked.includes(x.no); return mk ? (ans ? ['Answered and marked', 'act', '★'] : ['Marked', 'act', '☆']) : ans ? ['Answered', 'done', '✓'] : visited.current.has(x.no) || work.times[x.no] ? ['Not answered', 'seen', '–'] : ['Not visited', '', '']; };
  const palette = <div className="grid gap-4">{[...new Set(questions.map((x) => x.subject))].map((sub) => <div key={sub}><h3 className="mb-1.5">{sub}</h3><div className="flex flex-wrap gap-1.5">{questions.map((x, i) => { if (x.subject !== sub) return null; const [t, k, sym] = state(x); return <button key={x.no} onClick={() => go(i)} aria-current={i === at ? 'true' : undefined} aria-label={`Question ${x.no}: ${t}`} className={`h-10 w-10 rounded-sm border text-sm leading-none ${i === at ? 'border-2 border-ink font-bold' : 'border-line'}`} style={k === 'act' ? { background: 'var(--act)', color: 'var(--on-act)' } : k === 'done' ? { background: 'var(--teal)', color: '#fff' } : k === 'seen' ? { background: 'var(--sunk)' } : {}}>{x.no}<span aria-hidden className="block text-[10px]">{sym || '\u00a0'}</span></button>; })}</div></div>)}<p className="hint">✓ answered · – seen, not answered · ☆ marked · ★ answered and marked</p></div>;
  return <div><div className="sticky top-0 z-[2] -mx-4 mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-line bg-paper px-4 py-2"><strong className="min-w-0 truncate">{name}</strong><span role="status" className={`text-sm ${status === 'Saved' ? 'text-soft' : ''}`}>{status}</span><span className="text-xl font-semibold" role="timer" aria-label={`${m} minutes left`} style={seconds < 300 ? { color: 'var(--bad)' } : undefined}>{m}:{String(seconds % 60).padStart(2, '0')}{seconds < 300 && <span className="text-sm"> left</span>}</span></div>
    <div className="grid gap-8 lg:grid-cols-[1fr_20rem]"><div><p className="text-soft">{q.subject} · +{q.marks}{q.negative > 0 ? `, −${q.negative} if wrong` : ', no negative marking'}</p><h1 className="mb-3 !text-2xl">Question {q.no}</h1>{q.body ? <p className="mb-4 whitespace-pre-wrap text-lg">{q.body}</p> : <p className="note mb-4">See question {q.no} on your printed paper.</p>}
      {q.kind === 'num' ? <label className="field max-w-xs"><span>Your answer (a number)</span><input key={q.no} inputMode="decimal" value={a} maxLength={20} onChange={(e) => /^-?\d*\.?\d*$/.test(e.target.value) && change({ answers: { ...live.current.answers, [q.no]: e.target.value } })} /></label> : <fieldset className="grid gap-2"><legend className="sr-only">Options</legend>{'ABCD'.split('').map((o, i) => <label key={o} className={`flex min-h-12 cursor-pointer items-center gap-3 rounded border px-3 py-2 ${a === o ? 'border-2 border-teal bg-surface' : 'border-line'}`}><input type="radio" name={`q${q.no}`} checked={a === o} onChange={() => change({ answers: { ...live.current.answers, [q.no]: o } })} /><strong>{o}</strong>{q.options?.[i]}</label>)}</fieldset>}
      <div className="mt-5 flex flex-wrap gap-2"><button className="btn" disabled={at === 0} onClick={() => go(at - 1)}>Previous</button><button className="btn btn-main" disabled={at === questions.length - 1} onClick={() => go(at + 1)}>Next</button><button className="btn" aria-pressed={work.marked.includes(q.no)} onClick={() => change({ marked: work.marked.includes(q.no) ? work.marked.filter((x) => x !== q.no) : [...work.marked, q.no] })}>{work.marked.includes(q.no) ? 'Remove mark' : 'Mark for review'}</button><button className="btn" disabled={!a} onClick={() => change({ answers: { ...live.current.answers, [q.no]: '' } })}>Clear answer</button></div></div>
      <aside>{palette}<div className="mt-6 border-t border-line pt-4">{ask ? <div className="grid gap-3"><p><strong>{done}</strong> answered, <strong>{questions.length - done}</strong> blank{work.marked.length > 0 && <>, <strong>{work.marked.length}</strong> still marked</>}. You cannot change anything after submitting.</p><div className="flex gap-2"><button className="btn btn-act" onClick={() => { finishing.current = true; setAsk(false); send(true); }}>Submit now</button><button className="btn" onClick={() => setAsk(false)}>Keep working</button></div></div> : <button className="btn" onClick={() => setAsk(true)}>Finish the test</button>}</div></aside></div></div>;
}
