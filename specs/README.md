# Nuave specifications

Specifications convert canonical product direction into bounded,
implementation-ready behavior.

## Structure

Each capability uses a numbered directory:

```text
specs/
  001-short-capability-name/
    SPEC.md
    VERIFICATION.md
```

Copy [`../docs/templates/SPEC.md`](../docs/templates/SPEC.md) when starting a
specification. Add `VERIFICATION.md` from the verification template when
implementation begins.

## Lifecycle

1. **Draft:** the outcome, scope, or decisions are still being developed.
2. **In review:** the candidate is complete enough for contradiction and
   acceptance review.
3. **Approved:** the founder or delegated authority has approved the product
   behavior; implementation may begin.
4. **Implementing:** code is being changed against the approved spec.
5. **Verified:** independent verification passed every required acceptance
   criterion or records an explicit founder-approved exception.
6. **Superseded:** a newer named specification replaces this one.

Do not implement a draft. Do not mark a spec verified because the build passes;
verification is against its acceptance criteria.

## Scope rules

- One spec owns one reviewable user outcome.
- A spec links to parent guidance instead of copying it.
- Requirements use stable IDs; acceptance criteria use stable IDs.
- Non-scope is mandatory to prevent adjacent automation.
- A product conflict returns to the orchestrator and founder.
- An implementation discovery may update an approved spec only through an
  explicit reviewed change.
- The specification package records evidence, not a diary of agent activity.

## Active specifications

[`../docs/NOW.md`](../docs/NOW.md) names the specification in force, if
any, and the active milestone. The entries below record each package's
latest status.

- [`032-clinic-report-code-owned-facts/SPEC.md`](./032-clinic-report-code-owned-facts/SPEC.md)
  — **Approved** (2026-12-05). Code owns every count and quote source; the model
  writes with fact references; no model checker holds a report; a release queue
  for Yasir. Amends Spec 031's report steps.
- [`030-clinic-report-bounded-analysis/SPEC.md`](./030-clinic-report-bounded-analysis/SPEC.md)
  — **Approved** (2026-11-30). Replaces Spec 029's analysis steps: facts and
  numbers by code, a reviewed rule library, one compact analyst call, a
  recovery ladder under one acceptance test (never a facts-only report),
  worst case at most USD 5 from a call table.
- [`029-clinic-report-pipeline/SPEC.md`](./029-clinic-report-pipeline/SPEC.md)
  — **Approved** (2026-11-28). The new clinic report made by the website:
  site read first, 18 questions asked 5 times, code for numbers, Opus as
  analyst, GLM 5.3 FlashX as writer, Qwen 4 Max as checker, email with a
  copy to the founder. Runs next to the current flow for test orders.
  Supersedes Spec 028 (approved 2026-11-15, never merged).
- [`027-report-depth-and-trust/SPEC.md`](./027-report-depth-and-trust/SPEC.md)
  — **Approved** (2026-11-11). Counts the owner can trust (Part A), writing
  rules that allow grounded judgement and short-paragraph findings (Part B),
  and analyst, writer and checker as separate steps (Part C). From the
  founder-approved gap analysis and plan of 2026-11-11.
- [`026-business-names/SPEC.md`](./026-business-names/SPEC.md)
  — **Verified** (2026-11-08, revision 8). Business names that identify the
  business: a search-phrase name never decides "named" on its own, the
  owner is offered the sub-brands the site uses as suggestions, and
  NV-8XAPUF's report is corrected once as a new version. Merging double
  spellings is postponed. Parts A, B and C are merged (#221, #216, #218,
  #222), and NV-8XAPUF was corrected on 2026-11-08.
- [`025-report-v3-phase-0/SPEC.md`](./025-report-v3-phase-0/SPEC.md)
  — **Approved** (2026-11-08, revision 7); **Part A merged** 2026-11-09
  (#224, blind test passed). Report v3 Phase 0: the moment of
  truth, per-source counts side by side, page intros, playbook tags and basis
  lines, owner decisions, the reading guide, and the first worksheet; its page
  templates are Spec 024 Part 5. Founder answered Q-1 to Q-7 (2026-11-07),
  judged the prototype "Lanjut" with its five changes and approved revision 7
  (2026-11-08). Part A follows Spec 024 Parts 1 to 3.

- [`024-report-pdf-design/SPEC.md`](./024-report-pdf-design/SPEC.md)
  — **Approved** (2026-11-07, revision 5). The designed 16:9 report PDF:
  one Part per PR (page frame, report pages, appendix, the web line, the
  worksheet button, v3 Phase 0 templates). Six independent review rounds,
  the last PASS on `0450f1c`; founder answered Q-3, Q-4, Q-10 and Q-11.
  Build Part 1 (PR 1) next.

- [`023-report-writing-quality/SPEC.md`](./023-report-writing-quality/SPEC.md)
  — **Approved** (2026-10-28, revision 5). The report writer's depth and
  natural Indonesian: rules that fight good writing removed, a precise
  count checker, a storyline step, a writing guide, and a blind
  before/after test. Four independent review rounds; the last PASS.

- [`018-search-grounded-chatgpt-google-audit/SPEC.md`](./018-search-grounded-chatgpt-google-audit/SPEC.md)
  — **Approved** (2026-10-24, revision 7). Questions from real Google search
  data, each answered by the real ChatGPT app and Google AI Overview; price
  Rp249.000. Plan review round 4 PASS+NOTES (notes applied). Build after the
  AC-00 probe re-run passes.

- [`017-payment-and-test-pass/SPEC.md`](./017-payment-and-test-pass/SPEC.md)
  — **Approved** (2026-10-14, revision 6). S4:
  Midtrans Snap payment (sandbox), founder test pass, short order number,
  hold at payment, founder notices and cap alerts. Five plan review rounds;
  the last returned PASS+NOTES. Build next.

- [`016-order-and-saved-report/SPEC.md`](./016-order-and-saved-report/SPEC.md)
  — **Verified** (2026-10-13). S3: order with email, per-order cost limit,
  server-side audit that survives tab close, saved report with a private
  emailed link. Merged `d641701`; AC-21 live run passed (USD 0.1372).

- [`013-airbnb-intake-journey/SPEC.md`](./013-airbnb-intake-journey/SPEC.md)
  — **Verified with documented evidence exceptions** (2026-10-04).
  J2–J7/JQ are merged; delegated JZ acceptance and canonical closeout are
  recorded in [PR #122](https://github.com/yasir-mukhtar/nuave_v0.2/pull/122#issuecomment-5979454013).
  [Final verification](./013-airbnb-intake-journey/VERIFICATION.md#final-jz-closeout)
  retains the qualifications and historical results; this is not an unqualified
  fresh independent exercise of every criterion. Stage 2 is not authorized.

- Spec 015, paid report delivery, is an **unmerged local Draft, held** on
  `docs/stage2-paid-report-spec` at `582f426`. It is not present on main,
  approved or implementation-authorizing. Follow
  [current routing](../docs/NOW.md#next-action), not older draft authority.

- [`012-evidence-first-report/SPEC.md`](./012-evidence-first-report/SPEC.md)
  — **Verified with founder-approved exception (AC-18)** (2026-09-26,
  independent closeout PASS accepted by the orchestrator; original approval
  2026-09-22, restored from pinned `9c5d4c0`). Astra v3.1 report redesign: all ten answers fully visible, bounded
  Markdown with exact copy, one-to-ten supported findings/actions, exact
  labels, same-tree screen/PDF, and answers-only recovery. A (PR #74), B1
  (PR #80) and B2 (PR #81) are merged and deployed. The founder accepted the
  current report for now on 2026-09-26 and deferred format simplification.
  AC-18's original same-evidence comparison is unperformed and deferred, and is
  recorded as a founder-accepted exception. The documentation-only
  [combined closeout candidate](./012-evidence-first-report/CLOSEOUT_RESULT.md)
  and [verification matrix](./012-evidence-first-report/VERIFICATION.md) have
  independent closeout PASS; see [acceptance](./012-evidence-first-report/CLOSEOUT_ACCEPTANCE.md).
  Documentation merged through [PR #82](https://github.com/yasir-mukhtar/nuave_v0.2/pull/82)
  (`784530c`, 2026-09-27).

- [`011-smart-consultant-intake/SPEC.md`](./011-smart-consultant-intake/SPEC.md)
  — **Verified** (2026-09-24, preserved `2a21f85` plus reviewed 316-file product
  manifest; main integration and PR/release readiness separate): replaces
  the fixed intake questionnaire with one prepared summary, a Nuave-proposed whole-brand
  default, inline focus/service/reach/area choices, clarification only for
  genuinely missing required meanings, and one confirmation before question
  review. Evidence/sizing/boundary gates are complete: **Cross-cutting**, with
  truthful versioned new-session run/report/storage/export context required
  in this implementation. Old v1 records remain unchanged under an approved
  customer-output/provider-retry hold. Defer legacy-only deletion and historical
  reactivation. Observation method, measurement/evidence rules, report
  schema/layout, and cost controls remain protected. The package's completed
  [`IMPLEMENTATION_PROMPT.md`](./011-smart-consultant-intake/IMPLEMENTATION_PROMPT.md)
  records implementation scope. Evidence history: the F-03 diagnostic has
  independent PASS and its live allowance is consumed. The founder approved the
  [bounded product correction](./011-smart-consultant-intake/F03_PRODUCT_CORRECTION_SCOPE.md)
  on 2026-09-23. The [independent re-review](./011-smart-consultant-intake/F03_PRODUCT_CORRECTION_REVIEW_2.md)
  passes the bounded offline correction. The separately authorized
  [founder walkthrough](./011-smart-consultant-intake/F03_FOUNDER_WALKTHROUGH.md)
  completed one preparation and stopped before confirmation. On 2026-09-24 the
  founder found completeness lacking and everything else acceptable.
  The completeness and source-support reviews are complete; historical extraction
  cause remains unresolved. The founder approved the revised
  [location-source instruction package](./011-smart-consultant-intake/F03_LOCATION_SOURCE_PROPOSAL.md)
  on 2026-09-24, using broad business presence and the stated regional limit.
  Its [independent review](./011-smart-consultant-intake/F03_LOCATION_SOURCE_REVIEW.md)
  passes the offline correction on preserved baseline `2a21f85`; current-main
  integration is separate. The subsequently authorized
  [preparation-only walkthrough](./011-smart-consultant-intake/F03_LOCATION_SOURCE_WALKTHROUGH_RESULT.md)
  populated reach and enabled confirmation without retry, stopping before
  confirmation. The founder accepted the reach and prepared summary. The
  [acceptance closeout review](./011-smart-consultant-intake/ACCEPTANCE_CLOSEOUT_REVIEW.md)
  passes AC-00 through AC-08, with its stated limits retained. The combined main
  candidate has [independent integration PASS](./011-smart-consultant-intake/MAIN_INTEGRATION_REVIEW.md).
  It was released through PR #78 (`7f34d69`), followed by privacy R3 through
  PR #79 (`8907d96`). Do not repeat founder judgment or paid preparation.
  All live allowances are consumed; accounting is USD 1.06241155 of 5.
  F-03/AC-07 are closed; F-01 remains closed. No further acceptance gate remains
  on this preserved baseline.

- [`010-gated-new-audit-flow/SPEC.md`](./010-gated-new-audit-flow/SPEC.md)
  — **Approved** (2026-09-19, r3): the new direct-ten journey becomes the
  public `/audit` entry on v2.nuave.ai (no login — accepted trial risk); local-only guards
  become deployed configuration; disk-based single-send protection becomes
  Cloudflare rate limits; the old flow is archived. Its 2026-09-22 bounded
  answers-only recovery amendment was implemented by Spec 012 B2 (PR #81); the
  later founder report decision superseded the blanket usefulness deferral.

- [`009-recommendation-eligible-audit/SPEC.md`](./009-recommendation-eligible-audit/SPEC.md)
  — **Approved** (2026-09-18), implemented; now the base of Specs 011 and 012: ten directly
  generated unnamed questions, human editing/approval, grounded execution and
  downloadable report. Supersedes conflicting fixed-slot/6–4 and R5 gate
  requirements for this method; legacy records retain their contracts.
  Two worker blocks (150 / 210 active minutes), with founder question and
  report judgments. No paid call or production activation included.

- [`001-simulated-journey-shell/SPEC.md`](./001-simulated-journey-shell/SPEC.md)
  — status **Verified** (2026-08-17; founder completed the AC-21 human trust
  review). Its fixture journey was later realigned by Spec 002; this package
  remains the verified implementation record of the earlier sequence.
- [`002-indonesian-audit-contract/SPEC.md`](./002-indonesian-audit-contract/SPEC.md)
  — status **Verified** (2026-08-17; founder walkthrough + language sign-off
  completed). Implements Phase 2 of `docs/END_TO_END_PLAN.md`: fixture-journey
  realignment to Order Preview → simulated payment → Business Facts → Questions
  → Audit Run → Report, plus the Indonesian audit and report contracts. The
  next capability is `003-live-report-quality-gate` (Phase 3).
- [`003-live-report-quality-gate/SPEC.md`](./003-live-report-quality-gate/SPEC.md)
  — status **Approved** (founder-approved 2026-08-17); implementation in
  progress. Implements Phase 3 of `docs/END_TO_END_PLAN.md`: connect the live
  engine behind the journey states (03 → 06), five-business provider
  evaluation (dental clinics, Depok), first live audit (Sozo Dental
  Depok/Margonda), and the report-quality gate verdict.
- [`004-source-hero-intake/SPEC.md`](./004-source-hero-intake/SPEC.md)
  — status **Superseded** by Spec 007 (founder-approved 2026-08-30 for the
  authority transition). Its historical hero-intake specification is retained,
  but Spec 007 owns the runnable V1 intake/customer journey.
- [`006-product-wide-polish/SPEC.md`](./006-product-wide-polish/SPEC.md)
  — status **Implementing** (founder-approved 2026-08-20). Phase 6 design and
  copy pass (calm instrument). Wave 1 verified 2026-08-20: P0 foundation and
  P1 landing (see its `VERIFICATION.md`). Wave 2 (P2–P7) is gated on the
  report-quality gate per the package's `EXECUTION_PLAN.md`.
- [`007-intake-airbnb-revamp/SPEC.md`](./007-intake-airbnb-revamp/SPEC.md)
  — status **Approved** (founder-approved 2026-08-30); implementation in
  progress. The runnable V1 journey end to end with real business data:
  canonical measurement matrix (6 unnamed + 4 named), workflow and data
  authority, the simulated-payment boundary, safe source handling, and the
  end-to-end acceptance run. All lettered packages (A1–A4, B1, C1, D1, E1) and
  the R-27 intake-recovery tranche are merged — the package's
  [`EXECUTION_PLAN.md`](./007-intake-airbnb-revamp/EXECUTION_PLAN.md) ledger
  records each landing. The intake-experience rebuild continues unmerged on
  draft PRs #58 and #60.
- [`008-recommendation-eligible-question-generation/SPEC.md`](./008-recommendation-eligible-question-generation/SPEC.md)
  — status **Approved** (founder-approved 2026-09-11). The semantic target
  for generated questions: natural Indonesian consumer decisions with genuine
  entity-recommendation opportunity. Execution authority is
  [`NUAVE_SPEC_008_IMPLEMENTATION_PLAN_R5.md`](./008-recommendation-eligible-question-generation/NUAVE_SPEC_008_IMPLEMENTATION_PLAN_R5.md)
  (adopted 2026-09-11); the package's older `EXECUTION_PLAN.md` is superseded
  and now only redirects to R5. Gate **G0 (baseline reconciliation) is
  complete** — merged via PRs #48 and #50 — and G1 is dependency-ready; a
  dormant facts/context adapter exists on unmerged draft PR #59. The R5 gate
  sequence continues from the package ledger; paid provider evaluation gates
  still require their own explicit authorization.

[`../docs/NOW.md`](../docs/NOW.md) names the current outcome and next action. If
no active spec is named, the next task is to prepare or approve one rather than
begin broad implementation.
