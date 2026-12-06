/**
 * Spec 032 R-04, R-05 (PR E1, Fable rounds 1 and 2): the one phrase matcher
 * behind `frasa` facts and `cari`. One design rule instead of format cases:
 * **numbers compare by value, not by spelling.**
 *
 * Text and phrase are cut into the same tokens:
 * - a word: letters (and digits after a letter), compared after case and
 *   Markdown emphasis are ignored; a word never matches inside another
 *   word ("idi" is not in "pendidikan");
 * - a number: its value, read from Indonesian forms (thousands dots,
 *   decimal comma, trailing ",00" or ",-", "rb"/"ribu"/"jt"/"juta"/"miliar",
 *   plain digits), with a flag for a "Rp" / "Rp." in front of it.
 *
 * A phrase matches where its tokens stand next to each other in the text
 * (punctuation between tokens is ignored), numbers equal by value and words
 * equal. A phrase number without "Rp" matches with or without it; with
 * "Rp" it needs "Rp" in the text. So "Rp269.000" = "Rp 269.000" =
 * "Rp269.000,00" = "269rb" (without Rp in the phrase) = "Rp269 ribu", and
 * "269.000" is never part of "Rp269.000.000" or "Rp1.250.000".
 */
import { squash } from "./answer-text";

export type Token =
  | { t: "w"; v: string; start: number; end: number }
  | { t: "n"; v: number; rp: boolean; start: number; end: number };

/** A phrase that cannot be matched: no number and fewer than three letters
 * after normalising (empty, markup only, "Rp"). The caller sees it as an
 * error, never as "not found". */
export class PhraseError extends Error {
  constructor(readonly phrase: string) {
    super(`Spec 032 R-05: "${phrase}" is not a phrase that can be matched.`);
    this.name = "PhraseError";
  }
}

const MULTIPLIER: Record<string, number> = {
  rb: 1e3,
  ribu: 1e3,
  jt: 1e6,
  juta: 1e6,
  miliar: 1e9,
};

/** A number with an optional "Rp" in front, its digits with dots and
 * commas, an optional ",-", and an optional multiplier word. */
const NUMBER =
  /(rp\.?\s*)?(\d+(?:[.,]\d+)*)(,-)?(?:\s*(ribu|rb|juta|jt|miliar)(?![\p{L}\p{N}]))?/uy;
const WORD = /\p{L}[\p{L}\p{N}]*/uy;
const SKIP = /[^\p{L}\p{N}]+/uy;

/** The values in one run of digits, dots and commas. */
function values(digits: string, rp: boolean): number[] {
  const dots = digits.includes(".");
  const commas = digits.includes(",");
  const thousands = (sep: string) => {
    const groups = digits.split(sep);
    return (
      groups[0].length <= 3 && groups.slice(1).every((g) => g.length === 3)
    );
  };
  if (dots && commas) {
    // Indonesian: dots for thousands, one comma for decimals.
    const parts = digits.split(",");
    if (parts.length === 2) {
      const w = parts[0].split(".");
      if (w[0].length <= 3 && w.slice(1).every((g) => g.length === 3))
        return [Number(`${w.join("")}.${parts[1]}`)];
    }
    return digits.split(/[.,]/).map(Number);
  }
  if (dots) {
    if (thousands(".")) return [Number(digits.replace(/\./g, ""))];
    return digits.split(".").map(Number);
  }
  if (commas) {
    const groups = digits.split(",");
    // "Rp269,000": an English thousands comma after Rp.
    if (rp && thousands(",")) return [Number(digits.replace(/,/g, ""))];
    if (groups.length === 2) return [Number(`${groups[0]}.${groups[1]}`)];
    return groups.map(Number);
  }
  return [Number(digits)];
}

/** The tokens of a text, with their places in the squashed text. */
export function tokenize(text: string): { text: string; tokens: Token[] } {
  const s = squash(text);
  const tokens: Token[] = [];
  let i = 0;
  while (i < s.length) {
    SKIP.lastIndex = i;
    const skip = SKIP.exec(s);
    if (skip) {
      i += skip[0].length;
      continue;
    }
    NUMBER.lastIndex = i;
    const n = NUMBER.exec(s);
    if (n && (n[1] || /\d/.test(s[i]))) {
      const rp = !!n[1];
      const vs = values(n[2], rp);
      const times = n[4] ? MULTIPLIER[n[4]] : 1;
      vs.forEach((v, k) =>
        tokens.push({
          t: "n",
          v: k === vs.length - 1 ? v * times : v,
          rp: rp && k === 0,
          start: i,
          end: i + n[0].length,
        }),
      );
      i += n[0].length;
      continue;
    }
    WORD.lastIndex = i;
    const w = WORD.exec(s);
    if (w) {
      tokens.push({ t: "w", v: w[0], start: i, end: i + w[0].length });
      i += w[0].length;
      continue;
    }
    i += 1;
  }
  return { text: s, tokens };
}

/** The tokens of a phrase; throws `PhraseError` when it holds no number
 * and fewer than three letters. */
export function phraseTokens(phrase: string): Token[] {
  const { tokens } = tokenize(phrase);
  const letters = tokens
    .filter((t) => t.t === "w")
    .reduce((n, t) => n + (t.v as string).length, 0);
  if (!tokens.some((t) => t.t === "n") && letters < 3)
    throw new PhraseError(phrase);
  return tokens;
}

function same(text: Token, phrase: Token): boolean {
  if (text.t === "w" && phrase.t === "w") return text.v === phrase.v;
  if (text.t === "n" && phrase.t === "n")
    return Math.abs(text.v - phrase.v) < 1e-9 && (!phrase.rp || text.rp);
  return false;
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
    while (k < phrase.length && same(text[i + k], phrase[k])) k++;
    if (k === phrase.length)
      return { start: text[i].start, end: text[i + k - 1].end };
  }
  return null;
}

/** True when `phrase` stands in `text` (both tokenised); throws
 * `PhraseError` for a phrase that cannot be matched. */
export function textHolds(text: string, phrase: string): boolean {
  return findTokens(tokenize(text).tokens, phraseTokens(phrase)) !== null;
}
