/**
 * Spec 032 R-05, R-08, R-16 (PR E1): the one evidence table of a `fakta`
 * order, built from the frozen case. Every evidence id the investigator can
 * quote or search has one row here, with its full text (never cut), the kind
 * of source, the label the report prints, and whether it was fetched:
 *
 * - `C-<kode>-<putaran>`: a ChatGPT answer;
 * - `G-<kode>-<putaran>`: a Google AI Overview ("tidak_muncul" when none
 *   showed);
 * - `H-<n>`: a page read for the recipe, in the order of `recipe-pages`
 *   (the same numbers as the E5 evidence pack);
 * - `P-<n>`: a Google business profile, in the order of `profiles` (P-1 is
 *   the clinic's own).
 *
 * The quote check (`fact-refs.ts`) and the phrase facts (`fact-book.ts`)
 * read only this table; the search (`cari`) reads a wider index built from
 * the same frozen records (`buildSearchIndex`). The E5 pack's 12,000-character
 * texts and its old counts are not used.
 */
import { answerText, bareAddresses, pageText } from "./answer-text";
import {
  approxCovers,
  wordsCover,
  namesValue,
  readNumbers,
  readValue,
  valuesInPhrase,
  type NumberMention,
} from "./numbers";
import {
  findTokens,
  PhraseError,
  phraseTokens,
  tokenize,
} from "./phrase-match";
import type { Ask, ChatgptRaw, GoogleRaw, ReportQuestion } from "./count";
import { pageFailed, type ProfileRow, type ReadPage } from "./recipe-evidence";

export type EvidenceKind = "chatgpt" | "google" | "halaman" | "profil";

/** `gagal`: asked or read, but nothing came back (R-16: such data only
 * appears in the limits section). `tidak_muncul`: a Google search with no
 * AI Overview; it came back, there is just nothing to quote. */
export type FetchStatus = "terambil" | "gagal" | "tidak_muncul";

export type EvidenceRow = {
  id: string;
  kind: EvidenceKind;
  /** Where it comes from, as the report prints it after a quote. */
  label: string;
  status: FetchStatus;
  /** The full cleaned text; "" unless `terambil`. */
  text: string;
  /** Every number in `text`, read once (`numbers.ts`): prices, ratings,
   * other numbers and ambiguous ones, with their places. */
  numbers: NumberMention[];
  url?: string;
};

export type EvidenceTable = Record<string, EvidenceRow>;

/** A page address without the scheme, "www." or a trailing slash. */
export function shortUrl(url: string): string {
  return url
    .replace(/^https?:\/\/(?:www\.)?/i, "")
    .replace(/[?#].*$/, "")
    .replace(/\/$/, "");
}

/** The text of a profile that can be quoted: the fields a report names. */
function profileText(profile: Record<string, unknown>): string {
  const lines: string[] = [];
  const str = (v: unknown) => (typeof v === "string" && v.trim() ? v : null);
  for (const key of ["title", "category", "address", "description"]) {
    const v = str(profile[key]);
    if (v) lines.push(v);
  }
  const extra = profile.additional_categories;
  if (Array.isArray(extra) && extra.length)
    lines.push(extra.filter((x) => typeof x === "string").join(", "));
  const rating = profile.rating as
    { value?: unknown; votes_count?: unknown } | null | undefined;
  if (typeof rating?.value === "number")
    lines.push(
      `Rating ${String(rating.value).replace(".", ",")} dari 5` +
        (typeof rating.votes_count === "number"
          ? ` (${rating.votes_count} ulasan)`
          : ""),
    );
  return lines.join("\n");
}

/** Where an answer comes from, as a clinic owner reads it: the question's
 * own words, never its internal code (Fable, PR #264). The code stands in
 * only when the question text is not known. */
function askedFor(
  questions: ReportQuestion[] | undefined,
  code: string,
): string {
  const text = questions?.find((q) => q.code === code)?.text?.trim();
  return text ? `untuk “${text}”` : `pertanyaan ${code}`;
}

/** A row with its numbers read from its text. */
function withNumbers(row: Omit<EvidenceRow, "numbers">): EvidenceRow {
  return { ...row, numbers: readNumbers(row.id, row.text) };
}

export function buildEvidenceTable(input: {
  /** The frozen questions, for readable source labels. */
  questions?: ReportQuestion[];
  chatgpt: Ask<ChatgptRaw>[];
  google: Ask<GoogleRaw>[];
  pages?: ReadPage[];
  profiles?: ProfileRow[];
}): EvidenceTable {
  const table: EvidenceTable = {};
  for (const ask of input.chatgpt) {
    const id = `C-${ask.code}-${ask.repeat}`;
    table[id] = withNumbers({
      id,
      kind: "chatgpt",
      label: `ChatGPT, ${askedFor(input.questions, ask.code)}`,
      status: ask.result ? "terambil" : "gagal",
      text: ask.result ? answerText(ask.result.markdown).body : "",
    });
  }
  for (const ask of input.google) {
    const id = `G-${ask.code}-${ask.repeat}`;
    const overviews = (ask.result?.items ?? []).filter(
      (i) => i.type === "ai_overview",
    );
    table[id] = withNumbers({
      id,
      kind: "google",
      label: `Ringkasan AI Google, ${askedFor(input.questions, ask.code)}`,
      status: !ask.result
        ? "gagal"
        : overviews.length
          ? "terambil"
          : "tidak_muncul",
      // Joined the way the fact book counts them (fact-book.ts).
      text: overviews.length
        ? answerText(overviews.map((i) => i.markdown ?? "").join("\n")).body
        : "",
    });
  }
  (input.pages ?? []).forEach((page, i) => {
    const id = `H-${i + 1}`;
    const failed = pageFailed(page.markdown);
    table[id] = withNumbers({
      id,
      kind: "halaman",
      label: `halaman situs ${shortUrl(page.url)}`,
      status: failed ? "gagal" : "terambil",
      text: failed ? "" : pageText(page.markdown),
      url: page.url,
    });
  });
  (input.profiles ?? []).forEach((p, i) => {
    const id = `P-${i + 1}`;
    table[id] = withNumbers({
      id,
      kind: "profil",
      label: `profil Google ${p.name}`,
      status: p.profile ? "terambil" : "gagal",
      text: p.profile ? profileText(p.profile) : "",
    });
  });
  return table;
}

export { PhraseError } from "./phrase-match";

/** The tokens of a row's or document's text, cut once per object (the
 * text of a row never changes once built). */
const TOKENS = new WeakMap<object, ReturnType<typeof tokenize>>();
function tokensOf(row: { text: string }): ReturnType<typeof tokenize> {
  let t = TOKENS.get(row);
  if (!t) {
    t = tokenize(row.text);
    TOKENS.set(row, t);
  }
  return t;
}

/** True when `phrase` stands in the row's text (`phrase-match.ts`: numbers
 * by value, words whole). Throws `PhraseError` for a phrase that cannot be
 * matched. */
export function holdsPhrase(
  row: { status: FetchStatus; text: string },
  phrase: string,
): boolean {
  const tokens = phraseTokens(phrase);
  return (
    row.status === "terambil" &&
    findTokens(tokensOf(row).tokens, tokens) !== null
  );
}

/** One searchable text of the frozen case. Wider than the evidence table:
 * it also holds what may be searched but not quoted (link labels and
 * addresses in answers, map titles, every profile field, the clinic's
 * crawled pages). */
export type SearchDoc = {
  id: string;
  kind: EvidenceKind | "situs";
  label: string;
  status: FetchStatus;
  text: string;
  /** Every number in `text`, read once (`numbers.ts`). */
  numbers: NumberMention[];
};

/** The search index of a whole frozen case. Only `buildSearchIndex` makes
 * one, so `cari` can never be handed the evidence table alone. */
export type SearchIndex = {
  readonly kind: "search-index";
  readonly docs: readonly SearchDoc[];
};

const DAY_NAMES: Record<string, string> = {
  monday: "senin",
  tuesday: "selasa",
  wednesday: "rabu",
  thursday: "kamis",
  friday: "jumat",
  saturday: "sabtu",
  sunday: "minggu",
};

/** Every string and number in a profile, with the opening hours as text
 * under the English and the Indonesian day names. */
function profileFields(profile: Record<string, unknown>): string[] {
  const out: string[] = [];
  const walk = (v: unknown) => {
    if (typeof v === "string" || typeof v === "number") out.push(String(v));
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") Object.values(v).forEach(walk);
  };
  walk(profile);
  const table = (
    profile.work_time as
      { work_hours?: { timetable?: Record<string, unknown> } } | undefined
  )?.work_hours?.timetable;
  const hm = (x?: { hour?: number; minute?: number }) =>
    `${String(x?.hour ?? 0).padStart(2, "0")}.${String(x?.minute ?? 0).padStart(2, "0")}`;
  for (const [day, slots] of Object.entries(table ?? {}))
    for (const s of (slots as Array<{
      open?: { hour?: number; minute?: number };
      close?: { hour?: number; minute?: number };
    }> | null) ?? []) {
      const hours = `${hm(s.open)}–${hm(s.close)}`;
      out.push(`${day} ${hours}`);
      if (DAY_NAMES[day]) out.push(`${DAY_NAMES[day]} ${hours}`);
    }
  return out;
}

/**
 * Spec 032 R-05: the search index over the whole frozen case. Every row of
 * the evidence table, widened with its links, addresses and map titles;
 * every profile field; and every crawled page of the clinic's site
 * (`S-n`, in the order of the `page` records). A page with no text is
 * `gagal` (it could not be searched).
 */
export function buildSearchIndex(input: {
  table: EvidenceTable;
  chatgpt: Ask<ChatgptRaw>[];
  google: Ask<GoogleRaw>[];
  profiles?: ProfileRow[];
  sitePages?: Array<{ url: string; text: string | null }>;
}): SearchIndex {
  const extra = new Map<string, string[]>();
  const add = (id: string, parts: Array<string | null | undefined>) =>
    extra.set(id, [
      ...(extra.get(id) ?? []),
      ...parts.filter((p): p is string => !!p),
    ]);
  for (const a of input.chatgpt) {
    if (!a.result) continue;
    const t = answerText(a.result.markdown);
    add(`C-${a.code}-${a.repeat}`, [
      t.linkLabels,
      ...t.urls,
      ...bareAddresses(a.result.markdown),
      ...(a.result.sources ?? []).map((s) => s.url),
      ...(a.result.items ?? [])
        .filter((i) => i.type === "chat_gpt_local_businesses")
        .flatMap((i) => i.items ?? [])
        .map((e) => e.title),
    ]);
  }
  for (const a of input.google) {
    const items = a.result?.items ?? [];
    const overviews = items.filter((i) => i.type === "ai_overview");
    const t = answerText(overviews.map((i) => i.markdown ?? "").join("\n"));
    add(`G-${a.code}-${a.repeat}`, [
      t.linkLabels,
      ...t.urls,
      ...overviews.flatMap((i) => bareAddresses(i.markdown)),
      ...overviews.flatMap((i) =>
        (
          (i.references as
            | Array<{ url?: string; title?: string; source?: string }>
            | undefined) ?? []
        ).flatMap((r) => [r.url, r.title, r.source]),
      ),
      ...items.filter((i) => i.type === "local_pack").map((i) => i.title),
    ]);
  }
  (input.profiles ?? []).forEach((p, i) => {
    if (p.profile) add(`P-${i + 1}`, profileFields(p.profile));
  });
  const docs: SearchDoc[] = Object.values(input.table).map((row) => {
    const more = extra.get(row.id) ?? [];
    const text = [row.text, ...more].filter(Boolean).join("\n");
    // A Google search with no AI Overview may still have a map to search.
    const status =
      row.status === "tidak_muncul" && more.length ? "terambil" : row.status;
    return {
      id: row.id,
      kind: row.kind,
      label: row.label,
      status,
      text,
      numbers: more.length ? readNumbers(row.id, text) : row.numbers,
    };
  });
  (input.sitePages ?? []).forEach((p, i) => {
    const text = (p.text ?? "").trim();
    docs.push({
      id: `S-${i + 1}`,
      kind: "situs",
      label: `halaman situs ${shortUrl(p.url)}`,
      status: text ? "terambil" : "gagal",
      text,
      numbers: readNumbers(`S-${i + 1}`, text),
    });
  });
  return { kind: "search-index", docs };
}

export type SearchHit = {
  id: string;
  kind: SearchDoc["kind"];
  label: string;
  /** The text around the phrase or value. */
  around: string;
};

/** A price or a rating asked of `cari`. */
export type ValueQuery = { kind: "harga" | "rating"; value: number };

/**
 * What a `cari` query asks for: a value (`harga:…`, `rating:…`, or a phrase
 * that is one price or rating and nothing else) or a text phrase. A phrase
 * that mixes words with a price or a rating is an error: values are found
 * by value, words by text, never both in one query.
 */
export function searchQuery(query: string): ValueQuery | { text: string } {
  const key = /^\s*(harga|rating)\s*:(.+)$/i.exec(query);
  if (key) {
    const kind = key[1].toLowerCase() as "harga" | "rating";
    const value = readValue(kind, key[2]);
    if (value === undefined) throw new PhraseError(query);
    return { kind, value };
  }
  // No price or rating: a text search. `phraseTokens` accepts digits only
  // for a phone number, a clock time or a year (matched by spelling) and
  // throws for any other number (a bare "2100000").
  const values = valuesInPhrase(query).filter((m) => !m.words);
  if (values.length === 0) {
    phraseTokens(query);
    return { text: query };
  }
  // One price or rating alone is a value search; with words it is an
  // error, never a text match.
  const [m] = values;
  const rest = (query.slice(0, m.start) + query.slice(m.end)).trim();
  const kinds =
    m.kind === "ambigu" ? (m.could ?? []) : [m.kind as "harga" | "rating"];
  if (
    values.length === 1 &&
    !m.range &&
    !/[\p{L}\p{N}]/u.test(rest) &&
    kinds.length === 1
  )
    return { kind: kinds[0], value: m.low };
  throw new PhraseError(query, "nilai");
}

const around = (text: string, start: number, end: number) =>
  text
    .slice(Math.max(0, start - 60), end + 60)
    .replace(/\s+/g, " ")
    .trim();

/**
 * Spec 032 R-05: the code-side search ("cari") over the whole frozen case;
 * it takes only a `SearchIndex` (`buildSearchIndex`).
 *
 * - A text phrase: `found` lists where it stands (`phrase-match.ts`: words
 *   whole, other numbers by value).
 * - A price or a rating (`harga:650000`, `rating:4,9`, or "Rp650.000"
 *   alone): `found` lists every document with that value alone or as a
 *   range end (`numbers.ts`); `uncertain` lists documents with an
 *   ambiguous number that could be it. A "tidak ada" claim needs both
 *   empty.
 *
 * `unread` lists what could not be searched because it was never fetched
 * (R-16: a "tidak ada" claim cannot rest on it). Throws `PhraseError` for a
 * phrase that cannot be matched (empty, too short, or words mixed with a
 * price or rating), so it is never "not found".
 */
export function cari(
  index: SearchIndex,
  phrase: string,
): {
  phrase: string;
  found: SearchHit[];
  uncertain: SearchHit[];
  unread: string[];
} {
  const query = searchQuery(phrase);
  const wanted = "text" in query ? phraseTokens(query.text) : null;
  const found: SearchHit[] = [];
  const uncertain: SearchHit[] = [];
  const unread: string[] = [];
  for (const doc of index.docs) {
    if (doc.status === "gagal") {
      unread.push(doc.id);
      continue;
    }
    const hit = (start: number, end: number): SearchHit => ({
      id: doc.id,
      kind: doc.kind,
      label: doc.label,
      around: around(doc.text, start, end),
    });
    if (wanted) {
      const { text, tokens } = tokensOf(doc);
      const at = findTokens(tokens, wanted);
      if (at)
        found.push({
          id: doc.id,
          kind: doc.kind,
          label: doc.label,
          around: text.slice(Math.max(0, at.start - 60), at.end + 60),
        });
      continue;
    }
    const { kind, value } = query as ValueQuery;
    const sure = doc.numbers.find(
      (m) => m.kind === kind && namesValue(m, kind, value),
    );
    if (sure) {
      found.push(hit(sure.start, sure.end));
      continue;
    }
    // An ambiguous number, or an "-an" price ("Rp2,9 jutaan"), that could
    // be the value.
    const maybe = doc.numbers.find(
      (m) =>
        (m.kind === "ambigu" && namesValue(m, kind, value)) ||
        (kind === "harga" && (approxCovers(m, value) || wordsCover(m, value))),
    );
    if (maybe) uncertain.push(hit(maybe.start, maybe.end));
  }
  return { phrase, found, uncertain, unread };
}
