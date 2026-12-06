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
import { answerText, bareAddresses, pageText, squash } from "./answer-text";
import type { Ask, ChatgptRaw, GoogleRaw } from "./count";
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

export function buildEvidenceTable(input: {
  chatgpt: Ask<ChatgptRaw>[];
  google: Ask<GoogleRaw>[];
  pages?: ReadPage[];
  profiles?: ProfileRow[];
}): EvidenceTable {
  const table: EvidenceTable = {};
  for (const ask of input.chatgpt) {
    const id = `C-${ask.code}-${ask.repeat}`;
    table[id] = {
      id,
      kind: "chatgpt",
      label: `ChatGPT, pertanyaan ${ask.code}`,
      status: ask.result ? "terambil" : "gagal",
      text: ask.result ? answerText(ask.result.markdown).body : "",
    };
  }
  for (const ask of input.google) {
    const id = `G-${ask.code}-${ask.repeat}`;
    const overviews = (ask.result?.items ?? []).filter(
      (i) => i.type === "ai_overview",
    );
    table[id] = {
      id,
      kind: "google",
      label: `Ringkasan AI Google, pertanyaan ${ask.code}`,
      status: !ask.result
        ? "gagal"
        : overviews.length
          ? "terambil"
          : "tidak_muncul",
      // Joined the way the fact book counts them (fact-book.ts).
      text: overviews.length
        ? answerText(overviews.map((i) => i.markdown ?? "").join("\n")).body
        : "",
    };
  }
  (input.pages ?? []).forEach((page, i) => {
    const id = `H-${i + 1}`;
    const failed = pageFailed(page.markdown);
    table[id] = {
      id,
      kind: "halaman",
      label: `halaman situs ${shortUrl(page.url)}`,
      status: failed ? "gagal" : "terambil",
      text: failed ? "" : pageText(page.markdown),
      url: page.url,
    };
  });
  (input.profiles ?? []).forEach((p, i) => {
    const id = `P-${i + 1}`;
    table[id] = {
      id,
      kind: "profil",
      label: `profil Google ${p.name}`,
      status: p.profile ? "terambil" : "gagal",
      text: p.profile ? profileText(p.profile) : "",
    };
  });
  return table;
}

/** A phrase that cannot be matched: empty, markup only, or too short to
 * prove anything once normalised. The caller sees it as an error, never as
 * "not found". */
export class PhraseError extends Error {
  constructor(readonly phrase: string) {
    super(`Spec 032 R-05: "${phrase}" is not a phrase that can be matched.`);
    this.name = "PhraseError";
  }
}

/** Fewer letters and digits than this prove nothing. */
const MIN_PHRASE_CHARS = 3;
const WORD_CHAR = /[\p{L}\p{N}]/u;
const DIGIT = /\d/;

/**
 * The one normal form both a phrase and a text take before matching (frasa
 * facts and `cari`): case, spacing and Markdown emphasis ignored, and a
 * price written "Rp 269.000" or "Rp. 269.000" reads "rp269.000".
 */
export function matchForm(text: string): string {
  return squash(text).replace(/(?<![\p{L}\p{N}])rp\.?\s*(?=\d)/gu, "rp");
}

/** A phrase in its normal form; throws `PhraseError` when it is empty or
 * too short after normalising. */
export function phraseNeedle(phrase: string): string {
  const needle = matchForm(phrase);
  const chars = needle.match(/[\p{L}\p{N}]/gu)?.length ?? 0;
  if (chars < MIN_PHRASE_CHARS) throw new PhraseError(phrase);
  return needle;
}

/**
 * Where `needle` (a `phraseNeedle`) stands in `text` (a `matchForm`) as a
 * whole: no letter or digit may continue it on either side, and a number
 * may not continue as a larger number ("269.000" is not in "269.000.000",
 * "250.000" is not in "1.250.000"). -1 when it does not.
 */
export function findPhrase(text: string, needle: string): number {
  const startsDigit = DIGIT.test(needle[0]);
  const endsDigit = DIGIT.test(needle[needle.length - 1]);
  for (
    let at = text.indexOf(needle);
    at >= 0;
    at = text.indexOf(needle, at + 1)
  ) {
    const end = at + needle.length;
    const before = text[at - 1] ?? "";
    const after = text[end] ?? "";
    if (WORD_CHAR.test(needle[0]) && WORD_CHAR.test(before)) continue;
    if (WORD_CHAR.test(needle[needle.length - 1]) && WORD_CHAR.test(after))
      continue;
    if (startsDigit && /[.,]/.test(before) && DIGIT.test(text[at - 2] ?? ""))
      continue;
    if (endsDigit && /[.,]/.test(after) && DIGIT.test(text[end + 1] ?? ""))
      continue;
    return at;
  }
  return -1;
}

/** True when `phrase` stands whole in the row's text (`findPhrase`).
 * Throws `PhraseError` for a phrase that cannot be matched. */
export function holdsPhrase(
  row: { status: FetchStatus; text: string },
  phrase: string,
): boolean {
  const needle = phraseNeedle(phrase);
  return (
    row.status === "terambil" && findPhrase(matchForm(row.text), needle) >= 0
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
};

/** Every string and number in a profile, with the opening hours as text. */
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
    }> | null) ?? [])
      out.push(`${day} ${hm(s.open)}–${hm(s.close)}`);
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
}): SearchDoc[] {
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
    return { ...row, status, text };
  });
  (input.sitePages ?? []).forEach((p, i) => {
    const text = (p.text ?? "").trim();
    docs.push({
      id: `S-${i + 1}`,
      kind: "situs",
      label: `halaman situs ${shortUrl(p.url)}`,
      status: text ? "terambil" : "gagal",
      text,
    });
  });
  return docs;
}

export type SearchHit = {
  id: string;
  kind: SearchDoc["kind"];
  label: string;
  /** The text around the phrase, in its normal form. */
  around: string;
};

/**
 * Spec 032 R-05: the code-side search ("cari") over the whole case
 * (`buildSearchIndex`; an evidence table alone searches less). `found`
 * lists where the phrase stands whole (`findPhrase`); `unread` lists what
 * could not be searched because it was never fetched (R-16: a "tidak ada"
 * claim cannot rest on it). Throws `PhraseError` for a phrase that cannot
 * be matched, so an empty phrase is never "not found".
 */
export function cari(
  docs: SearchDoc[] | EvidenceTable,
  phrase: string,
): { phrase: string; found: SearchHit[]; unread: string[] } {
  const needle = phraseNeedle(phrase);
  const found: SearchHit[] = [];
  const unread: string[] = [];
  for (const doc of Array.isArray(docs) ? docs : Object.values(docs)) {
    if (doc.status === "gagal") {
      unread.push(doc.id);
      continue;
    }
    const text = matchForm(doc.text);
    const at = findPhrase(text, needle);
    if (at < 0) continue;
    found.push({
      id: doc.id,
      kind: doc.kind,
      label: doc.label,
      around: text.slice(Math.max(0, at - 60), at + needle.length + 60),
    });
  }
  return { phrase, found, unread };
}
