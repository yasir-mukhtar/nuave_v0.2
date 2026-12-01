/**
 * Spec 030 R-04: the analyst's compact evidence pack. Code chooses short
 * excerpts by fixed rules (written below and saved with the pack), so the
 * analyst reads about 15,000 to 25,000 tokens instead of every answer and
 * page. The full saved data stays in the order's records for audit.
 */
import {
  withoutImages,
  type ChatgptRaw,
  type GoogleRaw,
  type ReportQuestion,
} from "./count";
import type { Fact } from "./facts";
import type { Excerpt } from "./slots";
import type { SiteFacts } from "./site-facts";

export type EvidenceExcerpt = Excerpt & {
  kind: "chatgpt" | "google-ai" | "site" | "profile";
  question?: string;
  repeat?: number;
  url?: string;
};

export type Ask<T> = { code: string; repeat: number; result: T | null };

export type PackInputs = {
  clinic: string;
  ownPattern: string;
  area: string;
  questions: ReportQuestion[];
  facts: Fact[];
  site: SiteFacts;
  pages: Array<{ url: string; title: string; text: string }>;
  ownProfile: Record<string, unknown> | null;
  chatgpt: Ask<ChatgptRaw>[];
  google: Ask<GoogleRaw>[];
  nominations?: PackNomination[];
};

/** The selection rules, saved with every pack (R-04). */
export const PACK_RULES = [
  "Named questions: the first 3 ChatGPT answers that arrived, 1,200 characters each from the start; the first 2 non-empty AI Overviews, 800 characters each.",
  "Unnamed questions: for each question, the first ChatGPT answer that names the clinic, 300 characters before and 500 after the first mention; if none names it, the first 300 characters of the first answer. The first AI Overview that names the clinic, the same window.",
  "Site: every rupiah sentence (at most 40, 240 characters each); the start page and up to 2 pages whose address holds the area's name, 1,200 characters each.",
  "Profile: the clinic's own Google profile fields (title, address, category, rating, hours) when found.",
] as const;

const NAMED_ANSWERS = 3;
const NAMED_CHARS = 1_200;
const NAMED_OVERVIEWS = 2;
const OVERVIEW_CHARS = 800;
const BEFORE = 300;
const AFTER = 500;
const RUPIAH_MAX = 40;
const PAGE_CHARS = 1_200;
const AREA_PAGES = 2;

const overview = (r: GoogleRaw | null) =>
  (r?.items ?? [])
    .filter((i) => i.type === "ai_overview")
    .map((i) => i.markdown ?? "")
    .join("\n")
    .trim();

const squash = (s: string) => s.replace(/\s+/g, " ").trim();

function windowAround(text: string, own: RegExp): string | null {
  const at = text.search(own);
  if (at < 0) return null;
  return squash(text.slice(Math.max(0, at - BEFORE), at + AFTER));
}

export type EvidencePack = {
  rules: readonly string[];
  clinic: string;
  area: string;
  facts: Array<
    Pick<
      Fact,
      | "id"
      | "subject"
      | "source"
      | "cohort"
      | "group"
      | "question"
      | "measure"
      | "text"
    >
  >;
  questions: ReportQuestion[];
  /** R-04: the rules' nominated findings by id (N1, ...), with direction,
   * strength and evidence, never the rule's wording or jobs. */
  nominations: PackNomination[];
  excerpts: EvidenceExcerpt[];
  /** Characters of the pack as sent, a stand-in for its size. */
  chars: number;
};

export type PackNomination = {
  id: string;
  about: string;
  direction: "celah" | "kekuatan";
  strength: "PASTI" | "PENILAIAN" | "DUGAAN";
  evidence: string[];
};

export function buildEvidencePack(input: PackInputs): EvidencePack {
  const own = new RegExp(input.ownPattern, "i");
  const excerpts: EvidenceExcerpt[] = [];
  const add = (e: Omit<EvidenceExcerpt, "id">) => {
    if (!e.text.trim()) return;
    excerpts.push({
      id: `E${String(excerpts.length + 1).padStart(2, "0")}`,
      ...e,
    });
  };
  const byRepeat = <T>(list: Ask<T>[], code: string) =>
    list
      .filter((a) => a.code === code && a.result)
      .sort((a, b) => a.repeat - b.repeat);

  for (const q of input.questions) {
    const cg = byRepeat(input.chatgpt, q.code);
    const gg = byRepeat(input.google, q.code);
    if (q.named) {
      for (const a of cg.slice(0, NAMED_ANSWERS))
        add({
          kind: "chatgpt",
          question: q.code,
          repeat: a.repeat,
          text: squash(withoutImages(a.result!.markdown)).slice(0, NAMED_CHARS),
        });
      for (const a of gg
        .filter((a) => overview(a.result))
        .slice(0, NAMED_OVERVIEWS))
        add({
          kind: "google-ai",
          question: q.code,
          repeat: a.repeat,
          text: squash(overview(a.result)).slice(0, OVERVIEW_CHARS),
        });
      continue;
    }
    const named = cg.find((a) => own.test(withoutImages(a.result!.markdown)));
    if (named)
      add({
        kind: "chatgpt",
        question: q.code,
        repeat: named.repeat,
        text: windowAround(withoutImages(named.result!.markdown), own)!,
      });
    else if (cg[0])
      add({
        kind: "chatgpt",
        question: q.code,
        repeat: cg[0].repeat,
        text: squash(withoutImages(cg[0].result!.markdown)).slice(0, BEFORE),
      });
    const ai = gg.find((a) => own.test(overview(a.result)));
    if (ai)
      add({
        kind: "google-ai",
        question: q.code,
        repeat: ai.repeat,
        text: windowAround(overview(ai.result), own)!,
      });
  }

  let rupiah = 0;
  for (const [page, sentences] of Object.entries(input.site.rupiahSentences)) {
    for (const s of sentences) {
      if (rupiah >= RUPIAH_MAX) break;
      rupiah += 1;
      add({ kind: "site", url: page, text: s.slice(0, 240) });
    }
  }
  const area = input.area.toLowerCase().replace(/\s+/g, "-");
  const start = input.pages[0];
  const areaPages = input.pages
    .slice(1)
    .filter((p) => p.url.toLowerCase().includes(area))
    .slice(0, AREA_PAGES);
  for (const p of [start, ...areaPages].filter(Boolean))
    add({
      kind: "site",
      url: p.url,
      text: squash(`${p.title}. ${p.text}`).slice(0, PAGE_CHARS),
    });

  if (input.ownProfile) {
    const p = input.ownProfile as Record<string, unknown>;
    const pick = Object.fromEntries(
      ["title", "address", "category", "rating", "work_time", "phone", "url"]
        .filter((k) => p[k] !== undefined && p[k] !== null)
        .map((k) => [k, p[k]]),
    );
    add({ kind: "profile", text: JSON.stringify(pick) });
  }

  const facts = input.facts.map(
    ({ id, subject, source, cohort, group, question, measure, text }) => ({
      id,
      subject,
      source,
      cohort,
      group,
      question,
      measure,
      text,
    }),
  );
  const pack: EvidencePack = {
    rules: PACK_RULES,
    clinic: input.clinic,
    area: input.area,
    facts,
    questions: input.questions,
    nominations: input.nominations ?? [],
    excerpts,
    chars: 0,
  };
  pack.chars = JSON.stringify(pack).length;
  return pack;
}
