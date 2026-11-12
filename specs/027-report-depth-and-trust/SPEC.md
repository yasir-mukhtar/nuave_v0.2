# Spec 027: A report that can be trusted and that says what the result means

> Status: **Approved** by the founder on 2026-11-11. Yasir approved the
> [gap analysis](https://claude.ai/artifact/7n8pCPgjXq7KeC6znq9VVc) ("Ya, sudah
> sesuai") and the
> [implementation plan](https://claude.ai/artifact/GLEkH431HV8J7zJxip6yrP) with
> its five open decisions ("Oke, saya setujui semuanya"), and asked the
> orchestrator to run the build
> ([decision](../../docs/DECISION_LOG.md#2026-11-11--report-depth-and-trust-plan-approved-spec-027)).
> This text restates that plan as requirements. The founder has not yet read
> this text itself; anything here that goes beyond the plan is listed under
> Open questions and is not built until answered.
> Owner: Orchestrator (report quality session, 2026-11-11)
> Updated: 2026-11-11
> Implements: the approved plan's stages 1 to 3. Stages 4 to 6 (more audit
> material, specific action plan, packaging and search volumes) get their own
> Parts here or their own spec after the founder's first check.

Allowed statuses: **Draft**, **In review**, **Approved**, **Implementing**,
**Verified**, and **Superseded**.

## Required context

Read in order:

1. `AGENTS.md`, working rules and engineering guardrails.
2. `docs/VOICE.md` §3 (voice, "Anda", "kami") and
   `docs/content/report/WRITING_GUIDE.md` (whole).
3. `docs/content/report/PLAYBOOK.md`, "Three rules for the writer".
4. `docs/DECISION_LOG.md`: 2026-10-26 "Report v2 before G1; confident advice;
   no score" (the "no causes" decision this spec replaces) and the 2026-11-11
   entry for this spec.
5. `specs/023-report-writing-quality/SPEC.md` R-08, R-09 and
   `specs/025-report-v3-phase-0/SPEC.md` A-04, A-08, rule 14 (rules this spec
   amends).
6. Code, per Part:
   - Part A: `src/lib/audit/find-names.ts`, `own-names.ts`,
     `two-source-report.ts`, `report-moment.ts`, `report-excerpt.ts`,
     `two-source-counts.test.ts`.
   - Part B: `src/lib/audit/two-source-writer.ts`, `two-source-writing.ts`,
     `report-writing-guide.ts`, `report-language.ts`, `types.ts`.
   - Part C: `src/lib/audit/report-pipeline.ts`, `anthropic-report.ts`,
     `report-quality-repair.ts`, `models.ts`, `scripts/report-writer-test/`.

## Problem

The founder judged the latest test report (FDC Dental Clinic, 2026-11) not
good enough to sell. The gap analysis found three causes that sit before any
wording:

1. **Numbers that are wrong.** A photo caption that carried the clinic's name
   beside another clinic counted as the clinic being named, a competitor
   written "J•Smile" was not recognised as "JSMILE", competitors Google named
   were left out of the competitor analysis, a hedged mention counted as a
   recommendation, and two notes on one page contradicted each other.
2. **Rules that forbid meaning.** The writer may not say why a result happened
   ("no causes") or what it means for patients, and must fit each finding in
   one paragraph. The report states facts and stops.
3. **One writer does everything in one call.** The storyline is settled in
   the same call as about twenty other fields and nobody checks the result
   as a reader.

## Desired outcome

The owner trusts every number, and each finding says what was seen, what it
means for the clinic, and what to do about it, in short paragraphs, with one
main message the whole report agrees with.

## User and situation

The owner of a clinic, or the person who runs its marketing, new to AI,
reading the report they paid Rp249.000 for.

## Scope

- Part A: counts and labels the owner can trust.
- Part B: writing rules that allow grounded interpretation and readable
  findings.
- Part C: analyst, writer and checker as separate steps.

One Part per pull request, in this order. Part B may stack on Part A.

## Non-scope

- New audit material: questions that name the clinic, repeated questions,
  deeper site checks (plan stage 4).
- Changes to the playbook's nine items, time estimates or ready-made material
  (plan stage 5).
- Page order, the introduction page, legend, appendix layout, fonts, search
  volumes and the landing page (plan stage 6).
- The daily spend limit (its own change; see Open questions).
- Any live provider call, merge or deploy. Those stay with the founder.
- Re-issuing a delivered report.

## Experience

Nothing changes in the order journey. The report's numbers, labels and prose
change as the requirements say. Fixed labels approved earlier stay unless a
requirement names them.

## Requirements

### Part A: counts and labels

- **A-01 Count the answer's words, not its attachments.** Before any name is
  looked for, the answer text is cleaned: image markup, image captions and
  alt text, bare link addresses and lines that hold only addresses (citation
  pills) are removed. The words of a link are the answer's words and stay: a
  line that is only a linked business name keeps the name. A name that
  appears only in removed material does not count as named. The cleaned text
  is the one the report shows and the writer reads; the saved raw answer is
  not changed.
- **A-02 One business, one name.** Names of other businesses are compared
  after folding case, punctuation, bullets, dots and spaces, and after
  dropping a trailing descriptive tail a map listing adds (for example
  "| Behel Gigi | Scaling Gigi …"). Two spellings that fold to the same key,
  or where one key is the other's whole-word prefix of at least two words,
  are one business. Its display name is the shortest spelling seen that is at
  least two words, or the single word when only one exists. When unsure, keep
  them apart: a wrong merge is worse than a double. The result never depends
  on the order the names arrive in: when a shorter name is the prefix of two
  or more longer names that differ from each other (branches or different
  businesses), none of them merge.
- **A-03 Competitors from both sources.** A business that only Google's AI
  Overview names is counted and listed like one ChatGPT names. Each
  competitor row gives its ChatGPT count and its Google count from the same
  rule.
- **A-04 Recommended means recommended.** An answer that names the business
  with an explicit doubt or a condition to check first ("tanyakan dahulu",
  "pastikan dulu", "belum tentu", "perlu dikonfirmasi", "cek dulu") in the
  same sentence as its name is "named", not "recommended". A sentence that
  also names another business decides nothing, because code cannot tell
  which business the doubt is about. The list of
  phrases lives in one place and has tests.
- **A-05 Say what was cited.** "Situs Anda dikutip" is used only when a cited
  address is on the owner's site (`onOwnerSite`). A cited map or listing page
  of the business (a branch profile) with no naming in the text gets its own
  state and label: "Masuk daftar sumber, tidak disebut". It never counts as
  named.
- **A-06 Numbers agree before the report is saved.** Code checks that every
  count shown in the summary, the answer map and the per-question pages comes
  from the same per-question facts, and that no page carries two notes that
  contradict each other (for example "situs dikutip" beside "jawaban tidak
  mengutip sumber"). A report that fails is not delivered; it follows the
  existing failure path.
- **A-07 Old reports stay as delivered.** Reports saved before this Part keep
  their saved counts. The new rules apply to reports written after the
  deploy.

### Part B: writing rules

- **B-01 Grounded judgement replaces "no causes".** The writer may say why a
  result probably happened and what it means for the clinic when (a) the
  sentence points to evidence the writer was given (an answer, a count, a
  page read), and (b) it is marked as a judgement ("kemungkinan besar",
  "menurut penilaian kami", "tampaknya"). A cause stated as certain fact, or
  with no evidence named, is not allowed. This replaces Rule 3 in the writer
  instructions, the playbook's third rule, Spec 023 R-09's ban on causes and
  Spec 025 rule 14's ban on causes.
- **B-02 Consequences the answers show.** The writer may describe what a
  reader of the answer sees or misses ("calon pasien yang membandingkan harga
  tambal gigi tidak melihat nama klinik Anda di jawaban ini"). Still not
  allowed: a number of patients, a money figure, lost revenue.
- **B-03 What stays forbidden.** Promised results or dates, rankings,
  medical claims, anything the playbook lists under "What the writer never
  advises", and facts about a business that are not in the material.
- **B-04 Findings in short paragraphs.** A finding's explanation is two to
  four short paragraphs separated by a blank line, in this order: what was
  seen; what it means for the clinic; what can be improved and which
  recommendation covers it. The word limit per finding rises to fit (see
  Open questions for the number). The report page and the PDF render the
  paragraphs as paragraphs.
- **B-05 A fuller verdict.** The verdict is two or three sentences; the last
  one states the pattern (where the clinic is named and where it is not).
  The character limit rises to fit.
- **B-06 Big numbers count the good thing.** A finding's headline number
  always counts answers where the clinic is named, recommended or shown, so a
  larger number is better. "0 dari 4", never "4 dari 4 tidak menyebut". The
  "not" bases are no longer offered to the writer for headlines. Negative
  facts go in the sentence.
- **B-07 Three to five findings, none as filler.** The writer writes three to
  five findings. A finding that code adds must meet the same bar as a written
  one (at least the "seen" and "means" paragraphs); otherwise it is not
  added.
- **B-08 One way to address the reader.** The clinic's name where a section
  opens, then "klinik Anda". "Klinik ini" / "bisnis ini" is not used for the
  audited business.
- **B-09 "Menurut penilaian kami".** A judgement may be written as "menurut
  penilaian kami" (founder decision 2026-11-11). `docs/VOICE.md` is amended
  to allow it for judgements that name their evidence; "menurut kami" for a
  bare machine result stays out.
- **B-10 No kitchen words.** Internal terms never appear in report text:
  "diputuskan kode", "dinilai model AI penulis laporan", "bisnis yang
  tercatat", "batas audit". The fixed reading-guide texts that carry them
  are reworded as Q-2 lists. The language check rejects them in written
  fields. "Tidak dapat diuji" stays: it is the settled term for a failed
  check (`docs/VOICE.md`).
- **B-11 The guide's example.** The worked example in
  `WRITING_GUIDE.md` §10 is rewritten to show B-01, B-02 and B-04, because
  the writer copies its tone. All example material stays invented.
- **B-12 One source of rules.** After this Part, the writer instructions,
  the writing guide and the playbook do not contradict each other on causes,
  paragraphs or headline numbers.

### Part C: analyst, writer, checker

- **C-01 Analyst.** A first call reads all material and returns a short
  story sheet: main message, the win/lose pattern, three to five findings
  with their evidence question ids and their headline basis, why each
  favoured competitor is favoured (as judgement with evidence), and which
  answer best shows the main message (the "moment"). Code checks every count
  on the sheet against the facts before the writer sees it.
- **C-02 Writer.** A second call writes the report fields from the story
  sheet and the material. It adds no finding and no count the sheet does not
  carry.
- **C-03 Checker.** A third call reads the finished text as the owner and
  answers a fixed checklist (the plan's release checklist, items a machine
  can judge). It returns pass, or a list of concrete faults.
- **C-04 One repair, then hold.** On faults the writer gets one rewrite. If
  the checker still fails it, the report is not delivered: it follows the
  existing failure path and the founder is told.
- **C-05 The moment follows the story.** The answer shown on the summary
  page is the analyst's choice when it is a valid answer for the main
  message; code's choice is the fallback.
- **C-06 A model per role, priced.** Each role's model and effort is a
  setting with a price row; an unpriced model stops the step. The three
  calls together must fit the per-order limit, and each reserves its spend
  first.
- **C-07 Measured before it is switched on.** Part C ships behind a setting
  that is off. It is switched on only after the founder's first check on
  saved orders (a live run the founder approves).

## Failure and recovery

Every new failure (A-06, C-04) uses the order's existing report-failure path
and founder notice. No new customer-visible error text.

## Evidence, data, privacy, and cost

- Part A and Part B add no provider call. Part C adds two calls per report;
  its cost is measured in the founder-approved run (C-07) before it is on.
- No new personal data. Test fixtures are invented, never copied from an
  order.
- The per-order limit stays USD 5.

## Acceptance criteria

- **AC-A1** A fixture answer where the audited name appears only in an image
  caption counts as not named; the same name in the prose counts as named.
- **AC-A2** "J•Smile Dental" and "JSMILE Dental Spesialis Ortodontist | Behel
  Gigi | …" (invented equivalents in the fixture) count as one business with
  one short display name; two different businesses that share a first word
  stay apart.
- **AC-A3** A business only Google names appears in the competitor facts
  with a Google count above zero.
- **AC-A4** A hedged mention is named and not recommended; a plain
  recommendation is both.
- **AC-A5** A cited branch map page with no naming gives the new state and
  label and does not count as named or as "situs dikutip".
- **AC-A6** A report whose summary count differs from its per-question facts,
  or whose page carries contradicting notes, is rejected by the check.
- **AC-B1** The writer instructions contain B-01 to B-08 and no longer
  contain "no causes"; the playbook and the guide agree (B-12).
- **AC-B2** A finding with three paragraphs passes the checks and renders as
  three paragraphs on `/r` and in the PDF.
- **AC-B3** A headline on a "not" basis is rejected; "0 dari 4" on a
  positive basis is accepted.
- **AC-B4** Text with a kitchen word, with "klinik ini" for the audited
  business, with a certain cause and no evidence marker, or with a money or
  patient figure is flagged by the language check.
- **AC-C1** to **AC-C4** With recorded model answers: a story sheet with a
  wrong count is rejected; the writer's output is checked against the sheet;
  a failing checker triggers exactly one rewrite; a second fail holds the
  report.
- **AC-ALL** `npm run verify` passes on each Part's head. The founder's
  first check (a live rerun of saved orders he approves) is the gate for
  switching Part C on and for going on to stages 4 to 6.

## Open questions

Decisions the orchestrator made to keep the build moving; each is easy to
change and the founder may overrule any of them:

- **Q-1 Limits (B-04, B-05).** Finding: up to 100 words in two to four
  paragraphs (before: 80 words, one paragraph). Verdict: up to 260
  characters (before: 220). The first choice, 160 words and 400 characters,
  overflowed the PDF pages when measured (a 160-word finding by 50 px, a
  398-character verdict by 100 px). Later choices fit the build machine but
  not CI, whose renderer drew the Temuan page about two lines (45 px)
  taller: 130 words ran into the footer by 22 px, and 115 words left 45 px
  on the build machine but 0 px on CI. With ordinary report Indonesian, a
  long name, a 12-word title and a headline beside the finding, 100 words
  leave 73 px on the build machine, so about one line on CI (105 words
  left 45 px for some wordings). The 260-character verdict leaves 76 px
  on Ringkasan and passed CI's 44 px check. The print check holds the
  at-limit fixture to one line (22 px) free on both pages. Longer text
  needs a page design change (plan stage 6).
- **Q-2 Reading-guide wording (B-10, A-05).** Chosen by the orchestrator;
  the founder may change any line. "klinik" becomes "bisnis" for a
  non-clinic subject, as the fixed texts already do.
  - "Disebut (diputuskan kode)" becomes "Disebut"; its text stays.
  - "Dikutip (diputuskan kode)" becomes "Dikutip": "Situs Anda ada di daftar
    sumber jawaban, tetapi nama klinik Anda tidak ada di teksnya."
  - New line "Masuk daftar sumber": "Halaman lain tentang klinik Anda,
    misalnya profil cabang, ada di daftar sumber, tetapi nama klinik Anda
    tidak ada di teks jawaban."
  - "Direkomendasikan (dinilai model AI penulis laporan)" becomes
    "Direkomendasikan": "Jawaban menyarankan klinik Anda dengan jelas.
    Dihitung hanya untuk ChatGPT; untuk Google, penilaiannya tampil di
    jawaban itu."
  - "Bisnis yang tercatat" becomes "Klinik lain yang disebut": "Paling
    banyak 10 per sumber ditampilkan; jawaban lengkap bisa memuat lebih
    banyak." Sentences that say "menyebut bisnis yang tercatat" say
    "menyebut klinik lain".
  - "Batas audit ini" becomes "Cakupan audit". Its text becomes "Sepuluh
    pertanyaan bukan seluruh pasar. Jawaban AI dapat berubah menurut waktu,
    akun, dan tempat."
  - "Yang ditanyakan" text becomes "Sepuluh pertanyaan, masing-masing
    ditanyakan sekali ke ChatGPT dan Google. Pertanyaan yang gagal diulang.
    Google tidak selalu menampilkan ringkasan AI, jadi angka Google dihitung
    dari pertanyaan yang memunculkannya."
  - Measured in Part B: the "Masuk daftar sumber" line does not fit the
    reading-guide page (33 px over), so it is defined but not printed; the
    legend still names the state. The reworded guide totals 105 words,
    above Spec 025 AC-A10's cap of 100, which this spec raises to 105. Both
    go away when the reading guide moves to the back (plan stage 6).
- **Q-3 Daily limit.** The plan's two daily limits (USD 20 before release;
  USD 20 plus USD 5 per paid order after) are a settings and code change
  outside this spec's three Parts. Production's current value was not
  visible to the orchestrator.
- **Q-4 Hedge phrases (A-04).** The starting list is in the requirement; it
  will grow from real answers.

## Implementation notes

- Part A's cleaning should reuse the cleaning the report already applies
  when it prints an answer, so the counted text and the shown text are the
  same text.
- The saved report format gains a version step where a field's meaning
  changes; older saved reports keep rendering.

## Verification record

Added as `VERIFICATION.md` when a Part is verified.
