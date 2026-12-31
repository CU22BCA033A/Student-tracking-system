import { DEFAULTS, type Settings } from '../engine/types';
export const mergeSettings = (raw: unknown): Settings => {
  const s = (raw ?? {}) as Partial<Settings>;
  return { ...DEFAULTS, ...s, bands: { ...DEFAULTS.bands, ...s.bands } };
};
export const ACCENTS = { teal: '#0f5257', indigo: '#33407f', maroon: '#7a2436', forest: '#2c5a34', slate: '#3b4650' } as const;
