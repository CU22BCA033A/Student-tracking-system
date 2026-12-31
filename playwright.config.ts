import { defineConfig } from '@playwright/test';
// Uses its own local database. Never point this at a real one: it loads demo data.
const db = process.env.E2E_DATABASE_URL ?? 'postgres://abhyasa:local@localhost:5544/abhyasa_e2e';
if (!/@(localhost|127\.0\.0\.1)[:/]/.test(db)) throw new Error('E2E_DATABASE_URL must be a local database.');
export default defineConfig({
  testDir: 'e2e', fullyParallel: true, workers: 3, timeout: 60_000, expect: { timeout: 10_000 }, reporter: 'list',
  use: { baseURL: 'http://localhost:3200', viewport: { width: 1280, height: 850 }, actionTimeout: 10_000, screenshot: 'only-on-failure' },
  webServer: { command: 'npm run -s db:migrate && npm run -s demo:seed && npx tsx e2e/reset.ts && npx next start -p 3200', url: 'http://localhost:3200/signin', timeout: 60_000, reuseExistingServer: false, env: { DATABASE_URL: db, INSECURE_COOKIES: '1', SMTP_URL: '' } },
});
