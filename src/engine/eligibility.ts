/** null = allowed; otherwise a plain-language reason. */
export function targetProblem(exam: { code: string; short_name: string; requires_subject: string | null }, stream: string, extraBiology: boolean, overrideNote?: string | null): string | null {
  if (exam.requires_subject !== 'BIO' || stream === 'PCMB') return null;
  if (extraBiology && overrideNote?.trim()) return null;
  return `${exam.short_name} includes Biology, which is not part of PCMCs. An admin can allow it with a written note if the student has taken Biology as an additional subject.`;
}
export const streamSubjects = (stream: string, extraBiology = false) => ['PHY', 'CHE', 'MAT', stream === 'PCMB' ? 'BIO' : 'CSC', ...(stream !== 'PCMB' && extraBiology ? ['BIO'] : [])];
