/**
 * Spec 026 Part B: which of an order's names tell the business apart, and
 * whose a listing is.
 *
 * One list, the name and every confirmed alias, serves two jobs (B-01):
 * - the confirmed names, the whole list as confirmed: the report's label and
 *   the owner's row label, the writer's facts and their checker, the quote
 *   check and discovery's screening;
 * - the matching names, the confirmed names that do not read like a search
 *   phrase (G-01): every place that decides whether an answer names the
 *   business, or whether another business is the owner's.
 *
 * Whose a listing is starts with the owner's site, decided from the order's
 * source by the intake's same-site test, before any title.
 */
import { readsLikeSearch } from "./business-name";
import {
  isDirectTenAuditContext,
  subjectAliases,
  subjectBrandName,
  type AuditSubject,
} from "./direct-ten-context-v2";
import { parseSourceInput } from "./source-input";
import { locationPublishedOnCanonical } from "../intake/smart-intake-contract";

export type BusinessNames = {
  /** The name and every confirmed alias, as confirmed. */
  confirmed: string[];
  /** The confirmed names that do not read like a search phrase. */
  matching: string[];
  /** The order's source (`identity.source`): the owner's site. Empty when
   * none is known. */
  source: string;
};

/** B-02: an order's two lists, and its source. Every place B-01 names takes
 * its names from here. */
export function businessNames(subject: AuditSubject): BusinessNames {
  const confirmed = [
    subjectBrandName(subject),
    ...subjectAliases(subject),
  ].filter((name) => name.trim());
  return {
    confirmed,
    matching: confirmed.filter((name) => !readsLikeSearch(name)),
    source: isDirectTenAuditContext(subject) ? subject.identity.source : "",
  };
}

/** The confirmed names that read like a search phrase (G-01). */
function searchPhraseNames(names: BusinessNames): string[] {
  return names.confirmed.filter((name) => !names.matching.includes(name));
}

/** B-01: hosts many businesses share. When the order's source is on one of
 * them, only its exact address is the owner's site. A change to this list is
 * reviewed like any rule. The last four were added by the founder on
 * 2026-11-08: hosts a small clinic may use as its only site. A listing's
 * website on a google.* host never reaches this test today, because
 * `listingWebsite` drops it as a map address, so "sites.google.com" takes
 * effect only if that changes. */
export const SHARED_HOSTS: readonly string[] = [
  "instagram.com",
  "facebook.com",
  "linktr.ee",
  "tiktok.com",
  "youtube.com",
  "x.com",
  "sites.google.com",
  "lynk.id",
  "s.id",
  "halodoc.com",
];

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

/** An address on its host: the path and the query, in any case, without a
 * trailing slash. */
function addressOf(url: string): string {
  try {
    const parsed = new URL(url);
    return `${parsed.pathname.replace(/\/+$/, "")}${parsed.search}`.toLocaleLowerCase(
      "id-ID",
    );
  } catch {
    return "";
  }
}

/**
 * B-01: whether a website is on the owner's site. It is when the intake's
 * same-site test (`locationPublishedOnCanonical`) passes against the order's
 * source: "www." is the same site, a subdomain or a lookalike is not, and an
 * Instagram source passes only for its own profile. When the source is on a
 * shared host, only the source's exact address passes.
 */
export function onOwnerSite(
  source: string,
  website: string | null | undefined,
): boolean {
  if (!source || !website) return false;
  const owner = parseSourceInput(source);
  const page = parseSourceInput(website);
  if (!owner || !page || !locationPublishedOnCanonical(owner, page))
    return false;
  const host = hostOf(owner.normalizedUrl);
  const shared = SHARED_HOSTS.some(
    (item) => host === item || host.endsWith(`.${item}`),
  );
  return (
    !shared || addressOf(owner.normalizedUrl) === addressOf(page.normalizedUrl)
  );
}

/** Rule 3's comparison: lowercase, with every character that is not a letter
 * or a digit removed. */
function titleKey(value: string): string {
  return value.toLocaleLowerCase("id-ID").replace(/[^\p{L}\p{N}]+/gu, "");
}

function wordKey(value: string): string {
  return value
    .toLocaleLowerCase("en-US")
    .replace(/[^a-z0-9]+/gi, " ")
    .trim();
}

/** N-21's whole-word test, the rule R-16 matches with: "CS Dental Surabaya"
 * holds "CS Dental". */
export function holdsName(title: string, names: readonly string[]): boolean {
  const key = ` ${wordKey(title)} `;
  return names.some((name) => {
    const own = wordKey(name);
    return own.length > 0 && key.includes(` ${own} `);
  });
}

/** Rule 3: a title equal to a search-phrase name. */
export function isSearchPhraseTitle(
  title: string,
  names: BusinessNames,
): boolean {
  const key = titleKey(title);
  return (
    key.length > 0 &&
    searchPhraseNames(names).some((name) => titleKey(name) === key)
  );
}

export type ListingSide = "own" | "none" | "other";

type Listed = { name: string; website?: string | null };

/**
 * B-01 "Whose listing it is", in order:
 * 1. a listing on the owner's site is the owner's, whatever its title;
 * 2. a title that holds a matching name as whole words is the owner's (N-21);
 * 3. a title equal to a search-phrase name decides nothing: neither the
 *    owner's nor another business;
 * 4. any other title is another business.
 */
export function listingSide(
  listing: Listed,
  names: BusinessNames,
): ListingSide {
  if (onOwnerSite(names.source, listing.website)) return "own";
  // A title equal to a matching name holds it, in any script.
  const key = titleKey(listing.name);
  if (
    holdsName(listing.name, names.matching) ||
    (key.length > 0 && names.matching.some((name) => titleKey(name) === key))
  )
    return "own";
  if (isSearchPhraseTitle(listing.name, names)) return "none";
  return "other";
}

/** The side of a name ChatGPT or Google listed, given the listings saved
 * beside it: rule 1 applies when any listing under that title is on the
 * owner's site; a name with no website (a ChatGPT brand entity) goes by its
 * title. */
export function nameSide(
  name: string,
  listings: readonly Listed[],
  names: BusinessNames,
): ListingSide {
  const key = titleKey(name);
  return listings.some(
    (listing) =>
      titleKey(listing.name) === key &&
      onOwnerSite(names.source, listing.website),
  )
    ? "own"
    : listingSide({ name }, names);
}

/** A search-phrase name a listing carries as its whole title, on the owner's
 * site; null otherwise. */
export function ownSearchPhraseTitle(
  listing: Listed,
  names: BusinessNames,
): string | null {
  if (!onOwnerSite(names.source, listing.website)) return null;
  const key = titleKey(listing.name);
  return (
    searchPhraseNames(names).find((name) => titleKey(name) === key) ?? null
  );
}

/**
 * B-01 "Cards that name the business": the names that decide whether one
 * ChatGPT answer names the business. These are the matching names, and a
 * search-phrase name that one of the answer's cards on the owner's site
 * carries as its whole title. A card titled with a matching name is found in
 * the answer's text, as before; a card on the owner's site under any other
 * name is the owner's, but does not name the business. Google shows no
 * cards, so its answers are read with the matching names.
 */
export function answerNames(
  cards: readonly (Listed & { card: boolean })[],
  names: BusinessNames,
): string[] {
  const carried = cards.flatMap((card) => {
    const name = card.card ? ownSearchPhraseTitle(card, names) : null;
    return name ? [name] : [];
  });
  return [...new Set([...names.matching, ...carried])];
}
