import { expect, test, type Page } from '@playwright/test';
import { enter } from './help';
test.describe.configure({ mode: 'serial' });
const tag = Date.now().toString(36), email = `admin-${tag}@example.test`, pw = 'long-enough-1';
let admin: Page, testUrl = '', student: { login: string; password: string };
const press = (name: string | RegExp) => admin.getByRole('button', { name, exact: typeof name === 'string' }).click();

test('a college registers, waits, and is approved', async ({ browser }) => {
  admin = await (await browser.newContext()).newPage();
  await admin.goto('/register');
  for (const [k, v] of Object.entries({ name: `Test College ${tag}`, short_name: `T${tag}`, code: `C${tag}`, town: 'Sirsi', district: 'Uttara Kannada', contact: 'Office Admin', phone: '08384000000', email, password: pw })) await admin.locator(`[name=${k}]`).fill(v);
  await admin.locator('form:has([name=code]) button[type=submit], form:has([name=code]) button.btn').last().click();
  await expect(admin).toHaveURL(/pending/);
  await admin.goto('/home'); await expect(admin).toHaveURL(/pending/); // no way in before approval
  const owner = await enter(browser, 'owner@demo.local');
  const card = owner.locator('article', { hasText: `Test College ${tag}` });
  await card.getByRole('button', { name: 'Approve' }).click();
  await expect(card).toHaveCount(0);
  await admin.goto('/home'); await expect(admin).toHaveURL(/home/);
});
test('setup: year, section, student import with an error, logins', async () => {
  await admin.goto('/admin/sections'); await press('Save year'); await expect(admin.getByRole('heading', { name: /Current year/ })).toBeVisible();
  await admin.locator('[name=name]').last().fill('PCMB-A'); await admin.locator('[name=class_year]').selectOption('2'); await press('Add section');
  await expect(admin.getByText('PCMB-A').first()).toBeVisible();
  await admin.goto('/admin/students');
  const file = (rows: string) => ({ name: 's.csv', mimeType: 'text/csv', buffer: Buffer.from(`Roll number,Name,Section\n${rows}`) });
  await admin.getByLabel('Student file').setInputFiles(file('1,Asha K,PCMB-A\n2,Bharath N,Wrong'));
  await expect(admin.getByText('1 of 2 students cannot be added yet')).toBeVisible(); await expect(admin.getByText('The file says "Wrong", which is not one of your sections. (1 student)')).toBeVisible();
  await admin.getByLabel('Student file').setInputFiles(file('1,Asha K,PCMB-A\n2,Bharath N,PCMB-A\n3,Chaya R,PCMB-A'));
  await press('Add 3 students');
  await expect(admin.getByRole('heading', { name: '3 students' })).toBeVisible();
  await press('Make logins');
  const line = admin.getByRole('row', { name: /-1\b/ }).filter({ hasText: 'Asha K' }).first(); await expect(line).toBeVisible();
  const cells = await line.getByRole('cell').allTextContents(), login = cells.find((c) => /^\S+-1$/.test(c))!;
  student = { login, password: cells[cells.length - 1].trim() };
  expect(student.login).toBeTruthy();
});
test('a test is set up, marks typed, absence kept apart, report opens', async () => {
  await admin.goto('/tests/new');
  await admin.locator('[name=name]').fill('Electrostatics test'); await admin.getByLabel('Physics').fill('5'); await press('Continue');
  await expect(admin).toHaveURL(/edit/); testUrl = admin.url().replace('/edit', '');
  await admin.locator('[name=key]').fill('ABCDA'); await press('Save key');
  await expect(admin.getByLabel('Question 5 answer')).toHaveValue('A');
  await admin.getByLabel('Questions', { exact: true }).fill('1-5');
  await admin.locator('.panel select').first().selectOption({ label: 'Electric Charges and Fields (II PUC)' });
  await press('Apply to these questions'); await press(/Save 5 changed/); await expect(admin.getByRole('button', { name: 'No changes' })).toBeVisible();
  await admin.goto(`${testUrl}/marks`);
  const cell = (n: string) => admin.getByLabel(`${n}, Physics`);
  await cell('Asha K').click(); await admin.keyboard.type('ABCDB'); await admin.keyboard.press('Enter');
  await admin.keyboard.type('AB-DZ'); await admin.keyboard.press('Enter');
  await expect(cell('Bharath N')).toHaveAttribute('aria-invalid', 'true');
  await cell('Bharath N').click(); await admin.keyboard.type('AB-D-'); await admin.keyboard.press('Enter');
  await admin.keyboard.type('AB'); await admin.keyboard.press('Enter');
  await expect(admin.getByText(/^Saved at/)).toBeVisible();
  await admin.goto(testUrl);
  // Asha 4×4−1 = 15, Bharath 3×4 = 12, of 20: average 13.5 = 67.5%. The absent student does not count.
  await expect(admin.getByRole('heading', { level: 1 })).toContainText(/average 6[78]/);
});
test('correcting the key recalculates every result', async () => {
  await admin.goto(`${testUrl}/edit`);
  await admin.getByLabel('Question 5 answer').fill('B'); await press(/Save 1 changed/); await expect(admin.getByRole('button', { name: 'No changes' })).toBeVisible();
  await admin.goto(testUrl); // Asha now 20, Bharath 12: 80%
  await expect(admin.getByRole('heading', { level: 1 })).toContainText('average 80%');
  await admin.goto('/admin/audit'); await expect(admin.getByText(/question/i).first()).toBeVisible();
});
test('marks import: a bad row saves nothing, a good file saves all', async () => {
  await admin.goto('/tests/new');
  await admin.locator('[name=name]').fill('Totals test'); await admin.getByText('Fastest. Shows trends').click(); await admin.getByLabel('Physics').fill('50'); await press('Continue'); await expect(admin).toHaveURL(/edit/);
  const url = admin.url().replace('/edit', ''), file = (rows: string) => ({ name: 'm.csv', mimeType: 'text/csv', buffer: Buffer.from(`Roll,Physics\n${rows}`) });
  await admin.goto(`${url}/import`);
  const input = admin.getByLabel('Upload the result sheet');
  await input.setInputFiles(file('1,40\n2,60\n3,AB'));
  await expect(admin.getByRole('heading', { name: '1 of 3 rows need your decision' })).toBeVisible(); await expect(admin.getByText('Physics: 60 is more than the maximum 50')).toBeVisible();
  await expect(admin.getByRole('button', { name: /^Save marks/ })).toBeDisabled();
  await input.setInputFiles(file('01,40\n2,30\n3,AB')); await press('Save marks for 3 students');
  await expect(admin.getByRole('heading', { level: 1 })).toContainText('average 70%'); // (40 + 30) / 2 of 50; the absent student is left out
  // The sheet has a subject that the test lacks: it is offered, never dropped in silence. Only marks columns can be chosen
  await admin.goto(`${url}/import`); await input.setInputFiles({ name: 'm.csv', mimeType: 'text/csv', buffer: Buffer.from('Sl No,Roll,Name,PHY,CHEM,Rank\n1,1,Asha K,40,31,1\n2,2,Bharath N,30,22,2\n3,3,Chaya R,AB,AB,') });
  await expect(admin.getByText('First marks: 40, 30, AB')).toBeVisible(); await admin.getByRole('button', { name: 'Change the column for Physics' }).click();
  expect(await admin.getByLabel('Column for Physics').locator('option').allTextContents()).toEqual(['No Physics marks in this file', 'PHY (first marks: 40, 30, AB)', 'CHEM (first marks: 31, 22, AB)']);
  await press('Add Chemistry to this test'); await expect(admin.getByText('First marks: 31, 22, AB', { exact: true })).toBeVisible(); await press('Save marks for 3 students');
  await expect(admin).toHaveURL(url); await admin.goto(`${url}/marks`); await expect(admin.getByLabel('Asha K, Chemistry')).toHaveValue('31'); await expect(admin.getByLabel('Bharath N, Physics')).toHaveValue('30');
  const r = await admin.request.get(`${url}/export`); expect(r.status()).toBe(200); expect((await r.body()).subarray(0, 2).toString()).toBe('PK');
});
test('a new test is made from a PDF result sheet, with the exact marks and the date', async ({ browser }) => {
  const maker = await browser.newPage(), pdf = async (rows: string) => { await maker.setContent(`<h3>Example College</h3><p>JEE Mock Test 7 &nbsp; Date: 05-01-2026</p><table style="width:100%;text-align:center"><tr><th>Sl<th>Student<th>CHE<th>MATHS<th>PHY<th>Total<th>Roll No</tr>${rows}</table><p>Class average 50</p>`); return { name: 'result.pdf', mimeType: 'application/pdf', buffer: await maker.pdf() }; };
  await admin.goto('/tests/new');
  const input = admin.getByLabel('Upload the result sheet');
  await input.setInputFiles(await pdf('<tr><td>1<td>Bharath N<td>-4<td>51<td>67<td>114<td>02</tr><tr><td>2<td>Asha K<td>72.5<td>88<td>91<td>250<td>01</tr><tr><td>3<td>Chaya R<td>AB<td>AB<td>AB<td>AB<td>03</tr><tr><td>4<td>Someone Else<td>10<td>10<td>10<td>30<td>77</tr>'));
  await expect(admin.getByText('Date in the file: 5 January 2026')).toBeVisible();
  await expect(admin.getByLabel('Test name').first()).toHaveValue('JEE Mock Test 7'); await expect(admin.getByLabel('Date held')).toHaveValue('2026-01-05'); await expect(admin.getByLabel('Pattern')).toHaveValue('JEE_MAIN');
  const save = admin.getByRole('button', { name: /^Create test and save marks/ });
  await expect(save).toBeDisabled(); // the maximum is not in the file, and one row has no student
  for (const x of ['Physics', 'Chemistry', 'Mathematics']) await admin.getByLabel(`Maximum marks for ${x}`).fill('100');
  await expect(save).toBeDisabled(); await press('Leave this row out');
  await expect(admin.getByText('1 to check')).toBeVisible(); // 72.5 + 88 + 91 is 251.5, not 250
  await expect(admin.getByText('The marks add up to 251.5, but the total in the file is 250')).toBeVisible();
  await admin.getByLabel(/I have compared these rows/).check(); await save.click();
  await expect(admin).toHaveURL(/tests\/[0-9a-f-]{36}$/);
  const url = admin.url(); await admin.goto(`${url}/marks`);
  for (const [k, v] of Object.entries({ 'Asha K, Physics': '91', 'Asha K, Chemistry': '72.5', 'Asha K, Mathematics': '88', 'Bharath N, Physics': '67', 'Bharath N, Chemistry': '-4', 'Bharath N, Mathematics': '51', 'Chaya R, Physics': 'AB' })) await expect(admin.getByLabel(k)).toHaveValue(v);
  await admin.goto('/tests'); await expect(admin.getByRole('row', { name: /JEE Mock Test 7/ })).toContainText('5 Jan');
  // The same sheet a second time is refused
  await admin.goto('/tests/new'); await input.setInputFiles(await pdf('<tr><td>1<td>Bharath N<td>-4<td>51<td>67<td>114<td>02</tr><tr><td>2<td>Asha K<td>72<td>88<td>91<td>251<td>01</tr>'));
  for (const x of ['Physics', 'Chemistry', 'Mathematics']) await admin.getByLabel(`Maximum marks for ${x}`).fill('100');
  await save.click(); await expect(admin.getByText('There is already a test with this name on this date')).toBeVisible();
  await maker.close();
});
test('students, staff and sections can be added and edited after the first setup', async () => {
  await admin.goto('/students'); await admin.getByRole('link', { name: 'Add a student' }).click();
  const add = admin.locator('#add'); await add.getByLabel('Name').fill('Deepa S'); await add.getByLabel('Roll number').fill('4'); await add.getByRole('button', { name: 'Add student' }).click();
  await expect(admin.getByRole('heading', { name: '4 students' })).toBeVisible(); await expect(add.getByRole('button', { name: 'Add student' })).toBeVisible();
  // A PDF list without a section column
  const maker = await admin.context().newPage(); await maker.setContent('<h3>Admission list</h3><table style="width:100%"><tr><th align=left>Sl No<th align=left>Name of the student<th align=left>Reg No</tr><tr><td>1<td>Eshwar Bhat<td>26SC-05</tr><tr><td>2<td>Fathima Begum S<td>26SC-06</tr></table>');
  const list = { name: 'list.pdf', mimeType: 'application/pdf', buffer: await maker.pdf() }; await maker.close();
  await admin.getByLabel('Student file').setInputFiles(list); await press('Add 2 students'); // one section only, so it is that one
  await expect(admin.getByRole('heading', { name: '6 students' })).toBeVisible(); await expect(admin.getByRole('row', { name: /26SC-06 Fathima Begum S PCMB-A/ })).toBeVisible();
  // An unknown section for everyone is settled on the page; students who are there already are skipped
  await admin.getByLabel('Student file').setInputFiles({ name: 'more.csv', mimeType: 'text/csv', buffer: Buffer.from('Reg No,Student Name,Class\n26 SC 07,Gagan P,II PU Science\n26SC-06,Fathima Begum,II PU Science\n26SC-05,Another Person,II PU Science') });
  await expect(admin.getByText('1 student is already in the software and will be skipped')).toBeVisible(); await expect(admin.getByText('This roll number already belongs to Eshwar Bhat. (1 student)')).toBeVisible();
  await admin.getByLabel('Section for these students').selectOption('PCMB-A'); await press('Add 1 student and leave out the other 1');
  await expect(admin.getByRole('heading', { name: '7 students' })).toBeVisible();
  await admin.goto('/students'); await admin.getByRole('link', { name: 'Edit Deepa S' }).click();
  await admin.getByLabel('Name', { exact: true }).fill('Deepa Shet'); await press('Save changes'); await expect(admin.getByRole('heading', { name: 'Edit Deepa Shet' })).toBeVisible();
  await admin.goto('/admin/sections'); const sec = admin.locator('details', { hasText: 'PCMB-A' }).last(); await sec.getByText('Edit').click(); await sec.getByLabel('Name').fill('PCMB-One'); await admin.getByRole('button', { name: 'Save changes' }).last().click();
  await expect(admin.getByText('PCMB-One').first()).toBeVisible();
  await admin.goto('/admin/staff'); const me = admin.locator('#all details').first(); await me.getByText('Edit').click(); await me.getByLabel('Name').fill('Head Office'); await me.getByRole('button', { name: 'Save changes' }).click();
  await expect(admin.locator('#all').getByText('Head Office').first()).toBeVisible();
});
test('a student takes an online test, loses the connection, and nothing is lost', async ({ browser }) => {
  await admin.goto('/tests/new');
  await admin.locator('[name=name]').fill('Online quiz'); await admin.getByLabel('Physics').fill('3'); await press('Continue'); await expect(admin).toHaveURL(/edit/);
  const url = admin.url().replace('/edit', '');
  await admin.locator('[name=key]').fill('CCC'); await press('Save key'); await expect(admin.getByLabel('Question 3 answer')).toHaveValue('C');
  const at = (h: number) => new Date(Date.now() + (5.5 + h) * 3600e3).toISOString().slice(0, 16);
  await admin.getByLabel('Students take this test online').check(); await admin.locator('[name=opens_at]').fill(at(-1)); await admin.locator('[name=closes_at]').fill(at(2));
  await admin.locator('form', { has: admin.locator('[name=opens_at]') }).getByRole('button', { name: 'Save' }).click();
  await expect(admin.locator('form', { has: admin.locator('[name=opens_at]') }).locator('.note-good, [role=status]').first()).toBeVisible();
  const p = await enter(browser, student.login, student.password);
  await expect(p).toHaveURL(/password/); // a temporary password must be replaced first
  await p.getByLabel('Temporary password').fill(student.password); await p.getByLabel('New password').fill('my-new-pass-1');
  await p.getByRole('button', { name: 'Save password' }).click(); await expect(p).not.toHaveURL(/password/);
  const seen: string[] = []; p.on('response', async (r) => { if (/room/.test(r.url())) seen.push(await r.text().catch(() => '')); });
  await p.goto(`${url}/room`); await p.getByRole('button', { name: 'Start the test' }).click();
  await p.getByRole('radio', { name: 'C' }).check(); await p.getByRole('button', { name: 'Next', exact: true }).click();
  await p.context().setOffline(true);
  await p.getByRole('radio', { name: 'A' }).check(); await p.getByRole('button', { name: 'Mark for review' }).click();
  await p.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(p.getByText(/No connection/)).toBeVisible();
  await p.context().setOffline(false);
  await expect(p.getByRole('status')).toHaveText('Saved', { timeout: 15_000 });
  await p.reload(); await expect(p.getByLabel('Question 2: Answered and marked')).toBeVisible();
  expect(seen.join('')).not.toMatch(/"correct"/); // the key never reaches the browser
  await p.getByRole('button', { name: 'Finish the test' }).click(); await p.getByRole('button', { name: 'Submit now' }).click();
  await expect(p.getByRole('heading', { name: 'Your test is submitted' })).toBeVisible();
  await p.goto(url); await expect(p.getByRole('heading', { level: 1 })).not.toContainText('of 12'); // not released yet
  await admin.goto(url); await expect(admin.getByRole('heading', { level: 1 })).toContainText('25%'); // 4 − 1 of 12
  await admin.goto(`${url}/edit`); await press('Release results to students and parents');
  await expect(admin.getByText('This online test is still open')).toBeVisible(); // releasing early would show the answers
  await admin.locator('[name=opens_at]').fill(at(-3)); await admin.locator('[name=closes_at]').fill(at(-0.05));
  await admin.locator('form', { has: admin.locator('[name=opens_at]') }).getByRole('button', { name: 'Save' }).click(); await expect(admin.getByText(/^Saved/).first()).toBeVisible();
  await press('Release results to students and parents'); await expect(admin.getByRole('button', { name: 'Hide results from students' })).toBeVisible();
  await p.goto(url); await expect(p.getByRole('heading', { level: 1 })).toContainText('3 of 12');
  await p.goto('/mistakes'); await expect(p.getByText('Question 2,')).toHaveCount(0); // comes back after 3 days
  await expect(p.getByText('All mistakes by chapter')).toBeVisible();
});
test('another college cannot open this college’s pages', async ({ browser }) => {
  const other = await enter(browser, 'admin@kaveri-demo.demo.local');
  for (const x of ['', '/marks', '/edit', '/import']) { await other.goto(testUrl + x); await expect(other.getByRole('heading', { name: 'This page was not found' })).toBeVisible(); }
  const r = await other.request.get(`${testUrl}/export`); expect(r.status()).toBe(404);
});
