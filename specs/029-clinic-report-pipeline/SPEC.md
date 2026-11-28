# Spec 029: The new clinic report, made by the website

> Status: **Approved** by Yasir on 2026-11-28, with his answers to Q-1 to
> Q-7 (recorded under Open questions).
> Owner: Yasir (founder)
> Updated: 2026-11-28
> Implements: [decision 2026-11-28 (night)](../../docs/DECISION_LOG.md#2026-11-28-night--build-the-new-report-pipeline-into-the-website-first-then-the-design)
> and the [report rules in force](../../docs/DECISION_LOG.md#2026-11-28-evening--report-rules-consolidated-older-rules-that-no-longer-apply)
> Supersedes: Spec 028 (approved 2026-11-15, never merged)

## Required context

Read in order:

1. `AGENTS.md`
2. `docs/DECISION_LOG.md`, the four entries dated 2026-11-28
3. `experiments/report-format-baru/jalur/README.md`, and the code there:
   `hitung.py`, `situs.py` and their tests
4. `experiments/report-format-baru/uji-pemeriksa-model/README.md` (the
   checker and how it was tested)
5. `experiments/report-format-baru/uji-estetika/` (the real-clinic report,
   its library, its writer instructions and its claim list)
6. `experiments/report-format-baru/v5/` (the full paragraph library and the
   writer's specification)
7. Code: `src/lib/orders/runner.ts`, `store.ts`, `two-source.ts`, `mail.ts`,
   `config.ts`; `src/lib/spending/`; `src/lib/checks/`;
   `src/lib/reading/page-reader.ts`; `src/lib/audit/anthropic-report.ts`,
   `models.ts`; `src/app/uji/`

Do not load: Spec 027 and earlier report specs, `archive/`, the report PDF
design plan.

## Problem

The report method is proven in experiments: code computes every number, a
paragraph library and GLM 5.3 FlashX give the Indonesian Yasir likes, and one
checking layer (Qwen 4 Max) caught every planted error on two test sets
(28 of 28 and 24 of 24). But every one of those reports was assembled by
Claude in a chat. The website still runs the older flow: ten questions,
asked once, and one model writing the whole report in a single pass. That is
the flow whose errors started this work.

## Desired outcome

A test order entered on the website produces the new clinic report with
models and code only, and the report arrives in the customer's email, with a
copy to Yasir. It meets the "works" bar of 2026-11-28: three real clinics,
no hand work, no fatal error, under about USD 3 and about 30 minutes each.

## User and situation

For now: Yasir, entering clinics he chooses through the hidden test page.
Later: clinic owners, once payment and the entry flow are decided (not in
this spec).

## Scope

- A test entry: website, area, email.
- The pipeline from that entry to the email, run by the website's existing
  once-a-minute scheduler, next to the current flow and switched on per
  order.
- Saving every input and output of every order, so other analyst models can
  be compared later on the same data.
- A plain report page behind the existing private link: headings, tables,
  lists, readable on a phone. No design work.
- The customer's email with the link, a copy to Yasir, and an alert to Yasir
  when an order fails.

## Non-scope

- How the report looks (layout, colours, PDF). That is the next pass, after
  this one works.
- Payment, and whether the clinic sees or approves the questions (deferred
  2026-11-28).
- The free "is my site AI-friendly" check (Yasir's later idea).
- Changing or removing the current flow. Orders without the switch run
  exactly as today.
- Clinics other than dental clinics. The library was built and tested on
  dental clinics only; another clinic type waits until the library is
  checked on one.
- Choosing among analyst models. Claude Opus 5.5 starts; comparisons come
  later from saved data.

## Experience

1. Yasir opens the hidden test page, enters the clinic's website, picks the
   area from a list, enters an email, and starts.
2. The page says the report is being made and will arrive by email, and that
   the tab can be closed.
3. About 30 minutes later the email arrives with a private link. Yasir gets
   a copy of the same email.
4. The link opens the report as plain, well-ordered text with tables.
5. If the order fails, the customer gets the existing apology email and
   Yasir gets an alert that names the step that failed.

All text the customer sees is Indonesian and follows `docs/VOICE.md`.

## The report's fixed sections

Every report has these sections in this order (decision 2026-11-28 night,
item 5). A section with no data says so in one sentence; it is not dropped.

1. **Title**: the main finding, as a sentence.
2. **Ringkasan satu halaman.**
3. **Klinik yang kami periksa.**
4. **Satu pertanyaan contoh dan jawabannya.**
5. **Pertanyaan tanpa nama klinik, di ChatGPT.**
6. **Pertanyaan tanpa nama klinik, di Ringkasan AI Google.** New as a fixed
   section; see Q-2.
7. **Pencarian nama klinik di Google** (monthly search volume).
8. **Klinik yang paling sering disebut** (competitors).
9. **Pertanyaan yang menyebut nama klinik: apakah jawabannya cocok dengan
   situs.**
10. **Temuan**: zero to six findings, each with its evidence (the site,
    ratings, third-party listings and others). The slot is fixed; the
    number of findings varies with the evidence.
11. **Hal kecil lainnya** (may be empty, with one sentence saying so).
12. **Yang dikerjakan pertama, kedua, dan ketiga.**
13. **Yang sebaiknya tidak dikerjakan dulu.**
14. **Lampiran siap pakai.**
15. **Batas laporan ini.**

## Requirements

### Part A: data, by code

- **R-01 Entry.** The hidden test page (`/uji/klinik`) takes the test code,
  website, the clinic's name, area and email. The name is asked because the
  counts need it and a page title is not a reliable name. An order made there is marked for the new pipeline in its
  saved intake, as the current two-source orders are marked today. The
  email allowlist and the daily cap apply as today.
- **R-02 Areas.** The area list is the Jabodetabek cities: Jakarta's five
  cities, Bogor, Depok, Tangerang, Tangerang Selatan and Bekasi. Each maps to
  its Google location code (for example Depok, West Java: 1007706; Central
  Jakarta: 9072594), used for Google results and for search volume. ChatGPT
  is asked from Indonesia, as in the tests.
- **R-02b Clinics with branches.** The report covers the clinic's branches
  in the chosen area. Questions that name the clinic use its name with the
  area (for example "Damessa Depok"). All branches count as one brand. Site
  facts are for the whole site; the site reading takes the pages about the
  area's branches first (Q-7).
- **R-03 Read the site first.** Firecrawl reads the whole site, up to 100
  pages, with JavaScript. The same pages are also fetched plainly, without
  JavaScript, so the report can say what appears only with JavaScript.
- **R-04 Site facts by code**, as `situs.py` does today: pages and articles,
  price pages and rupiah sentences, every version of the opening hours,
  structured data, images in the insurance or partner section and whether
  their text alternatives are meaningful, content that appears only with
  JavaScript, and words present or absent.
- **R-05 Eighteen questions.** Fourteen without the clinic's name: three for
  each step of the patient's decision (where, which treatment, how much, can
  I pay and trust them) and two from the services the site features most.
  Four with the name: reputation, price, hours or location, insurance.
  GLM 5.3 FlashX writes them from the site facts (Q-1). Code then checks: no unnamed question contains the
  clinic's name or a known variant; every named question does; every
  question names the area; the counts per group are right. A failed check
  asks for a rewrite once, then stops the order.
- **R-06 Five asks on each source.** Every question is asked 5 times on
  ChatGPT (DataForSEO ChatGPT scraper, web search on) and 5 times on Google
  (mobile results with the AI Overview, from the area's location). One
  question per scheduler step, its 10 calls at once. A failed call is
  retried up to twice.
- **R-07 Counting by code**, with the rules of `hitung.py`: a brand counts
  once per answer; text in image captions does not count; a local-business
  list in the answer counts. Results are shown as "X dari 5 jawaban"; when
  fewer than 5 answers arrived, the real number is shown ("X dari 4
  jawaban"), never filled in.
- **R-08 Other data.** Monthly Google search volume for the clinic's name and
  the most-named competitors, in the chosen area. Rating and review count from the
  Google business profile for the clinic and those competitors.
- **R-09 Brand grouping.** The analyst model groups the names found in the
  answers into brands (for example a clinic's branches under one name). Code
  then counts with that grouping.
- **R-10 Insurance logos.** When the site shows partner logos as images, a
  vision model reads the names (Qwen 4 Max proposed; see Q-6). Names read
  this way are shown with the confirmation sentence already approved
  ("Sebelum ditayangkan, pastikan …"). Names it cannot read with confidence
  follow R-14. A first try on three Estetika logos read all three correctly
  (GoPay, AdMedika, GPN) and noted that none is an insurer, for USD 0.004.

### Part B: analysis, writing, checking

- **R-11 Analyst: Claude Opus 5.5.** From the code's facts, the site facts and
  answer excerpts it writes: the claim list (each claim with source, unit,
  exceptions and strength: pasti, penilaian kami, dugaan), the conclusions
  with a plain fallback sentence for each, which library paragraphs apply,
  the three jobs, what not to do yet, and the facts for the attachments.
  The scaffold the writer receives carries no conclusions.
- **R-12 Writer: GLM 5.3 FlashX.** Library paragraphs are filled from data by
  code. FlashX writes only what is specific to the clinic, section by
  section, and sees the section's tables. The two editorial rules apply (no
  colons inside sentences; every term an owner may not know is explained
  where it first appears).
- **R-13 Checker: Qwen 4 Max.** Per section, unit by unit (each paragraph,
  list item and heading), in both directions, with the rule files of the
  test (`aturan.txt`, `aturan-daftar.txt`, `aturan-arahbalik.txt`). Run
  twice at the same time; findings merged. It checks the analyst's
  conclusions too. Tables made by code are not sent for checking.
- **R-14 Fixes.** The analyst decides which alarms are right and what the
  correct fact is. FlashX rewrites the sentence. Qwen checks it once more.
  If it still fails, the fallback sentence is used. No further rounds. When
  the evidence itself is doubtful, no conclusion is forced, and the doubtful
  facts are still shown with what makes them doubtful.
- **R-15 Consistency.** The same kind of fact is treated the same way in
  every section and every report, unless a reason is written down.
- **R-16 Assembly by code**: title, the fixed sections in order, tables and
  attachments.

### Part C: delivery and records

- **R-17 Report page.** The report opens behind the existing private link as
  plain formatted text (headings, tables, lists), readable on a phone.
- **R-18 Email.** The customer gets the ready email with the link. When the
  setting for the founder's copy holds an address, the same email goes to
  it as a hidden copy. Emptying the setting stops the copies (Yasir decides
  when).
- **R-19 Records.** Every order saves: the pages read, site facts, the 18
  questions, all answers and Google pages, the counts, the analyst's output,
  each writer draft, every checker finding, each fix decision, the final
  report, cost per step and time per step.
- **R-20 Alerts.** A failed order sends Yasir the existing failure alert,
  naming the step.

## Failure and recovery

- **A provider is down or slow:** the step is retried on the next minute, as
  today, until the order's deadline.
- **Calls still missing after retries:** counts use the answers that
  arrived and say so (R-07). If more than one in ten calls is missing, the
  order stops: the customer gets the apology email, Yasir gets an alert, and
  everything collected so far is kept.
- **The questions fail the code checks twice:** the order stops the same way.
- **The analyst, writer or checker fails:** retried on the next minute; after
  three failures the order stops the same way.
- **The cost guard refuses a call** (cap full, unpriced model): the order
  stops the same way. Qwen 4 Max and GLM 5.3 FlashX need price rows first.
- **Never:** a number not computed by code, a filled-in missing answer, a
  conclusion the evidence does not carry, or a report sent with a section
  missing.

## Evidence, data, privacy, and cost

- Personal data: the customer's email only, handled as today.
- Provider data is saved per order as in R-19. Saved answers and pages are
  not shown to anyone but the customer (in the report) and Yasir.
- Estimated cost per report: data about USD 0.75 to 1.10 (180 calls), site
  reading by Firecrawl, analyst (Opus) about USD 1, writer under USD 0.05,
  checker USD 0.20 to 0.25. Target under about USD 3. The per-order hold
  stays USD 5.
- Every call reserves money through the existing spend ledger before it is
  made.

## Acceptance criteria

- **AC-01:** Given the saved Estetika data, when the ported counting code
  runs, then it matches the 27 verified numbers and the 13 verified site
  facts (the tests of `jalur/`).
- **AC-02:** Given the two planted-error sets, when the website's checker
  code runs on them, then it catches 28 of 28 and 24 of 24, as in the test.
- **AC-03:** Given synthetic mode, when a test order is entered, then it runs
  to the email with fake providers, every fixed section present in order.
- **AC-04:** Given an order without the new-pipeline mark, when it runs, then
  it behaves exactly as today (existing tests pass).
- **AC-05:** Given three real dental clinics Yasir names (not Estetika or
  Lentera), when each is entered on the test page, then each report reaches
  the email with no hand work, and Yasir's copy arrives.
- **AC-06:** For each of the three, Claude checks the report against the
  saved raw data in a separate session and finds no fatal error. Serious
  errors found are listed for Yasir.
- **AC-07:** For each of the three, cost is under about USD 3, read from the
  order's records. Time from entry to email is recorded; over 30 minutes
  does not fail a report that is otherwise right (Q-5).
- **AC-08 (judgement):** Yasir reads the three and judges the Indonesian
  natural and the content worth sending.

## Open questions

Answered by Yasir on 2026-11-28:

- **Q-1: who writes the 18 questions?** GLM 5.3 FlashX ("Coba GLM
  FlashX"). It has not been tested on writing questions; the code checks of
  R-05 guard it, and two failures stop the order.
- **Q-2: Google's AI Overview for unnamed questions as fixed section 6.**
  Yes.
- **Q-3: the three clinics for AC-05:** damessa.id and
  orangedentalhouse.com (chains with branches in Depok) and
  nirmaladental.com (one location, Jl. Margonda, Depok). Nirmala replaced
  satudental.com after Q-7.
- **Q-4: areas.** Depok for the three test clinics; the list is the
  Jabodetabek cities (R-02).
- **Q-5: a report that is right but takes longer than 30 minutes** still
  passes.
- **Q-6: can Qwen 4 Max read images through Cheaper Inference?** Yes, tried
  on 2026-11-28 (R-10).

- **Q-7: clinics with many branches.** Yasir agreed to R-02b, and to
  replacing one chain with a single-location clinic in Depok, because small
  single-location clinics are the main customer and the library was built
  on one. He chose Nirmala Dental from three candidates Claude found on
  Google Maps.

## Build order

Three pull requests, each with its own tests:

1. **Part A**: entry, site reading, site facts, questions, asks, counts,
   other data, records. AC-01 and AC-04.
2. **Part B**: analyst, writer, checker, fixes, assembly. AC-02 and AC-03.
3. **Part C**: report page, email and copy, alerts; then the three real
   clinics. AC-05 to AC-08.

Merging and deploying stay with Yasir.

## Implementation notes

- The scheduler runs one step per order per minute, for up to two orders,
  with a meter of D1 queries and outbound calls per run (`runner.ts`). A
  step with 10 calls at once needs its own budget in that meter.
- The Claude call's time limit is 240 seconds; the analyst may need to be
  split into more than one call (for example claims first, then jobs and
  attachments).
- D1 is the only store. A row holds at most about 2 MB, so answers and pages
  are saved one row per question or per page, like `order_questions` today.
- The mail sender supports one recipient only; R-18 needs a hidden-copy
  field added.
- `hitung.py` and `situs.py` are ported to TypeScript; their test data
  (`jalur/uji-estetika/`) becomes the port's test fixture.
- The library paragraphs, the writer's instructions and the checker's rule
  files move from `experiments/` into the code as fixed files, so a change
  to them is a reviewed change.

## Build record

- **Part A** (2026-11-28, on PR yasir-mukhtar/nuave_v0.2#237): counting and
  site facts ported to `src/lib/clinic-report/` (AC-01: 27 of 27 numbers,
  13 of 13 site facts on the Estetika data); the test page `/uji/klinik`
  and `POST /api/clinic-orders`; table `clinic_records` (migration 18,
  cleared with the order); the data steps in `pipeline.ts`, run by the
  existing scheduler as one long step a minute; a synthetic run goes from
  the test entry to the report steps in under 40 steps; orders of the
  current flow are untouched (AC-04, full unit suite). Paid calls are booked
  under the ledger stage `observation`.
- **Part B** (2026-11-28): the Qwen checker ported with its rule texts
  unchanged (the port splits both trap reports into exactly the units of
  the tested run); the analyst's plan with a code number guard; plan check
  and revision; FlashX restyle per section with a number guard; check, the
  analyst's decisions, rewrite, one recheck, fallback to the analyst's text;
  tables by code; assembly in the fixed section order (Google's AI Overview
  has its own section, Q-2). Paid calls are booked under `report`.
- **Part C** (2026-11-28): the report saved on the order and shown behind
  the existing private link as plain formatted text (`src/app/r/
  ClinicReport.tsx`); the ready email names the area, says 18 questions and
  has no PDF line; a hidden copy goes to `NUAVE_FOUNDER_REPORT_COPY` while it
  is set (added to the deploy job; Yasir sets the secret); a failed order
  records a founder notice naming the step (`clinic_order_failed`).
- **Live checks** (2026-11-28, Yasir's go-ahead; `scripts/clinic-live-check/`):
  every provider answered in the shape the pipeline reads, on
  nirmaladental.com (site map 74 links; FlashX's 18 questions passed the
  code checks at the first try; the analyst grouped the brands; search
  volume; the business profile). One Google ask failed once with DataForSEO
  40101 and succeeded on retry, as the pipeline retries. The search-volume
  call cost USD 0.09, above its USD 0.08 reservation; the reservation is now
  USD 0.20. **AC-02 passed**: the app's checker caught 28 of 28 (Estetika)
  and 24 of 24 (Lentera) planted errors, with 6 and 7 false-alarm units,
  about USD 0.28 per set. The live checks cost about USD 0.95 in all.
- **Independent review** (2026-11-28, Claude Opus at high effort, as Yasir
  asked): the first round failed with 3 must-fix and 8 should-fix findings
  (TB2's own row, extra data steps able to fail the order, memory on large
  sites, section drift, analyst time limit, checker failures, number guard
  gaps, title and limits without fallback, page reading, a bad link, spec
  gaps). All were fixed; the second round passed. Its five remaining
  suggestions (the pair guard only for counted units, attachments in the
  number guard, a founder notice at the deadline, the right error in the
  notice, no paid retry of a missing page) were then applied too.

## Verification record

Complete after implementation:

- Verification artifact: Pending
- Result: Pending
- Date: Pending
- Verified commit or working-tree state: Pending
