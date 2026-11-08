# Spec 013: Airbnb-style intake journey

> Status: **Verified — JZ accepted by Alfred under delegated founder authority on 2026-10-04, with documented evidence exceptions in [VERIFICATION.md](./VERIFICATION.md#final-jz-closeout).**
> Original spec approval: [2026-09-27](../../docs/DECISION_LOG.md#2026-09-27--approve-spec-013).
> J2–J7/JQ and the bounded R-30 correction merged; [PR121](https://github.com/yasir-mukhtar/nuave_v0.2/pull/121) is deployed.
> Canonical docs closeout merged in [PR #122](https://github.com/yasir-mukhtar/nuave_v0.2/pull/122#issuecomment-5979454013), as `613f1b3`; Stage 2 is not authorized.
> Review evidence: [verification record](./VERIFICATION.md#final-jz-closeout) and [plan §1](../../docs/PAYING_CUSTOMER_PLAN.md#1-progress-ledger).
> Owner: orchestrator
> Updated: 2026-10-04
> Implements: Stage 1 of [`docs/PAYING_CUSTOMER_PLAN.md`](../../docs/PAYING_CUSTOMER_PLAN.md)
> (milestones J2–J7 and JQ)
> Decision basis: plan §4.1 ("done" for the journey), the three 2026-09-27
> entries in [`docs/DECISION_LOG.md`](../../docs/DECISION_LOG.md), and the
> founder's J1 decisions F1–F18 on
> [PR #94](https://github.com/yasir-mukhtar/nuave_v0.2/pull/94)
> (recorded in the decision log, 2026-09-27), and the founder's answers to
> this draft's open questions (same day)

## Required context

Read in order:

1. `AGENTS.md`
2. `docs/PAYING_CUSTOMER_PLAN.md`: §4.1 and §5 Stage 1
3. This spec
4. [PR #94](https://github.com/yasir-mukhtar/nuave_v0.2/pull/94) description,
   sections A–C: the screen-by-screen comparison with file and line
   references. Section F there is superseded by this spec wherever they
   differ.
5. `specs/011-smart-consultant-intake/SPEC.md`: "Settled product decisions"
   and "Requirements". This spec changes Spec 011's screens, not its rules.
6. The references: `intake-prototype.html` (primary),
   `docs/drafts/nuave-intake-design-workbench.html` (secondary, only where
   this spec names it)
7. Code for your slice: `src/lib/intake/SmartIntakeJourney.tsx`,
   `SmartReview.tsx`, `smart-intake-contract.ts`, `smart-session.ts`,
   `src/lib/audit/direct-ten-context-v2.ts`; parts donors
   `src/lib/intake/IntakeJourney.tsx`, `screens-bab1.tsx`, `screens-bab2.tsx`
8. `.agents/skills/verify-nuave/` and `tests/e2e/journey.ts`

Do not load: `archive/`, old checkpoints, other drafts, or the PR #58 design
as a reference (its code is a parts donor only).

## Problem

**Evidence (J1, PR #94):** today's `/audit` asks everything on one dense
summary page, with a separate clarification stage for missing required
answers (`smart-session.ts:37`). The founder's reference asks one question
per screen, with Back/Continue and chapter progress. Today's page holds
several rules the reference lacks or loosens: row-level source labels, a
three-way competitor choice, four service channels, strict market rules,
single-target product focus, required location address, and required-field
checks. The business's other names (aliases) are used but shown nowhere.

**Interpretation:** the owner should get the reference's calm, one-step-at-a-
time feel without losing any information or rule that today's intake keeps.

## Desired outcome

An owner goes from their business name and website to approved audit
questions through short screens in the prototype's order. Nuave's prepared
answers are already selected, so an owner with a rich website mostly taps
"Lanjut". Everything is confirmed once, on a review screen. Nothing today's
intake asks for or passes to question generation and the report is lost.

## User and situation

The owner or marketing lead of a small or medium Indonesian business, on a
phone or a laptop, entering their own business for the first time. In Stage 1
the journey is free and has no payment step; the founder tests it with real
businesses (plan §5, JZ).

## Scope

- The screens from the `/audit` entry to the question-review screen.
- One extension to the existing preparation call: published locations and
  focus-specific category suggestions (R-24).
- Updates to the `verify-nuave` journey and tests for every new screen.

## Non-scope

- Payment, the order summary, email, and the pre-payment reveal and price
  screens (Stage 2, S3/S4).
- The no-website path, `p-manual` (F3: Stage 2).
- Google Maps as a source (F16).
- The audit method: question generation, the locked all-unnamed ten-question
  pack, observations, and the report (F17), except the bounded R-30 refinement.
- Keeping answers when the owner changes the website (F4: the website change
  resets preparation, as today).
- Any rule that skips the market screen (F9: none).
- ~~Whether the owner must answer target customer, customer needs, buyer
  considerations, competitors and differentiator, or only be asked.~~
  Decided by Alfred (delegated), 2026-10-02
  ([decision log](../../docs/DECISION_LOG.md#2026-10-02--jq-decisions-the-three-retained-customer-questions-return-as-dedicated-optional-screens)):
  only asked — every question is shown; the JQ screens and the existing
  optional answers allow an empty `Lanjut`.
- A new AI call, a new retrieval step, or a new data store.

## Experience

Headings and helper copy come from the prototype unless this spec says
otherwise. The founder reviews final wording at JZ.

| # | Screen | Heading (prototype) | Required? | Decision |
|---|---|---|---|---|
| **Chapter 1** | **Brand Anda** | | | |
| 1 | Entry: business name + website or Instagram, `Periksa` | (today's entry) | Yes | F2, F16 |
| 2 | Reading: step-by-step progress while Nuave reads | "Sebentar, Nuave sedang membaca" | — | F15 |
| 3 | Brand confirm | "Ini brand yang ingin Anda audit?" | Yes | F4, F15 |
| **Chapter 2** | **Yang diaudit** | | | |
| 4 | Focus: whole brand, one location, one product | "Apa yang ingin Anda audit?" | Yes | F6, F7 |
| 5a | Location (only for location focus) | "Cabang mana yang ingin diaudit?" | Yes | F7 |
| 5b | Product (only for product focus) | "Produk atau layanan mana?" | Yes | — |
| 6 | Category | "Bisnis Anda paling tepat disebut apa?" | Yes | F18 |
| 7 | Offerings | "Ini produk Anda. Sudah benar?" | Yes, except product focus | F8 |
| **Chapter 3** | **Pelanggan Anda** | | | |
| 7a | Target customer (JQ) | "Siapa pelanggan utama Anda?" | Opsional | JQ |
| 8 | Customer needs | "Kenapa pelanggan biasanya mencari yang seperti ini?" | Opsional | F12 |
| 8a | Buyer considerations (JQ) | "Apa yang dipertimbangkan pelanggan saat memilih?" | Opsional | JQ |
| 9 | Service channels (workbench `service` screen) | (workbench copy) | Yes | F10 |
| 10 | Market (not for location focus) | "Di mana pelanggan Anda berada?" | Yes | F9 |
| 11 | Competitors | "Ini yang mungkin dibandingkan dengan Anda" | See R-18 | F11 |
| 11a | Differentiator (JQ) | "Apa yang membedakan bisnis Anda?" | Opsional | JQ |
| 12 | Public fact | "Apa yang tidak boleh salah dipahami tentang brand Anda?" | Opsional | F12 |
| **Chapter 4** | **Periksa** | | | |
| 13 | Review: the single confirmation | "Ini yang akan Nuave audit" | — | F5, F13, F14 |
| 14 | Question review (unchanged) | (today's screen) | — | F17 |

JQ adds the target customer, buyer considerations and differentiator
screens to chapter 3 in the order above (decided by Alfred (delegated),
2026-10-02);
until JQ those answers lived on the review screen (R-20).

## Requirements

**Navigation and state**

- **R-01:** One question per screen, in the order above. Screens 3–13 show
  the chapter progress. Buttons: entry (1) has `Periksa`; reading (2) has
  none; screens 3–12 have `Kembali` and `Lanjut`; review (13) has `Kembali`
  and `Sudah sesuai — buat pertanyaan audit` (R-21); question review (14) is
  unchanged. Browser Back behaves like `Kembali`.
- **R-02:** Every prepared proposal arrives already selected and carries
  exactly one of `Dari website Anda`, `Saran Nuave`, or `Dari Anda`, as
  today. Any owner change makes it `Dari Anda` (F5).
- **R-03:** `Lanjut` is disabled only while a required answer on that screen
  is missing or invalid, by today's rules: a category; at least one offering
  (except product focus); the product target; location name **and**
  address; at least one service channel; market reach and areas under
  R-16 (including the eight-area cap); a name when "named competitors" is
  chosen (R-18). Optional screens are labelled `Opsional` and never block. The
  prototype's `need` map is not the contract (F1, F12).
- **R-04:** Answers on screens 3–12 are working answers, saved in the
  session: a refresh returns to the same screen with the same answers. A
  refresh on review (13) returns to review with the same answers, as today's
  summary does. A refresh during reading (2) returns to entry with the name
  and website still filled and a note that the check was interrupted;
  nothing runs again until the owner presses `Periksa` (as today, a new
  check is a new preparation). Nothing is confirmed until the review action
  (R-21).
- **R-05:** Changing an earlier answer keeps the later answers it does not
  invalidate. Switching focus keeps today's retention of the whole-brand
  market (`retainedBrandReach`, `retainedBrandAreas`). Switching focus also
  sends the owner through the category screen again before review: a
  category the owner typed stays selected; a suggested category stays only
  if it is also a suggestion for the new focus; otherwise the new focus's
  first suggestion is pre-selected, or the prepared main category when that
  focus has no suggestions.

**Entry, reading and brand**

- **R-06:** The entry keeps both fields, business name and website or
  Instagram (F2). No copy offers Google Maps (F16).
- **R-07:** The reading screen shows step-by-step progress while the
  existing identity and preparation calls run. It claims no result before
  they return. Synthetic mode stays visibly labelled.
- **R-08:** An unreadable or unsafe website stays an error on the entry
  screen, as today. A thin website continues, with today's no-usable-text
  note shown on the brand-confirm screen (F15).
- **R-09:** The brand-confirm screen shows the typed name, the discovered
  name when different, and the website. `Ubah nama` corrects the name and
  keeps every other answer (today's inline correction). `Kembali` goes to
  entry with both fields filled. There, changing only the name keeps the
  preparation and every answer, runs no new call, and returns to brand
  confirm with the name labelled `Dari Anda`. Changing the website resets
  preparation and prepares again (F4).

**Focus and target**

- **R-10:** The focus screen shows cards for whole brand, one location, and
  one product or service. Whole brand is pre-selected and labelled
  `Saran Nuave` (F6). The one-location card appears only when preparation
  found at least one published location; otherwise the screen offers a
  secondary link to enter a location by hand (F7).
- **R-11:** The location screen lists the found locations (name and address)
  to pick one, and offers a manual form in which both name and address are
  required (the workbench's manual panel, F7).
- **R-12:** The product screen lists the prepared offerings to pick one, or
  lets the owner type one, as today.

**Business details**

- **R-13:** The category screen shows up to three suggested categories that
  fit the chosen focus, the prepared one pre-selected, plus "write your own"
  (F18). With no suggestions, it shows the prepared category and "write your
  own".
- **R-14:** The offerings screen, for whole-brand or location focus, is
  editable (remove, add, at least one). For product focus, the audit input
  stays the chosen product alone, as today, and the rest of the catalogue is
  shown read-only as context (F8).
- **R-15:** The service-channel screen offers the four choices: at your
  location, at the customer's location, delivered, used online. At least
  one is required; prepared channels arrive selected (F10).
- **R-16:** The market screen offers the four reach cards and, for
  `sekitar` and `beberapa`, the area choices, under today's rules. It is not
  shown for location focus. `sekitar` needs exactly one area; `beberapa`
  needs one to eight; `seluruh` and `luar` take no areas. Above eight areas,
  `Lanjut` is blocked with a message to remove some; nothing is dropped
  silently. (Today's page has no cap and quietly keeps the first eight; this
  is a tightening.) Spec 011's
  regional limit applies: never pick the first or largest eight areas,
  invent a wider region, or raise the reach to pass the check. An
  unsupported reach stays empty for the owner to choose. There is no skip
  rule (F9).

**Customers and competitors**

- **R-17:** The customer-needs screen is optional. Prepared needs appear as
  tappable chips, plus "add your own". This replaces today's
  semicolon-separated text field (F12).
- **R-18:** The competitor screen offers three choices: named competitors
  (suggestions plus "add", up to five), "no direct competitor", and "don't
  know yet" (F11). When preparation suggests competitors, "named" arrives
  selected with those names (up to five), labelled `Saran Nuave` (founder,
  2026-09-27); with no suggestions, "don't know yet" is selected. Removing
  the last name keeps "named" selected and blocks `Lanjut` with a message
  to add a name or pick another choice. Adding a sixth name is blocked with
  a message, never dropped. (Today both cases change silently: the last
  removal switches to "don't know yet" and extra names are dropped at
  confirmation. These are tightenings.) Otherwise `Lanjut` never blocks on
  this screen until JQ decides otherwise.
- **R-19:** The public-fact screen stays optional, with today's privacy
  check.
- **R-20:** Target customer, buyer considerations and differentiator are
  retained meanings with dedicated optional chapter-3 screens (JQ): prepared
  values arrive selected with their source label, `Lanjut` never blocks on
  them, owner edits become `Dari Anda`, each review row's `Ubah` opens its
  screen and returns to review, and the answers reach the frozen context.
  No slice may remove them, or the code that passes them on (plan §5, JQ).

**Review and questions**

- **R-21:** The review screen is the only confirmation. It reads back every
  answer with its source label. Each row has `Ubah`, which opens that screen
  and returns to review. The focus row is the exception: a focus change goes
  focus → location or product screen when needed → category → review
  (R-05). It includes an editable "Nama lain" (aliases) row
  and the `Lihat sumber` links (F13, F14). The action keeps today's exact
  label, `Sudah sesuai — buat pertanyaan audit`, and calls today's
  confirmation and freeze unchanged. If a required answer is missing, the
  review points to the screen that needs it; the separate clarification
  stage is removed.
  - Amended 2026-11-08 by [Spec 026](../026-business-names/SPEC.md) Part A
    (A-01 to A-03): a name or alias that reads like a search phrase carries
    a short note and stays the business's label. Approval needs at least
    one confirmed name that does not read like a search phrase. Until there
    is one, the "Nama lain" row asks for a name customers know, the action
    stays inactive, and the confirmation and the server refuse it. The names
    the website reading finds, sub-brands included, appear in the "Nama
    lain" row as suggestions the owner taps to add, instead of pre-filled
    aliases. While one is not added, the review's "Nama" says so and points
    to `Ubah`, without blocking approval (founder, 2026-11-08).
- **R-22:** Edited aliases are frozen as `identity.aliases` (up to twelve),
  pass today's privacy check, and are used by the existing question
  screening. No other frozen-context field changes meaning.
  - Amended 2026-11-08 by [Spec 026](../026-business-names/SPEC.md) Part A
    (A-03, A-04): `identity.aliases` holds only the names the owner added,
    typed or tapped from the suggestions; nothing becomes an alias without
    that tap. The limits (twelve names, 160 characters each, no duplicates)
    and the saved shape are unchanged. The suggestions stay in the prepared
    reading; the intake gains no field.
- **R-23:** Question review, audit start, the run and the report are
  unchanged (F17), except R-30's question-failure recovery and runtime format
  refinement. The old summary page is removed once the review screen
  exists; `/audit` stays the only intake.

**Preparation**

- **R-24:** Preparation stays one identity check plus one extraction call.
  Its output gains: (a) up to eight locations the business publishes, each
  with name and address; (b) up to three category suggestions for the whole
  brand; (c) one short category suggestion per offering, for product focus.
  Locations must be published by the business; none are inferred.
  Category suggestions are Nuave's own suggestions: they carry `Saran Nuave`,
  never `Dari website Anda`. The prepared main category keeps today's label.
  Location focus uses the whole-brand suggestions (founder, 2026-09-27).
- **R-25:** The privacy check covers every new input and prepared value, as
  today (F14).
- **R-26:** Any slice that changes what the session stores (for example the
  preparation shape in J3, or the stages in J2 and J7) bumps the stored
  version, so a session saved before that slice restarts at entry. It never
  crashes or loads a mixed state.

**Quality**

- **R-27:** Each screen works with the keyboard, moves focus to its heading
  on arrival, and fits a 320 px wide phone with no sideways scrolling.
  Customer copy is Indonesian (`docs/VOICE.md`).
- **R-28:** Each slice extends `tests/e2e/journey.ts` and the matching
  `verify-nuave` feature, and the whole path passes in synthetic mode.
- **R-29:** J3 adds a clearly labelled rich test preparation (fictional
  business, every prepared field filled, including locations and category
  suggestions) that tests and `verify-nuave` can select, like today's
  `richDraft` stub in `tests/e2e/new-intake-journey.spec.ts`. The default
  synthetic preparation ("no facts extracted") stays unchanged.

**JZ question-generation reliability refinement (approved 2026-10-04)**

- **R-30:** Alfred, acting under delegated founder authority, approves only
  the following A+B correction. It is the explicit bounded exception to
  Spec 010's unchanged-instruction exclusion and this spec's unchanged-
  generation boundary; historical Specs 009/010 are not rewritten.
  Spec 009's verbatim source, research method, three sections and ten-question
  acceptance remain authoritative. R-24 extraction is unchanged.
  - Question-generation errors exposed by the public API and UI use fixed Indonesian messages selected from allowlisted status/reason/code, never provider/transport/exception prose or extractor excerpts. Non-success public responses redact provider-controlled failure text, rejected content and restricted diagnostics/identities, while preserving structured classification, validated accounting and explicit identity-redaction semantics. Exact internal provenance and restricted evidence policy stay unchanged. Preflight refusal and uncertain execution remain distinct. The incomplete alert and remount-safe prospective retry notice remain unchanged.
  - Reject every non-`stop` completion, even complete-looking ten-question
    text marked `length`. No repair, fallback, partial pack or automatic retry.
  - For structured failed reason `incomplete`, show exactly, with `role=alert`:
    “Penyusunan 10 pertanyaan belum selesai. Jawaban Anda tetap tersedia dalam
    sesi ini. Coba siapkan pertanyaan lagi.” Never select this copy by parsing
    provider prose or expose raw finish codes/diagnostics in this alert.
  - Keep `Coba siapkan pertanyaan`. Whenever the retry action is offered in
    the current server-selected live mode, show beside it:
    “Mencoba lagi mengirim permintaan baru dan dapat menambah biaya penggunaan AI.”
    This is a notice about the next explicit request, not a claim about a
    previous attempt. Derive it from the existing server-provided `live` prop,
    including after reload/remount, independently of transient errors and
    historical transport/cost. Omit this live-cost notice in synthetic mode.
    Preserve interruption handling and all attempt history. No new persisted
    discriminator or diagnostics are required.
  - Preserve selections, frozen JQ values/origins, attempt history and the
    in-flight guard. Back/reload/remount/double clicks never send again.
    One explicit retry sends questions only; audit start remains explicit.
  - Normalize usage before early rejection, consistently on success/failure:
    each supplied token field is a nonnegative finite safe integer or null;
    absent/malformed usage is null. Preserve zero, infer no totals, coerce no
    values and derive no billing. Keep exact identities, model mismatch,
    provider contact and separately validated settled billing; unknown cost
    stays unknown. Optional failed-outcome diagnostics allow only usage,
    known finish code or `other`/`missing`, HTTP status and instruction version.
  - Only the already-configured owner-only `response-*.outcome.json` sidecar
    may receive these diagnostics under its existing gate/permissions. No
    evidence directory means no filesystem attempt. Do not enable capture,
    broaden raw-body handling or add session/export/database/log/analytics
    persistence, diagnostic schemas/versions or retention promises.
  - Keep `DIRECT_TEN_SOURCE_BODY` and its recovered reference byte-for-byte
    unchanged, plus all current count/no-quota/all-unnamed amendments. Append
    exactly this runtime-only addendum through `glmDirectTenWriterInstruction()`:

    ```text
    Runtime output-format refinement — concise-v1:
    Keep the three section headings exactly as specified, in the same order. Do not add a preamble, closing paragraph, extra section, table or code fence.
    In ## 1. Market interpretation, use exactly the four existing labelled bullets: Category; Likely customer decision situations; Common decision dimensions; Target-brand facts that should not be copied too literally. Limit each bullet's content to 20 words, excluding its label. Use concise phrases. State unknowns honestly; do not invent facts or repeat the whole brief.
    In ## 2. Candidate questions, write exactly ten complete Indonesian questions or direct requests on numbered lines 1–10. After each question, provide one Intent pattern: label of 1–4 words. Do not add rationales, scores or explanations. Keep questions natural and concise without changing their meaning or omitting relevant context. Do not force a template, intent mix or distinct-needs quota.
    In ## 3. Self-critique, use exactly three bullets: Strongest; Borderline; Assumptions. Limit each bullet's content to 30 words, excluding its label. Strongest must identify the three strongest question numbers and give a short reason. Borderline must identify any borderline question numbers and a short reason, or explicitly say none. Assumptions must state assumptions caused by missing information, or explicitly say none. Refer to question numbers; do not repeat the question texts. Remain critical rather than defending the output.
    These limits constrain presentation, not the underlying consumer-choice reasoning. Preserve the research principles, source examples, openness, no-quota amendment and all-unnamed rule.
    ```

  - Version only the runtime instruction as
    `glm-direct-ten-2026-09-18-concise-v1`; method/pack/session versions stay
    unchanged. These are generation guidance, not parser caps or output
    trimming. Optional intent-label parsing remains valid. Frozen request
    hashes bind the new bytes; old authorizations must fail `request_changed`.
  - Keep glm-5.3-flash, endpoint, `low`, `max_tokens=4096`, non-streaming,
    180000 ms wait, one call per explicit attempt, rate limits and accounting.
    No token increase, model/provider change, continuation or new call.
    This reduces avoidable ancillary output pressure, not a guarantee against
    truncation or proof of its live cause. Founder successful-result approval
    stands; independent correction review, merge and deployment are complete.
    Qualified JZ acceptance is recorded in [VERIFICATION.md](./VERIFICATION.md#final-jz-closeout);
    canonical documentation review/merge remains parent-owned.

## Failure and recovery

- **Website unreadable, unsafe or blocked:** error on entry; nothing
  prepared is kept (R-08).
- **Preparation fails or times out:** the reading screen returns to entry
  with today's message; typed name and website are kept.
- **Privacy stop:** today's calm message on the screen with the problem
  input; nothing is saved from it.
- **Refresh or tab restore mid-journey:** same screen, same working answers;
  during reading, back to entry with the fields kept (R-04). A session
  stored before a slice changed the stored shape restarts at entry (R-26).
- **Question generation fails:** unchanged except the approved R-30 handling.
- Never fill a missing required answer from a guess, a larger area, or a
  default the owner did not see.

## Evidence, data, privacy, and cost

- Source labels stay row-level and truthful (R-02).
- Locations are public business addresses the website publishes (AGENTS rule
  11). No personal data is added.
- Cost: no new call. The one extraction call returns a little more text,
  inside today's per-call limits and the USD 5 per-session ceiling.
- Agents make no live AI call without a named founder approval. The founder's
  own runs (JZ) are the live check for R-24.

## Acceptance criteria

- **AC-01:** In synthetic mode, an owner goes from entry to question review
  through screens 1–13 in order, each showing the buttons R-01 lists for it
  and, on 3–13, the chapter progress (R-01).
- **AC-02:** With the rich test preparation (R-29), every required screen
  arrives with its answer selected and the owner reaches review by tapping
  `Lanjut` only (R-02, R-03). The default synthetic preparation stays empty,
  so drives on it fill each required screen.
- **AC-03:** Each required screen blocks `Lanjut` when its answer is
  removed, and each optional screen never blocks (R-03).
- **AC-04:** Refreshing on any screen from 3 to 13 returns to it with the
  same answers. Refreshing during reading returns to entry with both fields
  filled, the interruption note shown, and no new call until `Periksa`
  (R-04).
- **AC-05:** `Ubah nama` on brand confirm keeps every later answer. So does
  `Kembali` to entry followed by a name-only change, with no new
  preparation call. Changing the website resets preparation (R-09).
- **AC-06:** With no found locations, the location card is hidden and the
  manual link still leads to a form that requires name and address. With
  found locations, picking one fills both (R-10, R-11).
- **AC-07:** Under product focus, the offerings screen shows the rest of the
  catalogue read-only and the frozen offerings are the chosen product only
  (R-14).
- **AC-08:** The market screen enforces the `sekitar`, `beberapa`,
  `seluruh` and `luar` rules, blocks a ninth area with a message, and is
  absent under location focus (R-16).
- **AC-09:** With suggested competitors, "named" arrives selected with
  them, labelled `Saran Nuave`; without, "don't know yet" is selected. Each
  of the three choices freezes distinctly. Removing the last name keeps
  "named" and blocks `Lanjut`; a sixth name is blocked (R-18).
- **AC-10:** Target customer, buyer considerations and differentiator each
  have a dedicated optional screen: prepared values arrive selected with
  provenance, empty `Lanjut` is allowed, owner edits freeze with `owner`
  origin, and review `Ubah` opens the screen and returns to review (R-20).
- **AC-11:** On review, every `Ubah` returns to review, except focus, which
  follows the R-05 route before returning. An edited alias
  reaches `identity.aliases`. The confirmation label is exact (R-21, R-22).
- **AC-12:** The frozen context for the same answers is the same as today's,
  apart from edited aliases (R-22).
- **AC-13:** Sensitive text in any new input is stopped with today's message
  (R-25).
- **AC-14:** `npm run verify` passes, and `verify-nuave drive all` passes
  with no unexpected external requests (R-28).
- **AC-15 (judgment, founder, JZ):** on real businesses, the journey feels
  like the prototype, loses nothing today's intake asks, and every nuance
  decision F1–F18 is visible.
- **AC-16:** After a focus change, the owner passes the category screen
  again: an owner-typed category stays; a suggestion from the old focus is
  replaced unless the new focus also suggests it (R-05).
- **AC-17:** A session stored before a slice that bumped the stored version
  restarts at entry without an error (R-26).
- **AC-18:** R-30's focused offline regressions prove rejection of complete,
  empty and partial `length` responses; normalized valid/absent/malformed/zero
  usage and honest separate billing/contact/identity; exact recovery copy,
  prospective current live/synthetic notice before and after remount, without
  classifying historical billing/transport, and interruption distinction; frozen JQ preservation
  through duplicate clicks/remount/explicit retry without preparation/audit
  sends; exact addendum/version with unchanged core hash/request settings,
  sparse/rich labelled fixtures and frozen-hash rejection; no disk when unset
  and restricted allowlisted sidecars only when configured. Run focused tests
  and `npm run verify`; require independent exact-head review and green CI
  before separate merge approval. No new full journey drive or live efficacy
  measurement is required by this bounded correction. Full-spec Verified and
  JZ closeout remain parent-owned, not implied by this acceptance criterion.
  The approved PR121 security extension also requires full serialized-error
  sentinel regressions, fixed copy for every defined failure/preflight category,
  hostile bypassed-serializer UI tests, explicit failed-identity redaction,
  internal fidelity and unchanged success, accounting uncertainty without
  partial packs/extra sends, and the canonical offline gate. Fresh independent
  exact-head review, required CI and parent-verified thread disposition are
  required before a separate merge decision; earlier PASS is not transferable.

## Delivery slices

One PR each, in this order. Each keeps the whole path working: new screens
come before a shrinking version of today's summary page, which becomes the
review screen in J7. R-02, R-03, R-25, R-26, R-27 and R-28 apply to every
screen in every slice.

| Slice | Contents | Requirements | Size |
|---|---|---|---|
| **J2** | Screen frame (per-screen state, `Kembali`/`Lanjut`, chapter progress, refresh restore), entry copy, reading screen, brand confirm. Then continue to today's summary. Also fix the stale `src/lib/intake/README.md`. | R-01, R-04, R-06–R-09, R-26–R-28 | M |
| **J3** | Preparation additions: locations and category suggestions in the same call; the rich test preparation; tests. No screens. | R-24, R-25, R-29 | M |
| **J4** | Focus, location and product screens. | R-05 (market retention), R-10–R-12 | M |
| **J5** | Category, offerings, service channels and market screens. | R-05 (category after a focus change), R-13–R-16 | M |
| **J6** | Customer needs, competitors and public fact screens. | R-17–R-19 | S–M |
| **J7** | Review replaces the summary and the clarification stage; editable aliases; JQ answers held on review. | R-20–R-23 | M |
| **JQ** | Screens for target customer, buyer considerations and differentiator — optional, as decided 2026-10-02. | plan §5, JQ | S–M |

## Open questions

None. The founder answered the draft's three questions on 2026-09-27
([decision log](../../docs/DECISION_LOG.md#2026-09-27--spec-013-open-questions-answered)):

1. **Location-focus categories:** a location uses the whole-brand
   suggestions (R-24).
2. **Competitor default:** Nuave's suggested names arrive selected as
   `Saran Nuave` (R-18).
3. **Copy:** the prototype's Indonesian headings and helper text for Stage
   1; the founder reviews final wording at JZ.

## Implementation notes

- `SmartSummary.tsx` holds the right control for most screens (market rules
  with retention, three-way competitors, service checkboxes, offerings,
  name correction). Lift those into per-screen components rather than
  rewriting them.
- The unused PR #58 journey (`IntakeJourney.tsx`, `screens-bab*.tsx`) has
  the per-screen mechanics (Back history, review-edit return), but runs on
  the old state format. Use it as a parts donor only.
- `SmartSession.stage` gains the per-screen states; bump the stored version
  (R-26).

## Verification record

**Verified with documented evidence exceptions**, accepted by Alfred under
delegated founder authority on 2026-10-04. This supersedes the partial/JQ-
outstanding footer as current status, not the frozen slice results.

- Canonical evidence: [final JZ closeout](./VERIFICATION.md#final-jz-closeout),
  including composite AC dispositions and explicit exceptions.
- J2–J7/JQ and bounded R-30 correction independently reviewed and merged;
  [PR121](https://github.com/yasir-mukhtar/nuave_v0.2/pull/121) deployed.
- Reviewed implementation: `7aa6fc9a08d141ecab03ff98e05a06408ade405d`.
- Merged deployment: `d7a2f50fddafae222eb62dbabaec5497010743b8`.
- Canonical documentation closeout: [PR #122](https://github.com/yasir-mukhtar/nuave_v0.2/pull/122#issuecomment-5979454013),
  independently reviewed `0338f72`, merged `613f1b3`. No new live run,
  S0/Stage 2 or outside-user access is authorized.
