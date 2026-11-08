# Spec 024 Part 2 (PR 2): notes for review

Branch `claude/vigilant-cerf-e5kktf`, cut from `main` at `44ae8ea` (PR #208).
This file maps Part 2's acceptance criteria to their evidence and lists the
new fixed strings for the founder's approval.

## What Part 2 builds

All of it is behind `NUAVE_DESIGNED_PRINT`, which stays `"off"` in
production. Part 3 turns it on (L-07).

- **The pages.** `src/app/r/print/DesignedReport.tsx` and
  `designed.module.css` gain eight templates:
  - Ringkasan (S-01);
  - Peta jawaban (S-02);
  - Temuan (S-03);
  - Pesaing (S-04);
  - Celah topik (S-05);
  - Rencana (S-06);
  - Langkah (S-07);
  - Titik awal (S-09).
- **The page list.** `PART_2_TEMPLATES` in `src/lib/report-pdf/page-list.ts`
  is now the default, and `pdfInput(data)` builds the input that both the
  print page and the tests use.
- **Continued pages, decided before printing.** Pesaing continues between
  rows. Its takeaways go on a "lanjutan" page of their own when they do not
  fit the right column. Rencana also continues between rows (Q-3 option (a)).
  Both estimate each row's height from its characters and the column
  widths. The browser check proves nothing overflows on every fixture.
- **Shared with the web report, not retyped (G-03).** Two pieces of the web
  report moved into `report-v2-data.ts` so the PDF uses the same code:
  - the summary-card count sentence (`sourceSentence`);
  - the choice of Pesaing rows (`competitorView`: the first five other
    businesses plus the business's own row, and the rest as names).

  `TwoSourceReport.tsx` imports both, and its output is unchanged (the web
  report's tests pass unchanged).
- **Peta jawaban's business columns.** These come from
  `src/lib/report-pdf/answer-map.ts`. It takes the first four other
  businesses in `competitorRows` order and, for each question, whether each
  source's answer names them. It reads the saved question ids when the
  report has them (Spec 021 Part C), and the saved answers otherwise.
- **No logos (Q-8).** Every business shows its initials, and the print page
  requests no image.
- **No pooled number (D-6).** Each count names its own denominator. The web
  summary's "K pemeriksaan tidak dapat diuji" (both sources summed) is not
  printed. Cara membaca already lists failed checks per source.

## Code headlines (S-08)

None of the Part 2 page titles states a conclusion:

- Ringkasan's statement is the writer's verdict, or the conclusion cut as
  on the web.
- The other titles say what the page shows ("Siapa yang disebut di setiap
  jawaban", "Klinik yang disebut di jawaban AI").

Conclusion headlines wait for v3 P0.5's writer headlines. The code template
stays their fallback.

## Acceptance criteria

| AC | Evidence |
| --- | --- |
| AC-S1, AC-G3 | `designed-pages.test.tsx`, "counts on the Part 2 pages". On all 23 fixtures, every marked count names its own source's denominator. Every "X dari Y" in the PDF text has Y equal to N, M, Z or a finding's cited questions, and never a sum of the two sources. Position labels ("Temuan 1 dari 5") are skipped. |
| AC-S2 | The same file, "the saved fields appear in the PDF", on the maximum fixture: the verdict, the first plan step, reasons, takeaways, finding titles and headlines, recommendation titles and topic names. Each long text's pieces add up to the saved text. |
| AC-S3 | "Direkomendasikan shows only on the business's own row" (ten other businesses). It also checks that no image is requested. |
| AC-S4 | "a kept headline shows as saved…" (`headline_kept`). |
| AC-S5 | "ten findings and ten recommendations…": eleven Temuan pages, ten Langkah. `google_finding`'s page has no number and no chips. Daftar isi targets are checked in the browser test. |
| AC-S6 | At budget (`pesaing_at_budget`, with a long name and ten businesses), Pesaing is one page. At 1.5 times (`pesaing_over_budget`), it continues; no row, takeaway or rarer line is lost or repeated. Nothing overflows in the browser test. |
| AC-S6b | `summary_topics_over_budget` (a 219-character verdict, a 53-word first step, five 9-word topic names): every page passes the browser test's box and overflow checks. |
| AC-S7 | "a report written before Part B…" and "a business that is not a clinic says Bisnis Anda". |
| AC-S8 | "ten long titles continue onto a lanjutan page…". Each row appears once and points at its own Langkah page. |
| AC-G1, AC-G2 | `tests/e2e/report-pdf-frame.spec.ts` on all 23 fixtures checks page size, count and labels, boxes, empty pages, type sizes and overflow. All 25 tests pass locally. |
| AC-G4 | `fixed-text.test.ts`: no em dash, and no en dash outside a range. |
| AC-G5 | `npm run check` passes. The web report's tests, the AC-A5 snapshots and the print of reports saved before Spec 018 pass unchanged. Two unrelated unit tests fail in this session, as they do on `main` here, because they read live credentials from the session. CI runs them clean. |
| AC-G6 | Founder: compare the fixture PDFs with the reference. |
| AC-G7 | An independent verdict on the PR's head. |

## New fixed strings (Q-5): approved by the founder on 2026-11-08

They were written with the bahasa-indonesia-luwes skill and are all in
`src/lib/report-pdf/fixed-text.ts`.

| Where | String |
| --- | --- |
| Ringkasan | "Yang dikerjakan dulu" (D-9); "Arti titik"; under the big number: "dari N jawaban" / "dari Z ringkasan AI" (as on the web card) |
| Peta jawaban | Title "Siapa yang disebut di setiap jawaban"; columns "Pertanyaan", "Pencarian/bulan", "ChatGPT", "Google"; note "C untuk ChatGPT, G untuk Google. Kotak terisi berarti klinik itu disebut di jawaban itu. Kotak bergaris putus berarti Google tidak menampilkan AI Overview atau pertanyaan itu tidak dapat diuji." |
| Temuan | "Temuan 1 dari 5"; "Jawaban terkait"; chip "P2 · A2"; the `google_finding` page has no title (S-03), its label reads "Temuan 5 dari 5 · Google AI Overview" |
| Pesaing | Title "Klinik yang disebut di jawaban AI" ("Bisnis…" otherwise); columns "Klinik", "Disebut di jawaban", "Menurut jawaban AI"; "Direkomendasikan di 1 dari 10 jawaban ChatGPT"; "Disebut lebih jarang"; chip "Klinik X · ChatGPT 4 dari 10, Google 0 dari 7" |
| Celah topik | Title "Topik yang jawabannya belum menyebut <nama>"; columns "Topik", "Pencarian/bulan", "ChatGPT", "Google", "Situs yang dikutip"; "3 klinik lain disebut AI" (as on the web) |
| Rencana | Title "Langkah yang disarankan, dari yang paling penting"; columns "Langkah", "Halaman" |
| Langkah | "Langkah 2 dari 6"; "Pertanyaan terkait"; "Lihat A2" |
| Titik awal | Title "Titik awal untuk dibandingkan nanti"; captions "jawaban ChatGPT menyebut <nama>", "jawaban ChatGPT merekomendasikan <nama>", "pertanyaan mendapat AI Overview di Google", "ringkasan Google menyebut <nama>" |

The re-audit advice and the date line on Titik awal were approved with
Part 1.

## Open points for the founder

- **The "Disebut lebih jarang" line is one list, not one per source.**
  Businesses that an answer counted show their count for each source
  ("ChatGPT 4 dari 10, Google 0 dari 7"). A name that no answer counted
  shows the name only. S-04 says "per source". Two lines (ChatGPT, Google)
  would repeat names found by both. One list is proposed.
- **Titik awal's date line is left out when a report has no check time.**
  That happens only when no check was answered at all.

## Founder feedback on the cover and details (2026-11-08)

- The confidential label moved from the header into the cover's left column. (Replaced later the same day: it now sits below the divider, and the details row above it, at the bottom left. See "The cover diagram is a radar".)
- The ring diagram got a new note and lost its empty circles. (Replaced later the same day by the radar diagram and its note. See "The cover diagram is a radar".)
- Chips use a subtle grey background and keep their purple text.
- Temuan's page indicator sits as far above the footer line as the footer text sits below it.

## The cover diagram is a radar (founder, 2026-11-08)

The founder chose a decagon over the two rings of dots. Each corner is one
question, and each source is one shape (ChatGPT filled violet, Google a
white line), on a 0 to 5 scale:

- 0 Tidak dapat diuji;
- 1 Tidak disebut;
- 2 Tidak ada AI Overview;
- 3 Situs dikutip, nama tidak disebut;
- 4 Disebut;
- 5 Direkomendasikan.

Not named sits below no AI Overview, by his decision. The note reads
"Diagram jawaban AI untuk klinik Anda. Setiap sudut adalah satu pertanyaan.
Makin tinggi, makin baik." The scale numbers sit between questions 1 and 2;
the legend lists the six levels. The details row is above the divider and
the confidential label is below it.

The cover title is now "Klinik Anda dalam jawaban AI" ("Bisnis Anda…" for
a business that is not a clinic). The details row, the divider and the
confidential label sit at the bottom of the left column, level with the
bottom of the legend; the title stays in the middle.

## Review fixes

- The browser check now also fails any element that runs into the footer (G-06). That found and fixed three cases: Pesaing's left column, Celah topik with 9-word topics, and the takeaways.
- The "Disebut lebih jarang" chips carry each source's denominator.
- `google_finding`'s page has no title.

- **Ordering and "Disebut lebih jarang".** Rows are ordered by both sources
  together (`sortRows`). A business under "Disebut lebih jarang" can
  therefore show more ChatGPT mentions than one in the table, with fewer
  Google mentions. Spec 025 Part A's shared sort or a different label would
  remove this before Part 3 turns the switch on.

## Notes for Part 3

- Temuan chips and Langkah cards name appendix labels ("A2"). The appendix
  pages come with Part 3, and the switch stays off until then.
- The Rencana and Langkah tags (P0.6, P0.7) come with Part 5.
