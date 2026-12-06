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
 * The quote check (`fact-refs.ts`), the phrase facts (`fact-book.ts`) and
 * the search (`cari`) read only this table. The E5 pack's 12,000-character
 * texts and its old counts are not used.
 */
import { answerText, pageText, squash } from "./answer-text";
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

/** True when `phrase` is in the row's text (spacing, case and Markdown
 * emphasis ignored, as in the quote check). */
export function holdsPhrase(row: EvidenceRow, phrase: string): boolean {
  const p = squash(phrase);
  return row.status === "terambil" && p !== "" && squash(row.text).includes(p);
}

export type SearchHit = {
  id: string;
  kind: EvidenceKind;
  label: string;
  /** The text around the phrase, squashed. */
  around: string;
};

/**
 * Spec 032 R-05: the code-side search ("cari") over the whole case, full
 * pages and answers and profiles. `found` lists where the phrase is;
 * `unread` lists the evidence that could not be searched because it was
 * never fetched (R-16: a "tidak ada" claim cannot rest on it).
 */
export function cari(
  table: EvidenceTable,
  phrase: string,
): { phrase: string; found: SearchHit[]; unread: string[] } {
  const p = squash(phrase);
  const found: SearchHit[] = [];
  const unread: string[] = [];
  for (const row of Object.values(table)) {
    if (row.status === "gagal") {
      unread.push(row.id);
      continue;
    }
    if (!p) continue;
    const text = squash(row.text);
    const at = text.indexOf(p);
    if (at < 0) continue;
    found.push({
      id: row.id,
      kind: row.kind,
      label: row.label,
      around: text.slice(Math.max(0, at - 60), at + p.length + 60),
    });
  }
  return { phrase, found, unread };
}
