# Putting Abhyasa online with Vercel

You need two things: a PostgreSQL database, and Vercel to run the app. Allow about 20 minutes.

## 1. Create the database

**Supabase**

1. At [supabase.com](https://supabase.com), create a new project. Choose the region **Mumbai (ap-south-1)**. Keep the database password.
2. Press **Connect** at the top of the project and copy the **Transaction pooler** address (port **6543**).
3. Replace `[YOUR-PASSWORD]` in it with your database password. If the password has characters such as `@ # / ?`, reset it to letters and digits only; that avoids errors.

Use a **new, empty** project. Do not point Abhyasa at a database that another app uses. The free plan allows two active projects and pauses a project after a week without use.

**Neon** also works: choose the closest region and copy the *pooled* connection string.

## 2. Create the project in Vercel

1. In Vercel press **Add New → Project** and import `Student-tracking-system`.
2. Leave the framework and build settings as they are. `vercel.json` sets them, including the Mumbai region.
3. Open **Environment Variables** and add:

| Name | Value |
|---|---|
| `DATABASE_URL` | The pooled address from step 1 |
| `PLATFORM_OWNER_EMAIL` | Your email. You approve colleges with it. |
| `PLATFORM_OWNER_PASSWORD` | At least 10 characters, not used anywhere else |
| `PLATFORM_OWNER_NAME` | Your name |

4. Press **Deploy**. The first build creates all tables, loads the syllabus and exam patterns, and makes your owner account.

Do not put these values in the code or in chat. After the first sign-in you can delete `PLATFORM_OWNER_PASSWORD` from Vercel.

## 3. First steps in the app

1. Open the site and sign in with your owner email. You see the list of colleges.
2. In a private window, press **Register your college** and fill in the form.
3. As owner, press **Approve**.
4. Sign in as the college. The setup guide leads you through sections, staff, students and logins.

No demo data is added online.

## 4. Email (optional)

Without email, everything works except automatic messages: you approve colleges by hand, tell them yourself, and admins reset passwords. To turn it on, get SMTP details from an email provider and add `SMTP_URL` (`smtps://user:password@host:465`) and `MAIL_FROM` (`Abhyasa <noreply@your-domain.in>`), then redeploy. With your own domain, also set `APP_URL` to `https://your-domain.in`.

## 5. Before real students use it

- **Plans and cost.** Supabase free has a 500 MB database. Supabase Pro is about US$25 a month and Vercel Pro about US$20 for one person. Vercel's free plan is meant for personal use; check its terms before a college relies on it.
- **Backups.** The Supabase free plan should not be your only copy. Once a week, run this on a computer with PostgreSQL installed, using the *direct* or *session* connection address (port 5432):

```bash
pg_dump "YOUR_DATABASE_ADDRESS" -Fc -f abhyasa-backup.dump
```

To restore into a new, empty database, first run `npm run db:migrate` against any database on that server once so that the `app_user` role exists, then:

```bash
pg_restore --no-owner -d "EMPTY_DATABASE_ADDRESS" abhyasa-backup.dump
```

- **Preview deployments** use the same database unless you give the Preview environment its own `DATABASE_URL`. Do that before you try out changes.
- Read [`PRIVACY.md`](PRIVACY.md) and [`STATUS.md`](STATUS.md).

## If something goes wrong

| What you see | What to do |
|---|---|
| Build stops with `DATABASE_URL is not set` | Add the variable for Production, then redeploy |
| `password authentication failed` or `Invalid URL` | Check the password in the address. Use letters and digits only |
| `ENETUNREACH` or a timeout | You used the direct address. Use the **Transaction pooler** one, port 6543 |
| `permission denied to create role` | Use the main `postgres` user that Supabase gives you |
| "This page could not be loaded" after a week | The free Supabase project was paused. Open Supabase and press **Restore** |
| Forgotten owner password | Set a different `PLATFORM_OWNER_EMAIL` and password and redeploy. That adds a second owner |
