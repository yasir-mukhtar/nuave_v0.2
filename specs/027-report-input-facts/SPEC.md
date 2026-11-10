# Spec 027: The report uses the competitor facts Nuave already saves

> Status: **Draft**
> Owner: Orchestrator (Report v3 session); drafted by Claude on
> `claude/inspiring-tesla-yox17h` (equal to main `bf4adafd`)
> Updated: 2026-11-10
> Implements: the founder's decision of 2026-11-09, "Report inputs: two
> code-only changes approved, one parked"
> ([decision](../../docs/DECISION_LOG.md#2026-11-09--report-inputs-two-code-only-changes-approved-one-parked)).
> Comes after Spec 025 Part A (merged 2026-11-09, #224).

Allowed statuses: **Draft**, **In review**, **Approved**, **Implementing**,
**Verified**, and **Superseded**.

## Required context

Read in order:

1. `AGENTS.md`, working rules 6 to 12 and the founder-approval list.
2. `docs/DECISION_LOG.md`, 2026-11-09 "Report inputs".
3. `docs/AUDIT.md`: "Verify sources and conflicts" (L182-183: no competitor
   fact and no business appearance from a name-only match) and the screen
   and PDF rule (L395-410).
4. `docs/REPORT_V3_PLAN.md` §4, rules 1 to 8.
5. `specs/025-report-v3-phase-0/SPEC.md`: G-01, G-03, G-04, G-07
   (L241-277), A-05 (L409-427), A-08, B-02 (the worksheet's Pesaing tab).
6. `specs/024-report-pdf-design/SPEC.md`: the page table (L174, Pesaing),
   G-03, G-05, S-04 (L522-535), the budget table (L277-284), Q-3.
7. `specs/026-business-names/SPEC.md`: G-01 (`readsLikeSearch`) and B-01's
   rules 1 to 4.
8. `specs/021-report-v2/SPEC.md`: C-01, C-02 and B-01.
9. Code (line numbers on `bf4adafd`):
   - what is saved per listing: `src/lib/checks/listings.ts`
     (`BusinessListing` L14-23, `chatgptListings` L94-117, `googleListings`
     L119-158); `src/lib/checks/chatgpt.ts` (`ChatGptFacts.listings`
     L50-52); `src/lib/checks/google.ts` (`GoogleCheck.listings` L60, set
     at L194-216);
   - the saved block: `src/lib/audit/two-source-report.ts`
     (`CompetitorFact` L109-121, `competitors` L165-172,
     `TwoSourceWriterFacts` L303-330);
   - building it: `src/lib/orders/two-source.ts` (`twoSourceSetup` L85-108,
     `twoSourceWriterFacts` L293-315, `writerFactsFromBlock` L319-347,
     the `competitorFacts` call L503-507, `competitorAnswers` L526-554,
     `richest` and `details` L557-574, `competitorFacts` L591-671);
   - the writer: `src/lib/audit/two-source-writer.ts` (Rule 1 L75-76,
     Rule 3 L78, `competitor_reasons` L102, `takeaways` L103, Numbers L114,
     the user message L190-225); the count checker in
     `src/lib/audit/two-source-report.ts` (`refersToOwner`,
     `competitorIn`, L990-1060); `src/lib/audit/quote-check.ts`
     (`repairQuotes`);
   - the owner's competitors: `src/lib/audit/direct-ten-context-v2.ts`
     (`comparators` L91-101, `contextNamedComparators` L195-201);
     `src/lib/intake/smart-intake-contract.ts` (defaults L722-737, saved
     L899-907); `src/lib/audit/contracts.ts` (`observed_competitors`
     L582-589);
   - the PDF: `src/lib/audit/report-moment.ts` (`SHARED_ROW_ORDER` L42-49,
     `countsLines` L381-415); `src/app/audit/report/report-v2-data.ts`
     (`competitorRows` L145-183, `savedCompetitorRows` L288, `ratingLine`
     L466-475); `src/lib/report-pdf/page-list.ts` (`pdfInput` L300-323,
     Pesaing shown L679-684); `src/lib/report-pdf/fixed-text.ts`
     (`countOf` L293-295, `COMPETITORS` L336-351);
   - cost: `src/lib/spending/spend-worst-case.test.ts`;
     `src/lib/audit/models.ts` (`CLAUDE_WRITERS` L152-164).

Do not load: `archive/`, superseded plans, `experiments/` other than
`experiments/report-v3-poc/` for reference.

## Problem

Evidence, read on `bf4adafd`:

- **The writer sees names only.** Nuave saves, for each other business, the
  answers that name it, the ChatGPT answers that showed it as a business
  card, its website, rating and review count (`CompetitorFact`,
  two-source-report.ts L109-121). It saves the same for the clinic
  (`competitors.own`, L171). The Pesaing page already prints the rating and
  reviews (`ratingLine`). But the writer's facts keep only the names:
  `writerFactsFromBlock` returns `businesses: others.map((fact) =>
  fact.name)` (two-source.ts L345), and the writer's message passes only
  that (two-source-writer.ts L215). So the writer cannot say what the page
  beside its text shows.
- **The rating has no source.** `details` (two-source.ts L565-574) takes the
  rating and reviews of the richest listing from both sources together. The
  saved fact does not say whether a ChatGPT card or a Google listing showed
  it.
- **The owner's competitors are not counted.** The intake asks which
  businesses customers compare the clinic with, up to five names
  (direct-ten-context-v2.ts L91-101). The report never shows them:
  - `competitorFacts` is fed only the names the providers listed
    (two-source.ts L503-507);
  - businesses with no mention are dropped before the writer
    (two-source.ts L322-324);
  - the owner's names reach the writer only inside the raw
    `confirmed_context`.

  So an owner who named "Klinik X" never learns that AI named it in 0 of
  10 answers.
- **An older count exists but is hidden.** `observed_competitors`
  (contracts.ts L582-589) counts the owner's names in ChatGPT answers only,
  with a different word rule (`containsIdentity`, letters and digits only),
  and drops a name with no answer. It is saved in every report and shown on
  no two-source page.

Interpretation: the writer can describe the businesses AI names with the
facts the report already prints, and the owner can see where the
businesses they chose stand, with no new data and no new provider call.

## Desired outcome

- The report's text may state a business's rating, review count, website
  and ChatGPT cards exactly as the saved report records them, with their
  source, and never as a reason.
- The PDF shows each competitor the owner chose, with its count per source,
  "0 dari 10" included.

## User and situation

The clinic or hospital owner reads the PDF after the audit. They chose up
to five competitors in the intake and expect to see how those fared.

## Scope

- **Part A, the writer reads the saved facts (one PR).** The writer's facts
  gain each business's listing facts and the clinic's own; new reports save
  which source showed each rating.
- **Part B, the owner's competitors, counted (one PR).** New reports save a
  count per source for each competitor the owner chose. The writer reads it.
  One function gives the PDF and the worksheet the rows, and a hook places
  them on the Pesaing page.
- The document changes these need ("Changes to other documents").

## Non-scope

- **Parked by the founder:** an intake screen asking where the clinic is
  listed and what changed recently.
- Any new provider call, page read or lookup of a competitor. A competitor
  the providers did not list gets no rating, reviews or website.
- The frozen web report (Spec 025 G-04; PDF design plan D-1 option A). It
  shows nothing new.
- Rewriting any saved report. Reports saved before this spec keep their
  data and their PDF.
- The Pesaing page's template and layout: the Spec 024 design session builds
  them (T-01).
- Changing A-05, A-06 or G-07 of Spec 025 (Q-2).
- Removing or changing `observed_competitors`.
- Changing the intake's competitor screen.

## Founder questions

Each has a recommendation. The founder answers before approval.

- **Q-1. Where do the owner's competitors show?**
  Recommendation: on the PDF's Pesaing page, as a small block under the
  bars, and in the worksheet's Pesaing tab once Spec 025 Part B ships. Not
  on the frozen web report. Not on the moment page or Ringkasan, which are
  already full.
- **Q-2. Does a chosen competitor join A-05's counts line and A-06's
  average?**
  Recommendation: no. A-05 and A-06 count the businesses the providers
  listed (Spec 025 G-07), and Part A's tests fix them. A chosen name that is
  also a listed business shows the same number in both places (N-03). One
  that is not listed shows only in the block.
- **Q-3. Which chosen names are not counted?**
  Recommendation: a name that reads like a search phrase (Spec 026 G-01),
  one shorter than three characters, and one that is the clinic's own name
  or its branch (Spec 026 B-01 rule 2). They show "Tidak dihitung" instead
  of numbers. Names made only of descriptive words ("Klinik Gigi Depok")
  are counted, as Spec 026 counts the clinic's own. A stricter rule would
  be a second test, which Spec 026 G-01 forbids.
- **Q-4. How may the writer use ratings and reviews?**
  Recommendation: in key findings and recommendations only. Each value is
  one business's own, copied exactly, with the source that showed it
  ("di kartu ChatGPT", "di Google"). Never a total, an average or a count
  across businesses (plan rule 2). Never "tertinggi", "terbanyak" or
  "paling". Never a reason AI named or skipped anyone. Takeaways, intros
  and the moment caption do not use them, because "what favoured businesses
  have in common" with a rating in it reads as a cause.
- **Q-5. How does `AUDIT.md` L182-183 apply?**
  It says no competitor fact and no business appearance may come from a
  name-only match. Spec 021 Part C already counts appearances by whole-word
  name matching. A chosen competitor has no provider listing, so its count
  rests on the name alone.
  Recommendation: amend L182-183 to say what is allowed. A count of
  answers whose text holds a name as whole words is shown as "jawaban yang
  menyebut namanya", never as a claim about the business. A rating, review
  count or website comes only from a provider's own listing (N-03).
- **Q-6. A writer test before merge?**
  Recommendation: yes. One production writer run on each of the two saved
  orders (NV-3WDSAY and NV-8XAPUF), after Part B, with the founder's
  go-ahead. The founder reads the text for causes and rankings. Estimated
  cost: about USD 1.35 per order, USD 2.70 in all (see "Cost").
- **Q-7. The fixed text.** Approve the strings in "Proposed fixed text", or
  change them.

## Experience

On the Pesaing page of a new report's PDF, under the bars, the owner sees
"Pesaing yang Anda pilih". Each business they chose is one row, in the
order they chose them: the name, then "ChatGPT 0 dari 10, Google 0 dari 6".
A name Nuave could not count reads "Tidak dihitung" with a short reason.
Nothing is ranked. The findings may say, for example, "Di kartu ChatGPT,
Klinik X tercatat dengan rating 4,8 dan 1.240 ulasan".

## Requirements

### Part 0: rules for every requirement

- **G-01 Counts.** Every count is per source, with its own denominator:
  completed ChatGPT answers (N) and AI Overviews with text (Z), as the
  source cards count them (Spec 018 R-19). It equals the same count on
  Pesaing, in A-05's lines and in the worksheet (Spec 025 G-01, G-03).
  The two sources are never added together. A denominator of 0 reads
  "Tidak diuji" (Spec 024 G-03).
- **G-02 Counts, not rankings.** No rank number, score, "tertinggi",
  "terbanyak", "paling" or order by a listing fact (plan rule 4). The
  chosen rows keep the owner's order.
- **G-03 No causes.** No text says a rating, review count, website or card
  explains why AI named or skipped a business. Not "fewer reviews is why AI
  skipped you" (plan rule 3; writer Rule 3; Spec 023 R-09).
- **G-04 Sources apart.** A rating or review count is always stated with
  the source that showed it, and never merged with the other source's.
- **G-05 Old reports.** Nothing saved is rewritten. The renderer branches on
  the presence of a field, never on a date. A report saved before this spec
  renders, on the web and in the PDF, exactly as before. The protected
  snapshots (`two-source-report.test.tsx.snap`) and Spec 024 AC-T2 pass
  unchanged.
- **G-06 Privacy.** No phone number or email address in any new field, in
  the writer's input or in the PDF (Spec 018 R-28). Websites reach the
  writer without query or fragment. No patient data is read or saved. No
  new data is collected and nothing new goes to a provider other than the
  writer, which already reads the confirmed context.
- **G-07 Fixed text.** Every new customer string goes in Spec 024's
  fixed-text file, without a dash (Spec 024 G-05, AC-G4), and needs the
  founder's approval (Q-7).

### Part A: the writer reads the saved facts

- **A-01 Facts per business.** `writerFactsFromBlock` adds, for each other
  business it sends today (one or more answers), and in the same order:
  - `cards`: the ChatGPT answers (prompt ids) that named it and showed it as
    a card;
  - `website`: the saved website, without query or fragment, or null;
  - `rating` (value and maximum), `reviews`, and `rating_source`
    (`"chatgpt"`, `"google"` or null), as saved.

  `businesses` stays a list of names, so the checkers that read it are
  unchanged.
- **A-02 The clinic's facts.** It adds `own`, built the same way from
  `competitors.own`.
- **A-03 The rating's source is saved.** For new reports, `details` saves
  `rating_source` beside `rating`: the source of the listing it took the
  rating from. The block's version becomes `nuave-two-source-v4`. On a v2
  or v3 block (a Spec 026 C-04 correction), `rating_source` is null and the
  writer gets the rating with no source, so the instructions forbid stating
  it (A-04).
- **A-04 Instructions.** The writer's instructions change as Q-4 decides:
  - Rule 1 also allows facts from the new fields;
  - a new rule: a listing fact is what one source's page showed about one
    business; copy the value exactly, with its source; never a total, an
    average, a count across businesses, a rank or a superlative; never a
    reason; never state a rating whose source is null;
  - takeaways, intros and the moment caption use no listing fact.
- **A-05 Number check.** A sentence in any writer field that holds
  "rating", "ulasan" or "bintang" and a number is checked by code:
  - every such number must equal a rating value or review count of a
    business the sentence names, or of the clinic when it refers to the
    owner, in `id-ID` format ("4,8", "1.240") or plain digits;
  - the sentence must hold no word of `CAUSE_MARKERS` and none of
    "tertinggi", "terbanyak", "paling".

  A failing sentence is listed for the one revision and dropped after it,
  as an unfound quotation is (`repairQuotes`). The order never fails for
  it.

### Part B: the owner's competitors, counted

- **N-01 The names.** `twoSourceSetup` adds the chosen names:
  `contextNamedComparators(intake.context)`, at most five, in the owner's
  order, only when the comparators' mode is "named". Names Nuave proposed
  and the owner kept count as chosen; the intake records one origin for the
  whole list (smart-intake-contract.ts L722-737).
- **N-02 Not counted (Q-3).** A chosen name is shown but not counted when:
  - it reads like a search phrase (`readsLikeSearch`, Spec 026 G-01);
  - it is shorter than three characters (`findNames` ignores it);
  - it equals one of the clinic's confirmed names, or holds a matching name
    as whole words (Spec 026 B-01 rule 2).

  A name that holds a phone number or an email address is left out
  entirely: not counted, not saved, not shown.
- **N-03 How it is counted.** Over the answers `competitorFacts` reads
  (`competitorAnswers`):
  - a name whose key (trimmed, single-spaced, lower case) equals a saved
    `competitors.others` row takes that row's answer ids. Pesaing, A-05 and
    the block then show one number;
  - every other counted name is found with `findNames` in that answer's
    text, together with the clinic's own names for that source (as
    `competitorFacts` reads them) and the other counted chosen names, but
    not the listed businesses' names. So "Erha" inside "Erha Clinic Kelapa
    Gading" counts for Erha. Whole words, longest first, once per answer;
  - `competitorFacts` itself is unchanged, so no listed business's ids
    change;
  - a chosen row carries no rating, reviews or website. A chosen name that
    is a listed business shows those on its listed row only (Q-5).
- **N-04 Saved.** New reports save `two_source.competitors.chosen`: one
  entry per chosen name, in order, with `name`, `counted`, and the
  `chatgpt` and `google` answer ids (empty when 0 or not counted). Absent
  when the owner chose no names (modes "category-alternatives" and
  "unknown") and on every older report.
- **N-05 The writer reads it.** The writer's facts gain `chosen`: the same
  entries. The count checker reads each counted chosen name as it reads
  another business (per question and source, and in `refersToOwner`), so
  "Klinik X muncul di 0 dari 10 jawaban ChatGPT" is checked. Competitor
  reasons and the intros still name only `other_businesses` (Spec 025
  A-08).
- **N-06 One function.** One exported function returns the chosen rows from
  a saved block: name, counted, and the count and denominator per source.
  It returns null when `chosen` is absent. The PDF and the worksheet use it
  (Spec 025 G-03).
- **N-07 Hooks for the Pesaing page.**
  - The Pesaing page is shown when competitor rows exist or `chosen` holds
    an entry (page-list.ts L679-684; Spec 024 page table).
  - The block holds, in this order: the heading, the lead line, then one row
    per chosen name: the name and `COMPETITORS.rarerCounts` (already
    approved: "ChatGPT 0 dari 10, Google 0 dari 6"), or the not-counted
    line. No bars, no rating, no rank.
  - Its height counts in Pesaing's budget (Spec 024 S-04, Q-3 option (a)):
    at most five rows and the lead line.

### Template ownership

- **T-01.** This spec gives the data (A-03, N-04), the function (N-06), the
  page rule and order (N-07) and the proposed strings. The Spec 024 design
  session builds the block's template, its place on the page and the
  continued-page split, in its own PR or as a Part of Spec 024, and adds
  the strings to the fixed-text file. Until then, Part B's data is saved
  and read by the writer, and the PDF shows nothing new.

### Proposed fixed text (Q-7)

For the Pesaing page block, written with `docs/VOICE.md` and the
`bahasa-indonesia-luwes` checker:

| Id | Text |
| --- | --- |
| PS-1 heading | Pesaing yang Anda pilih |
| PS-2 lead | Bisnis yang Anda pilih saat mengisi data. Angka di sampingnya menghitung jawaban AI yang menyebut namanya. |
| PS-3 not counted | Tidak dihitung. Namanya bisa tertukar dengan nama lain di jawaban AI. |
| (approved) counts | `COMPETITORS.rarerCounts`: "ChatGPT 0 dari 10, Google 0 dari 6"; "Tidak diuji" at 0 |

"Pesaing" fits: the owner chose these businesses (VOICE §2). No string names
a cause, a rank or what patients do.

### Changes to other documents

Each change is made in the PR named and reviewed there.

| Document | Change | PR |
| --- | --- | --- |
| `docs/DECISION_LOG.md` | Answers to Q-1 to Q-7; this spec's approval | This spec's PR |
| `docs/AUDIT.md` | L182-183 per Q-5 | Part B |
| Spec 018 R-28, Spec 021 B-01 | The writer also reads each business's saved listing facts and the chosen competitors' counts | Part A, Part B |
| Spec 023 | The writer's Rule 1, the listing-fact rule and A-05's check | Part A |
| Spec 025 | G-07: chosen names are not recorded businesses (Q-2); B-02: the worksheet's Pesaing tab also lists N-06's rows | Part B |
| Spec 024 | Page table: Pesaing is shown when competitor rows or chosen rows exist; S-04 gains the block; the budget table gains it | Spec 024 design session (T-01) |
| `specs/README.md`, `docs/NOW.md` | This spec's entry and status | This spec's PR |

## Failure and recovery

- **No listing facts for a business:** its fields are null. The writer says
  nothing about them.
- **A rating's source is unknown** (an older block): the writer gets null
  and may not state it (A-03, A-04).
- **A writer sentence fails A-05:** sent back once, then dropped. The order
  never fails for it.
- **The owner chose no names:** no `chosen` field, no block.
- **Every chosen name is not counted:** the block shows each with PS-3.
- **A source has no completed answers:** that source reads "Tidak diuji".
- **Never:** a rating without its source, a sum of the two sources, a
  rank, a cause, a rating on a chosen row from a name match, or a change to
  a saved report.

## Evidence, data, privacy, and cost

- **Evidence.** Every new number comes from the saved checks by code
  (plan rule 1). Ratings and reviews come only from a provider's own
  listing:
  - ChatGPT cards: `title`, `url`, `rating.value`, `rating.rating_max`,
    `reviews_count` (listings.ts L94-117);
  - Google: `local_pack` with its rating and `votes_count`, and `organic`
    for a website (listings.ts L119-158). Google's listings are kept only
    for names its AI Overview names and for the clinic's own names
    (`googleBusinesses`). So most chosen competitors, and every business
    ChatGPT named without a card, have no rating.
- **What older reports lack.**

  | Saved block | Has | Lacks |
  | --- | --- | --- |
  | v1 (before Spec 021 Part C) | names only | all listing facts, `competitors`, `chosen` |
  | v2 (Spec 021 Part C) | `competitors` with website, rating, reviews, cards; `competitors.own` | `match_names`, `rating_source`, `chosen` |
  | v3 (Spec 026 Part B) | as v2, plus `match_names` | `rating_source`, `chosen` |
  | v4 (this spec) | all of the above, plus `rating_source` and `chosen` | |

  Their writer has already run, so Part A changes nothing for them. Their
  PDF shows no block (G-05), even where `intake_json` still holds the
  names.
- **Data.** Two new fields in the saved block (A-03, N-04). No new table, no
  new intake field.
- **Privacy.** G-06. The chosen names were typed or kept by the owner and
  passed the intake's safety check (`unsafeConfirmedContext`); N-02 drops
  any that hold contact data.
- **Cost.**
  - Added writer input, estimated at about 45 tokens per business, about 40
    for the clinic, about 50 per chosen name, and about 350 for the new
    instructions. At the cap (20 businesses, five chosen names): about
    1,550 tokens a call. Typical (8 businesses, three chosen): about 900.
  - At Claude Opus 5.5's USD 4 per million input tokens: at most USD 0.0062
    a call, USD 0.019 for the three calls an order may make. Typical: about
    USD 0.007 a report (two calls).
  - `spend-worst-case.test.ts`: the Claude path reserves the
    150,000-token ceiling per call, so the worst case stays USD 4.785.
    Today's request is about 107,000 tokens, well under the ceiling. The
    test's prompt bound for the OpenAI path (`REPORT_PROMPT_CHARACTERS`)
    gains about 7,000 characters, and both its limits (USD 2.00 and USD
    5.00) must still pass.
  - Q-6's writer test: about USD 0.67 a call (107,000 input and 12,000
    output tokens), two calls an order: about USD 1.35 an order, USD 2.70
    for two. It runs only with the founder's go-ahead.
  - No new provider call in production.

## Acceptance criteria

**Part A**

- **AC-A1.** Given a v4 fixture with three businesses (one with a ChatGPT
  card rating, one with a Google listing, one with none) and the clinic's
  own listing, the writer's message holds each one's `cards`, `website`
  (no query), `rating`, `reviews` and `rating_source`, and `own`.
  `businesses` is the same list as before.
- **AC-A2.** Given a business listed by both sources, the saved
  `rating_source` names the source of the listing `details` picked.
- **AC-A3.** Given a v3 block, `writerFactsFromBlock` returns null
  `rating_source` values and does not fail.
- **AC-A4.** A-05 sends back, then drops:
  - "Klinik X punya rating 4,9" when its saved rating is 4,8;
  - "Klinik X punya ulasan terbanyak";
  - "Klinik Anda jarang disebut karena ulasannya sedikit".

  It keeps "Di kartu ChatGPT, Klinik X tercatat dengan rating 4,8 dan
  1.240 ulasan" when those are its saved values.
- **AC-A5.** The instructions hold A-04's rule, and a unit test finds it.

**Part B**

- **AC-B1.** Given chosen names "Klinik X" (in 0 answers), "Erha" (inside
  "Erha Clinic Kelapa Gading" in two ChatGPT answers), and "Klinik Gigi
  Terdekat", the saved `chosen` holds: Klinik X counted with no ids; Erha
  counted with those two ChatGPT ids; the third not counted.
- **AC-B2.** Given a chosen name equal to a listed business, its ids equal
  that row's. Pesaing's bar, A-05's line and N-06's row show the same
  number (Spec 025 G-01).
- **AC-B3.** Adding chosen names changes no `competitors.others` entry and
  no A-05 or A-06 output for the same fixture (byte for byte).
- **AC-B4.** A chosen name that is the clinic's own name or holds its
  matching name ("Sozo Skin Clinic Malang") is not counted. One with a
  phone number is absent from `chosen`.
- **AC-B5.** With Z = 0, N-06's row reads "Tidak diuji" for Google.
- **AC-B6.** The count checker rejects "Klinik X muncul di 2 dari 10
  jawaban ChatGPT" when Klinik X is in 0, and accepts "0 dari 10".
- **AC-B7.** An order with comparators "unknown" saves no `chosen`, and
  its PDF has no block.

**Every PR**

- **AC-E1.** Reports saved before this spec render as before: the protected
  snapshots and Spec 024 AC-T2 pass unchanged.
- **AC-E2.** `spend-worst-case.test.ts` passes at or under USD 5.00.
- **AC-E3.** No new field, writer input or PDF text holds a phone number or
  email address (fixture with both).
- **AC-E4.** `npm run verify` passes, `verify-nuave` runs the journey, and
  one independent verdict covers the exact head (`docs/WORKFLOW.md`).

**Judgment**

- **AC-J1.** If Q-6 is answered yes: the founder reads the two test reports
  and finds no cause, ranking or merged source in any sentence that uses a
  listing fact or a chosen competitor. The cost is recorded.

## Implementation notes

- Part A comes before Part B: both change the writer's facts and its tests.
- Keep `competitorFacts` untouched. The chosen count is a second pass over
  `competitorAnswers`, so N-03's rule cannot move a listed business's count.
- `observed_competitors` stays as it is. It is not shown on any two-source
  page and uses another word rule; the PDF shows only N-06's rows. A later
  change may remove it.
- Spec 026 C-04's correction calls `writerFactsFromBlock` on delivered v3
  blocks. A-03's null source keeps that working.
- The block's version moves from v3 to v4 only for the two new fields. No
  reader compares versions today; readers check fields.
- The Pesaing page already prints `ratingLine` for the top rows, without a
  source. That stays as it is (frozen web report; Spec 024 S-04). Showing a
  source there is a template question for the design session, not this
  spec.
- Plan rule 8 (no comparisons with other clinics) governs text meant for
  publishing. The report is not published, but A-04 and G-02 keep its
  listing facts as plain observations.

## Verification record

Complete after implementation:

- Verification artifact: `specs/027-report-input-facts/VERIFICATION.md`
- Result: Pending
- Date: Pending
- Verified commit or working-tree state: Pending
