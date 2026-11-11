/**
 * Spec 021 Part B: the new two-source writer's output, checked by code
 * (B-05, B-06). Facts are never invented here: a check either asks the
 * writer's one revision to fix its words, or, past it, removes what cannot be
 * confirmed. This module has no server imports, so the report page can use it.
 */
import {
  perParagraph,
  sentences,
  urlDomain,
  type TwoSourceReportFacts,
  type TwoSourceWriterFacts,
} from "./two-source-report";
import {
  HEADLINE_CAPTION_MAX,
  HEADLINE_NUMBER_MAX,
  isPlaybookItem,
  isWriterHeadlineBasis,
  TWO_SOURCE_WRITING_VERSION,
  reportContentSchema,
  type AuditObservation,
  type HeadlineBasis,
  type ReportContent,
} from "./types";
import { stripPhoneNumbers } from "../checks/phones";
import { answerWords } from "./answer-text";
import {
  AMOUNT_WORDS,
  CAUSE_MARKERS,
  EVIDENCE_WORDS,
  GUARANTEE_MARKERS,
  JUDGEMENT_MARKERS,
  KITCHEN_WORDS,
  LOSS_LINES,
  PATIENT_LINES,
  RESULT_CAUSE_WORDS,
  markersIn,
} from "./report-markers";
import {
  quotableTexts,
  unfoundQuoteSentences,
  type QuotableTexts,
} from "./quote-check";
import {
  momentCaptionViolations,
  twoSourceWritingViolations,
} from "./two-source-report";

/** Word and character limits of the new writer's fields (B-04). Spec 027
 * Part B: the verdict two or three sentences, three to five findings, each
 * in two to four paragraphs. Q-1 proposed 400 characters and 160 words;
 * those overflow the PDF's Ringkasan and Temuan pages with ordinary report
 * Indonesian (the print check, tests/e2e/report-pdf-frame.spec.ts, with a
 * long name, a 12-word title and a headline beside the finding). 290
 * characters and 130 words are the largest measured that fit (300 and 135
 * overflowed), so those are the limits. */
export const TWO_SOURCE_WRITING_LIMITS = {
  verdict_characters: 290,
  verdict_sentences: 3,
  verdict_min_sentences: 2,
  conclusion_words: 70,
  findings_min: 3,
  findings_max: 5,
  finding_title_words: 12,
  finding_words: 130,
  finding_paragraphs_min: 2,
  finding_paragraphs_max: 4,
  recommendation_title_words: 14,
  recommendation_words: 100,
  reason_words: 20,
  takeaway_title_words: 10,
  takeaway_words: 30,
  plan_words: 35,
  topic_words: 6,
  /** Spec 025 A-04: the moment's caption. */
  momentCaption: 25,
  /** Spec 025 A-07: an owner's decision. */
  decision: 10,
  /** Spec 025 A-08: Pesaing's and Celah topik's intro. */
  intro: 25,
} as const;

/** B-06: a title never starts with these words. */
export const BANNED_TITLE_STARTS = [
  "Periksa",
  "Pertahankan",
  "Pertimbangkan",
  "Pastikan",
] as const;

const BANNED_START = new RegExp(
  `^\\s*(?:${BANNED_TITLE_STARTS.join("|")})(?![\\p{L}\\p{N}])`,
  "iu",
);
/** B-06: "Mengapa:" / "Berdasarkan:" written as a label. */
const LABEL = /(?:^|\n)\s*(?:Mengapa|Berdasarkan)\s*:/i;

const limits = TWO_SOURCE_WRITING_LIMITS;

/** Words as the writer counts them: letter and number runs ("Sp.DVE" is
 * two). Spec 024 counts its page budgets the same way. */
export function words(text: string): number {
  return text.match(/[\p{L}\p{N}]+(?:[’'-][\p{L}\p{N}]+)*/gu)?.length ?? 0;
}

/** Spec 021 Part B: the new writer's own text fields, labelled. */
export function twoSourceWritingFields(
  content: Pick<ReportContent, "key_findings" | "two_source_writing">,
): [string, string][] {
  const writing = content.two_source_writing;
  if (!writing) return [];
  return [
    ["Verdict", writing.verdict],
    ...content.key_findings.flatMap((finding, index): [string, string][] =>
      finding.headline
        ? [[`Finding ${index + 1} headline caption`, finding.headline.caption]]
        : [],
    ),
    ...writing.competitor_reasons.map((item, index): [string, string] => [
      `Reason ${index + 1}`,
      item.reason,
    ]),
    ...writing.takeaways.flatMap((item, index): [string, string][] => [
      [`Takeaway ${index + 1} title`, item.title],
      [`Takeaway ${index + 1} text`, item.text],
    ]),
    ...writing.plan.flatMap((step, index): [string, string][] => [
      [`Plan step ${index + 1} title`, step.title],
      [`Plan step ${index + 1} text`, step.text],
    ]),
    ...writing.topic_names.map((item, index): [string, string] => [
      `Topic name ${index + 1}`,
      item.topic,
    ]),
    // Spec 025 Part A's fields.
    ...v3Fields(writing),
  ];
}

/** Spec 025 A-04, A-07, A-08: the v2 block's own text fields, labelled. */
function v3Fields(
  writing: NonNullable<ReportContent["two_source_writing"]>,
): [string, string][] {
  return [
    ...(writing.moment?.caption
      ? [["The moment caption", writing.moment.caption] as [string, string]]
      : []),
    ...(writing.intros?.competitors
      ? [["The Pesaing intro", writing.intros.competitors] as [string, string]]
      : []),
    ...(writing.intros?.topics
      ? [["The Celah topik intro", writing.intros.topics] as [string, string]]
      : []),
    ...writing.plan.flatMap((step, index): [string, string][] =>
      step.decision ? [[`Plan step ${index + 1} decision`, step.decision]] : [],
    ),
  ];
}

/** Spec 021: the verdict cut from the conclusion of a report written before
 * Part B, kept at 220 characters so those reports render as delivered. */
export const VERDICT_MAX = 220;

/** Sentences, with a ";" clause kept joined to what follows. */
function verdictParts(text: string): string[] {
  return sentences(text.trim()).reduce<string[]>((out, part) => {
    const last = out.at(-1);
    if (last?.endsWith(";")) out[out.length - 1] = `${last} ${part}`;
    else out.push(part);
    return out;
  }, []);
}

/** Whole sentences up to `max` characters; a first sentence longer than
 * that is cut at the last word with "…". */
function cutSentences(parts: readonly string[], max = VERDICT_MAX): string {
  if (!parts.length) return "";
  let verdict = "";
  for (const part of parts) {
    const next = verdict ? `${verdict} ${part}` : part;
    if (next.length > max) break;
    verdict = next;
  }
  if (verdict) return verdict;
  const first = parts[0]!;
  const cut = first.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > 0 ? cut.slice(0, space) : cut).replace(/[,;:]$/, "")}…`;
}

/**
 * Spec 021: the verdict for a report written before Part B is the saved
 * conclusion's first sentences up to 220 characters, cut at a sentence end.
 * A first sentence longer than that is cut at the last word with "…".
 */
export function verdictFromConclusion(conclusion: string): string {
  return cutSentences(verdictParts(conclusion));
}

/** The limits a saved block was written under: a block written before
 * Spec 027 Part B (a correction of a delivered report reads it) keeps
 * Spec 021's verdict of two sentences and 220 characters and its 80-word
 * findings, and none of Part B's shape rules. */
const LEGACY_LIMITS = {
  verdict_characters: 220,
  verdict_sentences: 2,
  finding_words: 80,
} as const;

/** Spec 027 Part B: whether a block follows Part B's writing rules. */
export function followsPartB(
  writing: Pick<NonNullable<ReportContent["two_source_writing"]>, "version">,
): boolean {
  return writing.version === TWO_SOURCE_WRITING_VERSION;
}

function limitsFor(
  writing: Pick<NonNullable<ReportContent["two_source_writing"]>, "version">,
) {
  return followsPartB(writing) ? limits : { ...limits, ...LEGACY_LIMITS };
}

/** B-04, Spec 027 B-05: the writer's verdict, at most three sentences and
 * 290 characters (two and 220 for a block written before Part B). */
export function cutVerdict(verdict: string, legacy = false): string {
  const max = legacy ? LEGACY_LIMITS : limits;
  return cutSentences(
    verdictParts(verdict).slice(0, max.verdict_sentences),
    max.verdict_characters,
  );
}

/** Spec 027 B-04: a finding's paragraphs, split at a blank line. */
export function paragraphs(text: string): string[] {
  return text
    .split(/\n[ \t]*\n/)
    .map((part) => part.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

/**
 * B-04, B-06: what the one revision call is asked to fix in the new
 * writer's own words. Counts are checked by `twoSourceWritingViolations`
 * in two-source-report.ts, which reads the verdict and takeaways too.
 */
export function partBWritingViolations(content: ReportContent): string[] {
  const writing = content.two_source_writing;
  if (!writing) return [];
  const limits = limitsFor(writing);
  const out: string[] = [];
  const verdictSentences = verdictParts(writing.verdict).length;
  if (!writing.verdict.trim()) out.push("The verdict is empty.");
  if (!followsPartB(writing)) {
    if (
      writing.verdict.length > limits.verdict_characters ||
      verdictSentences > limits.verdict_sentences
    )
      out.push(
        `The verdict must be at most ${limits.verdict_sentences} sentences and ${limits.verdict_characters} characters; it has ${verdictSentences} sentences and ${writing.verdict.length} characters.`,
      );
  }
  // Spec 027 B-05: two or three sentences, at most 290 characters.
  else if (
    writing.verdict.trim() &&
    (writing.verdict.length > limits.verdict_characters ||
      verdictSentences > limits.verdict_sentences ||
      verdictSentences < limits.verdict_min_sentences)
  )
    out.push(
      `The verdict must be ${limits.verdict_min_sentences} or ${limits.verdict_sentences} sentences and at most ${limits.verdict_characters} characters, the last sentence stating the pattern; it has ${verdictSentences} sentences and ${writing.verdict.length} characters.`,
    );
  // Spec 027 B-07: three to five findings, none as filler.
  const findings = content.key_findings.length;
  if (
    followsPartB(writing) &&
    (findings < limits.findings_min || findings > limits.findings_max)
  )
    out.push(
      `Write ${limits.findings_min} to ${limits.findings_max} key findings, each new information backed by the answers; there are ${findings}.`,
    );
  // Spec 027 B-04: two to four short paragraphs; B-06: a positive basis.
  content.key_findings.forEach((finding, index) => {
    if (!followsPartB(writing)) return;
    const count = paragraphs(finding.explanation).length;
    if (
      count < limits.finding_paragraphs_min ||
      count > limits.finding_paragraphs_max
    )
      out.push(
        `Finding ${index + 1} explanation must be ${limits.finding_paragraphs_min} to ${limits.finding_paragraphs_max} short paragraphs separated by a blank line (what was seen; what it means for the business; what can be improved and which recommendation covers it); it has ${count}.`,
      );
    const basis = finding.headline?.basis;
    if (basis && !isWriterHeadlineBasis(basis))
      out.push(
        `Finding ${index + 1} headline counts a "not" fact (${basis}). A headline counts answers where the business is named, recommended or shown, so a larger number is better ("0 dari 4"); put the negative fact in the sentence.`,
      );
  });
  const titled: [string, string][] = [
    ...content.key_findings.map((finding, index): [string, string] => [
      `Finding ${index + 1} title`,
      finding.title,
    ]),
    ...content.priorities.map((priority, index): [string, string] => [
      `Recommendation ${index + 1} title`,
      priority.action,
    ]),
    ...writing.plan.map((step, index): [string, string] => [
      `Plan step ${index + 1} title`,
      step.title,
    ]),
  ];
  for (const [label, title] of titled)
    if (BANNED_START.test(title))
      out.push(
        `${label} starts with a word reports never start a title with (${BANNED_TITLE_STARTS.join(", ")}): "${title}". Start with a firm verb or the finding itself.`,
      );
  const texts: [string, string, number][] = [
    ["The conclusion", content.conclusion, limits.conclusion_words],
    ...content.key_findings.flatMap((finding, index) => [
      [
        `Finding ${index + 1} title`,
        finding.title,
        limits.finding_title_words,
      ] as [string, string, number],
      [
        `Finding ${index + 1} explanation`,
        finding.explanation,
        limits.finding_words,
      ] as [string, string, number],
    ]),
    ...content.priorities.flatMap((priority, index) => [
      [
        `Recommendation ${index + 1} title`,
        priority.action,
        limits.recommendation_title_words,
      ] as [string, string, number],
      [
        `Recommendation ${index + 1} paragraph`,
        priority.why,
        limits.recommendation_words,
      ] as [string, string, number],
    ]),
    ...writing.competitor_reasons.map((item): [string, string, number] => [
      `The reason for ${item.name}`,
      item.reason,
      limits.reason_words,
    ]),
    ...writing.takeaways.flatMap((item, index): [string, string, number][] => [
      [`Takeaway ${index + 1} title`, item.title, limits.takeaway_title_words],
      [`Takeaway ${index + 1} text`, item.text, limits.takeaway_words],
    ]),
    ...writing.plan.map((step, index): [string, string, number] => [
      `Plan step ${index + 1} text`,
      step.text,
      limits.plan_words,
    ]),
  ];
  for (const [label, text, limit] of texts) {
    const count = words(text);
    if (count > limit)
      out.push(`${label} has ${count} words; the limit is ${limit}.`);
    if (LABEL.test(text))
      out.push(
        `${label} uses a "Mengapa:" or "Berdasarkan:" label; write it as plain prose.`,
      );
  }
  return out;
}

/** A title with a banned first word removed: "Pastikan profil lengkap" →
 * "Profil lengkap". */
function withoutBannedStart(title: string): string {
  const rest = title.replace(BANNED_START, "").replace(/^[\s,:;-]+/, "");
  if (!rest) return title;
  return `${rest.charAt(0).toLocaleUpperCase("id-ID")}${rest.slice(1)}`;
}

function withoutLabels(text: string): string {
  return text.replace(/(^|\n)\s*(?:Mengapa|Berdasarkan)\s*:\s*/gi, "$1").trim();
}

function key(name: string): string {
  return name.replace(/\s+/g, " ").trim().toLocaleLowerCase("id-ID");
}

/** The per-question facts a headline may count, one per question basis. */
function questionFacts(
  id: string,
  content: ReportContent,
  facts: TwoSourceReportFacts & { writer: TwoSourceWriterFacts },
): Record<QuestionBasis, boolean> {
  const detail = content.details.find((item) => item.prompt_id === id);
  const question = facts.writer.questions.find((q) => q.prompt_id === id);
  const google = facts.google.find((item) => item.prompt_id === id);
  const reading = content.two_source_writing?.google_readings.find(
    (item) => item.prompt_id === id,
  );
  const answered = detail?.run === "completed";
  const chatgptNamed =
    answered &&
    (question?.named.chatgpt === "named" || detail?.appearance === "mentioned");
  const summary = google?.outcome === "summary";
  const googleNamed = google?.business_named === true;
  // Spec 027 A-04: a hedged mention is named, never recommended.
  const hedged = facts.hedged?.[id] ?? { chatgpt: false, google: false };
  return {
    chatgpt_named: chatgptNamed,
    chatgpt_not_named: answered && !chatgptNamed,
    chatgpt_cited_only: answered && question?.named.chatgpt === "source_only",
    chatgpt_recommended:
      answered && detail?.recommendation === "recommended" && !hedged.chatgpt,
    chatgpt_not_recommended:
      answered && (detail?.recommendation !== "recommended" || hedged.chatgpt),
    google_shown: summary,
    google_not_shown: google?.outcome === "not_shown",
    google_named: googleNamed,
    google_not_named: summary && !googleNamed,
    google_cited_only: summary && question?.named.google === "source_only",
    google_recommended:
      googleNamed && reading?.recommended === true && !hedged.google,
    named_by_either: chatgptNamed || googleNamed,
    named_by_neither: (answered || summary) && !chatgptNamed && !googleNamed,
  };
}

const QUESTION_BASES = [
  "chatgpt_named",
  "chatgpt_not_named",
  "chatgpt_cited_only",
  "chatgpt_recommended",
  "chatgpt_not_recommended",
  "google_shown",
  "google_not_shown",
  "google_named",
  "google_not_named",
  "google_cited_only",
  "google_recommended",
  "named_by_either",
  "named_by_neither",
] as const satisfies readonly HeadlineBasis[];
type QuestionBasis = (typeof QUESTION_BASES)[number];
const isQuestionBasis = (basis: HeadlineBasis): basis is QuestionBasis =>
  (QUESTION_BASES as readonly string[]).includes(basis);

/** The source-wide denominator for a basis: ChatGPT's completed answers,
 * Google's completed checks, or Google's summaries. */
function sourceDenominator(
  basis: QuestionBasis,
  facts: TwoSourceReportFacts,
): number | null {
  const { chatgpt, google } = facts.counts;
  if (basis.startsWith("chatgpt_")) return chatgpt.completed;
  if (basis === "google_shown" || basis === "google_not_shown")
    return google.completed;
  if (basis.startsWith("google_")) return google.summaries;
  return null;
}

function escapeRegExp(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** A figure as a whole token of the text: "75+" in "75+ cabang", but never
 * "2" or "000" inside "Rp 250.000". */
function hasToken(text: string, figure: string): boolean {
  return new RegExp(
    `(?<![\\p{L}\\p{N}]|\\p{N}[.,])${escapeRegExp(figure)}(?![\\p{L}\\p{N}]|[.,]\\p{N})`,
    "u",
  ).test(text);
}

/**
 * B-05: whether code can confirm a finding's headline number by the basis
 * the writer named for it; any other count is not checked:
 * - a per-question fact: "X dari Y" where Y is the number of cited
 *   questions and X those with the fact, or Y the source's completed count
 *   and X all questions with it; "N" or "N×" for the cited questions with it;
 * - domains or businesses: "N", the distinct ones in the cited answers;
 * - `verbatim`: the figure is a whole token of a cited answer; two of them
 *   may be set side by side ("70 vs 75+").
 */
export function headlineConfirmed(
  headline: { number: string; basis: HeadlineBasis },
  citedIds: readonly string[],
  content: ReportContent,
  facts: TwoSourceReportFacts & { writer: TwoSourceWriterFacts },
  observations: readonly AuditObservation[],
): boolean {
  const value = headline.number.replace(/\s+/g, " ").trim();
  const { basis } = headline;
  if (!/\d/.test(value)) return false;
  const ids = [...new Set(citedIds)];
  const cited = ids.map((id) => ({
    observation: observations.find((item) => item.prompt_id === id),
    question: facts.writer.questions.find((q) => q.prompt_id === id),
    google: facts.google.find((item) => item.prompt_id === id),
  }));

  if (basis === "verbatim") {
    const texts = [
      ...cited.flatMap(({ observation, question }) => [
        // Spec 027 A-01: the words the writer read.
        observation?.run_status === "completed"
          ? answerWords(observation.raw_answer)
          : "",
        question?.google_text ?? "",
      ]),
      // The reading test: the business's own pages, and the pages the cited
      // questions' answers cited.
      ...(facts.writer.pages ?? [])
        .filter(
          (page) =>
            page.kind === "own" || page.cited_in.some((id) => ids.includes(id)),
        )
        .map((page) => page.text),
    ];
    return value
      .split(/\s+vs\.?\s+/i)
      .every(
        (side) => /\d/.test(side) && texts.some((text) => hasToken(text, side)),
      );
  }

  const whole = /^(\d+)\s*×?$/.exec(value);
  if (isQuestionBasis(basis)) {
    const cites = ids.filter(
      (id) => questionFacts(id, content, facts)[basis],
    ).length;
    const pair = /^(\d+) dari (\d+)$/i.exec(value);
    if (pair) {
      const x = Number(pair[1]);
      const y = Number(pair[2]);
      if (y === ids.length && x === cites) return true;
      const all = content.details.filter(
        (detail) => questionFacts(detail.prompt_id, content, facts)[basis],
      ).length;
      return y > 0 && y === sourceDenominator(basis, facts) && x === all;
    }
    return whole !== null && Number(whole[1]) > 0 && Number(whole[1]) === cites;
  }

  if (!whole) return false;
  const domains = (source: "chatgpt" | "google") =>
    new Set(
      cited.flatMap(({ observation, google }) =>
        source === "chatgpt"
          ? observation?.run_status === "completed"
            ? observation.sources.flatMap((item) => {
                const domain = urlDomain(item.url);
                return domain ? [domain] : [];
              })
            : []
          : (google?.cited_domains ?? []),
      ),
    );
  const businesses = (source: "chatgpt" | "google") =>
    new Set(
      cited.flatMap(({ question }) =>
        (question?.businesses[source] ?? []).map(key),
      ),
    );
  const n = Number(whole[1]);
  const size = {
    chatgpt_cited_domains: () => domains("chatgpt").size,
    google_cited_domains: () => domains("google").size,
    cited_domains: () =>
      new Set([...domains("chatgpt"), ...domains("google")]).size,
    chatgpt_named_businesses: () => businesses("chatgpt").size,
    google_named_businesses: () => businesses("google").size,
    named_businesses: () =>
      new Set([...businesses("chatgpt"), ...businesses("google")]).size,
  }[basis];
  return n > 0 && size() === n;
}

/** A negation in a caption: "tidak", "belum", "tanpa"… */
const NEGATION =
  /(?:^|[^\p{L}])(?:tidak|tak|belum|bukan|tanpa|absen)(?![\p{L}])/iu;

/**
 * A caption must say what its basis counts: a "not" basis (not named, not
 * recommended, not shown, named by neither) needs a negation; any other
 * per-question basis may not have one ("2 dari 2" counted as not named but
 * captioned "menyebut Klinik Anda" is dropped). Cited-only captions may say
 * "tanpa menyebut nama", so they are not checked.
 */
export function captionFitsBasis(headline: {
  caption: string;
  basis: HeadlineBasis;
}): boolean {
  const { basis, caption } = headline;
  if (!isQuestionBasis(basis) || basis.endsWith("_cited_only")) return true;
  const negative = basis.includes("_not_") || basis === "named_by_neither";
  return NEGATION.test(caption) === negative;
}

/** The report as it may be saved: the page refuses one that fails the
 * saved schema, so the new block (and its headlines) goes rather than the
 * whole report. */
export function saveableTwoSourceWriting(content: ReportContent): {
  content: ReportContent;
  dropped: boolean;
} {
  if (reportContentSchema.safeParse(content).success)
    return { content, dropped: false };
  const { two_source_writing, ...rest } = content;
  void two_source_writing;
  return {
    content: {
      ...rest,
      key_findings: rest.key_findings.map(({ headline, ...finding }) => {
        void headline;
        return finding;
      }),
    },
    dropped: true,
  };
}

/** Questions where the business was absent, cited without its name, or not
 * recommended, in either source (the new observed-gap rule). */
function gapIds(
  content: ReportContent,
  facts: TwoSourceReportFacts & { writer: TwoSourceWriterFacts },
): Set<string> {
  return new Set(
    content.details
      .map((detail) => detail.prompt_id)
      .filter((id) => {
        const q = questionFacts(id, content, facts);
        return (
          q.chatgpt_not_named ||
          q.chatgpt_not_recommended ||
          q.google_not_named ||
          (q.google_named && !q.google_recommended)
        );
      }),
  );
}

export type PartBRepair = {
  content: ReportContent;
  diagnostics: (
    | "headline_dropped"
    | "banned_title_repaired"
    | "writing_label_removed"
    | "writing_item_dropped"
    | "verdict_cut"
    | "unsupported_priority_removed"
    | "finding_dropped"
  )[];
};

/**
 * B-04 to B-06, after the writer's one revision: code removes what it
 * cannot confirm and fixes what the revision left. The report is never
 * failed here (Spec 018 B-4).
 */
export function finishTwoSourceWriting(
  content: ReportContent,
  facts: TwoSourceReportFacts & { writer: TwoSourceWriterFacts },
  observations: readonly AuditObservation[],
): PartBRepair {
  const writing = content.two_source_writing;
  if (!writing) return { content, diagnostics: [] };
  const diagnostics = new Set<PartBRepair["diagnostics"][number]>();
  const title = (text: string) => {
    if (!BANNED_START.test(text)) return text;
    diagnostics.add("banned_title_repaired");
    return withoutBannedStart(text);
  };
  const prose = (text: string) => {
    if (!LABEL.test(text)) return text;
    diagnostics.add("writing_label_removed");
    return withoutLabels(text);
  };

  const key_findings = content.key_findings.map((finding) => {
    const next = {
      ...finding,
      title: title(finding.title),
      explanation: prose(finding.explanation),
    };
    const headline = finding.headline && {
      ...finding.headline,
      number: finding.headline.number.trim(),
      caption: finding.headline.caption.trim(),
    };
    if (
      headline &&
      // The saved schema's bounds: a headline outside them would make the
      // page refuse the report.
      (!headline.number ||
        headline.number.length > HEADLINE_NUMBER_MAX ||
        !headline.caption ||
        headline.caption.length > HEADLINE_CAPTION_MAX ||
        // Spec 027 B-06: a new headline counts the good thing only.
        (followsPartB(writing) && !isWriterHeadlineBasis(headline.basis)) ||
        !captionFitsBasis(headline) ||
        !headlineConfirmed(
          headline,
          finding.evidence_prompt_ids,
          content,
          facts,
          observations,
        ))
    ) {
      diagnostics.add("headline_dropped");
      const { headline: dropped, ...rest } = next;
      void dropped;
      return rest;
    }
    return headline ? { ...next, headline } : next;
  });

  // The new observed-gap rule; when no question shows a gap, any cited
  // question passes, so a valid report never fails it.
  const gaps = gapIds(content, facts);
  const supported = content.priorities.filter(
    (priority) =>
      gaps.size === 0 ||
      priority.evidence_prompt_ids.some((id) => gaps.has(id)),
  );
  if (supported.length && supported.length < content.priorities.length)
    diagnostics.add("unsupported_priority_removed");
  // The writer's list stays whole rather than empty: an empty list would
  // bring back the old code-written action or fail the paid order.
  const priorities = (supported.length ? supported : content.priorities).map(
    (priority, index) => ({
      ...priority,
      order: index + 1,
      action: title(priority.action),
      why: prose(priority.why),
    }),
  );

  const questions = new Map(
    facts.writer.questions.map((q) => [q.prompt_id, q]),
  );
  const prompts = new Map(
    observations.map((o) => [o.prompt_id, o.question.trim()]),
  );
  const seenTopics = new Set<string>();
  const topic_names = writing.topic_names.flatMap((item) => {
    const topic = item.topic.replace(/\s+/g, " ").trim();
    const question = questions.get(item.prompt_id);
    const ok =
      question !== undefined &&
      question.topic === null &&
      !seenTopics.has(item.prompt_id) &&
      topic.length > 0 &&
      words(topic) <= limits.topic_words &&
      key(topic) !== key(prompts.get(item.prompt_id) ?? "");
    if (!ok) {
      diagnostics.add("writing_item_dropped");
      return [];
    }
    seenTopics.add(item.prompt_id);
    return [{ prompt_id: item.prompt_id, topic }];
  });

  const listed = new Map(
    facts.writer.businesses.map((name) => [key(name), name]),
  );
  const seenNames = new Set<string>();
  const competitor_reasons = writing.competitor_reasons.flatMap((item) => {
    const name = listed.get(key(item.name));
    const reason = prose(item.reason.trim());
    if (!name || seenNames.has(name) || !reason) {
      diagnostics.add("writing_item_dropped");
      return [];
    }
    seenNames.add(name);
    return [{ name, reason }];
  });

  const named = new Set(
    facts.google
      .filter((item) => item.business_named === true)
      .map((item) => item.prompt_id),
  );
  const seenReadings = new Set<string>();
  const google_readings = writing.google_readings
    .filter((item) => {
      const ok = named.has(item.prompt_id) && !seenReadings.has(item.prompt_id);
      if (!ok) diagnostics.add("writing_item_dropped");
      seenReadings.add(item.prompt_id);
      return ok;
    })
    // Spec 027 A-04: the writer's "recommended" never overrides a hedge.
    .map((item) =>
      item.recommended && facts.hedged?.[item.prompt_id]?.google
        ? { ...item, recommended: false }
        : item,
    );

  let verdict = writing.verdict.trim();
  const cut = cutVerdict(verdict, !followsPartB(writing));
  if (cut !== verdict) {
    diagnostics.add("verdict_cut");
    verdict = cut;
  }

  // Spec 027 B-07: at most five findings, strongest first as written.
  if (followsPartB(writing) && key_findings.length > limits.findings_max) {
    diagnostics.add("finding_dropped");
    key_findings.length = limits.findings_max;
  }

  return {
    content: {
      ...content,
      key_findings,
      priorities,
      two_source_writing: {
        ...writing,
        verdict,
        competitor_reasons,
        takeaways: writing.takeaways
          .map((item) => ({
            title: title(item.title.trim()),
            text: prose(item.text.trim()),
          }))
          .filter((item) => item.title && item.text),
        plan: writing.plan.map((step) => ({
          ...step,
          title: title(step.title),
          text: prose(step.text),
        })),
        topic_names,
        google_readings,
      },
    },
    diagnostics: [...diagnostics],
  };
}

/* ---------------------------- Spec 023 R-11 ---------------------------- */

/** A dash used as punctuation in the writer's prose: an em dash, or a
 * spaced en dash or hyphen (VOICE §3). An unspaced number range ("1-2",
 * "Minggu 1–2") is not one. */
const PROSE_DASH = /\s*—\s*|\s+[–-]\s+/g;
/** A dash between two numbers ("Rp250.000 - Rp500.000", "08.00 – 21.00")
 * is a range: it becomes "sampai" (VOICE §3), never a comma. */
const NUMBER_RANGE =
  /(\d[\p{L}\p{N}.,%]*)(?:\s*—\s*|\s+[–-]\s+)((?:Rp\.?\s?)?\d)/gu;

/** The writer's prose with exact evidence (business names) masked, so a
 * name such as "Klinik A - Cabang B" is never changed or counted. */
function masked(text: string, names: readonly string[]) {
  const kept: string[] = [];
  let out = text;
  for (const name of [...names]
    .map((item) => item.trim())
    .filter((item) => item.length > 1)
    .sort((a, b) => b.length - a.length)) {
    out = out.replace(
      new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "giu"),
      (found) => {
        kept.push(found);
        return `\u0000${kept.length - 1}\u0000`;
      },
    );
  }
  return {
    text: out,
    restore: (value: string) =>
      value.replace(/\u0000(\d+)\u0000/g, (_, i: string) => kept[Number(i)]!),
  };
}

function exactNames(facts: TwoSourceReportFacts) {
  return [...(facts.names ?? []), ...(facts.writer?.businesses ?? [])];
}

/** Spec 023 R-11: the writer's prose fields that use a dash as
 * punctuation. Listed among the writing violations only when a revision
 * runs for another reason; a dash alone never triggers one. */
export function dashViolations(
  content: ReportContent,
  facts: TwoSourceReportFacts,
): string[] {
  const names = exactNames(facts);
  const fields: [string, string][] = [
    ["The conclusion", content.conclusion],
    ...content.key_findings.flatMap((finding, i): [string, string][] => [
      [`Finding ${i + 1} title`, finding.title],
      [`Finding ${i + 1} paragraph`, finding.explanation],
    ]),
    ...content.priorities.flatMap((priority, i): [string, string][] => [
      [`Recommendation ${i + 1} title`, priority.action],
      [`Recommendation ${i + 1} paragraph`, priority.why],
    ]),
    ...twoSourceWritingFields(content),
  ];
  return fields
    .filter(([, text]) =>
      new RegExp(PROSE_DASH.source).test(masked(text, names).text),
    )
    .map(
      ([label]) =>
        `${label} uses a dash as punctuation; write a comma or a full stop instead (no "—", " – " or " - " in prose).`,
    );
}

/** Spec 023 R-11: past the revision, code replaces a dash used as
 * punctuation with a comma, and one between two numbers with "sampai".
 * Business names, headline numbers and the plan's
 * week labels are never changed. */
export function repairDashes(
  content: ReportContent,
  facts: TwoSourceReportFacts,
): { content: ReportContent; changed: boolean } {
  const names = exactNames(facts);
  let changed = false;
  // Spec 027 B-04: paragraph by paragraph, so a dash next to a blank line
  // never joins two paragraphs.
  const fix = (text: string) =>
    perParagraph(text, (paragraph) => {
      const { text: hidden, restore } = masked(paragraph, names);
      if (!new RegExp(PROSE_DASH.source).test(hidden)) return paragraph;
      changed = true;
      return restore(
        hidden
          .replace(NUMBER_RANGE, "$1 sampai $2")
          .replace(PROSE_DASH, ", ")
          .replace(/,\s*([,.;:!?])/g, "$1")
          .replace(/^,\s*/, "")
          .trim(),
      );
    });
  const writing = content.two_source_writing;
  const next: ReportContent = {
    ...content,
    conclusion: fix(content.conclusion),
    key_findings: content.key_findings.map((finding) => ({
      ...finding,
      title: fix(finding.title),
      explanation: fix(finding.explanation),
      ...(finding.headline
        ? {
            headline: {
              ...finding.headline,
              caption: fix(finding.headline.caption),
            },
          }
        : {}),
    })),
    priorities: content.priorities.map((priority) => ({
      ...priority,
      action: fix(priority.action),
      why: fix(priority.why),
    })),
    ...(writing
      ? {
          two_source_writing: {
            ...writing,
            verdict: fix(writing.verdict),
            competitor_reasons: writing.competitor_reasons.map((item) => ({
              ...item,
              reason: fix(item.reason),
            })),
            takeaways: writing.takeaways.map((item) => ({
              ...item,
              title: fix(item.title),
              text: fix(item.text),
            })),
            plan: writing.plan.map((step) => ({
              ...step,
              title: fix(step.title),
              text: fix(step.text),
              ...(step.decision ? { decision: fix(step.decision) } : {}),
            })),
            ...(writing.moment
              ? {
                  moment: {
                    ...writing.moment,
                    ...(writing.moment.caption
                      ? { caption: fix(writing.moment.caption) }
                      : {}),
                  },
                }
              : {}),
            ...(writing.intros
              ? {
                  intros: {
                    ...(writing.intros.competitors
                      ? { competitors: fix(writing.intros.competitors) }
                      : {}),
                    ...(writing.intros.topics
                      ? { topics: fix(writing.intros.topics) }
                      : {}),
                  },
                }
              : {}),
          },
        }
      : {}),
  };
  return { content: changed ? next : content, changed };
}

/* --------------------------- Spec 025 Part A --------------------------- */

const DIGIT = /\p{N}/u;
/** Any quotation mark (A-07): a decision is the owner's own action. */
const QUOTATION_MARK = /["“”‘’'«»]/;
const EMAIL = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.[\p{L}]{2,}/u;

/** G-05: no phone number or email address in a new field. */
function holdsContact(text: string): boolean {
  return stripPhoneNumbers(text) !== text || EMAIL.test(text);
}

/** A-04's reasons shared by the caption and the intros: a digit, an
 * amount word, a cause or guarantee marker, a line on what patients do,
 * too many words, a contact detail. */
function wordingProblems(label: string, text: string, max: number): string[] {
  const out: string[] = [];
  const count = words(text);
  if (count > max)
    out.push(`${label} has ${count} words; the limit is ${max}.`);
  if (DIGIT.test(text))
    out.push(`${label} has a digit; say it without a number.`);
  const amounts = markersIn(text, AMOUNT_WORDS);
  if (amounts.length)
    out.push(
      `${label} names an amount (${amounts.join(", ")}); never state money.`,
    );
  // Spec 027 B-01: a cause word stands only in a grounded judgement; a
  // guarantee never does.
  const causes = markersIn(text, CAUSE_MARKERS).filter(
    (marker) =>
      (GUARANTEE_MARKERS as readonly string[]).includes(marker) ||
      !groundedJudgement(text),
  );
  if (causes.length)
    out.push(
      `${label} uses a cause or guarantee word (${causes.join(", ")}). Never promise; a cause needs "kemungkinan besar", "menurut penilaian kami" or "tampaknya" and the answer or page it rests on.`,
    );
  const kitchen = markersIn(text, KITCHEN_WORDS);
  if (kitchen.length)
    out.push(
      `${label} uses an internal term (${kitchen.join(", ")}); say it in the owner's words.`,
    );
  const patients = markersIn(text, PATIENT_LINES);
  if (patients.length)
    out.push(
      `${label} says what patients do (${patients.join(", ")}); never say what patients do.`,
    );
  if (holdsContact(text))
    out.push(`${label} holds a phone number or email address; remove it.`);
  return out;
}

/** The texts the caption may quote: the moment's one answer only (A-04),
 * and the names the report may put in quotation marks. */
function momentQuotable(
  facts: TwoSourceReportFacts & { writer: TwoSourceWriterFacts },
  observations: readonly AuditObservation[],
  moment: { prompt_id: string; source: "chatgpt" | "google" },
): QuotableTexts {
  const observation = observations.find(
    (item) =>
      item.prompt_id === moment.prompt_id && item.run_status === "completed",
  );
  const question = facts.writer.questions.find(
    (q) => q.prompt_id === moment.prompt_id,
  );
  const clean = (texts: string[]) =>
    texts.filter(Boolean).map(stripPhoneNumbers);
  return {
    chatgpt: clean(
      moment.source === "chatgpt"
        ? [answerWords(observation?.raw_answer ?? "")]
        : [],
    ),
    google: clean(
      moment.source === "google" ? [question?.google_text ?? ""] : [],
    ),
    questions: [],
    profile: [],
    shared: clean([...(facts.names ?? []), ...facts.writer.businesses]),
    pages: [],
  };
}

/** The moment the caption was written for: the writer's facts' choice. */
function factsMoment(facts: { writer?: TwoSourceWriterFacts }) {
  return facts.writer?.moment ?? null;
}

/** Spec 025 A-04: why a caption is sent back (or, past the revision,
 * dropped for the fixed fallback). */
export function momentCaptionProblems(
  caption: string,
  facts: TwoSourceReportFacts & { writer: TwoSourceWriterFacts },
  observations: readonly AuditObservation[],
): string[] {
  const moment = factsMoment(facts);
  if (!moment)
    return ["There is no moment answer; moment_caption must be null."];
  const label = "The moment caption";
  return [
    ...wordingProblems(label, caption, limits.momentCaption),
    ...momentCaptionViolations(caption, facts, moment),
    ...unfoundQuoteSentences(
      caption,
      momentQuotable(facts, observations, moment),
    ).map(
      (sentence) =>
        `${label}: "${sentence}" quotes words that are not in the one answer it is about. Quote only that answer, or say it in your own words.`,
    ),
  ];
}

/** Spec 025 A-08: why an intro is sent back (or dropped for the page's
 * code headline). The count check reads it as it reads the verdict. */
export function introProblems(
  label: string,
  text: string,
  facts: TwoSourceReportFacts & { writer: TwoSourceWriterFacts },
  observations: readonly AuditObservation[],
): string[] {
  const questions = new Map(
    observations.map((o) => [o.prompt_id, o.question.trim()]),
  );
  return [
    ...wordingProblems(label, text, limits.intro),
    ...twoSourceWritingViolations(
      {
        conclusion: "",
        key_findings: [],
        two_source_writing: { verdict: text },
      },
      facts,
    ).map((violation) => `${label}: ${violation}`),
    ...unfoundQuoteSentences(
      text,
      quotableTexts(undefined, facts, observations, questions, facts.names),
    ).map(
      (sentence) =>
        `${label}: "${sentence}" quotes words that are not in the saved answers. Copy them exactly, or say it in your own words.`,
    ),
  ];
}

/** Spec 025 A-07: why a decision is sent back (or dropped; its step
 * stays). That it starts with a verb is the instructions' rule, not a
 * check (founder, 2026-11-08). */
export function decisionProblems(label: string, text: string): string[] {
  const out: string[] = [];
  const count = words(text);
  if (count > limits.decision)
    out.push(`${label} has ${count} words; the limit is ${limits.decision}.`);
  if (DIGIT.test(text)) out.push(`${label} has a digit; write it without one.`);
  const amounts = markersIn(text, AMOUNT_WORDS);
  if (amounts.length)
    out.push(`${label} names an amount (${amounts.join(", ")}); remove it.`);
  if (QUOTATION_MARK.test(text))
    out.push(`${label} has a quotation mark; write it as plain words.`);
  const kitchen = markersIn(text, KITCHEN_WORDS);
  if (kitchen.length)
    out.push(
      `${label} uses an internal term (${kitchen.join(", ")}); say it in the owner's words.`,
    );
  if (holdsContact(text))
    out.push(`${label} holds a phone number or email address; remove it.`);
  return out;
}

/** Spec 025 A-04, A-07, A-08: what the one revision is asked to fix in
 * the v2 block's new fields. */
export function v3WritingViolations(
  content: ReportContent,
  facts: TwoSourceReportFacts & { writer: TwoSourceWriterFacts },
  observations: readonly AuditObservation[],
): string[] {
  const writing = content.two_source_writing;
  if (!writing) return [];
  return [
    ...(writing.moment?.caption
      ? momentCaptionProblems(writing.moment.caption, facts, observations)
      : []),
    ...(writing.intros?.competitors
      ? introProblems(
          "The Pesaing intro",
          writing.intros.competitors,
          facts,
          observations,
        )
      : []),
    ...(writing.intros?.topics
      ? introProblems(
          "The Celah topik intro",
          writing.intros.topics,
          facts,
          observations,
        )
      : []),
    ...writing.plan.flatMap((step, index) =>
      step.decision
        ? decisionProblems(`Plan step ${index + 1} decision`, step.decision)
        : [],
    ),
  ];
}

export type V3Repair = {
  content: ReportContent;
  diagnostics: ("v3_field_dropped" | "playbook_item_dropped")[];
};

/**
 * Spec 025 A-04, A-07, A-08, A-09, past the one revision: a field that
 * still fails is dropped (the page shows its fallback; a decision's step
 * stays), and a playbook item outside 1 to 9 becomes "no item" (no tags).
 * Never a failed order.
 */
export function finishV3Writing(
  content: ReportContent,
  facts: TwoSourceReportFacts & { writer: TwoSourceWriterFacts },
  observations: readonly AuditObservation[],
): V3Repair {
  const diagnostics = new Set<V3Repair["diagnostics"][number]>();
  const priorities = content.priorities.map((priority) => {
    if (priority.playbook_item === undefined) return priority;
    if (isPlaybookItem(priority.playbook_item)) return priority;
    diagnostics.add("playbook_item_dropped");
    const { playbook_item: dropped, ...rest } = priority;
    void dropped;
    return rest;
  });
  const writing = content.two_source_writing;
  if (!writing)
    return {
      content: { ...content, priorities },
      diagnostics: [...diagnostics],
    };
  const keep = (
    text: string | undefined,
    problems: (t: string) => string[],
  ) => {
    const trimmed = text?.trim();
    if (!trimmed) return undefined;
    if (problems(trimmed).length) {
      diagnostics.add("v3_field_dropped");
      return undefined;
    }
    return trimmed;
  };
  const moment = writing.moment;
  const caption =
    moment &&
    keep(moment.caption, (t) => momentCaptionProblems(t, facts, observations));
  const competitors = keep(writing.intros?.competitors, (t) =>
    introProblems("The Pesaing intro", t, facts, observations),
  );
  const topics = keep(writing.intros?.topics, (t) =>
    introProblems("The Celah topik intro", t, facts, observations),
  );
  const plan = writing.plan.map((step, index) => {
    const { decision: raw, ...rest } = step;
    const decision = keep(raw, (t) =>
      decisionProblems(`Plan step ${index + 1} decision`, t),
    );
    return decision ? { ...rest, decision } : rest;
  });
  const { moment: _m, intros: _i, ...base } = writing;
  void _m;
  void _i;
  return {
    content: {
      ...content,
      priorities,
      two_source_writing: {
        ...base,
        plan,
        ...(moment
          ? {
              moment: {
                prompt_id: moment.prompt_id,
                source: moment.source,
                ...(caption ? { caption } : {}),
              },
            }
          : {}),
        ...(competitors || topics
          ? {
              intros: {
                ...(competitors ? { competitors } : {}),
                ...(topics ? { topics } : {}),
              },
            }
          : {}),
      },
    },
    diagnostics: [...diagnostics],
  };
}

/* --------------------------- Spec 027 Part B --------------------------- */

/** B-01: a sentence marked as Nuave's judgement that names what it rests
 * on (an answer, a question, a page or site, a source, a count). */
function groundedJudgement(text: string): boolean {
  return (
    markersIn(text, JUDGEMENT_MARKERS).length > 0 &&
    (markersIn(text, EVIDENCE_WORDS).length > 0 || DIGIT.test(text))
  );
}

const CAUSE_WORD = new RegExp(
  `(?<![\\p{L}\\p{N}])(?:${RESULT_CAUSE_WORDS.map(escapeRegExp).join("|")})(?![\\p{L}])`,
  "iu",
);
/** What AI did with a business: the result a cause may be claimed for. */
const RESULT_VERB =
  /(?<![\p{L}])(?:disebut|menyebut(?:kan|nya)?|muncul|tampil|menampilkan(?:nya)?|direkomendasikan|merekomendasikan(?:nya)?|disarankan|menyarankan(?:nya)?|dikutip|mengutip(?:nya)?|dipilih|memilih(?:nya)?|diunggulkan|mengunggulkan(?:nya)?)(?![\p{L}])/iu;

/**
 * B-01: how a sentence states why an AI result happened: "certain" when it
 * is not marked as a judgement, "unsupported" when the cause names no
 * evidence, null when it states no cause of a result. A cause of a result
 * follows the result ("… tidak disebut karena …") or opens the sentence
 * ("Karena …, ChatGPT …"); a reason for a step ("Dahulukan halaman ini
 * karena ChatGPT menyebut …") is not one.
 */
export function causeProblem(
  sentence: string,
): "certain" | "unsupported" | null {
  const cause = CAUSE_WORD.exec(sentence);
  const verb = RESULT_VERB.exec(sentence);
  if (!cause || !verb) return null;
  const opens = !/[\p{L}\p{N}]/u.test(sentence.slice(0, cause.index));
  if (!(verb.index < cause.index || opens)) return null;
  if (!markersIn(sentence, JUDGEMENT_MARKERS).length) return "certain";
  const clause = opens ? sentence : sentence.slice(cause.index);
  return markersIn(clause, EVIDENCE_WORDS).length || DIGIT.test(clause)
    ? null
    : "unsupported";
}

/** "Rp250.000", "Rp1,5 juta", "250 ribu rupiah"; never "12 ribu
 * pencarian". */
const MONEY =
  /(?<![\p{L}\p{N}])(?:Rp\.?\s?(\d[\d.,]*)(?:\s?(?:ribu|juta|miliar))?|(\d[\d.,]*)\s?(?:(?:ribu|juta|miliar)\s)?rupiah)(?![\p{L}])/giu;
const PATIENT_FIGURE =
  /(?<![\p{L}\p{N}])(?:\d[\d.,]*|belasan|puluhan|ratusan|ribuan)\s+(?:calon\s+)?pasien(?![\p{L}])/iu;
const THIS_BUSINESS =
  /(?<![\p{L}\p{N}])(klinik|bisnis|usaha)\s+ini(?![\p{L}\p{N}])/giu;
const OWN_PHRASE =
  /(?<![\p{L}\p{N}])(?:klinik|bisnis|usaha)\s+Anda(?![\p{L}])/giu;

/** The money figures in the material the writer was given: a money figure
 * in the report must be one of them (a price an answer or a page shows). */
function materialMoney(
  facts: TwoSourceReportFacts & { writer: TwoSourceWriterFacts },
  observations: readonly AuditObservation[],
): Set<string> {
  return new Set(
    [
      ...observations
        .filter((o) => o.run_status === "completed")
        .map((o) => answerWords(o.raw_answer)),
      ...facts.writer.questions.map((q) => q.google_text),
      ...(facts.writer.pages ?? []).map((page) => page.text),
    ].flatMap(moneyFigures),
  );
}

/** Last whole-word position of any of `names` in `text`, or -1. */
function lastNameAt(text: string, names: readonly string[]): number {
  let at = -1;
  for (const name of names) {
    const trimmed = name.trim();
    if (trimmed.length < 2) continue;
    for (const m of text.matchAll(
      new RegExp(
        `(?<![\\p{L}\\p{N}])${escapeRegExp(trimmed)}(?![\\p{L}\\p{N}])`,
        "giu",
      ),
    ))
      at = Math.max(at, m.index);
  }
  return at;
}

/**
 * B-08: the "klinik ini" / "bisnis ini" a paragraph uses for the audited
 * business, where code can tell: no other business is named before it in
 * the paragraph, or the business itself is named after the last other one.
 * "Klinik ini" right after another clinic's name is that clinic.
 */
export function auditedThisBusiness(
  text: string,
  facts: Pick<TwoSourceReportFacts, "names" | "other_names" | "writer">,
): { index: number; length: number; noun: string }[] {
  const own = facts.names ?? [];
  const others = [
    ...(facts.writer?.businesses ?? []),
    ...(facts.other_names ?? []),
  ].filter(
    (name) =>
      !own.some(
        (mine) =>
          mine.trim().toLocaleLowerCase("id-ID") ===
          name.trim().toLocaleLowerCase("id-ID"),
      ),
  );
  const out: { index: number; length: number; noun: string }[] = [];
  let start = 0;
  for (const part of text.split(/(\n[ \t]*\n)/)) {
    for (const m of part.matchAll(THIS_BUSINESS)) {
      const before = part.slice(0, m.index);
      const other = lastNameAt(before, others);
      const mine = Math.max(
        lastNameAt(before, own),
        ...[...before.matchAll(OWN_PHRASE)].map((p) => p.index),
      );
      if (other < 0 || mine > other)
        out.push({
          index: start + m.index,
          length: m[0].length,
          noun: m[1]!,
        });
    }
    start += part.length;
  }
  return out;
}

type RuleField = { label: string; text: string; short: boolean };

/** Every prose field the writer wrote. Short fields (the caption, the
 * intros, the decisions) have their own checks for causes, money and
 * patients (`wordingProblems`, `decisionProblems`). */
function ruleFields(content: ReportContent): RuleField[] {
  const writing = content.two_source_writing;
  const field = (label: string, text: string, short = false) => ({
    label,
    text,
    short,
  });
  return [
    ...(writing ? [field("The verdict", writing.verdict)] : []),
    field("The conclusion", content.conclusion),
    ...content.key_findings.flatMap((f, i) => [
      field(`Finding ${i + 1} title`, f.title),
      field(`Finding ${i + 1} explanation`, f.explanation),
      ...(f.headline
        ? [field(`Finding ${i + 1} headline caption`, f.headline.caption)]
        : []),
    ]),
    ...content.priorities.flatMap((p, i) => [
      field(`Recommendation ${i + 1} title`, p.action),
      field(`Recommendation ${i + 1} paragraph`, p.why),
    ]),
    ...(writing
      ? [
          ...writing.competitor_reasons.map((r) =>
            field(`The reason for ${r.name}`, r.reason),
          ),
          ...writing.takeaways.flatMap((t, i) => [
            field(`Takeaway ${i + 1} title`, t.title),
            field(`Takeaway ${i + 1} text`, t.text),
          ]),
          ...writing.plan.flatMap((step, i) => [
            field(`Plan step ${i + 1} title`, step.title),
            field(`Plan step ${i + 1} text`, step.text),
            ...(step.decision
              ? [field(`Plan step ${i + 1} decision`, step.decision, true)]
              : []),
          ]),
          ...(writing.moment?.caption
            ? [field("The moment caption", writing.moment.caption, true)]
            : []),
          ...(writing.intros?.competitors
            ? [field("The Pesaing intro", writing.intros.competitors, true)]
            : []),
          ...(writing.intros?.topics
            ? [field("The Celah topik intro", writing.intros.topics, true)]
            : []),
        ]
      : []),
  ].filter((item) => item.text.trim());
}

/** Why one sentence breaks B-01, B-02 or B-10, or null. */
function sentenceProblem(sentence: string, shown: ReadonlySet<string>) {
  const kitchen = markersIn(sentence, KITCHEN_WORDS);
  if (kitchen.length)
    return `uses an internal term (${kitchen.join(", ")}); say it in the owner's words`;
  const cause = causeProblem(sentence);
  if (cause === "certain")
    return 'states why a result happened as a fact. Mark it as Nuave\'s judgement ("kemungkinan besar", "menurut penilaian kami", "tampaknya") and name the answer, count or page it rests on, or leave the cause out';
  if (cause === "unsupported")
    return "gives a cause without naming the answer, count or page it rests on. Name it, or leave the cause out";
  if (markersIn(sentence, LOSS_LINES).length)
    return "speaks of lost revenue; never write it";
  if (
    PATIENT_FIGURE.test(sentence) ||
    markersIn(sentence, PATIENT_LINES).length
  )
    return "gives a number of patients or says what patients do; describe what a reader of the answer sees or misses instead";
  if (moneyFigures(sentence).some((figure) => !shown.has(figure)))
    return "states a money figure that is not in the answers or pages; never estimate money";
  return null;
}

/** The money figures of a text, as their digits ("Rp350.000" is
 * "350000"). */
function moneyFigures(text: string): string[] {
  return [...text.matchAll(MONEY)].map((m) =>
    (m[1] ?? m[2] ?? "").replace(/\D/g, ""),
  );
}

/**
 * Spec 027 B-01, B-02, B-08, B-10: the language check of the writer's own
 * fields. It flags an internal term, "klinik ini" / "bisnis ini" for the
 * audited business, a cause stated as fact or with no evidence, lost
 * revenue, a number of patients or what patients do, and a money figure
 * that is not in the material. Sent back once with the other violations.
 */
export function writingRuleViolations(
  content: ReportContent,
  facts: TwoSourceReportFacts & { writer: TwoSourceWriterFacts },
  observations: readonly AuditObservation[],
): string[] {
  const noun = facts.subject === "klinik" ? "klinik Anda" : "bisnis Anda";
  const material = materialMoney(facts, observations);
  const out: string[] = [];
  for (const { label, text, short } of ruleFields(content)) {
    for (const found of auditedThisBusiness(text, facts))
      out.push(
        `${label} calls the audited business "${text.slice(found.index, found.index + found.length)}". Use its name where the section opens, then "${noun}".`,
      );
    if (short) continue;
    for (const sentence of sentences(text)) {
      const problem = sentenceProblem(sentence, material);
      if (problem) out.push(`${label}: "${sentence}" ${problem}.`);
    }
  }
  return [...new Set(out)];
}

/**
 * Past the revision (B-01, B-02, B-08, B-10): "klinik ini" / "bisnis ini"
 * for the audited business becomes "klinik Anda" / "bisnis Anda", and a
 * sentence that still breaks a rule is dropped, paragraph by paragraph. A
 * field the drop would empty keeps its words. Never a failed order.
 */
export function repairWritingRules(
  content: ReportContent,
  facts: TwoSourceReportFacts & { writer: TwoSourceWriterFacts },
  observations: readonly AuditObservation[],
): { content: ReportContent; changed: boolean } {
  const material = materialMoney(facts, observations);
  let changed = false;
  const fix = (text: string, short = false) => {
    let next = text;
    for (const found of auditedThisBusiness(text, facts).reverse()) {
      const word = found.noun.toLocaleLowerCase("id-ID");
      const capital = found.noun.charAt(0) !== word.charAt(0);
      next = `${next.slice(0, found.index)}${capital ? word.charAt(0).toUpperCase() + word.slice(1) : word} Anda${next.slice(found.index + found.length)}`;
    }
    if (!short)
      next = perParagraph(next, (paragraph) => {
        const all = sentences(paragraph);
        const kept = all.filter(
          (sentence) => !sentenceProblem(sentence, material),
        );
        return kept.length === all.length ? paragraph : kept.join(" ");
      });
    if (!next.trim()) return text;
    if (next !== text) changed = true;
    return next;
  };
  const writing = content.two_source_writing;
  const next: ReportContent = {
    ...content,
    conclusion: fix(content.conclusion),
    key_findings: content.key_findings.map((finding) => ({
      ...finding,
      title: fix(finding.title),
      explanation: fix(finding.explanation),
      ...(finding.headline
        ? {
            headline: {
              ...finding.headline,
              caption: fix(finding.headline.caption),
            },
          }
        : {}),
    })),
    priorities: content.priorities.map((priority) => ({
      ...priority,
      action: fix(priority.action),
      why: fix(priority.why),
    })),
    ...(writing
      ? {
          two_source_writing: {
            ...writing,
            verdict: fix(writing.verdict),
            competitor_reasons: writing.competitor_reasons.map((item) => ({
              ...item,
              reason: fix(item.reason),
            })),
            takeaways: writing.takeaways.map((item) => ({
              title: fix(item.title),
              text: fix(item.text),
            })),
            plan: writing.plan.map((step) => ({
              ...step,
              title: fix(step.title),
              text: fix(step.text),
              ...(step.decision ? { decision: fix(step.decision, true) } : {}),
            })),
            ...(writing.moment
              ? {
                  moment: {
                    ...writing.moment,
                    ...(writing.moment.caption
                      ? { caption: fix(writing.moment.caption, true) }
                      : {}),
                  },
                }
              : {}),
            ...(writing.intros
              ? {
                  intros: {
                    ...(writing.intros.competitors
                      ? { competitors: fix(writing.intros.competitors, true) }
                      : {}),
                    ...(writing.intros.topics
                      ? { topics: fix(writing.intros.topics, true) }
                      : {}),
                  },
                }
              : {}),
          },
        }
      : {}),
  };
  return { content: changed ? next : content, changed };
}
