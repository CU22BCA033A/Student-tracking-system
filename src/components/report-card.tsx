import type { StudentView } from '@/lib/student';
import type { College } from '@/lib/auth';
import { BAND_KN, exam as examName, subj, summary, T, type Lang } from '@/lib/words';
import { BAND, day, Logo, round, SUBJECT } from './ui';
import { Bar } from './profile';
export function ReportCard({ v, college, lang }: { v: StudentView; college: College; lang: Lang }) {
  const t = T[lang], sum = summary(v, lang), p = v.preds[0], tests = v.points.slice(-8);
  return <article className="sheet mx-auto mb-8 max-w-[190mm] bg-surface text-[15px]" lang={lang}>
    <header className="flex items-center gap-4 border-b-2 border-ink pb-3"><Logo college={college} size={60} /><div><p className="text-xl font-semibold">{lang === 'kn' && college.name_kn ? college.name_kn : college.name}</p><p>{t.report} · {day(new Date(), true)}</p></div></header>
    <div className="my-4 flex flex-wrap items-baseline justify-between gap-2"><h2 className="!text-2xl">{v.st.name}</h2><p>{t.roll} {v.st.roll_no} · {t.section} {v.st.section}</p></div>
    {p && <p className="mb-4 border-l-4 pl-3" style={{ borderColor: 'var(--teal-ink)' }}>{p.low == null ? t.notEnough : <><strong className="text-lg">{examName(p.exam, lang)}: {t.range} {p.low}–{p.high}</strong> ({t.of} {p.max}, {t.confidence[p.confidence]}){p.goal != null && ` · ${t.goal} ${p.goal}`}<br /><span className="text-soft">{t.estimate}</span></>}</p>}
    <h3 className="mb-1">{t.subject}</h3><table className="table mb-4"><thead><tr><th>{t.subject}</th><th className="num">{t.recentAvg}</th><th className="num">{t.average}</th><th className="w-2/5" /></tr></thead><tbody>{v.balance.map((b) => <tr key={b.subject}><td>{subj(b.subject, lang)}</td><td className="num">{b.pct == null ? '—' : `${round(b.pct)}%`}</td><td className="num">{b.avg == null ? '—' : `${round(b.avg)}%`}</td><td>{b.pct != null && <Bar value={b.pct} mark={b.avg} color={SUBJECT[b.subject].color} label={`${round(b.pct)}%`} />}</td></tr>)}</tbody></table>
    <h3 className="mb-1">{t.recent}</h3>{tests.length ? <table className="table mb-4"><thead><tr><th>{t.date}</th><th>{t.test}</th><th className="num">{t.score}</th><th className="num">{t.average}</th></tr></thead><tbody>{tests.map((x) => <tr key={x.id}><td className="whitespace-nowrap">{day(x.date)}</td><td>{x.name}</td><td className="num">{x.absent ? t.absent : x.pct.ALL == null ? '—' : `${round(x.pct.ALL)}%`}</td><td className="num">{x.avg.ALL == null ? '—' : `${round(x.avg.ALL)}%`}</td></tr>)}</tbody></table> : <p className="mb-4">{t.noResults}</p>}
    <div className="grid grid-cols-2 gap-6 print:gap-4"><div><h3>{t.strong}</h3><ul className="list-disc pl-5">{v.chapters.filter((c) => c.band === 'strong').sort((a, b) => b.score! - a.score!).slice(0, 5).map((c) => <li key={c.id}>{c.name}</li>)}</ul>{sum.better.length > 0 && <><h3 className="mt-2">{t.better}</h3><ul className="list-disc pl-5">{sum.better.map((b) => <li key={b}>{b}</li>)}</ul></>}</div>
      <div><h3>{t.next}</h3><ol className="list-decimal pl-5">{v.next.slice(0, 5).map((n) => { const c = v.chapters.find((x) => x.id === n.id)!; return <li key={n.id}>{n.name} <span className="text-soft">({lang === 'kn' ? BAND_KN[c.band] : BAND[c.band].name})</span></li>; })}</ol></div></div>
    <footer className="mt-12 grid grid-cols-3 gap-8 text-center text-sm">{[t.signTeacher, t.signPrincipal, t.signParent].map((x) => <span key={x} className="border-t border-ink pt-1">{x}</span>)}</footer>
  </article>;
}
