# Abhyasa

Student performance and exam-readiness platform for Karnataka PU colleges.

- **Full specification: [`docs/SPEC.md`](docs/SPEC.md).** Do not edit it; the owner does.
- What works and what does not: [`docs/STATUS.md`](docs/STATUS.md). Keep it honest and current.
- Decisions and data model: [`docs/PLAN.md`](docs/PLAN.md) · Exam rules and sources: [`docs/EXAM_RULES.md`](docs/EXAM_RULES.md) · Formulas: [`docs/METHOD.md`](docs/METHOD.md)

## Commands

| Command | What it does |
|---|---|
| `npm install` | Install |
| `npm run db:migrate` | Create or update the database, load reference data, create the platform owner |
| `npm run demo:seed` / `npm run demo:remove` | Add or remove the two demo colleges (local databases only for seeding) |
| `npm run dev` | Development server on port 3000 |
| `npm run typecheck` | Type check |
| `npm test` | Engine, answer parsing, demo patterns and database security tests |
| `npm run build && npm run test:e2e` | Browser tests against a production build and a local database (`E2E_DATABASE_URL`) |
| `npm run docs:syllabus` | Rewrite `docs/SYLLABUS_REVIEW.md` |

## Where things are

- `src/engine/`: every calculation. Pure functions, no database.
- `src/lib/recompute.ts`: runs the engine and stores results. Call it after any change to marks, keys or tags.
- `src/lib/auth.ts`: `asUser()` runs queries under row-level security. Use it for everything. `root()` in `src/lib/db.ts` bypasses it and is only for sign-in, registration, logos, recalculation and the online test room.
- `db/migrations/`: add a new numbered file; never edit one that has been deployed. Every college table needs `college_id`, row-level security and a policy; a test fails otherwise.
- `src/app/method/page.tsx` and `docs/METHOD.md` describe the same formulas. Change both with the engine.

## Rules you must not break

1. Never invent exam rules, chapter weightages, cut-offs or rank data. Mark unknowns as unverified and show that in the app.
2. Never present a prediction as a certainty or a guarantee. Always show a range, the confidence and the evidence.
3. Never show a calculated number that cannot be explained in one plain sentence.
4. Never treat missing data or absence as zero.
5. Never leave fake buttons, placeholder pages or "coming soon" links. If it is visible, it works.
6. Never say something is done without running it. If a test fails or a feature is incomplete, tell me plainly.
7. Never shame a student in wording, colour or ranking.
8. Never let one college see another college's data.
