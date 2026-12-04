/**
 * Spec 029 R-07: every ChatGPT and Google number in the clinic report,
 * computed by code from the raw provider results. A port of
 * `experiments/report-format-baru/jalur/hitung.py`, checked against the
 * verified Estetika numbers (`count.test.ts`).
 *
 * Counting rules:
 * - "Names the clinic" means the name appears in the answer text or in the
 *   local-business list ChatGPT shows. Image captions do not count.
 * - Spec 031 D1: the two are also kept apart. "Text" is the answer text only;
 *   "card" is the local-business list ChatGPT shows beside it. The report
 *   says "disebut" for text and names the cards separately.
 * - One answer counts once per brand.
 */

export interface ClinicIdentity {
  /** Display name, e.g. "Estetika Dental Clinic". */
  name: string;
  /** Case-insensitive pattern that finds the clinic's brand in text. */
  brandPattern: string;
  /** The clinic's own domain, e.g. "estetikadental.com". */
  domain: string;
  /** Instagram handle without "@", when known. */
  instagram?: string;
}

export interface BrandPattern {
  brand: string;
  pattern: string;
}

export interface ReportQuestion {
  /** Group letter and number, e.g. "T1". The letter is the decision step. */
  code: string;
  text: string;
  named: boolean;
}

/** The parts of a DataForSEO ChatGPT scraper result this module reads. */
export interface ChatgptRaw {
  markdown?: string | null;
  items?: Array<{
    type?: string;
    items?: Array<{
      title?: string | null;
      rating?: { value?: number | null; votes_count?: number | null } | null;
    }> | null;
  }> | null;
  sources?: Array<{ url?: string | null }> | null;
}

/** The parts of a DataForSEO Google organic result this module reads. */
export interface GoogleItem {
  type?: string;
  markdown?: string | null;
  title?: string | null;
  website_name?: string | null;
  breadcrumb?: string | null;
  rank_group?: number | null;
  [key: string]: unknown;
}

export interface GoogleRaw {
  items?: GoogleItem[] | null;
}

export interface Ask<T> {
  code: string;
  /** 1-based repeat number. */
  repeat: number;
  /** Null when the call failed after its retries. */
  result: T | null;
}

/** Decision-step groups for unnamed questions, by code letter. */
export const QUESTION_GROUPS: Record<string, string> = {
  T: "Tempat",
  P: "Perawatan",
  H: "Harga",
  A: "Asuransi, akreditasi, dan cicilan",
  L: "Layanan yang ditonjolkan situs",
};

export interface ChatgptRow {
  code: string;
  repeat: number;
  named: boolean;
  mentions: boolean;
  /** Spec 031 D1: the name is in the answer text (captions excluded). */
  textMentions: boolean;
  /** Spec 031 D1: the name is in the local-business list (cards). */
  cardMentions: boolean;
  listPosition: number | null;
  brands: string[];
  sources: string[];
  ownSiteSources: string[];
  localList: Array<{
    name: string | null;
    rating: number | null;
    reviews: number | null;
  }>;
}

export interface GoogleRow {
  code: string;
  repeat: number;
  named: boolean;
  aiShown: boolean;
  aiMentions: boolean;
  aiBrands: string[];
  mapPack: string[];
  mapMentions: boolean;
  mapBrands: string[];
  ownSiteTop10: number[];
  instagramTop10: number[];
}

type Tally = Array<[string, number]>;

export interface GroupCount {
  questions: number;
  answers: number;
  [key: string]: number;
}

export interface CountedFacts {
  clinic: string;
  chatgpt: {
    answers: number;
    unnamedAnswers: number;
    unnamedMentions: number;
    unnamedQuestionsMentioned: number;
    unnamedQuestions: number;
    namedAnswers: number;
    namedMentions: number;
    namedCiteOwnSite: number;
    unnamedCiteOwnSite: number;
    ownPagesCitedUnnamed: Tally;
    byGroup: Record<string, GroupCount>;
    brandsUnnamed: Tally;
  };
  google: {
    pages: number;
    unnamedPages: number;
    aiShownUnnamed: number;
    aiMentionsUnnamed: number;
    aiShownNamed: number;
    aiMentionsNamed: number;
    mapShownUnnamed: number;
    mapMentionsUnnamed: number;
    mapSizes: Record<string, number>;
    ownSiteTop10Unnamed: number;
    instagramTop10Unnamed: Array<[string, number, number[]]>;
    byGroup: Record<string, GroupCount>;
    brandsMap: Tally;
    brandsAi: Tally;
  };
  byQuestion: Record<
    string,
    {
      question: string;
      named: boolean;
      chatgptMentions: number;
      /** Spec 031 D1: answers naming the clinic in the text. */
      chatgptTextMentions: number;
      /** Spec 031 D1: answers showing the clinic in the local-business list. */
      chatgptCardMentions: number;
      chatgptAnswers: number;
      listPositions: Array<number | null>;
      aiShown: number;
      aiMentions: number;
      googlePages: number;
      mapMentions: number;
    }
  >;
}

const IMAGE_MARKDOWN = /!\[[^\]]*\]\([^)]*\)/g;

/** Answer text without image captions (`![caption](url)`). */
export function withoutImages(markdown: string | null | undefined): string {
  return (markdown ?? "").replace(IMAGE_MARKDOWN, "");
}

function finder(pattern: string): RegExp {
  return new RegExp(pattern, "i");
}

function brandsIn(text: string, brands: BrandPattern[]): string[] {
  const found = new Set<string>();
  for (const b of brands) if (finder(b.pattern).test(text)) found.add(b.brand);
  return [...found].sort();
}

/** Counts in first-seen order, then by count, highest first (stable). */
function tally(values: Iterable<string>): Tally {
  const counts = new Map<string, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1]);
}

function collectAiText(items: GoogleItem[]): string {
  return items
    .filter((i) => i.type === "ai_overview")
    .map((i) => i.markdown ?? "")
    .join("");
}

export function chatgptRows(
  clinic: ClinicIdentity,
  brands: BrandPattern[],
  questions: ReportQuestion[],
  asks: Ask<ChatgptRaw>[],
): ChatgptRow[] {
  const own = finder(clinic.brandPattern);
  const named = new Map(questions.map((q) => [q.code, q.named]));
  const rows: ChatgptRow[] = [];
  for (const ask of sortAsks(asks)) {
    if (!ask.result) continue;
    const h = ask.result;
    const md = withoutImages(h.markdown);
    const local = (h.items ?? [])
      .filter((i) => i.type === "chat_gpt_local_businesses")
      .flatMap((i) => i.items ?? []);
    const text = md + "\n" + local.map((e) => e.title ?? "").join("\n");
    const sources = (h.sources ?? []).map((s) =>
      (s.url ?? "").replace(/\?utm_source=chatgpt\.com$/, ""),
    );
    const index = local.findIndex((e) => own.test(e.title ?? ""));
    rows.push({
      code: ask.code,
      repeat: ask.repeat,
      named: named.get(ask.code) ?? false,
      mentions: own.test(text),
      textMentions: own.test(md),
      cardMentions: index >= 0,
      listPosition: index >= 0 ? index + 1 : null,
      brands: brandsIn(text, brands),
      sources,
      ownSiteSources: sources.filter((s) => s.includes(clinic.domain)),
      localList: local.map((e) => ({
        name: e.title ?? null,
        rating: e.rating?.value ?? null,
        reviews: e.rating?.votes_count ?? null,
      })),
    });
  }
  return rows;
}

export function googleRows(
  clinic: ClinicIdentity,
  brands: BrandPattern[],
  questions: ReportQuestion[],
  asks: Ask<GoogleRaw>[],
): GoogleRow[] {
  const own = finder(clinic.brandPattern);
  const named = new Map(questions.map((q) => [q.code, q.named]));
  const instagram = clinic.instagram?.toLowerCase();
  const rows: GoogleRow[] = [];
  for (const ask of sortAsks(asks)) {
    if (!ask.result) continue;
    const items = ask.result.items ?? [];
    const aiText = collectAiText(items);
    const mapPack = items
      .filter((i) => i.type === "local_pack")
      .map((i) => i.title ?? "");
    const top10 = items
      .filter((i) => i.type === "organic" && (i.rank_group ?? 99) <= 10)
      .map((i) => ({
        site: (i.website_name ?? "") + (i.breadcrumb ?? ""),
        name: i.website_name ?? "",
        rank: i.rank_group ?? 99,
      }));
    rows.push({
      code: ask.code,
      repeat: ask.repeat,
      named: named.get(ask.code) ?? false,
      aiShown: aiText.trim().length > 0,
      aiMentions: own.test(aiText),
      aiBrands: brandsIn(aiText, brands),
      mapPack,
      mapMentions: mapPack.some((t) => own.test(t)),
      mapBrands: brands
        .filter((b) => mapPack.some((t) => finder(b.pattern).test(t)))
        .map((b) => b.brand)
        .filter((v, i, a) => a.indexOf(v) === i)
        .sort(),
      ownSiteTop10: top10
        .filter((x) => x.site.includes(clinic.domain))
        .map((x) => x.rank),
      instagramTop10: instagram
        ? top10
            .filter((x) => x.name.toLowerCase().includes(instagram))
            .map((x) => x.rank)
        : [],
    });
  }
  return rows;
}

/** File order of the Python original: by code, then repeat. */
function sortAsks<T>(asks: Ask<T>[]): Ask<T>[] {
  return [...asks].sort((a, b) =>
    a.code === b.code ? a.repeat - b.repeat : a.code < b.code ? -1 : 1,
  );
}

function byGroup<R extends { named: boolean; code: string }>(
  rows: R[],
  keys: Array<keyof R & string>,
): Record<string, GroupCount> {
  const out: Record<string, GroupCount> = {};
  for (const [letter, name] of Object.entries(QUESTION_GROUPS)) {
    const rs = rows.filter((r) => !r.named && r.code.startsWith(letter));
    const entry: GroupCount = {
      questions: new Set(rs.map((r) => r.code)).size,
      answers: rs.length,
    };
    for (const k of keys) entry[k] = rs.filter((r) => Boolean(r[k])).length;
    out[name] = entry;
  }
  return out;
}

export function countFacts(
  clinic: ClinicIdentity,
  brands: BrandPattern[],
  questions: ReportQuestion[],
  chatgptAsks: Ask<ChatgptRaw>[],
  googleAsks: Ask<GoogleRaw>[],
): { facts: CountedFacts; chatgpt: ChatgptRow[]; google: GoogleRow[] } {
  const cg = chatgptRows(clinic, brands, questions, chatgptAsks);
  const gg = googleRows(clinic, brands, questions, googleAsks);
  const unnamed = cg.filter((r) => !r.named);
  const named = cg.filter((r) => r.named);
  const gUnnamed = gg.filter((r) => !r.named);
  const gNamed = gg.filter((r) => r.named);
  const sum = <R>(rs: R[], f: (r: R) => boolean) => rs.filter(f).length;

  const byQuestion: CountedFacts["byQuestion"] = {};
  for (const q of questions) {
    const c = cg.filter((r) => r.code === q.code);
    const g = gg.filter((r) => r.code === q.code);
    byQuestion[q.code] = {
      question: q.text,
      named: q.named,
      chatgptMentions: sum(c, (r) => r.mentions),
      chatgptTextMentions: sum(c, (r) => r.textMentions),
      chatgptCardMentions: sum(c, (r) => r.cardMentions),
      chatgptAnswers: c.length,
      listPositions: c.map((r) => r.listPosition),
      aiShown: sum(g, (r) => r.aiShown),
      aiMentions: sum(g, (r) => r.aiMentions),
      googlePages: g.length,
      mapMentions: sum(g, (r) => r.mapMentions),
    };
  }

  const mapSizes: Record<string, number> = {};
  for (const r of gUnnamed) {
    if (!r.mapPack.length) continue;
    const k = String(r.mapPack.length);
    mapSizes[k] = (mapSizes[k] ?? 0) + 1;
  }

  const facts: CountedFacts = {
    clinic: clinic.name,
    chatgpt: {
      answers: cg.length,
      unnamedAnswers: unnamed.length,
      unnamedMentions: sum(unnamed, (r) => r.mentions),
      unnamedQuestionsMentioned: new Set(
        unnamed.filter((r) => r.mentions).map((r) => r.code),
      ).size,
      unnamedQuestions: new Set(unnamed.map((r) => r.code)).size,
      namedAnswers: named.length,
      namedMentions: sum(named, (r) => r.mentions),
      namedCiteOwnSite: sum(named, (r) => r.ownSiteSources.length > 0),
      unnamedCiteOwnSite: sum(unnamed, (r) => r.ownSiteSources.length > 0),
      ownPagesCitedUnnamed: tally(
        unnamed.flatMap((r) => [...new Set(r.ownSiteSources)]),
      ),
      byGroup: byGroup(unnamed, ["mentions"]),
      brandsUnnamed: tally(unnamed.flatMap((r) => r.brands)),
    },
    google: {
      pages: gg.length,
      unnamedPages: gUnnamed.length,
      aiShownUnnamed: sum(gUnnamed, (r) => r.aiShown),
      aiMentionsUnnamed: sum(gUnnamed, (r) => r.aiMentions),
      aiShownNamed: sum(gNamed, (r) => r.aiShown),
      aiMentionsNamed: sum(gNamed, (r) => r.aiMentions),
      mapShownUnnamed: sum(gUnnamed, (r) => r.mapPack.length > 0),
      mapMentionsUnnamed: sum(gUnnamed, (r) => r.mapMentions),
      mapSizes,
      ownSiteTop10Unnamed: sum(gUnnamed, (r) => r.ownSiteTop10.length > 0),
      instagramTop10Unnamed: gUnnamed
        .filter((r) => r.instagramTop10.length > 0)
        .map((r) => [r.code, r.repeat, r.instagramTop10]),
      byGroup: byGroup(gUnnamed, ["aiShown", "aiMentions", "mapMentions"]),
      brandsMap: tally(gUnnamed.flatMap((r) => r.mapBrands)),
      brandsAi: tally(gUnnamed.flatMap((r) => r.aiBrands)),
    },
    byQuestion,
  };
  return { facts, chatgpt: cg, google: gg };
}
