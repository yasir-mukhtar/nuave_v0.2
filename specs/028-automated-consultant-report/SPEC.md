# Spec 028: The consultant report, automated

> Status: **In review**. Written by the orchestrator on 2026-11-14 at the
> founder's request ("Saya mau semuanya otomatis, tapi untuk beberapa customer
> pertama saya akan review ketat hasilnya"). Not approved; nothing here is
> built until Yasir approves it and answers the open questions.
> Owner: Orchestrator (report quality session)
> Updated: 2026-11-14
> Replaces, once approved and switched on: the ten-question, one-writer
> report of Specs 018 to 027 for new orders. Delivered reports are untouched.

Allowed statuses: **Draft**, **In review**, **Approved**, **Implementing**,
**Verified**, and **Superseded**.

## Required context

1. `AGENTS.md`.
2. `docs/DECISION_LOG.md`, entries 2026-11-11 and 2026-11-14.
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

### Part D: the analyst

- **D-01 One analyst step** reads the facts, tables and saved pages and
  writes the findings sheet: main message; each finding as seen, judgement
  with its evidence (including what weakens it), and what it means; who is
  named instead and what they do differently; what AI says about the clinic
  against its site; three jobs in order with who does them, how long and how
  to check; what not to do yet; method and limits.
- **D-02 The analyst may ask once for more reading:** up to a fixed number of
  extra pages or profiles, which code fetches, before it finishes. This
  keeps the experiments' freedom to dig, with a bound.
- **D-03 The analyst writes no numbers of its own.** It cites register rows.
  A number it needs that is missing is requested from code, not written.
- **D-04 Judgement rules** as Spec 027 Part B: a cause is a judgement that
  names its evidence; no promised result, date or ranking; no medical claim;
  health advertising rules respected; legal or policy risks are flagged for
  the owner to decide, never ruled on.

### Part E: the writer

- **E-01 GLM 5.3 Flash** writes the report from the findings sheet with
  `docs/content/report/acuan-bahasa/instruksi-penulis.md` and the golden
  example. Code never edits its prose.
- **E-02 Fallback writer:** Claude Sonnet 5.5, same input, only when E-01
  fails Part F after one repair.

### Part F: the checker

- **F-01 Numbers:** each number, and each "X dari Y" with what it counts and
  its scope, matches one `angka-sah` row. Code decides what it can; a judge
  model (Claude Sonnet 5.5 at medium effort) decides the rest and returns the row it
  matched or "none".
- **F-02 Quotes:** each quoted text equals a `kutipan-sah` entry, or is
  plainly not a quotation.
- **F-03 Content:** the items the writer instructions require are present;
  no tool name, no "analis", no evidence file name; observed and judgement
  are kept apart.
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
- **F-07 Still failing after repair and fallback:** the report is held for
  the founder with the list of failures. It is never sent as is.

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
- Measured cost of the experiments, per report, in USD: collecting 0.51 to
  0.61, GLM writing 0.003, checker with a small judge 0.17. Not measured: the
  analyst, which was a free agent session.
- Target at most USD 3 a report, hard limit USD 5 (decision 2026-11-11). Each
  step reserves its spend first; a model without a price row stops the step.
- Time: collecting, analysing, writing and checking will take longer than
  the current promise. See Q-6.

## Acceptance criteria

- **AC-1 Depth.** For two clinics with saved experiment evidence, the
  automated analyst's findings sheet is read by the founder beside the free
  session's, without labels. He judges it no worse.
- **AC-2 Language.** The founder reads the automated report for a clinic he
  has not seen before and judges it sendable with only minor word edits.
- **AC-3 Fidelity.** On that report, after Part F, a manual check of every
  number and quote against the evidence finds none wrong.
- **AC-4 Checker.** F-06 holds on at least two held-out reports.
- **AC-5 A single-location clinic** passes AC-2 and AC-3.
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
  to F-06.
- **Price (was Q-5).** Rp249.000 stays.
- **The ten-question report (was Q-7).** Retired when this is switched on,
  replaced by more questions asked several times. Delivered reports stay
  readable. The landing page and order flow lines that say "10 pertanyaan"
  change in the same step.

## Open questions

- **Q-4 Analyst model.** Claude Opus 5.5 (USD 4 and 20 per million tokens in
  and out) against Claude Sonnet 5.5 (USD 2 and 10). Decided at AC-1 by the
  founder's blind reading and the measured cost of each.
- **Q-6 Delivery promise.** The website promise is for the automatic run
  only (see G-01). The founder asked whether 30 or even 15 minutes holds.
  Not known: the automated run has never been timed. Measured so far: GLM
  takes about three and a half to four and a half minutes to write and
  nearly two to repair, and a checker round took about two and a half
  minutes with a small judge. Fifteen minutes is therefore unlikely; thirty
  is the target. The promise is set after three automated runs are timed.

## Verification record

Added as `VERIFICATION.md` when a Part is verified.
