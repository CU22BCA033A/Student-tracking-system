// Two clearly labelled demo colleges with fictional people. Each student follows a hidden
// pattern; the engine is not told, and demo-check reports which ones it finds.
import sharp from 'sharp';
import { randomBytes } from 'node:crypto';
import { connect, databaseUrl, isLocal } from './connect';
import { removeDemo } from './demo-remove';
import { hashPassword } from '../src/lib/password';
import { processLogo } from '../src/lib/logo';
import { insertMany, recomputeStudents, recomputeTest } from '../src/lib/recompute';
import { CHAPTERS } from '../db/reference/syllabus';
import { streamSubjects } from '../src/engine/eligibility';

let seed = 20261;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
const gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
const day = (ago: number) => new Date(Date.now() - ago * 86400000).toISOString().slice(0, 10);
export type Pattern = 'typical' | 'improver' | 'careless' | 'overguess' | 'faller' | 'bio_strong' | 'absent' | 'newcomer' | 'underattempt' | 'forgetting';
const FIRST = 'Aarav Ananya Bhavana Chetan Deepa Eshwar Farhan Gowri Harsha Isha Jeevan Kavya Lohith Meghana Nikhil Ojas Pallavi Rakshith Sahana Tejas Usha Varun Yashas Zoya Akshata Bharath Chaitra Darshan Fathima Girish Hamsa Inchara Joel Keerthi Likhith Manasa Naveen Pooja Rohan Shreya'.split(' ');
const LAST = 'Acharya Bhat Desai Gowda Hegde Iyer Joshi Kulkarni Murthy Naik Patil Rao Shetty Urs'.split(' ');

type T = { name: string; ago: number; exam: string; kind: string; level: string; per: Record<string, number>; chapters: Record<string, string[]>; streams: string[]; marks: number; neg: number; num?: number; internal?: boolean; released?: boolean };
const ids = (s: string, y?: number) => CHAPTERS.filter((c) => c.subject === s && (!y || c.year === y)).map((c) => c.id);

function mainTests(): T[] {
  const all = ['PCMB', 'PCMC'];
  const part = (name: string, ago: number, a: number, b: number, year = 2, extra: Partial<T> = {}): T => ({ name, ago, exam: 'JEE_MAIN', kind: 'part', level: 'responses', marks: 4, neg: 1, streams: all, per: { PHY: 20, CHE: 20, MAT: 20 }, chapters: Object.fromEntries(['PHY', 'CHE', 'MAT'].map((s) => [s, ids(s, year).slice(a, b)])), ...extra });
  const full = (name: string, ago: number, exam: string, per: Record<string, number>, streams: string[], marks: number, neg: number, num?: number): T => ({ name, ago, exam, kind: 'full', level: 'responses', per, marks, neg, streams, num, chapters: Object.fromEntries(Object.keys(per).map((s) => [s, CHAPTERS.filter((c) => c.subject === s && c.exams.includes(exam)).map((c) => c.id)])) });
  return [
    part('Chapter test 1: I PUC revision', 235, 0, 4, 1, { kind: 'chapter' }),
    { ...part('Biology test 1', 215, 0, 0), kind: 'chapter', exam: 'NEET', streams: ['PCMB'], per: { BIO: 45 }, chapters: { BIO: ids('BIO', 1).slice(0, 10) } },
    part('Chapter test 2', 195, 0, 3, 2, { kind: 'chapter' }),
    part('Part test 1', 170, 0, 5),
    { ...part('Computer Science test', 150, 0, 0), kind: 'chapter', exam: 'BOARD', level: 'chapters', streams: ['PCMC'], per: { CSC: 0 }, chapters: { CSC: ids('CSC', 2).slice(0, 6) }, internal: true },
    full('NEET mock 1', 140, 'NEET', { PHY: 45, CHE: 45, BIO: 90 }, ['PCMB'], 4, 1),
    part('Part test 2', 120, 4, 9),
    full('JEE Main mock 1', 100, 'JEE_MAIN', { MAT: 25, PHY: 25, CHE: 25 }, all, 4, 1, 5),
    { name: 'Mid-term, board pattern', ago: 85, exam: 'BOARD', kind: 'full', level: 'chapters', per: { PHY: 0, CHE: 0, MAT: 0, BIO: 0, CSC: 0 }, marks: 1, neg: 0, streams: all, chapters: Object.fromEntries(['PHY', 'CHE', 'MAT', 'BIO', 'CSC'].map((s) => [s, ids(s, 2).filter((_, i) => i % 2 === 0)])), internal: true },
    full('NEET mock 2', 65, 'NEET', { PHY: 45, CHE: 45, BIO: 90 }, ['PCMB'], 4, 1),
    part('Part test 3', 48, 2, 7),
    full('KCET mock 1', 35, 'KCET', { PHY: 60, CHE: 60, MAT: 60 }, all, 1, 0),
    part('Remedial retest: Current Electricity week', 20, 1, 4),
    full('NEET mock 3', 8, 'NEET', { PHY: 45, CHE: 45, BIO: 90 }, ['PCMB'], 4, 1),
  ];
}
const PATTERNS: Pattern[] = ['improver', 'careless', 'overguess', 'faller', 'bio_strong', 'absent', 'newcomer', 'underattempt', 'forgetting'];

async function build(sql: ReturnType<typeof connect>, o: { slug: string; name: string; name_kn: string; short: string; accent: string; sections: [string, string, number][]; tests: T[]; svg: string; hash: string; patterned: boolean }) {
  const [c] = await sql`insert into colleges (slug, name, name_kn, short_name, code, town, district, email, phone, status, accent, is_demo, logo_version) values (${o.slug}, ${o.name}, ${o.name_kn}, ${o.short}, ${`DEMO-${o.slug.slice(0, 3).toUpperCase()}`}, 'Demo town', 'Demo district', ${`office@${o.slug}.demo.local`}, '0000000000', 'approved', ${o.accent}, true, 1) returning id`;
  const cid = c.id as string;
  const logo = await processLogo(await sharp(Buffer.from(o.svg)).png().toBuffer());
  await sql`insert into college_logos (college_id, full_webp, icon_png) values (${cid}, ${logo.full}, ${logo.icon})`;
  const [year] = await sql`insert into academic_years (college_id, name, starts_on, ends_on, is_current) values (${cid}, 'Demo year', ${day(245)}, ${day(-120)}, true) returning id`;
  const user = async (login: string, name: string, roles: string[]) => (await sql`insert into users (college_id, login, email, email_verified, name, password_hash, roles) values (${cid}, ${login.includes('@') ? login : `${o.slug}-${login}`}, ${login.includes('@') ? login : null}, true, ${name}, ${o.hash}, ${roles}) returning id`)[0].id as string;
  const at = (k: string) => `${k}@${o.slug}.demo.local`;
  const admin = await user(at('admin'), 'Demo Coordinator', ['admin']);
  await user(at('principal'), 'Demo Principal', ['principal']);
  const lecturers: Record<string, string> = {};
  for (const [s, n] of [['PHY', 'Physics'], ['CHE', 'Chemistry'], ['MAT', 'Mathematics'], ['BIO', 'Biology'], ['CSC', 'Computer Science']]) lecturers[s] = await user(at(n.toLowerCase().split(' ')[0]), `Demo ${n} Lecturer`, ['lecturer']);
  const mentor = await user(at('mentor'), 'Demo Mentor', ['mentor']);

  const students: { id: string; section: string; stream: string; pattern: Pattern; roll: string; ability: Record<string, number>; chapter: Record<string, number>; index: number }[] = [];
  let n = 0;
  for (const [name, stream, size] of o.sections) {
    const [{ id: section }] = await sql`insert into sections (college_id, year_id, name, class_year, stream) values (${cid}, ${year.id}, ${name}, 2, ${stream}) returning id`;
    for (const s of streamSubjects(stream)) await sql`insert into teaching_assignments values (${cid}, ${lecturers[s]}, ${section}, ${s})`;
    for (let i = 0; i < size; i++, n++) {
      const roll = String(1001 + n);
      let pattern: Pattern = o.patterned && i < 18 ? PATTERNS[i % 9] : 'typical';
      if (pattern === 'bio_strong' && stream !== 'PCMB') pattern = 'typical';
      const [{ id }] = await sql`insert into students (college_id, section_id, roll_no, name, joined_on) values (${cid}, ${section}, ${roll}, ${`${FIRST[(n * 7) % FIRST.length]} ${LAST[(n * 5 + Math.floor(n / 14)) % LAST.length]}`}, ${pattern === 'newcomer' ? day(30) : day(240)}) returning id`;
      const base = pattern === 'typical' ? 0.35 + 0.75 * gauss() : 0.55 + 0.15 * gauss();
      const ability = Object.fromEntries(streamSubjects(stream).map((s) => [s, base + 0.3 * gauss()]));
      if (pattern === 'bio_strong') { ability.BIO = 1.7; ability.PHY = -0.9; }
      if (pattern === 'careless') for (const s in ability) ability[s] = 1.4;
      if (pattern === 'overguess') for (const s in ability) ability[s] = -0.75;
      if (pattern === 'underattempt') for (const s in ability) ability[s] = 1.2;
      students.push({ id, section, stream, pattern, roll, ability, index: n, chapter: Object.fromEntries(CHAPTERS.map((ch) => [ch.id, 0.45 * gauss()])) });
      const primary = stream === 'PCMB' ? 'NEET' : 'JEE_MAIN';
      await insertMany(sql, 'student_targets', [
        { college_id: cid, student_id: id, exam_code: primary, exam_year: 2027, is_primary: true, goal_score: stream === 'PCMB' ? pick([450, 500, 550, 600]) : pick([120, 150, 180]) },
        { college_id: cid, student_id: id, exam_code: 'KCET', exam_year: 2027, is_primary: false, goal_score: null },
        { college_id: cid, student_id: id, exam_code: 'BOARD', exam_year: 2027, is_primary: false, goal_score: null }]);
      await sql`insert into consents (college_id, student_id, guardian_name, purpose, given_on, recorded_by) values (${cid}, ${id}, 'Demo Parent', 'Recording test marks and using them to plan study support', ${day(238)}, ${admin})`;
      if (i < 20) await sql`insert into mentor_assignments values (${cid}, ${mentor}, ${id})`;
      if (n < 9) {
        await sql`update students set user_id = ${await user(roll, FIRST[(n * 7) % FIRST.length], ['student'])} where id = ${id}`;
        await sql`insert into guardians values (${cid}, ${await user(`p${roll}`, `Demo Parent ${roll}`, ['parent'])}, ${id})`;
      }
    }
  }

  const testIds: Record<string, string> = {};
  for (const [ti, t] of o.tests.entries()) {
    const [{ id: tid }] = await sql`insert into tests (college_id, year_id, name, held_on, exam_code, kind, level, duration_min, released, created_by) values (${cid}, ${year.id}, ${t.name}, ${day(t.ago)}, ${t.exam}, ${t.kind}, ${t.level}, ${t.kind === 'full' ? 180 : 60}, true, ${admin}) returning id`;
    testIds[t.name] = tid;
    const who = students.filter((s) => t.streams.includes(s.stream));
    for (const sec of new Set(who.map((s) => s.section))) await sql`insert into test_sections values (${cid}, ${tid}, ${sec})`;
    const qs: any[] = [], parts: any[] = []; // eslint-disable-line
    for (const [s, count] of Object.entries(t.per)) {
      const chs = t.chapters[s];
      if (t.level === 'responses') for (let i = 0; i < count; i++) {
        const num = !!t.num && i >= count - t.num;
        qs.push({ college_id: cid, test_id: tid, no: qs.length + 1, subject_code: s, chapter_id: chs[i % chs.length], topic_id: `${chs[i % chs.length]}-${1 + (i % CHAPTERS.find((x) => x.id === chs[i % chs.length])!.topics.length)}`, difficulty: pick(['easy', 'easy', 'medium', 'medium', 'hard']), skill: pick(['recall', 'concept', 'application', 'calculation']), kind: num ? 'num' : 'mcq', marks: t.marks, negative: t.neg, correct: [num ? String(1 + Math.floor(rnd() * 40)) : pick(['A', 'B', 'C', 'D'])] });
      } else {
        const theory = s === 'MAT' ? 80 : 70;
        chs.forEach((ch, i) => parts.push({ college_id: cid, test_id: tid, subject_code: s, chapter_id: ch, component: 'theory', label: CHAPTERS.find((x) => x.id === ch)!.name, max_marks: Math.floor(theory / chs.length) + (i < theory % chs.length ? 1 : 0), seq: parts.length + 1 }));
        if (t.internal) parts.push({ college_id: cid, test_id: tid, subject_code: s, chapter_id: null, component: 'internal', label: s === 'MAT' ? 'Internal' : 'Practical', max_marks: 100 - theory, seq: parts.length + 1 });
      }
    }
    if (qs.length) await insertMany(sql, 'questions', qs);
    const savedParts = parts.length ? await sql`insert into test_parts ${sql(parts)} returning *` : [];
    const entries: any[] = [], responses: any[] = [], marks: any[] = []; // eslint-disable-line
    const progress = 1 - t.ago / 240; // 0 at the start, 1 now
    for (const s of who) {
      if (s.pattern === 'newcomer' && t.ago > 30) continue; // not enrolled yet: no entry at all
      const absent = s.pattern === 'absent' ? ti % 2 === 1 : rnd() < 0.03;
      entries.push({ college_id: cid, test_id: tid, student_id: s.id, status: absent ? 'absent' : 'present' });
      if (absent) continue;
      const form = 0.15 * gauss();
      const theta = (subject: string, chapter: string) => {
        let a = s.ability[subject] + s.chapter[chapter] + form + 0.25 * progress;
        if (s.pattern === 'improver') a += -1.1 + 2.2 * progress;
        if (s.pattern === 'faller') a += 1.0 - 2.4 * Math.max(0, progress - 0.25);
        if (s.pattern === 'forgetting' && ['PHY-2-01', 'PHY-2-02', 'PHY-2-03'].includes(chapter)) a += progress < 0.4 ? 1.6 : -1.7;
        // the remedial group gains on the retest chapters after the class
        if (chapter === 'PHY-2-03' && s.index % 4 === 0 && t.ago <= 20) a += 0.8;
        return a;
      };
      const p = (a: number, d: string) => { const hard = d === 'easy' ? 1 : d === 'hard' ? -1 : 0; const x = 1 / (1 + Math.exp(-(a + hard))); return s.pattern === 'careless' ? (d === 'easy' ? 0.62 : 0.8) : 0.05 + 0.92 * x; };
      if (qs.length) {
        const by: Record<string, Record<string, string>> = {};
        for (const q of qs) {
          const pr = p(theta(q.subject_code, q.chapter_id), q.difficulty);
          const attempt = s.pattern === 'overguess' ? 0.99 : s.pattern === 'underattempt' ? 0.62 : t.neg ? 0.72 + 0.27 * pr : 0.97;
          const wrong = q.kind === 'num' ? String(Number(q.correct[0]) + 1 + Math.floor(rnd() * 5)) : pick(['A', 'B', 'C', 'D'].filter((x) => x !== q.correct[0]));
          (by[q.subject_code] ??= {})[q.no] = rnd() > attempt ? '' : rnd() < pr ? q.correct[0] : wrong;
        }
        for (const [subject_code, answers] of Object.entries(by)) responses.push({ college_id: cid, test_id: tid, student_id: s.id, subject_code, answers });
      }
      for (const pt of savedParts) if (s.ability[pt.subject_code] !== undefined) {
        const share = pt.component === 'internal' ? 0.82 + 0.05 * gauss() : p(theta(pt.subject_code, pt.chapter_id), 'medium') * 0.9 + 0.06 * gauss();
        marks.push({ college_id: cid, part_id: pt.id, student_id: s.id, subject_code: pt.subject_code, marks: Math.max(0, Math.min(pt.max_marks, Math.round(share * pt.max_marks))) });
      }
    }
    await insertMany(sql, 'test_entries', entries);
    await insertMany(sql, 'responses', responses.map((r) => ({ ...r, answers: sql.json(r.answers) })));
    await insertMany(sql, 'part_marks', marks);
    await recomputeTest(sql, cid, tid);
  }
  const retest = testIds['Remedial retest: Current Electricity week'];
  if (retest) {
    const [{ id: iv }] = await sql`insert into interventions (college_id, chapter_id, subject_code, action, owner_id, due_on, retest_id, note, done_on, created_by, created_at) values (${cid}, 'PHY-2-03', 'PHY', 'remedial', ${lecturers.PHY}, ${day(24)}, ${retest}, 'Two extra sessions on Kirchhoff''s rules', ${day(24)}, ${lecturers.PHY}, ${day(32)}) returning id`;
    await insertMany(sql, 'intervention_students', students.filter((s) => s.index % 4 === 0).map((s) => ({ college_id: cid, intervention_id: iv, student_id: s.id })));
  }
  await insertMany(sql, 'calendar_events', [{ college_id: cid, day: day(-14), title: 'Next chapter test', kind: 'exam' }, { college_id: cid, day: day(-40), title: 'Practical exams begin', kind: 'exam' }, { college_id: cid, day: day(-7), title: 'Parent-teacher meeting', kind: 'meeting' }]);
  await recomputeStudents(sql, cid, students.map((s) => s.id));
  return { cid, students };
}

export async function seedDemo(sql: ReturnType<typeof connect>, password: string) {
  await removeDemo(sql);
  const hash = await hashPassword(password);
  await sql`insert into users (login, email, email_verified, name, password_hash, roles) values ('owner@demo.local', 'owner@demo.local', true, 'Demo platform owner', ${hash}, '{owner}')`;
  const main = await build(sql, {
    slug: 'sahyadri-demo', name: 'Sahyadri Demo PU College', name_kn: 'ಸಹ್ಯಾದ್ರಿ ಡೆಮೊ ಪಿಯು ಕಾಲೇಜು', short: 'Sahyadri Demo', accent: 'teal', hash, patterned: true, tests: mainTests(),
    sections: [['PCMB-A', 'PCMB', 40], ['PCMB-B', 'PCMB', 40], ['PCMCs-A', 'PCMC', 40]],
    svg: '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><circle cx="200" cy="200" r="192" fill="#0f5257"/><path d="M50 270 150 130l60 80 45-60 95 120z" fill="#faf6ec"/><path d="M70 300h260" stroke="#e2a32b" stroke-width="16"/></svg>',
  });
  const t = mainTests();
  await build(sql, {
    slug: 'kaveri-demo', name: 'Kaveri Demo Science PU College', name_kn: 'ಕಾವೇರಿ ಡೆಮೊ ವಿಜ್ಞಾನ ಪಿಯು ಕಾಲೇಜು', short: 'Kaveri Demo', accent: 'maroon', hash, patterned: false, tests: [t[2], t[7], t[11]], sections: [['Science', 'PCMB', 20]],
    svg: '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="220"><rect width="640" height="220" rx="20" fill="#7a2436"/><path d="M30 90c60-50 90 50 150 0s90 50 150 0 90 50 150 0 80 40 130 0M30 145c60-50 90 50 150 0s90 50 150 0 90 50 150 0 80 40 130 0" fill="none" stroke="#fbeedd" stroke-width="16"/></svg>',
  });
  return main;
}

if (process.argv[1]?.endsWith('demo-seed.ts')) {
  const url = databaseUrl(), local = isLocal(url);
  if (!local && !process.argv.includes('--allow-remote')) {
    console.error('This database is not on your computer. Demo logins are meant for local use only.\nTo try the demo online anyway: npm run demo:seed -- --allow-remote (uses a random password; remove it with npm run demo:remove).');
    process.exit(1);
  }
  const password = local ? 'demo-pass-2026' : randomBytes(12).toString('base64url');
  const sql = connect(url);
  await seedDemo(sql, password);
  await sql.end();
  console.log(`Demo colleges ready. Password for every demo login: ${password}

Platform owner        owner@demo.local
Main college          admin@ principal@ physics@ chemistry@ mathematics@ biology@ computer@ mentor@  (then sahyadri-demo.demo.local)
  students            sahyadri-demo-1001 … sahyadri-demo-1009
  parents             sahyadri-demo-p1001 … sahyadri-demo-p1009
Second college        the same names at kaveri-demo.demo.local, students kaveri-demo-1001 …`);
}
