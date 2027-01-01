import Link from 'next/link';
import type { Path } from '@/engine/path';
import type { Gap, Material, StudentView } from '@/lib/student';
import { day, How, round, SUBJECT, SubjectName } from './ui';

export const PATH: Record<Path, { name: string; group: string; help: string }> = {
  pass: { name: 'Basics first', group: 'Basics and a safe pass first', help: 'Keep to a few chapters, teach the basics again, and retest soon.' },
  build: { name: 'Building up', group: 'Building up to the goal', help: 'Close the chapters with most marks to gain, then move to harder questions.' },
  top: { name: 'Top marks', group: 'Going for top marks and rank', help: 'Stretch them: clear the last weak topics, cut slips, and give hard questions and full mocks.' },
  start: { name: 'More tests needed', group: 'More tests needed', help: 'A path is chosen by itself after two tests.' },
};
export const ORDER: Path[] = ['pass', 'build', 'top', 'start'];
export const PathTag = ({ path }: { path: Path }) => <span className="tag border border-line">{PATH[path].name}</span>;
/** Basics first for those who need it, challenge first for strong students. */
export const byLevel = (path: Path) => { const o = path === 'top' ? ['challenge', 'practice', 'basics'] : path === 'build' ? ['practice', 'basics', 'challenge'] : ['basics', 'practice', 'challenge']; return (a: Material, b: Material) => o.indexOf(a.level) - o.indexOf(b.level); };
export const LEVEL: Record<Material['level'], string> = { basics: 'Basics', practice: 'Practice', challenge: 'Hard questions' };
export const moved = (p: { previous: Path | null; path: Path; since: string }) => { const o = { pass: 0, build: 1, top: 2, start: -1 }; return !p.previous || p.previous === 'start' || p.path === 'start' ? null : { up: o[p.path] > o[p.previous], text: `${o[p.path] > o[p.previous] ? '↑ Moved up' : 'Moved'} from ${PATH[p.previous].name} on ${day(p.since)}` }; };

export function MaterialList({ list, path, remove }: { list: Material[]; path: Path; remove?: (m: Material) => React.ReactNode }) {
  return <ul className="grid gap-3">{[...list].sort(byLevel(path)).map((m) => <li key={m.id} className="border-t border-line pt-2"><span className="flex flex-wrap items-baseline gap-2"><strong>{m.title}</strong><span className="hint">{LEVEL[m.level]}</span>{remove?.(m)}</span>{m.body && <p className="mt-1 max-w-3xl whitespace-pre-wrap">{m.body}</p>}{m.url && <p className="mt-1 break-all"><a href={m.url} target="_blank" rel="noreferrer noopener">{m.url}</a></p>}</li>)}</ul>;
}

/** The first thing on a student's page: where they are now and the next steps, chosen from their tests. */
export function PathPanel({ v }: { v: StudentView }) {
  const all = v.paths.get('ALL') ?? (v.visible.length === 1 ? v.paths.get(v.visible[0]) : undefined), path: Path = all?.path ?? 'start', own = v.own;
  if (!v.full && v.visible.length > 1) return <section className="rule"><h2 className="mb-2">Path in each subject</h2><ul>{v.visible.map((c) => <li key={c} className="border-t border-line py-2"><SubjectName code={c} /> <PathTag path={v.pathOf(c)} /> <span className="text-soft">{v.paths.get(c)?.reason}</span></li>)}</ul></section>;
  const p = v.preds.find((x) => x.exam === v.exam.code), care = v.visible.filter((c) => v.pathOf(c) === 'pass'), passRows = care.map((c) => v.paths.get(c)!).filter((x) => x.need != null);
  const first = v.next[0], g = v.gaps.find((x) => x.chapter === first?.id) ?? v.gaps[0], hard = v.level.hard, steps: React.ReactNode[] = [];
  const toTopic = (x: Gap) => <><Link href={`/students/${v.st.id}/chapters/${x.chapter}?exam=${v.exam.code}`}>{x.name}</Link> in {x.chapterName}</>;
  const title = { start: own ? 'Your path starts after two tests' : 'Not enough tests to choose a path', pass: passRows.length ? `First step: a safe pass in ${passRows.map((x) => SUBJECT[x.subject_code].name).join(' and ')}` : care.length ? `First step: the basics in ${care.map((c) => SUBJECT[c].name).join(' and ')}` : 'First step: the basics', build: p?.goal != null && p.low != null && p.goal > p.high! ? `Building up: ${round(p.goal - p.high!)} marks between the range and the goal` : 'Building up, chapter by chapter', top: 'Scoring well. These are the marks still left to win' }[path];
  if (path === 'pass') {
    if (first) steps.push(<>Work on one chapter at a time, starting with <Link href={`/students/${v.st.id}/chapters/${first.id}?exam=${v.exam.code}`}>{first.name}</Link>{first.accuracy < 0.5 && '. Getting half of its questions right is the first target'}.</>);
    const e = v.gaps.find((x) => x.chapter === first?.id) ?? v.gaps.find((x) => care.includes(x.subject)); if (e) steps.push(<>Ask a lecturer to explain {toTopic(e)}: right in {e.right} of the last {e.seen} questions.</>);
    steps.push(<>Keep to three chapters this week. {own ? <Link href="/plan">Make the weekly plan</Link> : 'The study plan does this by itself.'}</>);
  } else if (path === 'build') {
    if (g) steps.push(<>Clear {toTopic(g)} first: right in {g.right} of the last {g.seen} questions, {round(g.missed)} marks missed.</>);
    if (v.slips.n >= 3) steps.push(<>Check easy questions once more before moving on: {v.slips.n} wrong so far, {round(v.slips.marks)} marks.</>);
    if (own) steps.push(<>Follow the <Link href="/plan">weekly plan</Link> and retry <Link href="/mistakes">past mistakes</Link>.</>);
  } else if (path === 'top') {
    if (care.length) steps.push(<><strong>{care.map((c) => SUBJECT[c].name).join(' and ')}</strong> needs care first: {v.paths.get(care[0])!.reason[0].toLowerCase() + v.paths.get(care[0])!.reason.slice(1)}.</>);
    if (g) steps.push(<>Clear the last weak topics, starting with {toTopic(g)}: right in {g.right} of the last {g.seen} questions, {round(g.missed)} marks missed.</>);
    if (v.slips.n) steps.push(<>Easy questions answered wrong: {v.slips.n}, costing {round(v.slips.marks)} marks. These are the quickest to win back.</>);
    if (v.lost.negative) steps.push(<>Negative marking took {round(v.lost.negative)} marks in {v.lost.tests} tests. Leave a question only when no option can be ruled out.</>);
    if (p?.goal != null && p.low != null && p.low >= p.goal) steps.push(<>The whole expected range is at or above the goal of {round(p.goal)}. {own ? 'Ask your mentor to set a higher one.' : 'A higher goal would suit this student.'}</>);
    if (hard.n >= 5) steps.push(<>Hard questions: {round((100 * hard.correct) / hard.n)}% right of {hard.n} tried. Practise hard sets to go higher.</>);
  } else steps.push(own ? 'Take the next tests. After two tests this page chooses what helps you most.' : 'A path is chosen by itself after two tests with marks.', ...(g ? [<>Seen so far: {toTopic(g)} needs work, right in {g.right} of {g.seen} questions.</>] : []));
  const m = all && moved(all);
  return <section className="panel !border-l-4" style={{ borderLeftColor: 'var(--act)' }} data-path={path}><div className="flex flex-wrap items-baseline justify-between gap-3"><h2>{title}</h2><How id="path">How is this chosen?</How></div>
    {all && path !== 'start' && <p className="mt-1 text-soft">{all.reason}.{m && ` ${m.text}.`}</p>}
    {passRows.length > 1 && <div className="scroll mt-3" tabIndex={0}><table className="table max-w-2xl"><thead><tr><th>Board theory</th><th className="num">About now</th><th className="num">Needed to pass</th></tr></thead><tbody>{passRows.map((x) => <tr key={x.subject_code}><td><SubjectName code={x.subject_code} /></td><td className="num">{round(x.now)} of {round(x.max)}</td><td className="num">{round(x.need)}</td></tr>)}</tbody></table></div>}
    <ol className="mt-3 list-decimal pl-5">{steps.map((x, i) => <li key={i} className="mb-1.5">{x}</li>)}</ol>
    {v.visible.length > 1 && v.paths.size > 0 && <p className="mt-3 flex flex-wrap gap-x-5 gap-y-2">{v.visible.map((c) => <span key={c} className="inline-flex items-center gap-2"><SubjectName code={c} /><PathTag path={v.pathOf(c)} /></span>)}</p>}</section>;
}

/** Subject, chapter and topic where marks are still being missed. */
export function TopicGaps({ v }: { v: StudentView }) {
  const bySub = v.visible.map((c) => ({ c, l: v.gaps.filter((g) => g.subject === c) })).filter((x) => x.l.length), list = (l: Gap[]) => <ul>{l.map((g) => <li key={g.topic} className="flex items-baseline justify-between gap-3 border-t border-line py-2"><span>{g.name}<br /><Link className="text-sm" href={`/students/${v.st.id}/chapters/${g.chapter}?exam=${v.exam.code}`}>{g.chapterName}</Link></span><span className="shrink-0 text-right"><strong>{g.right} of {g.seen} right</strong><br /><span className="hint">{round(g.missed)} marks missed</span></span></li>)}</ul>;
  if (!bySub.length) return <p className="text-soft">{v.lost.tests ? 'No weak topic stands out in the tests so far. A topic needs at least 2 tagged questions.' : 'Topics appear after a test where each answer is entered and questions are tagged with a topic.'}</p>;
  return <div className="grid gap-x-10 gap-y-6 lg:grid-cols-2">{bySub.map(({ c, l }) => <div key={c}><h3 className="mb-1"><SubjectName code={c} /></h3>{list(l.slice(0, 4))}{l.length > 4 && <details className="mt-1"><summary className="link text-sm">{l.length - 4} more</summary>{list(l.slice(4))}</details>}</div>)}</div>;
}
