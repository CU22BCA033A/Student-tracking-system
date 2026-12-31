import { expect, it } from 'vitest';
import { nextReview, weekPlan } from '../src/engine/plan';
import { treemap } from '../src/engine/treemap';
const f = ['a', 'b', 'c'].map((id) => ({ id, name: id, reason: 'r', cause: null })), k = [{ id: 'x', name: 'x' }, { id: 'y', name: 'y' }];
it('fits the time available and gives one block in three to revision', () => {
  const p = weekPlan(f, k, 135);
  for (let d = 0; d < 7; d++) { const t = p.filter((i) => i.day === d); expect(t.reduce((a, i) => a + i.minutes, 0)).toBeLessThanOrEqual(135); expect(new Set(t.map((i) => i.chapter)).size).toBe(t.length); }
  expect(p.filter((i) => i.kind === 'revise').length).toBe(7);
  expect(weekPlan([], [], 90)).toEqual([]);
});
it('repeats mistakes after 3, 7 and 21 days', () => {
  expect(nextReview(0, true)).toEqual({ stage: 1, days: 7 }); expect(nextReview(1, true)).toEqual({ stage: 2, days: 21 }); expect(nextReview(2, true)).toEqual({ stage: 3, days: null }); expect(nextReview(2, false)).toEqual({ stage: 0, days: 3 });
});
it('treemap areas match values and stay inside', () => {
  const r = treemap([5, 3, 2, 1, 1].map((v) => ({ item: v, value: v })), 300, 200);
  for (const t of r) { expect((t.w * t.h) / 60000).toBeCloseTo(t.item / 12); expect(t.x + t.w).toBeLessThanOrEqual(300.001); expect(t.y + t.h).toBeLessThanOrEqual(200.001); }
});
