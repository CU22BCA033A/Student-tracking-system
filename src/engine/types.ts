export const ENGINE_VERSION = '1.0.0';
export type Difficulty = 'easy' | 'medium' | 'hard';
export type Question = {
  id: string; no: number; subject: string; chapter: string | null; topic?: string | null; difficulty?: Difficulty | null;
  kind: 'mcq' | 'num'; marks: number; negative: number; correct: string[]; status: 'normal' | 'bonus' | 'removed';
};
export type Band = 'strong' | 'steady' | 'needs' | 'weak' | 'nodata' | 'untested';
export type Confidence = 'none' | 'low' | 'medium' | 'high';
export type Settings = {
  halfLifeDays: number; k: number; minQuestions: number; targetAccuracy: number;
  bands: { strong: number; steady: number; needs: number }; showRank: boolean;
};
export const DEFAULTS: Settings = { halfLifeDays: 60, k: 8, minQuestions: 5, targetAccuracy: 0.75, bands: { strong: 75, steady: 55, needs: 40 }, showRank: false };
