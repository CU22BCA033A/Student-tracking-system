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
test('a lecturer who uploads a whole sheet saves only the subject they teach', async ({ browser }) => {
  const p = await enter(browser, 'physics@sahyadri-demo.demo.local'), name = `NEET sheet ${Date.now()}`;
  await p.goto('/tests/new'); await p.getByLabel('Upload the result sheet').setInputFiles({ name: 'sheet.csv', mimeType: 'text/csv', buffer: Buffer.from(`${name}\nDate: 11/12/2026\nRoll No,PHY (100),CHE (100)\n1001,61,72\n1002,AB,AB\n`) });
  await expect(p.getByText('You can save marks only for the subjects that you teach')).toBeVisible(); await expect(p.getByRole('button', { name: 'Change the column for Physics' })).toBeVisible(); await expect(p.getByRole('button', { name: 'Change the column for Chemistry' })).toHaveCount(0);
  await p.getByRole('button', { name: 'Create test and save marks for 2 students' }).click(); await expect(p).toHaveURL(/tests\/[0-9a-f-]{36}$/); const url = p.url();
  await expect(p.getByRole('heading', { level: 1 })).toContainText('average 61%');
  const admin = await enter(browser, 'admin@sahyadri-demo.demo.local'); await admin.goto(`${url}/marks`);
  await expect(admin.getByLabel(/Chemistry/)).toHaveCount(0); await admin.goto(`${url}/edit`); admin.on('dialog', (d) => d.accept()); await admin.getByRole('button', { name: 'Delete', exact: true }).click(); await expect(admin).toHaveURL(/tests$/);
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
test('groups come from tests, and a lecturer’s material reaches the student', async ({ browser }) => {
  const p = await enter(browser, at('physics'));
  await p.goto('/groups'); await ready(p); await expect(p.getByLabel('Subject').locator('option')).toHaveText(['Physics']);
  await expect(p.getByRole('heading', { name: /Basics and a safe pass first: \d+/ })).toBeVisible(); await expect(p.getByRole('heading', { name: /Going for top marks and rank: \d+/ })).toBeVisible();
  await p.goto('/materials?chapter=PHY-2-03'); await ready(p);
  await p.getByLabel('Title').fill('Kirchhoff in five steps'); await p.getByLabel('Notes or worked example').fill('Mark the currents first.'); await p.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(p.getByText('Mark the currents first.').last()).toBeVisible();
  const st = await enter(browser, 'sahyadri-demo-1002');
  await expect(st.locator('[data-path]')).toBeVisible(); await expect(st.getByText('Only staff see')).toHaveCount(0);
  await st.goto('/materials'); await expect(st.getByText('Kirchhoff in five steps')).toBeVisible(); await expect(st.getByRole('button', { name: 'Remove' })).toHaveCount(0);
  await st.goto('/groups'); await expect(st).not.toHaveURL(/groups/);
});
test('the college page no longer asks for calculation numbers', async ({ browser }) => {
  const p = await enter(browser, at('admin'));
  await p.goto('/admin/college'); await expect(p.getByText('There is nothing to set up')).toBeVisible(); await expect(p.getByText(/Half-life/)).toHaveCount(0);
  await p.goto('/admin/rules'); await expect(p.getByRole('heading', { name: 'The standard rules are in use' })).toBeVisible();
});
test('a JEE test takes whole-subject marks, and never practical marks', async ({ browser }) => {
  const p = await enter(browser, at('admin'));
  await p.goto('/tests/new'); await ready(p); await p.getByLabel('Test name').fill('JEE whole subjects'); await p.getByLabel('PCMCs-A').check();
  await p.getByLabel(/Marks for each chapter/).check(); await p.getByLabel('Pattern').selectOption('JEE_MAIN'); await p.getByLabel('Type of test').selectOption('full');
  await p.getByRole('button', { name: 'Continue' }).click(); await expect(p).toHaveURL(/edit/); await ready(p);
  await expect(p.getByText('Practical or internal marks')).toHaveCount(0); await expect(p.getByRole('button', { name: 'Add Biology' })).toHaveCount(0);
  for (const x of ['Physics', 'Chemistry']) { await p.getByRole('button', { name: `Add ${x}` }).click(); await expect(p.getByRole('button', { name: `Add ${x}` })).toHaveCount(0); }
  await expect(p.getByText('Mathematics is part of JEE Main but not in this test yet')).toBeVisible(); await p.getByRole('button', { name: 'Add Mathematics' }).click(); await expect(p.getByText('not in this test yet')).toHaveCount(0);
  await p.getByRole('link', { name: 'Enter marks' }).click(); await ready(p); await expect(p.locator('thead th')).toHaveText(['Student', 'Physicsout of 100', 'Chemistryout of 100', 'Mathematicsout of 100', 'Status']);
  const [table, box] = [await p.locator('main table').boundingBox(), await p.locator('main').boundingBox()]; expect(table!.width).toBeGreaterThan(box!.width * 0.9);
});
const PAGES: [string, string[]][] = [[at('admin'), ['/home', '/students', '/tests', '/tests/new', '/chapters', '/groups', '/materials']], [at('admin'), ['/support', '/dashboards', '/admin/staff', '/admin/college', '/messages']], ['sahyadri-demo-1001', ['/home', '/tests', '/plan', '/mistakes', '/materials', '/calendar']], ['sahyadri-demo-p1001', ['/home', '/calendar']]];
for (const theme of ['light', 'dark'] as const) for (const [who, paths] of PAGES) test(`no serious accessibility faults: ${theme}, ${who.split('@')[0]}, ${paths[0]}`, async ({ browser }) => {
  const faults: string[] = [], p = await enter(browser, who, undefined, { colorScheme: theme });
  for (const x of paths) { await p.goto(x); await ready(p); const r = await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa']).analyze(); for (const v of r.violations) if (v.impact === 'serious' || v.impact === 'critical') faults.push(`${x} ${v.id} ×${v.nodes.length}: ${v.nodes[0].target} ${v.nodes[0].any[0]?.message ?? ''}`.slice(0, 260)); }
  expect(faults).toEqual([]);
});
