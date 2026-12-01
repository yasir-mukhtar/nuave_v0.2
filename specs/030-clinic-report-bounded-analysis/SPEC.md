# Spec 030: Clinic report analysis with bounded cost and no dead ends

> Status: **Approved** by Yasir on 2026-11-30, with his answers to Q-1 to
> Q-3 (recorded under Open questions).
> Owner: Yasir (founder)
> Updated: 2026-11-30
> Amends: [Spec 029](../029-clinic-report-pipeline/SPEC.md) Part B (analysis,
> writing, checking), its failure rules for the report steps, and its cost
> section. Part A (data) and Part C (delivery) of Spec 029 stay as they are,
> except the clinic order deadline (R-15).
> Decisions: [2026-11-30](../../docs/DECISION_LOG.md#2026-11-30--spec-030-approved-bounded-analysis-no-facts-only-report).
> Consultation: Astra 6.2 (through Codex) and Gemini 4 Carbon (through Cheaper
> Inference), two rounds each; review by Fable 5.2. All kept in
> [`consultations/`](./consultations/).

## Required context

Read in order:

1. `AGENTS.md`
2. Spec 029, Parts B and C, and its build record
3. This spec's `consultations/` (the briefs, the four answers, the review)
4. `experiments/report-format-baru/v5/pustaka-lengkap.md` and
   `pustaka-harga-asuransi.md` (the paragraph library Yasir approved; the
   seed of the rule library)
5. Code: `src/lib/clinic-report/` (`count.ts`, `report-plan.ts`,
   `report-steps.ts`, `report-tables.ts`, `providers.ts`, `checker.ts`),
   `src/lib/orders/runner.ts`, `src/lib/orders/store.ts`,
   `src/lib/spending/spend-ledger.ts`, `src/lib/spending/provider-spend.ts`

## Problem

The first live run of Spec 029 (three Depok clinics, 2026-11-29) collected
complete data for all three (90 of 90 Google pages and 90 of 90 ChatGPT
answers each, about USD 0.73 each) but delivered no report. USD 26.3 was
spent, USD 21.3 of it on the analyst.

- The analyst (Opus 5.5, adaptive thinking) received all the data, about
  160,000 tokens, in each of two calls (claim list, then section texts). Its
  thinking shares the answer's token limit: at 12,000 tokens answers came
  back cut or empty; at 24,000 the first try was still cut for all three
  clinics, one of them empty.
- An empty answer was treated as a step error and retried each minute; one
  order burned five empty calls.
- Even a smooth run costs about USD 5.5 to 6.5 in this design, above the
  USD 5 hold, so a smooth paid order would also stop.
- Reservations are sized flat and count against the hold until settled; a
  timed-out cheap call keeps its USD 0.15 reservation, and the hold counts
  every call row whatever its state (`spend-ledger.ts`, `CALL_SUM`). Five to
  six such rows per order stopped one order after its first check.
- The planned saving (prompt caching) would hit nothing with today's prompt
  layout. Both consultants judged the design, not the settings, the cause.

## Desired outcome

Every delivered clinic report has real interpretation (what matters most,
what it means for the clinic as our judgement, three concrete jobs), at a
cost and time known before the order starts, without Yasir reading every
report. When that cannot be done honestly, the order stops with an apology
(later a refund) instead of delivering a weaker or facts-only report.

## Yasir's decisions (2026-11-29)

1. **Cost:** worst case USD 5 per report, hard. Ideally under USD 3.
2. **No facts-only report** reaches a customer, and Yasir cannot check
   reports one by one; the consultants' recovery design is adopted.
3. **The three test orders stop** without more money; their reports are made
   again from the saved data with the new design.
4. This spec is reviewed by Fable 5.2 before approval (done; its changes are
   in this version).

## Scope

- How the report steps of a `clinic-v1` order turn saved data into the
  report: facts, the analyst's job, the rule library, writing, checking,
  recovery, cost and time limits, records.
- The ledger and runner changes this needs.
- An offline replay of the saved orders, used for every test before any
  paid call.

## Non-scope

- Part A data collection, except the clinic order deadline (R-15).
- Payment, refunds and a public entry for clinic orders (test orders stop
  with the apology email; refunds come with the payment spec).
- Report design and layout. **Carried to the design pass, not to be
  forgotten:** the final report shows a screenshot or a realistic
  illustration of a Google search page marking where the AI Overview
  ("ringkasan AI Google") and the map ("peta Google") appear (Yasir,
  2026-12-01, DECISION_LOG item 10).
- Many orders at once, including admission and queue waits ("siap ramai"
  spec). Today a long clinic step runs alone in each scheduler run
  (`runner.ts`, "A long step ran: nothing starts after it"), so three orders
  at once share one step a minute. Until that spec ships, test orders are
  entered one at a time.
- A weekly drift summary; it comes with the "siap ramai" spec. Each order's
  founder notice carries its route and cost (R-20).

## Design in one page

1. **Code owns every fact.** Each counted observation has a stable id and
   fields (subject, source, question group, measure, numerator, denominator,
   evidence). Code renders the factual sentence. No model writes a number.
2. **Rules nominate findings.** A versioned rule library, seeded from the
   paragraph library Yasir approved, nominates candidate findings with their
   direction, strength and evidence, and holds a reviewed interpretation and
   job template for each.
3. **The analyst gets one small job.** One call with a compact evidence pack
   (facts, nominated findings by id, short cited excerpts; about 15,000 to
   25,000 tokens): rank the findings, say what each means for this clinic
   (as judgement), the top priority and why, three jobs, what not to do yet,
   attachment facts. Numbers only as slots like `{F12}`; code fills them.
4. **Each finding stands on its own.** Every complete, valid unit is kept
   even when the rest of the answer is cut or wrong.
5. **A recovery ladder with no dead end**: one targeted re-ask, then the
   reviewed rule interpretation (a backup analyst from another provider is
   added only if the paid comparison shows one is good enough), as long as
   the finished report passes one acceptance test. Otherwise the order
   stops. Never a facts-only report.
6. **The worst case of every allowed path is computed** from a call table
   in config and must be at most USD 5; a test enforces it. (Computed and
   checked, not reserved as a block.)
7. **Writing and checking as today**: FlashX makes the Indonesian flow; Qwen
   checks the exact final wording, including interpretations and jobs, with
   clear rules for which flags block.
8. **Each order records the path each finding took**, shown in Yasir's
   notice for that order.

## Requirements

### Facts and evidence

- **R-01 Fact catalog.** From the saved counts, site facts, profiles, search
  volume and logos, code builds a catalog: every fact has an id (F01, ...), a
  subject (the clinic or a named competitor), a source (ChatGPT, ringkasan AI
  Google, daftar peta Google, hasil biasa Google, situs Anda, profil Google),
  a cohort (unnamed or named questions, and the group), a measure, numerator
  and denominator with their unit, and the records it comes from. A Google
  page without an AI Overview and an Overview that omits the clinic are
  different facts.
- **R-02 Rendering.** Code renders each fact's sentence in Indonesian from
  its fields, following the report rules in force (exact source names, "X
  dari Y jawaban", limits). Tested against the 27 verified Estetika numbers
  and the 13 site facts (Spec 029 AC-01).
- **R-03 Slots.** Model text and rule templates refer to a fact only by its
  slot (`{F12}`, or `{F12.n}` for the numerator alone). In a unit, a digit
  outside a slot, an unknown slot id, or a slot not among the unit's
  declared evidence ids rejects the unit. Whether a sentence attributes a
  fact to the right subject or source is the checker's job (R-12a).
- **R-04 Evidence pack.** Code builds the analyst's pack: the fact catalog;
  each nominated finding's id, direction, strength and evidence ids, never
  the rule's interpretation or job text (so the analyst does not copy it);
  and short excerpts with ids, a few per finding, chosen by fixed rules,
  including a counter-example where one exists. The selection rule is saved
  with the pack. The pack's size is measured and capped (target 15,000 to
  25,000 input tokens).

### Rules

- **R-05 Rule library.** A versioned file. Each rule: id, finding type,
  trigger over facts, a coverage requirement (at least three distinct
  questions behind a visibility finding), evidence cited, strength (PASTI,
  PENILAIAN, DUGAAN), one reviewed Indonesian interpretation template, and
  job templates. Templates follow R-03: no digit outside a slot (the seed
  library's literals such as "sebanyak 3 kali" become slots). A job that
  names a page or a fix needs the evidence that identifies it; without it
  the rule may nominate the finding but not prescribe the fix.
- **R-06 Seeding and review.** The first library is written from the
  approved paragraph library (`v5/pustaka-*.md`) and the Estetika and Lentera
  reports. Yasir reviews its Indonesian once (templates, not reports). A new
  or changed rule is reviewed the same way before use.
- **R-07 Coverage.** Every finding type has a default rule; every rule has a
  test with data that triggers it and data that does not.

### The analyst

- **R-08 One compact call.** The analyst receives the pack and returns JSON:
  `findings` (finding id adopted or a new one tied to evidence ids; rank;
  strength; `meaning` as judgement; limits and contrary evidence by id),
  `priority` (top finding and why it comes first), `jobs` (exactly three,
  distinct, each with what, where, how the owner knows it is done, and the
  findings behind it), `not_now`, `attachments` (facts by slot). The model,
  its thinking setting and its token limits come from the call table
  (R-14), set provisionally by the Phase 1b probe and finally by AC-06.
- **R-09 Validation and salvage.** Each finding, job and the priority is a
  unit. Every complete unit that passes the code checks (R-03, evidence ids
  exist, strength marked) is saved at once. A cut answer keeps its complete
  units; nothing is guessed to fill a cut unit.

### Recovery

- **R-10 The ladder.** For whatever is missing or rejected after R-09, in
  order, each rung at most once per order:
  1. **Targeted re-ask** to the same analyst for the missing units only, in
     a smaller shape (one sentence each, thinking reduced).
  2. **Backup analyst** from a different provider, same pack and schema
     (Q-3: used; its model is the one AC-06 adopts; until then this rung is
     skipped).
  3. **Rule interpretation**: the nominating rule's reviewed template, slots
     filled. Jobs from the rules' job templates, three distinct ones by
     priority, each with the evidence it needs. Only for finding types whose
     rules passed AC-01.
- **R-11 Acceptance test, for every report whatever the path.**
  - (a) *Code checks*: the top finding is named; every interpretation is
    marked judgement or doubt and cites existing evidence; exactly three
    distinct jobs, each with what, where, done-when and the finding behind
    it; every factual sentence is code-rendered; no section is missing.
  - (b) *Checker*: the exact final wording, priority, jobs and attachments
    pass the checker under R-12a.
  The report is delivered only if (a) and (b) pass.
- **R-12 One fix round, then the final check.** Sequence: writer drafts →
  check → one fix round → final check of the exact wording to be delivered
  (including any writer fallback text) → R-12a decides. In the fix round a
  flagged factual sentence returns to its code rendering; a flagged
  interpretation or job goes to the next unused ladder rung.
- **R-12a Which flags block.** A flag on a code-rendered factual sentence
  whose slots match the catalog is logged and does not block. A flag on an
  interpretation, priority or job is material only if both checker runs
  raise it, or it names a number, subject or source mismatch. A unit still
  materially flagged after the final check is replaced by its rule template
  (if its type passed AC-01) and that template is checked; the order stops
  only if the template is flagged too. A section with no readable checker
  answer counts as flagged; the `unchecked` state of Spec 029 is removed.
- **R-13 Stop when it cannot pass.** If R-11 still fails, or the data cannot
  support three defensible jobs, the order stops: apology email, Yasir's
  alert with the reason, everything kept. Never delivered: a missing
  section, facts only, or an unchecked final wording. Target: under 1 in 50
  orders.

### Cost, time and ledger

- **R-14 Call table and worst case.** A call table in config lists, per
  role (analyst, re-ask, backup, writer, checker, recheck, brand grouping,
  questions, logos, data calls), the model, its price, the maximum calls per
  order, and the maximum input and output tokens. Each call's reservation is
  its bound from this table. The worst case is the sum of every bound the
  code may reach, with parallel reservations and timed-out calls (R-16)
  included. A test computes it from config and fails above USD 5; it runs
  on every price or model change. This spec's cost section is generated
  from the table. Before the report steps start, code also confirms that
  spent plus outstanding plus the remaining worst case is within the hold;
  if not, the order stops before spending and Yasir is alerted. A
  reservation refused mid-step (the cap) sends the remaining units to the
  cheapest rung that fits, or stops the order; it is not a step error.
- **R-15 Time.** Target 30 minutes from entry to email for one order alone.
  Phase 1 measures Part A for one order; it must take at most 60 minutes.
  At 90 minutes from entry the order switches to what is already valid plus
  rules. A clinic order's deadline (`deadline_at`) is entry plus 120
  minutes, so the switch at 90 still has money and time to check. Waiting
  for a provider does not count toward `MAX_CLINIC_STEP_ERRORS`; a thrown
  step does.
- **R-16 Ledger fixes.**
  - Every model call's reservation is its bound from the call table (input
    tokens and output limit at its price), not a flat amount; the checker's
    output limit is cut from 32,000 to a measured size.
  - A timed-out call keeps its bound (its cost is unknown). After K timed-out
    calls in one order (K in config), the order takes the cheapest remaining
    path.
  - Each paid attempt is recorded against its step before it is sent; a
    restart resumes from saved results and never grants an extra attempt.
  - Actual usage (input, output, cache read and write tokens, stop reason,
    time) is saved for every model call.
- **R-17 No same-shape retry.** A cut or empty answer is never sent again
  unchanged; retries change shape or provider (R-10).

### Writing and checking

- **R-18 Writer.** FlashX writes each section from the rendered facts and the
  accepted interpretations (Spec 029 R-12). Its text may hold only numbers
  already in that section's rendered facts. On writer failure the plain
  assembled text (rendered facts plus accepted interpretations) is used and
  goes through the final check (R-12).
- **R-19 Checker.** Qwen as in Spec 029 R-13, on the exact final wording,
  including priority, jobs and attachments, with R-12a. The plan-stage check
  and the analyst's "decide" step of Spec 029 are replaced by R-12 and
  R-12a. If the checker's provider is down, the step waits; at the deadline
  the order stops. Never released unchecked.

### Records

- **R-20 Route per finding.** Each order records, per finding, its path
  (analyst, salvaged, re-ask, backup, rule), the rule and version, checker
  flags and their resolution, cost and time per step, and the decision. The
  rule-only version of the top finding and jobs is also recorded. Yasir's
  notice for the order (delivered or stopped) gives the route mix, cost and
  time in one line.

## Failure and recovery

| Failure | What happens |
|---|---|
| Provider busy or down before any answer (429, 5xx, network) | Retried within the step at most twice with short pauses; else the step waits for the next run (not a step error). At 90 minutes: valid units plus rules, or stop. |
| Answer cut, empty, or invalid JSON | Complete valid units kept (R-09); the rest down the ladder. Never the same call again. |
| A unit fails the code checks | That unit goes down the ladder. If most units fail, the answer counts as unusable. |
| Checker flags | R-12, R-12a. |
| Checker unreadable twice for a section | Counts as flagged (R-12a). |
| Checker provider down | Step waits; at the deadline the order stops. |
| Reservation refused (cap) | Cheapest rung that fits, or stop (R-14). |
| K calls timed out | Cheapest remaining path (R-16). |
| Data cannot support three defensible jobs, or over one in ten calls missing (Spec 029) | Stop (R-13). |
| Worker restart mid-call | Resume from saved units; the attempt counts as used; its bound stays counted. |

## Risks

- **Checker false flags** now decide stops; R-12a limits them, and Phase 2
  measures the false-flag rate on code-rendered text.
- **Generic rules**: seeded from two reports, the same top finding and jobs
  may reach every clinic in a city. AC-01 is a gate, and each notice shows
  the route mix; thresholds are revisited with more clinics.
- **Anchoring**: R-04 hides rule text from the analyst so the analyst-rule
  comparison stays meaningful.
- **Shared route**: writer, checker and a backup analyst would all go
  through Cheaper Inference; an outage there leaves nothing checkable. The
  primary analyst stays on Anthropic directly; a checker outage means wait,
  then stop.
- **Time with several orders at once** is not solved here (Non-scope).
- **Three clinics are a small sample**: AC-06 and AC-07 can expose a bad
  route but cannot prove a stop rate under 1 in 50.

## Evidence, data, privacy, and cost

- No new personal data. The replay fixtures are exported from the three test
  orders' saved records (public business information and provider answers)
  in Phase 0, before the 30-day purge, and kept outside the repository
  unless Yasir approves.
- Cost: the call table (R-14) is the source; this section is generated from
  it once built. Today's flat checker reservations would alone reach about
  USD 4.50 per check pass at their bound, which is why R-16 resizes them.
  Rough expectation after the change: typical USD 1.5 to 2.0, worst case
  computed under USD 5.

## Acceptance criteria

- **AC-01 (gate):** Given the saved data of the three test orders, when the
  replay runs rules only (no analyst), then each clinic gets a report that
  passes R-11(a), or a stop with the reason, at no provider cost. Yasir
  reads each and answers one question: would I send this to a paying
  clinic? For any "no", the rule rung (R-10.3) is removed for the finding
  types behind it, and such orders stop instead.
- **AC-02:** Given the replay with failures injected at the provider layer
  (cut, empty, a digit outside a slot, timeout after sending, reservation
  near the cap, restart mid-call, checker unreadable), when each runs on the
  three orders, then every run ends in a report passing R-11 or a stop with
  the reason; never facts only, a missing section or unchecked wording; the
  hold is never passed; no attempt repeats after a restart.
- **AC-03:** The worst-case test (R-14) passes at or under USD 5.
- **AC-04:** Ledger tests: a timed-out call stays counted at its bound; after
  every path (success, failure, empty, timeout) the room left in the hold
  equals the hold minus all settled and outstanding amounts.
- **AC-05:** Synthetic mode and existing tests: the current flow and Spec 029
  Parts A and C behave as today.
- **AC-06 (paid, separately authorized):** On the saved data, the primary
  analyst and one backup candidate each make one call per clinic (six
  calls; ceiling in the authorization). Yasir reads the analyst-path and
  rule-path reports without knowing which is which. A candidate is adopted
  as backup only if Yasir would send all three of its reports and its bound
  fits the call table.
- **AC-07 (live):** Three new real clinics, entered one at a time, run end to
  end with no hand work; each at most USD 5 (target under USD 3) from the
  ledger; each within 120 minutes (target 30); Yasir judges the three worth
  sending (Spec 029 AC-05 to AC-08).

## Open questions

- **Q-1 Paid probe (Phase 1b):** three compact analyst calls on the saved
  data (one per clinic), ceiling USD 1.50, to test complete JSON and bounded
  thinking before the ladder is built. **Authorized** (2026-11-30).
- **Q-2 Checker false-flag measurement (Phase 2):** Qwen on the code-rendered
  text of the three clinics, a few cents. **Authorized** (2026-11-30).
- **Q-3 Backup analyst:** **used** (2026-11-30). Its model is chosen in
  AC-06 (a strong non-Anthropic model is proposed).
- **Q-4 Refund policy** and the customer's wording when an order stops: the
  payment spec.

## Build order

1. **Phase 0, ledger and fixtures:** R-16, AC-04; export the three orders'
   saved data as local fixtures.
2. **Phase 1, facts:** R-01 to R-04, the replay harness; measure the pack
   size. **Phase 1b:** the paid probe (Q-1), if approved.
3. **Phase 2, rules:** R-05 to R-07, the seeded library, Yasir's one-time
   review of its Indonesian, the checker false-flag measurement (Q-2), and
   AC-01 (Yasir's gate).
4. **Phase 3, analyst, ladder, checking:** R-08 to R-15, R-17 to R-19 with
   fake providers; AC-02, AC-03, AC-05.
5. **Phase 4, records:** R-20.
6. **Phase 5, paid comparison:** AC-06, after Yasir authorizes its ceiling.
7. **Phase 6, live:** AC-07, after an Opus (high) code review passes and
   Yasir approves the merge.

The current report steps (plan claims, plan texts, plan check, decide) are
replaced, not kept beside the new ones; only test orders use this pipeline.

## Build record

- **Phase 0 (2026-11-30):** model calls reserve their token bound from a
  call table (`call-table.ts`) and are recorded before sending (`call`)
  and on return (`call-result`, with usage). The three test orders are
  exported as local fixtures (`scripts/clinic-replay/export.sh`, ignored by
  Git). The K-timeout limit (R-16) and the pre-report worst-case check
  (R-14) come with Phase 3.
- **Phase 1:** fact catalog (`facts.ts`), slots (`slots.ts`, with
  `{F12.v}` for a fact's value and exact quotes `{E07:"…"}` from evidence
  excerpts), evidence pack (`evidence.ts`), offline replay
  (`scripts/clinic-replay/`). About 108 facts and 18,000 to 20,000 tokens
  per pack on the three orders (was about 160,000).
- **Phase 1b (paid probe, USD 0.66 of 1.50):** one compact call per clinic
  (Opus 5.5 through Cheaper Inference, effort medium, 12,000 tokens): JSON
  complete every time; 6 to 7 findings and 3 jobs each; one wrong quote
  rejected by code; 152 to 224 s per call with about 9,000 thinking tokens,
  too close to the 270 s limit. Issues found: slots placed after sentences
  as citations; one double negative; raw rating values. Review page:
  https://claude.ai/artifact/SjLrUSn1adabtvdWeZiBF7
- **Phase 2:** rule library v1 (`rules.ts`, ten rules) with tests; the rules
  alone give three jobs for each of the three clinics. Checker measurement
  (USD 0.13): 0 of 93 code-rendered fact sentences flagged, 4 of 4 planted
  wrong sentences caught, 5 rule sentences flagged for real reasons and
  fixed. Site facts no longer read a day code inside a word. Review page for
  Yasir (R-06 and the AC-01 gate):
  https://claude.ai/artifact/4nLXX1iWKs5BfnyphVpc8Z
- **Phase 2, closed (2026-12-01):** Yasir reviewed every rule's Indonesian
  on that page, sentence by sentence (`rules-feedback.md`, items 1 to 15).
  At his request GLM 5.3 Flash and FlashX also rewrote the library together
  in two rounds (USD 0.02 and 0.09); he chose per sentence between the
  initial and the GLM version, and some sentences are his own. Rules
  version 3. The hours fact names its pages (`{F.di}`). Checker measurement
  on the final wording (USD 0.16): 0 of 93 fact sentences flagged, every
  planted wrong sentence caught, five rule sentences flagged by one run only
  (none material under R-12a). AC-01 (the gate) is still open: until Yasir
  passes rules, `AC01_PASSED` is empty and the rule rung is not used.
- **Phase 3 (2026-12-01):** the report steps are replaced
  (`report-steps.ts`): pack with the R-14 room check, one analyst call
  (tried twice when it throws), one smaller re-ask (low effort), the rule
  fill (`units.ts`), the code acceptance test, the writer, the check, one
  fix round under R-12a, a recheck of interpretation sections only, and the
  report with each unit's route. The analyst adopts nominations by id (N1,
  ...). An unreadable checker answer counts as flagged and is not asked
  again; the checker reads only its section's facts and its output limit is
  8,000 tokens. Worst case of one order from the call table: USD 4.74 (data
  steps bounded at 1.50 from the three Depok orders' 0.80 to 0.84); a test
  keeps it at or under 5 (AC-03). Clinic orders end 120 minutes after entry
  and switch to valid units plus rules at 90 (R-15). Synthetic runs and
  injected failures are tested (AC-02, AC-05): a cut answer keeps its
  complete units and is re-asked; a failed analyst uses the rules that
  passed the gate, or stops the order; a job flagged by both checker runs
  stops it.
- **Phase 4 (2026-12-01):** a delivered or failed clinic order gives the
  founder one line: the route mix of its findings and jobs, the rules
  version, cost and time (R-20).
- **Code review, Opus (high), 2026-12-01: PASS after one fix round.** The
  first review found four serious bugs, all fixed in `c06c756`: the fix
  round could use rules not passed by AC-01; a flagged attachment or
  not-now item (text with slots) could ship without a recheck; re-ask
  answers resting on kept findings were rejected; paid attempts were not
  bounded across restarts (now one try per section for checker and
  writer, sent analyst calls counted, K = 3 calls without an answer skips
  the re-ask and the writer). Also fixed: target drift in the fix loop, the
  acceptance test after the fix, at most three attachments. Accepted for
  now, to revisit before going busy: a busy provider (429) uses an analyst
  try and counts toward K; a checker that is down leaves sections
  unchecked and can stop the order instead of waiting (R-19); the pack is
  measured, not trimmed (the R-14 room check still covers money); a PASTI
  interpretation needs no marker. Not yet done from AC-02: the injected
  failures run on the three saved orders (they run on synthetic orders).
- **Phase 5, AC-06 (2026-12-01, USD 3.67 of the 4.00 authorized):** on the
  saved orders, Claude Opus 5.5 and Gemini 4 Carbon (both through Cheaper
  Inference, effort medium) each wrote one answer per clinic; each answer
  and the rules-only path became a full report (rule fill, FlashX), then
  the check, the fix round and the recheck ran as in the report steps.
  Results:
  - Orange Dental: both analyst calls ran past 300 s and were cut by the
    connection; Nirmala and Damessa took 129 to 163 s. Speed is a real risk
    against the 270 s call limit.
  - Every analyst report (4 of 4) would stop: 6 to 16 sentences drew a
    material flag on the first check, and 3 to 9 were still flagged after
    the fix round. Most flags were right: unmarked cause-and-effect or
    promises ("supaya muncul di peta"), a count moved to another subject
    (15 articles written as 15 pages read; 12 pages written as 12 ChatGPT
    answers), limits dropped, claims about what patients see. Some came
    from the checker input missing the quotes a section cites; fixed in
    `3e1c45b` before the second half.
  - Every rules-only report (3 of 3) would stop on one sentence only: the
    top priority's reason, "Jadi, kalau profil bisnis klinik Anda di Google
    dirapikan, perbaikan itu menyentuh banyak pencarian sekaligus.", which
    both checker runs read as an unmarked cause-and-effect claim.
  - Neither analyst meets AC-06 as it stands; no backup is adopted. The
    decision on how to proceed is Yasir's (see the decision log).
  - Yasir's decision (option A): reports are built from the rules; the
    analyst is switched off (`ANALYST_ENABLED`), kept in the code to return
    to. With the approved rule texts given to the checker as approved
    conclusions and the priority's reason marked, the three rules-only
    summaries drew no flag (USD 0.09 more; Phase 5 total USD 3.76).
- **Code review of the rules-first change, Opus (high), 2026-12-01: PASS.**
  One minor point fixed: a doctor's page is now told from a service page
  ("/dokter-gigi-depok" is not a doctor's page).
