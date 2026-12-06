/**
 * Spec 032 R-04, R-05: the one word matcher behind `frasa` facts and the
 * text search of `cari`. Since PR E1b (Fable `77-fable-pr263.md` T1) there
 * is **one way to count numbers**: prices and ratings go through `harga:`
 * and `rating:` (`numbers.ts`), and a phrase may hold **no digit at all**.
 * A phrase with a digit is an error (`PhraseError`, reason "angka"), never
 * a match and never "not found".
 *
 * Text and phrase are cut into the same tokens: words (letters, and digits
 * after a letter), compared after case and Markdown emphasis are ignored; a
 * word never matches inside another word ("idi" is not in "pendidikan").
 * Numbers in the text are kept as tokens that match nothing, so a phrase
 * never jumps over one ("gigi palsu" is not in "gigi 3 palsu").
 */
import { squash } from "./answer-text";

export type Token =
  | { t: "w"; v: string; start: number; end: number }
  | { t: "n"; start: number; end: number };

/** A phrase that cannot be matched. `angka`: it holds a digit (count
 * numbers with `harga:` / `rating:`); `pendek`: no word of three letters
 * or more after normalising (empty, markup only, "Rp", "di"). The caller
 * sees it as an error, never as "not found". */
export class PhraseError extends Error {
  constructor(
    readonly phrase: string,
    readonly reason: "angka" | "pendek" | "nilai" = "pendek",
  ) {
    super(`Spec 032 R-05: "${phrase}" is not a phrase that can be matched.`);
    this.name = "PhraseError";
  }
}

const TOKEN = /\p{L}[\p{L}\p{N}]*|\p{N}+/gu;

/** The tokens of a text, with their places in the squashed text. */
export function tokenize(text: string): { text: string; tokens: Token[] } {
  const s = squash(text);
  const tokens: Token[] = [];
  for (const m of s.matchAll(TOKEN)) {
    const start = m.index!;
    const end = start + m[0].length;
    tokens.push(
      /^\p{N}/u.test(m[0])
        ? { t: "n", start, end }
        : { t: "w", v: m[0], start, end },
    );
  }
  return { text: s, tokens };
}

/** The tokens of a phrase; throws `PhraseError` when it holds a digit or
 * fewer than three letters. */
export function phraseTokens(phrase: string): Token[] {
  if (/\p{N}/u.test(phrase)) throw new PhraseError(phrase, "angka");
  const { tokens } = tokenize(phrase);
  const letters = tokens.reduce(
    (n, t) => n + (t.t === "w" ? t.v.length : 0),
    0,
  );
  if (letters < 3) throw new PhraseError(phrase, "pendek");
  return tokens;
}

/** Where the phrase's words stand next to each other in the text's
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
      if (a.t !== "w" || b.t !== "w" || a.v !== b.v) break;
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
