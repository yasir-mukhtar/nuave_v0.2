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

/** The shortest spelling of at least two words; among equals, the first in
 * alphabetical order, so the name never depends on arrival order. */
function displayName(spellings: readonly string[]): string {
  const heads = spellings.map(withoutListingTail).filter(Boolean);
  const words = (name: string) => name.split(/\s+/).length;
  const multi = heads.filter((name) => words(name) >= 2);
  const pool = multi.length ? multi : heads;
  return pool.reduce(
    (best, name) =>
      name.length < best.length || (name.length === best.length && name < best)
        ? name
        : best,
    pool[0] ?? "",
  );
}

/**
 * A-02: the spellings grouped into businesses, in the order each business
 * was first seen. Spellings with the same folded key are one business. A
 * shorter name joins the longer names it is the whole-word prefix of only
 * when those longer names are themselves one line of prefixes ("Melati
 * Dental", "Melati Dental Cinere"); when it is the prefix of two longer
 * names that differ from each other ("Melati Dental Cinere", "Melati Dental
 * Bintaro"), none of them merge. Every decision reads the whole set, so the
 * result never depends on the order the names arrive in.
 */
export function groupBusinesses(names: readonly string[]): BusinessGroup[] {
  const unique = [
    ...new Set(
      names.map((name) => name.trim()).filter((name) => foldedKey(name)),
    ),
  ];
  // One class per folded key.
  const classes: string[][] = [];
  for (const name of unique) {
    const same = classes.find(
      (members) => foldedKey(members[0]!) === foldedKey(name),
    );
    if (same) same.push(name);
    else classes.push([name]);
  }
  const prefixOf = (a: string[], b: string[]) =>
    a.some((x) => b.some((y) => isPrefix(nameWords(x), nameWords(y))));
  const parent = classes.map((_, i) => i);
  const root = (i: number): number =>
    parent[i] === i ? i : (parent[i] = root(parent[i]!));
  classes.forEach((shorter, i) => {
    const longer = classes
      .map((_, j) => j)
      .filter((j) => j !== i && prefixOf(shorter, classes[j]!));
    const oneLine = longer.every((a) =>
      longer.every(
        (b) =>
          a === b ||
          prefixOf(classes[a]!, classes[b]!) ||
          prefixOf(classes[b]!, classes[a]!),
      ),
    );
    if (oneLine) for (const j of longer) parent[root(j)] = root(i);
  });
  const groups = new Map<number, string[]>();
  classes.forEach((members, i) => {
    const key = root(i);
    groups.set(key, [...(groups.get(key) ?? []), ...members]);
  });
  return [...groups.values()]
    .map((members) =>
      [...members].sort((a, b) => unique.indexOf(a) - unique.indexOf(b)),
    )
    .sort((a, b) => unique.indexOf(a[0]!) - unique.indexOf(b[0]!))
    .map((spellings) => ({ name: displayName(spellings), spellings }));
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
