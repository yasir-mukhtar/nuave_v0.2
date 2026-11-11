/**
 * Spec 018 R-16: whether an answer names the business is decided by code when
 * the answer is saved, never by the report-writing model.
 *
 * Spec 027 A-01: names are looked for in the answer's words only
 * (`answerWords`): image markup with its caption, link addresses and lines
 * that hold only links are removed first, and a link inside a sentence keeps
 * its words. A name found only in removed material is not named.
 *
 * Spec 027 A-05: when the text does not name the business, its source list
 * decides between three outcomes. "source_only" (the report's "situs
 * dikutip") only when a cited address is on the owner's site
 * (`onOwnerSite`); "source_listed" when another cited page (a map listing,
 * a branch profile, a directory) carries the business's name in its title
 * or address; otherwise "absent". Neither counts as named. The matching
 * mirrors the report contracts' identity check, so the code-built Google
 * facts and the ChatGPT details agree.
 */
import { answerWords } from "../audit/answer-text";
import { onOwnerSite } from "../audit/own-names";

export type NamedOutcome = "named" | "source_only" | "source_listed" | "absent";

/** The customer text for a source-only outcome (VOICE §7.4). */
export const SOURCE_ONLY_TEXT = "dipakai sebagai sumber";

function normalize(value: string): string {
  return value
    .toLocaleLowerCase("en-US")
    .replace(/[^a-z0-9]+/gi, " ")
    .trim();
}

/** A-01: the answer text names are looked for in. */
export function visibleAnswerText(value: string): string {
  return answerWords(value);
}

/** Whether a text holds one of the names as whole words, in any case and
 * punctuation (the rule that decides "named"). */
export function holdsAnyName(text: string, names: readonly string[]): boolean {
  const haystack = ` ${normalize(text)} `;
  return names.some((name) => {
    const needle = normalize(name);
    return needle.length > 0 && haystack.includes(` ${needle} `);
  });
}

/** A name written without spaces inside an address ("sozoskinclinic.com"). */
function compactMatch(address: string, names: readonly string[]): boolean {
  const compact = address.toLocaleLowerCase("en-US").replace(/[^a-z0-9]/g, "");
  return names.some((name) => {
    const needle = name.toLocaleLowerCase("en-US").replace(/[^a-z0-9]/g, "");
    return needle.length >= 3 && compact.includes(needle);
  });
}

export function namedOutcome(input: {
  /** The answer as saved (markdown). */
  text: string;
  /** The sources list: titles and addresses. */
  sources: readonly { url: string; title: string }[];
  /** The business name and its confirmed aliases. */
  names: readonly string[];
  /** The order's source, the owner's site (Spec 026 B-02); empty when none
   * is known. */
  ownSite: string;
}): NamedOutcome {
  const names = input.names.filter((name) => name.trim());
  if (!names.length) return "absent";
  if (holdsAnyName(visibleAnswerText(input.text), names)) return "named";
  if (input.sources.some((source) => onOwnerSite(input.ownSite, source.url)))
    return "source_only";
  if (
    input.sources.some(
      (source) =>
        compactMatch(source.url, names) || holdsAnyName(source.title, names),
    )
  )
    return "source_listed";
  return "absent";
}
