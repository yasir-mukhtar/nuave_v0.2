# Spec 024 Part 1 (PR 1): notes for review

Branch `claude/report-pdf-part1`, cut from `main` at `dbcab19` (PR #207).
This file maps Part 1's acceptance criteria to their evidence. It lists the
font licences, the type-role minimum sizes and the strings that still need
the founder's wording.

## What Part 1 builds

- **Fonts (F-01).** Static font files, one weight per file. They are loaded
  only in `src/app/fonts.ts` (`reportSerif`, `reportSans`, `reportLabel`,
  `reportCode`), with no preload and no generated fallback face. The files
  are in `src/assets/fonts/report/`.
- **Tokens (F-02).** `tokens.css` gains a `.report-pdf` block. The minimum
  size of each type role is in `src/lib/report-pdf/type-roles.ts`.
  `docs/DESIGN.md` gets the three changes that D-3 lists.
- **Print request (F-03).** `designedPdfRequest` is in
  `src/lib/orders/report-pdf.ts`. `pdfRequest` (today's A4 request) is
  unchanged.
- **Print page (F-04).** With the switch on, `/r/print` renders the
  designed body (`src/app/r/print/DesignedReport.tsx` and
  `designed.module.css`) for two-source reports. Other reports keep today's
  print.
- **Page list (F-05, F-06).** `src/lib/report-pdf/page-list.ts`. It uses
  the v3 order (`V3_PAGE_ORDER`), leaves out pages that have no data, and
  gives continued pages by word count, splitting at sentence ends. Pages
  whose template is not built yet are also left out (`PART_1_TEMPLATES`).
  Part 2 and Part 3 add their page kinds to that set.
- **`long_texts` and `ready_timeout` (F-07).** Both are on the `report_pdf`
  log line in `src/app/api/report/pdf/route.ts`.
- **Ready rule (F-08).** `src/app/r/print/font-ready.ts`.
- **Always-present pages (F-09).** Sampul, Daftar isi, Cara membaca
  laporan, the divider template, Penutup and Sampul belakang.
- **Switch (F-10).** `NUAVE_DESIGNED_PRINT` in `wrangler.jsonc`. It is
  `"off"` in production, `"on"` in `env.preview` and `"on"` in `env.dev`.
  Only the exact value `"on"` turns it on.
- **Fixed text (D-7).** All of it is in one file,
  `src/lib/report-pdf/fixed-text.ts`.
- **Fixtures.** `src/lib/report-pdf/fixtures.test-helper.ts`. All 18 are
  synthetic, plus a fixture for a report saved before Spec 018.

With the switch on, today's PDF from Part 1 has 6 pages, or more when the
Penutup text continues: Sampul, Daftar isi, Cara membaca, the 04 divider,
Penutup, Sampul belakang. Sections 01 and 05 show no divider until Parts 2
and 3 add their pages (F-09, Q-4).

## Acceptance criteria and evidence

Test files:

- **Unit tests:**
  - `src/lib/report-pdf/page-list.test.ts` (PL)
  - `src/lib/report-pdf/fixed-text.test.ts` (FT)
  - `src/lib/orders/report-pdf.test.ts` (RP)
  - `src/app/r/print/designed-report.test.tsx` (DR)
  - `src/lib/orders/wrangler-config.test.ts` (WC)
- **Browser test:** `tests/e2e/report-pdf-frame.spec.ts` (E2E). It runs in
  `npm run test:e2e` and covers every fixture.

### Part 1

| AC | Evidence | Status |
| --- | --- | --- |
| AC-F1 | RP "the designed request asks for the CSS page size, backgrounds, no header or footer, zero margins, and keeps the waits"; RP "with the switch on, the route sends the designed request to /r/print" | Pass |
| AC-F2 | PL "the order table is Part 0's table"; PL "`<fixture>`: every page is in v3 order …" (every fixture, Part 1 templates and all templates); PL "with every template … pages without data are left out"; PL "a text at its budget gets no continued page"; PL "a Temuan, Langkah or Penutup text over its budget gets as many continued pages as it needs"; PL "a title over its budget …"; PL "splitText splits at sentence ends" | Pass |
| AC-F3 | PL "`<fixture>`: each row points at its page …"; PL "… 05 points at the appendix's first page"; dark pages and back cover last in PL (every fixture) and E2E "designed print: `<fixture>`" (rendered `data-dark`, Daftar isi `data-target`) | Pass |
| AC-F4 | DR "is set only after the fonts have loaded"; DR "stays unset when a PDF font fails to load"; DR "is absent until the data has arrived (the print page)"; DR `pdfFontsReady` cases; E2E "the ready marker stays unset while a PDF font fails to load" (all font files aborted in a real browser) | Pass |
| AC-F5 | E2E checks every fixture's PDF: no `/Type3`, and every embedded font is one of the PDF fonts. `pdffonts` output for the maximum fixture is below. | Pass (local Chromium) |
| AC-F6 | `npm run check:typography` passes; FT "no font loader exists outside src/app/fonts.ts"; FT "every role's token in tokens.css is at least its minimum" | Pass |
| AC-F7 | RP "carries long_texts, worked out by the page list, and only numbers and codes"; RP "a report at its budgets logs long_texts 0" | Pass |
| AC-F8 | Run on the PR preview, 2026-11-07 (see "AC-F8 on the PR preview") | Pass, with one limit: the PDF was requested through the same `/api/report/pdf` call the "Unduh PDF" button makes, not by clicking it in verify-nuave, because the preview has no background runner to finish an order. |
| AC-F9 | DR "on: a report saved before Spec 018 still prints today's report"; DR "on: a two-source report the web page cannot show … prints today's report body (G-01)"; E2E "a report saved before Spec 018 keeps today's print"; RP "a report saved before Spec 018 keeps the browser's print" (unchanged) | Pass |
| AC-F10 | Production build comparison below (switch off: A4 portrait, same page counts as `main`); `src/app/r/print/page-rule.test.ts` (no unnamed `@page` under `src/app/r`, designed pages use the named page); RP "pdfRequest is exactly today's A4 request" (deep equality and identical JSON); RP "the route sends today's request when the switch is …" (unset, "", "off", "ON", "true", "1"); DR "off: the print page is exactly today's element"; DR "off: a two-source report prints today's report body"; WC "the designed-print switch is off in production …" | Pass |
| AC-F11 | PL "`<fixture>`: … no divider or row for a section without a page"; E2E (every divider is followed by a page of its section) | Pass |
| AC-F12 | RP "a ready timeout gets its own code, numbers and codes only, and the retry answer"; RP "tells a ready timeout from other failures" | Pass. The real answer was captured on 2026-11-07 through Browser Run's REST PDF endpoint with the ready selector never appearing: HTTP 422, error code 6002, detail "Waiting for selector `[data-saved-report=\"ready\"]` failed: Waiting failed: 3000ms exceeded". It is now a test case. The binding's Quick Action uses the same service; a preview run would confirm it on the binding path too. |

### Part 0, for the pages Part 1 builds

| AC | Evidence | Status |
| --- | --- | --- |
| AC-G1 | E2E, every fixture: each page measures 1440 × 810 CSS px; the PDF's page count equals the page list; the MediaBox is 1080 × 607.92 pt; the page labels equal the page list | Pass |
| AC-G2 | E2E, every fixture (including the long name and the maximum): no element lies outside its page box, no page is empty, no box overflows, every text sits in an element with a type role, and no computed font size is below its role's minimum | Pass |
| AC-G3 | Part 1's pages hold these counts: the bases on Cara membaca ("… dihitung dari N jawaban", "… dihitung dari Z pertanyaan yang menampilkannya") and the failed checks per source ("…, yaitu x di ChatGPT dan y di Google"), never summed (D-6). Each comes from `two_source.counts`, and a denominator of 0 says "… tidak dapat diuji". The full count test belongs to Part 2 (AC-S1), when the count pages exist. | Partly covered; the full test comes with Part 2 |
| AC-G4 | FT "holds no em dash, and no en dash outside a range"; DesignedReport.tsx takes every fixed string from fixed-text.ts (the date fallback was removed) | Pass |
| AC-G5 | `npm run check` passes. `npm run test:unit`: see "Checks run". The Spec 021 AC-A5 snapshots (`two-source-report.test.tsx`) and the pre-Spec-018 print pass unchanged. A full `npm run verify` was not run in this session. | Pass, except the full `verify` |
| AC-G6 | The founder compares the fixture PDFs with the reference | **Pending (founder)** |
| AC-G7 | An independent verdict on the exact head | **Pending (orchestrator)** |

### AC-F8 on the PR preview (2026-11-07, founder-approved)

With the founder's approval, one synthetic order holding the `maximum`
fixture was written to the preview database (`nuave-v2-preview`; mode
`synthetic`, environment `preview`, a synthetic `example.com` address), its
PDF was requested from `https://nuave-pr-208.mail-yasirmukhtar.workers.dev`
through `POST /api/report/pdf` (the call the "Unduh PDF" button makes), and
the order, its questions, its print codes and its PDF count were deleted
afterwards. The switch is on in the preview build, so this is the real
binding path: the Worker issues a print code, Browser Run opens
`/r/print#<code>` and prints it.

| Run | HTTP | Whole request (from the session) | PDF |
| --- | --- | --- | --- |
| 1 | 200 | 9.7 s (first request after deploy) | 183 KB, 9 pages |
| 2 | 200 | 7.9 s | 183 KB, 9 pages |
| 3 | 200 | 8.9 s | 183 KB, 9 pages |

- Every page is 1080 × 607.92 pt (1440 × 810 CSS px).
- `pdffonts`: Geist Regular, Newsreader Light and Regular, Roboto Condensed
  Regular and Medium, all `CID TrueType`, none `Type 3`.
- The file name is `Laporan-Nuave-<klinik>.pdf`, cut at 80 characters.
- The pages render as designed: cover with the per-question ring, Daftar
  isi, Cara membaca, the 04 divider, Penutup with its continued pages and
  the back cover; the four placeholders show as their markers.
- All inside the limits (30 s load, 20 s ready; fixture limits 10 s whole
  print and 3 MB; the whole request here also includes the network round
  trip from this session and the Worker's own work).

### Earlier plan for AC-F8 (kept for reference)


The preview build reads `NUAVE_DESIGNED_PRINT=on` from `env.preview`
(`pr-preview.yml` deploys with `--env preview`). Nothing was deployed from
this session. On the preview:

1. Run `verify-nuave` through to "Unduh PDF". Confirm that the download is
   the designed 16:9 PDF: page size 1080 × 607.92 pt, 6 or more pages, the
   cover first and the back cover last.
2. Run `pdffonts` on that PDF. Confirm the fonts are Newsreader, Geist and
   Roboto Condensed (and Geist Mono only once code text exists), each
   `CID TrueType`, with none `Type 3`.
3. Print the largest fixture through the real Browser Run path. The
   fixtures are not saved orders, so this needs one of two routes:
   - a synthetic preview order whose saved report is the `maximum` fixture,
     written to the preview database by the orchestrator; or
   - the longest real synthetic order the preview journey produces.

   Record the whole-request time, `browser_ms` from the `report_pdf` log
   line, and the PDF size. Both must be inside 30 s, 20 s, 10 s and 3 MB.
4. Check how Browser Run answers a ready timeout (F-07). One way is to open
   `/r/print` with a used print code, so the marker never appears. Confirm
   that the answer is HTTP 422 with a selector-wait error, so that
   `isReadyTimeout` logs `ready_timeout`. If the body differs, update
   `isReadyTimeout` and record the real body shape here. The rule follows
   the Browser Run FAQ ("422 … most often … a timeout") and Puppeteer's
   selector-wait message. It has not yet been seen on a real Browser Run
   answer.

## Fixes after the verifier's FAIL on 54a7170

1. **The page rule leaked into today's print.** `designed.module.css` had an
   unnamed `@page { size: 1440px 810px }`. `next build` puts that module in
   the `/r` and `/r/print` stylesheets even while the designed body is not
   shown, so today's print turned A4 landscape (18 pages instead of 16).
   `next dev` hid it. The rule is now a named page, `@page designed`, and
   each page box has `page: designed`. `src/app/r/print/page-rule.test.ts`
   fails on any unnamed `@page` under `src/app/r`.
2. **Two fixtures were not valid saved reports.** `failed_each_source` and
   `maximum` failed `buildReportPresentation` ("evidence"): a failed
   ChatGPT check kept a completed detail. The builder now writes a failed
   detail. PL "`<fixture>`: passes the report's evidence check" covers all
   18 fixtures.
3. **Fallback (G-01, verifier's ruling).** When the web report would fall
   back (`buildReportPresentation` is not ready), the print page shows
   today's print body too.
4. **Failed checks per source** on Cara membaca, not summed (D-6).

### Production-build comparison

These are the commands, run from the repository root:

```bash
# 1. Build with the offline build-only env file that `npm run verify`
#    writes, then remove it.
npx next build

# 2. Switch off.
NUAVE_DESIGNED_PRINT=off NUAVE_ENVIRONMENT=preview npx next start -p 3201 -H 127.0.0.1
node <scratchpad>/prod/run.cjs 3201 off <out>

# 3. Switch on.
NUAVE_DESIGNED_PRINT=on NUAVE_ENVIRONMENT=preview npx next start -p 3202 -H 127.0.0.1
node <scratchpad>/prod/run.cjs 3202 on <out>
```

`run.cjs` opens `/r/print#<code>` with `/api/report` answered by the
fixture. It waits for the ready marker and prints with one of two
requests:

- today's request (A4, header and footer, 14 and 16 mm margins) when the
  switch is off or the body is not designed;
- the designed request when it is designed.

After the build, the stylesheet holds both
`@page{size:A4 portrait;margin:14mm}` (today's rule, from
`audit.module.css`) and `@page designed{size:1440px 810px;margin:0}`.

| Fixture | `main` (verifier) | Branch, switch off | Branch, switch on |
| --- | --- | --- | --- |
| typical | 16 pages, A4 portrait | 16 pages, A4 portrait (595.92 × 842.88 pt) | 6 pages, every page 1080 × 607.92 pt |
| failed_each_source | 16, A4 portrait | 16, A4 portrait | 6, 1080 × 607.92 pt |
| non_clinic | 16, A4 portrait | 16, A4 portrait | 6, 1080 × 607.92 pt |
| saved before Spec 018 | 10, A4 portrait | 10, A4 portrait | 10, A4 portrait (today's print, AC-F9) |
| maximum | not compared | 59, A4 portrait | 9, 1080 × 607.92 pt; 0.9 s to ready, 0.08 s to print, 146 KB; fonts all CID TrueType |

Before this fix, the verifier's production run with the switch off gave 18
and 14 pages, A4 landscape.

## Local print of the largest fixture

These measurements come from local Chromium (Playwright's build 1243) and
the `next dev` server. They are not the Browser Run path.

| Fixture | Pages | Ready (load + data + fonts) | Print | Size |
| --- | --- | --- | --- | --- |
| `maximum` | 9 | 1.5 s | 0.07 s | 146 KB |
| `typical` | 6 | 2.1 s (first compile) | 0.07 s | 123 KB |

All 18 fixtures stay under 10 s and 3 MB.

The `maximum` fixture has 10 findings, 10 recommendations, a 210-word
conclusion, 105-word plan steps, answers of 1,200 and 450 words, 44
sources, 10 other businesses, an 84-character name, failed checks and AI
Overviews not shown. Part 1 draws only its frame pages: 6 always-present
pages plus 3 continued Penutup pages.

`pdffonts` on `maximum.pdf`:

```text
name                                 type              encoding         emb sub uni object ID
------------------------------------ ----------------- ---------------- --- --- --- ---------
AAAAAA+RobotoCondensed-Regular       CID TrueType      Identity-H       yes yes yes      4  0
BAAAAA+RobotoCondensed-Medium        CID TrueType      Identity-H       yes yes yes      5  0
CAAAAA+Newsreader16pt16pt-Light      CID TrueType      Identity-H       yes yes yes      6  0
DAAAAA+Geist-Regular                 CID TrueType      Identity-H       yes yes yes      7  0
EAAAAA+Newsreader16pt16pt-Regular    CID TrueType      Identity-H       yes yes yes     16  0
```

Before building, the same check was run on a plain HTML page:

- the static files embedded as `CID TrueType`;
- `Geist-Variable.woff2` embedded as `Type 3`.

This confirms Step 0's finding and the F-01 choice.

To print the fixtures again, use
`NUAVE_PDF_OUT=<dir> npx playwright test tests/e2e/report-pdf-frame.spec.ts`.
It writes `<fixture>.pdf` and `<fixture>.json` (pages, times, size) for
every fixture.

## Font licences (F-01)

| File | Family, weight | Source | Licence |
| --- | --- | --- | --- |
| `newsreader-latin-300-normal.woff2` | Newsreader Light (16pt instance), latin | `@fontsource/newsreader` 5.3.0, unmodified | SIL OFL 1.1 (`LICENSE-Newsreader.txt`) |
| `newsreader-latin-400-normal.woff2` | Newsreader Regular (16pt instance), latin | same | SIL OFL 1.1 |
| `roboto-condensed-latin-400-normal.woff2` | Roboto Condensed Regular, latin | `@fontsource/roboto-condensed` 5.3.0, unmodified | SIL OFL 1.1 (`LICENSE-RobotoCondensed.txt`). The current Google Fonts release is OFL; the old Roboto was Apache 2.0. |
| `roboto-condensed-latin-500-normal.woff2` | Roboto Condensed Medium, latin | same | SIL OFL 1.1 |
| `Geist-Regular.woff2`, `Geist-Medium.woff2`, `Geist-SemiBold.woff2` | Geist 400, 500, 600 | `geist` 1.7.0 (already a dependency), static files, unmodified | SIL OFL 1.1 (`LICENSE-Geist.txt`) |
| `GeistMono-Regular.woff2` | Geist Mono 400 | same | SIL OFL 1.1 |

Notes on the fonts:

- Newsreader's static files use its 16 pt optical size. The Figma likely
  used the variable font's automatic optical size, so large headlines may
  look slightly heavier than in the reference. A static display cut could
  be made from the OFL variable font (a modified version under the same
  licence) if the founder wants it.
- The latin subset covers Indonesian. A business name with characters
  outside it would show in a fallback font, which breaks AC-F5. No
  latin-ext files were added.

## Type-role minimum sizes (F-02, AC-G2)

The sizes were measured on `reference.pdf` rendered at 72 dpi
(1 pt = 1 px). Each was matched against the same font files rendered in
Chromium at known sizes, by text height and width. The token is the size
used. The minimum is what AC-G2 enforces. The founder approved these
minimum sizes on 2026-11-08.

| Role | Font | Reference | Token | Minimum |
| --- | --- | --- | --- | --- |
| display (cover title) | Newsreader Light | 72 | 72 | 72 |
| section-number (divider "01") | Newsreader Light | ≈210 | 210 | 200 |
| section-title (divider title) | Newsreader Light | 60 | 60 | 60 |
| big-number (from Part 2) | Newsreader Light | 72 (Ringkasan), 96 (appendix) | 72 | 72 |
| title (page title, Daftar isi lead) | Newsreader | 36, 38 | 36 | 36 |
| statement (Penutup conclusion, back cover line) | Newsreader Light | 30, 26 | 30 / 26 | 26 |
| heading ("Isi laporan", column, step and row titles) | Newsreader | 26, 22, 20 | 26 / 22 / 20 | 20 |
| lede (not used after the 2026-11-08 copy) | Geist | 18 | 18 | 18 |
| text (body, appendix answers) | Geist | 14 | 14 | 14 |
| small (row notes, legends) | Geist | 12 | 12 | 12 |
| caption (source notes, from Part 3) | Geist | 11 | 11 | 11 |
| label (uppercase labels) | Roboto Condensed | 12 | 12 | 12 |
| footer | Roboto Condensed | 12 | 12 | 12 |
| page-number | Roboto Condensed | 11 | 12 | 11 |
| code (from later Parts) | Geist Mono | none in Part 1's pages | 13 | 13 |

## Fixed text: approved by the founder on 2026-11-08

On 2026-11-08 the founder reviewed the preview PDF and approved the fixed
text in `src/lib/report-pdf/fixed-text.ts`, together with the type-role
minimum sizes above (Q-5, F-02, the wording part of AC-G6). The wording
follows the bahasa-indonesia-luwes skill, whose checker found 0 issues.
**No placeholders remain.** FT "no placeholder remains" fails if one comes
back. FT "the approved wording" pins the main strings.

What changed with the approval:

- **Cover:**
  - The title is "Nama Anda di jawaban AI".
  - The business name has its own line under the title (type role
    `title`, 36 px). The `maximum` fixture's 84-character name fits on
    three lines.
  - The lede is gone; the Diperiksa, Sumber and Lokasi row says the same.
- **Daftar isi:**
  - The lead is "Mesin pencari menampilkan sepuluh tautan. AI langsung
    menjawab dan hanya menyebut beberapa nama. Yang tidak disebut, tidak
    terlihat." It is the same for every subject.
  - Rows hold only titles and page numbers; the note under each row is
    gone.
- **Cara membaca laporan:**
  - The asked line is "Nuave mengajukan setiap pertanyaan sekali ke
    ChatGPT dari … dan ke Google dari …, pada …".
  - The bases no longer say "Kartu":
    - ChatGPT: "Angka ChatGPT di laporan ini dihitung dari N jawaban."
    - Google: "Google tidak selalu menampilkan AI Overview, jadi angka
      Google dihitung dari Z pertanyaan yang menampilkannya."
    - Each has a "… tidak dapat diuji." form for a denominator of 0, and
      Google has one for Z = 0.
  - The failed line is "Ada pertanyaan yang tidak dapat diuji, yaitu x di
    ChatGPT dan y di Google." It counts per source, leaves out a source
    with none, and is not shown when both are 0.
  - Column 2 is renamed "Arti istilah": Disebut, Direkomendasikan and
    Dikutip. "Nama pesaing dan situs dihitung oleh kode" is removed.
  - Column 3 ends with "Audit ini tidak menunjukkan mengapa AI menjawab
    seperti itu."
- **Former placeholders, now final:**
  - `confidentialLabel(name)`: "Rahasia · Untuk <nama>"
  - `numbersDateLine(date)`: "Angka di halaman ini berasal dari jawaban AI
    pada <tanggal>." (Part 2)
  - `REAUDIT_ADVICE` (Part 2)
  - `SYNTHETIC_LABEL`: "Laporan uji. Jawaban di dalamnya dibuat sistem
    untuk percobaan, bukan jawaban AI yang sebenarnya."
- **Back cover:** "Nuave membaca jawaban AI tentang bisnis Anda, lalu
  menunjukkan apa yang perlu dibenahi."
- **Dividers:** the "Di bagian ini: …" lede and the bottom section list are
  gone. A divider holds its number, its title and "Pertanyaan yang dijawab
  bagian ini" with the questions that apply.
- **Logo:**
  - On dark pages the whole logo is white, both the mark and the wordmark.
    These pages are the cover, dividers, Penutup and its continued pages,
    and the back cover. Light pages keep the violet mark.
  - In `NuaveLogo.tsx` the mark ends at y 22.01 and the wordmark's
    baseline is at y 23. The PDF moves the mark down by 0.985 units
    (`designed.module.css`), so its bottom sits on the baseline.
  - This was checked on a 2× render: the lowest pixel of the mark and of
    the flat bottom of "n" are on the same row (47 of the header crop).
  - E2E checks that both logo paths are white on every dark page.

Two claims were removed on 2026-11-07, as agreed with the Report v3
session:

- "ini penilaian penulis laporan yang diperiksa kode". Who decides each
  label is worded by Spec 025 A-12 and arrives with Part 5.
- "tidak menilai klaim keamanan atau izin". That limit belongs on Cek
  fakta (v3 P1.2).

### Local print after the approved copy (switch on, 2026-11-08)

| Fixture | Pages | Ready | Print | Size | Fonts |
| --- | --- | --- | --- | --- | --- |
| `typical` | 6 | 3.7 s (first compile in dev) | 0.06 s | 120 KB | all CID TrueType, none Type 3 |
| `maximum` | 9 | 1.4 s | 0.06 s | 143 KB | all CID TrueType, none Type 3 |

The PDFs and their 2× page renders are in
`/tmp/claude-0/-home-user-nuave-v0-2/310e7029-9d79-588c-ab16-700efaadbcaf/scratchpad/copy2/`.
The renders are `typical-N.png` and `maximum-N.png`, plus 2× crops of the
logo.

## Decisions taken in this PR (for review)

- **Page list.** The function returns pages only for templates already
  built. Part 1's PDF is therefore its frame. Part 2 and Part 3 widen
  `PART_1_TEMPLATES`. Tests run the full order with `ALL_KINDS`.
- **Continued pages:**
  - A Temuan or Langkah title over its budget is never split. Each extra
    title word takes the room of 2 text words on the first page (at least
    20 words of text remain).
  - Penutup splits its conclusion into pieces of 70 words and each plan
    step into pieces of 35. Page k holds piece k of each. A continued plan
    step keeps its week label and title, with "(lanjutan)" after the
    title.
  - Part 2 should confirm the Temuan and Langkah room when it draws those
    templates.
- **`long_texts`** counts the texts over budget: the conclusion, finding
  titles and texts, recommendation titles and paragraphs, and plan step
  texts. It is logged with both switch states, and only when the saved
  report can be read as a page list.
- **Pesaing shows** when the report saved any other business. Part 2 may
  refine this.
- **Daftar isi** keeps the reference's front rows: Cara membaca now, and
  Ringkasan once it is built. It then has one row per section shown.
- **The divider tracker** at the bottom of dividers was removed at the
  founder's request (2026-11-08).
- **The cover ring** draws each question's state for both sources from
  `mentionState`, as SVG shapes (G-08). The back cover's rings are kept
  inside the page box (G-06), so they are smaller than in the reference.
- **The switch** is read from the same setting by the print page (server
  component) and by the PDF route. The print page passes `designed` to
  `SavedReport`, which loads `DesignedReport` with `next/dynamic`, so the
  private report page does not carry the designed body.

## Checks run (this session)

- **`npm run check`:** pass.
- **`npm run test:unit`:** all Spec 024 tests pass. Some unrelated test
  files fail in this cloud session:
  - `website-input`, `glm-local`, `spend-routes` and
    `local-preparation-routes`;
  - they fail the same way on a clean checkout of `main` (`dbcab19`): 10
    failures in those files on `main`;
  - the cause is the session's environment (provider keys present in the
    shell, and network-dependent timeouts), not this change.
- **`tests/e2e/report-pdf-frame.spec.ts`:** 20 of 20 pass locally, after
  the fixes.
- **After the fixes:** `npm run check` passes, and the report-pdf, `/r` and
  orders unit tests pass (485 of 485).
- **Production build** (`next build` and `next start`): see the comparison
  above.
- **Not run:** the full `npm run verify` (build, `build:cf` and the whole
  e2e suite). The orchestrator or CI should run it.
