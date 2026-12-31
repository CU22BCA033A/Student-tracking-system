# Privacy and data protection

This is a practical checklist, not legal advice. Ask a lawyer about the Digital Personal Data Protection Act 2023 before using real student data: most students are under 18.

**Collected:** name, roll number, section, target exams, marks, answers, results worked out from them, consent records, and staff names and emails. **Never collected:** Aadhaar, caste, religion, health, photos.

**Before you start**
- [ ] A written agreement between the college and whoever runs this site
- [ ] A signed consent form from a parent for each student, then recorded under Settings → Students
- [ ] One named person at the college for privacy questions
- [ ] Database access limited to one or two people, with two-step sign-in on Supabase and Vercel

**How it is protected**
- The database itself checks every read and write against the signed-in person's college and role. Tests cover every table.
- Passwords are stored as scrypt hashes. Temporary ones must be changed at first sign-in, and repeated wrong attempts are blocked for a while.
- Nothing is sent to an AI service, an advertiser or a tracker.
- Parent messages are never sent by the app.

**What it cannot protect against:** the person who runs the database can read all of it; someone with a staff password sees what that person sees.

**Requests from families** (Settings → Students → the student): download their data, correct it, withdraw consent, or delete the record. Deleting removes marks, predictions, notes and logins at once; backups keep a copy until you delete them.

**If data leaks:** change the database password, suspend affected colleges or accounts, write down what happened and when, and tell the college and a legal adviser the same day.
