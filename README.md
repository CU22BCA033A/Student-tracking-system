# Abhyasa

Turns test marks into what to teach next, for Karnataka Pre-University science colleges (NEET, JEE Main, KCET and II PUC board).

- **Putting it online:** [`docs/DEPLOY.md`](docs/DEPLOY.md)
- **For lecturers:** [`docs/LECTURER_GUIDE.md`](docs/LECTURER_GUIDE.md)
- **What is finished and what is not:** [`docs/STATUS.md`](docs/STATUS.md)
- **How numbers are calculated:** [`docs/METHOD.md`](docs/METHOD.md)

## Run it on your computer

You need Node.js 20.9 or newer and PostgreSQL 15 or newer.

```bash
npm install
```
```bash
createdb abhyasa
```

Copy `.env.example` to `.env.local` and set `DATABASE_URL`, for example `postgres://me:password@localhost:5432/abhyasa`. The database user must be allowed to create roles.

```bash
npm run db:migrate
```
```bash
npm run demo:seed
```
```bash
npm run dev
```

Open http://localhost:3000. Demo logins all use the password `demo-pass-2026`:

| Who | Login |
|---|---|
| Platform owner | `owner@demo.local` |
| Admin, principal, mentor | `admin@sahyadri-demo.demo.local`, `principal@…`, `mentor@…` |
| Lecturers | `physics@…`, `chemistry@…`, `mathematics@…`, `biology@…`, `computer@…` |
| Student / parent | `sahyadri-demo-1001` / `sahyadri-demo-p1001` |

All demo people and marks are made up. `npm run demo:remove` deletes them.
