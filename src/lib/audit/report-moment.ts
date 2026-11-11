/**
 * Spec 025 Part A: the code-built parts of Report v3 Phase 0, computed from
 * the saved report (and its ChatGPT answers) whenever the PDF or the
 * worksheet is made, and never saved (A-01; Spec 024 G-07). The writer's
 * facts call the same moment choice before the writer runs (A-02), so both
 * pick the same answer for the same order. Pure, with no server imports.
 *
 * Every function reads the businesses the saved report records (G-07): the
 * names of both sources' saved lists and the business's own names, found in
 * an answer's text with `findNames`. The business's names are its matching
 * names (`two_source.match_names`, Spec 026 B-04) when saved, and every
 * confirmed name on reports saved before that. Whether an answer names the
 * business is always the saved fact (Spec 018 R-16), never a new match.
 */
import {
  answerTexts,
  competitorRows,
  type CompetitorRow,
  type RowOrder,
} from "@/app/audit/report/report-v2-data";
import { findNames } from "./find-names";
import {
  followsPartA,
  sentences,
  type NamedFact,
  type TwoSourceQuestion,
  type TwoSourceReport,
} from "./two-source-report";
import { words } from "./two-source-writing";
import type { AuditObservation, MomentSource, TwoSourceWriting } from "./types";

export type { MomentSource } from "./types";

/**
 * Spec 025 G-03: the order of business rows on the PDF and the worksheet.
 * It follows the web report's `sortRows` (more mentions in both sources
 * first, the business's own row first on a tie, then more ChatGPT cards),
 * and breaks the last tie by name with the "id" locale, so a browser and
 * the server order rows the same way. The frozen web report keeps
 * `sortRows`, so on an exact tie the web page may order two rows
 * differently, with the same counts.
 */
export const SHARED_ROW_ORDER: RowOrder = (rows: CompetitorRow[]) =>
  [...rows].sort(
    (a, b) =>
      b.chatgpt + b.google - (a.chatgpt + a.google) ||
      (a.own ? -1 : b.own ? 1 : 0) ||
      (b.cards ?? 0) - (a.cards ?? 0) ||
      a.name.localeCompare(b.name, "id"),
  );

/** What every function here reads. */
export type ReportFactsInput = {
  /** The saved block (or, for the writer, the block built before it). */
  two: TwoSourceReport;
  /** The ChatGPT answers (`raw_answer`); Google's text is in `two`. */
  observations: readonly AuditObservation[];
  /** The business's own names: `two.match_names` when saved, else every
   * confirmed name (G-07 as amended by Spec 026). */
  ownNames: readonly string[];
};

const SOURCES: readonly MomentSource[] = ["chatgpt", "google"];

/** A saved list at its cap of ten names (`buildTwoSourceReport`): the
 * answers may name more businesses than the report records. */
const LIST_CAP = 10;

/** The heading of ChatGPT's appended business cards (`chatgptAnswerText`). */
export const CARD_BLOCK_HEADING = "Bisnis yang ditampilkan ChatGPT:";

/** The longest quotation of the business's sentence (A-03). */
export const CLINIC_SENTENCE_MAX_WORDS = 40;

const keyOf = (name: string) =>
  name.trim().replace(/\s+/g, " ").toLocaleLowerCase("id-ID");

/**
 * Spec 025 A-03: an answer as plain text, as the appendix shows it, with
 * Markdown marks, links' addresses and ChatGPT's citation brackets
 * ("([site](address))") removed. A link keeps its words. Lines stay apart.
 */
export function answerPlainText(raw: string): string {
  return raw
    .replace(/\s*\(\s*\[[^\]]*\]\([^)]*\)\s*\)/g, "")
    .replace(/\bcite(?:turn\d+[a-z]+\d+)+/gi, "")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^[ \t]{0,3}#{1,6}[ \t]+/gm, "")
    .replace(/^[ \t]*>[ \t]?/gm, "")
    .replace(/^[ \t]*(?:[-*+]|\d+[.)])[ \t]+/gm, "")
    .replace(/\*\*|__|~~|`/g, "")
    .replace(
      /(^|[\s(])[*_](?=\S)([^*_\n]+?)(?<=\S)[*_](?=[\s).,;:!?]|$)/gm,
      "$1$2",
    )
    .replace(/[ \t]+/g, " ")
    .replace(/ +([.,;:!?])/g, "$1")
    .split("\n")
    .map((line) => line.trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** The plain answer's sentences, a line end ending one too. */
export function answerSentences(raw: string): string[] {
  return answerPlainText(raw)
    .split(/\n+/)
    .flatMap((line) => sentences(line));
}

/** A sentence of at most `max` words (`words()`); a longer one is cut once
 * at a word end, with "…". */
export function cutAtWords(sentence: string, max: number): string {
  if (words(sentence) <= max) return sentence;
  const tokens = sentence.split(/\s+/).filter(Boolean);
  const kept: string[] = [];
  let count = 0;
  for (const token of tokens) {
    const n = words(token);
    if (count + n > max) break;
    kept.push(token);
    count += n;
  }
  return `${kept.join(" ").replace(/[\s,;:.!?]+$/, "")}…`;
}

/** One eligible answer: a completed ChatGPT answer with text, or an AI
 * Overview with text (A-02). */
export type AnswerRecord = {
  prompt_id: string;
  ordinal: number;
  source: MomentSource;
  /** The question's monthly searches; null when none is known. */
  volume: number | null;
  /** Whether the answer named the business, as saved (Spec 018 R-16). */
  clinic: NamedFact;
  /** The other recorded businesses it names, in the order they first
   * appear (G-07). */
  others: string[];
  /** The source's saved list holds ten names (its cap). */
  capped: boolean;
  /** The answer's saved text. */
  text: string;
};

function eligibleText(
  question: TwoSourceQuestion,
  source: MomentSource,
  observations: readonly AuditObservation[],
): string {
  const answered =
    source === "chatgpt"
      ? question.chatgpt.outcome === "answered"
      : question.google.outcome === "summary";
  if (!answered) return "";
  return answerTexts(question, observations)[source].trim()
    ? answerTexts(question, observations)[source]
    : "";
}

/** The other recorded businesses one answer names, in order of first
 * appearance. On reports saved with Spec 021 Part C's counts, only those
 * the saved counts give this answer, so the moment, the counts lines and
 * Pesaing agree (G-01). */
function recordedOthers(
  two: TwoSourceReport,
  text: string,
  source: MomentSource,
  promptId: string,
  ownNames: readonly string[],
): string[] {
  const own = new Set(ownNames.map(keyOf));
  // Spec 027 A-02: a saved business's every spelling finds it, under its
  // one short name.
  const saved = two.competitors
    ? new Map(
        two.competitors.others
          .filter((fact) => fact[source].includes(promptId))
          .flatMap((fact) =>
            [fact.name, ...(fact.spellings ?? [])].map(
              (name) => [keyOf(name), fact.name] as const,
            ),
          ),
      )
    : null;
  const recorded = [
    ...ownNames,
    ...two.other_businesses.chatgpt,
    ...two.other_businesses.google,
    ...(two.competitors?.others.flatMap((fact) => [
      fact.name,
      ...(fact.spellings ?? []),
    ]) ?? []),
  ].filter((name) => name.trim());
  const seen = new Set<string>();
  const out: string[] = [];
  for (const match of findNames(text, recorded)) {
    const key = keyOf(match.name);
    if (own.has(key)) continue;
    if (saved && !saved.has(key)) continue;
    const name = saved?.get(key) ?? match.name.trim();
    if (seen.has(keyOf(name))) continue;
    seen.add(keyOf(name));
    out.push(name);
  }
  // Spec 027 A-06: on a Part A report every business the saved facts give
  // this answer is listed, those its words do not spell as saved last.
  if (saved && followsPartA(two))
    for (const name of new Set(saved.values()))
      if (!seen.has(keyOf(name))) {
        seen.add(keyOf(name));
        out.push(name);
      }
  return out;
}

/** Spec 025 A-02: every eligible answer, in question order, ChatGPT
 * first. */
export function answerRecords(input: ReportFactsInput): AnswerRecord[] {
  const { two, observations, ownNames } = input;
  return [...two.questions]
    .sort((a, b) => a.ordinal - b.ordinal)
    .flatMap((question) =>
      SOURCES.flatMap((source): AnswerRecord[] => {
        const text = eligibleText(question, source, observations);
        if (!text) return [];
        return [
          {
            prompt_id: question.prompt_id,
            ordinal: question.ordinal,
            source,
            volume: question.volume,
            clinic: question[source].named ?? "absent",
            others: recordedOthers(
              two,
              text,
              source,
              question.prompt_id,
              ownNames,
            ),
            capped: two.other_businesses[source].length >= LIST_CAP,
            text,
          },
        ];
      }),
    );
}

/** The business's line on the moment page (A-03). */
export type MomentClinic =
  | { kind: "not_named"; siteCited: boolean }
  /** The answer's first sentence that names it, cut at 40 words. */
  | { kind: "sentence"; text: string }
  /** Named first in ChatGPT's business cards. */
  | { kind: "card" }
  /** Named, as saved, but no sentence holds one of the names the PDF
   * reads (a search-phrase name a card carried, Spec 026 B-01): the page
   * shows the "named" fallback line. */
  | { kind: "named" };

/** Spec 025 A-02 and A-03: the moment page's data. */
export type Moment = {
  prompt_id: string;
  source: MomentSource;
  ordinal: number;
  /** The question as it was asked. */
  question: string;
  /** The first five other recorded businesses, in order of appearance. */
  others: string[];
  /** Other recorded businesses past the five: a number ("dan N bisnis
   * lain"), "cap" when the source's list holds ten names ("dan bisnis
   * lain"), or 0. */
  more: number | "cap";
  clinic: MomentClinic;
};

function byChoice(a: AnswerRecord, b: AnswerRecord): number {
  return (
    b.others.length - a.others.length ||
    (b.volume ?? 0) - (a.volume ?? 0) ||
    a.ordinal - b.ordinal ||
    (a.source === b.source ? 0 : a.source === "chatgpt" ? -1 : 1)
  );
}

function clinicLine(
  record: AnswerRecord,
  ownNames: readonly string[],
): MomentClinic {
  if (record.clinic !== "named")
    return { kind: "not_named", siteCited: record.clinic === "source_only" };
  const card =
    record.source === "chatgpt" ? record.text.indexOf(CARD_BLOCK_HEADING) : -1;
  const first = findNames(record.text, ownNames)[0];
  if (first && card >= 0 && first.start > card) return { kind: "card" };
  const body = card >= 0 ? record.text.slice(0, card) : record.text;
  const sentence = answerSentences(body).find(
    (item) => findNames(item, ownNames).length > 0,
  );
  if (sentence)
    return {
      kind: "sentence",
      text: cutAtWords(sentence, CLINIC_SENTENCE_MAX_WORDS),
    };
  return card >= 0 && findNames(record.text.slice(card), ownNames).length > 0
    ? { kind: "card" }
    : { kind: "named" };
}

/**
 * Spec 025 A-02: the moment's answer. Among the eligible answers that do
 * not name the business (a site cited without the name is not named), the
 * one with the most other recorded businesses; ties go to more monthly
 * searches (none counts as 0), then question order, then ChatGPT. Null
 * when none of them names another business. When every eligible answer
 * names the business, the first, in question order, ChatGPT first.
 */
export function pickMoment(input: ReportFactsInput): Moment | null {
  const records = answerRecords(input);
  if (!records.length) return null;
  const notNamed = records.filter((record) => record.clinic !== "named");
  const pool = notNamed.length
    ? notNamed.filter((record) => record.others.length > 0)
    : records.slice(0, 1);
  const chosen = [...pool].sort(byChoice)[0];
  if (!chosen) return null;
  const question = input.two.questions.find(
    (q) => q.prompt_id === chosen.prompt_id,
  )!;
  const rest = chosen.others.length - 5;
  return {
    prompt_id: chosen.prompt_id,
    source: chosen.source,
    ordinal: chosen.ordinal,
    question: question.question,
    others: chosen.others.slice(0, 5),
    more: rest > 0 ? (chosen.capped ? "cap" : rest) : 0,
    clinic: clinicLine(chosen, input.ownNames),
  };
}

/** The moment's answer as the writer reads it (A-04). */
export function momentForWriter(
  input: ReportFactsInput,
): { prompt_id: string; source: MomentSource } | null {
  const moment = pickMoment(input);
  return moment ? { prompt_id: moment.prompt_id, source: moment.source } : null;
}

export type MomentCaption =
  | { kind: "writer"; text: string }
  /** The fixed fallback: "… tidak menyebut Klinik Anda." or "… menyebut
   * Klinik Anda." by `named`. */
  | { kind: "fallback"; named: boolean };

/** Spec 025 A-04: the writer's caption when it was kept and was written
 * for the answer A-02 picks now; otherwise the fixed fallback. */
export function momentCaption(
  writing: Pick<TwoSourceWriting, "moment"> | undefined,
  moment: Moment,
): MomentCaption {
  const saved = writing?.moment;
  if (
    saved?.caption &&
    saved.prompt_id === moment.prompt_id &&
    saved.source === moment.source
  )
    return { kind: "writer", text: saved.caption };
  return { kind: "fallback", named: moment.clinic.kind !== "not_named" };
}

/** Spec 025 A-05: one source's counts line. */
export type CountsLine = {
  source: MomentSource;
  /** One or two businesses named in the most answers, in the shared
   * order; with three or more tied, their number only. */
  leaders: { names: string[] } | { count: number };
  /** The answers of this source that name each leader. */
  leaderAnswers: number;
  /** N (completed ChatGPT answers) or Z (AI Overviews with text). */
  denominator: number;
  /** The business's own count, as the source card shows it. */
  clinicAnswers: number;
  /** The source's saved list holds ten names: "setidaknya". */
  capped: boolean;
};

const denominatorOf = (two: TwoSourceReport, source: MomentSource) =>
  source === "chatgpt"
    ? two.counts.chatgpt.completed
    : two.counts.google.summaries;

/**
 * Spec 025 A-05: per source with a denominator above 0, the other recorded
 * business named in the most of its answers (Pesaing's counts:
 * `competitorRows`), with the business's own count. Null for a source with
 * no other recorded business, or none to count.
 */
export function countsLines(
  input: ReportFactsInput,
): Record<MomentSource, CountsLine | null> {
  const { two } = input;
  const rows = competitorRows(
    two,
    input.observations,
    input.ownNames,
    SHARED_ROW_ORDER,
  ).counted.filter((row) => !row.own);
  const line = (source: MomentSource): CountsLine | null => {
    const denominator = denominatorOf(two, source);
    if (denominator === 0) return null;
    const named = rows.filter((row) => row[source] > 0);
    if (!named.length) return null;
    const most = Math.max(...named.map((row) => row[source]));
    const leaders = named.filter((row) => row[source] === most);
    return {
      source,
      leaders:
        leaders.length <= 2
          ? { names: leaders.map((row) => row.name) }
          : { count: leaders.length },
      leaderAnswers: most,
      denominator,
      clinicAnswers: two.counts[source].named,
      capped: two.other_businesses[source].length >= LIST_CAP,
    };
  };
  return { chatgpt: line("chatgpt"), google: line("google") };
}

/** Spec 025 A-06: one source's average-names sentence. */
export type Density = {
  source: MomentSource;
  /** A: the answers that name a recorded business (the business itself
   * counts). */
  answersWithBusiness: number;
  /** N or Z. */
  denominator: number;
  /** The mean distinct recorded businesses per such answer. */
  mean: number;
  /** `mean` rounded half up to one decimal (3.25 → 3.3). */
  rounded: number;
  capped: boolean;
};

/** Half up to one decimal, safe for halves a float cannot hold exactly. */
export function roundHalfUpOneDecimal(value: number): number {
  return Math.round(value * 10 + 1e-9) / 10;
}

/**
 * Spec 025 A-06: per source where at least two answers name a recorded
 * business, how many distinct recorded businesses such an answer names on
 * average, the business included when the answer names it.
 */
export function answerDensity(
  input: ReportFactsInput,
): Record<MomentSource, Density | null> {
  const records = answerRecords(input);
  const density = (source: MomentSource): Density | null => {
    const sizes = records
      .filter((record) => record.source === source)
      .map(
        (record) => record.others.length + (record.clinic === "named" ? 1 : 0),
      )
      .filter((size) => size > 0);
    if (sizes.length < 2) return null;
    const mean = sizes.reduce((sum, size) => sum + size, 0) / sizes.length;
    return {
      source,
      answersWithBusiness: sizes.length,
      denominator: denominatorOf(input.two, source),
      mean,
      rounded: roundHalfUpOneDecimal(mean),
      capped: input.two.other_businesses[source].length >= LIST_CAP,
    };
  };
  return { chatgpt: density("chatgpt"), google: density("google") };
}
