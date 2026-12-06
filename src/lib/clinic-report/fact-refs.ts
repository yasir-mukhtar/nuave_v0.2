/**
 * Spec 032 R-05, R-08: fact references in model text, filled by code.
 *
 * - `{{kunci}}`    renders "x dari y"; `{{kunci|x}}` x alone; `{{kunci|y}}` y alone
 * - `{{kutip:C-P2-3:"teks"}}` a quote; it must appear in that evidence's
 *   full text in the evidence table (`evidence-table.ts`: `C-`, `G-`, `H-`,
 *   `P-`), and code writes where it comes from from the same table
 * - `{{chatgpt.frasa:gigi palsu}}` how many answers hold that exact text
 *   (words; a phrase with a price or a rating is unknown)
 * - `{{jawaban.harga:650000}}`, `{{chatgpt.rating:4,9}}` how many answers
 *   name that price or rating, by value (`numbers.ts`)
 *
 * Problems that hold a report: an unknown reference, a zero denominator, a
 * quote not in the evidence it names, a count typed outside a reference, and
 * an absolute word without its own matching reference.
 */
import { squash } from "./answer-text";
import { lookupFact, unknownHint, type FactBook } from "./fact-book";

const REF = /\{\{([^{}|:"]+(?::[^{}|"]+)?)(?:\s*\|\s*([xy]))?\s*\}\}/g;
const QUOTE = /\{\{kutip:([A-Z]-[A-Z0-9]+(?:-\d+)?):"([^"{}]*)"\}\}/g;
/** A quote shorter than this proves nothing. */
const MIN_QUOTE = 8;
const UNIT = "satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan";
const NUMBER = `\\d+|nol|sepuluh|sebelas|seratus|(?:${UNIT}|se)(?:\\s+(?:belas|puluh(?:\\s+(?:${UNIT}))?))?`;
/** "kelima", "ketiga": an ordinal before "jawaban" counts too (Fable, PR
 * #267: "di kelima jawaban"). */
const ORDINAL = `ke(?:${UNIT}|sepuluh)`;
const COUNTED = "jawaban|pertanyaan|kali|ringkasan";
const TYPED_COUNT = new RegExp(
  [
    `\\b(?:${NUMBER})\\s+dari\\s+(?:${NUMBER})\\b`,
    `\\b(?:${NUMBER})\\s+(?:jawaban|pertanyaan|kali)\\b`,
    `\\}\\}\\s+dari\\s+\\d+`,
    // PR E4 (Fable, PR #267 iii-c, iii-d): a share of the answers ("sekitar
    // 13% jawaban", "60 persen dari jawaban"), an ordinal ("di kelima
    // jawaban"), and "semua lima" / "kelima-limanya".
    `\\d+(?:[.,]\\d+)?\\s*(?:%|persen)\\s+(?:dari\\s+)?(?:(?:semua|seluruh)\\s+)?(?:${COUNTED})\\b`,
    `\\b${ORDINAL}\\s+(?:${COUNTED})\\b`,
    // Only before a counted noun: "seluruh 82 halaman" is not a count of
    // answers (Fable, PR #267 round 2).
    `\\b(?:semua|seluruh)\\s+(?:${NUMBER})\\s+(?:${COUNTED})\\b`,
    `\\b${ORDINAL}-?(?:${UNIT})nya\\b`,
  ].join("|"),
  "gi",
);
// A rating, not a count: "4,8 dari 5" or "rating 5 dari 5".
const RATING =
  /\brating\s+\d+(?:[.,]\d+)?\s+dari\s+5\b|\b\d+[.,]\d+\s+dari\s+5\b/gi;
const NONE_WORDS = /sekali pun|tidak pernah|tak pernah|tidak ada satu/i;
const ALL_WORDS = /selalu|semua jawaban|setiap jawaban/i;
const ABSOLUTE = new RegExp(`${NONE_WORDS.source}|${ALL_WORDS.source}`, "i");

export type RefProblem =
  | { kind: "unknown"; key: string; hint?: string }
  /** A price or rating count that an ambiguous number, an "-an" price or
   * a failed source could change: "belum dapat dipastikan" (PR E1b). */
  | { kind: "uncertain"; key: string; ids: string[] }
  | { kind: "zero"; key: string }
  | { kind: "quote"; id: string; text: string }
  | { kind: "typed"; text: string }
  | { kind: "absolute"; word: string; clause: string; key?: string };

/** Where a quote comes from, from the evidence table; never guessed from
 * the id (an `H-` page is not a Google answer). */
function source(book: FactBook, id: string): string {
  return book.evidence[id]?.label ?? `bukti ${id} tidak dikenal`;
}

function checkAbsolute(text: string, book: FactBook): RefProblem[] {
  const out: RefProblem[] = [];
  // Only {{kutip:…}} quotes are exempt: they are checked against evidence.
  // Plain quotation marks exempt nothing (Spec 032 R-08).
  const plain = text.replace(QUOTE, '""');
  const parts = plain.split(
    /((?<=[.!?])\s+|\n+|;\s*|,\s*|\s+(?:sedangkan|tetapi|namun)\s+)/,
  );
  const clauses = parts.filter((_, i) => i % 2 === 0);
  const seps = parts.filter((_, i) => i % 2 === 1);
  clauses.forEach((clause, i) => {
    const word = ABSOLUTE.exec(clause);
    if (!word) return;
    let keys = [...clause.matchAll(REF)].map((m) => m[1].trim());
    const next = clauses[i + 1] ?? "";
    const refOnly = /^\s*(?:\{\{[^}]*\}\}\s*)+[.!?)]*\s*$/.test(next);
    if (keys.length === 0 && seps[i]?.trim() === "," && refOnly)
      keys = [...next.matchAll(REF)].map((m) => m[1].trim());
    if (keys.length === 0) {
      out.push({ kind: "absolute", word: word[0], clause: clause.trim() });
      return;
    }
    for (const key of keys) {
      const f = lookupFact(book, key);
      if (!f) continue;
      const bad =
        f.y === 0 ||
        (NONE_WORDS.test(clause) && f.x !== 0) ||
        (ALL_WORDS.test(clause) && f.x !== f.y);
      if (bad)
        out.push({
          kind: "absolute",
          word: word[0],
          clause: clause.trim(),
          key,
        });
    }
  });
  return out;
}

export function renderRefs(
  text: string,
  book: FactBook,
): { text: string; problems: RefProblem[] } {
  const problems: RefProblem[] = [];
  let out = text.replace(QUOTE, (_m, id: string, quote: string) => {
    const row = book.evidence[id];
    // A failed fetch has no text, so nothing can be quoted from it (R-16).
    if (
      !row ||
      row.status !== "terambil" ||
      squash(quote).length < MIN_QUOTE ||
      !squash(row.text).includes(squash(quote))
    )
      problems.push({ kind: "quote", id, text: quote });
    return `"${quote}" (${source(book, id)})`;
  });
  out = out.replace(REF, (_m, key: string, part?: string) => {
    const k = key.trim();
    const f = lookupFact(book, k);
    if (!f) {
      const hint = unknownHint(k);
      problems.push(
        hint ? { kind: "unknown", key: k, hint } : { kind: "unknown", key: k },
      );
      return `[[?${k}]]`;
    }
    // A count an ambiguous number could change, or a "tidak ada" that a
    // failed source or an "-an" price could break, is not a sure number.
    const unsure = [
      ...(f.uncertain ?? []),
      ...(f.x === 0 ? [...(f.unread ?? []), ...(f.approx ?? [])] : []),
    ];
    if (unsure.length) {
      problems.push({ kind: "uncertain", key: k, ids: unsure });
      return `[[belum-pasti:${k}]]`;
    }
    // A zero denominator holds the report whichever part is asked for:
    // "di {{google.frasa:…|x}} ringkasan" over no overview at all is not 0.
    if (f.y === 0) {
      problems.push({ kind: "zero", key: k });
      return `[[penyebut-nol:${k}]]`;
    }
    if (part === "x") return String(f.x);
    return part === "y" ? String(f.y) : `${f.x} dari ${f.y}`;
  });
  // Anything still in braces is a malformed reference or quote.
  for (const m of out.matchAll(/\{\{[^]*?\}\}|\{\{|\}\}/g))
    problems.push({ kind: "unknown", key: m[0] });
  const typed = text
    .replace(QUOTE, "")
    .replace(/\{\{(?!kutip:)[^{}]*\}\}(?!\s+dari\s+\d)/g, "")
    .replace(/[*_]/g, "")
    .replace(RATING, "");
  for (const m of typed.matchAll(TYPED_COUNT))
    problems.push({ kind: "typed", text: m[0] });
  problems.push(...checkAbsolute(text, book));
  return { text: out, problems };
}
