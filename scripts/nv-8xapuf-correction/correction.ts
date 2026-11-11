/**
 * Spec 026 C-04: NV-8XAPUF's one-time, targeted correction, as a pure
 * computation over the order's read-only export plus a thin command line
 * (`runCorrection`, run by `run.mjs`). Written for NV-8XAPUF only; it is
 * not a reusable tool, and a second correction first gets a reviewed change.
 *
 * It asks no provider anything, reads no page and makes no model call. It
 * writes one row of `report_corrections` only with `--write`, and only when
 * every replacement passes the report's own checks.
 *
 * Steps (C-04):
 * 1. read the order's saved report, answers, ChatGPT facts, Google results
 *    and intake from the export, and refuse an order that is not delivered
 *    or whose link period has ended;
 * 2. recompute, with Part B's code, every saved field that depends on the
 *    business's names or on which side a title is on, after a reproduction
 *    guard: the same recomputation with the search-phrase name used as
 *    delivered must give the delivered values. Every other code-built field
 *    is copied from the delivered report;
 * 3. list every writer field the report's checks now reject, and every
 *    field that cites a changed answer or states a changed count;
 * 4. take each replacement from the founder's file, and check it;
 * 5. print the old and new value of every changed field;
 * 6. build the INSERT, executed only with `--write`.
 */
import {
  buildAuditReport,
  deterministicDetailCopy,
  normalizeReportEvidence,
  validateReportContent,
} from "../../src/lib/audit/contracts";
import type { DirectTenAuditContext } from "../../src/lib/audit/direct-ten-context-v2";
import {
  answerNames,
  businessNames,
  holdsName,
  listingSide,
  nameSide,
  type BusinessNames,
  type ListingSide,
} from "../../src/lib/audit/own-names";
import { profileNames, quoteViolations } from "../../src/lib/audit/quote-check";
import { INDONESIAN_AUDIT_REPORT_LABELS } from "../../src/lib/audit/report-language";
import { buildReportPresentation } from "../../src/lib/audit/report-presentation";
import {
  twoSourceWritingViolations,
  type TwoSourceReport,
  type TwoSourceReportFacts,
  type TwoSourceWriterFacts,
} from "../../src/lib/audit/two-source-report";
import {
  captionFitsBasis,
  headlineConfirmed,
  partBWritingViolations,
} from "../../src/lib/audit/two-source-writing";
import {
  HEADLINE_CAPTION_MAX,
  HEADLINE_NUMBER_MAX,
  reportContentSchema,
  type AuditObservation,
  type AuditPrompt,
  type AuditReport,
  type ReportContent,
} from "../../src/lib/audit/types";
import type { ChatGptFacts } from "../../src/lib/checks/chatgpt";
import type { GoogleCheck } from "../../src/lib/checks/google";
import type { BusinessListing } from "../../src/lib/checks/listings";
import { namedOutcome } from "../../src/lib/checks/named";
import { containsPhoneNumber } from "../../src/lib/checks/phones";
import { correctionTextProblems } from "../../src/lib/orders/report-corrections";
import { isOrderId, type OrderQuestionRow } from "../../src/lib/orders/store";
import {
  buildTwoSourceReport,
  competitorAnswers,
  competitorFacts,
  twoSourceObservations,
  twoSourceReportFacts,
  twoSourceSetup,
  writerFactsFromBlock,
  type TwoSourceSetup,
} from "../../src/lib/orders/two-source";
import { pdfInput, reportPdfPages } from "../../src/lib/report-pdf/page-list";

/** The one order this script was written for. */
export const NV_8XAPUF = "NV-8XAPUF";
/** C-01: the first correction is version 2 (the delivered report is 1). */
export const CORRECTION_VERSION = 2;
/** store.ts `saveReport`: the link works 12 months after delivery. */
const LINK_MONTHS = 12;
/** C-04: a list a business may join holds at most 10 names. */
const LIST_CAP = 10;
/** D1 refuses a statement longer than 100,000 bytes. */
const MAX_STATEMENT_BYTES = 99_000;

/* ------------------------------------------------------------------ */
/* The export (step 1).                                                */
/* ------------------------------------------------------------------ */

/**
 * The read-only queries the founder runs (the shape of the report-writer
 * test's `exportQueries`, plus the link columns this script must check, and
 * a check that no correction exists yet). They read no email, payment or
 * link-secret column.
 */
export function exportQueries(orderNumber: string) {
  if (!/^NV-[0-9A-Z]{6}$/.test(orderNumber))
    throw new Error(`Not an order number: ${orderNumber}`);
  const order = `(SELECT id FROM orders WHERE order_number = '${orderNumber}')`;
  return {
    order: `SELECT id, order_number, mode, environment, state, created_at, started_at, completed_at, report_attempts, payment_kind, intake_json, report_json, link_expires_at, link_off FROM orders WHERE order_number = '${orderNumber}'`,
    questions: `SELECT order_id, prompt_id, position, status, attempts, next_attempt_at, last_failure, attempts_json, observation_json, g_status, g_attempts, g_next_attempt_at, g_last_failure, g_empty, g_result_json, c_facts_json FROM order_questions WHERE order_id = ${order} ORDER BY position`,
    corrections: `SELECT order_id, version, created_at FROM report_corrections WHERE order_id = ${order}`,
  };
}

/** The order row the order query exports. `link_expires_at` and `link_off`
 * are absent from an export made without them. */
export type OrderExport = {
  id: string;
  order_number: string;
  mode: string;
  environment?: string;
  state: string;
  completed_at: string | null;
  intake_json: string | null;
  report_json: string | null;
  link_expires_at?: string | null;
  link_off?: number | null;
};

/** The rows of a `wrangler d1 execute --json` answer (the D1 API's shape). */
export function d1Rows(answer: unknown): Record<string, unknown>[] {
  const first = Array.isArray(answer) ? answer[0] : answer;
  const results = (first as { results?: unknown })?.results;
  if (!Array.isArray(results)) throw new Error("Not a D1 query answer.");
  return results as Record<string, unknown>[];
}

/** The order and its question rows from the two exported answers. */
export function exportedOrder(
  orderAnswer: unknown,
  questionsAnswer: unknown,
): { order: OrderExport; rows: OrderQuestionRow[] } {
  const [order] = d1Rows(orderAnswer);
  if (!order) throw new Error("The order export is empty.");
  const rows = d1Rows(questionsAnswer).map(
    (row) =>
      ({
        claim_owner: null,
        claim_until: null,
        ...row,
      }) as OrderQuestionRow,
  );
  return {
    order: order as unknown as OrderExport,
    rows: [...rows].sort((a, b) => a.position - b.position),
  };
}

/* ------------------------------------------------------------------ */
/* Small helpers.                                                      */
/* ------------------------------------------------------------------ */

function parse<T>(json: string | null | undefined): T | null {
  if (!json) return null;
  try {
    return JSON.parse(json) as T;
  } catch {
    return null;
  }
}

/** One changed value: the dotted path, the old and the new value. */
export type Change = { path: string; old: unknown; new: unknown };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Every leaf that differs between two JSON values, with its path. */
export function diffValues(
  path: string,
  a: unknown,
  b: unknown,
  out: Change[] = [],
): Change[] {
  const at = (key: string | number) => (path ? `${path}.${key}` : String(key));
  if (isRecord(a) && isRecord(b)) {
    for (const key of new Set([...Object.keys(a), ...Object.keys(b)]))
      diffValues(at(key), a[key], b[key], out);
  } else if (Array.isArray(a) && Array.isArray(b)) {
    for (let i = 0; i < Math.max(a.length, b.length); i += 1)
      diffValues(at(i), a[i], b[i], out);
  } else if (JSON.stringify(a) !== JSON.stringify(b)) {
    out.push({ path, old: a, new: b });
  }
  return out;
}

/** competitorFacts' key: one business under several spaces or cases. */
const keyOf = (name: string) => name.trim().replace(/\s+/g, " ").toLowerCase();

/** two-source.ts' text key, for N-19's "the AI Overview text names it". */
const textKey = (value: string) =>
  value
    .toLocaleLowerCase("en-US")
    .replace(/[^a-z0-9]+/gi, " ")
    .trim();

/** A message with its numbers blanked: the same rejection with other
 * counts reads the same. */
const shape = (message: string) => message.replace(/\d+/g, "#");

const ordinalOf = (prompts: readonly AuditPrompt[], id: string) =>
  prompts.findIndex((prompt) => prompt.prompt_id === id) + 1;

/* ------------------------------------------------------------------ */
/* Step 2: the recomputation.                                          */
/* ------------------------------------------------------------------ */

type Intake = {
  context: DirectTenAuditContext;
  prompts: AuditPrompt[];
  checks?: unknown;
  question_origins?: unknown;
  question_mode?: unknown;
};

type OrderContext = {
  order: OrderExport;
  context: DirectTenAuditContext;
  prompts: AuditPrompt[];
  rows: OrderQuestionRow[];
  observations: AuditObservation[];
  setup: TwoSourceSetup;
  delivered: AuditReport & { two_source: TwoSourceReport };
};

/** The names as the report was delivered: before Spec 026 Part B every
 * confirmed name decided "named" and the owner's side, and no listing's
 * website decided anything. */
export function deliveredNames(names: BusinessNames): BusinessNames {
  return { confirmed: names.confirmed, matching: names.confirmed, source: "" };
}

/** The confirmed names that read like a search phrase (G-01). */
const searchPhraseNames = (names: BusinessNames) =>
  names.confirmed.filter((name) => !names.matching.includes(name));

type Recomputed = {
  /** The question rows with "named" recomputed (in memory only). */
  rows: OrderQuestionRow[];
  answerNames: Record<string, string[]>;
  content: ReportContent;
  facts: AuditReport["facts"];
  counts: AuditReport["counts"];
  measures: AuditReport["measures"];
  /** The whole block, recomputed with these names. */
  two: TwoSourceReport;
};

/** The writer's and code's report content, as saved. */
function contentOf(report: AuditReport): ReportContent {
  return {
    conclusion: report.conclusion,
    accuracy_status: report.accuracy_status,
    observed_competitors: report.observed_competitors,
    key_findings: report.key_findings,
    priorities: report.priorities,
    details: report.details,
    ...(report.two_source_writing
      ? { two_source_writing: report.two_source_writing }
      : {}),
  };
}

/** C-04 step 2 with the given names: each answer's "named" (R-16, B-01's
 * card rule), the details and their measures, and the two-source block. */
function recompute(ctx: OrderContext, names: BusinessNames): Recomputed {
  const rows = ctx.rows.map((row) => {
    const observation = ctx.observations.find(
      (item) => item.prompt_id === row.prompt_id,
    );
    const facts = parse<ChatGptFacts>(row.c_facts_json);
    const google = parse<GoogleCheck>(row.g_result_json);
    let { c_facts_json, g_result_json } = row;
    if (
      facts &&
      row.status === "done" &&
      observation?.run_status === "completed"
    )
      c_facts_json = JSON.stringify({
        ...facts,
        named: namedOutcome({
          text: observation.raw_answer,
          sources: observation.sources,
          names: answerNames(facts.listings ?? [], names),
          ownSite: names.source,
        }),
      });
    if (google && row.g_status === "done" && google.outcome === "summary")
      g_result_json = JSON.stringify({
        ...google,
        named: namedOutcome({
          text: google.text,
          sources: google.references,
          names: names.matching,
          ownSite: names.source,
        }),
      });
    return { ...row, c_facts_json, g_result_json };
  });
  const byPrompt = Object.fromEntries(
    ctx.prompts.map((prompt) => {
      const row = rows.find((item) => item.prompt_id === prompt.prompt_id);
      return [
        prompt.prompt_id,
        answerNames(
          parse<ChatGptFacts>(row?.c_facts_json)?.listings ?? [],
          names,
        ),
      ];
    }),
  );
  const delivered = contentOf(ctx.delivered);
  const normalized = normalizeReportEvidence(
    delivered,
    ctx.observations,
    ctx.context,
    undefined,
    "direct-ten",
    byPrompt,
  );
  const details = normalized.details.map((detail) => {
    const observation = ctx.observations.find(
      (item) => item.prompt_id === detail.prompt_id,
    )!;
    const saved = delivered.details.find(
      (item) => item.prompt_id === detail.prompt_id,
    )!;
    return {
      ...detail,
      ...deterministicDetailCopy({
        observation,
        brief: ctx.context,
        assessment: {
          prompt_id: saved.prompt_id,
          recommendation: saved.recommendation,
          comparison: saved.comparison,
          information: saved.information,
        },
        language: "id",
        answerNames: byPrompt,
      }),
    };
  });
  const content = {
    ...delivered,
    details,
    observed_competitors: normalized.observed_competitors,
  };
  const built = buildAuditReport(
    content,
    ctx.observations,
    { requested_model: "", returned_model: "", response_id: "" },
    INDONESIAN_AUDIT_REPORT_LABELS,
    undefined,
    "direct-ten",
  );
  return {
    rows,
    answerNames: byPrompt,
    content,
    facts: built.facts,
    counts: built.counts,
    measures: built.measures,
    two: buildTwoSourceReport({
      report: { details },
      rows,
      prompts: ctx.prompts,
      observations: ctx.observations,
      setup: { ...ctx.setup, names },
      orderNumber: ctx.delivered.two_source.order_number,
    }),
  };
}

/** C-04's reproduction guard: every recomputed field, with the
 * search-phrase name used as delivered, against the delivered value. The
 * saved matching names and B-04's version are Part B's own additions. */
function guardDifferences(ctx: OrderContext, again: Recomputed): Change[] {
  const differences: Change[] = [];
  ctx.prompts.forEach((prompt, index) => {
    const saved = ctx.rows.find((row) => row.prompt_id === prompt.prompt_id);
    const redone = again.rows.find((row) => row.prompt_id === prompt.prompt_id);
    diffValues(
      `order_questions.${index + 1}.c_facts_json.named`,
      parse<ChatGptFacts>(saved?.c_facts_json)?.named ?? null,
      parse<ChatGptFacts>(redone?.c_facts_json)?.named ?? null,
      differences,
    );
    diffValues(
      `order_questions.${index + 1}.g_result_json.named`,
      parse<GoogleCheck>(saved?.g_result_json)?.named ?? null,
      parse<GoogleCheck>(redone?.g_result_json)?.named ?? null,
      differences,
    );
  });
  const report = ctx.delivered;
  diffValues("details", report.details, again.content.details, differences);
  diffValues(
    "observed_competitors",
    report.observed_competitors,
    again.content.observed_competitors,
    differences,
  );
  diffValues("facts", report.facts, again.facts, differences);
  diffValues("counts", report.counts, again.counts, differences);
  diffValues("measures", report.measures, again.measures, differences);
  const { version, match_names, ...redone } = again.two;
  const {
    version: deliveredVersion,
    match_names: deliveredMatch,
    ...saved
  } = report.two_source;
  void version;
  void match_names;
  void deliveredVersion;
  void deliveredMatch;
  diffValues("two_source", saved, redone, differences);
  return differences;
}

/** Where a title holding a search-phrase name was seen, and its side. */
export type TitleSide = {
  ordinal: number;
  where: "chatgpt_name" | "chatgpt_card" | "google_listing" | "google_name";
  title: string;
  website: string | null;
  delivered: ListingSide;
  now: ListingSide;
};

/** The corrected block: only what depends on the names changes (C-04 step
 * 2); every other title keeps its delivered side and spelling (Q-5, Q-6). */
function correctedBlock(
  ctx: OrderContext,
  partB: Recomputed,
  names: BusinessNames,
): {
  two: TwoSourceReport;
  sides: TitleSide[];
  joined: { chatgpt: string[]; google: string[] };
  leftOut: { chatgpt: string[]; google: string[] };
} {
  const delivered = ctx.delivered.two_source;
  const before = deliveredNames(names);
  const phrases = searchPhraseNames(names);
  const holds = (title: string) =>
    phrases.length > 0 && holdsName(title, phrases);
  const listed = ctx.rows.flatMap((row) => [
    ...(parse<ChatGptFacts>(row.c_facts_json)?.listings ?? []),
    ...(parse<GoogleCheck>(row.g_result_json)?.listings ?? []),
  ]);
  const sides: TitleSide[] = [];
  const seen = new Set<string>();
  const side = (
    ordinal: number,
    where: TitleSide["where"],
    title: string,
    listing?: BusinessListing,
  ) => {
    if (!holds(title)) return;
    const key = `${ordinal}|${where}|${title}|${listing?.website ?? ""}`;
    if (seen.has(key)) return;
    seen.add(key);
    sides.push({
      ordinal,
      where,
      title,
      website: listing?.website ?? null,
      delivered: listing
        ? listingSide(listing, before)
        : nameSide(title, listed, before),
      now: listing
        ? listingSide(listing, names)
        : nameSide(title, listed, names),
    });
  };

  // Rule 4's titles that become another business, in the order the
  // report's lists are built (two-source.ts `buildTwoSourceReport`).
  const chatgptJoining: string[] = [];
  const googleJoining: string[] = [];
  const googleTexts: string[] = [];
  ctx.prompts.forEach((prompt, index) => {
    const row = ctx.rows.find((item) => item.prompt_id === prompt.prompt_id);
    const observation = ctx.observations.find(
      (item) => item.prompt_id === prompt.prompt_id,
    );
    const facts = parse<ChatGptFacts>(row?.c_facts_json);
    const google = parse<GoogleCheck>(row?.g_result_json);
    const answered =
      row?.status === "done" && observation?.run_status === "completed";
    if (answered && facts) {
      for (const name of facts.businesses) {
        side(index + 1, "chatgpt_name", name);
        if (
          holds(name) &&
          nameSide(name, listed, names) === "other" &&
          !delivered.other_businesses.chatgpt.includes(name) &&
          !chatgptJoining.includes(name)
        )
          chatgptJoining.push(name);
      }
      for (const card of facts.listings ?? [])
        side(index + 1, "chatgpt_card", card.name, card);
    }
    if (row?.g_status === "done" && google?.outcome === "summary") {
      googleTexts.push(` ${textKey(google.text)} `);
      for (const name of google.businesses ?? []) {
        side(index + 1, "google_name", name);
        if (
          holds(name) &&
          nameSide(name, listed, names) === "other" &&
          !delivered.other_businesses.google.includes(name) &&
          !googleJoining.includes(name)
        )
          googleJoining.push(name);
      }
      for (const listing of google.listings ?? [])
        side(index + 1, "google_listing", listing.name, listing);
    }
  });
  // N-19: a ChatGPT name the AI Overview text also names.
  for (const name of chatgptJoining)
    if (
      !delivered.other_businesses.google.includes(name) &&
      !googleJoining.includes(name) &&
      googleTexts.some((text) => text.includes(` ${textKey(name)} `))
    )
      googleJoining.push(name);

  // A title joins the end of its list only while the list holds fewer than
  // ten names, so no delivered name moves or drops out.
  const join = (list: readonly string[], joining: readonly string[]) => {
    const room = Math.max(0, LIST_CAP - list.length);
    return { joined: joining.slice(0, room), leftOut: joining.slice(room) };
  };
  const chatgpt = join(delivered.other_businesses.chatgpt, chatgptJoining);
  const google = join(delivered.other_businesses.google, googleJoining);
  const otherBusinesses = {
    chatgpt: [...delivered.other_businesses.chatgpt, ...chatgpt.joined],
    google: [...delivered.other_businesses.google, ...google.joined],
  };

  // A joining title's row is built as competitorFacts builds every row; the
  // owner's own card count and listing data are recomputed with Part B's
  // rules. Every delivered row is copied.
  const recounted = competitorFacts({
    answers: competitorAnswers({
      rows: partB.rows,
      prompts: ctx.prompts,
      observations: ctx.observations,
    }),
    names: [...otherBusinesses.chatgpt, ...otherBusinesses.google],
    own: names,
  });
  const joinedKeys = new Set(
    [...chatgpt.joined, ...google.joined].map((name) => keyOf(name)),
  );
  const deliveredKeys = new Set(
    (delivered.competitors?.others ?? []).map((fact) => keyOf(fact.name)),
  );
  // Spec 027 A-02 shortens a recounted row's name and keeps its spellings;
  // this correction writes a Spec 026 (v3) block, so a joining row keeps
  // the title as listed, as v3 rows do.
  const newRows = recounted.others.flatMap((fact) => {
    const { spellings, ...row } = fact;
    const title = (spellings ?? [fact.name]).find((name) =>
      joinedKeys.has(keyOf(name)),
    );
    return title && !deliveredKeys.has(keyOf(title))
      ? [{ ...row, name: title }]
      : [];
  });

  const recomputedQuestion = new Map(
    partB.two.questions.map((question) => [question.prompt_id, question]),
  );
  const two: TwoSourceReport = {
    ...delivered,
    // Spec 026's block version: Spec 027 Part A's v4 is not this
    // correction's.
    version: "nuave-two-source-v3",
    questions: delivered.questions.map((question) => {
      const again = recomputedQuestion.get(question.prompt_id)!;
      return {
        ...question,
        chatgpt: {
          ...question.chatgpt,
          named: again.chatgpt.named,
          recommended: again.chatgpt.recommended,
        },
        google: { ...question.google, named: again.google.named },
      };
    }),
    counts: partB.two.counts,
    topics_missing: partB.two.topics_missing,
    other_businesses: otherBusinesses,
    competitors: {
      others: [...(delivered.competitors?.others ?? []), ...newRows],
      own: recounted.own,
    },
    match_names: [...names.matching],
  };
  return {
    two,
    sides,
    joined: { chatgpt: chatgpt.joined, google: google.joined },
    leftOut: { chatgpt: chatgpt.leftOut, google: google.leftOut },
  };
}

/* ------------------------------------------------------------------ */
/* Step 3: the writer's fields and the report's own checks.            */
/* ------------------------------------------------------------------ */

type Facts = TwoSourceReportFacts & { writer: TwoSourceWriterFacts };

type CheckContext = {
  content: ReportContent;
  facts: Facts;
  observations: AuditObservation[];
  questions: ReadonlyMap<string, string>;
  profile: string[];
  promptIds: ReadonlySet<string>;
};

const WRITER_LISTS = [
  "competitor_reasons",
  "takeaways",
  "plan",
  "topic_names",
  "google_readings",
] as const;
type WriterList = (typeof WRITER_LISTS)[number];

const LIST_LABEL: Record<WriterList, string> = {
  competitor_reasons: "Competitor line",
  takeaways: "Takeaway",
  plan: "Plan step",
  topic_names: "Topic name",
  google_readings: "Google reading",
};

/** One writer item: the unit the script lists and the founder replaces. */
export type WriterItem = { path: string; label: string };

/** Every item the report's writer wrote. */
export function writerItems(content: ReportContent): WriterItem[] {
  const writing = content.two_source_writing;
  return [
    { path: "conclusion", label: "Conclusion" },
    { path: "accuracy_status", label: "Accuracy status" },
    ...(writing
      ? [{ path: "two_source_writing.verdict", label: "Verdict" }]
      : []),
    ...content.key_findings.map((_, i) => ({
      path: `key_findings.${i}`,
      label: `Finding ${i + 1}`,
    })),
    ...content.priorities.map((_, i) => ({
      path: `priorities.${i}`,
      label: `Recommendation ${i + 1}`,
    })),
    ...WRITER_LISTS.flatMap((list) =>
      (writing?.[list] ?? []).map((_, i) => ({
        path: `two_source_writing.${list}.${i}`,
        label: `${LIST_LABEL[list]} ${i + 1}`,
      })),
    ),
  ];
}

/** The content with only one writer item kept, so a check's answer is that
 * item's own. */
function isolate(content: ReportContent, path: string): ReportContent {
  const writing = content.two_source_writing;
  const [root, second, third] = path.split(".");
  const emptyWriting = writing && {
    ...writing,
    verdict: "",
    competitor_reasons: [],
    takeaways: [],
    plan: [],
    topic_names: [],
    google_readings: [],
  };
  const base: ReportContent = {
    ...content,
    conclusion: "",
    key_findings: [],
    priorities: [],
    ...(emptyWriting ? { two_source_writing: emptyWriting } : {}),
  };
  if (root === "conclusion") return { ...base, conclusion: content.conclusion };
  if (root === "key_findings")
    return { ...base, key_findings: [content.key_findings[Number(second)]!] };
  if (root === "priorities")
    return { ...base, priorities: [content.priorities[Number(second)]!] };
  if (root === "two_source_writing" && writing && emptyWriting) {
    if (second === "verdict")
      return {
        ...base,
        two_source_writing: { ...emptyWriting, verdict: writing.verdict },
      };
    const list = second as WriterList;
    return {
      ...base,
      two_source_writing: {
        ...emptyWriting,
        [list]: [writing[list][Number(third)]],
      },
    };
  }
  return base;
}

/** What the report's own checks say about one item: the source and count
 * check (`twoSourceWritingViolations`), the quote check, Part B's own field
 * rules, a headline's confirmation, and the questions it cites. */
function itemProblems(path: string, ctx: CheckContext): string[] {
  const isolated = isolate(ctx.content, path);
  const problems = [
    ...twoSourceWritingViolations(isolated, ctx.facts),
    ...quoteViolations(
      isolated,
      ctx.facts,
      ctx.observations,
      ctx.questions,
      ctx.profile,
    ),
    ...partBWritingViolations(isolated).filter(
      (message) =>
        path === "two_source_writing.verdict" ||
        message !== "The verdict is empty.",
    ),
  ];
  const [root, second, third] = path.split(".");
  const cited = (ids: readonly string[], label: string) => {
    if (!ids.length) problems.push(`${label} cites no question.`);
    for (const id of ids)
      if (!ctx.promptIds.has(id))
        problems.push(`${label} cites an unknown question: ${id}.`);
  };
  if (root === "key_findings") {
    const finding = ctx.content.key_findings[Number(second)]!;
    cited(finding.evidence_prompt_ids, "The finding");
    const headline = finding.headline;
    if (headline) {
      if (
        !headline.number.trim() ||
        headline.number.length > HEADLINE_NUMBER_MAX ||
        !headline.caption.trim() ||
        headline.caption.length > HEADLINE_CAPTION_MAX
      )
        problems.push("The headline is empty or too long.");
      if (!captionFitsBasis(headline))
        problems.push(
          `The headline caption does not say what its basis (${headline.basis}) counts.`,
        );
      if (
        !headlineConfirmed(
          headline,
          finding.evidence_prompt_ids,
          ctx.content,
          ctx.facts,
          ctx.observations,
        )
      )
        problems.push(
          `The headline "${headline.number}" (${headline.basis}) is not what the facts count.`,
        );
    }
  }
  if (root === "priorities")
    cited(
      ctx.content.priorities[Number(second)]!.evidence_prompt_ids,
      "The recommendation",
    );
  const writing = ctx.content.two_source_writing;
  if (root === "two_source_writing" && writing) {
    if (second === "competitor_reasons") {
      const reason = writing.competitor_reasons[Number(third)]!;
      if (
        !ctx.facts.writer.businesses.some(
          (name) => keyOf(name) === keyOf(reason.name),
        )
      )
        problems.push(
          `The line names "${reason.name}", which is not one of the other businesses the answers name.`,
        );
    }
    if (second === "google_readings") {
      const reading = writing.google_readings[Number(third)]!;
      if (
        !ctx.facts.google.some(
          (item) =>
            item.prompt_id === reading.prompt_id &&
            item.business_named === true,
        )
      )
        problems.push(
          `The reading is for an AI Overview that does not name the business (${reading.prompt_id}).`,
        );
    }
  }
  return [...new Set(problems)];
}

/** validateReportContent's messages that name a writer item. */
function itemOfReportError(message: string, content: ReportContent) {
  if (/^Accuracy status /.test(message)) return "accuracy_status";
  if (/^Conclusion claims /.test(message)) return "conclusion";
  if (/^Verdict claims /.test(message)) return "two_source_writing.verdict";
  const finding =
    /^Finding (\d+) (?:title|explanation|headline caption) claims /.exec(
      message,
    );
  if (finding) return `key_findings.${Number(finding[1]) - 1}`;
  const priority =
    /^Priority (\d+) (?:action|reason|basis|completion check|caveat) claims /.exec(
      message,
    );
  if (priority) return `priorities.${Number(priority[1]) - 1}`;
  const tied = /^Priority (\d+) is not tied to an observed gap\./.exec(message);
  if (tied) {
    const index = content.priorities.findIndex(
      (item) => item.order === Number(tied[1]),
    );
    if (index >= 0) return `priorities.${index}`;
  }
  const listed: [RegExp, WriterList][] = [
    [/^Reason (\d+) claims /, "competitor_reasons"],
    [/^Takeaway (\d+) (?:title|text) claims /, "takeaways"],
    [/^Plan step (\d+) (?:title|text) claims /, "plan"],
    [/^Topic name (\d+) claims /, "topic_names"],
  ];
  for (const [pattern, list] of listed) {
    const match = pattern.exec(message);
    if (match) return `two_source_writing.${list}.${Number(match[1]) - 1}`;
  }
  return null;
}

/** Numbers 0 to 10 as the writer may spell them. */
const NUMBER_WORDS = [
  "nol",
  "satu",
  "dua",
  "tiga",
  "empat",
  "lima",
  "enam",
  "tujuh",
  "delapan",
  "sembilan",
  "sepuluh",
];
const numberPattern = (n: number) =>
  NUMBER_WORDS[n] ? `(?:${n}|${NUMBER_WORDS[n]})` : String(n);

/** A delivered count the correction changed, as the writer may have
 * written it ("1 dari 10", "satu dari sepuluh"). */
function changedCounts(
  before: TwoSourceReport["counts"],
  after: TwoSourceReport["counts"],
): { text: string; pattern: RegExp }[] {
  const out: { text: string; pattern: RegExp }[] = [];
  const add = (x: number, y: number) => {
    if (out.some((item) => item.text === `${x} dari ${y}`)) return;
    out.push({
      text: `${x} dari ${y}`,
      pattern: new RegExp(
        `(?<![\\p{L}\\p{N}])${numberPattern(x)}\\s+dari\\s+${numberPattern(y)}(?![\\p{L}\\p{N}])`,
        "iu",
      ),
    });
  };
  if (before.chatgpt.named !== after.chatgpt.named)
    add(before.chatgpt.named, before.chatgpt.completed);
  if (before.chatgpt.recommended !== after.chatgpt.recommended)
    add(before.chatgpt.recommended, before.chatgpt.completed);
  if (before.google.named !== after.google.named)
    add(before.google.named, before.google.summaries);
  return out;
}

/** Every text of one item. */
function itemTexts(content: ReportContent, path: string): string[] {
  const value = valueAt(content, path);
  const texts: string[] = [];
  const walk = (node: unknown) => {
    if (typeof node === "string") texts.push(node);
    else if (Array.isArray(node)) node.forEach(walk);
    else if (isRecord(node)) Object.values(node).forEach(walk);
  };
  walk(value);
  return texts;
}

/** The questions an item cites. */
function itemIds(content: ReportContent, path: string): string[] {
  const value = valueAt(content, path);
  if (!isRecord(value)) return [];
  if (Array.isArray(value.evidence_prompt_ids))
    return value.evidence_prompt_ids as string[];
  return typeof value.prompt_id === "string" ? [value.prompt_id] : [];
}

/** The value at a dotted path. */
function valueAt(root: unknown, path: string): unknown {
  return path
    .split(".")
    .reduce<unknown>(
      (node, key) =>
        Array.isArray(node)
          ? node[Number(key)]
          : isRecord(node)
            ? node[key]
            : undefined,
      root,
    );
}

/** An item listed for replacement, and why. */
export type ListedItem = WriterItem & { reasons: string[] };

/* ------------------------------------------------------------------ */
/* Step 4: the founder's replacements.                                 */
/* ------------------------------------------------------------------ */

/** The file the founder approves with the correction's decision. */
export type ReplacementFile = {
  order_number: string;
  replacements: Record<string, unknown>;
};

/** The writer fields a replacement may set. */
const REPLACEABLE =
  /^(?:conclusion|accuracy_status|two_source_writing\.verdict|key_findings\.\d+(?:\.(?:title|explanation|evidence_prompt_ids|headline))?|priorities\.\d+(?:\.(?:action|why|evidence_prompt_ids))?|two_source_writing\.(?:competitor_reasons|takeaways|plan|topic_names|google_readings)(?:\.\d+(?:\.(?:reason|title|text|topic|recommended))?)?)$/;

/** Whether a replacement at `path` covers an item: the item itself, a field
 * inside it, or a whole list that holds it. */
const covers = (path: string, item: string) =>
  path === item || path.startsWith(`${item}.`) || item.startsWith(`${path}.`);

const kind = (value: unknown) =>
  value === null ? "null" : Array.isArray(value) ? "array" : typeof value;

/** Applies the replacements to a copy of the content; problems are the
 * reasons a replacement cannot be applied, `paths` the ones applied. */
function applyReplacements(
  content: ReportContent,
  replacements: Record<string, unknown>,
): { content: ReportContent; problems: string[]; paths: string[] } {
  const next = structuredClone(content) as ReportContent;
  const problems: string[] = [];
  const paths: string[] = [];
  for (const [path, value] of Object.entries(replacements)) {
    if (!REPLACEABLE.test(path)) {
      problems.push(`${path}: not a writer field a replacement may set.`);
      continue;
    }
    const parts = path.split(".");
    const last = parts.at(-1)!;
    const parent = valueAt(next, parts.slice(0, -1).join("."));
    const old =
      parts.length === 1 ? valueAt(next, path) : valueAt(parent, last);
    const optionalHeadline = last === "headline";
    if (parts.length > 1 && parent === undefined) {
      problems.push(`${path}: the report has no such field.`);
      continue;
    }
    if (old === undefined && !optionalHeadline) {
      problems.push(`${path}: the report has no such field.`);
      continue;
    }
    if (
      !(optionalHeadline && (value === null || kind(value) === "object")) &&
      kind(value) !== kind(old)
    ) {
      problems.push(
        `${path}: the replacement is a ${kind(value)}; the field is a ${kind(old)}.`,
      );
      continue;
    }
    if (isRecord(old) && isRecord(value)) {
      const extra = Object.keys(value).filter(
        (key) => !(key in old) && key !== "headline",
      );
      if (extra.length) {
        problems.push(`${path}: unknown keys ${extra.join(", ")}.`);
        continue;
      }
    }
    paths.push(path);
    if (parts.length === 1) {
      (next as Record<string, unknown>)[path] = value;
    } else if (Array.isArray(parent)) {
      parent[Number(last)] = value;
    } else if (isRecord(parent)) {
      if (value === null) delete parent[last];
      else parent[last] = value;
    }
  }
  return { content: next, problems, paths };
}

const EMAIL = /[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[a-z]{2,}/i;

/* ------------------------------------------------------------------ */
/* The plan.                                                           */
/* ------------------------------------------------------------------ */

export type CorrectionInput = {
  order: OrderExport;
  rows: OrderQuestionRow[];
  now: Date;
  /** The order this run may correct (`NV_8XAPUF` from the command line). */
  expectedOrderNumber: string;
  /** Dry run only: an export without the link columns; the link period is
   * taken as `completed_at` plus 12 months, as store.ts sets it. */
  deriveLinkPeriod?: boolean;
  replacements?: ReplacementFile | null;
};

/** An answer whose "named" outcome the correction changes. */
export type ChangedAnswer = {
  ordinal: number;
  prompt_id: string;
  source: "ChatGPT" | "Google";
  old: string | null;
  new: string | null;
};

export type CorrectionPlan =
  | { status: "refused"; reasons: string[]; notes: string[] }
  | {
      status: "guard_failed";
      differences: Change[];
      notes: string[];
    }
  | {
      /** `ready`: the INSERT may run; `blocked`: the reasons say why not. */
      status: "ready" | "blocked";
      blocked: string[];
      notes: string[];
      orderId: string;
      orderNumber: string;
      completedAt: string;
      linkEnds: string;
      names: {
        confirmed: string[];
        matching: string[];
        searchPhrase: string[];
      };
      changedAnswers: ChangedAnswer[];
      sides: TitleSide[];
      joined: { chatgpt: string[]; google: string[] };
      leftOut: { chatgpt: string[]; google: string[] };
      listSizes: { chatgpt: number; google: number };
      googleFlags: { ordinal: number; prompt_id: string }[];
      listed: ListedItem[];
      preexisting: ListedItem[];
      replaced: string[];
      changes: Change[];
      report: AuditReport;
      reportJson: string;
    };

/** Step 1: whether the order may be corrected at all. */
function refusals(input: CorrectionInput): {
  reasons: string[];
  notes: string[];
  linkEnds: string | null;
} {
  const { order, rows, now } = input;
  const reasons: string[] = [];
  const notes: string[] = [];
  if (order.order_number !== input.expectedOrderNumber)
    reasons.push(
      `This script was written for ${input.expectedOrderNumber} only; the export is ${order.order_number}. A second correction first gets a reviewed change.`,
    );
  if (!isOrderId(order.id)) reasons.push("The export has no valid order ID.");
  const delivered =
    order.state === "delivered" &&
    Boolean(order.report_json) &&
    Boolean(order.completed_at);
  if (!delivered)
    reasons.push(
      `The order is not delivered (state ${order.state}${order.report_json ? "" : ", no saved report"}). Only a delivered report is corrected.`,
    );
  let linkEnds = order.link_expires_at ?? null;
  if (order.link_expires_at === undefined && input.deriveLinkPeriod) {
    if (order.completed_at && Number.isFinite(Date.parse(order.completed_at))) {
      const ends = new Date(order.completed_at);
      ends.setUTCMonth(ends.getUTCMonth() + LINK_MONTHS);
      linkEnds = ends.toISOString();
      notes.push(
        `The export has no link_expires_at: for this dry run the link period is completed_at plus ${LINK_MONTHS} months (${linkEnds}), as store.ts sets it. A write needs the exported column.`,
      );
    }
  }
  if (!linkEnds)
    reasons.push(
      "The export has no link_expires_at: export the order with the README's order query.",
    );
  else if (!(Date.parse(linkEnds) > now.getTime()))
    reasons.push(
      `The link period ended on ${linkEnds} (12 months after delivery). A report past it is not corrected.`,
    );
  if (order.link_off === undefined || order.link_off === null) {
    if (input.deriveLinkPeriod && order.link_off === undefined)
      notes.push(
        "The export has no link_off: this dry run cannot tell whether the founder switched the link off. A write needs the exported column.",
      );
    else
      reasons.push(
        "The export has no link_off: export the order with the README's order query.",
      );
  } else if (order.link_off !== 0)
    reasons.push(
      "The link is switched off, so no reader would see the corrected version. Nothing is corrected while it is off.",
    );
  if (rows.length !== 10 || rows.some((row) => row.order_id !== order.id))
    reasons.push("The questions export must hold the order's ten rows.");
  return { reasons, notes, linkEnds };
}

/** Steps 1 to 5: what the correction would write, and why it may or may
 * not. Pure: no network, no database, no clock but `input.now`. */
export function planCorrection(input: CorrectionInput): CorrectionPlan {
  const { reasons, notes, linkEnds } = refusals(input);
  const intake = parse<Intake>(input.order.intake_json);
  const report = parse<AuditReport>(input.order.report_json);
  const setup = intake ? twoSourceSetup(intake) : null;
  if (!intake || !Array.isArray(intake.prompts) || intake.prompts.length !== 10)
    reasons.push("The order's intake cannot be read.");
  else if (!setup)
    reasons.push(
      "The order did not ask ChatGPT and Google (approved before Spec 018); this correction is for a two-source report.",
    );
  if (input.order.report_json && !report)
    reasons.push("The order's saved report cannot be read.");
  if (report && (!report.two_source || !report.two_source.competitors))
    reasons.push(
      "The saved report has no two-source block with its business rows (saved before Spec 021 Part C).",
    );
  if (report?.two_source?.match_names)
    reasons.push(
      "The saved report was made with Part B's names already (it has match_names); there is nothing to correct.",
    );
  if (
    input.rows.some(
      (row) =>
        !["done", "exhausted"].includes(row.status) ||
        !["done", "exhausted"].includes(row.g_status ?? ""),
    )
  )
    reasons.push("Every question's checks must be final.");
  if (reasons.length || !intake || !setup || !report || !linkEnds)
    return { status: "refused", reasons, notes };

  const delivered = report as AuditReport & { two_source: TwoSourceReport };
  const observations = twoSourceObservations({
    rows: input.rows,
    prompts: intake.prompts,
    synthetic: input.order.mode === "synthetic",
    now: new Date(input.order.completed_at!),
  });
  const ctx: OrderContext = {
    order: input.order,
    context: intake.context,
    prompts: intake.prompts,
    rows: input.rows,
    observations,
    setup,
    delivered,
  };
  const names = businessNames(intake.context);
  const before = deliveredNames(names);

  // The reproduction guard comes first: with the search-phrase name used as
  // delivered, the recomputation must give the delivered values.
  const asDelivered = recompute(ctx, before);
  const differences = guardDifferences(ctx, asDelivered);
  if (differences.length) return { status: "guard_failed", differences, notes };

  const partB = recompute(ctx, names);
  const block = correctedBlock(ctx, partB, names);
  const changedDetails = new Map(
    partB.content.details.map((detail) => [detail.prompt_id, detail]),
  );
  const correctedContent: ReportContent = {
    ...contentOf(delivered),
    details: delivered.details.map((detail) => {
      const again = changedDetails.get(detail.prompt_id)!;
      return {
        ...detail,
        appearance: again.appearance,
        recommendation: again.recommendation,
        comparison: again.comparison,
        information: again.information,
        finding: again.finding,
        evidence_note: again.evidence_note,
      };
    }),
    observed_competitors: partB.content.observed_competitors,
  };

  // Which answers changed.
  const changedAnswers: ChangedAnswer[] = [];
  delivered.two_source.questions.forEach((question, index) => {
    const again = block.two.questions[index]!;
    if (question.chatgpt.named !== again.chatgpt.named)
      changedAnswers.push({
        ordinal: question.ordinal,
        prompt_id: question.prompt_id,
        source: "ChatGPT",
        old: question.chatgpt.named,
        new: again.chatgpt.named,
      });
    if (question.google.named !== again.google.named)
      changedAnswers.push({
        ordinal: question.ordinal,
        prompt_id: question.prompt_id,
        source: "Google",
        old: question.google.named,
        new: again.google.named,
      });
  });
  const changedIds = new Set([
    ...changedAnswers.map((item) => item.prompt_id),
    ...delivered.details
      .filter(
        (detail) =>
          changedDetails.get(detail.prompt_id)!.appearance !==
          detail.appearance,
      )
      .map((detail) => detail.prompt_id),
  ]);
  const changedGoogleIds = new Set(
    changedAnswers
      .filter((item) => item.source === "Google")
      .map((item) => item.prompt_id),
  );

  // A Google business dropped when the check ran was never saved: each
  // summary whose text holds a search-phrase name is for the founder to
  // judge.
  const phrases = searchPhraseNames(names);
  const googleFlags = delivered.two_source.questions
    .filter(
      (question) =>
        question.google.outcome === "summary" &&
        phrases.length > 0 &&
        holdsName(question.google.text, phrases),
    )
    .map((question) => ({
      ordinal: question.ordinal,
      prompt_id: question.prompt_id,
    }));

  // Step 3: the report's own checks, with the delivered facts and with the
  // corrected ones.
  const questions = new Map(
    intake.prompts.map((prompt) => [prompt.prompt_id, prompt.question]),
  );
  const profile = profileNames(intake.context);
  const promptIds = new Set(intake.prompts.map((prompt) => prompt.prompt_id));
  const factsFor = (
    rows: OrderQuestionRow[],
    which: BusinessNames,
    two: TwoSourceReport,
  ): Facts => ({
    ...twoSourceReportFacts({
      rows,
      prompts: intake.prompts,
      subject: setup.subject,
      names: which,
    }),
    writer: writerFactsFromBlock(two),
  });
  const deliveredFacts = factsFor(input.rows, before, delivered.two_source);
  const correctedFacts = factsFor(partB.rows, names, block.two);
  const deliveredCtx: CheckContext = {
    content: contentOf(delivered),
    facts: deliveredFacts,
    observations,
    questions,
    profile,
    promptIds,
  };
  const correctedCtx: CheckContext = {
    ...deliveredCtx,
    content: correctedContent,
    facts: correctedFacts,
  };
  const reportErrors = (
    content: ReportContent,
    byPrompt: typeof partB.answerNames,
  ) =>
    validateReportContent(
      content,
      observations,
      intake.context,
      undefined,
      "direct-ten",
      byPrompt,
    );
  const baselineErrors = reportErrors(
    contentOf(delivered),
    asDelivered.answerNames,
  );
  const baselineShapes = new Set(baselineErrors.map(shape));
  const counts = changedCounts(delivered.two_source.counts, block.two.counts);

  const listed: ListedItem[] = [];
  const preexisting: ListedItem[] = [];
  const items = writerItems(correctedContent);
  for (const item of items) {
    const reasonsFor: string[] = [];
    const was = itemProblems(item.path, deliveredCtx);
    const now = itemProblems(item.path, correctedCtx);
    const wasShapes = new Set(was.map(shape));
    for (const problem of now)
      if (!wasShapes.has(shape(problem)))
        reasonsFor.push(`The checks now reject it: ${problem}`);
    const cites = itemIds(correctedContent, item.path).filter((id) =>
      item.path.startsWith("two_source_writing.google_readings")
        ? changedGoogleIds.has(id)
        : changedIds.has(id),
    );
    if (cites.length)
      reasonsFor.push(
        `It cites a changed answer: ${cites
          .map((id) => `P${ordinalOf(intake.prompts, id)}`)
          .join(", ")}.`,
      );
    const stated = counts.filter((count) =>
      itemTexts(correctedContent, item.path).some((text) =>
        count.pattern.test(text),
      ),
    );
    if (stated.length)
      reasonsFor.push(
        `It states a delivered count the correction changed: ${stated
          .map((count) => `"${count.text}"`)
          .join(", ")}.`,
      );
    if (reasonsFor.length) listed.push({ ...item, reasons: reasonsFor });
    else if (was.length)
      preexisting.push({
        ...item,
        reasons: was.map(
          (problem) => `Rejected with the delivered facts too: ${problem}`,
        ),
      });
  }
  // validateReportContent reads the whole report: a new error names a
  // writer item, or is the recomputation's own (which blocks the write).
  const reportLevel: string[] = [];
  for (const error of reportErrors(correctedContent, partB.answerNames)) {
    if (baselineShapes.has(shape(error))) continue;
    const path = itemOfReportError(error, correctedContent);
    const item = path && items.find((entry) => entry.path === path);
    if (!item) {
      reportLevel.push(error);
      continue;
    }
    const existing = listed.find((entry) => entry.path === path);
    const reason = `The checks now reject it: ${error}`;
    if (existing) existing.reasons.push(reason);
    else listed.push({ ...item, reasons: [reason] });
  }
  listed.sort(
    (a, b) =>
      items.findIndex((item) => item.path === a.path) -
      items.findIndex((item) => item.path === b.path),
  );

  // Step 4: the founder's replacements. Each must pass the same checks, or
  // nothing is written.
  const blocked: string[] = [];
  let finalContent = correctedContent;
  let replaced: string[] = [];
  const file = input.replacements;
  if (file) {
    if (file.order_number !== input.order.order_number)
      blocked.push(
        `The replacements file is for ${file.order_number}, not ${input.order.order_number}.`,
      );
    const applied = applyReplacements(
      correctedContent,
      file.replacements ?? {},
    );
    blocked.push(...applied.problems);
    finalContent = applied.content;
    replaced = applied.paths;
    const finalCtx: CheckContext = { ...correctedCtx, content: finalContent };
    for (const { path } of writerItems(finalContent)) {
      if (!replaced.some((raw) => covers(raw, path))) continue;
      for (const problem of itemProblems(path, finalCtx))
        blocked.push(`The replacement for ${path} fails a check: ${problem}`);
      for (const text of itemTexts(finalContent, path)) {
        if (EMAIL.test(text) || containsPhoneNumber(text))
          blocked.push(
            `The replacement for ${path} holds an email address or a phone number.`,
          );
        for (const count of counts)
          if (count.pattern.test(text))
            blocked.push(
              `The replacement for ${path} still states "${count.text}".`,
            );
      }
    }
    for (const error of reportErrors(finalContent, partB.answerNames))
      if (!baselineShapes.has(shape(error)))
        blocked.push(
          `The report's checks reject the replaced report: ${error}`,
        );
  }
  const missing = listed.filter(
    (item) => !replaced.some((path) => covers(path, item.path)),
  );
  if (missing.length)
    blocked.push(
      file
        ? `No replacement for ${missing.map((item) => item.path).join(", ")}.`
        : `No replacements file: ${missing.length} listed field${missing.length === 1 ? "" : "s"} need${missing.length === 1 ? "s" : ""} a replacement the founder approves.`,
    );
  for (const error of reportLevel)
    blocked.push(`The recomputed report fails its checks: ${error}`);

  const corrected: AuditReport = {
    ...delivered,
    conclusion: finalContent.conclusion,
    accuracy_status: finalContent.accuracy_status,
    observed_competitors: finalContent.observed_competitors,
    key_findings: finalContent.key_findings,
    priorities: finalContent.priorities,
    details: finalContent.details,
    ...(finalContent.two_source_writing
      ? { two_source_writing: finalContent.two_source_writing }
      : {}),
    facts: partB.facts,
    counts: partB.counts,
    measures: partB.measures,
    two_source: block.two,
  };
  // Every writer item the founder did not replace is the delivered one.
  for (const item of writerItems(contentOf(delivered)))
    if (
      !replaced.some((path) => covers(path, item.path)) &&
      JSON.stringify(valueAt(corrected, item.path)) !==
        JSON.stringify(valueAt(delivered, item.path))
    )
      blocked.push(`${item.path} changed without a replacement.`);
  // The page's own checks: the web report and the PDF can show it.
  if (!reportContentSchema.safeParse(contentOf(corrected)).success)
    blocked.push("The corrected report fails the saved report's schema.");
  const presentation = buildReportPresentation(corrected, observations);
  if (presentation.status !== "ready")
    blocked.push(
      `The web report would not show the corrected report (${presentation.status === "unavailable" ? presentation.reason : presentation.status}).`,
    );
  else
    try {
      reportPdfPages(
        pdfInput({
          report: corrected,
          context: intake.context,
          prompts: intake.prompts,
          originals: [],
          observations,
          synthetic: input.order.mode === "synthetic",
        }),
      );
    } catch {
      blocked.push(
        "The PDF's page list cannot be made from the corrected report.",
      );
    }

  return {
    status: blocked.length ? "blocked" : "ready",
    blocked,
    notes,
    orderId: input.order.id,
    orderNumber: input.order.order_number,
    completedAt: input.order.completed_at!,
    linkEnds,
    names: {
      confirmed: names.confirmed,
      matching: names.matching,
      searchPhrase: phrases,
    },
    changedAnswers,
    sides: block.sides,
    joined: block.joined,
    leftOut: block.leftOut,
    listSizes: {
      chatgpt: delivered.two_source.other_businesses.chatgpt.length,
      google: delivered.two_source.other_businesses.google.length,
    },
    googleFlags,
    listed,
    preexisting,
    replaced,
    changes: diffValues("", delivered, corrected),
    report: corrected,
    reportJson: JSON.stringify(corrected),
  };
}

/* ------------------------------------------------------------------ */
/* Step 5: the printout.                                               */
/* ------------------------------------------------------------------ */

const show = (value: unknown) =>
  value === undefined ? "(none)" : JSON.stringify(value);

/** The plan as the founder reads it: every changed field, old and new. */
export function formatPlan(plan: CorrectionPlan): string {
  const lines: string[] = [];
  const out = (line = "") => lines.push(line);
  out(`Spec 026 C-04: the one-time correction of ${NV_8XAPUF}.`);
  out("No provider is asked, no page is read, no model is called.");
  for (const note of plan.notes) out(`Note: ${note}`);
  out();
  if (plan.status === "refused") {
    out("Step 1. Refused. Nothing is recomputed or written:");
    for (const reason of plan.reasons) out(`  - ${reason}`);
    return lines.join("\n");
  }
  if (plan.status === "guard_failed") {
    out(
      "Step 2. Reproduction guard FAILED: recomputing with the search-phrase name used as delivered does not give the delivered values. The matching code has changed since delivery; the next step is a reviewed fix to this script. Nothing is written.",
    );
    out(`Differences (${plan.differences.length}):`);
    for (const difference of plan.differences) {
      out(`  ${difference.path}`);
      out(`    delivered:   ${show(difference.old)}`);
      out(`    recomputed:  ${show(difference.new)}`);
    }
    return lines.join("\n");
  }
  out(
    `Step 1. Order ${plan.orderNumber}: delivered ${plan.completedAt}; link period until ${plan.linkEnds}.`,
  );
  out();
  out("Step 2. Names (Spec 026 B-01, G-01):");
  out(`  Confirmed: ${show(plan.names.confirmed)}`);
  out(`  Matching:  ${show(plan.names.matching)}`);
  out(`  Search phrase: ${show(plan.names.searchPhrase)}`);
  out(
    "  Reproduction guard: passed. With the search-phrase name used as delivered, every recomputed field equals the delivered value.",
  );
  out(`  Answers that change (${plan.changedAnswers.length}):`);
  for (const item of plan.changedAnswers)
    out(`    P${item.ordinal} ${item.source}: ${item.old} -> ${item.new}`);
  out(`  Titles holding a search-phrase name (${plan.sides.length}):`);
  for (const item of plan.sides)
    out(
      `    P${item.ordinal} ${item.where} ${show(item.title)}${item.website ? ` (${item.website})` : ""}: delivered ${item.delivered}, now ${item.now}`,
    );
  for (const source of ["chatgpt", "google"] as const) {
    const size = plan.listSizes[source];
    out(
      `  ${source === "chatgpt" ? "ChatGPT" : "Google"} list of other businesses: ${size} delivered name${size === 1 ? "" : "s"}; joins at the end: ${show(plan.joined[source])}; left out because the list holds 10 names: ${show(plan.leftOut[source])}`,
    );
  }
  out(
    `  Google summaries whose text holds a search-phrase name (a business dropped when the check ran was never saved; judge by hand): ${
      plan.googleFlags.length
        ? plan.googleFlags.map((flag) => `P${flag.ordinal}`).join(", ")
        : "none"
    }`,
  );
  out();
  out(`Step 3. Writer fields that need a replacement (${plan.listed.length}):`);
  for (const item of plan.listed) {
    out(`  ${item.path} (${item.label})`);
    for (const reason of item.reasons) out(`    - ${reason}`);
  }
  out(
    `  Rejected with the delivered facts too, so not caused by this correction (kept as delivered unless the founder adds them) (${plan.preexisting.length}):`,
  );
  for (const item of plan.preexisting) {
    out(`  ${item.path} (${item.label})`);
    for (const reason of item.reasons) out(`    - ${reason}`);
  }
  out();
  out(
    `Step 4. Replacements applied: ${plan.replaced.length ? plan.replaced.join(", ") : "none"}.`,
  );
  out();
  out(`Step 5. Every changed field, old and new (${plan.changes.length}):`);
  for (const change of plan.changes) {
    out(`  ${change.path}`);
    out(`    old: ${show(change.old)}`);
    out(`    new: ${show(change.new)}`);
  }
  out();
  if (plan.status === "ready")
    out(
      "Step 6. Ready: every replacement passes the checks. The version is written only with --write, the author, the reason and the explanation, after the founder's decision approves this printout.",
    );
  else {
    out("Step 6. The write would be refused:");
    for (const reason of plan.blocked) out(`  - ${reason}`);
  }
  return lines.join("\n");
}

/* ------------------------------------------------------------------ */
/* Step 6: the write.                                                  */
/* ------------------------------------------------------------------ */

/** A SQLite text literal. */
function sqlText(value: string): string {
  if (/\u0000/.test(value)) throw new Error("A text holds a NUL character.");
  return `'${value.replace(/'/g, "''")}'`;
}

const ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/;

/**
 * C-01, C-04 step 6: the one INSERT. It adds version 2 only while the order
 * is still delivered with the same saved report (its completion time and
 * length), its link is on and in its period, and no correction exists yet.
 * The texts pass the shared checks (40 words and 280 characters for the
 * explanation, no contact data) or nothing is built.
 */
export function correctionInsertSql(input: {
  orderId: string;
  completedAt: string;
  deliveredReportJson: string;
  reportJson: string;
  reason: string;
  author: string;
  explanation: string;
  now: Date;
}): string {
  const problems = correctionTextProblems(input);
  if (problems.length) throw new Error(problems.join(" "));
  if (!isOrderId(input.orderId)) throw new Error("Not an order ID.");
  if (!ISO_TIME.test(input.completedAt))
    throw new Error("The completion time is not an ISO time.");
  JSON.parse(input.reportJson);
  const now = input.now.toISOString();
  const sql = `INSERT INTO report_corrections
  (order_id, version, report_json, reason, author, explanation, created_at)
SELECT id, ${CORRECTION_VERSION}, ${sqlText(input.reportJson)}, ${sqlText(input.reason.trim())}, ${sqlText(input.author.trim())}, ${sqlText(input.explanation.trim())}, '${now}'
FROM orders
WHERE id = '${input.orderId}' AND state = 'delivered'
  AND report_json IS NOT NULL
  AND completed_at = '${input.completedAt}'
  AND length(report_json) = ${[...input.deliveredReportJson].length}
  AND link_off = 0 AND link_expires_at > '${now}'
  AND NOT EXISTS (SELECT 1 FROM report_corrections WHERE order_id = '${input.orderId}')
RETURNING order_id, version, length(report_json) AS stored_length`;
  if (new TextEncoder().encode(sql).length > MAX_STATEMENT_BYTES)
    throw new Error(
      "The INSERT is longer than one D1 statement allows; this needs a reviewed change.",
    );
  return sql;
}

/* ------------------------------------------------------------------ */
/* The command line (run.mjs is a thin wrapper).                      */
/* ------------------------------------------------------------------ */

export const USAGE = `Usage (dry run):
  node scripts/nv-8xapuf-correction/run.mjs --order <order.json> --questions <questions.json> [--replacements <file.json>] [--derive-link-period]
Write (after the founder's decision; never in a test run):
  ... --replacements <file.json> --write --remote|--local --author <name> --reason <text> --explanation <text>`;

export type CorrectionDeps = {
  readText: (path: string) => string;
  out: (text: string) => void;
  now: () => Date;
  /** Runs one SQL statement on the chosen database and returns its rows.
   * Called only by a write. */
  execute: (sql: string, target: "remote" | "local") => Promise<unknown[]>;
};

/** Returns the exit code: 0 done, 1 refused or blocked, 2 bad usage. */
export async function runCorrection(
  args: readonly string[],
  deps: CorrectionDeps,
): Promise<number> {
  const valued = new Set([
    "--order",
    "--questions",
    "--replacements",
    "--author",
    "--reason",
    "--explanation",
  ]);
  const flags = new Set([
    "--write",
    "--remote",
    "--local",
    "--derive-link-period",
  ]);
  const values = new Map<string, string>();
  const set = new Set<string>();
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i]!;
    if (valued.has(arg) && args[i + 1] !== undefined && !values.has(arg)) {
      values.set(arg, args[i + 1]!);
      i += 1;
    } else if (flags.has(arg) && !set.has(arg)) set.add(arg);
    else {
      deps.out(USAGE);
      return 2;
    }
  }
  const write = set.has("--write");
  const target = set.has("--remote")
    ? "remote"
    : set.has("--local")
      ? "local"
      : null;
  if (
    !values.has("--order") ||
    !values.has("--questions") ||
    (set.has("--remote") && set.has("--local")) ||
    (!write &&
      (target !== null ||
        values.has("--author") ||
        values.has("--reason") ||
        values.has("--explanation")))
  ) {
    deps.out(USAGE);
    return 2;
  }
  if (
    write &&
    (target === null ||
      set.has("--derive-link-period") ||
      !values.has("--replacements") ||
      !values.has("--author") ||
      !values.has("--reason") ||
      !values.has("--explanation"))
  ) {
    deps.out(
      "A write needs --remote or --local, a replacements file, --author, --reason and --explanation, and an export with the link columns (no --derive-link-period).",
    );
    return 2;
  }
  const { order, rows } = exportedOrder(
    JSON.parse(deps.readText(values.get("--order")!)),
    JSON.parse(deps.readText(values.get("--questions")!)),
  );
  const replacements = values.has("--replacements")
    ? (JSON.parse(
        deps.readText(values.get("--replacements")!),
      ) as ReplacementFile)
    : null;
  const now = deps.now();
  const plan = planCorrection({
    order,
    rows,
    now,
    expectedOrderNumber: NV_8XAPUF,
    deriveLinkPeriod: set.has("--derive-link-period"),
    replacements,
  });
  deps.out(formatPlan(plan));
  if (!write) {
    deps.out("\nDry run: nothing was written.");
    return plan.status === "ready" || plan.status === "blocked" ? 0 : 1;
  }
  if (plan.status !== "ready") {
    deps.out("\nNothing was written.");
    return 1;
  }
  const explanation = values.get("--explanation")!;
  const reason = values.get("--reason")!;
  const author = values.get("--author")!;
  const problems = correctionTextProblems({ explanation, reason, author });
  if (problems.length) {
    deps.out(`\nNothing was written: ${problems.join(" ")}`);
    return 1;
  }
  const sql = correctionInsertSql({
    orderId: plan.orderId,
    completedAt: plan.completedAt,
    deliveredReportJson: order.report_json!,
    reportJson: plan.reportJson,
    reason,
    author,
    explanation,
    now,
  });
  const answer = await deps.execute(sql, target!);
  const written = d1Rows(answer)[0] as
    { order_id?: string; version?: number; stored_length?: number } | undefined;
  if (!written || written.version !== CORRECTION_VERSION) {
    deps.out(
      "\nNothing was written: the order changed since the export (no longer delivered with the same report, link off or past its period), or a correction already exists. Export it again.",
    );
    return 1;
  }
  if (written.stored_length !== [...plan.reportJson].length) {
    deps.out(
      `\nVersion ${CORRECTION_VERSION} was written, but its stored report is ${String(written.stored_length)} characters long, not the planned ${[...plan.reportJson].length}. Check the row before anything else.`,
    );
    return 1;
  }
  deps.out(
    `\nWritten: ${plan.orderNumber} version ${CORRECTION_VERSION}. orders.report_json is unchanged, the link and its secret are unchanged, and no email was sent.`,
  );
  return 0;
}
