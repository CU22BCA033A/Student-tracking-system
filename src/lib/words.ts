// Text for parents and report cards. The Kannada needs a check by a fluent reader before wide use (docs/STATUS.md).
import { change, type StudentView } from './student';
export type Lang = 'en' | 'kn';
export const SUBJECT_KN: Record<string, string> = { PHY: 'ಭೌತಶಾಸ್ತ್ರ', CHE: 'ರಸಾಯನಶಾಸ್ತ್ರ', MAT: 'ಗಣಿತ', BIO: 'ಜೀವಶಾಸ್ತ್ರ', CSC: 'ಗಣಕ ವಿಜ್ಞಾನ', LN1: 'ಪ್ರಥಮ ಭಾಷೆ', LN2: 'ದ್ವಿತೀಯ ಭಾಷೆ' };
const SUBJECT_EN: Record<string, string> = { PHY: 'Physics', CHE: 'Chemistry', MAT: 'Mathematics', BIO: 'Biology', CSC: 'Computer Science', LN1: 'First language', LN2: 'Second language' };
export const EXAM_KN: Record<string, string> = { NEET: 'ನೀಟ್', JEE_MAIN: 'ಜೆಇಇ ಮೇನ್', KCET: 'ಕೆಸಿಇಟಿ', BOARD: 'ಬೋರ್ಡ್ ಪರೀಕ್ಷೆ' };
const EXAM_EN: Record<string, string> = { NEET: 'NEET', JEE_MAIN: 'JEE Main', KCET: 'KCET', BOARD: 'Board exam' };
export const T = {
  en: {
    doing: 'How things are going', better: 'What is improving', work: 'What needs work', help: 'How you can help', dates: 'Coming dates', recent: 'Recent tests', noResults: 'No results have been released yet.', noDates: 'No dates have been added.', noneBetter: 'There are not enough tests yet to see an improvement.', noneWork: 'Nothing stands out right now.',
    range: 'Expected marks', of: 'of', notEnough: 'Not enough tests yet to estimate the exam score.', estimate: 'This is an estimate from tests so far, not a promise.', absent: 'Absent', print: 'Report card', average: 'Class average', score: 'Marks', test: 'Test', date: 'Date', subject: 'Subject', recentAvg: 'Recent average', level: 'Level', chapter: 'Chapter', strong: 'Strong chapters', roll: 'Roll number', section: 'Section', report: 'Progress report', signTeacher: 'Mentor or lecturer', signPrincipal: 'Principal', signParent: 'Parent or guardian', next: 'What to study next', goal: 'Goal', confidence: { low: 'low confidence', medium: 'medium confidence', high: 'high confidence', none: '' },
    tips: ['Keep a fixed, quiet study time each day.', 'Ask your child to explain one thing they learned today.', 'Make sure they sleep at least 7 to 8 hours, especially before tests.', 'Praise the effort, not only the marks.'],
  },
  kn: {
    doing: 'ಸದ್ಯದ ಪ್ರಗತಿ', better: 'ಸುಧಾರಣೆ ಕಂಡುಬಂದ ವಿಷಯಗಳು', work: 'ಹೆಚ್ಚು ಗಮನ ಬೇಕಾದ ಪಾಠಗಳು', help: 'ನೀವು ಹೇಗೆ ಸಹಾಯ ಮಾಡಬಹುದು', dates: 'ಮುಂದಿನ ದಿನಾಂಕಗಳು', recent: 'ಇತ್ತೀಚಿನ ಪರೀಕ್ಷೆಗಳು', noResults: 'ಇನ್ನೂ ಯಾವುದೇ ಫಲಿತಾಂಶ ಪ್ರಕಟವಾಗಿಲ್ಲ.', noDates: 'ಯಾವುದೇ ದಿನಾಂಕ ಸೇರಿಸಿಲ್ಲ.', noneBetter: 'ಸುಧಾರಣೆ ತಿಳಿಯಲು ಇನ್ನೂ ಸಾಕಷ್ಟು ಪರೀಕ್ಷೆಗಳು ಆಗಿಲ್ಲ.', noneWork: 'ಸದ್ಯಕ್ಕೆ ವಿಶೇಷ ಗಮನ ಬೇಕಾದ ಪಾಠ ಇಲ್ಲ.',
    range: 'ನಿರೀಕ್ಷಿತ ಅಂಕಗಳು', of: 'ಒಟ್ಟು', notEnough: 'ಪರೀಕ್ಷೆಯ ಅಂಕ ಅಂದಾಜಿಸಲು ಇನ್ನೂ ಸಾಕಷ್ಟು ಪರೀಕ್ಷೆಗಳು ಆಗಿಲ್ಲ.', estimate: 'ಇದು ಈವರೆಗಿನ ಪರೀಕ್ಷೆಗಳ ಆಧಾರದ ಅಂದಾಜು ಮಾತ್ರ, ಭರವಸೆ ಅಲ್ಲ.', absent: 'ಗೈರುಹಾಜರು', print: 'ಪ್ರಗತಿ ಪತ್ರ', average: 'ತರಗತಿ ಸರಾಸರಿ', score: 'ಅಂಕ', test: 'ಪರೀಕ್ಷೆ', date: 'ದಿನಾಂಕ', subject: 'ವಿಷಯ', recentAvg: 'ಇತ್ತೀಚಿನ ಸರಾಸರಿ', level: 'ಮಟ್ಟ', chapter: 'ಪಾಠ', strong: 'ಉತ್ತಮವಾಗಿರುವ ಪಾಠಗಳು', roll: 'ಕ್ರಮ ಸಂಖ್ಯೆ', section: 'ವಿಭಾಗ', report: 'ಪ್ರಗತಿ ವರದಿ', signTeacher: 'ಮಾರ್ಗದರ್ಶಕರು ಅಥವಾ ಉಪನ್ಯಾಸಕರು', signPrincipal: 'ಪ್ರಾಂಶುಪಾಲರು', signParent: 'ಪೋಷಕರು', next: 'ಮುಂದೆ ಓದಬೇಕಾದ ಪಾಠಗಳು', goal: 'ಗುರಿ', confidence: { low: 'ಕಡಿಮೆ ಖಚಿತತೆ', medium: 'ಮಧ್ಯಮ ಖಚಿತತೆ', high: 'ಹೆಚ್ಚು ಖಚಿತತೆ', none: '' },
    tips: ['ಪ್ರತಿದಿನ ಒಂದು ನಿಗದಿತ, ಶಾಂತ ಓದಿನ ಸಮಯ ಇರಲಿ.', 'ಇಂದು ಕಲಿತ ಒಂದು ವಿಷಯವನ್ನು ವಿವರಿಸಲು ಮಗುವಿಗೆ ಹೇಳಿ.', 'ವಿಶೇಷವಾಗಿ ಪರೀಕ್ಷೆಯ ಮೊದಲು 7ರಿಂದ 8 ಗಂಟೆ ನಿದ್ದೆ ಮಾಡಲಿ.', 'ಅಂಕಗಳನ್ನು ಮಾತ್ರವಲ್ಲ, ಪ್ರಯತ್ನವನ್ನೂ ಮೆಚ್ಚಿ.'],
  },
} as const;
export const BAND_KN: Record<string, string> = { strong: 'ಉತ್ತಮ', steady: 'ಸ್ಥಿರ', needs: 'ಅಭ್ಯಾಸ ಬೇಕು', weak: 'ಹೆಚ್ಚು ಗಮನ ಬೇಕು', nodata: 'ಸಾಕಷ್ಟು ಮಾಹಿತಿ ಇಲ್ಲ', untested: 'ಪರೀಕ್ಷೆ ಆಗಿಲ್ಲ' };
export const subj = (c: string, l: Lang) => (l === 'kn' ? SUBJECT_KN : SUBJECT_EN)[c] ?? c;
export const exam = (c: string, l: Lang) => (l === 'kn' ? EXAM_KN : EXAM_EN)[c] ?? c;
/** Plain sentences built only from numbers the engine has already calculated. */
export function summary(v: StudentView, l: Lang) {
  const moves = v.visible.flatMap((c) => { const x = change(v.points, c); return x ? [{ c, by: Math.round(x.by) }] : []; });
  const better = moves.filter((m) => m.by >= 3).map((m) => l === 'kn' ? `${subj(m.c, l)}: ಮೊದಲ ಪರೀಕ್ಷೆಗಳಿಗಿಂತ ${m.by} ಶೇಕಡಾ ಅಂಶ ಹೆಚ್ಚು` : `${subj(m.c, l)} is up ${m.by} percentage points since the first tests`);
  const seen = v.balance.filter((b) => b.pct != null);
  const doing = seen.length ? (l === 'kn' ? `ಇತ್ತೀಚಿನ ಪರೀಕ್ಷೆಗಳ ಸರಾಸರಿ: ` : 'Recent test averages: ') + seen.map((b) => `${subj(b.subject, l)} ${Math.round(b.pct!)}%`).join(', ') + '.' : T[l].noResults;
  return { doing, better, work: v.next.slice(0, 3).map((n) => ({ id: n.id, name: n.name, subject: subj(n.subject, l) })) };
}
export function parentMessage(v: StudentView, college: { name: string; name_kn: string | null }, l: Lang) {
  const s = summary(v, l), last = v.points.filter((p) => p.pct.ALL != null).at(-1), absent = v.points.slice(-6).filter((p) => p.absent).length;
  const nextTest = v.dates.find((d) => d.kind === 'exam');
  const dmy = (d: string) => d.split('-').reverse().join('-');
  return (l === 'kn' ? ['ನಮಸ್ಕಾರ,', `${v.st.name} ಅವರ ಪ್ರಗತಿಯ ಮಾಹಿತಿ:`, last && `${last.name} (${dmy(last.date)}): ${Math.round(last.pct.ALL)}%.`, s.doing, s.better.length && `ಸುಧಾರಣೆ: ${s.better.join('; ')}.`, s.work.length && `ಈಗ ಗಮನ ಕೊಡಬೇಕಾದ ಪಾಠಗಳು: ${s.work.map((w) => w.name).join(', ')}.`, absent > 1 && `ಕಳೆದ ಪರೀಕ್ಷೆಗಳಲ್ಲಿ ${absent} ಬಾರಿ ಗೈರುಹಾಜರಾಗಿದ್ದಾರೆ. ದಯವಿಟ್ಟು ಹಾಜರಾಗಲು ಸಹಾಯ ಮಾಡಿ.`, nextTest && `ಮುಂದಿನ ದಿನಾಂಕ: ${nextTest.title}, ${dmy(nextTest.day)}.`, 'ಪ್ರಶ್ನೆಗಳಿದ್ದರೆ ಕಾಲೇಜನ್ನು ಸಂಪರ್ಕಿಸಿ.', college.name_kn ?? college.name]
    : ['Namaskara,', `An update on ${v.st.name}:`, last && `${last.name} (${dmy(last.date)}): ${Math.round(last.pct.ALL)}%.`, s.doing, s.better.length && `Improving: ${s.better.join('; ')}.`, s.work.length && `Chapters to focus on now: ${s.work.map((w) => w.name).join(', ')}.`, absent > 1 && `They missed ${absent} of the recent tests. Please help them attend.`, nextTest && `Next date: ${nextTest.title}, ${dmy(nextTest.day)}.`, 'Please contact the college if you have any questions.', college.name]).filter(Boolean).join('\n');
}
