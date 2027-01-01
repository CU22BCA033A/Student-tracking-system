# Status

Last checked 1 January 2027, on a local PostgreSQL 16 database with demo data.

## Working and tested

| Area | How it was checked |
|---|---|
| College registration, approval, setup, student import, logins | Browser test, start to finish |
| Result sheet (PDF, Excel, CSV) read at New test and on Import: marks, short subject names, date, absence, totals check | Unit tests compare every mark in 8 PDF layouts with the known answer; browser test from PDF to saved marks. Tried only with made-up sheets, not yet with a real college's PDF. Scanned or photographed sheets are refused, not guessed |
| Adding many students from PDF, Excel or CSV; adding and editing students, staff, sections and the year after setup | Browser test |
| Marks grid, CSV import, answer key corrections with recalculation | Browser test; results compared with hand calculation |
| Online test room: saving, lost connection, reload, submit, no answers leaked | Browser test |
| One college, parent, student or unassigned lecturer cannot read another's data | Database tests on every table, and a browser test |
| All eight required calculation cases | Engine tests |
| Hidden patterns in demo students | All found. 6 of 68 ordinary demo students were also flagged as falling, so expect some false alarms |
| Student, parent, lecturer, mentor, principal and owner screens | 59 page views at laptop size and 360 px without errors |
| Accessibility | Automated check of 17 pages in light and dark: no serious faults. Not tried with a screen reader |
| Speed | Three home pages show content in about a second on an emulated slow phone and 4G, with a local database. The marks grid stays smooth with 120 students |
| Backup and restore | Done once locally; counts matched |
| `npm run vercel-build` on an empty database | Works |

## Not done or not certain

1. **Not yet run on Vercel or Supabase.** Everything above was checked on one computer. Test the real site before giving it to a college.
2. **No AI summary.** The spec calls it optional. There is no button for it.
3. **KCET and II PUC board rules are not verified.** The official websites could not be opened. The app labels them, and `EXAM_RULES.md` lists every source.
4. **No chapter weightages are loaded**, because none could be verified. Questions are spread equally over chapters and labelled so. "What to study next" becomes much more useful after an admin imports real figures under Settings → Exam data.
5. **Kannada text needs checking by a fluent reader** before parents use it. Test names and chapter names stay in English. Staff and student pages are in English only.
6. **The syllabus needs a lecturer's check:** `SYLLABUS_REVIEW.md`.
7. **Prediction accuracy is unknown** until real results are recorded under Prediction check.
8. **Chapter mastery and predictions use all tests,** including ones not yet released. A student may see them move before a result is released. The parent page, messages and report cards use released tests in their lists, but the predicted range there also reflects all tests.
9. **Question text supports plain text only:** no formulas or pictures. For those, students use a printed paper alongside the online test.
10. **PDFs** are made with the browser's print window ("Save as PDF"), not by the server.
11. **Email sending** has not been tried with a real provider.
12. **No real lecturer has used it.** The 10-minute target for 60 students is therefore not proven. Typing every answer of a full mock by hand will take longer; import the OMR file.
13. **Legal advice is needed** before using data of students under 18. See `PRIVACY.md`.

## Paths and learning material (added later)

- Each student gets a path per subject and overall, from tests only: Basics first, Building up, Top marks, or More tests needed. The 30% and 70% lines are this app's own choice and have not been checked against real results.
- Topic advice needs tests with each answer entered and topics tagged.
- The app does not write lessons itself. Lecturers add the notes and links.
- Ranks still appear only when the college loads past score and rank data.
- The technical analysis form moved to an optional page, *Settings → College → Calculation rules*.
