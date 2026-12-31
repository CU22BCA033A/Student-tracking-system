# Abhyasa: plan and design decisions

> **What was built differently.** Sections 1 to 10 are the original plan of 31 December 2026, kept as a record. The code now lives in this repository, and these choices changed. Current gaps are in [`STATUS.md`](STATUS.md).
>
> | Planned | Built | Why |
> |---|---|---|
> | Supabase sign-in service | Own sign-in: scrypt password hashes, random session tokens stored only as hashes, httpOnly cookie | Students and parents have no email, and it could be fully tested |
> | Supabase only | Any PostgreSQL 15 or newer through a pooled connection | No lock-in, same tests everywhere |
> | next-intl | A small dictionary in `src/lib/words.ts` | Only parent pages, report cards and messages are in Kannada |
> | shadcn/ui parts | Native HTML controls | Accessible by default, less code |
> | Generated PDFs | Print page and the browser's "Save as PDF" | Correct Kannada shaping |
> | Logos in file storage | Logos in the database, resized | One service fewer to set up |
> | Stop after each phase | All phases in one go | Asked for by the owner |

Written 31 December 2026, before any code. This plan follows `docs/SPEC.md`; section 2 lists where I suggest something different.

## 1. Decisions needed from you

| # | Question | If you say nothing |
|---|---|---|
| 1 | Where should the code live? This repository is **public** and already holds Docket, an unrelated product. | I recommend a new private repository. Until you decide, work is committed locally only. |
| 2 | Who is the pilot for: the present II PUC batch, or I PUC and next year's batch? II PUC Exam 1 is reported to start on 27 February 2027. | I PUC and the 2027–28 II PUC batch. Current II PUC students can use it, but will have little data before their exams. |
| 3 | How do students and parents sign in? Many will not have an email address. | A login ID and password from the college, on a printed slip. No SMS cost. |
| 4 | Your details: owner, college, sections, how tests are held | Demo values |

## 2. Where I disagree with the spec, or had to fill a gap

**Changes I recommend**

1. **"Did it work?" needs a comparison, not only before and after.** Students picked because they scored badly usually score better next time even without help. Before and after alone would make every remedial class look successful. Show the group's change beside the change for similar students who did not attend. With fewer than about 8 students, say that the evidence is weak.
2. **The 10-minute target cannot cover every level of detail.** Totals, chapter marks and OMR import for 60 students fit. Typing every answer of a 180-question mock for 60 students is 10,800 entries and does not. The app will say so and steer full mocks to import or, from Phase 7, the online test room.
3. **Add the two languages as marks-only board subjects.** The aggregate rule is out of 600, which is four science subjects plus two languages. Pass risk cannot be worked out without them. They get no chapters or mastery.
4. **Track the exam year for each student.** I PUC and II PUC students sit different years' exams, whose rules can differ. A target is therefore "NEET 2028", not "NEET".
5. **Start Kannada support in Phase 1, not Phase 6.** Retrofitting text across every screen is expensive. All text goes through a translation file from the start; the full translation and its review by a Kannada speaker stay in Phase 6.
6. **No student photos at first.** Initials do the job, and the privacy section asks for minimum data.
7. **Rank is for staff by default.** A student sees their own trend, goal and the class average. Each college can choose to show a student their own rank.

**Gaps I filled**

8. **"Target marks per question" (6.4) is not defined.** I use the marks earned at a target accuracy of 75% with every question attempted, or the accuracy implied by the student's goal once set. This reproduces the spec's own example: 3 questions at 41% accuracy gives a gain of 5.1 marks.
9. **Weights and evidence (6.2).** Weighted counts go into the mastery formula, while the "based on 23 questions" text and the 5-question minimum use real counts. With equal weights this gives the required 52.3%.
10. **Untagged questions are allowed.** Without difficulty tags the app still shows chapter accuracy, but says it cannot separate a concept gap from an application gap.
11. **Small groups.** An average over very few students reveals individual marks. Students and parents see class averages only for 10 or more students present.
12. **One login belongs to one college.** Someone linked to two colleges has two logins. This keeps the "college comes from the signed-in user" rule simple and safe.
13. **Unproven ranges.** Until actual exam results are recorded (6.7), every prediction says its range has not yet been checked against real results.

## 3. What existing tools do

Based on public web pages found by search on 31 December 2026. I did not sign in to any product.

| Tool | What it reports | Idea to take | Gap we can fill |
|---|---|---|---|
| [Embibe](https://www.embibe.com/in-en/best-education-content/tests-that-not-just-evaluate-but-also-diagnose/) | Sorts attempts by time and correctness; labels test behaviour, such as "Careless" | Combine time with correctness | Labels judge the student. We describe the pattern in a chapter and let the lecturer correct it. |
| [Aakash CBT](https://www.aakash.ac.in/aakash-cbt/help/test-feedback-analysis) | Time per question; chapters answered wrongly | Go straight from a wrong answer to its chapter | Stops at diagnosis, as far as the public page shows |
| [Allen](https://allen.in/dlp/cbt-test-series) | Question-wise and topic-wise reports, difficulty, comparison with toppers | Item analysis across all students | Comparison with toppers can discourage. We compare with the student's own past first. |
| [SATHEE](https://sathee.iitk.ac.in/personalized-feedback) | Free mocks with score, accuracy, attempts and AI-based analysis | A free practice source that lecturers can assign | Not built around a college's own tests |

The common gap in what these pages describe: none starts from the tests a college already holds and then shows whether its own remedial teaching worked. That is where this product should be strongest.

## 4. Architecture

- **App:** Next.js (App Router), strict TypeScript, Tailwind, Radix components. Pages are rendered on the server, so phones receive little JavaScript.
- **Engine:** a separate folder of pure functions. An automated check fails if it imports database or interface code.
- **Database access from the server only.** The browser never talks to the database. For every request, the server opens a transaction, switches to a restricted database role and sets the signed-in user's ID; row-level security then decides what is visible. This is also the only way to log *who viewed* marks reliably, because database triggers do not fire on reads.
- **Privileged access** is limited to a few named jobs: creating accounts, approving colleges, migrations and seeding. A test lists every place that uses it.
- **Recalculation** runs when marks are saved, and results are stored with the engine version. If it proves too slow for a full mock, it moves to a background job.
- **PDFs:** real web pages printed by Chromium, because it shapes Kannada conjuncts correctly. Proven early in Phase 1 with one sample page, not left to Phase 6.

| Need | Choice | Why |
|---|---|---|
| Database queries | Kysely, with SQL migration files | Typed, and row-level security stays in plain SQL that can be reviewed |
| Charts | Recharts | Handles shaded ranges. The syllabus map is custom SVG; heatmaps are real tables, so they work with a keyboard |
| Translation | next-intl | Works with server rendering |
| Excel | ExcelJS, server-side with size limits | The npm copy of the main alternative (SheetJS) is an old release. ExcelJS is itself slow-moving, so it sits behind one small module |
| Fonts | Anek Latin and Anek Kannada, self-hosted | No request to a third party |

## 5. Data model

Every college-owned table has `college_id`. Links between tables include it as well, so a row in one college **cannot** point to a row in another, even if the code has a bug.

**Shared, read-only to colleges**
- `exams`, `exam_patterns` (versioned by year, with source and `verified`), `exam_pattern_sections`, `merit_formulas`
- `subjects`, `units`, `chapters`, `topics`, `chapter_exam_map`, `chapter_prerequisites`
- `chapter_weightages`, `score_rank_reference` (both with source and `verified`)

**Accounts and setup**
- `colleges` (pending, approved, rejected, suspended), `college_branding`, `college_settings` (thresholds, half-life, k), `college_weightages`, `college_rank_references`
- `platform_owners`: separate from college users, with no access to marks tables
- `members` (one per login), `member_roles` (one person can be both lecturer and mentor)
- `academic_years`, `sections`, `students`, `enrolments`
- `teaching_assignments` (lecturer, subject, section), `mentor_assignments`, `guardian_links`
- `student_targets` (exam, year, primary or secondary, override note), `goals`, `consents`

**Tests**
- `tests`, `test_sections`, `test_questions` (chapter, topic, difficulty, skill), `test_templates`, `import_mappings`
- `answer_keys` (versioned; several correct options; dropped-question rule)
- `test_entries`: one per student and test, with status present, absent or not entered
- `subject_marks` (level 1), `chapter_marks` (level 2), `response_sheets` (level 3)
- `error_reasons`

**Calculated**
- `test_results`, `chapter_mastery`, `predictions` (kept as history), `support_flags`
- `cohort_stats`: class averages stored separately, so a student can see the average without permission to read classmates' marks

**Closing the loop**
- `interventions`, `intervention_students`, `study_plans`, `study_plan_items`, `mistake_reviews`
- `mentor_notes`, `calendar_events`, `parent_messages`, `actual_results`, `dashboards`
- `online_attempts`, `attempt_events`, `audit_log` (add-only)

**Why `response_sheets` holds a whole answer sheet per row.** One row per answer would be 21,600 rows for a single 120-student mock. One row per student, test and subject is 480. It keeps the free database usable for longer, and splitting by subject lets a lecturer read only their own subject.

### Who can read what

| Data | Student | Parent | Lecturer | Mentor | Admin, principal | Platform owner |
|---|---|---|---|---|---|---|
| Marks and answers | Own | Child, summary | Own subject and sections | Assigned students | College | None |
| Support flags | None | None | Own subject and sections | Assigned students | College | None |
| Mentor notes | Only if shared | Only if shared | None | Assigned students | College | None |
| Class averages | Own section | Own child's section | Own sections | Assigned students' sections | College | None |
| Setup | Name and logo | Name and logo | Read | Read | Admin edits | Status and counts |

Suspending a college is checked inside the database rules, so a session that is already open stops working too.

## 6. Screens

| Phase | Screens |
|---|---|
| 1 | Design page · register college · verify email · waiting page · owner approvals · sign in (general and `/c/name`) · password reset · setup guide · college settings and logo · years, sections, subjects · staff · students and parents, with import · exam rules · syllabus and weightage import |
| 2 | "How is this calculated?" page (the engine has no other screen) |
| 3 | Test list · test builder and tagging · answer key · marks grid · import and mapping · corrections and history |
| 4 | Student profile with syllabus map and simulator · chapter detail · student home · test report |
| 5 | Lecturer home, heatmap, item analysis, reteach list and groups · principal home · section comparison · support list · dashboards · prediction accuracy |
| 6 | Interventions · study plan · mistake notebook · goals · calendar · parent home · report cards · message review · optional AI summary |
| 7 | Test instructions · test room · submission · time analysis |
| 8 | Audit log · data export and deletion |

A menu entry appears only when its screen works, so there are no "coming soon" links between phases.

## 7. Checks for each phase

- **Phase 1:** a permission test for every table and role, across two colleges. It reads the table list from the database, so a new table without a rule fails the build.
- **Phase 2:** the 8 required cases, plus random-input checks, such as "a score never falls outside the possible range". The demo-student generator knows each student's intended pattern but the engine does not; the summary will list every pattern missed.
- **Phase 3:** a timed 60-student entry in a real browser; smooth scrolling with 120 students; an import with a bad row saves nothing.
- **Phases 4–7:** main flows at 360 px and laptop width, in light and dark themes, with accessibility checks.
- **Phase 8:** a real restore from backup, not only a written procedure.

The arithmetic of required cases 1–6 is confirmed by a quick calculation: 440, 125, 74.44%, 52.3%, 1.6 and 30,370. The engine must still reproduce them in Phase 2. Cases 7 and 8 concern behaviour and are tested in Phases 2 and 1.

## 8. Risks

| Risk | What we do |
|---|---|
| **Lecturers do not enter data** | Phase 3 gets the most usability work. Totals alone are always accepted. Real lecturers should try it before Phase 4. |
| **Tagging questions takes too long** | Bulk tagging, templates and reusable papers. Chapter is the only tag needed for useful results. |
| **One college sees another's data** | Database rules, links that include the college, and automatic tests |
| **Predictions are trusted too much** | Ranges, coverage, "not enough data", and a record of past accuracy. College tests may be harder or easier than the real exam, so early ranges will be wide. |
| **Exam rules change mid-build** | Rules are data with a year. The NEET 2027 and KCET 2027 bulletins are still awaited. |
| **No verified chapter weightages** | Equal spread, labelled. "What to study next" is noticeably less useful until lecturers load real figures. |
| **Free tiers run out** | See section 9 |
| **Children's data law** | Main duties are reported to apply from about 13 May 2027. Schools have a limited exemption for educational tracking; whether it covers a PU college and a supplier like us needs a legal adviser. |
| **Supabase's login service cannot run in my build environment** (its download is blocked) | Database rules are tested here on plain PostgreSQL. Login sits behind one small module, and real Supabase login must be tested on your computer or a hosted project before Phase 1 is called done. |
| **Kannada quality** | Reviewed by a Kannada-speaking teacher before parents see it |
| **Shared phones and weak passwords** | Changed at first sign-in, limited attempts, reset by the college |

## 9. Hosting and cost

- **Supabase free:** 500 MB database, two active projects, and a project pauses after a week without activity. Your account already has two active projects, so a free project for Abhyasa needs one of them paused, or a paid plan. I have not changed anything there. Nothing is needed until we deploy.
- **Email:** Supabase's built-in sender allows 2 emails an hour and is not meant for production. College registration needs a separate email provider.
- **Vercel free:** I believe it is limited to personal, non-commercial use. I could not confirm the exact wording, so it must be checked before the pilot.
- **For a real college:** about US$45 a month (Supabase Pro $25, Vercel Pro $20 for one developer), before tax, email and extra usage. I recommend this before real student data goes in, partly for backups and because a paid project does not pause.

Sources: [Supabase pricing](https://supabase.com/pricing), [project pausing](https://supabase.com/docs/guides/platform/free-project-pausing), [email limits](https://supabase.com/docs/guides/auth/rate-limits), [Vercel pricing](https://vercel.com/pricing).

## 10. Exam rules

Findings and sources are in [`docs/EXAM_RULES.md`](EXAM_RULES.md).
