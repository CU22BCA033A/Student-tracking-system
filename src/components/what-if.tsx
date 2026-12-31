'use client';
import { useState } from 'react';
import { expectedNoPenalty, expectedPerQuestion } from '@/engine/predict';
type Row = { id: string; name: string; subject: string; weight: number; accuracy: number; attempt: number; marks: number; negative: number };
export function WhatIf({ rows, low, high, max, exam, board }: { rows: Row[]; low: number; high: number; max: number; exam: string; board: boolean }) {
  const [set, setSet] = useState<Record<string, number>>({}), [id, setId] = useState(rows[0]?.id ?? '');
  const row = rows.find((r) => r.id === id);
  if (!row) return null;
  const now = Math.round(100 * row.accuracy);
  const worth = (r: Row, a: number) => r.weight * (r.negative ? expectedPerQuestion(r.attempt, a, r.marks, r.negative) : board ? a * r.marks : expectedNoPenalty(r.attempt, a, r.marks));
  const gain = Object.entries(set).reduce((a, [k, v]) => { const r = rows.find((x) => x.id === k)!; return a + worth(r, v / 100) - worth(r, r.accuracy); }, 0);
  const clamp = (x: number) => Math.round(Math.max(0, Math.min(max, x)));
  return <div className="grid gap-4 sm:grid-cols-2"><div className="grid content-start gap-3"><label className="field"><span>Chapter</span><select value={id} onChange={(e) => setId(e.target.value)}>{rows.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
    <label className="field"><span>Accuracy: {set[id] ?? now}% {set[id] != null && set[id] !== now && <span className="font-normal text-soft">(now {now}%)</span>}</span><input type="range" min={0} max={100} value={set[id] ?? now} onChange={(e) => setSet({ ...set, [id]: Number(e.target.value) })} /></label>
    {Object.keys(set).length > 0 && <button type="button" className="btn btn-sm justify-self-start" onClick={() => setSet({})}>Start again</button>}</div>
    <div aria-live="polite"><p className="text-soft">{exam} range</p><p className="text-3xl font-semibold">{clamp(low + gain)}–{clamp(high + gain)}</p><p className="mt-1">{Math.abs(gain) < 0.5 ? 'Move the slider to see the effect.' : `${gain > 0 ? 'About' : 'A loss of about'} ${Math.round(Math.abs(gain))} marks from ${Object.keys(set).length} chapter${Object.keys(set).length > 1 ? 's' : ''}.`}</p><p className="hint mt-1">Expected {board ? 'marks' : 'questions'} in the chapter × marks gained at the new accuracy. An estimate, not a promise.</p></div></div>;
}
