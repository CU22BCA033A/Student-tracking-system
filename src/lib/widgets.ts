import type { Role } from './auth';
export const WIDGETS = {
  trend: 'Average over time', compare: 'Sections side by side', weakest: 'Weakest chapters', chapter: 'One chapter in detail', track: 'Students against their goals', support: 'Students who need support', tests: 'Recent tests', spread: 'Spread of the latest test', dates: 'Coming dates',
} as const;
export type WidgetType = keyof typeof WIDGETS;
export type Widget = { type: string; section: string; subject: string; exam: string; chapter: string; from: string; to: string; w: number; h: number };
export const blank = (type: string, w = 1, h = 1): Widget => ({ type, section: '', subject: '', exam: '', chapter: '', from: '', to: '', w, h });
export const defaults = (roles: Role[]): Widget[] => roles.some((r) => r === 'admin' || r === 'principal') ? [blank('trend', 2), blank('track'), blank('compare', 2), blank('support'), blank('weakest', 2), blank('dates')]
  : roles.includes('lecturer') ? [blank('trend', 2), blank('weakest'), blank('spread', 2), blank('tests')] : [blank('support', 2), blank('dates'), blank('tests', 2)];
