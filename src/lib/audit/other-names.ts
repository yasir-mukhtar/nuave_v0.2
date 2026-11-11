/**
 * Spec 027 A-02: one business, one name. The other businesses the answers
 * name arrive in several spellings ("J•Smile Dental" from Google, a map
 * listing's "JSMILE Dental Spesialis Ortodontist | Behel Gigi | …" from
 * ChatGPT). They are compared after folding case, punctuation, bullets, dots
 * and spaces, and after dropping the descriptive tail a map listing adds
 * after "|". Two spellings are one business when they fold to the same key,
 * or when one is the other's whole-word prefix of at least two words. When
 * unsure they stay apart: a wrong merge is worse than a double. Pure, with
 * no server imports.
 */
import { findNames } from "./find-names";

/** A-02: a map listing's title without its descriptive tail
 * ("JSMILE Dental Spesialis Ortodontist | Behel Gigi | …" →
 * "JSMILE Dental Spesialis Ortodontist"). */
export function withoutListingTail(name: string): string {
  const head = name.split(/\s*[|｜]\s*/)[0] ?? "";
  return (head.trim() || name.trim()).replace(/\s+/g, " ");
}

/** The name's words, each folded: lower case, every character that is not
 * a letter or a digit removed ("J•Smile" → "jsmile"). */
function joinedWords(text: string): string[] {
  return text
    .toLocaleLowerCase("id-ID")
    .split(/\s+/)
    .map((word) => word.replace(/[^\p{L}\p{N}]+/gu, ""))
    .filter(Boolean);
}

/** The name's words split at every character that is not a letter or a
 * digit ("J-Smile" → "j", "smile"). */
function splitWords(text: string): string[] {
  return text
    .toLocaleLowerCase("id-ID")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

/** A name's folded words, its listing tail dropped first. */
const nameWords = (name: string) => joinedWords(withoutListingTail(name));

/** The folded key: no case, punctuation, bullets, dots or spaces. */
export function foldedKey(name: string): string {
  return nameWords(name).join("");
}

/** Words that do not tell one clinic from another: a prefix made only of
 * them ("Klinik Gigi") never merges two businesses. */
const GENERIC_WORD =
  /^(?:klinik|clinic|praktik|praktek|dr|drg|dokter|rumah|sakit|rs|rsud|rsu|skin|beauty|aesthetic|aesthetics|estetika|estetik|kecantikan|center|centre|care|the|and|dan|sp|cabang|umum|utama|pratama|kulit|gigi|dental|dent|mata|anak|bedah|plastik|medika|medical|medis|kesehatan|sehat|spesialis|indonesia|group|grup|studio|house|home|ortodonti|ortodontist|orthodontist|orthodontic)$/;

function isPrefix(short: string[], long: string[]): boolean {
  return (
    short.length >= 2 &&
    short.length < long.length &&
    short.every((word, i) => long[i] === word) &&
    short.some((word) => !GENERIC_WORD.test(word))
  );
}

/** A-02: whether two spellings are one business. */
export function sameBusiness(a: string, b: string): boolean {
  const keyA = foldedKey(a);
  if (keyA && keyA === foldedKey(b)) return true;
  const wa = nameWords(a);
  const wb = nameWords(b);
  return isPrefix(wa, wb) || isPrefix(wb, wa);
}

export type BusinessGroup = {
  /** A-02: the shortest spelling seen that is at least two words, or the
   * single word when only one exists; without a listing's tail. */
  name: string;
  /** Every spelling seen, as listed, first seen first. */
  spellings: string[];
};

function displayName(spellings: readonly string[]): string {
  const heads = spellings.map(withoutListingTail).filter(Boolean);
  const words = (name: string) => name.split(/\s+/).length;
  const multi = heads.filter((name) => words(name) >= 2);
  const pool = multi.length ? multi : heads;
  return pool.reduce(
    (best, name) => (name.length < best.length ? name : best),
    pool[0] ?? "",
  );
}

/**
 * A-02: the spellings grouped into businesses, in the order each business
 * was first seen. A spelling joins a group when it is the same business as
 * one of the group's spellings; when it matches two groups that are not the
 * same business with each other, it stays apart from both (unsure).
 */
export function groupBusinesses(names: readonly string[]): BusinessGroup[] {
  const groups: string[][] = [];
  for (const raw of names) {
    const name = raw.trim();
    if (!foldedKey(name)) continue;
    if (groups.some((group) => group.includes(name))) continue;
    const matches = groups.filter((group) =>
      group.some((spelling) => sameBusiness(spelling, name)),
    );
    if (matches.length === 1) matches[0]!.push(name);
    else if (
      matches.length > 1 &&
      matches.every((group) =>
        matches.every(
          (other) =>
            group === other ||
            group.some((a) => other.some((b) => sameBusiness(a, b))),
        ),
      )
    )
      matches[0]!.push(name);
    else groups.push([name]);
  }
  return groups.map((spellings) => ({
    name: displayName(spellings),
    spellings,
  }));
}

/**
 * The businesses a text names, by key: each entry's spelling is looked for
 * as whole words in the text, after folding both the same two ways (words
 * joined across punctuation, "J•Smile" = "JSMILE"; words split at it,
 * "J-Smile" = "J Smile"). Longest first, as `findNames` reads, so a short
 * name inside a longer one found already (another business's or the
 * owner's) is not counted again.
 */
export function namedKeys(
  text: string,
  entries: readonly { key: string; name: string }[],
): Set<string> {
  const found = new Set<string>();
  for (const fold of [joinedWords, splitWords]) {
    const folded = fold(text).join(" ");
    const byFolded = new Map<string, string[]>();
    for (const entry of entries) {
      const name = fold(withoutListingTail(entry.name)).join(" ");
      if (!name) continue;
      byFolded.set(name, [...(byFolded.get(name) ?? []), entry.key]);
    }
    for (const match of findNames(folded, [...byFolded.keys()]))
      for (const key of byFolded.get(match.name) ?? []) found.add(key);
  }
  return found;
}
