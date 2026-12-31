export const SUBJECTS = [
  // code, name, Kannada, board theory, board internal/practical, has syllabus
  ['PHY', 'Physics', 'ಭೌತಶಾಸ್ತ್ರ', 70, 30, true], ['CHE', 'Chemistry', 'ರಸಾಯನಶಾಸ್ತ್ರ', 70, 30, true],
  ['MAT', 'Mathematics', 'ಗಣಿತ', 80, 20, true], ['BIO', 'Biology', 'ಜೀವಶಾಸ್ತ್ರ', 70, 30, true],
  ['CSC', 'Computer Science', 'ಗಣಕ ವಿಜ್ಞಾನ', 70, 30, true],
  ['LN1', 'First language', 'ಪ್ರಥಮ ಭಾಷೆ', 80, 20, false], ['LN2', 'Second language', 'ದ್ವಿತೀಯ ಭಾಷೆ', 80, 20, false],
] as const;
export const EXAMS = [
  { code: 'NEET', name: 'NEET UG', short_name: 'NEET', subjects: ['PHY', 'CHE', 'BIO'], requires_subject: 'BIO', result_kind: 'marks', sort: 1 },
  { code: 'JEE_MAIN', name: 'JEE Main Paper 1', short_name: 'JEE Main', subjects: ['PHY', 'CHE', 'MAT'], requires_subject: null, result_kind: 'percentile', sort: 2 },
  { code: 'KCET', name: 'KCET', short_name: 'KCET', subjects: ['PHY', 'CHE', 'MAT', 'BIO'], requires_subject: null, result_kind: 'merit', sort: 3 },
  { code: 'BOARD', name: 'II PUC board exam', short_name: 'Board', subjects: ['PHY', 'CHE', 'MAT', 'BIO', 'CSC', 'LN1', 'LN2'], requires_subject: null, result_kind: 'marks', sort: 4 },
];
const S = (subject: string, count: number, marks: number, negative: number, kind = 'mcq') => ({ subject, kind, count, marks, negative });
const JEE27 = 'https://cdnbbsr.s3waas.gov.in/s3f8e59f4b2fe7c5705bf878bbd494ccdf/uploads/2026/10/202610241890224107.pdf';
const NEET26 = 'https://cdnbbsr.s3waas.gov.in/s37bc1ec1d9c3426357e69acd5bf320061/uploads/2026/02/202602081576322299.pdf';
export const PATTERNS = [
  { id: 'NEET-2026', exam_code: 'NEET', year: 2026, name: 'NEET UG 2026', duration_min: 180, mode: 'Pen and paper', sections: [S('PHY', 45, 4, 1), S('CHE', 45, 4, 1), S('BIO', 90, 4, 1)], rules: {}, source_url: NEET26, source_note: 'NTA Information Bulletin, section 2, read on 31 December 2026.', verified: true },
  { id: 'NEET-2027', exam_code: 'NEET', year: 2027, name: 'NEET UG 2027', duration_min: 180, mode: 'Computer-based (announced)', sections: [S('PHY', 45, 4, 1), S('CHE', 45, 4, 1), S('BIO', 90, 4, 1)], rules: {}, source_url: 'https://neet.nta.nic.in/', source_note: 'Carried over from 2026. The 2027 bulletin was not found on 31 December 2026; one website reports 200 questions with 180 to attempt.', verified: false },
  { id: 'JEE_MAIN-2027', exam_code: 'JEE_MAIN', year: 2027, name: 'JEE Main 2027 Paper 1', duration_min: 180, mode: 'Computer-based', sections: ['MAT', 'PHY', 'CHE'].flatMap((s) => [S(s, 20, 4, 1), S(s, 5, 4, 1, 'num')]), rules: { note: 'Result is a normalised NTA score' }, source_url: JEE27, source_note: 'NTA Information Bulletin 2027, sections 2.4 and 2.5, read on 31 December 2026.', verified: true },
  { id: 'KCET-2027', exam_code: 'KCET', year: 2027, name: 'KCET 2027', duration_min: 80, mode: 'Paper and OMR, 80 minutes per subject', sections: ['PHY', 'CHE', 'MAT', 'BIO'].map((s) => S(s, 60, 1, 0)), rules: { merit: { subjects: ['PHY', 'CHE', 'MAT'], exam_weight: 0.5, board_weight: 0.5, board_max: 300 } }, source_url: 'https://cetonline.karnataka.gov.in/kea/', source_note: 'Based on the 2026 format from secondary sources. Sources conflict on whether practical marks count in the board half of the merit formula.', verified: false },
  { id: 'BOARD-2027', exam_code: 'BOARD', year: 2027, name: 'II PUC board 2027', duration_min: 180, mode: 'Written', sections: SUBJECTS.map((s) => S(s[0], 0, s[3], 0, 'written')), rules: { pass_subject_pct: 30, pass_aggregate_pct: 33, aggregate_max: 600 }, source_url: 'https://kseab.karnataka.gov.in/', source_note: 'Pass rule and Mathematics internal marks come from secondary sources; some still report 35%. The KSEAB site could not be read.', verified: false },
];
// Reported counts of candidates at or above each score (supplied with the specification)
export const NEET_2026_RANKS: [number, number][] = [[715, 2], [700, 19], [690, 138], [650, 1492], [600, 10160], [500, 90780]];
