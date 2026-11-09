# Spec 025: Report v3 Phase 0, the report leads with the evidence

> Status: **Approved** by the founder on 2026-11-08
> ([decision](../../docs/DECISION_LOG.md#2026-11-08--approve-spec-025-report-v3-phase-0)),
> revision 7. The founder answered Q-1 to Q-7 on 2026-11-07, all as
> recommended, and on 2026-11-08 judged the prototype "Lanjut" (go), agreed
> to the five changes it found and confirmed Appendix A as G-08 reworded it
> ("Prototype result"). Part A follows Spec 024 Parts 1 to 3.
> Part A merged on 2026-11-09 (PR #224, with Spec 024 Part 5); the blind
> test (A-14) passed. Part B (the worksheet) is next.
> Owner: Orchestrator (Report v3 session)
> Updated: 2026-11-08. The founder's four answers of 2026-11-08
> ([decision](../../docs/DECISION_LOG.md#2026-11-08--spec-025-part-a-four-answers-before-the-build))
> amend A-05, A-06, A-07, A-09, A-13 and AC-A8. Part A's build also amends
> A-03 (the business's line when no sentence holds its name) and A-04 (the
> caption's checker and the markers' file), each marked "Part A build", and
> brings the code line references up to date.
> Implements: [`REPORT_V3_PLAN.md`](../../docs/REPORT_V3_PLAN.md) Phase 0
> (P0.0 to P0.8 and P0.10). P0.9 is [Spec 024](../024-report-pdf-design/SPEC.md)
> Parts 1 to 3; the page templates for this spec's data are Spec 024 Part 5.
> Founder decisions it relies on: F-2 and F-10, re-confirmed on 2026-11-07
> (plan §4 rule 12); F-13, decided on 2026-11-07.
> Order (plan §4 rule 11): the P0.0 prototype and the founder's verdict on it
> come before this spec is approved. Customer text fits a clinic and a
> hospital alike (G-08; founder, 2026-11-07).

Allowed statuses: **Draft**, **In review**, **Approved**, **Implementing**,
**Verified**, and **Superseded**.

## Required context

Read in order:

1. `AGENTS.md`, working rules 6 to 12 and the founder-approval list.
2. `docs/REPORT_V3_PLAN.md`: §3 (the Gate 1 row), §4 rules 1 to 14,
   "Approval and alignment" (with "Format of the report PDF" and "Counts on
   the PDF pages"), the F-decision table, Phase 0, and "Before Gate 1: the
   claims count".
3. `specs/024-report-pdf-design/SPEC.md`: Part 0 (the page table, G-01 to
   G-09, the word budgets, the fixed-text file), Part 2 S-06 to S-08, Part 4b
   and Part 5.
4. `specs/021-report-v2/SPEC.md`: B-02 to B-06, "Rekomendasi" and P-02; its
   `PLAN.md`, "the rule for old reports".
5. `specs/023-report-writing-quality/SPEC.md`: R-03, R-08, R-09, R-15 and the
   quotation rule.
6. `specs/018-search-grounded-chatgpt-google-audit/SPEC.md`: R-16 to R-19 and
   R-28.
7. `docs/AUDIT.md` (screen and PDF, recommendations, counts) and
   `docs/content/report/PLAYBOOK.md`.
8. Code: `src/lib/audit/two-source-report.ts`, `types.ts` (the writer
   schemas), `two-source-writer.ts`, `two-source-writing.ts`, `quote-check.ts`,
   `report-playbook.ts`, `find-names.ts`; `src/lib/checks/chatgpt.ts`;
   `src/lib/orders/two-source.ts`; `src/app/audit/report/report-v2-data.ts`;
   `src/lib/spending/spend-worst-case.test.ts`;
   `scripts/report-writer-test/style.ts`.

Do not load: `experiments/report-v2-poc/`, `archive/`, superseded plans.
`experiments/report-v3-poc/` is a reference for content and counts only, not
product code.

## Problem

Today's two-source report is an honest mirror: it shows what ChatGPT and
Google's AI Overview said to ten questions, which businesses they named, and
what to do. Three things are missing for the owner (plan §1, Appendix A):

- **What it means.** The founder preferred proof A on 2026-11-07 because its
  sentences say what a result means; the report's sections open with counts,
  not with meaning (plan §4 rule 14).
- **Who does what, and how long it takes.** Spec 021 removed the owner and
  completion boxes from recommendations, while `AUDIT.md` (L447-448) still
  asks that every action have "an owner and completion check". F-2 brings
  them back from the playbook, never from the writer.
- **A way to track the work.** There is no worksheet.

Evidence: the founder's 2026-11-06 benchmark and the two proofs of concept
(`experiments/report-v3-poc/`). Interpretation: owners act on a report that
says what a result means for them and who should do each step.

## Desired outcome

A new two-source report's PDF opens with the moment a patient asks, shows each
source's counts side by side with one plain sentence on why they matter,
introduces Pesaing and Celah topik with a conclusion, tags each recommendation
with who usually does it, roughly how long it takes, how to check it and its
official basis, puts the owner's decisions inside the eight-week plan, and
explains how to read its numbers. The owner can download a worksheet whose
numbers equal the report's and whose status lists and progress count work in
Excel and Google Sheets.

## User and situation

The owner or manager of a clinic, a hospital or another health business who
bought a two-source audit (Spec 018) opens the PDF from the web report's "Unduh PDF" button and the
worksheet from "Unduh Lembar Kerja" (Spec 024 Part 4b). They want to know
where they stand, what it means, and what to do first, and to hand steps to
staff or a web vendor.

## Scope

- **P0.0, before approval:** a mock judged by the founder (scope per Q-6);
  and, before Gate 1, the claims count (plan "Before Gate 1").
- **Part A (one PR, with Spec 024 Part 5's templates for it):** the report
  data for P0.1 to P0.8: code-built parts (the moment, the counts side by
  side, the average-names sentence, the reading guide lines, the playbook
  tags and the basis line) and writer parts (the moment caption, the page
  intros, the owner's decisions, the playbook item of each recommendation).
- **Part B (one PR, with Spec 024 Part 4b and Part 5's Lembar Kerja page):**
  the worksheet, first version (P0.10).
- The document changes these need (see "Changes to other documents").

## Non-scope

- The web report. It stays frozen at Spec 021 v2 (design plan D-1 option A),
  except Spec 024 Part 4's line and Part 4b's button.
- Page templates, type, colour, page breaks and delivery: Spec 024.
- Phases 1 to 3: the fact check, the website check, competitors' pages, the
  source map, the kit, the stability sample, and Titik awal's later numbers.
- New data: no new provider call, no new question, no new intake field.
- The owner's answer to "Apa yang membuat bisnis Anda berbeda?". Phase 0 does
  not use it, so F-5 is not needed here (plan §4 rule 14); it waits for P2.3.
- Counts the report does not save: recommendations of other businesses, and a
  Google "direkomendasikan" count (plan "Counts on the PDF pages").
- An "impact" tag, a "do this first" tag, a "most named" label, a target, a
  forecast, a promised date, or any line on what patients do (F-2, D-7,
  rule 14).
- Changing the order hold or the writer's token allowance (F-10).
- Two problems the prototype found in the saved lists of businesses: one
  business under two spellings (in NV-3WDSAY, a doctor's practice with and
  without a space after "dr."), and a clinic's own branch, listed on its own
  site, that the owner did not confirm as one of its names (in NV-8XAPUF),
  so that it counts as another business. Both are fixed elsewhere: the first
  where code records the names, since the frozen web report shows them too;
  the second in the intake step where the owner confirms the business's names
  (founder, 2026-11-08). Phase 0 counts what the saved report records.
  [Spec 026](../026-business-names/SPEC.md) covers the second; the first is
  postponed (Spec 026 B-03).

## Decisions this spec relies on

| Decision | State | Used for |
| --- | --- | --- |
| F-1 | Approved 2026-11-07 | The plan |
| F-2 | Re-confirmed 2026-11-07 | Playbook tags (P0.6) and the basis line (P0.7) |
| F-10 | Re-confirmed 2026-11-07 | Spending stays under the USD 5.00 hold |
| F-13 | Decided 2026-11-07, option A | The worksheet button (Spec 024 Part 4b) |
| F-5 | Not used in Phase 0 | Waits for P2.3 |
| Prototype verdict (P-01) | "Lanjut", 2026-11-08, with its five changes agreed | A-05, A-09, A-12, Non-scope |

This spec's PR records the re-confirmation of F-2 and F-10, and the
prototype verdict, in `DECISION_LOG.md`.

## Founder questions

Each had a recommendation. **The founder answered all seven on 2026-11-07:
"Setuju semua", every one as recommended.** The founder also asked that the
language fit hospitals as well as clinics (G-08).

- **Q-1. Screen and PDF.** `AUDIT.md` asks that the web report and the PDF
  "show the same facts" (L401-403, L464-465). With D-1 option A, Phase 0's new
  parts appear only in the PDF. **Recommended:** amend `AUDIT.md`: "The PDF may
  hold sections the frozen web report does not. A fact shown in both is the
  same in both, from the same saved report." Spec 024's data line (L766-768)
  is read the same way for Part 5, by a reviewed change (see "Changes to other
  documents").
- **Q-2. The playbook lines (F-2).** Approve, once, the Indonesian "Biasanya
  oleh", "Perkiraan waktu", "Cek" and "Rujukan" lines for the nine playbook
  items (Appendix A). **Recommended:** approve as drafted. Confirmed again on
  2026-11-08 as G-08 reworded them.
- **Q-3. Reports already delivered.** Spec 024 Q-11 gives every two-source
  report the designed PDF on its next download. Should the code-built Phase 0
  parts (the moment page with its fallback line, the counts side by side, the
  average-names sentence, the reading guide lines) appear on those reports
  too, and should "Unduh Lembar Kerja" work for them? These parts and the
  worksheet come from data every two-source report already holds, and
  nothing is rewritten. **Recommended:** yes to both. Writer parts appear only
  on reports written after Part A ships. If the answer is no, these parts and
  the button turn on only for reports with a `nuave-two-source-writing-v2`
  block (A-01).
- **Q-4. Which answers can be the moment.** **Recommended:** both sources,
  ChatGPT answers and Google AI Overviews with text, chosen by A-02.
- **Q-5. The blind test.** The writer change is tested as Spec 023's last
  round was (Spec 023 L720-725): Opus 5.5 medium with pages, before vs after,
  on NV-3WDSAY and NV-8XAPUF, one pair each (four reports); the founder scores
  blind. **Recommended:** pass when the after writer wins both pairs and no
  report fails the safety gate (R-15's list, plus G-02's: what patients do,
  money figures, promised dates); spending cap USD 10 (about USD 5 expected,
  plan §7); the founder runs it or approves the run. This also answers
  Spec 023's open Q-5 for the new fields only: cause markers, amount words and
  lines on what patients do send a new field back once (A-04, A-08); the
  existing fields keep today's checks.
- **Q-6. The prototype's scope.** The plan's P0.0 mocks the sections of
  Phases 0 to 2 on NV-3WDSAY and NV-8XAPUF, with their page text and plain page
  loads (plan L409-429). **Recommended:** mock Phase 0's sections only, now;
  Phases 1 and 2 get their mocks before their own specs (rule 11), since proof
  B already showed them on real answers. The founder runs the read-only export
  or approves its run.
- **Q-7. Worksheet counts.** The plan asks that the proof's "status lists,
  formulas and colours" survive in the product (plan L499-502); the proof's
  summary counts are live formulas. **Recommended:** write every count as a
  value from the same functions as the PDF (rule 13), so it always equals the
  report and is tested without a spreadsheet engine; keep live formulas only
  where the owner works (status, dates, progress). The owner never edits
  results. The other answer keeps live counts, matched by exact name against a
  hidden helper sheet with one row per answer and business.

## Experience

The owner opens the PDF. After Ringkasan comes **"Saat calon pasien
bertanya"**: one real question, the businesses that answer names (the first
five, then "dan N bisnis lain"), the line "Klinik Anda: tidak disebut" (or the
answer's sentence about the clinic), one sentence on what it means, and, per
source, the other business named in the most answers beside the clinic (both
names when two are tied, only their number when more are), with
denominators. Under them, one sentence per source says how many businesses
an answer names on average. The full answer is in the Lampiran page the
moment names.

Pesaing and Celah topik open with one sentence that states a conclusion.
Each recommendation on Rencana and Langkah carries one line of small tags
(who usually does it, roughly how long, how to check it) and a "Rujukan"
line with the official basis. On Penutup, a plan step may carry "Keputusan
Anda: …". Cara membaca laporan explains what was asked, where, when and how
many times, what "disebut", "direkomendasikan" and "dikutip" mean and who
decides each, which businesses the report records, and what ten questions
cannot show, in about 100 words.

From the web report, "Unduh Lembar Kerja" downloads an Excel file with five
tabs. The owner fills in who does each step, by when, and its status; the
progress count updates itself.

All customer text is Indonesian and follows `docs/VOICE.md` and the writing
guide. "Klinik Anda" follows `two_source.subject` ("Bisnis Anda" otherwise,
Spec 018 AC-20). Fixed strings live in Spec 024's fixed-text file and are
approved in the review of the PR that adds them (Spec 024 D-7).

## Requirements

### Part 0: rules for every requirement

- **G-01 Counts.** Every count is computed by code from the saved report, per
  source, with its denominator, and equals the same count elsewhere in the PDF
  and the worksheet (plan rules 2 and 4; "Counts on the PDF pages"; Spec 024
  G-03). No sum of the two sources.
- **G-02 Meaning.** The moment caption and the page intros start with what a
  result means for the clinic (rule 14). No writer text states a cause, what
  patients do, how many are lost, a money figure, a promised date or result,
  or what "most people search" beyond a monthly figure in the facts (rule 3;
  Spec 023 R-09; D-7). Owner decisions are actions and start with a verb
  (A-07).
- **G-03 One source.** The PDF and the worksheet read the same saved report
  through the same functions; the worksheet makes no model call (rule 13).
  The PDF and the worksheet share one sort that follows `sortRows` with the
  "id" locale, so a browser and the server order rows the same way; the frozen
  web report's `sortRows` stays as it is, so on an exact tie the web page may
  order two rows differently from the PDF, with the same counts.
- **G-04 Old reports.** Nothing saved is rewritten (rule 5; Spec 021 "rule
  for old reports"). The renderer branches on the presence of fields, never on
  dates. The protected snapshots of reports saved before Spec 018 pass
  unchanged. Code-built parts follow Q-3.
- **G-05 Privacy.** No phone number or email address in any new field, the
  writer's input or the worksheet (rule 7; Spec 018 R-28).
- **G-06 Fixed text.** Every new customer string that is not saved data goes
  into Spec 024's fixed-text file, with no dash except in ranges (Spec 024
  G-05, AC-G4), and no line on what patients do.
- **G-07 Recorded businesses.** "Businesses named" means the businesses the
  saved report records: the names ChatGPT tagged as brand entities or cards,
  and the businesses Google's page listed, at most 10 per source
  (`chatgptBusinesses`; two-source.ts L451-463). Each answer's names are found
  in its text with `findNames` over both sources' lists and the clinic's own
  names, as `competitorFacts` finds them (`competitorRows` for reports saved
  before Spec 021 Part C). The clinic counts as recorded in an answer that
  names it. The full answer may name more; the reading guide says so (A-12).
  Amended 2026-11-08 by [Spec 026](../026-business-names/SPEC.md) Part B:
  the clinic's names in the moment and in the counts are its matching names
  (`two_source.match_names`); reports saved before Part B use every
  confirmed name.
- **G-08 Clinics and hospitals.** Every new customer string, fixed text and
  playbook line fits a clinic and a hospital alike. It names the business
  only through `two_source.subject`'s noun (Spec 018 AC-20), and otherwise
  uses words such as "layanan", "admin", "manajemen" and "situs Anda", never
  "klinik" on its own. How the subject noun covers hospitals is decided
  elsewhere, not in this spec (founder, 2026-11-07).

### P0.0 Before approval

- **P-01 Prototype.** The founder judges a mock built with this spec's rules
  on NV-3WDSAY and NV-8XAPUF, scoped per Q-6. Data: the report-writer test's
  read-only export (`scripts/report-writer-test/README.md`, step 1), which the
  founder runs or approves; everything stays in `.local-evidence/`, never in
  Git. Writer parts in the mock are written by hand under G-02 and checked by
  the same rules. The founder's verdict ("go", "revise" or "re-plan") is
  recorded in this spec's PR; "revise" changes this draft before approval.
- **P-02 Measuring.** The mock measures, on NV-3WDSAY, the moment page,
  Penutup with decisions, Cara membaca with A-12's lines, Rencana and Langkah
  with tags, Pesaing and Celah topik with intros. The budgets in A-04, A-07
  and A-08 hold unless a page is over its box at 1.5 times (Spec 024 Q-3);
  then they are lowered in this draft or, when the check can run only on
  Part A's templates, by a reviewed change to this spec before Part A merges
  (AC-A14).
- **P-03 Claims count.** Free and without code: on the founder's orders, count
  the claims AI made about the clinic and how many could be compared with its
  own pages. The result goes into the Gate 1 record (plan "Before Gate 1").

**Prototype result (2026-11-08)**

- **What ran.** The mock covered Phase 0 on NV-3WDSAY (saved before Part A,
  so code-built parts only) and NV-8XAPUF (with its writer parts written by
  hand under G-02), from the read-only export, which stays in
  `.local-evidence/`. Its counts equal NV-8XAPUF's saved competitor counts
  (15 of 15; NV-3WDSAY saved none), and the hand-written caption, intros and
  decisions pass A-04, A-07 and A-08's checks.
- **Measured (P-02), in words.** The moment page 90 (NV-3WDSAY) and 123
  (NV-8XAPUF); caption 19 of 25; intros 23 and 15 of 25; longest decision 9
  of 10; longest tag line 26; longest Rujukan line 20; Penutup with its
  decisions 99; A-12's first draft 151. The mock was a content page, not the
  PDF layout, so the 1.5 times box check (Spec 024 Q-3) runs on Part A's
  templates (AC-A14); A-04, A-07 and A-08's budgets stay unless it fails, and
  a failure lowers them by a reviewed change to this spec before Part A
  merges.
- **Verdict:** "Lanjut" (go). The founder agreed to the five changes the
  mock found and confirmed Appendix A:
  1. one business under two spellings: fixed elsewhere (Non-scope);
  2. ties in the counts line: A-05 names two tied businesses and gives only
     the number when more are tied (in NV-3WDSAY ten businesses tie at one
     answer each, and the old rule named one by alphabet);
  3. the clinic's own branch counted as another business: fixed elsewhere
     (Non-scope);
  4. a recommendation that bundles several playbook items (NV-8XAPUF's
     sixth covered items 6, 8 and 9): one item per recommendation (A-09);
  5. A-12's lines cut to about 100 words (A-12).

### Part A: the report data (P0.1 to P0.8)

**Versions**

- **A-01.** Reports written with Part A save the writer block as
  `nuave-two-source-writing-v2`, with the fields of A-04 (with the moment's
  `prompt_id` and source), A-07, A-08 and A-09. A v1 block keeps rendering as
  today. Code-built parts are computed when the PDF or worksheet is made and
  never saved (Spec 024 G-07).

**The moment (P0.1)**

- **A-02 Choice.** One shared function picks the answer, from the writer's
  facts before the writer call and from the saved report when the PDF is
  made; both give the same answer for the same order. Eligible: completed
  answers with text, meaning ChatGPT answers and Google checks with an AI
  Overview; never a failed check or a "not shown" result. Among eligible
  answers where the clinic is not named (Spec 018 R-16; a site cited without
  the name counts as not named), pick the one with the most recorded
  businesses (G-07); break ties by the question's monthly searches (none
  counts as 0), then by question order, then ChatGPT before Google. If none
  of them has a recorded business, there is no moment page. If the clinic is
  named in every eligible answer, pick the first, in question order with
  ChatGPT first; the page then shows even when that answer has no other
  recorded business.
- **A-03 Content.** The page holds:
  - the question as asked, and its source;
  - the other recorded businesses in the order they first appear
    (`findNames` positions), the first five, then, only when more than five
    other businesses are recorded, "dan N bisnis lain", or "dan bisnis lain" without N when that
    source's saved list holds 10 names (the cap); when there is none, "Tidak
    ada bisnis lain yang tercatat di jawaban ini.";
  - the clinic's line: "Klinik Anda: tidak disebut" (with "Situs Anda dikutip
    tanpa nama" when the site is cited); or, when the clinic is named, the
    answer's first sentence that names it (`sentences()`,
    two-source-report.ts L1246), with Markdown marks and citation brackets
    removed as the appendix shows the answer (`answerPlainText` in
    `report-moment.ts`, tested against the appendix's text; Part A build), copied exactly, at most 40
    words (`words()`, two-source-writing.ts L80; a longer sentence is cut at a
    word end with "…", one cut, under the quotation rule); when the first
    mention is in ChatGPT's appended card block ("Bisnis yang ditampilkan
    ChatGPT:", chatgpt.ts L135-157), the fixed line "Klinik Anda tampil di
    kartu bisnis ChatGPT." instead; when the saved result says the answer
    names the clinic but no sentence holds one of the names the PDF reads
    (a search-phrase name one of its cards carried, Spec 026 B-01), the
    card line when the cards hold the name, else the "named" fallback line
    of A-04 (Part A build, 2026-11-08);
  - "Jawaban lengkap: Lampiran A<n>", the appendix page of that question
    (Spec 024 Part 3).
- **A-04 Caption.** Code passes the chosen `prompt_id` and source to the
  writer, which adds one sentence on what that answer means for the clinic
  (G-02): at most 25 words, no digits, no quotation of any other answer. Code
  checks it with the quotation check against that one answer, and with the
  count checker (`twoSourceWritingViolations`, two-source-report.ts
  L1443-1514; for the caption, `momentCaptionViolations`, Part A build)
  reading every
  clause against that one answer only. A clause
  with a whole-sample word (the checker's `ABSOLUTE` pattern, L421-422, such
  as "mana pun" or "sama sekali", or "semua" or "pernah") is still read
  against the whole source, so "tidak disebut di jawaban mana pun" is caught
  when another answer names the clinic. The rule that a finding names
  "ChatGPT" or "Google" (L1457-1466) does not apply to the caption. Code sends
  the caption back once (Spec 023's one revision) for: a count violation; a digit; an amount word ("Rp", "rupiah", "ribu", "juta",
  "miliar"); a cause or guarantee marker; a line on what patients do
  ("pasien memilih", "pasien pergi", "pasien beralih", "kehilangan pasien");
  or more than 25 words. The marker, amount and patient lists live in one
  file in `src/lib/audit/`, which the report-writer test imports; today's
  `CAUSE_MARKERS` moves there from `scripts/report-writer-test/style.ts`
  (the file is `src/lib/audit/report-markers.ts`; Part A build). If it still fails, or if the
  saved `prompt_id` and source differ from the answer A-02 picks when the PDF
  is made, the page shows the fixed fallback: "Jawaban ini menyebut bisnis
  lain, tetapi tidak menyebut Klinik Anda." or "Jawaban ini menyebut Klinik
  Anda." The order never fails for it.

**The counts side by side (P0.2)**

- **A-05.** For each source with a denominator above 0, code builds one line
  from the saved counts: the other recorded business named in the most
  answers of that source, with its count, and the clinic's count, over that source's
  denominator: completed ChatGPT answers (N), and for Google the AI Overviews
  with text (Z), as the source cards count them (Spec 018 R-19). The units are
  the source cards' own (`SourceCard`, TwoSourceReport.tsx L234-237):
  "jawaban" for ChatGPT and "ringkasan AI" for Google, for example "Di
  ChatGPT, <nama> muncul di 8 dari 10 jawaban; Klinik Anda di 4." No "most
  named" label. When two businesses share the most answers, the line names
  both, in the shared sort's order (G-03): "Di ChatGPT, <A> dan <B>
  masing-masing muncul di 4 dari 10 jawaban; Klinik Anda di 1." When three or
  more share it, the line gives their number and no names: "Di ChatGPT, 4
  bisnis lain masing-masing muncul di 2 dari 10 jawaban; Klinik Anda di 3."
  (founder, 2026-11-08). When that source's saved list holds 10 names (the
  cap), the number reads "setidaknya <k> bisnis lain", as A-03 and A-06 treat
  the cap. A source with no other recorded business, or with Z = 0, has no
  line; its source card already says why. A report with no moment page
  (A-02) shows no counts line, since the line sits on that page (founder,
  2026-11-08).

**Why it matters (P0.3)**

- **A-06.** For each source where at least two answers name a recorded
  business (an answer that names only the clinic counts), code writes one
  sentence in the source card's unit: "<A> dari <N>
  jawaban ChatGPT menyebut bisnis yang tercatat; satu jawaban itu rata-rata
  menyebut <x> nama." and, for Google, "<A> dari <Z> ringkasan AI menyebut
  bisnis yang tercatat; satu ringkasan itu rata-rata menyebut <x> nama." x is
  the mean number of distinct recorded businesses per such answer, the clinic
  included when named, rounded half up to one decimal with a decimal comma
  (`Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 })`), so "4,0"
  shows as "4". When that source's saved list holds 10 names, "setidaknya
  <x> nama". No outside statistic. A report with no moment page (A-02)
  shows no such sentence either, even where this rule alone would hold
  (founder, 2026-11-08, accepting the loss).

**The owner's decisions (P0.4)**

- **A-07.** Each of the three plan steps (Spec 021 B-04) may carry one owner
  decision: at most 10 words, starting with a verb, about something only the
  owner can decide (for example "setujui harga mulai dari yang boleh tampil di
  situs"). It is sent back once for a digit, an amount word (A-04), a
  quotation mark, or more than 10 words; a decision that still fails is
  dropped and the step stays. That it starts with a verb is the writer's
  instructions' rule and the blind test's to judge; no code checks it
  (founder, 2026-11-08). Shown as "Keputusan Anda: …" under the step on
  Penutup.

**Page intros (P0.5)**

- **A-08.** The writer returns one sentence for Pesaing and one for Celah
  topik that states a conclusion (G-02), each at most 25 words, naming only
  recorded businesses. The count check reads them as it reads the verdict
  (Spec 023 R-03), the quotation check runs, and A-04's reasons send them back
  once. A sentence that still fails is replaced by the page's code headline
  (Spec 024 S-08).

**Playbook tags and basis (P0.6, P0.7)**

- **A-09 The item.** Each recommendation carries `playbook_item`, a required
  enum of the nine item numbers of `PLAYBOOK.md` "What a clinic can do" in the
  writer's output schema. OpenAI's strict format enforces the enum. The
  Claude SDK in use moves an enum, like a numeric bound (Spec 023 L241-243),
  into a description, so Claude's format does not enforce it, and a bad
  value would fail the paid call at the answer's parse
  (`parseClaudeReportAnswer`, anthropic-report.ts L68 and L397-417). So Claude's answer is parsed with any number for this field,
  and a value outside 1 to 9 counts as "no item": the recommendation shows
  no tags and the run records a diagnostic (`playbook_item_dropped`); the
  order never fails for it (founder, 2026-11-08). Tests cover both
  providers' formats, as two-source-writing.test.ts does. In
  the saved-report schema the field is optional, so reports saved before
  Part A still pass the page's schema check. It is a protected field: a
  language-only revision that changes it is discarded whole
  (report-pipeline.ts L582-591), and the first draft's text keeps its
  fallbacks. The writer never writes who, effort or a check itself (F-2;
  Spec 023 R-09 as amended). Each recommendation follows one item: the
  writer's instructions say never to bundle several items into one
  recommendation, and to pick, within the writer's one to six
  recommendations, as many as the checked evidence supports (Spec 023 R-04;
  two-source-writer.ts L96), the items the answers make relevant
  (`PLAYBOOK.md`, "What a clinic can do"; founder, 2026-11-08).
- **A-10 Tags.** Code shows the item's approved "Biasanya oleh", "Perkiraan
  waktu" and "Cek" lines (Appendix A) as one line of small tags under the
  recommendation on Rencana and Langkah. No other tag.
- **A-11 Basis line.** Under the tags, "Rujukan:" and the item's approved
  meaning line. The plan calls this the "Dasar" line (P0.7); "Rujukan" is the
  label v3 sets. Each Google page the line restates is linked. OpenAI's pages
  and Permenkes 1787/2010, which the playbook marks as not read directly
  (PLAYBOOK.md L143-153; a direct read failed again on 2026-11-07, HTTP 403
  and a reset connection), are named without a link until a direct read
  succeeds and the playbook's "Sources checked" date is updated. The line
  never says why this clinic got its result (rule 3).

**The reading guide (P0.8)**

- **A-12.** Cara membaca laporan gains fixed lines, filled with this order's
  saved values:
  - what was asked: ten questions, each asked once to ChatGPT and once to
    Google; a failed check is retried, and an empty AI Overview is asked once
    more (Spec 018 R-14, R-17);
  - from where (`places`) and when (`checked_from`, `checked_to`);
  - "disebut": code decides it, when the name or a confirmed alias is in the
    answer's text;
  - "direkomendasikan": for ChatGPT, the report writer (named as the "model
    AI" that writes the report, `VOICE.md`) decides it under fixed rules, and
    it is counted; for Google, the writer's reading of each AI
    Overview that names the business shows on that answer only and is never
    counted (report-v2-data.ts L61-88);
  - "dikutip": code decides it, when one of the answer's sources carries the
    business's name in its address or title (its own site, or for example a
    directory page about it) and the answer's text does not name it, so it
    is not "disebut" (`namedOutcome`, src/lib/checks/named.ts);
  - which businesses the report records (G-07), and that a full answer may
    name more;
  - what ten questions cannot show: not the whole market; answers change with
    time, account and place; one answer per question; not why.

  Each limit is said once, here (rule 14). With the prototype orders'
  places and dates filled in, the added lines total at most 100 words,
  counted with `words()` and the labels left out; a longer place name is
  never cut. The first draft held 151 (P-02); a 99-word version is in this
  spec's PR (founder, 2026-11-08). The exact strings are approved with
  Spec 024's fixed-text file (D-7).

**The writer**

- **A-13 Instructions.** The writer's instructions gain the fields of A-04,
  A-07, A-08 and A-09, A-09's one-item rule and rule 14, and `PLAYBOOK.md`
  gains Appendix A's lines (copied into `report-playbook.ts`, whose equality
  test keeps passing). The lines sit in a marked "Report tags" section that
  the writer's instructions leave out, so the writer never reads who
  usually does a step, how long it takes or how to check it (founder,
  2026-11-08); `report-playbook.ts` also holds them as a typed table
  (`PLAYBOOK_LINES`), which a test checks against the Markdown table. The
  storyline step stays (Spec 023 R-08). The new text
  fields may be changed by the language-only revision; `playbook_item` and
  the moment's ids may not.
- **A-14 Blind test.** Before Part A merges, the changed writer passes the
  blind test of Q-5, and the run records each call's output tokens.
- **A-15 Cost.** The plan expects 1,000 to 2,000 more output tokens an order
  over two calls (plan L512-514), inside the 24,000-token allowance a call.
  The worst case stays USD 4.785, since it already counts the full allowance
  (rule 6); `spend-worst-case.test.ts` passes at or under USD 5.00.

### Part B: the worksheet (P0.10)

- **B-01 Made on request.** The file is made from the saved report each time
  it is downloaded and never stored, like the PDF (Spec 024 G-07). Named
  `Lembar-Kerja-Nuave-<name>.xlsx`, as the PDF's name is made.
- **B-02 Tabs.**
  - **Panduan:** how to use the file, in five lines (fixed text).
  - **Ringkasan:** the verdict, each source's counts with denominators, and
    A-05's lines.
  - **Rencana Kerja:** each recommendation in report order, with its A-10 tags
    and A-11 basis, and columns the owner fills in: person in charge, target
    date, status and notes; a progress count above the table.
  - **Pertanyaan & Hasil:** every question, each source's result, the
    recorded businesses named and the sites cited, one row per question and
    source.
  - **Pesaing:** each recorded business with its mentions per source (never
    added together) and its "Menurut jawaban AI" line.
- **B-03 Values and working cells.** Per Q-7's recommendation, every count
  is written as a value by the same functions the PDF uses (G-03), by exact
  business name, never by a pattern match inside a cell; if Q-7 is answered
  the other way, counts are live formulas matched by exact name against a
  hidden helper sheet. The owner's cells work as cells: status is
  a list (Belum, Sedang, Selesai, Ditunda), date cells accept dates only, and
  the progress count ("<x> dari <n> langkah selesai") is a live formula over
  the status column. Status colours follow the proof of concept.
- **B-04 Where it is built.** A short trial, recorded in Part B's PR, builds
  the file in the browser from the report data the page already holds and on
  the server like the PDF, and picks the one whose file keeps B-03 in Excel
  and Google Sheets with the smaller bundle and run time. The library choice
  is part of the trial; no paid tool (AGENTS.md). A server route reads the
  report only through the report's secret token, as the PDF route does
  (Spec 021 P-02), and adds no new way to open a report.
- **B-05 Rows the PDF folds away.** The worksheet may list every question and
  every recorded business even where the PDF shows fewer (rule 13).

### Template hooks for Spec 024 Part 5

| Template (Spec 024) | Reads |
| --- | --- |
| Saat calon pasien bertanya (T-02) | A-02, A-03, A-04, A-05, A-06 |
| Cara membaca laporan additions (T-02) | A-12 |
| Rencana and Langkah tags (T-02, S-06, S-07) | A-10, A-11 |
| Penutup decisions (T-02, F-09) | A-07 |
| Pesaing and Celah topik intros (S-08; new hook) | A-08 |
| Lembar Kerja page (T-02) | B-02's tab names |

For the code-built parts, the "saved data" of Spec 024 T-03 and AC-T2 is the
saved answers and counts: without an eligible moment answer (A-02) the page is
left out. AC-T2's fixture is a report saved before Part A with no eligible
moment: its PDF equals the Part 1 to 3 output except for A-12's lines on Cara
membaca laporan, which AC-A10 checks, and, once Part B ships and if Q-3 is
answered yes, the Lembar Kerja page (AC-B6).

### Changes to other documents

Each change is made in the PR named and reviewed there.

| Document | Change | PR |
| --- | --- | --- |
| `docs/DECISION_LOG.md` | F-2 and F-10 re-confirmed (2026-11-07); Q-1 to Q-7 answers; the prototype verdict and its five changes (2026-11-08); this spec's approval | This spec's PR |
| `docs/AUDIT.md` | The screen and PDF rule, per Q-1; the direct-ten rules on one DOM tree and no appendix do not bind the two-source PDF, whose pages Spec 021 Part P and then Spec 024 set | This spec's PR |
| `docs/content/report/PLAYBOOK.md`, `report-playbook.ts` | Appendix A's lines, per Q-2 | Part A |
| Spec 021 "Rekomendasi" | Code-made tags and the basis line from the playbook are allowed on the PDF (F-2); the removed writer boxes stay removed | Part A |
| Spec 023 | R-09: the writer never writes who, effort or a check, which come from the playbook by code; the writer's new fields and rule 14; the blind test of Q-5; its Q-5 answered for the new fields; `CAUSE_MARKERS` moved to `src/lib/audit/` | Part A |
| Spec 024 | T-02 gains the P0.5 intro hook; S-06's tag labels become "Biasanya oleh", "Perkiraan waktu", "Cek" and "Rujukan"; its word-budget table gains A-04 (25 words), A-07 (10), A-08 (25) and the tags (fixed text); T-03 and AC-T2 read per "Template hooks" above; the data line (L766-768) read per Q-1; only if Q-3 is answered no, K-02 and AC-K1 show the button only on reports with a v2 block | Part A (with Part 5); Part B for K-02 |
| Spec 023 AC-01 | Read with Part A: its "25 words" is the old rule for every sentence, which stays gone; A-04's and A-08's 25-word limits are lengths of one field (accepted in the review of Part A, 2026-11-08) | Part A |

## Failure and recovery

- **A writer part fails its checks after the one revision:** the fallback in
  A-04, A-07 or A-08 is used; the order never fails for it (Spec 023).
- **A code-built part lacks its inputs** (for example no eligible moment
  answer): it is left out, and so is its row on Daftar isi (Spec 024 G-02).
  Nothing is inferred or filled with sample content.
- **The worksheet cannot be made:** the owner sees "Lembar Kerja belum bisa
  dibuat. Coba lagi sebentar lagi." (fixed text) and can retry; the report and
  the PDF are unaffected.
- **Never:** a pooled number, a cause, a promised date or result, a number
  without its denominator, a Google "direkomendasikan" count, a "most named"
  label, or a tag the playbook does not hold.

## Evidence, data, privacy, and cost

- **Evidence:** every new number is code-built from the saved report
  (Spec 018 R-28 data). Quotations pass `quote-check.ts`. The meaning lines
  restate the playbook's cited sources and are approved once (F-2).
  Observation, interpretation and action stay visibly apart: the meaning
  sentence is the headline, the counts and quotations are its evidence, and
  the recommendations are the action (`AUDIT.md` L187-191).
- **Data:** no new data is collected. The new writer fields are saved in the
  report; code-built parts and the worksheet are made on request and never
  stored.
- **Privacy:** G-05. The prototype's export stays in `.local-evidence/`.
- **Cost:** A-15; the blind test per Q-5. No new provider call.

## Acceptance criteria

**Before approval**

- **AC-P1.** The founder's verdict on the prototype (P-01), the measurements
  (P-02) and the answers to Q-1 to Q-7 are recorded in this spec's PR.
- **AC-P2.** The claims count (P-03) is recorded in the Gate 1 record.

**Part A**

- **AC-A1.** Given fixtures for each case of A-02 (clinic not named; ties on
  businesses, then searches, then order, then source; a question without
  searches; a site cited without the name; failed and "not shown" checks; no
  recorded business; clinic named everywhere, with and without another
  business), the chosen answer, or no page, is as A-02 says, and the writer's
  facts and the saved report give the same answer.
- **AC-A2.** Given an answer with seven other recorded businesses, the page lists
  the first five in order of appearance and "dan 2 bisnis lain"; with a source
  list of 10 names and more than five other businesses recorded, "dan bisnis
  lain"; with five or fewer, no such phrase; a clinic sentence over 40 words is cut once with
  "…" and matches the answer exactly up to the cut; a clinic named only in the
  card block shows the fixed card sentence.
- **AC-A3.** A caption with a count the moment's answer does not support
  (for example "tidak disebut di jawaban mana pun" when another answer names
  the clinic), a digit, an amount word, a cause marker, a patient line, a
  quote from another answer, or more than 25 words is sent back once and then
  replaced by the fallback; the true caption "Jawaban ini menyebut lima
  bisnis lain, tetapi tidak menyebut Klinik Anda." passes when another answer
  of either source names the clinic; a saved caption whose ids no longer match
  A-02's choice shows the fallback; the order completes.
- **AC-A4.** A-05's numbers equal the source cards' and Pesaing's numbers for
  the same report; two tied businesses are both named, in the shared sort's
  order with the "id" locale on both the server and in a browser; three or
  more tied show their number and no names, with "setidaknya" when the
  source's saved list holds 10 names; each line uses its source card's unit;
  a source with no other recorded business, or with Z = 0, has no line.
- **AC-A5.** A-06's sentence matches a hand count on fixtures, rounds half up
  to one decimal (an average of 3,25 shows "3,3"), shows "4" for 4,0, says
  "setidaknya" at 10 saved names, and is left out with fewer than two answers.
- **AC-A6.** A decision over 10 words, or with a digit, an amount word or a
  quotation mark, is dropped after the one revision, and its plan step stays.
- **AC-A7.** A failing intro is replaced by the page's code headline.
- **AC-A8.** OpenAI's output format carries `playbook_item` as an enum of 1
  to 9; Claude's carries it only as a description, and Claude's answer
  parses with any number there; a value outside 1 to 9 leaves that
  recommendation with no item and no tags, records `playbook_item_dropped`,
  and the report is saved (amended 2026-11-08); a report saved before Part
  A without it still passes the saved-report schema; a revision that changes the item is discarded; given
  item 6, the tags and
  basis line equal Appendix A's item 6 text exactly, read from `PLAYBOOK.md`;
  `report-playbook.test.ts` passes; the writer's instructions hold A-09's
  one-item rule, and in the blind test's new reports each recommendation's
  text matches its one item (checked by the PR's verdict reviewer).
- **AC-A9.** No Rujukan line links an OpenAI page or Permenkes while the
  playbook marks them as not read directly.
- **AC-A10.** A-12's lines show this order's places and dates, say that
  "direkomendasikan" is counted only for ChatGPT, say what "tercatat" means,
  and total at most 100 words on a fixture with the prototype orders' places
  and dates ("Depok" and "Indonesia", a one-day check).
- **AC-A11.** A report saved before Part A: its web page is unchanged, the
  protected snapshots pass, and its PDF shows the code-built parts per Q-3 and
  no writer parts.
- **AC-A12.** The blind test passes Q-5's rule, with the token counts recorded.
  Passed on 2026-11-09 (after writer preferred in both pairs, no safety-gate
  failure, USD 5.98; [decision log](../../docs/DECISION_LOG.md#2026-11-09--spec-025-part-a-the-blind-test-a-14-passes)).
- **AC-A13.** `spend-worst-case.test.ts` passes at or under USD 5.00, and
  delivery stays within 30 minutes on the founder's test orders.
- **AC-A14.** Spec 024 AC-T1 to AC-T3 and AC-G1 to AC-G4 pass on the same head
  for the Part 5 templates of A-02 to A-12, including fixtures whose caption,
  intros and decisions are at 1.5 times A-04, A-07 and A-08's budgets
  (Spec 024 Q-3); a page over its box there lowers those budgets by a
  reviewed change to this spec before Part A merges.

**Part B**

- **AC-B1.** Given a fixture report, every count in Ringkasan and Pesaing
  equals the same count in the PDF data (one test reads both through the same
  functions); no cell adds the two sources; a business named "Erha" is not
  counted in a row that names only "Erha Clinic". If Q-7 is answered
  "formulas", this test reads the formulas' computed values, which needs a
  spreadsheet engine in the test run.
- **AC-B2.** The file opens in Excel and in Google Sheets (a recorded manual
  check) with the status list, the date check and the live progress count
  working; a unit test checks the formula and the list in the file.
- **AC-B3.** Nothing is stored: a second download makes a new file; the
  report row is unchanged.
- **AC-B4.** The trial (B-04) is recorded in Part B's PR with both measured
  options; a server route, if chosen, opens a report only by its secret token.
- **AC-B5.** Spec 024 AC-K1 to AC-K4 for the button pass on the same head.
- **AC-B6.** Spec 024 AC-T1 to AC-T3 and AC-G1 to AC-G4 pass on the same head
  for the Lembar Kerja page. Once Part B ships, AC-T2's fixture also excepts
  that page when Q-3 is answered yes, since it then shows on every two-source
  report's PDF.

**Every PR**

- **AC-E1.** `npm run verify` passes, `verify-nuave` runs the journey (plan
  rule 11), and one independent verdict covers the exact head
  (`docs/WORKFLOW.md`, "Evidence per change").
- **AC-E2.** Gate 1: the founder judges Phase 0 on NV-3WDSAY in the new layout
  and on one new test order (plan §3).

## Open questions

None. Q-1 to Q-7 were answered on 2026-11-07, all as recommended; the
prototype was judged on 2026-11-08 ("Prototype result"); and the founder
approved revision 7 on 2026-11-08.

## Implementation notes

- Order: P0.0 and approval; Spec 024 Parts 1 to 3 (Part 5 plugs into them);
  then Part A with its Part 5 templates; then Part B with Part 4b and the
  Lembar Kerja page. Each pair is one PR, or two PRs verified on the same head.
- `TWO_SOURCE_WRITING_LIMITS` is imported by `two-source-writer.ts` (L23)
  today and read by Spec 024's Part 1, in progress. The design session is told
  before it changes.
- `countSentence` (two-source-report.ts L182-191) has one caller,
  `googleNamedSentence`, which itself has none. One module,
  `src/lib/audit/report-moment.ts`, exports the moment choice (A-02), the
  counts lines (A-05), the average sentence (A-06) and the shared sort
  (G-03, `SHARED_ROW_ORDER`, which `src/lib/report-pdf/row-order.ts`
  re-exports as `PDF_ROW_ORDER`); the writer's facts, the PDF and the
  worksheet all call it (agreed with the design session on 2026-11-07).
- Part A's build (2026-11-08): `TWO_SOURCE_WRITING_LIMITS` gains
  `momentCaption` (25), `decision` (10) and `intro` (25); the PDF reads the
  computed parts from `pdfInput(...).v3` (`moment` with its caption,
  `counts`, `density`, `decisions`, `intros` and `tags`), never from a new
  saved field. The saved block is `nuave-two-source-writing-v2`, and
  `playbook_item` is saved on each recommendation (`priorities[i]`), which
  code filters and renumbers; the moment's ids are code's choice, saved
  from the writer's facts, never from the writer.

## Verification record

Complete after implementation:

- Verification artifact: `specs/025-report-v3-phase-0/VERIFICATION.md`
- Result: Pending
- Date: Pending
- Verified commit or working-tree state: Pending

## Appendix A: playbook lines (F-2, for Q-2)

Confirmed by the founder on 2026-11-08 as worded here, after G-08's
rewording for clinics and hospitals.

Shown by code (A-10, A-11); never written by the writer. "Biasanya oleh" and
"Perkiraan waktu" are Nuave's typical guidance for the owner, as F-2's
"usually" and "roughly" say; for item 9 "Perkiraan waktu" is the waiting time
the playbook gives, not effort. "Cek" is the item's check in Indonesian;
item 9 has no check in the playbook, so its "Cek" line is new content for
approval. "Rujukan" restates only what the item's cited source says; item 7's
note is Nuave's caution from the playbook, marked as such.

| # | Item | Biasanya oleh | Perkiraan waktu | Cek | Rujukan |
| --- | --- | --- | --- | --- | --- |
| 1 | Answer patients' questions in text, one treatment per page | Tim konten atau vendor web, ditinjau dokter | ±1 hari kerja per halaman | Halaman terbuka tanpa login, dan teksnya bukan bagian dari gambar. | Google: halaman bisa tampil sebagai tautan di AI Overview hanya jika terindeks dan layak tampil di Penelusuran dengan cuplikan teks. |
| 2 | Show who the doctors are | Pemilik atau manajemen, bersama dokter; tim web memasang | ±2 jam per dokter | Setiap halaman layanan menyebut dokternya, dan halaman dokter itu ada. | Google: untuk konten kesehatan, pemilik situs diminta menilai apakah jelas siapa penulisnya dan apakah ia ahli di bidangnya. |
| 3 | Complete and verify the Google Business Profile | Admin atau manajemen | ±2 jam, lalu dicek tiap bulan | Profil berstatus terverifikasi dan tidak ada kolom yang kosong. | Google: hasil lokal terutama didasarkan pada relevansi, jarak, dan seberapa dikenal bisnisnya. |
| 4 | Ask real patients for honest reviews, and reply | Front desk; admin atau manajemen membalas | Rutin, beberapa menit per pasien | Ada ulasan baru tiap bulan, dan setiap ulasan dibalas. | Google: ulasan ikut menentukan seberapa dikenal bisnis; ulasan berbayar, berhadiah, atau yang hanya diminta dari pasien puas melanggar aturan Google. |
| 5 | Be listed, correctly, on the sites the answers cite | Admin | ±1 jam per situs | Di direktori dan portal kesehatan yang dikutip laporan ini, nama, alamat, dan jam buka sama dengan situs dan Profil Bisnis Anda. | AI Overview dan ChatGPT: keduanya menyebut dan mengutip bisnis dari halaman publik. |
| 6 | Let the search crawlers in | Vendor web atau tim IT | Kurang dari 1 jam | robots.txt mengizinkan Googlebot, Bingbot, dan OAI-SearchBot; cek juga Inspeksi URL di Search Console. | Google: halaman harus bisa dibaca Googlebot. Menurut halaman bantuan OpenAI, ringkasan di pencarian ChatGPT memerlukan izin untuk OAI-SearchBot. |
| 7 | Keep a Bing Places listing as well | Admin | ±1 jam | Listing ada, dan isinya sama dengan Profil Bisnis Google. | Menurut halaman bantuan OpenAI, ChatGPT mengirim pencarian ke penyedia pihak ketiga, salah satunya Bing. (Catatan Nuave: ini langkah tidak langsung, bukan sumber daftar bisnis ChatGPT.) |
| 8 | Measure | Vendor web atau pengelola analitik | ±2 jam untuk memasang | Klik dari AI Overview di Search Console dan kunjungan dengan utm_source=chatgpt.com muncul di analitik situs Anda. | Google menghitung klik dari AI Overview di Search Console (jenis penelusuran Web). Menurut halaman bantuan OpenAI, ChatGPT menambahkan utm_source=chatgpt.com pada tautan yang dikirimnya. |
| 9 | Re-audit after about eight weeks | Pemilik atau manajemen | Sekitar 8 minggu setelah perubahan berjalan | Audit ulang memakai sepuluh pertanyaan yang sama dengan laporan ini. | Google: halaman dibaca ulang dalam hitungan hari sampai bulan. |

Links (A-11): item 1, 6, 8 and 9 link Google's "AI features and your website"
page; item 2 links "creating helpful, reliable, people-first content"; item 3
links the Business Profile local ranking page; item 4 links that page and the
reviews policy; item 5 links "AI features and your website". OpenAI's pages
(items 5 to 8) show no link.
