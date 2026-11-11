/**
 * Spec 018: the server side of a two-source order. An order approved with a
 * search place asks every question to the ChatGPT app and to Google (R-12),
 * delivers a report when each source completed at least 5 of its 10 checks
 * (R-19), and saves a code-built block beside the model-written report.
 */
import { failedChatGptObservation, type ChatGptFacts } from "../checks/chatgpt";
import type { GoogleCheck } from "../checks/google";
import type { BusinessListing } from "../checks/listings";
import { namedOutcome } from "../checks/named";
import { stripPhoneNumbers } from "../checks/phones";
import { answerWords, shownAnswer } from "../audit/answer-text";
import { hedgedMention } from "../audit/hedge";
import {
  foldedKey,
  groupBusinesses,
  namedKeys,
  sameBusiness,
  withoutListingTail,
} from "../audit/other-names";
import { momentForWriter } from "../audit/report-moment";
import { type DirectTenAuditContext } from "../audit/direct-ten-context-v2";
import {
  answerNames,
  businessNames,
  listingSide,
  nameSide,
  ownSearchPhraseTitle,
  type BusinessNames,
} from "../audit/own-names";
import {
  googleCoverageFinding,
  reportSubjectForCategory,
  topicsMissing,
  TWO_SOURCE_REPORT_VERSION,
  urlDomain,
  type CompetitorFact,
  type NamedFact,
  type ReportSubject,
  type TwoSourceQuestion,
  type TwoSourceReport,
  type TwoSourceReportFacts,
  type TwoSourceWriterFacts,
} from "../audit/two-source-report";
import {
  SYNTHETIC_LOCAL_FIXTURE_SYSTEM,
  type AuditCallTelemetry,
  type AuditObservation,
  type AuditPrompt,
  type AuditReport,
} from "../audit/types";
import { contextSearchPlace } from "../discovery/order-discovery";
import {
  INDONESIA_LOCATION_CODE,
  INDONESIA_SEARCH_PLACE,
  type SearchPlace,
} from "../discovery/places";
import {
  FALLBACK_ORIGIN,
  QUESTION_LABEL_TEXT,
  type QuestionOrigin,
} from "../discovery/question-rules";
import { questionOriginLines } from "../intake/question-origin-lines";
import type { OrderQuestionRow } from "./store";

/** Recorded in the intake at approval: this order asks both sources. */
export const TWO_SOURCE_CHECKS = "chatgpt-google-v1" as const;
/** R-19 (founder Q-2): each source completes at least 5 of its 10 checks. */
export const MIN_COMPLETED_PER_SOURCE = 5;

export type TwoSourceSetup = {
  place: SearchPlace;
  /** AC-20: "klinik" when the confirmed category names a clinic. */
  subject: ReportSubject;
  google: { code: number; name: string };
  /** Spec 026 B-02: the business name and confirmed aliases (R-16), the
   * matching names among them, and the order's source. */
  names: BusinessNames;
  origins: QuestionOrigin[] | null;
  /** How the approved pack was written (R-08); null for a pack approved
   * before the mode was recorded. */
  questionMode: "grounded" | "fallback" | null;
};

type Intake = {
  context: DirectTenAuditContext;
  prompts: AuditPrompt[];
  checks?: unknown;
  question_origins?: unknown;
  question_mode?: unknown;
};

/** The two-source setup of an approved intake, or null for a one-source order
 * (approved before Spec 018). */
export function twoSourceSetup(intake: Intake): TwoSourceSetup | null {
  if (intake.checks !== TWO_SOURCE_CHECKS) return null;
  const place = contextSearchPlace(intake.context) ?? INDONESIA_SEARCH_PLACE;
  return {
    place,
    subject: reportSubjectForCategory(intake.context.category?.value ?? ""),
    google:
      place.kind === "place"
        ? { code: place.code, name: place.display }
        : { code: INDONESIA_LOCATION_CODE, name: "Indonesia" },
    names: businessNames(intake.context),
    origins:
      Array.isArray(intake.question_origins) &&
      intake.question_origins.length === intake.prompts.length
        ? (intake.question_origins as QuestionOrigin[])
        : null,
    questionMode:
      intake.question_mode === "grounded" || intake.question_mode === "fallback"
        ? intake.question_mode
        : null,
  };
}

/** AC-05: search data backs the pack only when it was written from the pool.
 * A customer's edit never turns a fallback pack into a search-data one. */
export function searchDataAvailable(setup: TwoSourceSetup): boolean {
  if (setup.questionMode) return setup.questionMode === "grounded";
  return setup.origins
    ? setup.origins.some(
        (origin) =>
          origin.label !== "disusun_dari_profil" &&
          origin.label !== "diubah_oleh_anda",
      )
    : false;
}

const final = (status: string | null) =>
  status === "done" || status === "exhausted";

/** R-19: where the order stands once its checks are saved. */
export function twoSourceGate(rows: readonly OrderQuestionRow[]): {
  allFinal: boolean;
  chatgptCompleted: number;
  googleCompleted: number;
  passes: boolean;
} {
  const chatgptCompleted = rows.filter((row) => row.status === "done").length;
  const googleCompleted = rows.filter((row) => row.g_status === "done").length;
  return {
    allFinal:
      rows.length === 10 &&
      rows.every((row) => final(row.status) && final(row.g_status)),
    chatgptCompleted,
    googleCompleted,
    passes:
      chatgptCompleted >= MIN_COMPLETED_PER_SOURCE &&
      googleCompleted >= MIN_COMPLETED_PER_SOURCE,
  };
}

function parse<T>(json: string | null): T | null {
  if (!json) return null;
  try {
    return JSON.parse(json) as T;
  } catch {
    return null;
  }
}

/** The ten ChatGPT observations the report pipeline reads: an answer, or the
 * honest failed record of a check whose attempts are used up (R-20). In
 * synthetic mode every record carries the synthetic label. */
export function twoSourceObservations(input: {
  rows: readonly OrderQuestionRow[];
  prompts: readonly AuditPrompt[];
  synthetic: boolean;
  now: Date;
}): AuditObservation[] {
  return input.prompts.map((prompt) => {
    const row = input.rows.find((item) => item.prompt_id === prompt.prompt_id);
    const saved = parse<AuditObservation>(row?.observation_json ?? null);
    const observation =
      saved ??
      failedChatGptObservation({
        prompt,
        reason: row?.last_failure ?? "",
        telemetry:
          parse<AuditCallTelemetry[]>(row?.attempts_json ?? "[]") ?? [],
        at: input.now,
      });
    return input.synthetic
      ? {
          ...observation,
          system: SYNTHETIC_LOCAL_FIXTURE_SYSTEM,
          requested_model: SYNTHETIC_LOCAL_FIXTURE_SYSTEM,
          returned_model: SYNTHETIC_LOCAL_FIXTURE_SYSTEM,
        }
      : observation;
  });
}

/** Spec 027 A-01, A-04, A-05: one source's saved answer read with Part A's
 * rules when the report is made, so a report written after the deploy
 * follows them whenever its checks were saved. Without the answer's text
 * the saved outcome stands. */
export type AnswerReading = { named: NamedFact; hedged: boolean };

export function chatgptReading(
  facts: ChatGptFacts | null,
  observation: Pick<AuditObservation, "raw_answer" | "sources"> | null,
  names: BusinessNames,
  /** Every other business the order records (`otherSpellings`). */
  others: readonly string[],
): AnswerReading {
  const text = observation?.raw_answer ?? "";
  if (!text.trim()) return { named: facts?.named ?? "absent", hedged: false };
  const own = answerNames(facts?.listings ?? [], names);
  const named = namedOutcome({
    text,
    sources: observation?.sources ?? [],
    names: own,
    ownSite: names.source,
  });
  return {
    named,
    hedged: named === "named" && hedgedMention(answerWords(text), own, others),
  };
}

export function googleReading(
  check: GoogleCheck,
  names: BusinessNames,
  others: readonly string[],
): AnswerReading {
  if (check.outcome !== "summary") return { named: "absent", hedged: false };
  const named = namedOutcome({
    text: check.text,
    sources: check.references,
    names: names.matching,
    ownSite: names.source,
  });
  return {
    named,
    hedged:
      named === "named" &&
      hedgedMention(answerWords(check.text), names.matching, others),
  };
}

/** Spec 027 A-04: every other business the order's checks recorded (as
 * listed and without a listing's tail), by Spec 026 B-01's sides. A hedge
 * in a sentence that also names one of them decides nothing. */
export function otherSpellings(
  rows: readonly OrderQuestionRow[],
  prompts: readonly AuditPrompt[],
  names: BusinessNames,
): string[] {
  const saved = prompts.map((prompt) => {
    const row = rows.find((item) => item.prompt_id === prompt.prompt_id);
    return {
      chatgpt: parse<ChatGptFacts>(row?.c_facts_json ?? null),
      google: parse<GoogleCheck>(row?.g_result_json ?? null),
    };
  });
  const listed = saved.flatMap(({ chatgpt, google }) => [
    ...(chatgpt?.listings ?? []),
    ...(google?.listings ?? []),
  ]);
  const recorded = saved.flatMap(({ chatgpt, google }) => [
    ...(chatgpt?.businesses ?? []),
    ...(google?.businesses ?? []),
  ]);
  return [
    ...new Set(
      recorded
        .filter((name) => nameSide(name, listed, names) === "other")
        .flatMap((name) => [name.trim(), withoutListingTail(name)]),
    ),
  ].filter(Boolean);
}

/** Spec 018 R-28: what the report-writing model reads about both sources,
 * built by code from the saved checks. */
export function twoSourceReportFacts(input: {
  rows: readonly OrderQuestionRow[];
  prompts: readonly AuditPrompt[];
  subject?: ReportSubject;
  /** The order's names (Spec 026 B-02): the writer and its checker read the
   * confirmed names (N-33); the report's details read each answer with its
   * matching names (B-01). */
  names?: BusinessNames;
}): TwoSourceReportFacts {
  let chatgptCompleted = 0;
  let chatgptNamed = 0;
  const answerNamesById: Record<string, string[]> = {};
  const hedged: Record<string, { chatgpt: boolean; google: boolean }> = {};
  const others = input.names
    ? otherSpellings(input.rows, input.prompts, input.names)
    : [];
  const google = input.prompts.map((prompt) => {
    const row = input.rows.find((item) => item.prompt_id === prompt.prompt_id);
    const facts = parse<ChatGptFacts>(row?.c_facts_json ?? null);
    if (input.names)
      answerNamesById[prompt.prompt_id] = answerNames(
        facts?.listings ?? [],
        input.names,
      );
    const flags = { chatgpt: false, google: false };
    if (row?.status === "done") {
      chatgptCompleted += 1;
      // Spec 027 A-06: the same reading the saved block counts with.
      const reading = input.names
        ? chatgptReading(
            facts,
            parse<AuditObservation>(row.observation_json ?? null),
            input.names,
            others,
          )
        : { named: facts?.named ?? "absent", hedged: false };
      if (reading.named === "named") chatgptNamed += 1;
      flags.chatgpt = reading.hedged;
    }
    const check =
      row?.g_status === "done"
        ? parse<GoogleCheck>(row.g_result_json ?? null)
        : null;
    const reading =
      check && input.names
        ? googleReading(check, input.names, others)
        : { named: check?.named ?? "absent", hedged: false };
    flags.google = reading.hedged;
    if (input.names) hedged[prompt.prompt_id] = flags;
    if (!check)
      return {
        prompt_id: prompt.prompt_id,
        outcome: "failed" as const,
        business_named: null,
        cited_domains: [],
      };
    return {
      prompt_id: prompt.prompt_id,
      outcome: check.outcome,
      business_named:
        check.outcome === "summary" ? reading.named === "named" : null,
      cited_domains: [
        ...new Set(
          check.references.flatMap((reference) => {
            const domain = urlDomain(reference.url);
            return domain ? [domain] : [];
          }),
        ),
      ].slice(0, 10),
    };
  });
  return {
    ...(input.subject ? { subject: input.subject } : {}),
    ...(input.names?.confirmed.length
      ? { names: [...input.names.confirmed] }
      : {}),
    ...(input.names
      ? { answer_names: answerNamesById, hedged, other_names: others }
      : {}),
    counts: {
      chatgpt: { completed: chatgptCompleted, named: chatgptNamed },
      google: {
        completed: google.filter((fact) => fact.outcome !== "failed").length,
        summaries: google.filter((fact) => fact.outcome === "summary").length,
        named: google.filter((fact) => fact.business_named === true).length,
      },
    },
    google,
  };
}

/** The longest Google answer the writer reads (the longest in NV-3WDSAY is
 * 4,227 characters, so most arrive whole); the report-writer test uses the
 * same limit. */
export const WRITER_GOOGLE_TEXT_MAX_CHARS = 3_000;

/** A Google answer for the writer: phone numbers removed again (in case a
 * saved answer predates the filter), and a long one shortened at the last
 * sentence (or word) end that fits, ending with "…". */
export function writerGoogleText(
  text: string,
  max = WRITER_GOOGLE_TEXT_MAX_CHARS,
): string {
  const clean = stripPhoneNumbers(text).trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const sentence = Math.max(
    cut.lastIndexOf(". "),
    cut.lastIndexOf(".\n"),
    cut.lastIndexOf("\n"),
  );
  const end = sentence > max * 0.6 ? sentence + 1 : cut.lastIndexOf(" ");
  return `${cut.slice(0, end > 0 ? end : max).trim()} …`;
}

/**
 * Spec 021 B-01: what the new writer reads beside the counts, from the same
 * code-built block the report saves (so the businesses per answer are
 * counted by Part C's rule). Built before the report exists, so nothing here
 * depends on the writer's own reading.
 */
export function twoSourceWriterFacts(input: {
  rows: readonly OrderQuestionRow[];
  prompts: readonly AuditPrompt[];
  observations: readonly AuditObservation[];
  setup: TwoSourceSetup;
}): TwoSourceWriterFacts {
  const block = buildTwoSourceReport({
    ...input,
    report: { details: [] },
    orderNumber: null,
  });
  return {
    ...writerFactsFromBlock(block),
    // Spec 025 A-02: the moment is chosen from the same block the report
    // saves, with the names it saves, so the PDF picks the same answer.
    moment: momentForWriter({
      two: block,
      // Spec 027 A-01: the answers as the report will show them.
      observations: input.observations.map((observation) => ({
        ...observation,
        raw_answer: shownAnswer(observation.raw_answer),
      })),
      ownNames: block.match_names ?? input.setup.names.confirmed,
    }),
  };
}

/** The writer's facts read from a code-built block. Spec 026 C-04's
 * correction checks a delivered report's sentences against its corrected
 * block with the same reading. */
export function writerFactsFromBlock(
  two: Pick<TwoSourceReport, "questions" | "competitors">,
): TwoSourceWriterFacts {
  const others = (two.competitors?.others ?? []).filter(
    (fact) => fact.chatgpt.length + fact.google.length > 0,
  );
  return {
    questions: two.questions.map((question) => ({
      prompt_id: question.prompt_id,
      ordinal: question.ordinal,
      topic: question.topic,
      volume: question.volume,
      named: { chatgpt: question.chatgpt.named, google: question.google.named },
      // Spec 027 A-01: the writer reads the answer's words.
      google_text:
        question.google.outcome === "summary"
          ? writerGoogleText(answerWords(question.google.text))
          : "",
      businesses: {
        chatgpt: others
          .filter((fact) => fact.chatgpt.includes(question.prompt_id))
          .map((fact) => fact.name),
        google: others
          .filter((fact) => fact.google.includes(question.prompt_id))
          .map((fact) => fact.name),
      },
    })),
    businesses: others.map((fact) => fact.name),
  };
}

/** The code-built block saved with a two-source report. */
export function buildTwoSourceReport(input: {
  report: Pick<AuditReport, "details">;
  rows: readonly OrderQuestionRow[];
  prompts: readonly AuditPrompt[];
  observations: readonly AuditObservation[];
  setup: TwoSourceSetup;
  orderNumber: string | null;
}): TwoSourceReport {
  const { setup } = input;
  // Spec 026 B-01: whose a listed name is. A listing under that title on the
  // owner's site, in any answer, makes it the owner's; otherwise a name that
  // holds a matching name as whole words is the owner's (N-21: "CS Dental
  // Surabaya" is a branch), and a name equal to a search-phrase name is no
  // one's. Only the rest are other businesses.
  const listed = input.prompts.flatMap((prompt) => {
    const row = input.rows.find((item) => item.prompt_id === prompt.prompt_id);
    return [
      ...(parse<ChatGptFacts>(row?.c_facts_json ?? null)?.listings ?? []),
      ...(parse<GoogleCheck>(row?.g_result_json ?? null)?.listings ?? []),
    ];
  });
  const isOther = (name: string) =>
    nameSide(name, listed, setup.names) === "other";
  const others = otherSpellings(input.rows, input.prompts, setup.names);
  const chatgptBusinesses: string[] = [];
  const googleBusinesses: string[] = [];
  const times: string[] = [];
  const questions = input.prompts.map((prompt, index) => {
    const row = input.rows.find((item) => item.prompt_id === prompt.prompt_id);
    const observation = input.observations.find(
      (item) => item.prompt_id === prompt.prompt_id,
    );
    const facts = parse<ChatGptFacts>(row?.c_facts_json ?? null);
    const google = parse<GoogleCheck>(row?.g_result_json ?? null);
    const origin = setup.origins?.[index] ?? FALLBACK_ORIGIN;
    const lines = questionOriginLines(prompt.question, origin);
    const answered =
      row?.status === "done" && observation?.run_status === "completed";
    if (answered && observation) times.push(observation.observed_at);
    if (answered && facts)
      for (const name of facts.businesses)
        if (isOther(name) && !chatgptBusinesses.includes(name))
          chatgptBusinesses.push(name);
    const googleDone = row?.g_status === "done" && google !== null;
    if (googleDone) times.push(google.observed_at);
    if (googleDone && google.outcome === "summary") {
      for (const name of google.businesses ?? [])
        if (isOther(name) && !googleBusinesses.includes(name))
          googleBusinesses.push(name);
    }
    const detail = input.report.details.find(
      (item) => item.prompt_id === prompt.prompt_id,
    );
    // Spec 027 A-01, A-04, A-05: each answer read with Part A's rules.
    const chatgptRead = chatgptReading(
      facts,
      observation ?? null,
      setup.names,
      others,
    );
    const googleRead = googleDone
      ? googleReading(google, setup.names, others)
      : { named: "absent" as const, hedged: false };
    const question: TwoSourceQuestion & {
      chatgptSources: { url: string }[];
    } = {
      prompt_id: prompt.prompt_id,
      ordinal: index + 1,
      question: prompt.question,
      label: origin.label,
      label_text: QUESTION_LABEL_TEXT[origin.label],
      topic_line: lines.topic,
      topic: origin.topic ?? origin.originalTopic ?? null,
      volume: lines.topic.includes("pencarian/bulan") ? origin.volume : null,
      data_month: origin.dataMonth,
      chatgpt: answered
        ? {
            outcome: "answered",
            named: chatgptRead.named,
            // A-04: a hedged mention is never recommended, whatever the
            // writer's assessment says.
            recommended:
              detail?.recommendation === "recommended" &&
              chatgptRead.named === "named" &&
              !chatgptRead.hedged,
          }
        : { outcome: "failed", named: null, recommended: null },
      google: googleDone
        ? {
            outcome: google.outcome,
            text: google.outcome === "summary" ? google.text : "",
            references: google.outcome === "summary" ? google.references : [],
            named: google.outcome === "summary" ? googleRead.named : null,
            observed_at: google.observed_at,
          }
        : {
            outcome: "failed",
            text: "",
            references: [],
            named: null,
            observed_at: null,
          },
      chatgptSources: answered && observation ? observation.sources : [],
    };
    return question;
  });

  const chatgptCompleted = questions.filter(
    (q) => q.chatgpt.outcome === "answered",
  );
  const googleCompleted = questions.filter(
    (q) => q.google.outcome !== "failed",
  );
  const summaries = questions.filter((q) => q.google.outcome === "summary");
  const sorted = [...times].sort();
  // Spec 027 A-02, A-03: every business either source recorded, its
  // spellings merged into one row with one short name, counted in both
  // sources' answers by the same rule. Each source's list holds the
  // businesses it recorded or whose answers name them (N-19, both ways).
  const competitors = competitorFacts({
    answers: competitorAnswers(input),
    names: [
      ...chatgptBusinesses.slice(0, 10),
      ...googleBusinesses.slice(0, 10),
    ],
    own: setup.names,
  });
  const listFor = (source: "chatgpt" | "google", recorded: string[]) => {
    const facts = competitors.others;
    const mine = recorded.slice(0, 10);
    return [
      ...facts.filter((fact) =>
        (fact.spellings ?? [fact.name]).some((name) => mine.includes(name)),
      ),
      ...facts.filter(
        (fact) =>
          fact[source].length > 0 &&
          !(fact.spellings ?? [fact.name]).some((name) => mine.includes(name)),
      ),
    ]
      .map((fact) => fact.name)
      .slice(0, 10);
  };
  const otherBusinesses = {
    chatgpt: listFor("chatgpt", chatgptBusinesses),
    google: listFor("google", googleBusinesses),
  };
  return {
    version: TWO_SOURCE_REPORT_VERSION,
    subject: setup.subject,
    order_number: input.orderNumber,
    places: {
      google: setup.google,
      chatgpt: { code: INDONESIA_LOCATION_CODE, name: "Indonesia" },
    },
    checked_from: sorted[0] ?? null,
    checked_to: sorted[sorted.length - 1] ?? null,
    search_data_available: searchDataAvailable(setup),
    questions: questions.map((question) => {
      const { chatgptSources, ...rest } = question;
      void chatgptSources;
      return rest;
    }),
    counts: {
      chatgpt: {
        completed: chatgptCompleted.length,
        named: chatgptCompleted.filter((q) => q.chatgpt.named === "named")
          .length,
        recommended: chatgptCompleted.filter((q) => q.chatgpt.recommended)
          .length,
        failed: 10 - chatgptCompleted.length,
      },
      google: {
        completed: googleCompleted.length,
        summaries: summaries.length,
        named: summaries.filter((q) => q.google.named === "named").length,
        failed: 10 - googleCompleted.length,
      },
      failed: 20 - chatgptCompleted.length - googleCompleted.length,
    },
    google_finding: googleCoverageFinding(
      summaries.length,
      googleCompleted.length,
    ),
    topics_missing: topicsMissing(questions),
    other_businesses: otherBusinesses,
    competitors,
    // Spec 026 B-04: the names that decided "named"; the page highlights
    // them and finds the owner's row with them.
    match_names: [...setup.names.matching],
  };
}

/** Spec 021 Part C: what one answer says and what each page listed. */
export type CompetitorAnswer = {
  id: string;
  chatgpt: string;
  google: string;
  listings: { chatgpt: BusinessListing[]; google: BusinessListing[] };
};

/** Every question's answers as `competitorFacts` reads them: a completed
 * ChatGPT answer and its cards, and an AI Overview's text and the listings
 * of its page. Spec 026 C-04's correction builds a joining business's row
 * from the same list. */
export function competitorAnswers(input: {
  rows: readonly OrderQuestionRow[];
  prompts: readonly AuditPrompt[];
  observations: readonly AuditObservation[];
}): CompetitorAnswer[] {
  return input.prompts.map((prompt) => {
    const row = input.rows.find((item) => item.prompt_id === prompt.prompt_id);
    const observation = input.observations.find(
      (item) => item.prompt_id === prompt.prompt_id,
    );
    const facts = parse<ChatGptFacts>(row?.c_facts_json ?? null);
    const google = parse<GoogleCheck>(row?.g_result_json ?? null);
    const answered =
      row?.status === "done" && observation?.run_status === "completed";
    const summary =
      row?.g_status === "done" &&
      google !== null &&
      google.outcome === "summary";
    // Spec 027 A-01: businesses are found in the answers' words.
    return {
      id: prompt.prompt_id,
      chatgpt:
        answered && observation ? answerWords(observation.raw_answer) : "",
      google: summary ? answerWords(google.text) : "",
      listings: {
        chatgpt: answered ? (facts?.listings ?? []) : [],
        google: summary ? (google.listings ?? []) : [],
      },
    };
  });
}

/** The listing with the most to show: a rating, then the most reviews. */
function richest(
  listings: readonly BusinessListing[],
): BusinessListing | undefined {
  return [...listings]
    .filter((listing) => listing.rating)
    .sort((a, b) => (b.reviews ?? 0) - (a.reviews ?? 0))[0];
}

function details(
  listings: readonly BusinessListing[],
): Pick<CompetitorFact, "website" | "rating" | "reviews"> {
  const rated = richest(listings);
  return {
    website: listings.find((listing) => listing.website)?.website ?? null,
    rating: rated?.rating ?? null,
    reviews: rated?.reviews ?? null,
  };
}

/**
 * Spec 021 C-01/C-02: each other business counted by the answers that name
 * it (once per answer, whole words, longest name first, the owner's names
 * matched too; the rule the report highlights names with), the ChatGPT
 * answers that showed it as a business card while naming it, and what the
 * sources' own pages listed about it. The owner's card count and listing
 * details come only from listings under one of its own names exactly; a
 * branch ("Erha Clinic Surabaya") is neither the owner nor a competitor.
 *
 * Spec 026 B-01: the owner's names matched in the answers are the matching
 * names (with a search-phrase name in a ChatGPT answer whose own card on the
 * owner's site carries it), and whose a listing is follows its rules 1 to 4:
 * a listing on the owner's site is never a competitor's, and one titled
 * with a search-phrase name off that site is no one's.
 *
 * Spec 027 A-02, A-03: the names are grouped into businesses first
 * (`groupBusinesses`), each with one short name and its spellings, and
 * every business is counted in both sources' answers by the same rule
 * (`namedKeys`), whichever source recorded it.
 */
export function competitorFacts(input: {
  answers: readonly CompetitorAnswer[];
  names: readonly string[];
  /** The order's names (Spec 026 B-02). */
  own: BusinessNames;
}): NonNullable<TwoSourceReport["competitors"]> {
  const keyOf = (name: string) =>
    name.trim().replace(/\s+/g, " ").toLowerCase();
  // No confirmed name is ever another business's row.
  const ownKeys = new Set(input.own.confirmed.map(foldedKey).filter(Boolean));
  const matchingKeys = new Set(input.own.matching.map(keyOf).filter(Boolean));
  const groups = groupBusinesses(
    input.names.filter((name) => !ownKeys.has(foldedKey(name))),
  );
  // A-02: the spellings are saved when they differ from the name shown.
  const others: CompetitorFact[] = groups.map((group) => ({
    name: group.name,
    ...(group.spellings.length > 1 || group.spellings[0] !== group.name
      ? { spellings: group.spellings }
      : {}),
    chatgpt: [],
    google: [],
    cards: [],
    website: null,
    rating: null,
    reviews: null,
  }));
  const spellingsOf = (fact: CompetitorFact) => fact.spellings ?? [fact.name];
  /** The business a listed name belongs to: one of its spellings, or the
   * same business by A-02's rule; none when unsure. */
  const factOf = (name: string): CompetitorFact | undefined => {
    const exact = others.filter((fact) =>
      spellingsOf(fact).some((spelling) => keyOf(spelling) === keyOf(name)),
    );
    if (exact.length) return exact[0];
    const same = others.filter((fact) =>
      spellingsOf(fact).some((spelling) => sameBusiness(spelling, name)),
    );
    return same.length === 1 ? same[0] : undefined;
  };
  const listed = new Map<CompetitorFact, BusinessListing[]>();
  const own: BusinessListing[] = [];
  const ownCards: string[] = [];
  const OWN = "\u0000own";
  for (const answer of input.answers) {
    for (const source of ["chatgpt", "google"] as const) {
      const ownNames =
        source === "chatgpt"
          ? answerNames(answer.listings.chatgpt, input.own)
          : input.own.matching;
      const found = namedKeys(answer[source], [
        ...ownNames.map((name) => ({ key: OWN, name })),
        ...others.flatMap((fact, index) =>
          spellingsOf(fact).map((name) => ({ key: String(index), name })),
        ),
      ]);
      others.forEach((fact, index) => {
        if (found.has(String(index))) fact[source].push(answer.id);
      });
      const ownFound = found.has(OWN);
      for (const listing of answer.listings[source]) {
        const key = keyOf(listing.name);
        const side = listingSide(listing, input.own);
        if (side === "own") {
          // Under one of its own names exactly: the owner's details; any
          // other title (a branch) is neither the owner nor a competitor.
          const ownName = matchingKeys.has(key)
            ? listing.name
            : ownSearchPhraseTitle(listing, input.own);
          if (ownName === null) continue;
          own.push(listing);
          // A card counts only in an answer that also names the business.
          if (listing.card && ownFound && !ownCards.includes(answer.id))
            ownCards.push(answer.id);
          continue;
        }
        if (side === "none") continue;
        const fact = factOf(listing.name);
        if (!fact) continue;
        listed.set(fact, [...(listed.get(fact) ?? []), listing]);
        // A card counts only in an answer that also names the business.
        if (
          listing.card &&
          fact[source].includes(answer.id) &&
          !fact.cards.includes(answer.id)
        )
          fact.cards.push(answer.id);
      }
    }
  }
  return {
    others: others.map((fact) => ({
      ...fact,
      ...details(listed.get(fact) ?? []),
    })),
    own: { ...details(own), cards: ownCards },
  };
}
