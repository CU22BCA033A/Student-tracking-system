import type { Settings } from './types';
import type { Cause } from './mastery';
import { expectedNoPenalty, expectedPerQuestion } from './predict';

export type PriorityInput = {
  id: string; name: string; subject: string; expectedQuestions: number; accuracy: number | null; attemptRate: number | null;
  marks: number; negative: number; cause?: Cause | null; requires?: string[]; /** Accuracy to aim for next in this chapter; the usual target when left out. */ target?: number;
};
export type Priority = { id: string; name: string; subject: string; gain: number; accuracy: number; questions: number; reason: string };

/** Chapters ranked by marks to gain. Chapters without enough data are left out, not guessed. */
export function studyNext(chapters: PriorityInput[], examName: string, daysLeft: number | null, s: Settings, weightsVerified: boolean): Priority[] {
  const rows = chapters.flatMap((c) => {
    if (c.accuracy == null) return [];
    const now = c.negative ? expectedPerQuestion(c.attemptRate ?? 1, c.accuracy, c.marks, c.negative) : expectedNoPenalty(c.attemptRate ?? 1, c.accuracy, c.marks);
    const aim = c.target ?? s.targetAccuracy, target = c.negative ? expectedPerQuestion(1, aim, c.marks, c.negative) : c.marks * aim;
    return [{ c, gain: Math.max(0, c.expectedQuestions * (target - now)) }];
  });
  const gainOf = new Map(rows.map((r) => [r.c.id, r.gain]));
  return rows.filter((r) => r.gain >= 0.05).map(({ c, gain }) => {
    // a weak chapter that others build on moves up; concept gaps move down when the exam is close
    const unlocks = chapters.filter((x) => x.requires?.includes(c.id) && (gainOf.get(x.id) ?? 0) > 0);
    let order = gain + 0.25 * unlocks.reduce((a, x) => a + (gainOf.get(x.id) ?? 0), 0);
    if (daysLeft != null && daysLeft < 45 && c.cause === 'concept') order *= 0.7;
    const q = c.expectedQuestions >= 1 ? `about ${Math.round(c.expectedQuestions)} question${Math.round(c.expectedQuestions) === 1 ? '' : 's'}` : 'less than 1 question';
    const reason = `${c.name}: ${q} in ${examName}${weightsVerified ? '' : ' (weightage not verified)'}, your accuracy is about ${Math.round(100 * c.accuracy!)}%, possible gain about ${gain < 1 ? 'half a mark to 1 mark' : `${Math.round(gain)} mark${Math.round(gain) === 1 ? '' : 's'}`}${c.target != null && c.target !== s.targetAccuracy ? ` if accuracy reaches ${Math.round(100 * c.target)}%` : ''}.${unlocks.length ? ` ${unlocks[0].name} builds on it.` : ''}`;
    return { id: c.id, name: c.name, subject: c.subject, gain, accuracy: c.accuracy!, questions: c.expectedQuestions, reason, order };
  }).sort((a, b) => b.order - a.order).map(({ order: _, ...r }) => r);
}
