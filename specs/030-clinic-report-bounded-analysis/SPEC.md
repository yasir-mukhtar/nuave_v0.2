# Spec 030: Clinic report analysis with bounded cost and no dead ends

> Status: **Draft**, for Yasir's approval after an independent review.
> Owner: Yasir (founder)
> Updated: 2026-11-29
> Amends: [Spec 029](../029-clinic-report-pipeline/SPEC.md) Part B (analysis,
> writing, checking), its failure rules for the report steps, and its cost
> section. Part A (data) and Part C (delivery) of Spec 029 stay as they are.
> Decisions: [2026-11-29 (night)](../../docs/DECISION_LOG.md) (to be recorded
> on approval) and Yasir's answers of 2026-11-29 (below).
> Consultation: Astra 6.2 (through Codex) and Gemini 4 Carbon (through Cheaper
> Inference), two rounds each, kept in [`consultations/`](./consultations/).

## Required context

Read in order:

1. `AGENTS.md`
2. Spec 029, Parts B and C, and its build record
3. This spec's `consultations/` (the briefs and the four answers)
4. `experiments/report-format-baru/v5/pustaka-lengkap.md` and
   `pustaka-harga-asuransi.md` (the paragraph library Yasir approved; the
   seed of the rule library below)
5. Code: `src/lib/clinic-report/` (`count.ts`, `report-plan.ts`,
   `report-steps.ts`, `report-tables.ts`, `providers.ts`, `checker.ts`),
   `src/lib/orders/runner.ts`, `src/lib/spending/spend-ledger.ts`,
   `src/lib/spending/provider-spend.ts`

## Problem

The first live run of Spec 029 (three Depok clinics, 2026-11-29) collected
complete data for all three (90 of 90 Google pages and 90 of 90 ChatGPT
answers each, about USD 0.73 each) but delivered no report. USD 26.3 was
spent, USD 21.3 of it on the analyst.

- The analyst (Opus 5.5, adaptive thinking) received all the data, about
  160,000 tokens, in each of two calls (the claim list, then the section
  texts). Its thinking shares the answer's token limit: at 12,000 tokens
  answers came back cut or completely empty; at 24,000 the first try was
  still cut for all three clinics, one of them empty.
- An empty answer was treated as a step error and retried every minute; one
  order burned five empty calls.
- Even a smooth run costs about USD 5.5 to 6.5 with this design (data 0.75,
  four plan calls about 4.0, fixes 0.5 to 1.0, cheap models 0.3), above the
  USD 5 hold, so a smooth paid order would also stop.
- The spend ledger leaks: a cheap call that times out keeps its full
  reservation (USD 0.15) forever. Five to six such reservations per order
  (USD 0.75 to 0.90) were found, which is why one order stopped right after
  its first check.
- Both consultants found that the planned cost saving (prompt caching) would
  hit nothing as the prompt is laid out today, and both judged the design,
  not the settings, to be the cause.

## Desired outcome

Every paid clinic report is delivered with real interpretation (what matters
most, what it means for the clinic as our judgement, three concrete jobs),
within a cost and time that are known before the order starts, and without
Yasir reading every report. When that cannot be done honestly, the order
stops with an apology (and later a refund) instead of delivering a weaker
report or a facts-only one.

## Yasir's decisions (2026-11-29)

1. **Cost:** worst case USD 5 per report, hard. Ideally under USD 3.
2. **No facts-only report** reaches a customer, and Yasir cannot check
   reports one by one; the consultants' recovery design is adopted (R-10 to
   R-13).
3. **The three test orders stop** without more money. Their reports are made
   again from the saved data with the new design (Phase 2 and 5).
4. Write this spec, then have it reviewed by Fable 5.2.

## Scope

- How the report steps of a `clinic-v1` order turn the saved data into the
  report: facts, the analyst's job, the rule library, writing, checking, the
  recovery ladder, the cost and time budget, and what is recorded.
- Ledger fixes that this needs.
- An offline replay of the saved orders, used for every test before any
  paid call.

## Non-scope

- Part A data collection (questions, asks, counts, site reading): unchanged,
  except the time budget in R-15.
- Payment, refunds and the public entry for clinic orders (there are none
  yet; test orders stop with the apology email). Automatic refunds come with
  the payment spec.
- Report design and layout.
- Many orders at once ("siap ramai"): its own spec. This spec keeps every
  cost and time per order linear and knowable, which that spec needs.

## Design in one page

1. **Code owns every fact.** Each counted observation gets a stable id and
   fields (subject, source, question group, measure, numerator, denominator,
   evidence). Code renders the factual sentence ("ChatGPT menyebut Damessa di
   26 dari 70 jawaban untuk pertanyaan tanpa nama klinik") from those fields.
   No model writes a number.
2. **Rules nominate findings.** A versioned rule library, seeded from the
   paragraph library Yasir approved, looks at the facts and nominates
   candidate findings with their direction and strength, the evidence they
   rest on, and a reviewed interpretation and job template for each.
3. **The analyst gets one small job.** One call with a compact evidence pack
   (the facts, the nominated findings, short cited excerpts, contradictions;
   about 15,000 to 25,000 tokens, not 160,000): choose and rank the findings,
   write what each means for this clinic (marked as judgement), the overall
   priority and why, the three jobs, what not to do yet, and the facts for
   the attachments. Numbers appear only as fact slots like `{F12}`; code
   fills them.
4. **Each finding stands on its own.** The answer is a list of findings with
   ids; every complete, valid finding is kept even when the rest is cut or
   wrong.
5. **A recovery ladder with no dead end.** Missing or rejected parts go, in
   order, to one targeted re-ask, then a backup analyst from another
   provider, then the reviewed rule interpretation, as long as the finished
   report passes the same acceptance test. If it cannot pass, the order stops
   (apology now, refund later). Never a facts-only report.
6. **The budget is reserved for the whole ladder before the report steps
   start**, and the worst case of every path the code allows is at most
   USD 5, checked by a test.
7. **Writing and checking as today:** FlashX makes the Indonesian flow; Qwen
   checks the exact final wording, including the interpretations and jobs.
8. **Every report records which path each finding took**, so drift shows in
   a summary without reading reports.

## Requirements

### Facts and evidence

- **R-01 Fact catalog.** From the saved counts, site facts, profiles, search
  volume and logos, code builds a fact catalog: every fact has an id (F01,
  F02, ...), a subject (the clinic, a named competitor), a source (ChatGPT,
  ringkasan AI Google, daftar peta Google, hasil biasa Google, situs Anda,
  profil Google), a question cohort (unnamed or named, and the group), a
  measure, the numerator and denominator with their unit, and the records it
  comes from. A Google page without an AI Overview and an Overview that does
  not name the clinic are different facts.
- **R-02 Rendering.** Code renders each fact's sentence in Indonesian from
  its fields, following the report rules in force (exact source names, "X
  dari Y jawaban", limits). The rendering is tested against the 27 verified
  Estetika numbers and the 13 site facts (Spec 029 AC-01).
- **R-03 Slots.** Any model text may refer to a fact only by its slot
  (`{F12}`, or `{F12.n}` for the numerator alone). A digit outside a slot, a
  slot with an unknown id, or a slot used for a different subject or source
  than the sentence names, rejects that unit (R-09). Code fills the slots.
- **R-04 Evidence pack.** For the analyst, code builds a compact pack: the
  fact catalog, the nominated findings (R-05), and short excerpts with ids
  (for each finding at most a few answer excerpts or page lines, chosen by
  fixed, logged rules; including at least one counter-example where one
  exists). The selection rule and every excerpt dropped for size are saved.
  The full saved data stays available for audit. Target 15,000 to 25,000
  input tokens; the pack's size is measured and capped.

### Rules

- **R-05 Rule library.** A versioned file of rules. Each rule has an id, a
  finding type, a trigger over facts, coverage requirements (for example at
  least three distinct questions; the finding still holds when the single
  most influential question is removed), the evidence it cites, its strength
  (PASTI, PENILAIAN, DUGAAN), one reviewed Indonesian interpretation template
  with slots, and job templates. A job template that names a page or a fix
  needs the evidence that identifies it; without that evidence the rule may
  nominate the finding but not prescribe the fix.
- **R-06 Seeding and review.** The first library is written from the
  approved paragraph library (`v5/pustaka-*.md`) and the Estetika and Lentera
  reports. Yasir reviews the library's Indonesian once (a one-time review of
  templates, not of reports). A new or changed rule is reviewed the same way
  before it is used.
- **R-07 Coverage.** Every finding type has a default rule, and every rule
  has a test with data that triggers it and data that does not. A rendered
  rule interpretation must contain at least two filled facts and at least one
  named entity from the data, or it is rejected.

### The analyst

- **R-08 One compact call.** The analyst receives the evidence pack and
  returns JSON: `findings` (each with the finding id it adopts, or a new one
  tied to evidence ids; rank; strength; `meaning`, the interpretation as
  judgement; limits and contrary evidence by id), `priority` (the top finding
  and why it comes first given the others), `jobs` (exactly three, distinct,
  each with what to do, where, how the owner knows it is done, and the
  findings that justify it), `not_now`, and `attachments` (facts by slot).
  Output and thinking are bounded: a fixed total token limit sized from
  measured needs, and a thinking setting chosen by the paid comparison
  (Phase 5). The model is chosen per role in config, not hardcoded.
- **R-09 Validation and salvage.** Each finding, job and the priority is a
  unit. Every complete unit that passes the code checks (R-03, evidence ids
  exist, strength marked, limits kept) is saved at once. A cut answer keeps
  its complete units; nothing is guessed to fill a cut unit.

### Recovery

- **R-10 The ladder.** For whatever is missing or rejected after R-09, in
  this order, each step at most once per order:
  1. **Targeted re-ask** to the same analyst for the missing units only, in a
     smaller shape (one sentence each, thinking reduced).
  2. **Backup analyst**, from a different provider (an independent failure
     route), same evidence pack and schema. Used when the first provider is
     down or its output is still unusable.
  3. **Rule interpretation**: the reviewed template of the nominating rule,
     filled from the facts. Jobs come from the rules' job templates, chosen
     by priority, three distinct ones, each with the evidence it needs.
- **R-11 Acceptance test, for every report whatever the path.** The report is
  delivered only if: it names the top finding and why it comes first; every
  interpretation is marked as judgement or doubt and cites the right
  evidence, with its limits and contrary signals; there are exactly three
  distinct jobs, each saying what, where, how to tell it is done, and which
  finding justifies it; every factual sentence is rendered by code; and the
  checker passes the exact final wording, priority and jobs. Any material
  flag left after R-12 blocks delivery.
- **R-12 Fixes after the check.** A flagged factual sentence goes back to its
  code rendering. A flagged interpretation or job goes once to the targeted
  re-ask (if not used) or the backup, else to its rule template; then the
  final wording is checked again. No further rounds.
- **R-13 Stop when it cannot pass.** If the acceptance test still fails, or
  the data cannot support three defensible jobs, the order stops: the
  customer gets the apology email, Yasir gets the alert with the reason, and
  everything is kept. A report is never delivered with a section missing,
  facts only, or an unchecked final wording. Target: under 1 in 50 orders.

### Budget, time and ledger

- **R-14 Budget for the whole path.** Before the report steps start, code
  computes the most the rest of the order can cost along the most expensive
  path it allows (every ladder step, every check, cache misses, timeouts
  counted at their reserved maximum) and confirms that spent so far plus
  outstanding reservations plus that maximum is at most USD 5. If not, the
  order stops before spending (this should never happen; it is alerted). A
  test computes the same worst case from config and fails above USD 5; it
  runs on every price or model change.
- **R-15 Time.** Target 30 minutes from entry to email; cutoff 2 hours,
  counting queue waits. At the cutoff the order uses what is already valid
  if the acceptance test can still pass in time, else it stops (R-13). An
  automatic retry after a provider outage keeps the original clock and
  budget.
- **R-16 Ledger fixes.**
  - A reservation is sized from the call's own bounds (input tokens and the
    output limit at the model's price), not a flat amount.
  - A call that times out or loses its connection is settled at that bound,
    once, not left reserved forever.
  - Each paid attempt is recorded against its step before it is sent; a
    restart resumes from saved results and never grants an extra attempt.
  - Actual usage (input, output, cache read and write tokens, stop reason,
    time) is saved for every model call.
- **R-17 No same-shape retry.** A cut or empty answer is never sent again
  unchanged. Retries change shape (R-10) or provider.

### Writing and checking (as Spec 029, adjusted)

- **R-18 Writer.** FlashX writes each section from the rendered facts and the
  accepted interpretations, as in Spec 029 R-12. Its text may hold only
  numbers that are already in that section's rendered facts; a writer
  failure falls back to the plain assembled text (rendered facts plus
  accepted interpretations), which is then checked too.
- **R-19 Checker.** Qwen as in Spec 029 R-13, on the exact final wording,
  including priority, jobs and attachments. The plan-stage check of Spec 029
  (on the analyst's plain texts) is replaced by the final check and R-12. A
  second checker provider is used if Qwen's provider is down; a report is
  never released unchecked.

### Records and drift

- **R-20 Route per finding.** Each report records, per finding, the path it
  took (analyst, salvaged, re-ask, backup, rule), the rule and its version,
  checker flags and how they were resolved, cost and time per step, and the
  final decision. Every report also records the rule-only version of its top
  finding and jobs (shadow), so agreement between the analyst and the rules
  is measured on every order at no extra cost.
- **R-21 Summary for Yasir.** A weekly summary (an email to the founder
  address, or the existing founder notices) gives: reports delivered and
  stopped, the share of findings and of top priorities that came from rules,
  rules that fired in more than a quarter of reports or never in 30 days,
  cost (typical and highest) against the USD 5 cap, time against 30 minutes
  and 2 hours, and analyst-rule agreement. Alerts: rule share of findings
  over 10% in a week, any stop, any cost over USD 3.

## Failure and recovery

| Failure | What happens |
|---|---|
| Provider busy or down before any answer (429, 5xx, network) | Retried within the step at most twice with short pauses; then the backup analyst; if both are down, the step waits for the next run until the time budget (R-15) says to finish with rules or stop. |
| Answer cut, empty, or invalid JSON | Complete valid units are kept (R-09); the rest goes down the ladder (R-10). Never the same call again. |
| A unit fails the code checks (digit outside a slot, wrong subject or source, unknown evidence, unmarked judgement) | That unit is rejected and goes down the ladder. If most units fail, the whole answer is treated as unusable. |
| Checker flags a sentence | R-12. |
| Checker provider down | Second checker provider; otherwise the step waits; never released unchecked; at the cutoff the order stops. |
| Budget would be passed | The cheaper ladder step is used (rules); if nothing fits, the order stops. With R-14 this should not happen and is alerted. |
| Time cutoff near | Finish with valid units and rules if the acceptance test can pass in time; else stop. |
| Data cannot support three defensible jobs, or more than one in ten calls missing (Spec 029) | Stop (R-13). |
| A worker restarts mid-call | Resume from saved units; the attempt counts as used; its cost is settled at its bound if unknown. |

## Evidence, data, privacy, and cost

- No new personal data. The replay fixtures are exported from the saved
  records of the three test orders (public business information and provider
  answers); they are kept outside the repository unless Yasir approves.
- Estimated worst case per report (at today's prices, every ladder step used,
  every cache missed): data USD 1.10, questions and brand grouping 0.10,
  analyst call 0.30, targeted re-ask 0.30, backup analyst 0.40, writer 0.10,
  checker with recheck 0.70: about **USD 3.0**, under the USD 5 cap. Typical:
  about **USD 1.5 to 2.0**. These are estimates; R-14's test and Phase 2 and
  5 measurements replace them with computed and measured numbers before live
  orders.

## Acceptance criteria

- **AC-01:** Given the saved data of the three test orders, when the replay
  runs with the analyst skipped (rules only), then it produces, for each
  clinic, either a report that passes R-11's code checks or a stop with the
  reason, at no provider cost. The result is shown to Yasir.
- **AC-02:** Given the replay with injected failures at the provider layer
  (cut at 40% and 70%, empty, invalid JSON, a digit outside a slot, a right
  number on the wrong subject, checker storm, 429, 500, timeout after
  sending, budget near the cap, deadline near, restart mid-call), when each
  runs on each of the three orders, then every run ends in a delivered report
  that passes R-11 or a stop with the reason; never a facts-only report, a
  missing section or an unchecked wording; spend plus outstanding
  reservations never pass USD 5; no attempt is repeated after a restart.
- **AC-03:** The worst-case cost test (R-14) passes at or under USD 5.
- **AC-04:** Ledger tests: a timeout settles at the call's bound; reserve,
  success, failure and empty answer each leave the hold equal to its amount
  minus what was settled and outstanding.
- **AC-05:** Given synthetic mode and the existing tests, the current flow
  and Spec 029 Part A and C behave as today.
- **AC-06 (paid, separately authorized):** On the saved data of the three
  orders, the primary analyst and one backup candidate each make one call
  per clinic (six calls, ceiling fixed in the authorization). Reports from
  the analyst path and the rule path are shown to Yasir without saying which
  is which; he judges whether each is worth sending. Cost and time are
  recorded.
- **AC-07 (live):** Three new real clinics run end to end with no hand work;
  each costs at most USD 5 (target under USD 3), read from the ledger; each
  finishes within 2 hours (target 30 minutes); Yasir judges the three worth
  sending (Spec 029 AC-05 to AC-08).

## Open questions

- **Q-1 Backup analyst provider.** Proposed: a strong non-Anthropic model
  through Cheaper Inference, picked by AC-06. Note: if the primary also goes
  through Cheaper Inference, an outage there takes both; the primary stays on
  Anthropic directly.
- **Q-2 Primary analyst model.** Opus 5.5 stays the first candidate: with the
  compact input one call costs about USD 0.10 to 0.30. AC-06 decides whether
  a cheaper model is as good.
- **Q-3 Refund policy and the customer's wording when an order stops**, for
  the payment spec. For now: the existing apology email.
- **Q-4 Weekly summary channel**: email to the founder copy address, or the
  founder notices page.

## Build order

1. **Phase 0, ledger:** R-16 and AC-04. Small; ships first.
2. **Phase 1, facts:** R-01 to R-04, the replay harness, and export of the
   three orders' saved data as local fixtures.
3. **Phase 2, rules:** R-05 to R-07 with the seeded library; Yasir's one-time
   review of its Indonesian; AC-01 (rules-only reports for the three clinics
   at no provider cost).
4. **Phase 3, analyst and ladder:** R-08 to R-15, R-17 to R-19, with fake
   providers; AC-02, AC-03, AC-05.
5. **Phase 4, records:** R-20, R-21.
6. **Phase 5, paid comparison:** AC-06, after Yasir authorizes its ceiling.
7. **Phase 6, live:** AC-07, after an Opus (high) code review passes and
   Yasir approves the merge.

The current report steps (plan claims, plan texts, plan check) are replaced,
not kept beside the new ones; test orders only use this pipeline today.
