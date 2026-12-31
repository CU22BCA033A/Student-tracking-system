'use client';
import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { Point } from '@/lib/student';

const axis = { stroke: 'var(--line-strong)', tick: { fill: 'var(--soft)', fontSize: 13 }, tickLine: false } as const;
const box = { background: 'var(--surface)', border: '1px solid var(--line-strong)', borderRadius: 4, padding: '6px 10px', color: 'var(--ink)', fontSize: 14 } as const;
const short = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
export type Band = { exam: string; name: string; low: number; high: number; goal: number | null; subjects?: Record<string, [number, number]> };

/** Score over time with the class average and the predicted range. */
export function Trend({ points, subjects, exams, bands, defaultExam = '', own }: { points: Point[]; subjects: Record<string, { name: string; color: string }>; exams: Record<string, string>; bands: Band[]; defaultExam?: string; own?: boolean }) {
  const all = points.some((p) => p.complete), keys = Object.keys(subjects);
  const [key, setKey] = useState(all ? 'ALL' : keys[0]), [exam, setExam] = useState(defaultExam), [table, setTable] = useState(false);
  const list = useMemo(() => points.filter((p) => !exam || p.exam === exam), [points, exam]);
  const data = list.map((p, i) => ({ i, name: p.name, date: p.date, score: p.pct[key] ?? null, avg: p.avg[key] ?? null, absent: p.absent }));
  const seen = data.filter((d) => d.score != null) as { score: number; date: string }[];
  const b = bands.find((x) => x.exam === exam), range: [number, number] | null = b ? (key === 'ALL' ? [b.low, b.high] : b.subjects?.[key] ?? null) : null;
  const label = key === 'ALL' ? 'Overall score' : subjects[key].name, k = Math.min(3, Math.floor(seen.length / 2));
  const diff = seen.length >= 4 ? mean(seen.slice(-k).map((d) => d.score)) - mean(seen.slice(0, k).map((d) => d.score)) : null;
  const title = diff == null ? `${label}: ${seen.length ? `${seen.length} test${seen.length > 1 ? 's' : ''} so far, too few to show a trend` : 'no results yet'}` : Math.abs(diff) < 3 ? `${label} is steady since ${short(seen[0].date)}` : `${label} is ${diff > 0 ? 'up' : 'down'} ${Math.round(Math.abs(diff))} points since ${short(seen[0].date)}`;
  const color = key === 'ALL' ? 'var(--teal-ink)' : subjects[key].color;
  return <figure>
    <div className="mb-3 flex flex-wrap items-end justify-between gap-3"><figcaption><h3 className="!text-lg">{title}</h3>{diff != null && <p className="hint">First {k} tests compared with the latest {k}</p>}</figcaption>
      <div className="no-print flex flex-wrap gap-2"><select aria-label="Subject" className="!w-auto" value={key} onChange={(e) => setKey(e.target.value)}>{all && <option value="ALL">All subjects</option>}{keys.map((c) => <option key={c} value={c}>{subjects[c].name}</option>)}</select><select aria-label="Type of test" className="!w-auto" value={exam} onChange={(e) => setExam(e.target.value)}><option value="">All tests</option>{Object.entries(exams).filter(([c]) => points.some((p) => p.exam === c)).map(([c, n]) => <option key={c} value={c}>{n} tests</option>)}</select></div></div>
    {seen.length === 0 ? <p className="note">No results for this choice yet.</p> : table ? <div className="scroll max-h-80 overflow-y-auto" tabIndex={0}><table className="table"><thead><tr><th>Date</th><th>Test</th><th className="num">Score</th><th className="num">Class average</th></tr></thead><tbody>{data.map((d) => <tr key={d.i}><td>{short(d.date)}</td><td>{d.name}</td><td className="num">{d.absent ? 'Absent' : d.score == null ? '—' : `${Math.round(d.score)}%`}</td><td className="num">{d.avg == null ? '—' : `${Math.round(d.avg)}%`}</td></tr>)}</tbody></table></div>
      : <div className="h-64" role="img" aria-label={`${title}. Use the table button for the numbers.`}><ResponsiveContainer width="100%" height="100%"><LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -18 }}>
        <CartesianGrid stroke="var(--line)" vertical={false} /><XAxis dataKey="i" type="number" domain={[0, Math.max(1, data.length - 1)]} ticks={ticks(data.length)} tickFormatter={(i) => data[i] ? short(data[i].date) : ''} {...axis} /><YAxis domain={[(min: number) => Math.min(0, Math.floor(min / 10) * 10), 100]} ticks={[0, 25, 50, 75, 100]} tickFormatter={(v) => `${v}%`} {...axis} axisLine={false} />
        {range && <ReferenceArea y1={range[0]} y2={range[1]} fill={color} fillOpacity={0.16} strokeOpacity={0} />}
        {range && key === 'ALL' && b?.goal != null && <ReferenceLine y={b.goal} stroke="var(--act)" strokeWidth={2} strokeDasharray="5 4" />}
        <Tooltip cursor={{ stroke: 'var(--line-strong)' }} content={({ active, payload }) => { const d = payload?.[0]?.payload; return active && d ? <div style={box}><strong>{d.name}</strong><div>{short(d.date)}</div><div>{d.absent ? 'Absent' : `Score ${d.score == null ? '—' : `${Math.round(d.score)}%`}`}</div>{d.avg != null && <div>Class average {Math.round(d.avg)}%</div>}</div> : null; }} />
        <Line dataKey="avg" stroke="var(--line-strong)" strokeWidth={2} strokeDasharray="4 4" dot={false} connectNulls isAnimationActive={false} />
        <Line dataKey="score" stroke={color} strokeWidth={2.5} connectNulls dot={{ r: 4, fill: color, stroke: 'var(--surface)', strokeWidth: 2 }} activeDot={{ r: 6 }} isAnimationActive={false} />
      </LineChart></ResponsiveContainer></div>}
    <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-soft"><span className="inline-flex items-center gap-2"><i className="inline-block h-0.5 w-5" style={{ background: color }} />{own ? 'Your score' : 'Score'}</span><span className="inline-flex items-center gap-2"><i className="inline-block w-5 border-t-2 border-dashed" style={{ borderColor: 'var(--line-strong)' }} />Class average</span>
      {range ? <span className="inline-flex items-center gap-2"><i className="inline-block h-3 w-5" style={{ background: color, opacity: 0.25 }} />Predicted {b!.name} range</span> : bands.length > 0 && <span>Choose one exam to see its predicted range</span>}{range && key === 'ALL' && b?.goal != null && <span className="inline-flex items-center gap-2"><i className="inline-block w-5 border-t-2 border-dashed" style={{ borderColor: 'var(--act)' }} />Goal</span>}
      <button className="link no-print" onClick={() => setTable(!table)}>{table ? 'Show chart' : 'Show table'}</button></div>
  </figure>;
}
function ticks(n: number) { if (n < 2) return [0]; const k = Math.min(5, n); return [...new Set(Array.from({ length: k }, (_, i) => Math.round((i * (n - 1)) / (k - 1))))]; }

/** How many students scored in each 10-point group. */
export function Distribution({ values, average }: { values: number[]; average: number }) {
  const [table, setTable] = useState(false);
  const bins = Array.from({ length: 10 }, (_, i) => ({ range: `${i * 10}–${i === 9 ? 100 : i * 10 + 9}`, n: 0 }));
  let below = 0;
  for (const v of values) { if (v < 0) below++; bins[Math.min(9, Math.max(0, Math.floor(v / 10)))].n++; }
  return <figure>{table ? <table className="table max-w-sm"><thead><tr><th>Score (%)</th><th className="num">Students</th></tr></thead><tbody>{bins.map((b) => <tr key={b.range}><td>{b.range}</td><td className="num">{b.n}</td></tr>)}</tbody></table>
    : <div className="h-56" role="img" aria-label={`Spread of ${values.length} scores around an average of ${Math.round(average)}%`}><ResponsiveContainer width="100%" height="100%"><BarChart data={bins} margin={{ top: 18, right: 4, bottom: 0, left: -28 }} barCategoryGap={2}><CartesianGrid stroke="var(--line)" vertical={false} /><XAxis dataKey="range" {...axis} tick={{ ...axis.tick, fontSize: 11 }} /><YAxis allowDecimals={false} {...axis} axisLine={false} /><Tooltip cursor={{ fill: 'var(--sunk)' }} content={({ active, payload }) => { const d = payload?.[0]?.payload; return active && d ? <div style={box}>{d.range}%: <strong>{d.n}</strong> student{d.n === 1 ? '' : 's'}</div> : null; }} /><Bar dataKey="n" fill="var(--teal-ink)" radius={[4, 4, 0, 0]} maxBarSize={48} isAnimationActive={false} /></BarChart></ResponsiveContainer></div>}
    <p className="mt-1 text-sm text-soft">Score in percent{below > 0 && `. ${below} below zero ${below === 1 ? 'is' : 'are'} counted in the first group`} · <button className="link" onClick={() => setTable(!table)}>{table ? 'Show chart' : 'Show table'}</button></p></figure>;
}
/** Averages of several groups over time, one line each. */
export function Lines({ rows, series, unit = '%' }: { rows: { date: string; name: string; [k: string]: string | number | null }[]; series: { key: string; name: string; color: string; dash?: string }[]; unit?: string }) {
  const [table, setTable] = useState(false);
  const data = rows.map((r, i) => ({ ...r, i })) as ({ i: number; date: string; name: string } & Record<string, string | number | null>)[];
  if (!rows.length) return <p className="note">No results for this choice yet.</p>;
  return <figure>{table ? <div className="scroll max-h-72 overflow-y-auto" tabIndex={0}><table className="table"><thead><tr><th>Date</th><th>Test</th>{series.map((s) => <th key={s.key} className="num">{s.name}</th>)}</tr></thead><tbody>{data.map((d) => <tr key={d.i}><td>{short(d.date)}</td><td>{d.name}</td>{series.map((s) => <td key={s.key} className="num">{d[s.key] == null ? '—' : `${Math.round(Number(d[s.key]))}${unit}`}</td>)}</tr>)}</tbody></table></div>
    : <div className="h-60" role="img" aria-label={`${series.map((s) => s.name).join(', ')} over ${rows.length} tests`}><ResponsiveContainer width="100%" height="100%"><LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -18 }}><CartesianGrid stroke="var(--line)" vertical={false} /><XAxis dataKey="i" type="number" domain={[0, Math.max(1, data.length - 1)]} ticks={ticks(data.length)} tickFormatter={(i) => data[i] ? short(data[i].date) : ''} {...axis} /><YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tickFormatter={(v) => `${v}${unit}`} {...axis} axisLine={false} />
      <Tooltip cursor={{ stroke: 'var(--line-strong)' }} content={({ active, payload }) => { const d = payload?.[0]?.payload; return active && d ? <div style={box}><strong>{d.name}</strong><div>{short(d.date)}</div>{series.map((s) => d[s.key] != null && <div key={s.key} className="flex items-center gap-2"><i className="dot" style={{ background: s.color }} />{s.name} {Math.round(d[s.key])}{unit}</div>)}</div> : null; }} />
      {series.map((s) => <Line key={s.key} dataKey={s.key} stroke={s.color} strokeWidth={2} strokeDasharray={s.dash} connectNulls dot={{ r: 3.5, fill: s.color, stroke: 'var(--surface)', strokeWidth: 1.5 }} isAnimationActive={false} />)}</LineChart></ResponsiveContainer></div>}
    <div className="mt-1 flex flex-wrap gap-x-5 text-sm text-soft">{series.map((s) => <span key={s.key} className="inline-flex items-center gap-2"><i className="inline-block w-5 border-t-2" style={{ borderColor: s.color, borderStyle: s.dash ? 'dashed' : 'solid' }} />{s.name}</span>)}<button className="link" onClick={() => setTable(!table)}>{table ? 'Show chart' : 'Show table'}</button></div></figure>;
}
