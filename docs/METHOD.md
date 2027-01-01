# How numbers are calculated

The app shows the same rules in plain words at `/method`. Code: `src/engine/`. Tests: `tests/engine.test.ts`.

| Number | Formula |
|---|---|
| Score | Sum over questions: + marks if correct, − penalty if wrong, 0 if blank. Dropped questions give full marks to all. |
| Accuracy | correct ÷ attempted |
| Averages | Students present only. Absent and missing are left out |
| Mastery | (weighted correct + k × subject accuracy) ÷ (weighted attempted + k) × 100, with k = 8, weights: easy 0.8, medium 1, hard 1.2, halved every 60 days. Fewer than 5 attempts: "Not enough data" |
| Bands | Strong ≥ 75, Steady ≥ 55, Needs work ≥ 40, Weak below (standard rules; an admin can change them on an optional page) |
| Expected marks per question | attempt rate × (accuracy × marks − (1 − accuracy) × penalty) |
| Possible gain | expected questions × (marks per question at target accuracy − now), target 75%; 50% as a first step where the basics come first; 90% on the Top marks path |
| Path | per subject and overall. Basics first: low end of board theory range below the pass mark (and middle under 1.35 × it), or under 30% of marks expected. Top marks: ≥ 70% expected. Otherwise Building up. Before a prediction: average of the latest 2 to 5 tests with the same lines. The lines are the app's own, not official |
| Topics to work on | latest 10 questions per topic, at least 2 seen, under 75% right (90% on Top marks); marks missed = wrong and blank marks + negatives |
| Predicted range | Chapter estimate combined with full mocks, which count n ÷ (n + 2); aims to contain the real score 8 times in 10. None below 3 tests or 40% of the syllabus |
| KCET merit | 50% KCET + 50% board, in Physics, Chemistry and Mathematics |
| Rank | Interpolation on a log scale between known points of a past year; none outside them |
| Effect of extra help | Group's change − change of students with similar starting scores. Under 5 points: no clear effect |

Chapter marks without question counts are converted at the exam's marks per question (3 for the board). This is an approximation.
