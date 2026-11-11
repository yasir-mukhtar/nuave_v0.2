# NV-8XAPUF's report correction (Spec 026 C-04)

> Superseded (2026-11-11): Spec 027 Part A changed the shared rules this
> correction reads, so `run.mjs` now refuses to run. `correction.ts` and its
> tests stay as the record of the correction.

This script was written for one order, NV-8XAPUF, under
[Spec 026](../../specs/026-business-names/SPEC.md) Part C. It is **not a
reusable tool**: it refuses any other order, and a second correction first
gets a reviewed change (`docs/AUDIT.md`, "Preserve the original evidence").

It corrects only the false match: the confirmed name "Klinik Dokter Gigi
Terdekat" reads like a search phrase, and before Part B it counted as the
clinic inside another clinic's title. It asks no provider anything, reads no
page, makes no model call and sends no email. It writes one row of
`report_corrections` (version 2) only with `--write`; `orders.report_json`
stays the first version, unchanged, and the link and its secret do not
change.

`correction.ts` holds the computation (tested in
`tests/nv-8xapuf-correction.test.ts` on synthetic orders); `run.mjs` is the
command line.

## 1. Export the order (read-only)

The founder runs these read-only queries. They are the report-writer test's
export queries (`scripts/report-writer-test/harness.ts`, `exportQueries`)
with the link columns added, and read no email, payment or link-secret
column. Keep every answer in the git-ignored `.local-evidence/`.

```sh
mkdir -p .local-evidence/spec026-part-c
npx wrangler d1 execute SPEND_DB --remote --json --command "SELECT id, order_number, mode, environment, state, created_at, started_at, completed_at, report_attempts, payment_kind, intake_json, report_json, link_expires_at, link_off FROM orders WHERE order_number = 'NV-8XAPUF'" > .local-evidence/spec026-part-c/NV-8XAPUF-order.json
npx wrangler d1 execute SPEND_DB --remote --json --command "SELECT order_id, prompt_id, position, status, attempts, next_attempt_at, last_failure, attempts_json, observation_json, g_status, g_attempts, g_next_attempt_at, g_last_failure, g_empty, g_result_json, c_facts_json FROM order_questions WHERE order_id = (SELECT id FROM orders WHERE order_number = 'NV-8XAPUF') ORDER BY position" > .local-evidence/spec026-part-c/NV-8XAPUF-questions.json
npx wrangler d1 execute SPEND_DB --remote --json --command "SELECT order_id, version, created_at FROM report_corrections WHERE order_id = (SELECT id FROM orders WHERE order_number = 'NV-8XAPUF')"
```

The last answer must be empty: the script adds version 2 only.

Wrangler keeps a copy of each answer, the order's intake and report
included, in its own log folder outside `.local-evidence/`. Delete those
logs right after the export:

```sh
rm -f ~/.config/.wrangler/logs/wrangler-*.log
```

## 2. Dry run (free; writes nothing)

```sh
node scripts/nv-8xapuf-correction/run.mjs \
  --order .local-evidence/spec026-part-c/NV-8XAPUF-order.json \
  --questions .local-evidence/spec026-part-c/NV-8XAPUF-questions.json \
  > .local-evidence/spec026-part-c/dry-run.txt
```

It prints C-04's steps:

1. refuses an order that is not delivered, whose link period has ended
   (12 months after delivery) or whose link is switched off;
2. the reproduction guard, then the fields recomputed with Part B's code: each
   answer's "named", the side of every title that holds the search-phrase
   name (B-01 rules 1 to 4, website first), the counts, measures and details
   that follow, the topic list, a joining title's business row (only while
   its list holds fewer than 10 names; otherwise it is left out and listed),
   and the owner's card count and listing data. Every other field is copied
   from the delivered report. It also lists each Google summary whose text
   holds the search-phrase name, for the founder to judge;
3. every writer field the report's checks now reject, and every field that
   cites a changed answer or states a changed count;
4. the replacements applied, if a file is given;
5. every changed field, old and new;
6. whether the write would be refused, and why.

If the guard fails, the matching code has changed since delivery: nothing is
written, and the next step is a reviewed fix to this script.

`--derive-link-period` lets a dry run read an older export without
`link_expires_at` and `link_off` (as made by the report-writer test): the
link period is then taken as `completed_at` plus 12 months, as store.ts sets
it. A write refuses it.

## 3. Replacements (the founder approves them)

For each field step 3 lists, the founder writes a replacement in
`.local-evidence/spec026-part-c/replacements.json`, never in Git or the
decision log:

```json
{
  "order_number": "NV-8XAPUF",
  "replacements": {
    "conclusion": "…",
    "two_source_writing.verdict": "…",
    "key_findings.1": { "title": "…", "explanation": "…", "evidence_prompt_ids": ["NUAVE-DT-07"] },
    "priorities.0.evidence_prompt_ids": ["NUAVE-DT-04", "NUAVE-DT-01"]
  }
}
```

A path names a writer field (findings and recommendations count from 0). A
replacement may also add a field the checks missed. Every replacement must
pass the same checks (the source and count check, the quote check, Part B's
field rules, a headline's confirmation, `validateReportContent`), hold no
email or phone number, and state no changed count, and the report must still
show on the web page and in the PDF; otherwise nothing is written. Run the
dry run again with `--replacements <file>` until step 6 says "Ready".

## 4. Write (after the founder's decision)

Only after a `DECISION_LOG.md` entry approves the printout of step 5:

```sh
node scripts/nv-8xapuf-correction/run.mjs \
  --order .local-evidence/spec026-part-c/NV-8XAPUF-order.json \
  --questions .local-evidence/spec026-part-c/NV-8XAPUF-questions.json \
  --replacements .local-evidence/spec026-part-c/replacements.json \
  --write --remote --author "<founder>" --reason "<reason>" --explanation "<explanation>"
```

The explanation is the notice line's middle sentence (C-03): at most 40
words and 280 characters, one line, ending with a full stop. `--local`
writes to the local development database instead. The INSERT adds the row
only while the order is still delivered with the same saved report, its link
is on and in its period, and no correction exists yet.
