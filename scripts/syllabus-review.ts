// Writes docs/SYLLABUS_REVIEW.md from the seeded syllabus, for lecturers to check.
import { writeFileSync } from 'node:fs';
import { CHAPTERS } from '../db/reference/syllabus';
const names: Record<string, string> = { PHY: 'Physics', CHE: 'Chemistry', MAT: 'Mathematics', BIO: 'Biology', CSC: 'Computer Science' };
let out = '# Syllabus review\n\nThe chapters and topics loaded into Abhyasa. They are meant to follow the current NCERT and PUC textbooks, but **no lecturer has checked them**. Please mark anything missing, extra or misnamed. Edit `db/reference/syllabus.ts`, then run `npm run docs:syllabus`.\n';
for (const s of Object.keys(names)) for (const y of [1, 2] as const) {
  const l = CHAPTERS.filter((c) => c.subject === s && c.year === y);
  out += `\n## ${names[s]}, ${y === 1 ? 'I' : 'II'} PUC (${l.length} chapters)\n\n| Chapter | Topics | Exams | Correct? |\n|---|---|---|---|\n${l.map((c) => `| ${c.name} | ${c.topics.join('; ')} | ${c.exams.join(', ').replace('JEE_MAIN', 'JEE Main').replace('BOARD', 'Board')} | ☐ |`).join('\n')}\n`;
}
writeFileSync('docs/SYLLABUS_REVIEW.md', out);
