# Spec 026: Business names that identify the business, and correcting a delivered report

> Status: **Draft** (revision 7, after the sixth independent review)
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
2. `docs/AUDIT.md`: "Confirm the business first" (L91-102), the screen and
   PDF rule (L399-407) and "Preserve the original evidence" (L475-481).
3. `docs/DECISION_LOG.md`, 2026-10-29: "The free check picks the real name
   and asks when unsure" (PR #203) and "After payment the business name can
   be fixed"; 2026-11-08: "Correct NV-8XAPUF's report".
4. `specs/018-search-grounded-chatgpt-google-audit/SPEC.md`: R-16 (L698-708),
   R-21a (L755-760), R-29 (L847-851), AC-08; `VERIFICATION.md` note N-21.
5. `specs/013-*/SPEC.md` R-21 and R-22 (the review's "Nama lain" row);
   `specs/016-*/SPEC.md` R-20; `specs/021-report-v2/SPEC.md` P-04;
   `specs/025-report-v3-phase-0/SPEC.md` G-04, G-07 and Non-scope.
6. Code:
   - names: `src/lib/audit/business-name.ts` (`readsLikeSearch` L204-206,
     `looksGeneric` L208-213, the word lists L93-117);
   - intake: `src/lib/intake/smart-intake-contract.ts` (aliases L329-332,
     L613-626, the saved identity L783-789); `src/lib/intake/SmartReview.tsx`
     (`AliasFields`, L230-306); the extraction prompt in
     `src/lib/audit/openai.ts` (L362-397);
   - matching: `src/lib/checks/named.ts`; `src/lib/checks/chatgpt.ts`
     (L135-174, L320); `src/lib/checks/google.ts` (L131-205, L253-260);
     `src/lib/checks/listings.ts` (L125-136); `src/lib/audit/contracts.ts`
     (`containsIdentity` L365-370, `normalizeReportEvidence` L581-640,
     `validateReportContent` L968-1034); `src/lib/audit/find-names.ts`;
   - recording and the report: `src/lib/orders/two-source.ts` (the names list
     L89-92, N-21 L328-333, L357-367, L431-443, L532-566);
     `src/app/audit/report/TwoSourceReport.tsx` (L727, L781, L922),
     `AnswersTable.tsx` (L56), `mark-names.ts`;
   - storage and readers: `src/lib/orders/store.ts` (`saveReport`
     L1098-1132, link hash L1168, `savedReport` L1289-1319);
     `src/lib/orders/support.ts` (L177-200, L266-275);
     `src/lib/orders/retention.ts` (`purgeOrder`, L119-150);
     `src/lib/orders/pages.ts` (L33-45); `src/lib/spending/spend-ledger.ts`
     (L84-91, L454-493).

Do not load: `archive/`, superseded plans, `experiments/` other than
`experiments/business-name-test/` (104 hand-checked sites).

## Problem

Evidence from the founder's two two-source orders, read on 2026-11-08 (the
claims count, Spec 025 P-03):

- **A search phrase was counted as the clinic.** NV-8XAPUF's confirmed name
  is "Klinik Dokter Gigi Terdekat". The old name picker took it from
  mhdc.co.id's `og:site_name` tag; the 2026-10-29 decision log calls it the
  order's Google listing name, so the clinic's own listing may carry it too.
  ChatGPT's seventh answer lists another clinic, "Klinik Gigi Dentes Depok |
  Klinik Dokter Gigi Terdekat Depok". Its listing's site is
  klinikgigidentes.com, and "Dentes" is neither on mhdc.co.id's home page,
  which lists 42 branches, nor on its Medikids Wakaf Depok page. Whole-word
  matching (R-16) found the phrase, so the report says the clinic was named in
  1 of 10 ChatGPT answers. The true count is 0, and the answer does not cite
  MHDC's site either. The wrong 1 runs through the saved counts, the
  measures, P7's detail, the verdict, the conclusion, two of the six findings
  and the evidence of the first recommendation.
- **The same phrase hides other businesses.** N-21's rule treats any name
  that holds an own name as whole words as the owner's branch
  (two-source.ts L328-333; google.ts L146-149), so a competitor's title that
  holds the phrase is dropped as if it were the owner's.
- **The business's own brands were never offered as names.** MHDC's branches
  trade as "Medikids" (for example Medikids Wakaf Depok), which is not among
  the confirmed names. ChatGPT named a Medikids branch in 4 answers and an AI
  Overview in 1, and the report counts it as another business. Aliases come
  from the paid extraction's `brand_name_variants`, whose prompt gives no
  instruction for that field (openai.ts L362-397). The branches the site
  publishes never become aliases (smart-intake-contract.ts L329-332).
- **One business appears under two spellings.** NV-3WDSAY's list holds "Hill
  Skin Aesthetic & Beauty Clinic" and "Hill Skin | Aesthetic And Beauty
  Clinic", and a doctor's practice with and without a space after "dr.".
  Names are de-duplicated by exact string only (chatgpt.ts L161-174;
  two-source.ts L357-367).
- **A delivered report cannot be corrected.** The saved report never changes
  (R-20, S0; `saveReport` writes only when `report_json` is empty). Yet
  `AUDIT.md` asks that an approved correction create a new version with its
  reason, author, date and explanation. No version or correction field
  exists.

Already fixed and not repeated here:

- Since PR #203 (2026-10-29), the free check scores every name label, gives
  generic ones a penalty, and asks the owner when it is unsure.
- After payment, the owner can still fix the name.

Interpretation: a name is only as good as its power to tell one business from
another. A search phrase cannot do that. Names made only of descriptive words
often can: "Jakarta Aesthetic Clinic", "Bandung Skin Centre" and "Rumah
Vaksinasi" are real brands among the 104 hand-checked sites.

## Desired outcome

- An answer counts as naming the business only when it names this business,
  never another one that shares a search phrase.
- The owner confirms the names the business actually uses, its sub-brands
  included.
- Another business that the lists hold under several spellings appears once.
- A delivered report that is found to be objectively wrong is corrected as a
  visible, recorded new version, starting with NV-8XAPUF.

## User and situation

The owner or manager of a clinic, hospital or other health business confirms
the business's names on the review screen before approval, and later reads
the report. The founder corrects a delivered report when one is found to be
wrong.

## Scope

- **Part A, the intake (one PR).** A search-phrase name never stands alone,
  and the extraction offers sub-brands as names.
- **Part B, matching and recording (one PR).** Search-phrase names are left
  out of matching and out of N-21's own-branch rule; one business, one entry.
- **Part C, corrections (one PR).** A delivered report gets a new version,
  read everywhere the report is read; then NV-8XAPUF is corrected.
- The document changes these need (see "Changes to other documents").

## Non-scope

- The name picker of PR #203 and its unsure prompt: unchanged.
- Names made only of descriptive words and place names ("Bandung Skin
  Centre"). They keep matching as today, because many are real brands.
- Merging different names of one business ("FDC Dental Clinic Depok" and
  "Klinik Gigi Depok - FDC Depok"), or a chain's branches into one row.
  B-03 merges only spellings, plus a listing's search-phrase tail.
- Discovery's own word list (phrase.ts L9-47). It screens questions for the
  business's names, a different job, and it keeps using every confirmed
  name.
- Any change to the frozen web report beyond the two exceptions of Q-7
  (Spec 025 G-04; PDF design plan D-1 option A).
- Rewriting any saved report or provider answer. Reports already delivered
  keep their saved lists; only a correction adds a version.
- Counting a sub-brand for NV-8XAPUF. That changes what was audited, so it
  is a new audit, not a correction (Q-5).
- An owner-facing way to ask for a correction. Corrections stay founder-run.

## Decisions this spec relies on

| Decision | State | Used for |
| --- | --- | --- |
| Correct NV-8XAPUF's report | Founder, 2026-11-08 ("Koreksi") | Part C |
| Write this spec | Founder, 2026-11-08 | All |
| The name picker scores labels and asks when unsure (PR #203) | Founder, 2026-10-29; spec gate waived | Context; unchanged |
| The name can be fixed after payment | Founder, 2026-10-29 | Part A |
| The saved report never changes (S0, R-20) | Amended here, if approved | Part C |

## Founder questions

Each question has a recommendation.

- **Q-1. Only search-phrase names.**
  - The question: when every confirmed name (the name and every alias) reads
    like a search phrase, should the review ask for one name customers know
    before the owner can approve?
  - **Recommended:** yes (A-02). A business whose only name is "Klinik Gigi
    Terdekat" cannot be told apart in an answer, and `AUDIT.md` says to stop
    rather than guess.
- **Q-2. Sub-brands.**
  - The question: should the extraction list the names the business uses for
    itself on its site, sub-brands included ("Medikids")? They would arrive
    pre-filled in "Nama lain", as aliases do today, for the owner to keep or
    remove.
  - **Recommended:** yes (A-03).
  - The other choice: show them as suggestions the owner must tap to add.
- **Q-3. How a correction is made.**
  - **Recommended:** a targeted correction (C-04).
    - Code recomputes, from the order's saved answers, only the facts that
      depend on the business's names, and copies the rest as delivered.
    - Only the writer's sentences that the corrected facts no longer support
      are replaced. Nuave drafts each replacement, the founder approves its
      exact words, and the report's own checks must pass on it.
    - No model call, and no cost.
  - The other choice: rewrite the whole report with a new writer run.
    - It needs a budget of its own. The order's spending budget closes at
      delivery (spend-ledger.ts L488-493, L647).
    - The writer would work without the site's page text, which is dropped
      once the report is saved (pages.ts L44-45). Every finding would come out
      different, and the explanation would have to say so.
- **Q-4. Who is told.**
  - **Recommended:** every correction emails the order address once (C-05),
    as Spec 018 R-21a already emails missing results. The email has a fixed
    text, the explanation, and no link: the existing link keeps working and
    now shows the corrected version. Nuave keeps only the link's hash
    (store.ts L1168), so it cannot resend the same link.
  - The other choice: send a new link that replaces the old one, as a support
    resend does (support.ts L266-275).
- **Q-5. NV-8XAPUF's correction.**
  - **Recommended:** correct only the false match. The search-phrase name
    stops deciding "named", so P7 becomes "not named", and every count and
    every sentence that rests on it follows.
  - The other choice: also count "Medikids" as the clinic. That needs the
    owner to confirm it and changes what was audited, so it belongs in a new
    audit.
- **Q-6. Old reports' double spellings.**
  - **Recommended:** leave delivered reports as they are (NV-3WDSAY). Two
    spellings make one business appear twice, but no count is wrong.
  - The other choice: correct NV-3WDSAY too.
- **Q-7. Two exceptions to the frozen web report.**
  - **Recommended:** allow both. Without the first, the web report would
    show corrected facts with no sign that they changed. Without the second,
    the web page would highlight a phrase that the report says does not name
    the business.
  - **(a) The correction line (C-03).** It is the only text the web report
    gains, as Spec 024 Part 4 added one line.
  - **(b) Highlighting from the saved list (B-04).** On a report built or
    corrected under this spec, the web page highlights names, and finds the
    owner's row, from the report's saved list of matching names. Every other
    report renders exactly as today. The PDF reads the same list, so screen
    and PDF stay the same (`AUDIT.md` L399-407).

## Experience

**Intake.**

- On the review screen, the "Nama lain" row arrives with the names the site
  uses for the business, sub-brands included. The owner keeps or removes
  them, as today.
- A name that reads like a search phrase carries a short note: Nuave does not
  use it on its own to recognise the business in AI answers.
- If every name reads like a search phrase, the review asks for one name
  customers know before approval.

**Report.**

- An answer counts as naming the business through a name customers know,
  or through the business's own listing, on its own site, titled with its
  confirmed name. A search phrase alone never counts.
- A business saved under several spellings appears once.

**Correction.**

- When the founder corrects a report, the owner gets one email. It says the
  report was corrected and why, and that the link they already have now
  shows the corrected version.
- The web report and the PDF show one line near the top: the date, the
  reason, and that the first version is kept. Everything else reads as the
  corrected report.

All customer text is Indonesian and follows `docs/VOICE.md`. It fits a
clinic and a hospital alike (Spec 025 G-08). Exact strings are approved in the
review of the PR that adds them.

## Requirements

### Part 0: rules for every requirement

- **G-01 One test.**
  - A "search-phrase name" is a name with a search word, as the name picker
    already tests it: `readsLikeSearch` (business-name.ts L204-206), with the
    words "terdekat", "terbaik", "murah", "harga", "promo" and the rest of
    `SEARCH_PHRASE_WORDS` (L113-117).
  - It is exported once and reused; no other list decides it.
  - Names made only of descriptive words are not search-phrase names.
- **G-02 Nothing saved is rewritten.** Intake records, provider answers and
  saved reports stay as they are. A correction adds a version (Part C).
- **G-03 Old reports.** Reports saved before Part B render as today, except
  through a correction. The protected snapshots pass unchanged.
- **G-04 Privacy.** No phone number or email address in any new field, log,
  notice or email body (AGENTS.md; Spec 018 R-28).

### Part A: the intake

- **A-01 Search-phrase names are marked.**
  - On the review screen, a name or alias that reads like a search phrase
    (G-01) shows a note. Draft wording: "Nama ini terdengar seperti kata
    pencarian, jadi Nuave tidak memakainya sendirian untuk mengenali bisnis
    Anda di jawaban AI."
  - The owner can keep it, and it stays the business's label.
- **A-02 One name customers know.**
  - Approval needs at least one confirmed name that does not read like a
    search phrase (Q-1).
  - When there is none, the "Nama lain" row shows a line. Draft wording:
    "Tambahkan nama yang dikenal pelanggan, misalnya nama merek Anda."
  - The approval button stays inactive until such a name is added.
  - The server's approval check (smart-intake-contract.ts L752-758) enforces
    the same rule.
- **A-03 Sub-brands from the site.**
  - The extraction prompt gains one instruction for `brand_name_variants`:
    the names this business uses for itself on its own pages. These include
    a short name, an older name, or a sub-brand its branches trade under.
    Never another business, never a service, and never a search phrase.
  - They reach "Nama lain" as aliases do today (Q-2), within today's limits:
    12 names, 160 characters each, no duplicates.
  - The extraction call, its model and its cost are unchanged.
- **A-04 Saved as today.**
  - The confirmed name and aliases are saved in
    `intake_json.context.identity` exactly as today (smart-intake-contract.ts
    L783-789).
  - There is no new intake field, so old intakes read the same.

### Part B: matching and recording

- **B-01 Two lists from one.** Today one list, the name plus the aliases
  (two-source.ts L89-92), serves every job. Part B derives two lists from it.
  - **Confirmed names** are the whole list, unchanged. They serve:
    - the label and the owner's row label (TwoSourceReport.tsx L727);
    - the writer's facts and its checker, which take `facts.names`
      (two-source-writer.ts L56-61; two-source-report.ts L474, L653);
    - the quote check (quote-check.ts L454-467);
    - discovery's screening of questions.
  - **Matching names** are the confirmed names that do not read like a search
    phrase (G-01). They serve every place that decides whether an answer
    names the business, or whether another business is the owner's:
    - `namedOutcome` and the ChatGPT check (chatgpt.ts L320);
    - Google's "named" and its list of businesses (google.ts L139-168,
      L198-205);
    - `containsIdentity` in `normalizeReportEvidence` (contracts.ts L581-640),
      which sets each answer's appearance and gates "recommended", and in
      `validateReportContent` (L968-1034);
    - N-21's own-branch rule (two-source.ts L328-333; google.ts L146-149);
    - `findNames` where it finds the business in answers (two-source.ts
      L556-559, and Spec 025's moment module);
    - the answers table's "menyebut nama Anda" (AnswersTable.tsx L56) and
      `deterministicDetailCopy` (contracts.ts L473-476), whose text reaches
      the support export;
    - the highlights (Q-7 (b)).
  - **The owner's site.** It is decided by the order's source
    (`identity.source`) with the same-site test of
    `locationPublishedOnCanonical` (smart-intake-contract.ts L388-408):
    "www." counts as the same site, and subdomains and lookalikes do not.
    When the source is on a host many businesses share, only that exact
    address is the owner's site, as the test already does for Instagram.
    The shared hosts are a fixed list in the code: instagram.com,
    facebook.com, linktr.ee, tiktok.com, youtube.com and x.com; a change to
    the list is reviewed like any rule.
  - **Whose listing it is.** For Google's listings (google.ts L253-260;
    listings.ts L125-136), ChatGPT's cards (two-source.ts L534, L566) and
    ChatGPT's brand entities (chatgpt.ts L163-165), in this order:
    1. a listing or card whose website (listings.ts L58-68) is on the
       owner's site is the owner's, whatever its title;
    2. otherwise, a title that holds a matching name as whole words is the
       owner's, as N-21 does today;
    3. otherwise, a title equal to a search-phrase name, after B-03's
       comparison, decides nothing: it is neither the owner's nor recorded
       as another business;
    4. any other title is another business.
  - **Cards that name the business.** As today, a ChatGPT card counts in the
    answer's text (R-16), so a card titled with a matching name names the
    business. A card titled exactly with a search-phrase name names the
    business only when its website is on the owner's site. A card on the
    owner's site under any other name is the owner's listing, so it is no
    competitor, but it does not name the business: R-16 counts confirmed
    names.
- **B-02 One function.** A single exported function returns both lists for an
  order, and every caller in B-01 uses it.
- **B-03 One business, one entry.**
  - This applies wherever other businesses are recorded: chatgpt.ts
    `chatgptBusinesses`, google.ts, two-source.ts across answers, and
    `competitorFacts`.
  - Two names are the same business when they are equal after these steps:
    1. remove a part after " | " that reads like a search phrase (a
       listing's search tail), but only when what remains is not generic by
       `looksGeneric` (business-name.ts L208-213), so "Klinik Gigi Depok |
       Klinik Gigi Murah Depok" keeps its whole title;
    2. lowercase;
    3. turn "&" into "and";
    4. remove every character that is not a letter or a digit.
  - These steps only decide which names merge. The recorded name is the
    first spelling seen, in full, and `findNames` searches only spellings
    that were seen in full, never a shortened form. Each answer counts once
    for the business, whichever seen spelling it uses (two-source.ts
    L556-559).
  - Nothing else merges names.
- **B-04 Saved with the report.**
  - Reports built with Part B save their matching names in the two-source
    block, plus a new `two_source.version`.
  - The web page and the PDF highlight from that saved list, and find the
    owner's row with it, only when the field is present (Spec 025 G-04;
    Q-7 (b)).
  - Older reports keep today's renderer and names (Spec 018 R-29).

### Part C: corrections

- **C-01 A version, not an overwrite.**
  - A correction adds a row to a new table, `report_corrections`. The row
    holds the order, a version number (2, then 3 …), the corrected report
    JSON, the reason, the author, the explanation and the time.
  - The order's `report_json` stays the first version, unchanged (R-20 holds
    for it).
  - The 12-month purge (`purgeOrder`, retention.ts L119-150) deletes an
    order's corrections with the order.
- **C-02 Read everywhere.**
  - When a correction exists, every reader of a delivered report uses the
    latest version. That means `savedReport` (store.ts L1289-1319), which
    serves `/api/report`, the print pages and the PDF route; the support
    export (support.ts L177-200), which also lists every version; and the
    worksheet (Spec 025 Part B), when it ships.
  - The ready email shows nothing from the report and is unchanged.
- **C-03 One notice line.**
  - The web report and the PDF show a line near the top. Draft wording:
    "Laporan ini dikoreksi pada <tanggal>. <Penjelasan> Versi pertama tetap
    disimpan Nuave."
  - The explanation is at most 40 words. It says what changed and why, and
    gives no cause for the business's result (`AUDIT.md`).
  - This line is Q-7 (a).
- **C-04 A targeted correction.** A founder-run script makes it (Q-3). It is
  never a page or a customer action. The script:
  1. reads the order's saved report, answers, ChatGPT facts, Google results
     and intake. It asks no new question of any provider and reads no page;
  2. recomputes, in memory, every saved field that code derives from the
     business's names or from which side a title is on, from the saved
     answer text, cards and sources. The implementation PR lists these
     fields; at least:
     - each answer's "named" outcome and appearance, with the matching names
       and B-01's card rule;
     - the side of every title that holds the search-phrase name (a listing,
       card or brand entity), decided by B-01's rules 1 to 4, website first,
       so the owner's own listings that hold the phrase on the owner's site
       stay the owner's;
     - the counts, measures and details that follow from those two;
     - the topic list `topics_missing` (Spec 018 R-18; two-source.ts L481);
     - the competitor facts (two-source.ts L483-488) of every title that
       changes side, built as `competitorFacts` builds them (answers, cards,
       website, rating), and the owner's own card count and listing data
       (two-source.ts L564-569).

     Every other code-built field is copied from the delivered report, so
     every other title keeps its delivered side and spelling (Q-5, Q-6).
     B-03's merging does not run in a correction.
     - A title that becomes another business joins the delivered list at
       its end, so no delivered name changes position, and only when that
       source's list holds fewer than 10 names; otherwise it is left out and
       the script reports it, so no delivered name drops out.
     - Reproduction guard: the script first recomputes every field on that
       list with the search-phrase name used as delivered. If that does not
       give the delivered values, the matching code has changed since
       delivery. The script stops and prints the difference, and the next
       step is a reviewed fix to the script that accounts for that change.
     - A Google business dropped when the check ran was never saved and
       cannot be restored. The script flags each Google summary whose text
       contains a search-phrase name, so the founder can judge it;
  3. keeps every writer field the recomputed facts still support. It lists
     each sentence the report's own checks now reject
     (`twoSourceWritingViolations`, the quote check, `validateReportContent`),
     and each field that cites a changed answer, such as a recommendation's
     evidence. The founder may add any field the checks miss;
  4. takes the replacement text for each listed item from a file that the
     founder approves with the correction's decision. The file lives in the
     git-ignored `.local-evidence/`, as the support export does
     (support.ts L172-176), never in Git or the decision log. Every
     replacement must pass the same checks;
  5. prints the old and new value of every changed field side by side;
  6. writes the version only with an explicit flag, the founder as author,
     the reason and the explanation.

  It refuses an order that is not delivered, or whose link period has ended
  (12 months after delivery; store.ts L1099, L1344). It makes no model call
  and spends nothing. Each correction needs a founder decision in
  `DECISION_LOG.md`, which approves the changes step 5 shows.
- **C-05 The email.**
  - After the version is written, the order address gets one email with a
    fixed text (draft: "Laporan Nuave Anda sudah dikoreksi …") and the
    explanation.
  - The email says that the link in the report email already sent now shows
    the corrected version. It holds no link, and it does not replace the
    link's secret (Q-4).
  - A lost or switched-off link goes through today's support resend: the
    email says that a reply to it brings a new link (`savedReport` serves
    nothing for a switched-off link, store.ts L1294-1299).
- **C-06 NV-8XAPUF.**
  - When: after Part B ships and with the founder's decision recorded, under
    Q-5's answer.
  - Expected result:
    - ChatGPT names the clinic in 0 of 10 answers, and P7 reads "Tidak
      disebut";
    - the Dentes listing title, which holds the phrase and is not on
      mhdc.co.id, is no longer the owner's and counts as another business
      when its list has room (C-04 step 2). Any of the owner's own listings
      that hold the phrase on mhdc.co.id stay the owner's, and every other
      title stays on its delivered side;
    - the verdict, the conclusion, findings 2 and 4 and the first
      recommendation's evidence are replaced or trimmed under C-04;
    - every writer field that C-04 step 3 does not list stays as delivered.
  - The founder reads the new version before C-05's email goes.

### Changes to other documents

Each change is made in the PR named and reviewed there.

| Document | Change | PR |
| --- | --- | --- |
| `docs/DECISION_LOG.md` | NV-8XAPUF to be corrected (done); this spec's approval and answers | This spec's PR |
| Spec 018 | R-16: search-phrase names do not decide "named"; a card titled exactly with one does only when its website is on the owner's site; a correction may recompute "named" from the saved answer. N-21: a listing on the owner's site is the owner's, then the matching names decide. R-21a: corrections follow Spec 026 Part C | Parts B and C |
| Spec 025 | G-07: the clinic's names in the moment and the counts are the matching names; Non-scope points to this spec (done) | Part B; this spec's PR |
| Spec 013 | R-21 and R-22: the search-phrase note, the one-name rule and the extraction's sub-brands | Part A |
| Spec 016 R-20, the S0 decision, Spec 018 R-29, Spec 021 P-04 | "The saved report never changes" gains: a founder-approved correction adds a new version (Part C) | Part C |
| `docs/AUDIT.md` | "Preserve the original evidence" names Part C as the way a correction is made | Part C |
| Spec 024 | The fixed-text file (G-05) gains C-03's correction line, and the designed PDF places it near the top | Part C |

## Failure and recovery

- **The extraction returns no sub-brands:** "Nama lain" holds what it holds
  today, and the owner can add names as today.
- **Every name of an old order reads like a search phrase:** no answer text
  can name the business, and only a card on the owner's site can, so the
  business is "not named" rather than guessed (`AUDIT.md`). Such an order is
  a candidate for a correction or a new audit.
- **A replacement fails a check:** nothing is written, and the script prints
  why. The founder approves a new text or drops the correction.
- **The correction email fails:** the version stays written, and the founder
  resends by hand (Spec 018 R-21a's path).
- **Never:**
  - an overwritten report;
  - a correction without its notice;
  - a search-phrase name deciding "named" without a listing on the order's
    own site;
  - a merge of two names that differ by more than case, spacing,
    punctuation, "&" or a search-phrase tail.

## Evidence, data, privacy, and cost

- **Evidence:** a corrected report's facts are recomputed by code from the
  order's saved answers. Its replaced sentences pass the report's own checks,
  and the founder approves them.
- **Data:** one new table (Part C), purged with the order. No new intake
  field and no new provider data.
- **Privacy:** G-04. The correction's explanation, notice and email carry no
  contact data.
- **Cost:**
  - Part A changes one instruction in an existing call.
  - Part B and Part C add no paid call.
  - AC-A3's one live extraction run is approved and recorded.

## Acceptance criteria

**Part A**

- **AC-A1.** Given the aliases "MHDC Clinic" and "MHDC Group" and the name
  "Klinik Dokter Gigi Terdekat", the review marks the name with A-01's note
  and allows approval.
- **AC-A2.** Given only "Klinik Gigi Terdekat", with no alias:
  - the review shows A-02's line;
  - the approval button is inactive;
  - a direct approval request to the server is refused;
  - adding "Klinik Seruni" enables approval.
- **AC-A3.** A unit test finds A-03's instruction in the extraction prompt.
  One live extraction of mhdc.co.id, approved by the founder with its cost
  recorded, returns "Medikids" among the aliases and no other business's
  name.
- **AC-A4.** An intake saved before Part A, with at least one name that does
  not read like a search phrase, loads and approves as before. One whose
  names all read like search phrases asks for a name (A-02).
- **AC-A5.** "Bandung Skin Centre" and "Rumah Vaksinasi" get no note and can
  be approved alone.

**Part B**

- **AC-B1.** Use NV-8XAPUF's P7 answer as a synthetic fixture: the title
  "Klinik Gigi Dentes Depok | Klinik Dokter Gigi Terdekat Depok" and the
  names "Klinik Dokter Gigi Terdekat", "MHDC Clinic" and "MHDC Group". Then:
  - the answer is "not named", and `normalizeReportEvidence` and
    `validateReportContent` agree;
  - the Dentes title is another business, merged with "Klinik Gigi Dentes
    Depok";
  - a listing titled exactly "Klinik Dokter Gigi Terdekat" with the website
    mhdc.co.id is the owner's own, and such a ChatGPT card counts as naming
    the business;
  - the same title with the website klinikgigidentes.com, or with no
    website, is neither the owner's nor a mention, and is not recorded.
- **AC-B2.** Given the names "Sozo Clinic", "Sozo Skin Clinic" and "SOZO" and
  a card "Sozo Skin Clinic - Malang", the card is still the owner's branch
  (N-21 unchanged for matching names).
- **AC-B2a.** For an order whose source is an Instagram profile: a card
  whose website is another Instagram profile is not the owner's, and a card
  whose website is that exact profile is. The same holds for a source on
  facebook.com and a card on another facebook.com page.
- **AC-B2b.** A branch card titled "Klinik Dokter Gigi Terdekat Depok" with
  the website mhdc.co.id is the owner's listing, not another business, and
  does not name the business; a brand entity titled exactly "Klinik Dokter
  Gigi Terdekat" with no website is neither the owner's nor recorded.
- **AC-B3.** Merging:
  - "Hill Skin Aesthetic & Beauty Clinic" and "Hill Skin | Aesthetic And
    Beauty Clinic" are one business, counted once per answer that names
    either;
  - the synthetic "Praktik dr. Ani, Sp.KK" and "Praktik dr.Ani,SpKK" are one;
  - "Erha Clinic" and "Erha Clinic Depok" stay two;
  - "Klinik Gigi Depok | Klinik Gigi Murah Depok" keeps its whole title, and
    no answer is searched for "Klinik Gigi Depok" unless that spelling was
    itself seen.
- **AC-B4.** "Bandung Skin Centre" still decides "named" (Non-scope).
- **AC-B5.** The protected report snapshots, and every report saved before
  Part B, render unchanged.

**Part C**

- **AC-C1.** Writing a correction adds a row and leaves
  `orders.report_json` byte for byte the same. Purging the order deletes the
  row.
- **AC-C2.** With a correction:
  - every reader in C-02 shows the corrected report;
  - the web report and the PDF show C-03's line, with the date and the
    explanation.

  Without a correction, nothing changes.
- **AC-C3.** The script:
  - refuses an undelivered order, and one past its link period;
  - stops and prints the difference when its recomputation with the
    delivered use of the search-phrase name does not reproduce the delivered
    values of the fields it recomputes;
  - copies every other code-built field from the delivered report, and
    leaves a title out of a full list (10 names) instead of dropping a
    delivered name;
  - makes no provider or model call;
  - writes nothing without its flag;
  - writes nothing when a replacement fails a check.
- **AC-C4.** In NV-8XAPUF's correction:
  - ChatGPT names the clinic in 0 of 10 answers, and P7 reads "Tidak
    disebut";
  - no field of the new version still states 1 of 10 or cites P7 as an
    answer that names the clinic;
  - every writer field that C-04 step 3 does not list is byte for byte the
    same as in the first version; every field on C-04 step 2's list equals
    its recomputation (P7 is in `topics_missing` when its topic ranks there,
    and a title that joins a list has its competitor row); every other
    code-built field is byte for byte the delivered one, apart from the saved
    matching names and B-04's version;
  - every title that does not hold the search-phrase name keeps its
    delivered side and spelling, and every title that holds it is decided by
    B-01's rules 1 to 4, website first: a branch title holding the phrase
    with the website mhdc.co.id stays the owner's (a synthetic fixture), and
    the Dentes title becomes another business when its list has room;
  - the founder's reading of the new version is recorded before the email
    goes, and the email holds no link and leaves the link's secret
    unchanged.

**Every PR**

- **AC-E1.** `npm run verify` passes, `verify-nuave` runs the journey, and one
  independent verdict covers the exact head (`docs/WORKFLOW.md`).

## Open questions

Q-1 to Q-7, for the founder.

## Implementation notes

- Part B comes before Part C, because NV-8XAPUF's recomputation needs Part
  B's matching.
- `readsLikeSearch` and `looksGeneric` are module-private today. Export them
  instead of copying them.
- The report's business name on the cover stays the confirmed name. The
  search-phrase note appears only in the intake.

## Verification record

Complete after implementation:

- Verification artifact: `specs/026-business-names/VERIFICATION.md`
- Result: Pending
- Date: Pending
- Verified commit or working-tree state: Pending
