# Spec 028: The consultant report, automated

> Status: **Approved** by the founder on 2026-11-15 ("Spec disetujui";
> [decision](../../docs/DECISION_LOG.md#2026-11-15--spec-028-approved-writer-tests-and-the-findings-sheet)).
> Written by the orchestrator on 2026-11-14 at the founder's request ("Saya
> mau semuanya otomatis, tapi untuk beberapa customer pertama saya akan
> review ketat hasilnya"). Updated 2026-11-15 with experiment results, at the
> founder's request, before merge. The founder approved the direction and
> made the decisions of 2026-11-15 below; he has not read this updated text
> itself. The judge model change (F-01) follows the condition he set on
> 2026-11-14 ("subject to F-06"), not a new decision of his. Open questions
> stay open, and the checker is not switched on for customers until F-06 is
> met.
> Owner: Orchestrator (report quality session)
> Updated: 2026-11-15
> Replaces, once approved and switched on: the ten-question, one-writer
> report of Specs 018 to 027 for new orders. Delivered reports are untouched.

Allowed statuses: **Draft**, **In review**, **Approved**, **Implementing**,
**Verified**, and **Superseded**.

## Required context

1. `AGENTS.md`.
2. `docs/DECISION_LOG.md`, entries 2026-11-11, 2026-11-14 and 2026-11-15.
3. `docs/content/report/acuan-bahasa/` (README, writer instructions, golden
   example).
4. `specs/027-report-depth-and-trust/SPEC.md` Part A (counting rules; they
   stay) and `specs/018-search-grounded-chatgpt-google-audit/` (how answers
   are collected, spend holds, failure states).
5. Code: `src/lib/checks/` (ChatGPT and Google checks), `src/lib/discovery/`,
   `src/lib/orders/runner.ts`, `cron.ts`, `store.ts`, `two-source.ts`,
   `src/lib/spending/`, `src/lib/audit/models.ts`, `answer-text.ts`,
   `other-names.ts`, `hedge.ts`, `src/lib/checks/named.ts`.

## Problem

Three experiments on 14 November 2026 produced reports the founder judged
sound in substance, comfortable to read and "more worth selling". Each was
made by a free agent session that decided what to ask and read, worked out
the findings, and handed a findings sheet to GLM 5.3 Flash, whose Indonesian
the founder prefers. That is a hand-run experiment, not a product:

- the collecting and analysing session is not repeatable and its cost was
  never measured;
- GLM changed facts (ten real errors in the third experiment before one
  repair pass), and the checker that caught them was right about only half
  of what it flagged and needed a human to decide;
- the product still runs the old report.

Tests on 14 and 15 November found the cause of the writer's errors. Almost
none were wrong numbers. They were summarising and judging sentences:
"AI" where only ChatGPT was meant, "pertanyaan" for a count of answers, a
judgement word made stronger, an added cause or comparison, a quote moved
to the wrong question or source. The findings sheet was almost all tables
with five bullets of judgement, so the writer had to invent the report's
conclusions. The analyst's job had never been given to any step. With a
findings sheet that carries the conclusions (D-05 to D-08), errors fell
from 9 to 24 per report to 3 to 6 (5 to 10 when two kinds of item are
counted the same way), and no number, unit, quote or source was
wrong.

## Desired outcome

An order produces, without anyone running a session by hand, a report as deep
and as readable as the three experiments, with every number and quote
traceable. Reports the founder sells personally wait for his approval
before they are sent; website orders are sent automatically.

## User and situation

The owner or marketing lead of a clinic, new to AI search, who paid for the
report. Second user: the founder, who reviews each report he sells
personally before the customer sees it.

## Scope

Seven Parts, built in the order under "Build order". One Part per pull
request.

## Non-scope

- Visual design of the report beyond a plain, readable document (after the
  language is settled, per the 2026-11-14 decision).
- The landing page and order flow copy, except where a requirement names it.
- A price change. Rp249.000 stays (founder, 2026-11-14).
- Businesses that are not clinics.
- Comparing a new audit with an earlier one.

## Requirements

### Part A: what is asked

- **A-01 Questions by intent.** The question set covers five categories:
  place, treatment, price, insurance and how to book, and questions that
  name the clinic. Named questions test what AI says about the clinic and
  are never counted in "named in X of Y".
- **A-02 One city.** The audit covers one city. The customer chooses it when
  ordering; for a single-location clinic it is that location's city.
- **A-03 Repeats.** Each unnamed question is asked three times of ChatGPT and
  three times of Google; named questions twice of ChatGPT and three times of
  Google. Every count in the report says what it counts (answers, not
  questions).
- **A-04 Size.** 30 questions: place 6, treatment 8, price 6, insurance and
  how to book 5, naming the clinic 5. With A-03 that is 85 ChatGPT answers
  and 90 Google pages, 175 saved answers. The reasoning, with the test on the
  first experiment's data, is in
  [`docs/content/report/jumlah-pertanyaan.md`](../../docs/content/report/jumlah-pertanyaan.md).
  The number is reviewed after the first 20 reports.
- **A-05 Questions come from the business.** Treatments, areas and insurers
  in the questions come from what the business offers and where it is, as
  read from its site and confirmed by the customer in the existing review
  step. Brand words stay out of unnamed questions (Spec 018 R-02).

### Part B: what is read

- **B-01 The clinic's own site,** each page fetched twice: as sent by the
  server, and as rendered. Pages: home, locations, each treatment, prices,
  insurance, doctors, about, promos, sitemap and robots.txt, up to a fixed
  cap.
- **B-02 Google Business Profiles** of the clinic's locations in the audit
  city, all of them up to a safety cap of 40, and of the nearest competitor
  AI names in each area asked.
- **B-03 Pages the answers cite,** the most cited first (cap), and a check
  whether the clinic's name is on each.
- **B-04 The competitors AI names most** (top five by count): their location,
  treatment, price and insurance pages, with and without rendering.
- **B-05 Search volumes** for the clinic's name, the top competitors' names,
  and the treatment and area terms, where the provider returns a figure. No
  figure, no row: the report never prints "tidak ada data".
- **B-06 Everything is saved** with its address, date and the text used, per
  order, and nothing else about a person.

### Part C: facts by code

- **C-01 Per-answer facts** use Spec 027 Part A's rules unchanged (named,
  recommended, cited, hedge, cleaned text, one business one name).
- **C-02 Every table the report may need is computed by code:** per question
  for both sources, per category, competitors, cited sites, search volumes,
  ratings by area, site versus AI.
- **C-03 Two registers.** `angka-sah`: every number the report may state,
  with what it counts and its scope, including counts written as words
  ("empat cara") and counts of rows. `kutipan-sah`: every quotable text,
  exact, with its origin. A number or quote not in a register may not appear
  in the report.
- **C-04 The unit travels with the number** (added 2026-11-15). Every
  `angka-sah` row the analyst may use carries what it counts and its source,
  written so it can be copied as is: "ChatGPT: 1 dari 9 jawaban", not "1 dari
  9". Every `kutipan-sah` entry carries its question and its source.

### Part D: the analyst

- **D-01 One analyst step** reads the facts, tables and saved pages and
  writes the findings sheet: main message; each finding as seen, judgement
  with its evidence (including what weakens it), and what it means; who is
  named instead and what they do differently; what AI says about the clinic
  against its site; three jobs in order with who does them, how long and how
  to check; what not to do yet; method and limits. (Amended 2026-11-15: the
  sheet takes the form of D-05.)
- **D-02 The analyst may ask once for more reading:** up to a fixed number of
  extra pages or profiles, which code fetches, before it finishes. This
  keeps the experiments' freedom to dig, with a bound.
- **D-03 The analyst writes no numbers of its own.** It cites register rows.
  A number it needs that is missing is requested from code, not written.
- **D-04 Judgement rules** as Spec 027 Part B: a cause is a judgement that
  names its evidence; no promised result, date or ranking; no medical claim;
  health advertising rules respected; legal or policy risks are flagged for
  the owner to decide, never ruled on.
- **D-05 The findings sheet's form** (added 2026-11-15). In this order:
  notes for the writer (D-08); main message; the clinic checked; method and
  limits; results per category and per question, with the unit in every
  cell; the findings (D-06); competitors and who leads where, written out
  in sentences; what ChatGPT and Google say when the clinic is named,
  against its site; three jobs, with the reason for their order, who does
  each and how to check it; what not to do yet; closing. The test clinic's
  sheet in this form was about 12,600 words.
- **D-06 The analyst writes the conclusions** (added 2026-11-15). Each
  finding has four parts: what we saw; our judgement, with its evidence and
  what weakens it; what it means for the clinic; and summary sentences the
  writer may use as they stand. The writer is never left to conclude.
- **D-07 Sources named, never "AI"** (added 2026-11-15). Every number in the
  sheet carries its source and unit (C-04). "AI" is never used for a result;
  the sheet names ChatGPT, Google AI Overview or both. Every quote carries
  its question and source.
- **D-08 Notes for the writer in one block** (added 2026-11-15) at the top
  of the sheet, marked as not for the report. Nothing from it may reach the
  report (checked by F-03). In the tests such notes leaked ("Lembar ini …").

Not yet tested: the analyst as an automated step. The 15 November sheet was
written by a worker session from the old sheet and the saved evidence, not
from raw evidence by a fixed step. AC-1 is the gate.

### Part E: the writer

- **E-01 GLM 5.3 Flash at medium effort** (amended 2026-11-15) writes the
  report from the findings sheet with
  `docs/content/report/acuan-bahasa/instruksi-penulis.md` version 3 (PR
  #235) and the golden example. Code never edits its prose. Chosen on the
  founder's blind readings: three times on the old method, then again on the
  new one, where he ranked a Flash report clearly first.
- **E-02 Fallback writer:** Claude Sonnet 5.5, same input, only when E-01
  fails Part F after one repair. Flagged 2026-11-15: not yet tested on the
  new findings sheet or instructions version 3.
- **E-03 The writer assembles; it does not conclude** (added 2026-11-15).
  It takes conclusions, judgements and summary sentences from the sheet. It
  adds no cause, comparison or judgement, does not make a judgement word
  stronger, and does not move a quote to another question or source.

What the writer tests showed (same clinic, same input, blind reading by the
founder; one clinic only, a second is not yet tested). Errors are factual
errors per report, two reports each:

| Writer, effort        |                                Old sheet | New sheet | Language (founder)                    |
| --------------------- | ---------------------------------------: | --------: | ------------------------------------- |
| GLM 5.3 Flash, medium |                                 22 and 9 |   6 and 3 | Liked best; a new report ranked first |
| GLM 5.3 Flash, high   |                                24 and 14 |         – | No better; it did not reason more     |
| GLM 5.3, medium       | 15 and 13 (25 for one, strictest grader) |   5 and 5 | A close second                        |
| GPT 6.1 Terra, medium |                                  0 and 0 |         – | Below the founder's threshold         |
| GPT 6 Luna, medium    |                                 2 and 11 |         – | One passed, one failed                |

Counting two kinds of item the same way in every report, the new-sheet
figures are 8 and 10 (Flash) and 5 and 6 (GLM 5.3); the same grader gave an
old report 25. GPT 6.1 Terra was accurate but is not a fallback, because its
language failed. The founder's previous favourite, written by the old method, now
fails his threshold.

Side effects of the new method, which the founder accepted as the right
direction with wording to be improved later: 57 to 68% of report sentences
are copied or nearly copied from the sheet (16 to 18% before); reports are
8,200 to 10,100 words (about 6,000 before); 14 of the 19 remaining errors
copied judgement sentences from the golden example; and notes meant for the
writer leaked into reports. The golden example is being cleaned, the notes
separated in the sheet (D-08) and two instruction rules added.

### Part F: the checker

- **F-01 Numbers:** each number, and each "X dari Y" with what it counts and
  its scope, matches one `angka-sah` row. Code decides what it can; a judge
  model (Claude Opus 5.5 at medium effort; changed 2026-11-15 from Sonnet
  5.5) decides the rest and returns the row it matched or "none". Reason:
  with Sonnet 5.5, two known errors were missed and two runs disagreed on 5
  and 17 items. Opus 5.5, frozen and then scored, caught every known error
  on two held-out reports in both runs.
- **F-02 Quotes:** each quoted text equals a `kutipan-sah` entry, or is
  plainly not a quotation.
- **F-03 Content:** the items the writer instructions require are present;
  no tool name, no "analis", no evidence file name; observed and judgement
  are kept apart; nothing from the sheet's notes for the writer (D-08;
  added 2026-11-15).
- **F-04 Sense:** a pass for sentences that contradict themselves or name
  the wrong source (the third experiment let through "Di Google, …, ChatGPT
  menyebut …").
- **F-05 One repair, by the writer,** of the failed parts only. A repair
  must keep a true detail by using the register, not by making the sentence
  vaguer.
- **F-06 Proven before use.** The checker is frozen, then scored on reports
  it was never tuned on, with known errors: it must catch all of them, and
  two runs must agree. Its false-alarm rate is reported. It is not switched
  on for customers until the founder accepts those numbers.
  **Not yet met** (2026-11-15). With the Opus 5.5 judge it caught every
  known error on two held-out reports in both runs. Items decided by code
  were identical across runs; items decided by the judge differed by 1 and
  by 4, so the two runs do not fully agree. It flags 30 to 50 items per GLM
  report, mostly false alarms (11 to 12 on a clean report). It checks
  numbers and quotes, not summarising sentences, so 8 to 15 errors per
  old-method report passed it. Some numbers are passed by code without the
  judge, to save cost. Improving it is under way.
- **F-07 Still failing after repair and fallback:** the report is held for
  the founder with the list of failures. It is never sent as is.
- **F-08 Fits the report's length** (added 2026-11-15). The checker's scope
  and its cost cap per round are set for reports of the length the writer
  now produces (8,000 to 10,000 words). A round stopped by its cap is a
  failure, not a pass. The frozen cap of USD 1.60 per round was too low for
  the longer reports and had to be raised to USD 2.40 in a copy.

An optional fact editor after the writer is an open question (Q-8), not a
requirement.

### Part G: review and delivery

- **G-01 Two journeys.** A website order runs automatically and is sent
  when it passes Part F; nothing on the website changes for manual review.
  A report the founder sells personally goes through a review gate: it is
  held, the founder gets a notice with the report, the checker's result and
  the cost, and he approves it or returns it with notes for one rewrite
  (founder decision 2026-11-14). The gate is chosen per order by the
  founder, not by the customer.
- **G-02 A flowing document.** The report is one readable web page and a PDF
  made from the same page. The 16:9 pages of Spec 024 are not used for these
  reports.
- **G-03 Evidence** stays available to the customer as today (the saved
  answers), without Nuave's tool names.

## Failure and recovery

A failed collection step follows Spec 018's states: retried, then the report
says what could not be checked. A failed analyst, writer or checker step
holds the report and tells the founder; the customer hears through the
existing support path. No report is sent that failed Part F.

## Evidence, data, privacy, and cost

- Public business information only; no phone numbers of individuals; saved
  per order with the existing retention.
- Measured cost per report, in USD. Collecting: 0.51 to 0.61 (14
  November). Writing (15 November): GLM 5.3 Flash about 0.002; GLM 5.3
  about 0.016 to 0.023, with a provider discount that may end; GPT 6.1 Terra
  about 0.05; GPT 6 Luna about 0.006. Checker with the Opus 5.5 judge: about
  1 per round on 6,000-word reports and 1.37 to 1.82 on the longer new
  reports. Not measured: the analyst, which was a worker session.
- The checker is now the largest measured cost. Two rounds per report (a
  check and a check after repair) come to roughly USD 2 to 3.6, which
  presses on the target of at most USD 3 a report before the analyst is
  counted. Hard limit USD 5 (decision 2026-11-11), unchanged. Each step
  reserves its spend first; a model without a price row stops the step.
- Time: collecting, analysing, writing and checking will take longer than
  the current promise. See Q-6.

## Acceptance criteria

- **AC-1 Depth.** For two clinics with saved experiment evidence, the
  automated analyst's findings sheet is read by the founder beside the free
  session's, without labels. He judges it no worse. Not yet tested
  (2026-11-15): no sheet has yet been written by an automated analyst.
- **AC-2 Language.** The founder reads the automated report for a clinic he
  has not seen before and judges it sendable with only minor word edits.
  Partly evidenced (2026-11-15): he judged a new-method report clearly best
  and the direction right, with wording to be improved later. That was on a
  chain he had already read, so AC-2 as written is not yet met.
- **AC-3 Fidelity.** On that report, after Part F, a manual check of every
  number and quote against the evidence finds none wrong.
- **AC-4 Checker.** F-06 holds on at least two held-out reports.
- **AC-5 A single-location clinic** passes AC-2 and AC-3. Not yet tested.
- **AC-6 Cost and time** per report are recorded for at least three runs and
  are within the limit.
- **AC-7** `npm run verify` passes on each Part's head; old reports render as
  before.

## Build order

1. Part F, the checker, with Part C's two registers. It can be built and
   scored now on the saved experiments.
2. Part C, facts and tables by code.
3. Parts A and B, collection.
4. Part D, the analyst. AC-1 is the gate.
5. Part E with the repair loop.
6. Part G, review gate and document delivery.
7. Switch on for new orders behind a setting, with the gate on.

## Decisions the founder made (2026-11-14)

- **Number of questions (was Q-1).** 30, as A-04.
- **Customer review of the questions (was Q-2).** The customer may look at
  the questions before the audit, grouped by category, to know what will
  happen. The step is built for scanning, with one button to go on, not for
  approving each question.
- **Chains (was Q-3).** Every branch in the audit city has its Google
  profile read. A safety cap of 40 profiles bounds the cost; above it, the
  branches with the most reviews are read first and the report says so.
- **Judge model (part of Q-4).** Claude Sonnet 5.5 at medium effort, subject
  to F-06. (2026-11-15: replaced by Claude Opus 5.5 at medium effort, see
  F-01, because Sonnet 5.5 missed known errors and its runs disagreed.)
- **Price (was Q-5).** Rp249.000 stays.
- **The ten-question report (was Q-7).** Retired when this is switched on,
  replaced by more questions asked several times. Delivered reports stay
  readable. The landing page and order flow lines that say "10 pertanyaan"
  change in the same step.

## Decisions the founder made (2026-11-15)

- **The spec is approved in direction** ("Spec disetujui").
- **Update before merge.** The spec is updated with the test results before
  it is merged.
- **The golden example may be changed for accuracy.** Judgement sentences
  the writer copied from it are removed or corrected.
- **Main writer:** GLM 5.3 Flash at medium effort (E-01).
- **A findings sheet that carries the conclusions is the right direction**
  (D-05 to D-08). Minor wording is improved later.

## Open questions

- **Q-4 Analyst model.** Claude Opus 5.5 (USD 4 and 20 per million tokens in
  and out), Claude Sonnet 5.5 (USD 2 and 10), or, added 2026-11-15, GPT 6.1
  Terra, which made no factual errors as a writer. Decided at AC-1 by the
  founder's blind reading and the measured cost of each.
- **Q-6 Delivery promise.** The website promise is for the automatic run
  only (see G-01). The founder asked whether 30 or even 15 minutes holds.
  Not known: the automated run has never been timed. Measured so far (14
  November): GLM
  takes about three and a half to four and a half minutes to write and
  nearly two to repair, and a checker round took about two and a half
  minutes with a small judge. Fifteen minutes is therefore unlikely; thirty
  is the target. The promise is set after three automated runs are timed.
  On 15 November writing took 70 to 250 seconds; the whole run has still not
  been timed.
- **Q-8 A fact editor** (added 2026-11-15). An optional pass after the
  writer in which an accurate model corrects only the sentences that are
  wrong and leaves the rest. Not tested; not a requirement.
- **Q-9 Report length** (added 2026-11-15). Reports are now 8,000 to 10,000
  words, largely copied from the sheet. Whether the sheet's summary
  sentences should become points, so that the writer writes more itself, is
  deferred by the founder.

## Verification record

Added as `VERIFICATION.md` when a Part is verified.
