import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { enter, ready } from './help';
const at = (who: string) => `${who}@sahyadri-demo.demo.local`;
test('a lecturer sees only their own subject', async ({ browser }) => {
  const p = await enter(browser, at('physics'));
  await p.goto('/chapters'); await ready(p);
  const subjects = await p.locator('[name=subject] option').allTextContents(); expect(subjects).toEqual(['Physics']);
  for (const x of ['/admin/staff', '/accuracy', '/messages']) { await p.goto(x); await expect(p).not.toHaveURL(new RegExp(x)); }
});
test('a parent sees their child only, in Kannada or English', async ({ browser }) => {
  const p = await enter(browser, 'sahyadri-demo-p1001', undefined, { viewport: { width: 360, height: 740 } });
  await expect(p.getByRole('heading', { name: 'How things are going' })).toBeVisible();
  await p.getByRole('button', { name: 'ಕನ್ನಡ' }).click();
  await expect(p.locator('main [lang=kn]').first()).toBeVisible(); await expect(p.getByRole('button', { name: 'English' })).toBeVisible();
  await p.getByRole('button', { name: 'English' }).click(); await expect(p.getByRole('heading', { name: 'How things are going' })).toBeVisible();
  await p.goto('/students'); await expect(p).not.toHaveURL(/students/);
});
test('a student makes a plan, ticks it and tries a mistake again', async ({ browser }) => {
  const p = await enter(browser, 'sahyadri-demo-1002');
  await p.goto('/plan'); await p.getByRole('button', { name: /Make my plan|Replace the unfinished/ }).click();
  const box = p.locator('main li input[type=checkbox]').first(); await box.click(); await expect(box).toBeChecked(); await p.reload(); await expect(p.locator('main li input[type=checkbox]').first()).toBeChecked();
  await p.goto('/mistakes'); await ready(p); const li = p.locator('li', { has: p.getByRole('button', { name: 'Check' }) }).first();
  const id = await li.locator('input[type=radio]').first().getAttribute('name');
  await li.getByRole('radio').first().check(); await li.getByRole('button', { name: 'Check' }).click(); expect(id).toBeTruthy();
  await expect(p.locator('main [role=status]').filter({ hasText: /Correct|Not yet/ }).first()).toBeVisible();
});
test('staff plan extra help, draft a message and save a dashboard', async ({ browser }) => {
  const p = await enter(browser, at('admin'));
  await p.goto('/chapters'); await p.getByRole('link', { name: 'Plan help' }).first().click(); await expect(p).toHaveURL(/support\/new/);
  await p.getByRole('button', { name: 'Save plan' }).click(); await expect(p).toHaveURL(/support\/[0-9a-f-]{36}/); await expect(p.getByText('Choose a retest below')).toBeVisible();
  await p.goto('/messages'); await p.getByRole('button', { name: 'Prepare' }).click(); await expect(p.getByRole('button', { name: 'Mark as reviewed' }).first()).toBeVisible({ timeout: 30_000 });
  await p.getByRole('button', { name: 'Mark as reviewed' }).first().click(); await expect(p.getByRole('button', { name: 'Copy message' }).first()).toBeVisible();
  await p.goto('/dashboards'); await p.getByRole('button', { name: 'Change this dashboard' }).click();
  await p.getByLabel('Name').fill('My view'); const n = await p.locator('main section.panel').count();
  await p.getByRole('button', { name: /^Remove:/ }).first().click(); await p.getByLabel('Add').selectOption('dates'); await p.getByRole('button', { name: /^Make wider/ }).last().click();
  await p.getByRole('button', { name: 'Save', exact: true }).click(); await expect(p.getByRole('heading', { level: 1, name: 'My view' })).toBeVisible(); expect(await p.locator('main section.panel').count()).toBe(n);
});
const PAGES: [string, string[]][] = [[at('admin'), ['/home', '/students', '/tests', '/tests/new', '/chapters']], [at('admin'), ['/support', '/dashboards', '/admin/staff', '/admin/college', '/messages']], ['sahyadri-demo-1001', ['/home', '/tests', '/plan', '/mistakes', '/calendar']], ['sahyadri-demo-p1001', ['/home', '/calendar']]];
for (const theme of ['light', 'dark'] as const) for (const [who, paths] of PAGES) test(`no serious accessibility faults: ${theme}, ${who.split('@')[0]}, ${paths[0]}`, async ({ browser }) => {
  const faults: string[] = [], p = await enter(browser, who, undefined, { colorScheme: theme });
  for (const x of paths) { await p.goto(x); await ready(p); const r = await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa']).analyze(); for (const v of r.violations) if (v.impact === 'serious' || v.impact === 'critical') faults.push(`${x} ${v.id} ×${v.nodes.length}: ${v.nodes[0].target} ${v.nodes[0].any[0]?.message ?? ''}`.slice(0, 260)); }
  expect(faults).toEqual([]);
});
