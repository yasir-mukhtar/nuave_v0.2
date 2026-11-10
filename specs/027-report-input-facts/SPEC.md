# Spec 027: The report uses the competitor facts Nuave already saves

> Status: **Draft**, revision 2. Revision 2 applies the independent review
> of `0833c3ca` (PASS WITH CHANGES) as the coordinator decided it.
> Owner: Orchestrator (Report v3 session); drafted by Claude on
> `claude/inspiring-tesla-yox17h`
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
3. `docs/AUDIT.md` L182-183 (no competitor fact or appearance from a
   name-only match) and the screen and PDF rule (L395-410).
4. `docs/REPORT_V3_PLAN.md` §4, rules 1 to 8.
5. Spec 025: G-01, G-03, G-04, G-07, A-05, A-08, B-02. Spec 024: the page
   table, G-03, G-05, S-04, the budget table, Q-3. Spec 026: G-01 and B-01.
   Spec 021: C-01, C-02, B-01.
6. Code (line numbers on `bf4adafd`):
   - listings: `src/lib/checks/listings.ts` (`BusinessListing` L14-23,
     `chatgptListings` L97-119, `googleListings` L121-159);
   - the saved block: `src/lib/audit/two-source-report.ts`
     (`CompetitorFact` L109-121, `competitors` L165-172,
     `TwoSourceWriterFacts` L303-330; the count checker's `refersToOwner`
     L681, `competitorIn` L720, `competitorsIn` L730, `perQuestion` L780);
   - building it: `src/lib/orders/two-source.ts` (`twoSourceSetup` L85-106,
     `writerFactsFromBlock` L319-347, the `competitorFacts` call L503-507,
     `competitorAnswers` L526-554, `details` L565-574, `competitorFacts`
     L591-671);
   - the writer: `src/lib/audit/two-source-writer.ts` (Rule 1 L75-76,
     Rule 3 L78, the user message L190-225); `quote-check.ts`
     (`repairQuotes`); `src/lib/audit/report-markers.ts` (`CAUSE_MARKERS`);
   - the owner's competitors: `src/lib/audit/direct-ten-context-v2.ts`
     (`comparators` L91-101, `contextNamedComparators` L195-201);
     `src/lib/intake/smart-intake-contract.ts` (defaults L722-737);
     `src/lib/audit/contracts.ts` (`observed_competitors` L582-589);
   - the PDF: `src/lib/audit/report-moment.ts` (`countsLines` L381-411);
     `src/app/audit/report/report-v2-data.ts` (`competitorRows` L145-183,
     `ratingLine` L466-475); `src/lib/report-pdf/page-list.ts` (Pesaing
     shown L679-684); `src/lib/report-pdf/fixed-text.ts` (`COMPETITORS`
     L336-351).

Do not load: `archive/`, superseded plans, `experiments/` other than
`experiments/report-v3-poc/`.

## Problem

Evidence, read on `bf4adafd`:

- **The writer sees names only.** For each other business Nuave saves the
  answers that name it, the ChatGPT answers that showed it as a card, its
  website, rating and review count (`CompetitorFact`). It saves the same for
  the clinic (`competitors.own`). The Pesaing page prints the rating and
  reviews (`ratingLine`). But `writerFactsFromBlock` returns `businesses:
  others.map((fact) => fact.name)` (two-source.ts L345), and the writer's
  message passes only that (two-source-writer.ts L215).
- **The rating has no source.** `details` (two-source.ts L565-574) takes the
  rating of the richest listing from both sources together, and does not
  save which source showed it.
- **The owner's competitors are not counted.** The intake keeps up to five
  competitor names (direct-ten-context-v2.ts L91-101). `competitorFacts` is
  fed only the names the providers listed (two-source.ts L503-507), names
  with no mention are dropped (L322-324), and the owner's names reach the
  writer only inside `confirmed_context`. An owner who chose "Klinik X"
  never learns that AI named it in 0 of 10 answers.
- **An older count exists but is hidden.** `observed_competitors`
  (contracts.ts L582-589) counts the owner's names in ChatGPT answers only,
  with another word rule, drops names with no answer, and is shown on no
  two-source page.

Interpretation: the writer can state the facts the report already prints,
and the owner can see where the businesses they confirmed stand, with no new
data and no new provider call.

## Desired outcome

- A key finding may state one business's rating, review count or ChatGPT
  card exactly as saved, with its source, and never as a reason.
- The PDF's Pesaing page shows each competitor the owner confirmed, with its
  count per source, "0 dari 10" included.

## User and situation

The clinic or hospital owner reads the PDF after the audit. In the intake
they confirmed up to five competitors and expect to see how those fared.

## Scope

- **Part A, the writer reads the saved facts (one PR).** The writer's facts
  gain each business's listing facts and the clinic's own; new reports save
  which source showed each rating; a code check guards the sentences that
  use them.
- **Part B, the owner's competitors, counted and shown (one PR to main).**
  New reports save a count per source for each confirmed competitor; the
  PDF's Pesaing page shows them. Part B ships together with the Spec 024
  design session's block template, as Spec 025 Part A did with Spec 024
  Part 5 (T-01).
- The document changes these need ("Changes to other documents").

## Non-scope

- **Parked by the founder:** an intake screen asking where the clinic is
  listed and what changed recently.
- Any new provider call, page read or lookup. A competitor the providers did
  not list gets no rating, reviews or website.
- The frozen web report (Spec 025 G-04; PDF design plan D-1 option A).
- Rewriting any saved report.
- The writer discussing the owner's confirmed competitors (N-05).
- Changing A-05, A-06 or G-07 of Spec 025 (Q-2).
- Removing or changing `observed_competitors`.
- Changing the intake's competitor screen.

## Founder questions

Each has a recommendation. The founder answers before approval.

- **Q-1. Where do the owner's competitors show?**
  Recommendation: on the PDF's Pesaing page, as a small block under the
  bars, and in the worksheet's Pesaing tab once Spec 025 Part B ships. Not
  on the web report, which stays frozen.
- **Q-2. Does a confirmed competitor join the counts line on the first page
  (A-05) and the average sentence (A-06)?**
  Recommendation: no. Those count the businesses the providers listed, and
  their tests are settled. A confirmed name that exactly matches a listed
  business shows the same number in both places (G-01).
- **Q-3. Which confirmed names are counted?**
  Spec 026 G-01 defines the one test of a search-phrase name. Spec 026 kept
  names made only of descriptive words ("Bandung Skin Centre") counting for
  the clinic itself, because many are real brands. For a competitor, such a
  name ("Klinik Gigi Depok") may match many unrelated answers.
  - (a) Only search-phrase names and names under three characters show
    "Tidak dihitung".
  - (b) Also every name `looksGeneric` flags (a search phrase, or only
    descriptive words and places) shows "Tidak dihitung".

  Recommendation: (b). A wrong "0" or a wrong "4" for a generic name misleads;
  "Tidak dihitung" does not. Under either option, a name that is the
  clinic's own name or its branch is left out of the block entirely.
- **Q-4. How may the writer use ratings and reviews?**
  Recommendation: in key findings only. One business per sentence. The
  value is copied exactly as the PDF prints it, with the source that showed
  it ("di kartu ChatGPT", "di Google"). The clinic's value never sits next
  to another business's. Never a total, an average, a rank, "tertinggi",
  "terbanyak" or "paling". Never a reason AI named or skipped anyone. Code
  checks this (A-05).
- **Q-5. How does `AUDIT.md` L182-183 apply?**
  It forbids a competitor fact or appearance from a name-only match. Spec
  021 Part C already counts appearances by whole-word name, and a confirmed
  competitor has no provider listing, so its count rests on the name.
  Recommendation: amend L182-183 to say what is allowed. A count of answers
  whose text holds a name as whole words is shown as "jawaban yang menyebut
  namanya", never as a claim about the business. A rating, review count or
  website comes only from a provider's own listing.
- **Q-6. A writer test before Part A goes live?**
  Recommendation: yes, on Part A's head before deploy, with the founder's
  go-ahead and at most USD 5 (about USD 1.50 a report, measured):
  - first check that each order's saved checks hold `listings` and named
    competitors. NV-3WDSAY ran on 2026-10-26, before Part C (#179) saved
    listings, so it may hold none. NV-8XAPUF is checked the same way. An
    order that lacks them is replaced by a newer order the founder picks,
    named in the test record;
  - the founder reads the text for causes, rankings and merged sources;
  - the output stays in `.local-evidence/` and never touches a delivered
    report.
- **Q-7. The block's label.** The intake pre-fills Nuave's suggestions; the
  owner keeps, removes or adds names. It saves one origin for the whole
  list, so "you named them" may be wrong.
  - (a) Wording that depends on the saved origin.
  - (b) One neutral wording: "Pesaing yang Anda konfirmasi".

  Recommendation: (b). One string, always true.
- **Q-8. The fixed text.** Approve the strings in "Proposed fixed text", or
  change them.

## Experience

On the Pesaing page of a new report's PDF, under the bars, the owner sees
"Pesaing yang Anda konfirmasi". Each confirmed business is one row, in the
owner's order: the name, then "ChatGPT 0 dari 10, Google 0 dari 6", or
"Tidak dihitung" with a short reason. Nothing is ranked. A key finding may
say, for example: "Di kartu ChatGPT, Klinik X tercatat dengan rating 4,8 dan
1.240 ulasan."

## Requirements

### Part 0: rules for every requirement

- **G-01 Counts.** Every count is per source, with its own denominator:
  completed ChatGPT answers (N) and AI Overviews with text (Z) (Spec 018
  R-19). The two sources are never added. A denominator of 0 reads "Tidak
  diuji" (Spec 024 G-03). A confirmed name that exactly matches a listed
  business (N-03) shows the same number as that business's Pesaing bar, and
  as A-05's line when that business is named there. No other equality is
  promised.
- **G-02 Counts, not rankings.** No rank, score, "tertinggi", "terbanyak",
  "paling" or order by a listing fact (plan rule 4). Confirmed rows keep the
  owner's order.
- **G-03 No causes.** No text says a rating, review count, website or card
  explains why AI named or skipped a business (plan rule 3; writer Rule 3;
  Spec 023 R-09).
- **G-04 Sources apart.** A rating or review count is always stated with the
  source that showed it. A rating whose source is unknown is not sent.
- **G-05 Old reports.** Nothing saved is rewritten. The renderer branches on
  the presence of a field, never on a date. Reports saved before this spec
  render on the web and in the PDF exactly as before; the protected
  snapshots and Spec 024 AC-T2 pass unchanged.
- **G-06 Privacy.** No phone number or email address in any new field, in
  the writer's input or in the PDF (Spec 018 R-28). No patient data. Plan
  rule 7: no new data is kept beyond what the checks and the intake already
  hold, and nothing new goes to a new provider. The privacy page already
  lists "pesaing" among the business data the owner confirms
  (`src/app/privacy/page.tsx` L157-160), so it needs no change.
- **G-07 Fixed text.** Every new customer string goes in Spec 024's
  fixed-text file, without a dash (Spec 024 G-05, AC-G4), and needs the
  founder's approval (Q-8).

### Part A: the writer reads the saved facts

- **A-01 Facts per business.** `writerFactsFromBlock` adds, for each other
  business it sends today and in the same order:
  - `cards`: the ChatGPT answers (prompt ids) that named it and showed it as
    a card;
  - `website`: the saved website without query or fragment, cut to at most
    120 characters (the origin alone when the path is longer), or null;
  - `listing`: the rating and reviews as the PDF prints them (`ratingLine`,
    for example "Rating 4,8 · 1.240 ulasan"), with `listing_source`
    (`"chatgpt"` or `"google"`), copied from the saved `rating_source`
    (A-03). When that source is null, no `listing` is sent.

  `businesses` stays a list of names, so the checkers that read it are
  unchanged.
- **A-02 The clinic's facts.** It adds `own`, built the same way from
  `competitors.own`.
- **A-03 The rating's source is saved.** New reports save `rating_source`
  beside `rating`: the source of the listing `details` took it from. The
  block version becomes `nuave-two-source-v4`. A v2 or v3 block has no
  source, so its writer facts carry no `listing` (G-04).
- **A-04 Instructions.**
  - Rule 1 also allows facts from `cards`, `website`, `listing` and `own`.
  - A new rule, for key findings only: a listing fact is what one source's
    page showed about one business; copy `listing` exactly, name its source;
    one business per sentence; never the clinic's value next to another
    business's; never a total, an average, a count across businesses, a
    rank or a superlative; never a reason.
  - Every other field (verdict, conclusion, recommendations, plan,
    takeaways, competitor reasons, intros, the moment caption) states no
    listing fact.
- **A-05 Listing check.** Code checks writer sentences:
  - **Listing word:** "rating", "ulasan" or "bintang", also with an
    Indonesian suffix ("ratingnya", "ulasannya", "ulasanmu").
  - **Names a business:** names a business in `other_businesses`, or
    refers to the clinic itself as `refersToOwner` reads it.
  - **Listing number:** a number directly attached to a listing word
    ("rating 4,8", "1.240 ulasan", "5 bintang").
  - **In key findings:** each listing number must equal the value in a
    `listing` sent for the business the sentence names (or `own` when it
    refers to the clinic), as `ratingLine` formats it. A sentence that holds
    a listing word and names a business,
    with or without a number, must hold no word of `CAUSE_MARKERS` and none
    of "tertinggi", "terbanyak", "paling". It names at most one business.
  - **In every other field:** a listing number is rejected (A-04). The word
    checks do not run there, so the playbook's "why" lines in
    recommendations (for example item 4, on asking patients for reviews)
    are untouched.
  - **Never read as listing numbers:** "X dari Y" counts, the "dari 5"
    maximum after a rating, and figures inside a quotation that passes
    `quote-check.ts`.

  A failing sentence is listed for the one revision and dropped after it,
  as an unfound quotation is (`repairQuotes`). A drop that empties a field
  follows the existing repair rules for that field. The order never fails
  for it.

### Part B: the owner's competitors, counted and shown

- **N-01 The names.** `twoSourceSetup` adds the confirmed names:
  `contextNamedComparators(intake.context)`, at most five, in the owner's
  order, only when the comparators' mode is "named". A missing or malformed
  `comparators` field means no names; it never throws.
- **N-02 Left out or not counted.**
  - Left out of the block entirely: a name equal to one of the clinic's
    confirmed names, or holding a matching name as whole words (its branch,
    Spec 026 B-01 rule 2); a name holding a phone number or an email
    address.
  - Shown as "Tidak dihitung": a name under three characters, and per Q-3
    a search-phrase name (a) or every name `looksGeneric` flags (b).
  - Every other name is counted.
- **N-03 How it is counted.** Over the answers `competitorFacts` reads
  (`competitorAnswers`):
  - A counted name whose key (trimmed, single-spaced, lower case) equals a
    saved `competitors.others` row takes that row's answer ids.
  - Only a counted name with no such row goes through a second pass:
    `findNames` over that answer's text, with the clinic's own names for
    that source (as `competitorFacts` reads them) and the other unmatched
    confirmed names, but not the listed businesses' names. Whole words,
    longest first, once per answer.
  - Example: the owner confirmed "Erha"; ChatGPT listed "Erha Clinic Kelapa
    Gading". "Erha" does not equal that row, so it goes through the second
    pass, and an answer that says "Erha Clinic Kelapa Gading" counts for
    "Erha". Its number may differ from that row's; G-01 promises no
    equality here.
  - `competitorFacts` itself is unchanged, so no listed business's ids
    change.
  - A confirmed row carries no rating, reviews or website (Q-5).
- **N-04 Saved.** New reports save `two_source.competitors.chosen`: one
  entry per name kept by N-02, in order, with `name`, `counted`, and the
  `chatgpt` and `google` answer ids (empty when 0 or not counted). Absent
  when the owner confirmed no names and on every older report.
- **N-05 The writer does not discuss them.** Confirmed names never join
  `writer.businesses` or `questions[].businesses`, and the writer's facts
  carry no `chosen` field. The instructions say not to discuss the owner's
  confirmed competitors unless they are in `other_businesses`. The count
  checker is unchanged.
- **N-06 One function.** One exported function returns the confirmed rows
  from a saved block: name, counted, and per source the count and
  denominator. It returns null when `chosen` is absent. The PDF and the
  worksheet use it (Spec 025 G-03).
- **N-07 The Pesaing page.** Ships only with the template (T-01):
  - Pesaing is shown when competitor rows exist or `chosen` holds an entry
    (page-list.ts L679-684). A report with confirmed names and no listed
    business gets a Pesaing page with the block and no empty bar area, and
    never an empty page.
  - The block holds, in order: the heading, the lead line, then one row per
    entry: the name and `COMPETITORS.rarerCounts` (already approved), or the
    not-counted line. No bars, no rating, no rank.
  - Its height counts in Pesaing's budget (Spec 024 S-04, Q-3 option (a)):
    at most five rows and the lead line.

### Template ownership

- **T-01.** The Spec 024 design session builds the block's template, its
  place on the page and the continued-page split, and adds the strings to
  the fixed-text file. Their templates PR merges into Part B's branch, and
  Part B goes to main as one PR, as Spec 025 Part A did. This spec gives the
  data (N-04), the function (N-06), the page rule (N-07) and the proposed
  strings.

### Proposed fixed text (Q-7, Q-8)

Written with `docs/VOICE.md` and the `bahasa-indonesia-luwes` checker:

| Id | Text |
| --- | --- |
| PS-1 heading | Pesaing yang Anda konfirmasi |
| PS-2 lead | Bisnis yang Anda konfirmasi saat mengisi data. Angka di sampingnya menghitung jawaban AI yang menyebut namanya. |
| PS-3 not counted | Tidak dihitung. Namanya bisa tertukar dengan nama lain di jawaban AI. |
| (approved) counts | `COMPETITORS.rarerCounts`: "ChatGPT 0 dari 10, Google 0 dari 6"; "Tidak diuji" at 0 |

No string names a cause, a rank or what patients do.

### Changes to other documents

| Document | Change | PR |
| --- | --- | --- |
| `docs/DECISION_LOG.md` | Answers to Q-1 to Q-8; this spec's approval | This spec's PR |
| `docs/AUDIT.md` | L182-183 per Q-5 | Part B |
| Spec 018 R-28, Spec 021 B-01 | The writer also reads each business's saved listing facts | Part A |
| Spec 023 | Rule 1, the listing rule (A-04) and A-05's check; the rule not to discuss confirmed competitors (N-05) | Part A; Part B |
| Spec 025 | G-07: confirmed names are not recorded businesses (Q-2); B-02: the worksheet's Pesaing tab also lists N-06's rows | Part B |
| Spec 024 | Page table: Pesaing shown when competitor or confirmed rows exist; S-04 and the budget table gain the block | Part B, with the design session (T-01) |
| `specs/README.md`, `docs/NOW.md` | This spec's entry and status | This spec's PR |

## Failure and recovery

- **No listing facts, or no known source:** no `listing` is sent; the
  writer says nothing about it.
- **A writer sentence fails A-05:** sent back once, then dropped under the
  existing repair rules. The order never fails for it.
- **The owner confirmed no names, or `comparators` is malformed:** no
  `chosen`, no block.
- **Every confirmed name is not counted:** each row shows PS-3.
- **A source has no completed answers:** it reads "Tidak diuji".
- **Never:** a rating without its source, a sum of the two sources, a rank,
  a cause, a rating on a confirmed row, an empty page, or a change to a
  saved report.

## Evidence, data, privacy, and cost

- **Evidence.** Ratings and reviews come only from a provider's own listing:
  ChatGPT cards (`title`, `url`, `rating`, `reviews_count`) and Google's
  `local_pack` and `organic` results. Google keeps listings only for names
  its AI Overview names and for the clinic's own names, so most confirmed
  competitors, and every business ChatGPT named without a card, have no
  rating.
- **Older reports.** v1 blocks hold names only. v2 and v3 hold website,
  rating, reviews and cards, but no `rating_source` and no `chosen`. Their
  writer has already run and their PDF shows no block (G-05).
- **Data.** Two new fields in the saved block (A-03, N-04). No new table, no
  new intake field.
- **Privacy.** G-06; N-02 drops any confirmed name holding contact data.
- **Cost.** About 45 tokens per business, 40 for the clinic and 350 for the
  new instructions: at most about 1,300 added input tokens a call (20
  businesses), about 700 typically. At Claude Opus 5.5's USD 4 per million:
  at most USD 0.0052 a call, USD 0.016 for the three calls an order may
  make. `spend-worst-case.test.ts` reserves the 150,000-token ceiling per
  Claude call, so the worst case stays USD 4.785; its OpenAI prompt bound
  (`REPORT_PROMPT_CHARACTERS`) gains about 6,000 characters and both its
  limits must still pass. Q-6's test: at most USD 5. No new provider call in
  production.

## Acceptance criteria

**Part A**

- **AC-A1.** Given a v4 fixture with three businesses (a ChatGPT card
  rating, a Google listing, none) and the clinic's listing, the writer's
  message holds each one's `cards`, `website` (no query, at most 120
  characters), `listing` as `ratingLine` prints it, `listing_source`, and
  `own`. `businesses` is unchanged.
- **AC-A2.** For a business listed by both sources, the saved
  `rating_source` names the source of the listing `details` picked.
- **AC-A3.** Given a v3 block, `writerFactsFromBlock` sends no `listing` and
  does not fail.
- **AC-A4.** A-05 sends back, then drops:
  - in a key finding, "Klinik X punya rating 4,9" when its listing reads
    "Rating 4,8";
  - in a key finding, "Klinik X punya ulasan terbanyak";
  - in a key finding, "Klinik Anda jarang disebut karena ulasannya
    sedikit" (a suffixed listing word, and the clinic as the named
    business);
  - in a key finding, "Ratingnya paling tinggi di antara klinik yang
    disebut" when the sentence refers to Klinik X;
  - in the verdict, "Klinik X tercatat dengan 1.240 ulasan".

  It keeps:
  - in a key finding, "Di kartu ChatGPT, Klinik X tercatat dengan rating
    4,8 dan 1.240 ulasan" when those are its saved values;
  - in a key finding, "ChatGPT menyebut Klinik X di 4 dari 10 jawaban, dan
    kartunya mencantumkan 1.240 ulasan" ("4 dari 10" is not read);
  - a recommendation following playbook item 4: "Minta pasien memberi
    ulasan jujur dan balas setiap ulasan, karena ulasan ikut dinilai
    Google."
- **AC-A5.** The instructions hold A-04's rule, and a unit test finds it.
- **AC-A6.** `scripts/nv-8xapuf-correction/correction.ts` (L583) writes
  `nuave-two-source-v3`, not the new constant. The tests that assert v3
  (`src/lib/orders/two-source-names.test.ts` L503,
  `src/lib/orders/two-source.test.ts` L822, and the fixture in
  `src/lib/audit/report-moment.test.tsx` L91) are updated or kept on
  purpose.

**Part B**

- **AC-B1.** Given confirmed names "Klinik X" (in no answer), "Erha" (the
  text of two ChatGPT answers holds "Erha Clinic Kelapa Gading", a listed
  business), and "Klinik Gigi
  Terdekat", `chosen` holds: Klinik X counted with no ids; Erha counted
  with those two ChatGPT ids; the third not counted.
- **AC-B2.** A confirmed name equal to a listed business takes that row's
  ids, and its block row equals its Pesaing bar. A-05's line shows that
  number only when that business is one of the line's leaders.
- **AC-B3.** Adding confirmed names changes no `competitors.others` entry and
  no A-05 or A-06 output for the same fixture, byte for byte.
- **AC-B4.** A confirmed name that is the clinic's own name, or holds its
  matching name ("Sozo Skin Clinic Malang"), and one with a phone number,
  are absent from `chosen` and from the block.
- **AC-B5.** With Z = 0, N-06's row reads "Tidak diuji" for Google.
- **AC-B6.** An order with comparators "unknown", or with no `comparators`
  field, saves no `chosen`, and its PDF has no block.
- **AC-B7.** The block renders on the PDF's Pesaing page with PS-1, PS-2 and
  one row per entry, matching N-06.
- **AC-B8.** A report with confirmed names and no listed business gets one
  Pesaing page holding the block, with no empty bar area, and the PDF has
  no empty page.
- **AC-B9.** The writer's facts hold no confirmed name that is not in
  `other_businesses`.
- **AC-B10.** The instructions hold N-05's rule not to discuss confirmed
  competitors, and a unit test finds it.

**Every PR**

- **AC-E1.** Reports saved before this spec render as before: the protected
  snapshots and Spec 024 AC-T2 pass unchanged.
- **AC-E2.** `spend-worst-case.test.ts` passes at or under USD 5.00.
- **AC-E3.** No new field, writer input or PDF text holds a phone number or
  email address (a fixture with both).
- **AC-E4.** `npm run verify` passes, `verify-nuave` runs the journey, and
  one independent verdict covers the exact head (`docs/WORKFLOW.md`).

**Judgment**

- **AC-J1.** If Q-6 is answered yes: the founder reads the test reports and
  finds no cause, ranking or merged source in any sentence that uses a
  listing fact. The orders used and the cost are recorded.

## Implementation notes

- Part A comes first; Q-6's test runs on its head before deploy.
- Keep `competitorFacts` untouched; N-03's second pass reads
  `competitorAnswers` on its own.
- `observed_competitors` stays as it is and is not shown; it uses another
  word rule. A later change may remove it.
- Spec 026 C-04's script reads `writerFactsFromBlock` on delivered v3 blocks
  and must keep writing v3 (AC-A6).
- No reader compares block versions today; readers check fields.
- The Pesaing page already prints `ratingLine` without a source for the top
  rows. That stays; showing the source there is the design session's call.
- Plan rule 8 (no comparisons with other clinics) governs text for
  publishing. The report is not published, and A-04 keeps the clinic's value
  apart from others' anyway.

## Verification record

Complete after implementation:

- Verification artifact: `specs/027-report-input-facts/VERIFICATION.md`
- Result: Pending
- Date: Pending
- Verified commit or working-tree state: Pending
