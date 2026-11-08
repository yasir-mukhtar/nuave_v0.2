# Spec 026: Business names that identify the business, and correcting a delivered report

> Status: **Draft** (revision 1)
> Owner: Orchestrator (Report v3 session)
> Updated: 2026-11-08
> Implements: `docs/AUDIT.md` "Confirm the business first" ("Never guess
> which branch or entity an AI answer refers to") and "Preserve the original
> evidence" (a correction is a new report version). Founder decisions of
> 2026-11-08: correct NV-8XAPUF's report ("Koreksi"), and write this spec.
> It closes the two name problems Spec 025 left to other work (Spec 025
> Non-scope).

Allowed statuses: **Draft**, **In review**, **Approved**, **Implementing**,
**Verified**, and **Superseded**.

## Required context

Read in order:

1. `AGENTS.md`, working rules and the founder-approval list.
2. `docs/AUDIT.md`: "Confirm the business first" (L91-102) and "Preserve the
   original evidence" (L475-481).
3. `docs/DECISION_LOG.md`, 2026-10-29: "The free check picks the real name
   and asks when unsure" (PR #203) and "After payment the business name can
   be fixed".
4. `specs/018-search-grounded-chatgpt-google-audit/SPEC.md`: R-16 (L698-708),
   R-21a (L755-760), R-29 (L847-851), AC-08; `VERIFICATION.md` note N-21.
5. `specs/013-*/SPEC.md` R-21 and R-22 (the review's "Nama lain" row);
   `specs/016-*/SPEC.md` R-20; `specs/021-report-v2/SPEC.md` P-04;
   `specs/025-report-v3-phase-0/SPEC.md` G-04, G-07 and Non-scope.
6. Code: `src/lib/audit/business-name.ts` (`looksGeneric`, L208-213);
   `src/lib/intake/smart-intake-contract.ts` (aliases, L329-332, L613-626,
   L783-789); `src/lib/intake/SmartReview.tsx` (`AliasFields`, L230-306);
   `src/lib/audit/openai.ts` (the extraction prompt, L362-397);
   `src/lib/checks/named.ts`; `src/lib/audit/find-names.ts`;
   `src/lib/checks/chatgpt.ts` (L135-174); `src/lib/checks/google.ts`
   (L131-205); `src/lib/orders/two-source.ts` (L89-92, L328-367, L431-443,
   L532-533); `src/lib/orders/store.ts` (`saveReport`, L1098-1132); the
   report readers listed under Part C.

Do not load: `archive/`, superseded plans, `experiments/` other than
`experiments/business-name-test/` when the name picker is in question.

## Problem

Evidence from the founder's two two-source orders, read on 2026-11-08 (the
claims count, Spec 025 P-03):

- **A generic name was counted as the clinic.** NV-8XAPUF's confirmed name is
  "Klinik Dokter Gigi Terdekat", which the old name picker took from
  mhdc.co.id's `og:site_name` tag, a search phrase. ChatGPT's seventh answer
  lists another clinic, "Klinik Gigi Dentes Depok | Klinik Dokter Gigi
  Terdekat Depok" (its listing's site is klinikgigidentes.com; "Dentes" is on
  neither mhdc.co.id's home page, which lists 42 branches, nor its Medikids
  Wakaf Depok page). Whole-word matching (R-16) found the phrase, so the
  report says the clinic was named in 1 of 10 ChatGPT answers. The true count
  is 0: the answer does not cite MHDC's site either. The wrong 1 runs through
  the saved counts, the measures, P7's detail, the verdict, the conclusion,
  two of the six findings, and the evidence of the first recommendation.
- **The same phrase hides other businesses.** N-21's rule treats any name
  that holds an own name as whole words as the owner's branch
  (two-source.ts L328-333), so with a generic own name a competitor's listing
  title is dropped from the other businesses as if it were the owner's.
- **The business's own brands were never offered as names.** MHDC's branches
  trade as "Medikids" (for example Medikids Wakaf Depok), which is not among
  the confirmed names. ChatGPT named a Medikids branch in 4 answers and an AI
  Overview in 1, and the report counts it as another business. Aliases come
  from the paid extraction's `brand_name_variants`, whose prompt gives no
  instruction for that field (openai.ts L362-397), and the site's branches
  never reach the aliases (smart-intake-contract.ts L421).
- **One business appears under two spellings.** NV-3WDSAY's list holds "Hill
  Skin Aesthetic & Beauty Clinic" and "Hill Skin | Aesthetic And Beauty
  Clinic", and a doctor's practice with and without a space after "dr.". Names
  are de-duplicated by exact string only (chatgpt.ts L161-174, two-source.ts
  L357-367).
- **A delivered report cannot be corrected.** The saved report never changes
  (R-20, S0; `saveReport` writes only when `report_json` is empty), while
  `AUDIT.md` asks that an approved correction create a new version with its
  reason, author, date and explanation. No version or correction field exists.

Already fixed, not repeated here: since PR #203 (2026-10-29) the free check
scores every name label, penalises generic ones and asks the owner when it is
unsure; after payment the owner can still fix the name.

Interpretation: a name is only as good as its power to tell one business from
another. Matching must never rest on a phrase that many businesses use, and
the owner must be offered the names the business really trades under.

## Desired outcome

An answer counts as naming the business only when it names this business,
never another one that shares a generic phrase; the owner confirms the
names the business actually uses, its sub-brands included; each other
business appears once in the lists; and a delivered report found
objectively wrong is corrected as a visible, recorded new version, starting
with NV-8XAPUF.

## User and situation

The owner or manager of a clinic, hospital or other health business confirms
the business's names on the review screen before approval; later reads the
report. The founder corrects a delivered report when one is found wrong.

## Scope

- **Part A, the intake (one PR):** generic names never decide anything alone;
  the extraction offers sub-brands as names.
- **Part B, matching and recording (one PR):** generic names are left out of
  matching and of N-21's own-branch rule; one business, one entry.
- **Part C, corrections (one PR):** a new version for a delivered report,
  shown everywhere the report is read; then NV-8XAPUF's correction.
- The document changes these need (see "Changes to other documents").

## Non-scope

- The name picker of PR #203 and its unsure prompt: unchanged.
- Merging different names of one business ("FDC Dental Clinic Depok" and
  "Klinik Gigi Depok - FDC Depok"), or a chain's branches into one row.
  Only spellings that differ in case, spacing, punctuation and "&" are merged.
- Any change to the frozen web report beyond Part C's one notice line
  (Spec 025 G-04; PDF design plan D-1 option A).
- Rewriting any saved report or any provider answer. Reports already
  delivered keep their saved lists; only a correction adds a version.
- Counting a sub-brand for NV-8XAPUF: that changes what was audited and is a
  new audit, not a correction (Q-5).
- An owner-facing way to ask for a correction. Corrections stay
  founder-run.

## Decisions this spec relies on

| Decision | State | Used for |
| --- | --- | --- |
| Correct NV-8XAPUF's report | Founder, 2026-11-08 ("Koreksi") | Part C |
| Write this spec | Founder, 2026-11-08 | All |
| Name picker scores labels and asks when unsure (PR #203) | Founder, 2026-10-29; spec gate waived | Context; unchanged |
| The name can be fixed after payment | Founder, 2026-10-29 | Part A |
| The saved report never changes (S0, R-20) | Amended here, if approved | Part C |

## Founder questions

Each has a recommendation.

- **Q-1. Only generic names.** When every confirmed name (the name and every
  alias) looks generic, should the review ask for one name customers know
  before the owner can approve? **Recommended:** yes (A-02). A business whose
  only name is a phrase like "Klinik Gigi Depok" cannot be told apart in an
  answer, and `AUDIT.md` says to stop rather than guess.
- **Q-2. Sub-brands.** Should the extraction list the names the business uses
  for itself on its site, sub-brands included ("Medikids"), pre-filled in
  "Nama lain" as aliases are today, for the owner to keep or remove?
  **Recommended:** yes (A-03). The other choice shows them as suggestions the
  owner must tap to add.
- **Q-3. How a correction is made.** **Recommended:** rebuild the report from
  the order's saved answers with the code of the day, the writer included,
  and run every check (C-04). It costs at most USD 3.24 a correction: up to
  three writer calls, as for any report, at USD 1.08 each at the ceiling with
  Claude Opus 5.5 (`spend-worst-case.test.ts`). The other choice is to
  hand-edit the affected sentences; with NV-8XAPUF that means about eight
  places, each a risk of a new mistake.
- **Q-4. Who is told.** **Recommended:** every correction emails the order
  address once, with a fixed text and the same report link (C-05), as Spec
  018 R-21a already emails missing results. The other choice is that the
  founder decides each time.
- **Q-5. NV-8XAPUF's correction.** **Recommended:** correct only the false
  match: the generic name stops deciding "named", so P7 becomes "not named"
  and every count, sentence and recommendation follows from the rebuild. The
  other choice also counts "Medikids" as the clinic; that needs the owner to
  confirm it and changes what was audited, so it belongs in a new audit.
- **Q-6. Old reports' double spellings.** **Recommended:** leave delivered
  reports as they are (NV-3WDSAY). Two spellings make one business appear
  twice, but no count is wrong. The other choice corrects NV-3WDSAY too.
- **Q-7. The notice on the frozen web report.** **Recommended:** allow the
  one correction line of C-03 on the web report, as Spec 024 Part 4 added one
  line. Without it, the web report would show corrected facts with no sign
  that they changed.

## Experience

**Intake.** On the review screen the "Nama lain" row arrives with the names
the site uses for the business, sub-brands included, which the owner keeps or
removes as today. A name that looks generic carries a short note that Nuave
does not use it to find the business in AI answers. If every name looks
generic, the review asks for one name customers know before approval.

**Report.** An answer that mentions a generic phrase is not counted as naming
the business. Each other business appears once.

**Correction.** When the founder corrects a report, the owner gets one email
saying the report was corrected and why, with the same link. The web report
and the PDF show one line near the top: the date, the reason and that the
first version is kept. Everything else reads as the corrected report.

All customer text is Indonesian and follows `docs/VOICE.md`. It fits a
clinic and a hospital alike (Spec 025 G-08). Exact strings are approved in the
review of the PR that adds them.

## Requirements

### Part 0: rules for every requirement

- **G-01 One test for "generic".** "Generic" means what the name picker
  already uses: `looksGeneric` (business-name.ts L208-213), a name with a
  search word ("terdekat", "murah", "terbaik" …) or made only of descriptive
  words and place names. It is exported once and reused; no second word list.
- **G-02 Nothing saved is rewritten.** Intake records, provider answers and
  saved reports stay as they are. A correction adds a version (Part C).
- **G-03 Old reports.** Reports saved before Part B keep rendering as today,
  except through a correction. The protected snapshots pass unchanged.
- **G-04 Privacy.** No phone number or email address in any new field, log,
  notice or email body (AGENTS.md; Spec 018 R-28).

### Part A: the intake

- **A-01 Generic names are marked.** On the review screen, a name or alias
  that looks generic (G-01) shows the note "Nama ini terlalu umum, jadi tidak
  dipakai untuk mencari bisnis Anda di jawaban AI." (draft wording). The
  owner can keep it; it stays the business's label.
- **A-02 One distinctive name.** Approval needs at least one confirmed name
  that does not look generic. When none does, the review shows "Tambahkan
  nama yang dikenal pelanggan, misalnya nama merek Anda." (draft wording) on
  the "Nama lain" row, and the approval button stays inactive until one is
  added (Q-1). The server's approval check enforces the same rule.
- **A-03 Sub-brands from the site.** The extraction prompt gains one
  instruction for `brand_name_variants`: the names this business uses for
  itself on its own pages, such as a short name, an older name or a
  sub-brand its branches trade under; never another business, never a
  service, never a generic phrase. They reach "Nama lain" as aliases do today
  (Q-2), within today's limits (12 names, 160 characters, no duplicates).
  The extraction call, its model and its cost are unchanged.
- **A-04 Saved as today.** The confirmed name and aliases are saved in
  `intake_json.context.identity` exactly as today (smart-intake-contract.ts
  L783-789). No new field, so old intakes read the same.

### Part B: matching and recording

- **B-01 Generic names do not match.** Every place that finds the business's
  names in text uses only the confirmed names that do not look generic:
  `namedOutcome` and the ChatGPT and Google checks, `findNames` in the writer
  and its checker, the quote check, the report's highlights and the owner's
  row (TwoSourceReport.tsx L781 and L922; AnswersTable.tsx L56;
  mark-names.ts). One function returns that list; every caller uses it.
- **B-02 Generic names do not hide others.** N-21's own-branch rule
  (two-source.ts L328-333; google.ts L146-149) uses the same list, so a
  competitor's title that holds a generic own name is another business.
- **B-03 One business, one entry.** Where other businesses are recorded
  (chatgpt.ts `chatgptBusinesses`; google.ts; two-source.ts across answers;
  `competitorFacts`), two names are the same business when they are equal
  after lowercasing, turning "&" into "and", and removing every character that
  is not a letter or a digit. The first spelling seen is kept, and the
  answers and cards of both count once for it. Nothing else merges names.
- **B-04 Version.** Reports built with Part B carry a new
  `two_source.version`, so Spec 018 R-29's rule keeps older reports on
  today's renderer.

### Part C: corrections

- **C-01 A version, not an overwrite.** A correction adds a row to a new
  table, `report_corrections`: order, version number (2, then 3 …), the
  corrected report JSON, reason, author, explanation, and time. The order's
  `report_json` stays the first version, unchanged (R-20 holds for it).
- **C-02 Read everywhere.** Every reader of a delivered report uses the
  latest version when a correction exists: `/api/report`, the web report
  (`SavedReport.tsx`), the PDF route, the print pages (`/r/print`), the
  worksheet (Spec 025 Part B, when it ships), and the support export. The
  support export also lists every version.
- **C-03 One notice line.** The web report and the PDF show near the top:
  "Laporan ini dikoreksi pada <tanggal>. <Penjelasan> Versi pertama tetap
  disimpan Nuave." (draft wording). The explanation is at most 40 words,
  says what changed and why, and gives no cause for the business's result
  (`AUDIT.md`). This is the only change to the frozen web report (Q-7).
- **C-04 How a correction is made.** A founder-run script, never a page or a
  customer action:
  1. reads the order's saved answers and intake, with no new question to
     ChatGPT, Google or any other source;
  2. rebuilds the report with the code of the day, the writer included (up
     to three writer calls, as for any report), and runs every check the
     report pipeline runs;
  3. prints the old and new key counts and the verdict side by side;
  4. writes the version only with an explicit flag, the founder's name as
     author, the reason and the explanation.
  It refuses an order that is not delivered. Its writer calls are reserved
  in the spend ledger under a new stage, `correction`, allowed only for
  delivered orders, with a cap of three report calls' worst case (USD 3.24
  with today's writer), and settled like report calls; a refused reservation
  stops the script. Each correction needs a founder decision in
  `DECISION_LOG.md`, which also approves its spend (AGENTS.md).
- **C-05 The email.** After the version is written, the order address gets
  one email with a fixed text ("Laporan Nuave Anda sudah dikoreksi …"), the
  explanation and the same report link (Q-4). The link token does not change.
- **C-06 NV-8XAPUF.** After Part B ships and with the founder's decision
  recorded, NV-8XAPUF is corrected under Q-5's answer. Expected: ChatGPT
  names the clinic in 0 of 10 answers, P7 reads "Tidak disebut", Klinik Gigi
  Dentes Depok counts as another business, and every count, sentence and
  recommendation comes from the rebuild. The founder reads the new version
  before C-05's email goes.

### Changes to other documents

Each change is made in the PR named and reviewed there.

| Document | Change | PR |
| --- | --- | --- |
| `docs/DECISION_LOG.md` | NV-8XAPUF to be corrected; this spec's approval and answers | This spec's PR |
| Spec 018 | R-16: generic names do not decide "named" (G-01, B-01); N-21 reads the same list; R-21a: corrections follow Spec 026 Part C | Parts B and C |
| Spec 013 | R-21 and R-22: the generic note, the one-distinctive-name rule, and the extraction's sub-brands | Part A |
| Spec 016 R-20, the S0 decision, Spec 018 R-29, Spec 021 P-04 | "The saved report never changes" gains: a founder-approved correction adds a new version (Part C) | Part C |
| `docs/AUDIT.md` | "Preserve the original evidence" names Part C as the way a correction is made | Part C |
| Spec 025 | Non-scope's two name problems point to this spec | This spec's PR |

## Failure and recovery

- **The extraction returns no sub-brands:** "Nama lain" holds what it holds
  today; the owner can add names as today.
- **Every confirmed name is generic in an old order:** matching finds no name,
  so the business is "not named" everywhere rather than guessed (`AUDIT.md`).
  Such an order is a candidate for a correction or a new audit.
- **A correction's rebuild fails a check:** nothing is written; the script
  prints why. The first version stays the report.
- **The correction email fails:** the version stays written; the founder
  resends by hand (Spec 018 R-21a's path).
- **Never:** an overwritten report, a correction without its notice, a
  generic name deciding "named", a merged pair of names that differ by more
  than case, spacing, punctuation and "&".

## Evidence, data, privacy, and cost

- **Evidence:** the corrected report is built only from the order's saved
  answers; its facts and counts come from code as for any report.
- **Data:** one new table (Part C). No new intake field; no new provider
  data.
- **Privacy:** G-04. The correction's explanation, notice and email carry no
  contact data.
- **Cost:** Part A changes one instruction in an existing call. Part B adds
  nothing. A correction costs at most USD 3.24 (C-04), approved with each
  correction's decision.

## Acceptance criteria

**Part A**

- **AC-A1.** Given aliases "MHDC Clinic" and the name "Klinik Dokter Gigi
  Terdekat", the review marks the name with A-01's note and allows approval.
- **AC-A2.** Given only "Klinik Gigi Depok" with no alias, the review shows
  A-02's line, the approval button is inactive, and a direct approval request
  to the server is refused; adding "Klinik Seruni" enables it.
- **AC-A3.** Given a fixture site whose pages name a sub-brand its branches
  trade under, the extraction's aliases include that sub-brand and no other
  business's name (a recorded fixture run, as the extraction's tests do).
- **AC-A4.** An intake saved before Part A loads and approves as before.

**Part B**

- **AC-B1.** Given NV-8XAPUF's P7 answer as a synthetic fixture (the listing
  title "Klinik Gigi Dentes Depok | Klinik Dokter Gigi Terdekat Depok", the
  own names "Klinik Dokter Gigi Terdekat", "MHDC Clinic", "MHDC Group"), the
  outcome is "not named", and the Dentes title is another business.
- **AC-B2.** Given an own name "Sozo Clinic" and a card "Sozo Skin Clinic -
  Malang", the card is still the owner's branch (N-21 unchanged for
  distinctive names).
- **AC-B3.** "Hill Skin Aesthetic & Beauty Clinic" and "Hill Skin | Aesthetic
  And Beauty Clinic" are one business; "Praktik dr. Erlina, Sp.DVE" and
  "Praktik dr.Erlina,SpDVE" (synthetic) are one; "Erha Clinic" and "Erha
  Clinic Depok" stay two.
- **AC-B4.** The protected report snapshots and every report saved before
  Part B render unchanged.

**Part C**

- **AC-C1.** Writing a correction adds a row and leaves `orders.report_json`
  byte for byte the same.
- **AC-C2.** With a correction, every reader in C-02 shows the corrected
  report; the web report and the PDF show C-03's line with the date and
  explanation; without one, nothing changes.
- **AC-C3.** The script refuses an undelivered order, writes nothing without
  its flag, writes nothing when the rebuild fails a check, and stops when the
  `correction` reservation is refused; the ledger allows that stage only for
  delivered orders, up to its cap.
- **AC-C4.** NV-8XAPUF's correction shows 0 of 10 for ChatGPT and "Tidak
  disebut" for P7, and the founder's reading of the new version is recorded
  before the email goes.

**Every PR**

- **AC-E1.** `npm run verify` passes, `verify-nuave` runs the journey, and one
  independent verdict covers the exact head (`docs/WORKFLOW.md`).

## Open questions

Q-1 to Q-7, for the founder.

## Implementation notes

- Part B before Part C: NV-8XAPUF's rebuild needs Part B's matching.
- `looksGeneric` is module-private today; export it rather than copying it.
- The report's business name on the cover stays the confirmed name; the
  generic note is shown only in the intake.

## Verification record

Complete after implementation:

- Verification artifact: `specs/026-business-names/VERIFICATION.md`
- Result: Pending
- Date: Pending
- Verified commit or working-tree state: Pending
