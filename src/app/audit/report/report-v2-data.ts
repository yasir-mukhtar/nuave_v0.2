import { shownAnswer } from "@/lib/audit/answer-text";
import { hedgedMention } from "@/lib/audit/hedge";
import {
  followsPartA,
  subjectNoun,
  type ReportSubject,
  type TwoSourceQuestion,
  type TwoSourceReport,
} from "@/lib/audit/two-source-report";
import type { AuditObservation, AuditReport } from "@/lib/audit/types";
import { findNames } from "./mark-names";

/**
 * Spec 021 Part A: what the new two-source report shows, worked out from what
 * a saved Spec 018 report already holds. Nothing here calls a provider or
 * writes anything; counts are taken from the saved answers.
 */

export type Source = "chatgpt" | "google";

/** The dot looks (Figma "Legends" 2011:24), weakest to strongest, plus the
 * two states that are not a result. Spec 027 A-05: "listed", a cited
 * listing of the business with no naming, is drawn as not named. */
export type MentionState =
  | "noaio"
  | "none"
  | "listed"
  | "cited"
  | "mentioned"
  | "recommended"
  | "failed";

const notNamed = (named: TwoSourceQuestion["chatgpt"]["named"]) =>
  named === "source_only"
    ? "cited"
    : named === "source_listed"
      ? "listed"
      : "none";

export function mentionState(
  question: TwoSourceQuestion,
  source: Source,
): MentionState {
  if (source === "chatgpt") {
    const c = question.chatgpt;
    if (c.outcome !== "answered") return "failed";
    if (c.named === "named") return c.recommended ? "recommended" : "mentioned";
    return notNamed(c.named);
  }
  const g = question.google;
  if (g.outcome === "failed") return "failed";
  if (g.outcome === "not_shown") return "noaio";
  if (g.named === "named") return g.recommended ? "recommended" : "mentioned";
  return notNamed(g.named);
}

export const MENTION_LABEL: Record<MentionState, string> = {
  noaio: "Tidak ada AI Overview",
  none: "Tidak disebut",
  listed: "Masuk daftar sumber, tidak disebut",
  cited: "Situs dikutip, nama tidak disebut",
  mentioned: "Disebut",
  recommended: "Direkomendasikan",
  failed: "Tidak dapat diuji",
};

export const SOURCE_LABEL: Record<Source, string> = {
  chatgpt: "ChatGPT",
  google: "Google AI Overview",
};

/**
 * Spec 021 Part B: the saved block as the page shows it, with the writer's
 * readings applied: an AI Overview the writer read as recommending the
 * business shows "Direkomendasikan", and a topic row saved without a topic
 * name takes the writer's name. Reports written before Part B are returned
 * as saved.
 */
export function twoSourceView(
  report: Pick<AuditReport, "two_source" | "two_source_writing">,
): TwoSourceReport {
  const saved = report.two_source!;
  // Spec 027 A-01: a report saved with Part A's rules shows each answer's
  // words; older reports show their answers as saved (A-07).
  const two = followsPartA(saved)
    ? {
        ...saved,
        questions: saved.questions.map((question) => ({
          ...question,
          google: {
            ...question.google,
            text: shownAnswer(question.google.text),
          },
        })),
      }
    : saved;
  const writing = report.two_source_writing;
  if (!writing) return two;
  const readings = new Map(
    writing.google_readings.map((item) => [item.prompt_id, item.recommended]),
  );
  const names = new Map(
    writing.topic_names.map((item) => [item.prompt_id, item.topic]),
  );
  // Spec 027 A-04: on a Part A report, a hedged mention is never shown as
  // recommended, whatever the writer read.
  const hedged = (question: TwoSourceQuestion) =>
    followsPartA(saved) &&
    hedgedMention(question.google.text, saved.match_names ?? [], [
      ...saved.other_businesses.chatgpt,
      ...saved.other_businesses.google,
      ...(saved.competitors?.others ?? []).flatMap((fact) => [
        fact.name,
        ...(fact.spellings ?? []),
      ]),
    ]);
  return {
    ...two,
    questions: two.questions.map((question) =>
      question.google.named === "named" &&
      readings.get(question.prompt_id) &&
      !hedged(question)
        ? { ...question, google: { ...question.google, recommended: true } }
        : question,
    ),
    topics_missing: two.topics_missing.map((row) => {
      const question = two.questions.find((q) => q.prompt_id === row.prompt_id);
      const name = names.get(row.prompt_id);
      return name && question && row.topic.trim() === question.question.trim()
        ? { ...row, topic: name }
        : row;
    }),
  };
}

/** Spec 021 Part B: the writer's line per business ("Menurut jawaban AI"). */
export function competitorReasons(
  report: Pick<AuditReport, "two_source_writing">,
): Map<string, string> {
  return new Map(
    (report.two_source_writing?.competitor_reasons ?? []).map((item) => [
      item.name.replace(/\s+/g, " ").trim().toLocaleLowerCase("id-ID"),
      item.reason,
    ]),
  );
}

/**
 * Spec 027 A-01: the answers as a report shows them. A report saved with
 * Part A's rules shows each ChatGPT answer's words (`shownAnswer`), the
 * text its counts were read from; an answer with no words left keeps its
 * saved text. Older reports show their answers as saved (A-07). Google's
 * words are set by `twoSourceView`.
 */
export function shownObservations(
  report: Pick<AuditReport, "two_source">,
  observations: AuditObservation[],
): AuditObservation[] {
  if (!report.two_source || !followsPartA(report.two_source))
    return observations;
  return observations.map((observation) => {
    const shown = shownAnswer(observation.raw_answer);
    return shown === observation.raw_answer
      ? observation
      : { ...observation, raw_answer: shown };
  });
}

/** The saved answer text of each completed check, by source. */
export function answerTexts(
  question: TwoSourceQuestion,
  observations: readonly AuditObservation[],
): Record<Source, string> {
  const observation = observations.find(
    (item) => item.prompt_id === question.prompt_id,
  );
  return {
    chatgpt:
      question.chatgpt.outcome === "answered" &&
      observation?.run_status === "completed"
        ? observation.raw_answer
        : "",
    google: question.google.outcome === "summary" ? question.google.text : "",
  };
}

export type CompetitorRow = {
  name: string;
  /** Answers per source that name the business. */
  chatgpt: number;
  google: number;
  /** The owner's own row; its counts come from the saved facts. */
  own?: { cited: number; recommended: number };
  /** Spec 021 Part C, saved with reports made after it: ChatGPT answers that
   * named it and showed it as a business card ("kartu ChatGPT"), and what
   * the sources' pages listed. */
  cards?: number;
  website?: string | null;
  rating?: { value: number; max: number } | null;
  reviews?: number | null;
};

/**
 * Spec 021 A-04: the other businesses the saved report lists, counted by how
 * many saved answers name them (an answer counts once, however often it
 * repeats the name). Reports saved before Part C hold names only, so this is
 * the count for them. The owner's row is added from the saved facts. The
 * owner's own names are matched too, longest first, so a competitor whose
 * name sits inside the owner's ("Natasha" in "Natasha Skin Clinic") is not
 * counted for an answer that only names the owner.
 */
export function competitorRows(
  two: TwoSourceReport,
  observations: readonly AuditObservation[],
  ownNames: readonly string[],
  order: RowOrder = sortRows,
): { counted: CompetitorRow[]; uncounted: string[] } {
  if (two.competitors) return savedCompetitorRows(two, ownNames, order);
  const ownName = ownNames[0] ?? "";
  const seen = new Map<string, string>();
  for (const name of [
    ...two.other_businesses.chatgpt,
    ...two.other_businesses.google,
  ]) {
    const key = name.trim().toLowerCase();
    if (key && !seen.has(key)) seen.set(key, name.trim());
  }
  const names = [...seen.values()];
  const rows = new Map<string, CompetitorRow>(
    names.map((name) => [name, { name, chatgpt: 0, google: 0 }]),
  );
  for (const question of two.questions) {
    const texts = answerTexts(question, observations);
    for (const source of ["chatgpt", "google"] as const) {
      const found = new Set(
        findNames(texts[source], [...ownNames, ...names]).map((m) => m.name),
      );
      for (const name of found) {
        const row = rows.get(name);
        if (row) row[source] += 1;
      }
    }
  }
  const counted = [...rows.values()].filter((r) => r.chatgpt + r.google > 0);
  const uncounted = [...rows.values()]
    .filter((r) => r.chatgpt + r.google === 0)
    .map((r) => r.name);
  counted.push(ownRow(two, ownName));
  return { counted: order(counted), uncounted };
}

/**
 * Spec 021 A-04: what Peta Pesaing shows. The first five other businesses
 * by `competitorRows` order get a line, with the owner's row in its place;
 * the rest, and the businesses no answer counted, are listed by name. The
 * designed PDF's Pesaing page uses the same choice (Spec 024 S-04).
 */
export function competitorView(
  two: TwoSourceReport,
  observations: readonly AuditObservation[],
  ownNames: readonly string[],
  order: RowOrder = sortRows,
): {
  shown: CompetitorRow[];
  others: CompetitorRow[];
  uncounted: string[];
  rest: { name: string; website: string | null; row?: CompetitorRow }[];
} {
  const { counted, uncounted } = competitorRows(
    two,
    observations,
    ownNames,
    order,
  );
  const others = counted.filter((row) => !row.own);
  const top = new Set(others.slice(0, 5));
  const shown = counted.filter((row) => row.own || top.has(row));
  const saved = new Map(
    (two.competitors?.others ?? []).map((fact) => [fact.name, fact]),
  );
  const rest = [
    ...others
      .filter((row) => !top.has(row))
      .map((row) => ({ name: row.name, website: row.website ?? null, row })),
    ...uncounted.map((name) => ({
      name,
      website: saved.get(name)?.website ?? null,
    })),
  ];
  return { shown, others, uncounted, rest };
}

/** A business's initials, shown in place of a logo. */
export function initials(name: string) {
  return name
    .replace(/[^\p{L}\p{N}' ]/gu, " ")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]!.toUpperCase())
    .join("");
}

/** Spec 018: one source's count sentence on the summary card. The designed
 * PDF prints the same sentence (Spec 024 G-03). */
export function sourceSentence(two: TwoSourceReport, source: Source) {
  const who = subjectNoun(two.subject);
  const { chatgpt, google } = two.counts;
  if (source === "chatgpt")
    return chatgpt.completed === 0
      ? "Tidak diuji"
      : `${who} muncul di ${chatgpt.named} dari ${chatgpt.completed} pertanyaan dan direkomendasikan di ${chatgpt.recommended}.`;
  if (google.completed === 0) return "Tidak diuji";
  const shown = `Google menampilkan AI Overview di ${google.summaries} dari ${google.completed} pertanyaan`;
  if (google.summaries === 0) return `${shown}. Penyebutan: Tidak diuji.`;
  const cited = two.questions.filter(
    (q) => mentionState(q, "google") === "cited",
  ).length;
  return `${shown}; ${who.charAt(0).toLowerCase()}${who.slice(1)} muncul di ${google.named} dari ${google.summaries}.${
    cited ? ` Situs Anda dikutip tanpa nama di ${cited}.` : ""
  }`;
}

/** The owner's row, from the saved facts. */
function ownRow(two: TwoSourceReport, name: string): CompetitorRow {
  const cited = two.questions.filter(
    (q) =>
      mentionState(q, "chatgpt") === "cited" ||
      mentionState(q, "google") === "cited",
  ).length;
  return {
    name,
    chatgpt: two.counts.chatgpt.named,
    google: two.counts.google.named,
    own: { cited, recommended: two.counts.chatgpt.recommended },
  };
}

/** How the counted rows are ordered. The web report always uses
 * `sortRows`, which Spec 025 G-03 keeps frozen; the designed PDF passes its
 * own order (`PDF_ROW_ORDER` in src/lib/report-pdf/row-order.ts). */
export type RowOrder = (rows: CompetitorRow[]) => CompetitorRow[];

export function sortRows(rows: CompetitorRow[]): CompetitorRow[] {
  return rows.sort(
    (a, b) =>
      b.chatgpt + b.google - (a.chatgpt + a.google) ||
      (a.own ? -1 : b.own ? 1 : 0) ||
      (b.cards ?? 0) - (a.cards ?? 0) ||
      a.name.localeCompare(b.name),
  );
}

/** Spec 021 Part C: the counts and listing details saved with the report. */
function savedCompetitorRows(
  two: TwoSourceReport,
  ownNames: readonly string[],
  order: RowOrder,
): { counted: CompetitorRow[]; uncounted: string[] } {
  const saved = two.competitors!;
  const rows = saved.others.map((fact): CompetitorRow => ({
    name: fact.name,
    chatgpt: fact.chatgpt.length,
    google: fact.google.length,
    // `?? []`: a preview report saved before the field was renamed.
    cards: (fact.cards ?? []).length,
    website: fact.website,
    rating: fact.rating,
    reviews: fact.reviews,
  }));
  const counted = rows.filter((r) => r.chatgpt + r.google > 0);
  const uncounted = rows
    .filter((r) => r.chatgpt + r.google === 0)
    .map((r) => r.name);
  counted.push({
    ...ownRow(two, ownNames[0] ?? ""),
    cards: (saved.own.cards ?? []).length,
    website: saved.own.website,
    rating: saved.own.rating,
    reviews: saved.own.reviews,
  });
  return { counted: order(counted), uncounted };
}

export type TopicGapRow = {
  ordinal: number;
  topic: string;
  volume: number | null;
  /** Other businesses named in this question's answers (when no volume). */
  othersNamed: number;
  /** Where the business stands for this topic, in one sentence. */
  standing: string;
  domains: string[];
};

/**
 * Spec 021 A-05: Celah Topik. A saved row whose topic is its whole question
 * has no topic name and is left out until Part B supplies one.
 */
export function topicGapRows(
  two: TwoSourceReport,
  observations: readonly AuditObservation[],
  subject?: ReportSubject,
): TopicGapRow[] {
  const names = [
    ...two.other_businesses.chatgpt,
    ...two.other_businesses.google,
  ];
  return two.topics_missing.flatMap((row) => {
    const question = two.questions.find((q) => q.prompt_id === row.prompt_id);
    if (
      !question ||
      !row.topic ||
      row.topic.trim() === question.question.trim()
    )
      return [];
    const texts = answerTexts(question, observations);
    // Spec 027 A-06: a Part A report counts from its saved per-question
    // facts.
    const othersNamed =
      followsPartA(two) && two.competitors
        ? two.competitors.others.filter(
            (fact) =>
              fact.chatgpt.includes(question.prompt_id) ||
              fact.google.includes(question.prompt_id),
          ).length
        : new Set(
            [
              ...findNames(texts.chatgpt, names),
              ...findNames(texts.google, names),
            ].map((m) => m.name.toLowerCase()),
          ).size;
    const answered: string[] = [];
    if (question.chatgpt.outcome === "answered") answered.push("ChatGPT");
    if (question.google.outcome === "summary")
      answered.push("Google AI Overview");
    const who = subjectNoun(subject, false);
    let standing = `Tidak disebut di ${answered.join(" maupun ")}.`;
    if (
      mentionState(question, "google") === "cited" ||
      mentionState(question, "chatgpt") === "cited"
    )
      standing = `Situs ${who} dikutip, tetapi namanya tidak disebut.`;
    return [
      {
        ordinal: row.ordinal,
        topic: row.topic,
        volume: row.volume,
        othersNamed,
        standing,
        domains: row.domains,
      },
    ];
  });
}

// Moved to the shared module so the writer's verdict is cut by the same rule.
export {
  VERDICT_MAX,
  verdictFromConclusion,
} from "@/lib/audit/two-source-writing";

/** The address the audit started from, as a short host name. */
export function displayHost(source: string): string {
  try {
    const url = new URL(source);
    const host = url.hostname.replace(/^www\./, "");
    if (!host) return source;
    if (host === "instagram.com") {
      const account = url.pathname.split("/").filter(Boolean)[0];
      return account ? `instagram.com/${account}` : host;
    }
    return host;
  } catch {
    return source;
  }
}

/** Hosts whose icon is the platform's, not the business's: a profile or a
 * listing there gets initials, never that platform's logo (Spec 021 C-03). */
const SHARED_HOSTS = [
  "instagram.com",
  "facebook.com",
  "fb.com",
  "tiktok.com",
  "x.com",
  "twitter.com",
  "youtube.com",
  "linktr.ee",
  "wa.me",
  "t.me",
  "line.me",
  "goo.gl",
  "bit.ly",
  "s.id",
  "lynk.id",
  "tinyurl.com",
  "t.co",
  "g.page",
  "business.site",
  "tokopedia.com",
  "shopee.co.id",
  "halodoc.com",
  "alodokter.com",
  "klikdokter.com",
  "traveloka.com",
  "tiket.com",
];

/** Spec 021 C-03: the address of a business's own site icon, or null (no
 * site, a shared platform, or not a plain https address). */
export function siteIcon(website: string | null | undefined): string | null {
  if (!website) return null;
  try {
    const url = new URL(website);
    const host = url.hostname.toLowerCase();
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (
      !host.includes(".") ||
      // An IP address is no business's own site.
      /^[\d.]+$/.test(host) ||
      host.includes(":") ||
      // Google on every country domain (google.co.id, maps.google.com).
      /(^|\.)google\.[a-z.]+$/.test(host) ||
      SHARED_HOSTS.some(
        (shared) => host === shared || host.endsWith(`.${shared}`),
      )
    )
      return null;
    return `https://${host}/favicon.ico`;
  } catch {
    return null;
  }
}

const ratingFormat = new Intl.NumberFormat("id-ID", {
  maximumFractionDigits: 1,
});
const countFormat = new Intl.NumberFormat("id-ID");

/** "Rating 4,7 · 222 ulasan"; a rating out of anything but 5 says so. */
export function ratingLine(
  rating: { value: number; max: number } | null | undefined,
  reviews: number | null | undefined,
): string {
  if (!rating) return "";
  const score = `Rating ${ratingFormat.format(rating.value)}${
    rating.max === 5 ? "" : `/${countFormat.format(rating.max)}`
  }`;
  return reviews ? `${score} · ${countFormat.format(reviews)} ulasan` : score;
}
