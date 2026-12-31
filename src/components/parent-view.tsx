import Link from 'next/link';
import type { StudentView } from '@/lib/student';
import { BAND_KN, exam as examName, subj, summary, T, type Lang } from '@/lib/words';
import { setLanguage } from '@/actions/account';
import { Bar } from './profile';
import { day, round, SUBJECT } from './ui';
export function ParentView({ v, kids, lang }: { v: StudentView; kids: { id: string; name: string }[]; lang: Lang }) {
  const t = T[lang], sum = summary(v, lang), p = v.preds[0], recent = [...v.points].reverse().slice(0, 5);
  const H = ({ title, children }: { title: string; children: React.ReactNode }) => <section className="rule"><h2 className="mb-2">{title}</h2>{children}</section>;
  return <div lang={lang} className="mx-auto grid max-w-2xl gap-8 text-lg">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><h1>{v.st.name}</h1><p className="text-base text-soft">{v.st.section}</p></div><form action={setLanguage}><button className="btn" name="lang" value={lang === 'kn' ? 'en' : 'kn'} lang={lang === 'kn' ? 'en' : 'kn'}>{lang === 'kn' ? 'English' : 'ಕನ್ನಡ'}</button></form></div>
    {kids.length > 1 && <nav className="flex gap-2">{kids.map((k) => <Link key={k.id} className={`btn btn-sm ${k.id === v.st.id ? 'btn-main' : ''}`} href={`/home?child=${k.id}`}>{k.name}</Link>)}</nav>}
    <H title={t.doing}>{v.balance.some((b) => b.pct != null) ? <dl className="grid gap-3">{v.balance.filter((b) => b.pct != null).map((b) => <div key={b.subject}><dt className="flex justify-between"><span>{subj(b.subject, lang)}</span><strong>{round(b.pct)}%</strong></dt><dd><Bar value={b.pct!} color={SUBJECT[b.subject].color} mark={b.avg} label={`${round(b.pct)}%`} /></dd></div>)}</dl> : <p>{t.noResults}</p>}{v.balance.some((b) => b.avg != null) && <p className="mt-2 text-base text-soft"><span aria-hidden>▏</span>{t.average}</p>}
      {p && <p className="mt-4">{p.low == null ? t.notEnough : <><strong>{examName(p.exam, lang)}: {t.range} {p.low}–{p.high}</strong> ({t.of} {p.max}, {t.confidence[p.confidence]}). <span className="text-soft">{t.estimate}</span></>}</p>}</H>
    <H title={t.better}>{sum.better.length ? <ul>{sum.better.map((b) => <li key={b}>↑ {b}</li>)}</ul> : <p>{t.noneBetter}</p>}</H>
    <H title={t.work}>{sum.work.length ? <ul>{sum.work.map((w) => <li key={w.id} className="border-t border-line py-2">{w.name} <span className="text-soft">({w.subject}{lang === 'kn' && `, ${BAND_KN[v.chapters.find((c) => c.id === w.id)!.band]}`})</span></li>)}</ul> : <p>{t.noneWork}</p>}</H>
    <H title={t.help}><ul className="list-disc pl-6">{t.tips.map((x) => <li key={x}>{x}</li>)}</ul></H>
    <H title={t.dates}>{v.dates.length ? <ul>{v.dates.slice(0, 5).map((e) => <li key={e.id} className="flex gap-4 border-t border-line py-2"><strong className="w-20 shrink-0">{day(e.day)}</strong>{e.title}</li>)}</ul> : <p>{t.noDates}</p>}</H>
    <H title={t.recent}>{recent.length ? <ul>{recent.map((r) => <li key={r.id} className="flex justify-between gap-3 border-t border-line py-2"><span>{r.absent || r.pct.ALL == null ? r.name : <Link href={`/tests/${r.id}?student=${v.st.id}`}>{r.name}</Link>}</span><strong>{r.absent ? t.absent : r.pct.ALL == null ? '—' : `${round(r.pct.ALL)}%`}</strong></li>)}</ul> : <p>{t.noResults}</p>}<p className="mt-4"><Link className="btn" href={`/students/${v.st.id}/report?lang=${lang}`}>{t.print}</Link></p></H></div>;
}
