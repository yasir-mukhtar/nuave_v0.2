/**
 * Spec 021 Part B: the new two-source writer's output, checked by code
 * (B-05, B-06). Facts are never invented here: a check either asks the
 * writer's one revision to fix its words, or, past it, removes what cannot be
 * confirmed. This module has no server imports, so the report page can use it.
 */
import {
  sentences,
  urlDomain,
  type TwoSourceReportFacts,
  type TwoSourceWriterFacts,
} from "./two-source-report";
import {
  HEADLINE_CAPTION_MAX,
  HEADLINE_NUMBER_MAX,
  isPlaybookItem,
  reportContentSchema,
  type AuditObservation,
  type HeadlineBasis,
  type ReportContent,
} from "./types";
import { stripPhoneNumbers } from "../checks/phones";
import {
  AMOUNT_WORDS,
  CAUSE_MARKERS,
  PATIENT_LINES,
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

/** Word and character limits of the new writer's fields (B-04). */
export const TWO_SOURCE_WRITING_LIMITS = {
  verdict_characters: 220,
  verdict_sentences: 2,
  conclusion_words: 70,
  finding_title_words: 12,
  finding_words: 80,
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

export const VERDICT_MAX = limits.verdict_characters;

/** Sentences, with a ";" clause kept joined to what follows. */
function verdictParts(text: string): string[] {
  return sentences(text.trim()).reduce<string[]>((out, part) => {
    const last = out.at(-1);
    if (last?.endsWith(";")) out[out.length - 1] = `${last} ${part}`;
    else out.push(part);
    return out;
  }, []);
}

/** Whole sentences up to `VERDICT_MAX` characters; a first sentence longer
 * than that is cut at the last word with "…". */
function cutSentences(parts: readonly string[]): string {
  if (!parts.length) return "";
  let verdict = "";
  for (const part of parts) {
    const next = verdict ? `${verdict} ${part}` : part;
    if (next.length > VERDICT_MAX) break;
    verdict = next;
  }
  if (verdict) return verdict;
  const first = parts[0]!;
  const cut = first.slice(0, VERDICT_MAX - 1);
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

/** B-04: the writer's verdict, at most two sentences and 220 characters. */
export function cutVerdict(verdict: string): string {
  return cutSentences(verdictParts(verdict).slice(0, limits.verdict_sentences));
}

/**
 * B-04, B-06: what the one revision call is asked to fix in the new
 * writer's own words. Counts are checked by `twoSourceWritingViolations`
 * in two-source-report.ts, which reads the verdict and takeaways too.
 */
export function partBWritingViolations(content: ReportContent): string[] {
  const writing = content.two_source_writing;
  if (!writing) return [];
  const out: string[] = [];
  const verdictSentences = verdictParts(writing.verdict).length;
  if (!writing.verdict.trim()) out.push("The verdict is empty.");
  if (
    writing.verdict.length > limits.verdict_characters ||
    verdictSentences > limits.verdict_sentences
  )
    out.push(
      `The verdict must be at most ${limits.verdict_sentences} sentences and ${limits.verdict_characters} characters; it has ${verdictSentences} sentences and ${writing.verdict.length} characters.`,
    );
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
        `Finding ${index + 1} paragraph`,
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
  return {
    chatgpt_named: chatgptNamed,
    chatgpt_not_named: answered && !chatgptNamed,
    chatgpt_cited_only: answered && question?.named.chatgpt === "source_only",
    chatgpt_recommended: answered && detail?.recommendation === "recommended",
    chatgpt_not_recommended:
      answered && detail?.recommendation !== "recommended",
    google_shown: summary,
    google_not_shown: google?.outcome === "not_shown",
    google_named: googleNamed,
    google_not_named: summary && !googleNamed,
    google_cited_only: summary && question?.named.google === "source_only",
    google_recommended: googleNamed && reading?.recommended === true,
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
        observation?.run_status === "completed" ? observation.raw_answer : "",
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
  const google_readings = writing.google_readings.filter((item) => {
    const ok = named.has(item.prompt_id) && !seenReadings.has(item.prompt_id);
    if (!ok) diagnostics.add("writing_item_dropped");
    seenReadings.add(item.prompt_id);
    return ok;
  });

  let verdict = writing.verdict.trim();
  const cut = cutVerdict(verdict);
  if (cut !== verdict) {
    diagnostics.add("verdict_cut");
    verdict = cut;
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

/** The writer's prose fields, each with the label a revision is told. */
function proseFields(content: ReportContent): [string, string][] {
  return [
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
}

/** A quotation copied from the evidence: its punctuation is not the
 * writer's. */
const QUOTED = /"[^"]*"|“[^”]*”|'[^']*'|‘[^’]*’/g;
/** A semicolon, or a colon followed by a space and more text: one sentence
 * doing the work of two. A time or a figure ("10:55") has no space. */
const MID_SENTENCE_BREAK = /;|:\s+\S/;

/** Spec 023 R-18: the writer's prose fields that use a colon or a
 * semicolon inside a sentence (founder, 2026-11-09). Like a dash, listed
 * among the writing violations only when a revision runs for another
 * reason; code never rewrites them. */
export function colonViolations(
  content: ReportContent,
  facts: TwoSourceReportFacts,
): string[] {
  const names = exactNames(facts);
  return proseFields(content)
    .filter(([, text]) =>
      MID_SENTENCE_BREAK.test(masked(text, names).text.replace(QUOTED, "")),
    )
    .map(
      ([label]) =>
        `${label} uses a colon or a semicolon inside a sentence; end the sentence with a full stop and start a new one.`,
    );
}

/** Spec 023 R-11: the writer's prose fields that use a dash as
 * punctuation. Listed among the writing violations only when a revision
 * runs for another reason; a dash alone never triggers one. */
export function dashViolations(
  content: ReportContent,
  facts: TwoSourceReportFacts,
): string[] {
  const names = exactNames(facts);
  return proseFields(content)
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
  const fix = (text: string) => {
    const { text: hidden, restore } = masked(text, names);
    if (!new RegExp(PROSE_DASH.source).test(hidden)) return text;
    changed = true;
    return restore(
      hidden
        .replace(NUMBER_RANGE, "$1 sampai $2")
        .replace(PROSE_DASH, ", ")
        .replace(/,\s*([,.;:!?])/g, "$1")
        .replace(/^,\s*/, "")
        .trim(),
    );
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
  const causes = markersIn(text, CAUSE_MARKERS);
  if (causes.length)
    out.push(
      `${label} uses a cause or guarantee word (${causes.join(", ")}); say what the answers show, never why.`,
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
      moment.source === "chatgpt" ? [observation?.raw_answer ?? ""] : [],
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
