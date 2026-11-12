import {
  sentences,
  subjectNoun,
  type TwoSourceReport,
} from "@/lib/audit/two-source-report";
import {
  TWO_SOURCE_WRITING_LIMITS,
  followsPartB,
  words,
} from "@/lib/audit/two-source-writing";
import type { AuditObservation, AuditReport } from "@/lib/audit/types";
import {
  answerDensity,
  countsLines,
  momentCaption,
  pickMoment,
  type CountsLine,
  type Density,
  type Moment,
  type MomentCaption,
  type MomentSource,
} from "@/lib/audit/report-moment";
import { playbookLines, type PlaybookLines } from "@/lib/audit/report-playbook";
import type { SavedReportData } from "@/lib/audit/customer-evidence-export";
import {
  competitorReasons,
  competitorView,
  topicGapRows,
  shownObservations,
  twoSourceView,
} from "@/app/audit/report/report-v2-data";
import type { SectionNumber } from "./fixed-text";
import { PDF_ROW_ORDER } from "./row-order";

/**
 * Spec 024 F-05, F-06, G-02: the pure function that turns a saved
 * two-source report into the ordered list of PDF pages. The order is the
 * Report v3 order of Part 0 (`V3_PAGE_ORDER`); a page whose data does not
 * exist is left out, and so is a page whose template is not built yet
 * (Non-scope: "until then such a page or part is left out"). Lists that can
 * grow are spread by count, never by measuring, and a text over its word
 * budget gets continued pages ("lanjutan"), decided here before printing, so
 * Daftar isi's numbers are fixed. Only the appendix (Part 3) splits by
 * measuring, after this list.
 */

export type PageKind =
  | "sampul"
  | "daftar_isi"
  | "cara_membaca"
  | "ringkasan"
  | "saat_bertanya"
  | "peta_jawaban"
  | "divider"
  | "temuan"
  | "pesaing"
  | "celah_topik"
  | "cek_fakta"
  | "kata_ai"
  | "halaman_mereka"
  | "situs_dibaca"
  | "untuk_tim_web"
  | "rencana"
  | "langkah"
  | "bahan_siap_pakai"
  | "lembar_kerja"
  | "penutup"
  | "titik_awal"
  | "lampiran_a0"
  | "lampiran_soal"
  | "sampul_belakang";

export type PageSection = "front" | SectionNumber | "end";

/** Part 0 "Pages and their order": the Report v3 order (plan §5.2). A test
 * asserts the page list follows it (AC-F2, plan §5.3 rule 5). */
export const V3_PAGE_ORDER: readonly {
  section: PageSection;
  kind: PageKind;
}[] = [
  { section: "front", kind: "sampul" },
  { section: "front", kind: "daftar_isi" },
  { section: "front", kind: "cara_membaca" },
  { section: "front", kind: "ringkasan" },
  { section: "front", kind: "saat_bertanya" },
  { section: "front", kind: "peta_jawaban" },
  { section: "01", kind: "divider" },
  { section: "01", kind: "temuan" },
  { section: "01", kind: "pesaing" },
  { section: "01", kind: "celah_topik" },
  { section: "02", kind: "divider" },
  { section: "02", kind: "cek_fakta" },
  { section: "02", kind: "kata_ai" },
  { section: "03", kind: "divider" },
  { section: "03", kind: "halaman_mereka" },
  { section: "03", kind: "situs_dibaca" },
  { section: "03", kind: "untuk_tim_web" },
  { section: "04", kind: "divider" },
  { section: "04", kind: "rencana" },
  { section: "04", kind: "langkah" },
  { section: "04", kind: "bahan_siap_pakai" },
  { section: "04", kind: "lembar_kerja" },
  { section: "04", kind: "penutup" },
  { section: "04", kind: "titik_awal" },
  { section: "05", kind: "divider" },
  { section: "05", kind: "lampiran_a0" },
  { section: "05", kind: "lampiran_soal" },
  { section: "end", kind: "sampul_belakang" },
];

/** The templates built so far. Part 1 builds the always-present pages and
 * the divider template (F-09); later Parts add theirs. */
export const PART_1_TEMPLATES: ReadonlySet<PageKind> = new Set<PageKind>([
  "sampul",
  "daftar_isi",
  "cara_membaca",
  "divider",
  "penutup",
  "sampul_belakang",
]);

/** Part 2 adds the report pages built from saved data (S-01 to S-09). */
export const PART_2_TEMPLATES: ReadonlySet<PageKind> = new Set<PageKind>([
  ...PART_1_TEMPLATES,
  "ringkasan",
  "peta_jawaban",
  "temuan",
  "pesaing",
  "celah_topik",
  "rencana",
  "langkah",
  "titik_awal",
]);

/** Part 3 adds the appendix: A0 and one page per question (L-01, L-02). */
export const PART_3_TEMPLATES: ReadonlySet<PageKind> = new Set<PageKind>([
  ...PART_2_TEMPLATES,
  "lampiran_a0",
  "lampiran_soal",
]);

/** Part 5 adds Report v3 Phase 0's moment page (Spec 025 A-02 to A-06);
 * its other parts sit on pages already built. */
export const PART_5_TEMPLATES: ReadonlySet<PageKind> = new Set<PageKind>([
  ...PART_3_TEMPLATES,
  "saat_bertanya",
]);

/** Every kind, for tests of the whole order and for `long_texts`. */
export const ALL_KINDS: ReadonlySet<PageKind> = new Set(
  V3_PAGE_ORDER.map((row) => row.kind),
);

/** F-04, D-10: the dark pages. All others use the light palette. */
export const DARK_KINDS: ReadonlySet<PageKind> = new Set<PageKind>([
  "sampul",
  "divider",
  "penutup",
  "titik_awal",
  "sampul_belakang",
]);

/** Word budgets (Part 0 "Word budgets"): the Spec 021 B-04 writer limits.
 * `findingText` is the budget of a finding written before Spec 027 Part B,
 * so those reports keep their pages; a Part B finding has
 * `PART_B_FINDING_TEXT` (its writer limit, measured to fit one page with
 * a line to spare on the tightest renderer). */
export const BUDGET = {
  findingTitle: TWO_SOURCE_WRITING_LIMITS.finding_title_words,
  findingText: 80,
  recommendationTitle: TWO_SOURCE_WRITING_LIMITS.recommendation_title_words,
  recommendationText: TWO_SOURCE_WRITING_LIMITS.recommendation_words,
  conclusion: TWO_SOURCE_WRITING_LIMITS.conclusion_words,
  planText: TWO_SOURCE_WRITING_LIMITS.plan_words,
} as const;

/** Spec 027 B-04: the word budget of a finding written under Part B, in
 * two to four paragraphs (`part_b_at_limit` proves it fits with a line
 * free). */
export const PART_B_FINDING_TEXT = TWO_SOURCE_WRITING_LIMITS.finding_words;

/** A finding's word budget: Part B's for a block written under Part B. */
export function findingBudget(
  input: Pick<PageListInput, "two_source_writing">,
): number {
  return input.two_source_writing && followsPartB(input.two_source_writing)
    ? PART_B_FINDING_TEXT
    : BUDGET.findingText;
}

/** A title over its budget is never split; each of its extra words takes
 * the room of this many text words on the first page (a title is set about
 * two and a half times larger than text). */
const TITLE_WORD_COST = 2;
/** The first page always holds at least this many words of the text. */
const MIN_FIRST_PAGE_WORDS = 20;

export type PlanStepChunk = {
  /** Index of the step in `two_source_writing.plan`. */
  step: number;
  weeks: string;
  title: string;
  text: string;
  /** Spec 025 A-07: the owner's decision, on the step's last piece only. */
  decision?: string;
};

export type PdfPage = {
  kind: PageKind;
  section: PageSection;
  /** 1-based position in the PDF. */
  number: number;
  /** The footer label: "05" on report pages, "A0" and "A3" in the
   * appendix, "" on the covers. */
  label: string;
  dark: boolean;
  /** Continued pages: this page is part `index` (1-based) of `of`. */
  part: { index: number; of: number };
  /** Temuan and Langkah: which saved item (0-based, in shown order). */
  item?: number;
  /** Temuan: `google_finding`'s own page. */
  googleFinding?: boolean;
  /** Appendix: the question's ordinal. */
  question?: number;
  /** Temuan, Langkah: this page's share of the text. */
  text?: string;
  /** Penutup: this page's share of the conclusion and of each plan step. */
  conclusion?: string;
  plan?: PlanStepChunk[];
  /** Pesaing (S-04): this page's share, decided before printing. `rows`
   * index the shown rows (`competitorView(...).shown`). */
  competitors?: { rows: number[]; rarer: boolean; takeaways: boolean };
  /** Rencana (S-06): the recommendations on this page, by shown order. */
  steps?: number[];
};

export type PageListInput = Pick<
  AuditReport,
  "key_findings" | "priorities" | "conclusion" | "two_source_writing"
> & {
  /** The saved block as the page shows it (`twoSourceView`). */
  two_source: TwoSourceReport;
  /** For Pesaing's counts on reports saved before Spec 021 Part C. */
  observations?: readonly AuditObservation[];
  /** The business's display name first, then its other names. */
  ownNames?: readonly string[];
  /** Spec 026 B-04: the owner's row label on Pesaing when `ownNames` holds
   * the saved matching names (set only then), so a search-phrase name stays
   * the label while it never decides a match. */
  ownLabel?: string;
  /** Spec 025 Part A: Report v3 Phase 0's data, computed from the saved
   * report when the PDF is made and never saved (A-01). Absent only where
   * a test builds the input by hand. */
  v3?: V3Data;
};

/** Spec 025 A-02 to A-11: what the Phase 0 templates read. */
export type V3Data = {
  /** A-02 to A-04: the moment page; null when A-02 finds no answer. Shown
   * on reports saved before Part A too, with the fallback caption (Q-3). */
  moment: (Moment & { caption: MomentCaption }) | null;
  /** A-05, on the moment page: none when there is no moment (founder,
   * 2026-11-08). */
  counts: Record<MomentSource, CountsLine | null>;
  /** A-06, on the moment page: none when there is no moment. */
  density: Record<MomentSource, Density | null>;
  /** A-07: per plan step (`two_source_writing.plan` index), the owner's
   * decision, or null. */
  decisions: (string | null)[];
  /** A-08: null shows the page's code headline (Spec 024 S-08). */
  intros: { competitors: string | null; topics: string | null };
  /** A-10, A-11: per recommendation in shown order (`shownPriorities`),
   * its playbook item's lines, or null for no item. */
  tags: (PlaybookLines | null)[];
};

const NO_LINES = { chatgpt: null, google: null } as const;

/** Spec 025 Part A: the Phase 0 data of a saved two-source report. */
export function v3Data(
  input: Pick<
    PageListInput,
    "priorities" | "two_source_writing" | "two_source" | "observations"
  > & { ownNames: readonly string[] },
): V3Data {
  const facts = {
    two: input.two_source,
    observations: input.observations ?? [],
    ownNames: input.ownNames,
  };
  const moment = pickMoment(facts);
  const writing = input.two_source_writing;
  return {
    moment: moment
      ? { ...moment, caption: momentCaption(writing, moment) }
      : null,
    counts: moment ? countsLines(facts) : { ...NO_LINES },
    density: moment ? answerDensity(facts) : { ...NO_LINES },
    decisions: (writing?.plan ?? []).map((step) => step.decision ?? null),
    intros: {
      competitors: writing?.intros?.competitors ?? null,
      topics: writing?.intros?.topics ?? null,
    },
    tags: shownPriorities(input).map((priority) =>
      playbookLines(priority.playbook_item),
    ),
  };
}

/** The business's name as the PDF shows it. */
export function reportName(data: SavedReportData): string {
  return (
    data.context.identity.name.trim() ||
    subjectNoun(data.report.two_source?.subject)
  );
}

/** The page-list input of a saved two-source report, as the print page
 * builds it (tests use the same). */
export function pdfInput(data: SavedReportData): PageListInput {
  const two = twoSourceView(data.report);
  // Spec 027 A-01: the answers as the report shows them.
  const observations = shownObservations(data.report, data.observations);
  // Spec 026 B-04: a report saved with its matching names reads those,
  // and keeps the confirmed name as the owner's row label.
  const ownNames = two.match_names ?? [
    reportName(data),
    ...data.context.identity.aliases,
  ];
  return {
    ...data.report,
    two_source: two,
    observations,
    ownNames,
    ...(two.match_names ? { ownLabel: reportName(data) } : {}),
    // Spec 025 Part A (G-07 as amended by Spec 026): the same names.
    v3: v3Data({
      priorities: data.report.priorities,
      two_source_writing: data.report.two_source_writing,
      two_source: two,
      observations,
      ownNames,
    }),
  };
}

export type PageList = {
  pages: PdfPage[];
  /** F-07: texts over their budget (numbers only, for the log line). */
  longTexts: number;
};

/** Sentences, a ";" clause kept with what follows (as the verdict cut). */
function sentenceParts(text: string): string[] {
  return sentences(text.trim()).reduce<string[]>((out, part) => {
    const last = out.at(-1);
    if (last?.endsWith(";")) out[out.length - 1] = `${last} ${part}`;
    else out.push(part);
    return out;
  }, []);
}

/** A sentence longer than `budget` words, split at words. */
function splitAtWords(sentence: string, budget: number): string[] {
  const tokens = sentence.split(/\s+/).filter(Boolean);
  const out: string[] = [];
  let current: string[] = [];
  let count = 0;
  for (const token of tokens) {
    const n = words(token);
    if (count + n > budget && current.length) {
      out.push(current.join(" "));
      current = [];
      count = 0;
    }
    current.push(token);
    count += n;
  }
  if (current.length) out.push(current.join(" "));
  return out;
}

/**
 * F-06, Q-7: a text cut into pieces of at most `budgets[i]` words (the last
 * budget repeats), at sentence ends, so no sentence breaks across pages; a
 * single sentence longer than a page splits at a word. Words are counted
 * with the writer's `words()`. An empty text is one empty piece. Spec 027
 * B-04: a piece keeps the text's paragraph breaks (a blank line).
 */
export function splitText(text: string, budgets: readonly number[]): string[] {
  const budgetAt = (i: number) => budgets[Math.min(i, budgets.length - 1)]!;
  const pieces: string[] = [];
  let current = "";
  let count = 0;
  const parts = text
    .trim()
    .split(/\n[ \t]*\n/)
    .flatMap((paragraph) =>
      sentenceParts(paragraph).map((sentence, i) => ({
        sentence,
        opens: i === 0,
      })),
    );
  for (const { sentence, opens } of parts) {
    const n = words(sentence);
    if (count + n <= budgetAt(pieces.length)) {
      current = current
        ? `${current}${opens ? "\n\n" : " "}${sentence}`
        : sentence;
      count += n;
      continue;
    }
    if (current) {
      pieces.push(current);
      current = "";
      count = 0;
    }
    if (n <= budgetAt(pieces.length)) {
      current = sentence;
      count = n;
      continue;
    }
    // One sentence longer than a page: split at words, page by page.
    let rest = sentence;
    while (words(rest) > budgetAt(pieces.length)) {
      const [head, ...tail] = splitAtWords(rest, budgetAt(pieces.length));
      pieces.push(head!);
      rest = tail.join(" ");
    }
    current = rest;
    count = words(rest);
  }
  if (current || !pieces.length) pieces.push(current);
  return pieces;
}

/** A titled text (Temuan, Langkah): the first page's room shrinks when the
 * title is over its budget. */
function titledPieces(
  title: string,
  text: string,
  titleBudget: number,
  textBudget: number,
): string[] {
  const extra = Math.max(0, words(title) - titleBudget);
  const first = Math.max(
    MIN_FIRST_PAGE_WORDS,
    textBudget - extra * TITLE_WORD_COST,
  );
  return splitText(text, [first, textBudget]);
}

/** Penutup: the conclusion and each plan step split by their budgets; page
 * k holds piece k of each (F-06). */
function closingParts(input: PageListInput): {
  conclusion: string;
  plan: PlanStepChunk[];
}[] {
  const conclusion = splitText(input.conclusion, [BUDGET.conclusion]);
  const steps = (input.two_source_writing?.plan ?? []).map((step) =>
    splitText(step.text, [BUDGET.planText]),
  );
  const pages = Math.max(conclusion.length, ...steps.map((s) => s.length));
  const plan = input.two_source_writing?.plan ?? [];
  return Array.from({ length: pages }, (_, k) => ({
    conclusion: conclusion[k] ?? "",
    plan: plan.flatMap((step, i) =>
      steps[i]![k] !== undefined
        ? [
            {
              step: i,
              weeks: step.weeks,
              title: step.title,
              text: steps[i]![k]!,
              ...(k === steps[i]!.length - 1 && input.v3?.decisions[i]
                ? { decision: input.v3.decisions[i]! }
                : {}),
            },
          ]
        : [],
    ),
  }));
}

/** F-07: how many of the budgeted texts are over their budget. */
export function longTexts(input: PageListInput): number {
  const checks: [string, number][] = [
    [input.conclusion, BUDGET.conclusion],
    ...input.key_findings.flatMap((f): [string, number][] => [
      [f.title, BUDGET.findingTitle],
      [f.explanation, findingBudget(input)],
    ]),
    ...input.priorities.flatMap((p): [string, number][] => [
      [p.action, BUDGET.recommendationTitle],
      [p.why, BUDGET.recommendationText],
    ]),
    ...(input.two_source_writing?.plan ?? []).map((s): [string, number] => [
      s.text,
      BUDGET.planText,
    ]),
  ];
  return checks.filter(([text, budget]) => words(text) > budget).length;
}

/* ------------------------------------------------------------------ */
/* Pesaing and Rencana: continued pages decided before printing (S-04, */
/* S-06, Q-3 option (a)). Heights are estimated in CSS px from the     */
/* characters of each text and the column widths of designed.module.css */
/* (a generous width per character, so the estimate errs high); the    */
/* print check (AC-G2) proves nothing overflows on every fixture.      */
/* ------------------------------------------------------------------ */

/** The page body's height: 810 less the header, footer and padding. */
const BODY_HEIGHT = 638;
/** A page title of one or two lines and the space under it. */
const TITLE_BLOCK = 112;
const TABLE_HEAD = 34;
const LINE = 22;

function lines(text: string, perLine: number): number {
  return Math.max(1, Math.ceil(text.length / perLine));
}

/** The shown rows, rarer names and takeaways of Pesaing (S-04). */
export function competitorBlocks(input: PageListInput) {
  const view = competitorView(
    input.two_source,
    input.observations ?? [],
    input.ownLabel !== undefined
      ? [input.ownLabel, ...(input.ownNames ?? [])]
      : (input.ownNames ?? [subjectNoun(input.two_source.subject)]),
    PDF_ROW_ORDER,
  );
  const reasons = competitorReasons(input);
  const reasonOf = (name: string) =>
    reasons.get(name.replace(/\s+/g, " ").trim().toLocaleLowerCase("id-ID"));
  return {
    view,
    reasonOf,
    takeaways: input.two_source_writing?.takeaways ?? [],
  };
}

/** Pesaing's layout (designed.module.css): the table beside a 340 px
 * takeaways column, or across the page when the takeaways have their own
 * page or there are none. */
const SIDE_WIDTH = 340;
const COMP_TITLE = 84;
const COMP_HEAD = 30;

function competitorPages(
  input: PageListInput,
): { rows: number[]; rarer: boolean; takeaways: boolean }[] {
  const { view, reasonOf, takeaways } = competitorBlocks(input);
  // The takeaways stack in the side column when they fit its height;
  // otherwise they take a continued page of their own, three across.
  const sideHeight = takeaways.length
    ? takeaways.reduce(
        // The title in 14 px text, about 40 characters a line; the text in
        // 12 px, about 48 characters a line of 18 px.
        (sum, t) => sum + 34 + lines(t.title, 40) * 23 + lines(t.text, 48) * 18,
        12 * (takeaways.length - 1),
      )
    : 0;
  const side = takeaways.length > 0 && sideHeight <= BODY_HEIGHT;
  const tableWidth = side ? 1280 - SIDE_WIDTH - 36 : 1280;
  // Geist at 14 px sets about 6.9 px a character; 7 px leaves a margin.
  const reasonPerLine = Math.floor((tableWidth - 200 - 190 - 40) / 7);
  type Block =
    | { kind: "row"; index: number; height: number }
    | {
        kind: "rarer";
        height: number;
      };
  const blocks: Block[] = view.shown.map((row, index) => {
    const name = lines(row.name, 21) * LINE + (row.rating ? 18 : 0);
    const reason = row.own
      ? 0
      : lines(reasonOf(row.name) ?? "", reasonPerLine) * LINE;
    const counts = 2 * 23 + (row.own ? 2 * 18 : 0);
    return { kind: "row", index, height: Math.max(name, reason, counts) + 12 };
  });
  if (view.rest.length) {
    // The label, then each chip (its name and counts in 12 px text, about
    // 6.2 px a character), wrapping across the table's width.
    let width = 210;
    let rows = 1;
    for (const item of view.rest) {
      const chip = (item.name.length + (item.row ? 40 : 0)) * 6.2 + 26;
      if (width && width + chip > tableWidth) {
        rows += 1;
        width = 0;
      }
      width += chip + 6;
    }
    blocks.push({ kind: "rarer", height: rows * 32 + 12 });
  }
  const pages: { rows: number[]; rarer: boolean; takeaways: boolean }[] = [];
  let page = { rows: [] as number[], rarer: false, takeaways: false };
  // Spec 025 A-08: the intro replaces the one-line title on the first page
  // (36 px serif, about 60 characters a line of 44 px) under the eyebrow.
  const intro = input.v3?.intros.competitors;
  const firstTitle = intro
    ? COMP_TITLE + 20 + (lines(intro, 60) - 1) * 44
    : COMP_TITLE;
  let used = firstTitle;
  for (const block of blocks) {
    const head = block.kind === "row" && !page.rows.length ? COMP_HEAD : 0;
    const empty = !page.rows.length && !page.rarer;
    if (!empty && used + head + block.height > BODY_HEIGHT) {
      pages.push(page);
      page = { rows: [], rarer: false, takeaways: false };
      used = COMP_TITLE;
    }
    used +=
      (block.kind === "row" && !page.rows.length ? COMP_HEAD : 0) +
      block.height;
    if (block.kind === "row") page.rows.push(block.index);
    else page.rarer = true;
  }
  if (side) page.takeaways = true;
  pages.push(page);
  if (takeaways.length && !side)
    pages.push({ rows: [], rarer: false, takeaways: true });
  return pages;
}

/** Recommendations in shown order (by `order`). */
export function shownPriorities(input: Pick<PageListInput, "priorities">) {
  return [...input.priorities].sort((a, b) => a.order - b.order);
}

function planPages(input: PageListInput): number[][] {
  const pages: number[][] = [];
  let page: number[] = [];
  let used = TITLE_BLOCK + TABLE_HEAD;
  const tags = input.v3?.tags ?? [];
  shownPriorities(input).forEach((priority, index) => {
    const tag = tags[index];
    // Spec 025 A-10, A-11: the tag line and the Rujukan line in 12 px text
    // (about 6.2 px a character across the row's 1,100 px, so 170 a line),
    // each under the title.
    // The labels add about 60 characters to the tag line and 12 to the
    // Rujukan line.
    const tagHeight = tag
      ? 10 +
        lines(`${tag.by} ${tag.time} ${tag.check}${" ".repeat(60)}`, 150) * 24 +
        lines(
          `${tag.basis} ${tag.links.map((link) => link.label).join(" ")}${" ".repeat(12)}`,
          160,
        ) *
          19
      : 0;
    const height = lines(priority.action, 95) * 28 + 36 + tagHeight;
    if (page.length && used + height > BODY_HEIGHT) {
      pages.push(page);
      page = [];
      used = TITLE_BLOCK + TABLE_HEAD;
    }
    page.push(index);
    used += height;
  });
  pages.push(page);
  return pages;
}

type Draft = Omit<PdfPage, "number" | "label">;

/** The pages of one kind, before numbering; empty when its data does not
 * exist (G-02). */
function pagesOf(
  kind: PageKind,
  section: PageSection,
  input: PageListInput,
): Draft[] {
  const two = input.two_source;
  const one = (extra: Partial<Draft> = {}): Draft => ({
    kind,
    section,
    dark: DARK_KINDS.has(kind),
    part: { index: 1, of: 1 },
    ...extra,
  });
  const parts = (pieces: readonly Partial<Draft>[]): Draft[] =>
    pieces.map((extra, i) =>
      one({ ...extra, part: { index: i + 1, of: pieces.length } }),
    );
  switch (kind) {
    case "sampul":
    case "daftar_isi":
    case "cara_membaca":
    case "ringkasan":
    case "peta_jawaban":
    case "titik_awal":
    case "lampiran_a0":
    case "sampul_belakang":
      return [one()];
    case "temuan": {
      const findings = input.key_findings.flatMap((finding, item) =>
        parts(
          titledPieces(
            finding.title,
            finding.explanation,
            BUDGET.findingTitle,
            findingBudget(input),
          ).map((text) => ({ item, text })),
        ),
      );
      return two.google_finding
        ? [...findings, one({ googleFinding: true, text: two.google_finding })]
        : findings;
    }
    case "pesaing":
      return two.other_businesses.chatgpt.length ||
        two.other_businesses.google.length ||
        (two.competitors?.others.length ?? 0) > 0
        ? parts(competitorPages(input).map((competitors) => ({ competitors })))
        : [];
    case "celah_topik":
      return topicGapRows(two, [], two.subject).length ? [one()] : [];
    case "rencana":
      return input.priorities.length
        ? parts(planPages(input).map((steps) => ({ steps })))
        : [];
    case "langkah":
      return shownPriorities(input).flatMap((priority, item) =>
        parts(
          titledPieces(
            priority.action,
            priority.why,
            BUDGET.recommendationTitle,
            BUDGET.recommendationText,
          ).map((text) => ({ item, text })),
        ),
      );
    case "penutup":
      return parts(closingParts(input));
    case "lampiran_soal":
      return two.questions.map((q) => one({ question: q.ordinal }));
    // Spec 025 A-02: only when an eligible answer names another business
    // (T-03 as Spec 025's "Template hooks" read it).
    case "saat_bertanya":
      return input.v3?.moment ? [one()] : [];
    // v3 packages whose data no saved report holds yet (Part 0, G-02).
    case "cek_fakta":
    case "kata_ai":
    case "halaman_mereka":
    case "situs_dibaca":
    case "untuk_tim_web":
    case "bahan_siap_pakai":
    case "lembar_kerja":
      return [];
    case "divider":
      // Placed below, once its section's pages are known.
      return [];
  }
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

/**
 * F-05: the ordered page list of a saved two-source report, with the pages
 * whose template is in `built` (those built so far by default).
 */
export function reportPdfPages(
  input: PageListInput,
  built: ReadonlySet<PageKind> = PART_5_TEMPLATES,
): PageList {
  const drafts: Draft[] = [];
  let pendingDivider: Draft | null = null;
  let section: PageSection | null = null;
  for (const row of V3_PAGE_ORDER) {
    if (row.section !== section) {
      section = row.section;
      pendingDivider = null;
    }
    if (row.kind === "divider") {
      // A section shows its divider only when it has a page (F-09, Q-4).
      if (built.has("divider"))
        pendingDivider = {
          kind: "divider",
          section: row.section,
          dark: true,
          part: { index: 1, of: 1 },
        };
      continue;
    }
    if (!built.has(row.kind)) continue;
    const pages = pagesOf(row.kind, row.section, input);
    if (pages.length && pendingDivider) {
      drafts.push(pendingDivider);
      pendingDivider = null;
    }
    drafts.push(...pages);
  }
  const pages = drafts.map((draft, i): PdfPage => {
    const number = i + 1;
    let label = pad(number);
    if (draft.kind === "sampul" || draft.kind === "sampul_belakang") label = "";
    if (draft.kind === "lampiran_a0") label = "A0";
    if (draft.kind === "lampiran_soal") label = `A${draft.question}`;
    return { ...draft, number, label };
  });
  return { pages, longTexts: longTexts(input) };
}

/** Daftar isi's rows (F-09): Cara membaca laporan and Ringkasan as front
 * rows, then one row per section shown, pointing at its divider (for 05,
 * the appendix's first page). */
export type ContentsRow = {
  section: SectionNumber | null;
  kind: PageKind;
  page: number;
  /** The kinds in the section, in order, without repeats. */
  kinds: PageKind[];
};

export function contentsRows(pages: readonly PdfPage[]): ContentsRow[] {
  const rows: ContentsRow[] = [];
  for (const page of pages) {
    if (
      page.section === "front" &&
      (page.kind === "cara_membaca" || page.kind === "ringkasan")
    ) {
      rows.push({
        section: null,
        kind: page.kind,
        page: page.number,
        kinds: [page.kind],
      });
    }
    if (
      page.kind === "divider" &&
      page.section !== "front" &&
      page.section !== "end"
    ) {
      const kinds = [
        ...new Set(
          pages
            .filter((p) => p.section === page.section && p.kind !== "divider")
            .map((p) => p.kind),
        ),
      ];
      rows.push({
        section: page.section,
        kind: "divider",
        page: page.number,
        kinds,
      });
    }
  }
  return rows;
}
