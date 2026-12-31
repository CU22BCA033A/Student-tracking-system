import Link from 'next/link';
import { CAUSE_TEXT, type Cause } from '@/engine/mastery';
import type { Band } from '@/engine/types';
import { ACCENTS } from '@/lib/settings';
import { PRODUCT } from '@/lib/product';
import { ThemeToggle } from './form';

export const SUBJECT: Record<string, { name: string; color: string }> = {
  PHY: { name: 'Physics', color: 'var(--phy)' }, CHE: { name: 'Chemistry', color: 'var(--che)' }, MAT: { name: 'Mathematics', color: 'var(--mat)' },
  BIO: { name: 'Biology', color: 'var(--bio)' }, CSC: { name: 'Computer Science', color: 'var(--csc)' }, LN1: { name: 'First language', color: 'var(--other)' }, LN2: { name: 'Second language', color: 'var(--other)' },
};
export const EXAM: Record<string, string> = { NEET: 'NEET', JEE_MAIN: 'JEE Main', KCET: 'KCET', BOARD: 'Board' };
export const STREAM: Record<string, string> = { PCMB: 'PCMB', PCMC: 'PCMCs' };
export const BAND: Record<Band, { name: string; mark: string }> = {
  strong: { name: 'Strong', mark: '●' }, steady: { name: 'Steady', mark: '◕' }, needs: { name: 'Needs work', mark: '◑' }, weak: { name: 'Weak', mark: '○' }, nodata: { name: 'Not enough data', mark: '?' }, untested: { name: 'Not tested', mark: '–' },
};
export const cause = (c: string | null) => (c ? CAUSE_TEXT[c as Cause] : null);
export const day = (d: string | Date | null | undefined, long = false) => d ? new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', ...(long ? { year: 'numeric' } : {}), timeZone: 'Asia/Kolkata' }).format(typeof d === 'string' && d.length === 10 ? new Date(`${d}T00:00:00+05:30`) : new Date(d)) : '—';
export const round = (x: number | null | undefined, d = 0) => x == null ? '—' : (Math.round(x * 10 ** d) / 10 ** d).toLocaleString('en-IN');
export const range = (lo: number | null, hi: number | null) => lo == null || hi == null ? 'Not enough data yet' : `${round(lo)}–${round(hi)}`;

export const BandTag = ({ band }: { band: string }) => <span className={`tag band-${band}`}><span aria-hidden>{BAND[band as Band].mark}</span>{BAND[band as Band].name}</span>;
export const SubjectName = ({ code }: { code: string }) => <span className="inline-flex items-center gap-1.5"><span className="dot" style={{ background: SUBJECT[code]?.color }} />{SUBJECT[code]?.name ?? code}</span>;
export const How = ({ id, children = 'How is this calculated?' }: { id: string; children?: React.ReactNode }) => <Link href={`/method#${id}`} className="no-print text-sm">{children}</Link>;
export function Head({ title, children, lead }: { title: React.ReactNode; children?: React.ReactNode; lead?: React.ReactNode }) {
  return <div className="mb-6 flex flex-wrap items-end justify-between gap-3"><div className="max-w-3xl"><h1>{title}</h1>{lead && <p className="mt-1.5 text-soft">{lead}</p>}</div>{children && <div className="no-print flex flex-wrap gap-2">{children}</div>}</div>;
}
export function Section({ title, how, children, className = '', id }: { title: React.ReactNode; how?: string; children: React.ReactNode; className?: string; id?: string }) {
  return <section id={id} className={`rule ${className}`}><div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1"><h2>{title}</h2>{how && <How id={how} />}</div>{children}</section>;
}
export const Empty = ({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) => <div className="rounded-md border border-dashed border-line p-6 text-center text-soft"><p>{children}</p>{action && <div className="mt-3">{action}</div>}</div>;
export const Field = ({ label, hint, children, className = '' }: { label: string; hint?: React.ReactNode; children: React.ReactNode; className?: string }) => <label className={`field ${className}`}><span>{label}</span>{children}{hint && <small className="hint">{hint}</small>}</label>;

type Brand = { slug: string; name: string; short_name: string; logo_version: number; name_kn?: string | null };
export function Logo({ college, size = 44 }: { college: Brand; size?: number }) {
  if (college.logo_version > 0) return <span className="inline-flex shrink-0 items-center rounded-[4px] bg-white p-0.5" style={{ height: size, maxWidth: size * 2.6 }}><img src={`/logo/${college.slug}/full?v=${college.logo_version}`} alt="" className="h-full w-auto max-w-full object-contain" /></span>;
  const initials = college.short_name.split(/\s+/).map((w) => w[0]).join('').slice(0, 3).toUpperCase();
  return <span aria-hidden className="inline-flex shrink-0 items-center justify-center rounded-[4px] bg-white font-bold" style={{ height: size, minWidth: size, padding: '0 6px', color: '#0f5257', fontSize: size * 0.36 }}>{initials}</span>;
}
export function Shell({ college, title, right, nav, children }: { college?: (Brand & { accent: string; is_demo?: boolean }) | null; title?: string; right?: React.ReactNode; nav?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-10 focus:bg-act focus:p-2 focus:text-black">Skip to content</a>
      <header className="no-print" style={{ background: ACCENTS[(college?.accent ?? 'teal') as keyof typeof ACCENTS], color: '#fff' }}>
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2.5">
          <Link href={college ? '/home' : '/'} className="flex min-w-0 items-center gap-3 no-underline" style={{ color: '#fff' }}>
            {college && <Logo college={college} />}
            <span className="min-w-0 leading-tight">{college ? <><span className="hidden text-lg font-semibold sm:block">{college.name}</span><span className="block truncate font-semibold sm:hidden">{college.short_name}</span></> : <span className="text-lg font-semibold">{title ?? PRODUCT}</span>}{college?.is_demo && <span className="block text-xs opacity-90">Demo college with made-up data</span>}</span>
          </Link>
          <div className="flex shrink-0 items-center gap-4 text-sm">{right}</div>
        </div>
      </header>
      {nav}
      <main id="main" className="mx-auto w-full max-w-7xl flex-1 px-4 py-6">{children}</main>
      <footer className="no-print mx-auto flex w-full max-w-7xl flex-wrap gap-x-5 gap-y-1 border-t border-line px-4 py-4 text-sm text-soft"><span>{PRODUCT}</span><Link href="/method">How numbers are calculated</Link><Link href="/privacy">Privacy</Link><ThemeToggle /></footer>
    </div>
  );
}
