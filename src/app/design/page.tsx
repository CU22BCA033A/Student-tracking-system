import { Distribution } from '@/components/charts';
import { BAND, BandTag, Empty, Section, Shell, SUBJECT } from '@/components/ui';
import { SyllabusMap } from '@/components/syllabus-map';
import type { Band } from '@/engine/types';
export const metadata = { title: 'Design' };
const bands = Object.keys(BAND) as Band[];
export default function Page() {
  return <Shell title="Design"><div className="grid gap-10"><h1>Colours, type and parts</h1>
    <Section title="Surfaces and action"><div className="flex flex-wrap gap-3">{['paper', 'surface', 'sunk', 'ink', 'soft', 'line', 'teal', 'act'].map((c) => <div key={c} className="text-sm"><div className="h-14 w-24 border border-line" style={{ background: `var(--${c})` }} />{c}</div>)}</div></Section>
    <Section title="Subjects"><div className="flex flex-wrap gap-3">{Object.entries(SUBJECT).map(([k, s]) => <div key={k} className="text-sm"><div className="h-14 w-24" style={{ background: s.color }} />{s.name}</div>)}</div></Section>
    <Section title="Mastery"><div className="flex flex-wrap gap-2">{bands.map((b) => <BandTag key={b} band={b} />)}</div></Section>
    <Section title="Type"><h1>Current Electricity is up 11 points</h1><h2>Where marks are lost</h2><p>Body text, with tabular numerals: 1,234 · 5,678</p><p lang="kn" className="text-lg">ಕರ್ನಾಟಕ ದ್ವಿತೀಯ ಪಿಯುಸಿ ವಿದ್ಯಾರ್ಥಿಗಳ ಪ್ರಗತಿ: ಕ್ಷ ತ್ರ ಜ್ಞ ಶ್ರೀ ಸ್ತ್ರೀ ರ್ಮ ಷ್ಟ್ರ</p><p className="hint">Hint text</p></Section>
    <Section title="Buttons and notes"><div className="flex flex-wrap gap-3"><span className="btn">Plain</span><span className="btn btn-main">Main</span><span className="btn btn-act">Act on this</span></div><div className="mt-4 grid gap-2"><p className="note">A note</p><p className="note note-act">Needs action</p><p className="note note-bad">A problem and how to fix it</p><p className="note note-good">Saved</p></div></Section>
    <Section title="Chart"><Distribution values={[22, 35, 41, 44, 48, 52, 55, 57, 58, 61, 63, 66, 68, 72, 75, 81, 88, 93]} average={60} /></Section>
    <Section title="Syllabus map (made-up data)"><SyllabusMap equal={false} board={false} href={() => '#'} chapters={Array.from({ length: 24 }, (_, i) => ({ id: String(i), name: `Sample chapter ${i + 1}`, subject: i % 2 ? 'PHY' : 'BIO', classYear: 1, unit: '', weight: 1 + ((i * 7) % 4), band: bands[(i * 5) % 6], score: (i * 5) % 6 < 4 ? 30 + ((i * 17) % 60) : null, confidence: 'low' as const, questions: 8, tests: 2, accuracy: null, attemptRate: null, cause: null, causeEvidence: null, corrected: false }))} /></Section>
    <Section title="Empty state"><Empty>No tests yet. Record your first one.</Empty></Section></div></Shell>;
}
