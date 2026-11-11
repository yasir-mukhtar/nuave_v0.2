/**
 * Spec 027 A-04: recommended means recommended. An answer that names the
 * business with an explicit doubt or a condition to check first, in the same
 * sentence or list item, names it but does not recommend it, whatever a
 * model read. The phrases live here and nowhere else (Q-4: the list grows
 * from real answers). "dulu" and "dahulu" are the same word.
 */
import { holdsAnyName } from "../checks/named";
import { sentences } from "./two-source-report";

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

const LIST_ITEM = /^(\s*)(?:[-*+•]|\d+[.)])\s+/;

/**
 * The units a hedge is read in: each list item with its continuation and
 * nested lines (they belong to the item), and each sentence of any other
 * line.
 */
function units(text: string): string[] {
  const out: string[] = [];
  let item: string[] | null = null;
  let indent = 0;
  const flush = () => {
    if (item) out.push(item.join("\n"));
    item = null;
  };
  for (const line of text.split("\n")) {
    if (!line.trim()) {
      flush();
      continue;
    }
    const bullet = LIST_ITEM.exec(line);
    if (bullet) {
      if (item && bullet[1]!.length > indent) {
        (item as string[]).push(line);
        continue;
      }
      flush();
      item = [line];
      indent = bullet[1]!.length;
      continue;
    }
    if (item && /^\s+\S/.test(line)) {
      (item as string[]).push(line);
      continue;
    }
    flush();
    out.push(...sentences(line));
  }
  flush();
  return out;
}

/**
 * A-04: whether the answer (its cleaned words, `answerWords`) names the
 * business with a hedge in the same sentence or list item. Any such
 * mention makes the answer "named, not recommended".
 */
export function hedgedMention(text: string, names: readonly string[]): boolean {
  const wanted = names.filter((name) => name.trim());
  if (!wanted.length || !text) return false;
  return units(text).some(
    (unit) => hasHedge(unit) && holdsAnyName(unit, wanted),
  );
}
