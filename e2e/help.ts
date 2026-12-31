import { expect, type Browser, type Page } from '@playwright/test';
export const PASS = 'demo-pass-2026';
export async function enter(browser: Browser, login: string, password = PASS, options = {}) {
  const page = await (await browser.newContext(options)).newPage();
  await page.goto('/signin');
  await page.getByLabel('Login').fill(login); await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).not.toHaveURL(/signin/);
  return page;
}
export const ready = (p: Page) => expect(p.getByLabel('Loading')).toHaveCount(0);
