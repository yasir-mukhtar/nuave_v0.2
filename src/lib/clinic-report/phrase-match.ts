/**
 * Spec 032 R-04, R-05: the one text matcher behind `frasa` facts and the
 * text search of `cari`. Since PR E1b there is **one way to count prices
 * and ratings**: `harga:` and `rating:` (`numbers.ts`). A phrase may hold
 * digits only where the number reader calls them a clock time or a year
 * (Fable `77-fable-pr263.md`, option b; Astra 75 point 1), and those are
 * matched **by spelling**, never by value: "08.00" = "08:00". Phone numbers
 * are not searchable (Fable 77 round 3, option 2: claims about a phone go
 * through quotes only). Any other digit in a phrase is an error
 * (`PhraseError`): reason `nilai` for a price or a rating (use `harga:` /
 * `rating:`), `telepon` for a phone number, `angka` for any other number.
 * Never a match and never "not found".
 *
 * Text and phrase are cut into the same tokens: words (letters, and digits
 * after a letter), compared after case and Markdown emphasis are ignored; a
 * word never matches inside another word ("idi" is not in "pendidikan").
 * Time and year numbers in the text become spelling tokens; every
 * other number is a token that matches nothing, so a phrase never jumps
 * over one ("gigi palsu" is not in "gigi 3 palsu").
 */
import { squash } from "./answer-text";
import { readNumbers, type NumberMention } from "./numbers";

export type Token =
  | { t: "w"; v: string; start: number; end: number }
  | { t: "s"; v: string; start: number; end: number }
  | { t: "n"; start: number; end: number };

/** A phrase that cannot be matched. `nilai`: it holds a price or a rating
 * (count it with `harga:` / `rating:`); `telepon`: it holds a phone
 * number (not searchable); `angka`: it holds another number that is not a
 * clock time or a year; `pendek`: no number
 * and fewer than three letters (empty, markup only, "Rp", "di"). The
 * caller sees it as an error, never as "not found". */
export class PhraseError extends Error {
  constructor(
    readonly phrase: string,
    readonly reason: "angka" | "pendek" | "nilai" | "telepon" = "pendek",
  ) {
    super(`Spec 032 R-05: "${phrase}" is not a phrase that can be matched.`);
    this.name = "PhraseError";
  }
}

const WORD = /\p{L}[\p{L}\p{N}]*/gu;
const DIGITS = /\p{N}+/gu;
/** Phone numbers are not searchable in this PR (Fable 77 round 3, option
 * 2): a phrase with one is rejected (reason `telepon`). */
const SPELLED = new Set(["jam", "tahun"]);

/** The spelling tokens of a time or a year. A range gives one token per
 * end ("08.00–20.00"). */
function spelled(
  m: NumberMention,
): Array<{ v: string; start: number; end: number }> {
  const out: Array<{ v: string; start: number; end: number }> = [];
  for (const p of m.text.matchAll(/\d+(?:[.:]\d+)?/g)) {
    const at = m.start + p.index!;
    out.push({
      v: `${m.why}:${p[0].replace(".", ":")}`,
      start: at,
      end: at + p[0].length,
    });
  }
  return out;
}

/** The tokens of a text, with their places in the squashed text. */
export function tokenize(text: string): {
  text: string;
  tokens: Token[];
  numbers: NumberMention[];
} {
  const s = squash(text);
  const numbers = readNumbers("", s);
  const tokens: Token[] = [];
  const taken: Array<[number, number]> = [];
  for (const m of numbers) {
    taken.push([m.start, m.end]);
    if (m.why && SPELLED.has(m.why))
      for (const t of spelled(m)) tokens.push({ t: "s", ...t });
    else tokens.push({ t: "n", start: m.start, end: m.end });
  }
  const inside = (i: number) => taken.some(([a, b]) => i >= a && i < b);
  for (const m of s.matchAll(WORD))
    if (!inside(m.index!))
      tokens.push({
        t: "w",
        v: m[0],
        start: m.index!,
        end: m.index! + m[0].length,
      });
  // Digits the reader did not take (inside a site address) match nothing.
  for (const m of s.matchAll(DIGITS))
    if (
      !inside(m.index!) &&
      !tokens.some((t) => m.index! >= t.start && m.index! < t.end)
    )
      tokens.push({ t: "n", start: m.index!, end: m.index! + m[0].length });
  tokens.sort((a, b) => a.start - b.start);
  return { text: s, tokens, numbers };
}

/** The tokens of a phrase; throws `PhraseError` when it holds a number
 * that is not a time or a year, or no number and fewer than three
 * letters. */
export function phraseTokens(phrase: string): Token[] {
  const { tokens, numbers } = tokenize(phrase);
  if (
    numbers.some(
      (m) => m.kind === "harga" || m.kind === "rating" || m.kind === "ambigu",
    )
  )
    throw new PhraseError(phrase, "nilai");
  if (numbers.some((m) => m.why === "telepon"))
    throw new PhraseError(phrase, "telepon");
  if (tokens.some((t) => t.t === "n")) throw new PhraseError(phrase, "angka");
  const letters = tokens.reduce(
    (n, t) => n + (t.t === "w" ? t.v.length : 0),
    0,
  );
  if (letters < 3 && !tokens.some((t) => t.t === "s"))
    throw new PhraseError(phrase, "pendek");
  return tokens;
}

/** Where the phrase's tokens stand next to each other in the text's
 * tokens, as a place in the squashed text; null when they do not. */
export function findTokens(
  text: Token[],
  phrase: Token[],
): { start: number; end: number } | null {
  if (!phrase.length) return null;
  for (let i = 0; i + phrase.length <= text.length; i++) {
    let k = 0;
    while (k < phrase.length) {
      const a = text[i + k];
      const b = phrase[k];
      if (a.t === "n" || b.t === "n" || a.t !== b.t || a.v !== b.v) break;
      k++;
    }
    if (k === phrase.length)
      return { start: text[i].start, end: text[i + k - 1].end };
  }
  return null;
}

/** True when `phrase` stands in `text`; throws `PhraseError` for a phrase
 * that cannot be matched. */
export function textHolds(text: string, phrase: string): boolean {
  return findTokens(tokenize(text).tokens, phraseTokens(phrase)) !== null;
}
