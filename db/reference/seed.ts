import type { Sql } from 'postgres';
import { CHAPTERS, PREREQUISITES } from './syllabus';
import { EXAMS, NEET_2026_RANKS, PATTERNS, SUBJECTS } from './exams';

/** Safe to run on every deploy: inserts what is new and refreshes shared text. */
export async function seedReference(sql: Sql) {
  await sql.begin(async (tx) => {
    await tx`insert into subjects ${tx(SUBJECTS.map(([code, name, name_kn, board_theory, board_internal, has_syllabus], sort) => ({ code, name, name_kn, board_theory, board_internal, has_syllabus, sort })))} on conflict (code) do update set name = excluded.name, name_kn = excluded.name_kn`;
    await tx`insert into exams ${tx(EXAMS)} on conflict (code) do nothing`;
    await tx`insert into exam_patterns ${tx(PATTERNS.map((p) => ({ ...p, sections: tx.json(p.sections), rules: tx.json(p.rules) })) as never)}
      on conflict (id) do update set sections = excluded.sections, rules = excluded.rules, source_url = excluded.source_url, source_note = excluded.source_note, verified = excluded.verified, mode = excluded.mode`;
    await tx`insert into chapters ${tx(CHAPTERS.map((c) => ({ id: c.id, subject_code: c.subject, class_year: c.year, unit: c.unit, name: c.name, seq: c.seq, exams: c.exams })))} on conflict (id) do update set name = excluded.name, unit = excluded.unit, exams = excluded.exams, seq = excluded.seq`;
    await tx`insert into topics ${tx(CHAPTERS.flatMap((c) => c.topics.map((name, i) => ({ id: `${c.id}-${i + 1}`, chapter_id: c.id, name, seq: i + 1 }))))} on conflict (id) do update set name = excluded.name`;
    await tx`insert into chapter_prerequisites ${tx(PREREQUISITES.map(([chapter_id, requires_id]) => ({ chapter_id, requires_id })))} on conflict do nothing`;
    await tx`insert into score_rank_reference ${tx(NEET_2026_RANKS.map(([score, value]) => ({ college_id: null, exam_code: 'NEET', year: 2026, score, value, kind: 'rank', source: 'Reported counts of candidates at or above each score', verified: false })))} on conflict do nothing`;
  });
}
