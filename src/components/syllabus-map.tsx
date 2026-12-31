import Link from 'next/link';
import { treemap } from '@/engine/treemap';
import type { Chapter } from '@/lib/student';
import { BAND, round, SUBJECT, SubjectName } from './ui';
const ORDER = ['weak', 'needs', 'steady', 'strong', 'nodata', 'untested'] as const;
/** Every chapter as a tile: area = weight in the exam, colour and symbol = mastery. */
export function SyllabusMap({ chapters, href, board, equal }: { chapters: Chapter[]; href: (id: string) => string; board: boolean; equal: boolean }) {
  const subjects = [...new Set(chapters.map((c) => c.subject))];
  const unit = board ? 'marks' : 'questions';
  const Tiles = ({ list, w, area, className }: { list: Chapter[]; w: number; area: number; className: string }) => {
    // very small chapters are drawn a little larger so that they can be read and tapped
    const avg = list.reduce((a, c) => a + c.weight, 0) / list.length, items = list.map((c) => ({ item: c, value: Math.max(c.weight, avg * 0.45) }));
    const h = (list.length * area) / w;
    return <div className={`relative ${className}`} style={{ height: h }}>{treemap(items, w, h).map(({ item: c, x, y, w: tw, h: th }) => <Link key={c.id} href={href(c.id)} title={`${c.name}: ${BAND[c.band].name}${c.score != null ? `, ${round(c.score)}` : ''}. About ${round(c.weight, 1)} ${unit}.`} className={`band-${c.band} absolute block overflow-hidden border border-surface p-1 leading-tight no-underline`} style={{ left: `${(100 * x) / w}%`, top: y, width: `${(100 * tw) / w}%`, height: th, borderWidth: 1.5, ...(c.band === 'untested' || c.band === 'nodata' ? { backgroundImage: 'repeating-linear-gradient(135deg, transparent 0 6px, color-mix(in srgb, var(--line-strong) 28%, transparent) 6px 7px)' } : {}) }}>
      <span className="block text-[11px] font-semibold"><span aria-hidden>{BAND[c.band].mark}</span> {c.score != null ? round(c.score) : ''}<span className="sr-only">{BAND[c.band].name}: </span></span><span className="block text-[11px] sm:text-xs" style={{ hyphens: 'auto', overflowWrap: 'anywhere' }}>{c.name}</span></Link>)}</div>;
  };
  return <div>
    <ul className="mb-3 flex flex-wrap gap-2" aria-label="Key">{ORDER.map((b) => <li key={b} className={`tag band-${b}`}><span aria-hidden>{BAND[b].mark}</span>{BAND[b].name} {chapters.filter((c) => c.band === b).length}</li>)}</ul>
    <div className={`grid gap-5 ${subjects.length > 1 ? 'lg:grid-cols-2 xl:grid-cols-3' : ''}`}>{subjects.map((sub) => { const list = chapters.filter((c) => c.subject === sub); return <div key={sub}><h3 className="mb-1.5"><SubjectName code={sub} /></h3><Tiles list={list} w={330} area={4300} className="sm:hidden" /><Tiles list={list} w={subjects.length > 1 ? 400 : 1000} area={6000} className="hidden sm:block" /></div>; })}</div>
    <p className="hint mt-3">{equal ? `Tiles are the same size within a subject because no chapter weightage has been loaded${board ? '' : ' for this exam'}.` : `A larger tile means more ${unit} in the exam.`} Tap a chapter for details.</p>
    <details className="mt-2"><summary className="link text-sm">Show as a table</summary><div className="scroll" tabIndex={0}><table className="table"><thead><tr><th>Chapter</th><th>Subject</th><th>Level</th><th className="num">Mastery</th><th className="num">Based on</th></tr></thead><tbody>{chapters.map((c) => <tr key={c.id}><td><Link href={href(c.id)}>{c.name}</Link></td><td>{SUBJECT[c.subject].name}</td><td>{BAND[c.band].name}</td><td className="num">{c.score == null ? '—' : round(c.score)}</td><td className="num">{c.questions} in {c.tests} tests</td></tr>)}</tbody></table></div></details>
  </div>;
}
