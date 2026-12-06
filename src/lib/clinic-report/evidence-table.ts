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
import { findTokens, phraseTokens, tokenize } from "./phrase-match";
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
    table[id] = {
      id,
      kind: "chatgpt",
      label: `ChatGPT, ${askedFor(input.questions, ask.code)}`,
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

export { PhraseError } from "./phrase-match";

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
    findTokens(tokenize(row.text).tokens, tokens) !== null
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
  return { kind: "search-index", docs };
}

export type SearchHit = {
  id: string;
  kind: SearchDoc["kind"];
  label: string;
  /** The text around the phrase, squashed. */
  around: string;
};

/**
 * Spec 032 R-05: the code-side search ("cari") over the whole frozen case;
 * it takes only a `SearchIndex` (`buildSearchIndex`). `found` lists where
 * the phrase stands (`phrase-match.ts`: numbers by value, words whole);
 * `unread` lists what could not be searched because it was never fetched
 * (R-16: a "tidak ada" claim cannot rest on it). Throws `PhraseError` for a
 * phrase that cannot be matched, so an empty phrase is never "not found".
 */
export function cari(
  index: SearchIndex,
  phrase: string,
): { phrase: string; found: SearchHit[]; unread: string[] } {
  const wanted = phraseTokens(phrase);
  const found: SearchHit[] = [];
  const unread: string[] = [];
  for (const doc of index.docs) {
    if (doc.status === "gagal") {
      unread.push(doc.id);
      continue;
    }
    const { text, tokens } = tokenize(doc.text);
    const at = findTokens(tokens, wanted);
    if (!at) continue;
    found.push({
      id: doc.id,
      kind: doc.kind,
      label: doc.label,
      around: text.slice(Math.max(0, at.start - 60), at.end + 60),
    });
  }
  return { phrase, found, unread };
}
