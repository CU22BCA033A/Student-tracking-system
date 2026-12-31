# BUILD PROMPT: Student performance and exam-readiness platform for Karnataka PU colleges

Before anything else, save this entire message, unchanged, as `docs/SPEC.md`. Create a short `CLAUDE.md` that points to it, lists the project commands, and repeats the "Rules you must not break" section. Re-read `docs/SPEC.md` at the start of every phase.

## My details (I will edit these)

- Working product name: Abhyasa (easy to rename from one config file)
- Platform owner (approves new colleges): [YOUR NAME AND EMAIL]
- First college to use it: [COLLEGE NAME], about [NUMBER] students in I PUC and II PUC
- Its sections: [for example PCMB-A, PCMB-B, PCMCs-A]
- How tests are held today: [paper with manual marks / OMR with software export / online]
- Budget: free tiers while we pilot

If any of these are still blank, use sensible demo values and continue. Do not stop to ask.

## 1. What we are building and why

A web app that many Pre-University science colleges can use. Each college has its own account, its own logo and name on screen, and its own completely separate data (section 2A). Each college has two streams to begin with:

- **PCMB**: Physics, Chemistry, Mathematics, Biology
- **PCMCs**: Physics, Chemistry, Mathematics, Computer Science

Students prepare for the II PUC board exam and also for one or more of NEET UG, JEE Main and KCET. Each test the college holds goes into the app. The app must then answer these questions:

1. Which subjects, chapters and topics is this student weak in, and why are they losing marks there?
2. If the exam were held now, what would this student probably score in the exam they are preparing for?
3. What should they study next to gain the most marks?
4. Did the help we gave them work?

The fourth question matters most. Many products stop at charts. This one must close the loop: **test → diagnosis → action → retest → proof of improvement**.

Work as a team of five: a PU lecturer who has 20 minutes to enter marks, a principal who has 5 minutes to read a screen, a careful data analyst, a senior full-stack engineer, and a product designer with high standards. When they disagree, the lecturer's time wins, because no data entry means no analysis.

## 2. Users and what each one sees

| Role | Main question | Access |
|---|---|---|
| Platform owner | Which colleges are waiting for approval or need help? | College accounts and usage counts only, not student marks |
| Principal | Which sections, subjects and students need attention this week? | Whole college |
| Academic coordinator / admin | Is the data complete and is the setup correct? | Whole college plus settings |
| Lecturer | What must I reteach, and to whom? | Own subject in own sections |
| Class mentor | How are my students doing overall? | Assigned students, all subjects |
| Student | What do I do next? | Own data only |
| Parent | Is my child on track, and how can I help? | Own child, read-only, simple language |

"Whole college" always means the user's own college. Enforce this in the database with row-level security, not only in the interface. Write tests proving that one student, parent or unassigned lecturer cannot read another student's data, and that no user of one college can read or change anything belonging to another.

## 2A. College accounts and branding

**Creating an account**
- A public "Register your college" page collects: college name (English, and Kannada if they want it), short name, college code, town and district, logo, the principal's or coordinator's name, official email and phone, and a password.
- Verify the email. The account then waits as "Pending" until the platform owner approves it, so that nobody can register in the name of a college they do not represent. Show a clear waiting page and send an email on approval or rejection.
- The person who registered becomes the first college admin. A setup guide then takes them through: check logo and name → academic year → sections → subjects → staff → students → first test. They can leave and continue later.
- Only colleges register publicly. The college admin invites staff and adds students and parents, one by one or by Excel import. Students and parents never register themselves.
- The platform owner can approve, reject, suspend and restore colleges. A suspended college cannot sign in, but its data is kept.

**College logo and name on the website**
- After sign-in, the college's logo and full name always appear at the **top left** of every page, for every role. On phones, show the logo with the short name in the top bar.
- Show the product name only in small text in the footer, so the site feels like the college's own.
- Also put the logo and name on report cards, PDF and Excel exports, parent messages, printed pages, the online test room and the browser tab title.
- Give each college its own sign-in link, such as `/c/college-short-name`, that shows its logo and name before sign-in. The general sign-in page also works and takes each user to the right college.
- Accept PNG, JPG or WebP up to 2 MB, with crop and live preview. Check the real file type and create the sizes needed. Handle wide, tall and transparent logos without stretching, in light and dark themes. If there is no logo, show a neat badge with the college's initials.
- The college admin can change the logo and name in Settings, and the change appears everywhere at once. Record name changes in the audit log.
- Let a college choose one accent colour from a tested set, for the header only. Chart, subject and mastery colours stay the same for every college so that their meaning never changes.

**Keeping colleges separate**
- Every college-owned table has a `college_id`, protected by row-level security. Take the college from the signed-in user on the server, never from the web address or a value sent by the browser.
- Apply the same separation to files, exports, search, caches and background jobs.
- Exam rules and the standard syllabus are shared and read-only. Each college can keep its own weightages, thresholds and templates on top of them.
- Never compare or reveal one college's results to another.

## 3. Exam rules (store as versioned data, never hard-code)

Create an `exam_patterns` table with exam, year, sections, question counts, marking rules, duration, mode, source URL and a `verified` flag. Seed it with the values below. Then check each one against the official site (nta.ac.in, jeemain.nta.nic.in, neet.nta.nic.in, cetonline.karnataka.gov.in, kseab.karnataka.gov.in) and record what you found in `docs/EXAM_RULES.md`. If you cannot reach an official source, leave `verified = false` and show that in the admin screen.

**NEET UG 2027** (announced as computer-based from 2027; check the bulletin when it is published)
- 180 compulsory single-correct MCQs: Physics 45, Chemistry 45, Biology 90 (Botany 45, Zoology 45)
- 720 marks, +4 correct, −1 wrong, 0 blank; 180 minutes expected

**JEE Main 2027 Paper 1** (computer-based)
- 75 compulsory questions: 25 each in Mathematics, Physics, Chemistry, with 20 MCQs and 5 numerical in each
- 300 marks, 180 minutes, +4 correct, 0 blank
- −1 for wrong answers in **both** MCQ and numerical questions. Some websites still say numerical questions carry no negative marking, so confirm in the NTA bulletin.
- The result is a percentile normalised by shift, not raw marks

**KCET 2027** (paper and OMR)
- Physics, Chemistry, Mathematics, Biology: 60 MCQs each, 1 mark each, 80 minutes each, no negative marking
- Engineering merit = 50% KCET PCM percentage + 50% II PUC PCM percentage. II PUC marks therefore affect the KCET rank directly.
- Other courses use different subject combinations, so make the merit formula configurable per course group

**II PUC board (KSEAB)**
- Physics, Chemistry, Biology, Computer Science: 70 theory + 30 practical
- Mathematics and languages: 80 theory + 20 internal. Sources conflict on Mathematics, so confirm with the KSEAB blueprint.
- Pass rule reported for 2026: 30% in each subject and 33% aggregate (198 of 600). Confirm.

**Eligibility logic**
- PCMB students may target any combination of NEET, JEE Main, KCET and Board.
- PCMCs students may target JEE Main, KCET and Board. NEET needs Biology, so disable it for them and explain why. Allow an admin override with a written note, for a student who has taken Biology as an additional subject.
- Every student has one primary exam and optional secondary exams. Changing the target recalculates predictions, chapter priorities and dashboards.
- Keep the design open to adding JEE Advanced, COMEDK and others later as data, without code changes.

## 4. Getting data in (the feature that decides whether this succeeds)

Support three levels of detail. Accept whichever the lecturer has, and show honestly what each level can tell us.

| Level | What is entered | What it unlocks |
|---|---|---|
| 1. Totals | Marks per subject | Trends and rough prediction |
| 2. Chapter marks | Marks per chapter or question group | Weak chapters |
| 3. Responses | Each answer (A/B/C/D/blank) plus the answer key | Full diagnosis: accuracy, blanks, negative marks, topics |

- **Test builder:** name, date, exam pattern, sections, syllabus covered. Paste or upload the answer key. Tag every question with chapter, topic, difficulty (easy/medium/hard) and skill (recall/concept/application/calculation). Allow bulk tagging such as "Q1–15 = Electrostatics". Save tagged papers as reusable templates.
- **Marks grid:** behaves like a spreadsheet. Arrow keys, Enter to move down, paste from Excel, autosave, undo, "AB" for absent, instant validation against maximum marks.
- **Import:** CSV and Excel from OMR software or Google Sheets, with a column-mapping screen that remembers the last mapping. Show a preview listing every problem row before saving. Nothing saves partially.
- **Absent is not zero.** Exclude absences from averages and show them separately.
- **Corrections:** support a changed answer key, a dropped question (full marks to all, or removed), and more than one correct answer. Recalculate everything and write an audit log entry.
- **Error reasons:** after each test a student or lecturer can tag wrong answers as concept gap, careless, calculation, misread, guess or ran out of time. Keep it to one tap per question.

## 5. Syllabus data

Use a tree: subject → class (I or II PUC) → unit → chapter → topic, with a separate mapping of chapter to exam. Seed the chapters for Physics, Chemistry, Mathematics, Biology and Computer Science from the current PUC/NCERT syllabus. Write the list to `docs/SYLLABUS_REVIEW.md` so our lecturers can check it.

Each chapter needs an expected number of questions per exam. **Do not invent these numbers.** Give admins an import screen with a source field. Until real figures are loaded, spread questions equally across chapters and label the result "weightage not verified".

## 6. Analytics engine

Build it as pure, fully tested TypeScript functions with no database or interface code inside. Write a plain-language explanation of every formula in `docs/METHOD.md`, and put a "How is this calculated?" link beside every calculated number.

**6.1 Scoring.** Read rules from the exam pattern. Report marks, percentage, attempts, accuracy (correct ÷ attempted), marks lost to negatives, marks left in blanks, and rank and percentile within the section and the college.

**6.2 Chapter mastery (0–100).**
- Start from accuracy, weighted by difficulty and by recency (default half-life 60 days, configurable).
- Correct for small samples by pulling the estimate toward the student's own subject average: `(correct + k × subject_accuracy) ÷ (questions + k)`, with k = 8 by default.
- Show the evidence, for example "based on 23 questions in 4 tests", and a confidence of low, medium or high. Fewer than 5 questions means "not enough data", never "weak".
- Bands: Strong, Steady, Needs work, Weak, Not tested. Thresholds are configurable.

**6.3 Why marks are lost.** Classify the pattern for each weak chapter: concept gap (wrong on easy questions), application gap (fine on easy, wrong on hard), carelessness (inconsistent on easy questions in an otherwise strong chapter), over-guessing (many attempts, low accuracy, heavy negatives), under-attempting (good accuracy, many blanks), or forgetting (was strong, now falling). Show the evidence and present it as a likely cause that the lecturer can change.

**6.4 What to study next.** Rank chapters by expected marks to gain:
`expected questions × (target marks per question − current expected marks per question)`
where current expected marks per question = `attempt rate × (accuracy × marks for correct − (1 − accuracy) × penalty)`. Adjust for prerequisite chapters and days left to the exam. Show the top 5 with the reason in one sentence, for example: "Current Electricity: about 3 questions in NEET, your accuracy is 41%, possible gain about 5 marks."

**6.5 Predicted score.**
- Combine two estimates: a chapter-based estimate (sum of expected marks across the syllabus) and a mock-based estimate (recency-weighted full-length mocks). Give mocks more weight as their number grows.
- Always show a **range**, never a single number, for example "NEET 430–485, medium confidence". Widen the range when there are few tests, untested chapters or inconsistent scores.
- State how much of the syllabus has been tested. Below 40% coverage, or with fewer than 3 tests, show "Not enough data yet" and list exactly what is missing.
- KCET: predict KCET marks **and** board marks, then show the combined merit percentage. Assume a sensible student answers every question because there is no negative marking, and flag every blank left in a KCET-pattern test.
- JEE Main: predict raw marks first, then an approximate percentile range.
- Board: predict theory and practical/internal separately, and flag pass risk early.

**6.6 Rank estimate.** Use an admin-editable `score_rank_reference` table (exam, year, score, rank or percentile, source, verified). Never fill gaps from memory or guesswork. Interpolate on a log scale between known points, never extend beyond them, and show a range labelled "estimate based on [year] data". If no reference is loaded, show marks only.
- Seed NEET 2026 as `verified = false`, using reported counts of candidates at or above each score: 715 → 2; 700 → 19; 690 → 138; 650 → 1,492; 600 → 10,160; 500 → 90,780.
- Leave JEE Main and KCET empty with an import screen. The marks needed for one JEE percentile vary by shift, so always use a range there.

**6.7 Prove the predictions.** Let admins record actual NEET, JEE, KCET and board results. Show predicted against actual, average error, and how often the real score fell inside the range. Use this to adjust future ranges.

**6.8 Early warning.** Flag students for a sustained fall over 3 tests, a large gap to their target, repeated absence, pass risk in any board subject, or sudden change from their usual level. List the reasons with each flag. Flags are private to staff. Word them as "needs support", never "failure" or "poor student".

**Required test cases** (they must pass exactly)
1. NEET: 120 correct, 40 wrong, 20 blank → 440.
2. JEE Main: MCQ 30 correct, 15 wrong, 15 blank; numerical 6 correct, 4 wrong, 5 blank → 125.
3. KCET merit: 115 of 180 in KCET, 255 of 300 in board PCM → 74.44%.
4. Small sample: 2 of 5 correct, subject accuracy 60%, k = 8 → 52.3%, status "low confidence".
5. Expected marks: attempt rate 0.8, accuracy 0.6, +4/−1 → 1.6 per question.
6. Rank interpolation: NEET 550 with the seeded data → about 30,370 (within 1%).
7. An absent student does not change the class average.
8. A PCMCs student cannot select NEET without an override.

## 7. Screens

**Student profile (the most important screen; build it best)**
- Header: photo or initials, section, target exam, days left, predicted range against goal
- "Do this next": the top 3 actions
- Score trend with the predicted range as a shaded band and the class average as a quiet line; switch between overall, subject and exam
- **Syllabus map:** every chapter as a tile, sized by its weight in the target exam and coloured by mastery. Click a tile for topics, past questions, error reasons and trend. This is the signature visual of the product.
- Where marks were lost: wrong, blank, negative, by cause
- Subject balance, difficulty breakdown, strengths as well as weaknesses
- Timeline of tests, interventions and mentor notes
- "What if" simulator: move accuracy in a chapter and watch the predicted score change

**Lecturer:** chapter × student heatmap, item analysis for each question (percent correct, most-chosen wrong option, whether strong students beat weak students on it), a list of what to reteach, and automatic groups of students with the same weakness.

**Principal:** one page showing students on track, close and needing support for each exam; section comparison; subject trends; weakest chapters in the college; missing data. Compare sections by **improvement** as well as average, because intakes differ. Do not rank lecturers.

**Parent:** a simple summary in **Kannada or English**: how the child is doing, what is improving, what needs work, how to help, and the next test date. No jargon.

**Test report:** ready as soon as marks are saved. Distribution, averages, toppers for staff only, hardest questions, and suspected wrong answer keys (questions where most strong students chose the same "wrong" option).

**Custom dashboards:** users add, remove, drag and resize widgets, choose subject, chapter, section, date range and exam, and save named views. Ship a good default for each role so nobody has to customise anything.

**Compare:** student with own past, student with section average, section with section. Never show one student another student's name and marks.

## 8. Closing the loop

- **Interventions:** a lecturer selects students and a chapter, picks an action (remedial class, practice set, one-to-one, mentor meeting), an owner, a due date and a retest. After the retest, show before and after for the group.
- **Weekly study plan** for each student, built from section 6.4: weak chapters, spaced revision of strong ones, realistic daily hours, editable by the mentor.
- **Mistake notebook:** every wrong question collected by chapter, with "try again" reminders after 3, 7 and 21 days.
- **Goals:** target score, and marks needed per subject to reach it.
- **Calendar:** tests, syllabus coverage and exam countdowns.
- **Reports:** clean A4 PDF report cards for one student or a whole section, in Kannada and English, plus Excel export.
- **Messages:** prepare parent messages for a staff member to review and send. Never send automatically.
- **Online test room:** timed tests with a question palette, mark for review, autosave, and recovery after a lost connection. NEET and JEE are computer-based, so students need the practice. It also records time per question, which adds "too fast and wrong", "slow but correct" and "time spent on blanks" to the analysis.
- **Optional AI summary**, off by default: turns figures already calculated by the engine into a short paragraph. It must not calculate or invent numbers, and no student names or contact details may be sent to the AI service.

**Not in scope:** fees, payroll, hostel, transport, library, live video classes.

## 9. Design direction

It should feel like a precise academic instrument: calm, confident and fast. Avoid the generic look of purple gradients, glass cards, giant rounded boxes, emoji icons and rows of identical stat cards.

- **Type:** Anek Latin with Anek Kannada, so both scripts match. Use tabular numerals for all marks. Check that Kannada conjuncts render correctly on screen and in PDFs.
- **Colour:** warm off-white background, near-black ink text, deep teal as the main colour, marigold used only for "act on this". Give each subject one fixed colour everywhere. For mastery use a scale that colour-blind people can read, and always pair colour with a label or icon. Provide light and dark themes from one set of tokens.
- **Layout:** the main answer at the top in words, then the chart that proves it, then the detail. Write chart titles as findings ("Chemistry is up 11 marks since August"), generated from data.
- **Charts:** direct labels where possible, honest axes, useful tooltips, a table view for every chart, no 3D, no pie charts with many slices.
- **Motion:** short and purposeful, about 150–250 ms, and respect reduced-motion settings.
- **States:** design the empty, loading, error and "not enough data" states properly.
- **Devices:** students and parents use phones (design from 360 px wide), staff mostly use laptops. The marks grid must work well on a laptop.
- **Accessibility:** WCAG 2.2 AA, full keyboard use, visible focus.
- **Speed:** main pages usable within 2 seconds on an average phone on 4G. The marks grid must stay smooth with 120 students.

Before building screens, create a `/design` page showing colours, type, components and charts, take screenshots, critique them yourself, and improve them.

## 10. Technology

- Next.js (App Router) with strict TypeScript, Tailwind CSS and accessible components (shadcn/ui or Radix), restyled to our design
- PostgreSQL on Supabase with authentication, row-level security and migrations in the repository
- One charting library throughout, plus custom SVG for the syllabus map
- Zod validation on every input, Vitest for the engine, Playwright for main flows
- Deployable to Vercel. Check current free-tier limits and terms, and write them in `docs/DEPLOY.md` with the likely cost for a real college.
- Use current stable versions and check their documentation instead of relying on memory

If you strongly prefer something different, explain why in the plan before using it.

## 11. Privacy and safety

Most users are under 18, so treat this as children's data under India's DPDP Act 2023 and DPDP Rules 2025.
- Collect the minimum. Do not collect Aadhaar, caste, religion or health details. If reservation category is ever needed for rank estimates, make it optional and restricted.
- Record parent consent, purpose and date. Support export, correction and deletion.
- Use data only for education. No advertising and no third-party trackers.
- Only colleges can register publicly, and the platform owner approves them. Staff, student and parent accounts are created by their college. Hash passwords through the auth provider, rate-limit sign-in and time out staff sessions.
- Keep an audit log of who viewed, changed and exported marks.
- Never commit secrets. Provide `.env.example`.
- Add `docs/PRIVACY.md` listing what the college should confirm with a legal adviser.

## 12. Demo data

Create a seed script with a clearly labelled main demo college: 120 fictional students in both streams, 5 subjects, and 14 tests over 8 months (chapter tests, part tests, full mocks and board-pattern tests). Give students believable patterns, including steady improver, careless but strong, over-guesser, falling after a good start, strong in Biology but weak in Physics, frequently absent, and a new student with little data. The analysis must find these patterns. Check that it does, and report any it misses.

Add a second, smaller demo college with a different invented name and logo, 20 students and 3 tests, to prove that branding and data stay separate.

Provide a demo login for each role in both colleges, plus the platform owner, in the local environment only, and a single command to remove all demo data.

## 13. Order of work

Finish each phase, run the tests, look at the screens in a real browser at phone and laptop size, fix what you find, commit, and then give me a short summary: what works, what does not, and what I should click to try it. **Stop after each phase and wait for me to say "continue".**

- **Phase 0. Plan:** study how existing tools handle test analysis (for example Embibe, Aakash CBT, Allen, and the free SATHEE platform from IIT Kanpur). Take ideas, not designs or text. Write `docs/PLAN.md` with the data model, screen list, risks and any disagreement with this spec. No app code yet.
- **Phase 1. Foundation:** design system page, database, college registration and approval, logo and name branding, roles, row-level security, sign-in, syllabus and exam data.
- **Phase 2. Engine:** all of section 6 with the required test cases, plus demo data.
- **Phase 3. Data entry:** test builder, marks grid, import, corrections.
- **Phase 4. Student profile and test report.** *After this phase the product is already useful.*
- **Phase 5. Lecturer and principal screens,** custom dashboards, early warning.
- **Phase 6. Closing the loop:** interventions, study plan, mistake notebook, goals, parent view, PDF reports, Kannada.
- **Phase 7. Online test room.**
- **Phase 8. Hardening:** security review, accessibility, speed, backup and restore, deployment guide, and a two-page user guide for lecturers.

## 14. Rules you must not break

1. Never invent exam rules, chapter weightages, cut-offs or rank data. Mark unknowns as unverified and show that in the app.
2. Never present a prediction as a certainty or a guarantee. Always show a range, the confidence and the evidence.
3. Never show a calculated number that cannot be explained in one plain sentence.
4. Never treat missing data or absence as zero.
5. Never leave fake buttons, placeholder pages or "coming soon" links. If it is visible, it works.
6. Never say something is done without running it. If a test fails or a feature is incomplete, tell me plainly.
7. Never shame a student in wording, colour or ranking.
8. Never let one college see another college's data.

## 15. How I will judge it

- A new college can register, and once approved, see its own logo and name on every page and finish basic setup in under 30 minutes.
- A lecturer can enter a 60-student test in under 10 minutes without training.
- A principal can name the 10 students who most need help within 30 seconds of signing in.
- A student can say what to study tonight, and why, within 10 seconds.
- Every prediction shows its range and its reason.
- After a remedial class, we can see whether it worked.

Start with Phase 0 now.
