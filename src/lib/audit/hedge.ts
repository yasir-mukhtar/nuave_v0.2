/**
 * Spec 027 A-04: recommended means recommended. An answer that names the
 * business with an explicit doubt or a condition to check first, in the same
 * sentence as its name, names it but does not recommend it, whatever a
 * model read. A sentence that also names another business decides nothing:
 * code cannot tell which business the doubt is about. The phrases live here
 * and nowhere else (Q-4: the list grows from real answers). "dulu" and
 * "dahulu" are the same word.
 */
import { namedKeys } from "./other-names";
import { ABBREVIATION } from "./two-source-report";

export const HEDGE_PHRASES: readonly string[] = [
  "tanyakan dahulu",
  "tanyakan dulu",
  "pastikan dulu",
  "pastikan dahulu",
  "belum tentu",
  "perlu dikonfirmasi",
  "cek dulu",
  "cek dahulu",
];

const HEDGE = new RegExp(
  `(?<![\\p{L}\\p{N}])(?:${HEDGE_PHRASES.map((phrase) => phrase.replace(/\s+/g, "\\s+")).join("|")})(?![\\p{L}\\p{N}])`,
  "iu",
);

/** Whether a text holds one of the phrases. */
export function hasHedge(text: string): boolean {
  return HEDGE.test(text);
}

/** A line's sentences: each ends at ".", "!" or "?" before a space (an
 * abbreviation such as "drg." or "Jl." does not end one) or at the line's
 * end. A semicolon or a colon does not end a sentence. */
function lineSentences(line: string): string[] {
  const out: string[] = [];
  let start = 0;
  for (const m of line.matchAll(/[.!?](?=\s)/g)) {
    const end = m.index! + 1;
    // "dll." ends a sentence when a capital letter starts the next one.
    if (
      m[0] === "." &&
      ABBREVIATION.test(line.slice(start, end)) &&
      !(
        /\bdll\.$/i.test(line.slice(start, end)) &&
        /^\s+\p{Lu}/u.test(line.slice(end))
      )
    )
      continue;
    out.push(line.slice(start, end));
    start = end;
  }
  out.push(line.slice(start));
  return out.map((item) => item.trim()).filter(Boolean);
}

/**
 * A-04: whether the answer (its cleaned words, `answerWords`) names the
 * business with a hedge in the same sentence, a sentence that names no other
 * recorded business. Any such sentence makes the answer "named, not
 * recommended".
 */
export function hedgedMention(
  text: string,
  names: readonly string[],
  /** Every other business the report records (its spellings). */
  others: readonly string[],
): boolean {
  if (!text || !names.some((name) => name.trim())) return false;
  const entries = [
    ...names.map((name) => ({ key: "own", name })),
    ...others.map((name) => ({ key: "other", name })),
  ];
  return text
    .split("\n")
    .flatMap(lineSentences)
    .some((sentence) => {
      if (!hasHedge(sentence)) return false;
      const found = namedKeys(sentence, entries);
      return found.has("own") && !found.has("other");
    });
}
