# Spec 024 Part 3 (PR 3): notes for review

Branch `claude/vigilant-cerf-e5kktf`, cut from `main` at `a3a4488` (PR #210).
This file maps Part 3's acceptance criteria to their evidence and lists the
new fixed strings for the founder's approval.

## What Part 3 builds

- **Section 05 (L-01).** The "05 Lampiran" divider uses Part 1's template.
  A0 lists every question with:
  - its topic and monthly search volume;
  - its state for each source;
  - the appendix page it is on.
- **One page per question, A1 to A10 (L-02).**
  - The left column holds the question, its origin label (`label_text`), topic, volume, the date it was sent and the notes.
  - The right side holds the full ChatGPT answer (`raw_answer`) and the full Google text (`google.text`). Each is followed by its cited sources as a numbered list.
- **States (L-03).**
  - No AI Overview gets its card.
  - A failed check shows "Tidak dapat diuji" with "Minta bantuan", the mail to `support@nuave.ai` with the order number in the subject, as on the web. There is no re-run.
  - When there is no search volume, the line says so.
  - When no source is cited, the line says so.
- **Catatan Nuave (L-04, D-5).** Code builds the notes from saved facts only (`src/lib/report-pdf/appendix.ts`):
  - the site cited without the name, per source;
  - no AI Overview;
  - a failed check, per source;
  - no search volume;
  - no cited sources, per source;
  - no recorded business named, per source.

  The "berbeda" note and the stability note wait for their data.
- **Split by measuring (L-05, L-06).**
  - After the fonts load, the print page lays every answer out of sight, at the printed widths (`src/app/r/print/Appendix.tsx`).
  - When both answers fit side by side, the question is one page. Otherwise each source gets its own pages, set in two columns that fill left then right (founder, 2026-11-08: long text goes in columns). Each column is split at a paragraph, a list item or a table row, and the table's head repeats.
  - A paragraph longer than a column is cut between sentences, and a code block between lines.
  - Headings, a table's head and the sources heading never end a column.
  - Source lists split between items and keep their numbering.
  - The columns are measured at the width read from the printed page, and the room is the answer box's content height.
  - Nothing is cut or set smaller. The ready marker waits until the split is done.
  - Labels read "A3 · 1/2". Only the appendix moves, so the report pages and Daftar isi stay put.
- **Switch on and removed (L-07, Q-10, Q-11).**
  - `NUAVE_DESIGNED_PRINT` is gone. The route always sends the designed request, and the print page always asks for the designed body.
  - Reports saved before Spec 018 still never reach Browser Run.
  - A two-source report the web page cannot show still prints today's body (G-01). It now prints on A4 without today's footer, because the route cannot tell such a report apart in advance (it reads only the saved report, not the answers). That happens only when the saved evidence does not check out.
- **Also in this PR (founder, 2026-11-08).**
  - The PDF's business rows follow Spec 025 G-03's shared sort, `PDF_ROW_ORDER` in `row-order.ts`.
  - Pesaing's rest line reads "Bisnis lain yang juga disebut AI", because rows follow both sources together.
- **Refactor.** The shared page parts moved unchanged to `parts.tsx`. `AnswerMarkdown` gains a `bare` option, so the PDF styles the same elements itself. Its default output is unchanged.

## Independent review, round 1 (6a5e050): FAIL, fixed

The review found that a table split across pages lost one row per break. The
repeated head's height was not counted after a break, so the last row was
hidden by the box. The fix counts the head in every new share. A new
fixture, `long_table` (70 rows), now splits a table across six columns; the
browser check finds nothing overflowing and every row once. The other
findings were also fixed:
- headings now stay with what follows them;
- the widths are read from the page;
- the no-business note now says "…tidak menyebut <nama> atau bisnis lain
  yang tercatat di laporan ini", which is what the saved data supports;
- the no-sources note has a test;
- the founder's decisions are in the decision log;
- stale comments and the unused `escapeHtml` are removed.

A block other than a paragraph or code block (one list item or one table
row) that is taller than a whole column is still kept whole. No real answer
is expected to have one.

## Independent review, round 2 (185af49): PASS+NOTES, notes fixed

The round 2 review passed.
- It found nothing lost, repeated or clipped across 40 stress runs: long tables, long lists, a 160-sentence paragraph, a 220-line code block, nested lists and many headings.
- Note 1: a heading could still end a column when a table followed it.
- Note 2: in `longest_answer`, every question ended on a page with only Google's source list.

Both notes are fixed.
- A heading now keeps room for what follows it, up to the first unit that can end a column: a table's head brings its first row. A long paragraph or code block after a heading needs room only for its first lines, because the rest can continue.
- A split question's two flows now run as one, ChatGPT then Google, two columns a page. Google starts under its own heading wherever ChatGPT ends, so the near-empty pages are gone.
  - `longest_answer`: 63 → 53 pages.
  - `maximum`: 147 → 137 pages.
- Each source list carries `data-sources-of`, so the browser check still finds every source in order.

## Acceptance criteria

| AC | Evidence |
| --- | --- |
| AC-L1 | The browser check, on all 24 fixtures: across a question's parts, every saved answer's paragraphs are in the page text. Letters and digits are compared, so list marks, table bars and line breaks drop out. `appendix.test.tsx` does the same on three fixtures. |
| AC-L2 | `long_table` splits its 70-row table at rows across columns and pages, its head repeated, nothing overflowing. `longest_answer` and `maximum` split into "A1 · 1/4"-style parts, numbered without a gap. The folded labels equal the page list. The ready marker is set only with `data-appendix="split"`, after the measuring copy has left the page (`appendix.test.tsx`). |
| AC-L3 | `sources_44`: all 44 sources appear once, in order, numbered 1 to 44 across 4 pages, and every host matches (browser check). |
| AC-L4 | `failed_each_source`: the failed card, "Minta bantuan" as a mailto with "NV-FIKSI1", no button. `three_no_overview`: the no-AI-Overview card. `no_search_volume`: "Tidak ada data". |
| AC-L5 | Each note shows only with its fact (`appendix.test.tsx`, "a note shows only with its fact"). |
| AC-L6 | Run on this PR's preview (see "AC-L6 on the PR preview"). Both fixtures printed through the real path inside the 30 s load and 20 s ready limits. The whole request is above the 10 s fixture threshold on some runs; see the note there. |
| AC-L7 | The `wrangler-config.test.ts` check fails if `NUAVE_DESIGNED_PRINT` appears anywhere in the config. The route and print-page tests pin the designed request and body. |
| AC-G1, AC-G2 | The browser check, 26 of 26 (24 fixtures): page size, count and folded labels; nothing outside its box, overflowing or running into the footer; type sizes; embedded fonts. |
| AC-G5 | `npm run check` passes. The related unit tests pass (618). |

Local print timings (Chromium, the fixtures' ready plus print time):

| Fixture | Pages | Time | Size |
| --- | --- | --- | --- |
| typical | 34 | 1.6 s | 416 KB |
| sources_44 | 35 | 1.4 s | 359 KB |
| long_table (70-row table) | 36 | 1.4 s | 368 KB |
| longest_answer (700 and 450 words) | 53 | 2.0 s | 577 KB |
| maximum (1,200-word answers, 44 sources, ten findings and ten steps) | 137 | 2.5 s | 1.3 MB |

All are inside the 10 s and 3 MB fixture limits.

## AC-L6 on the PR preview (2026-11-08, founder-approved)

The founder approved the same check as Part 1's AC-F8. One synthetic order
went into the preview database (`nuave-v2-preview`; mode `synthetic`,
environment `preview`, an `example.com` address) for each fixture. Its PDF
was requested from `https://nuave-pr-214.mail-yasirmukhtar.workers.dev`
through `POST /api/report/pdf`, the call "Unduh PDF" makes. The order and its
questions, print codes and PDF counts were then deleted (0 rows left). This is
the real binding path: the Worker issues a print code, then Browser Run opens
`/r/print#<code>` and prints it. The preview was built from `185af49`.

| Fixture | Pages | PDF | Whole request, three runs |
| --- | --- | --- | --- |
| longest_answer (700 and 450 words, the saved-maxima class) | 63 | 951 KB | 8.8 s, 9.8 s, 15.7 s |
| maximum (1,200-word answers, 44 sources, ten findings and steps) | 147 | 2.06 MB | 9.3 s, 14.1 s, 11.4 s |

- Every page is 1080 × 607.92 pt.
- All fonts are embedded as CID TrueType, with none as Type 3.
- The file name is `Laporan-Nuave-<klinik>.pdf`.
- A long answer prints in two columns, as in the local print.
- **The 10 s fixture threshold.** Spec 024's Limits set it from Step 0's REST-endpoint runs. The real path adds Browser Run's own start-up: Part 1's 9-page PDF already took 7.9 to 9.7 s there. So the whole request passes 10 s on some runs, even for the saved-maxima class. All runs stay far inside the hard limits that decide whether a PDF is made: a 30 s page load and a 20 s ready wait. The founder agreed on 2026-11-08: 10 s stays the local fixture check, and on the real path the hard limits apply, with the times recorded (decision log).
- verify-nuave cannot finish an order on a preview, which has no background runner (as in Part 1). The PDF was therefore requested through the route the button calls.

## New fixed strings (Q-5): approved by the founder on 2026-11-08

They were written with the bahasa-indonesia-luwes skill and are in `src/lib/report-pdf/fixed-text.ts` (`APPENDIX_INDEX`, `APPENDIX`).

| Where | String |
| --- | --- |
| A0 | Label "Lampiran A"; title "Pertanyaan dan jawaban lengkap"; lede "Setiap pertanyaan dikirim persis seperti tertulis di bawah. Jawaban ChatGPT dan Google disalin utuh di halaman A1 sampai A10."; columns "No", "Pertanyaan yang dikirim", "Topik", "ChatGPT", "Google", "Hal."; "Dikirim"; "dari <tempat>" |
| Question page | "Pertanyaan yang dikirim", "Topik", "Pencarian", "±1.300 per bulan", "Tidak ada data", "Dikirim", "Catatan Nuave", "Sumber yang dikutip", "Tidak ada sumber yang dikutip.", "lanjutan" |
| No AI Overview card | "Google tidak menampilkan AI Overview" / "Pertanyaan ini tidak dihitung di angka Google." |
| Failed card | "Tidak dapat diuji" (settled) / "Pertanyaan ini tidak dihitung di angka ChatGPT." (or "Google") / "Minta bantuan" (settled) |
| Notes (D-5) | "Situs <nama> dikutip di jawaban ChatGPT, tetapi namanya tidak disebut." · "Google tidak menampilkan AI Overview untuk pertanyaan ini, jadi pertanyaan ini tidak dihitung di angka Google." · "ChatGPT tidak dapat diuji untuk pertanyaan ini, jadi pertanyaan ini tidak dihitung di angka ChatGPT." · "Tidak ada data jumlah pencarian untuk topik ini." · "Jawaban ChatGPT tidak mengutip sumber." · "Jawaban Google AI Overview tidak menyebut <nama> atau bisnis lain yang tercatat di laporan ini." |
| Two columns | No new string: a long answer's page keeps the source name, and "lanjutan" on later pages. |
| Pesaing (changed) | "Bisnis lain yang juga disebut AI" (founder, 2026-11-08; the web report's label) |

## What the founder sees after merge

The next PDF download of every two-source report is the designed PDF:
cover, Daftar isi, report pages, appendix and back cover. The web report
does not change.
