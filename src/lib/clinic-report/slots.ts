/**
 * Spec 030 R-03: model text and rule templates refer to facts only through
 * slots, and code fills them.
 *
 * - `{F12}`      the fact's count ("26 dari 70 jawaban") or its value
 * - `{F12.n}`    the numerator alone; `{F12.of}` the denominator alone;
 *                `{F12.v}` the fact's value (a version of the hours, a page);
 *                `{F12.di}` where on the site ("di beranda dan halaman /x")
 * - `{E07:"…"}`  a quote from evidence excerpt E07; it must appear in that
 *                excerpt (same characters, spacing ignored)
 *
 * A unit is rejected when it holds a digit outside a slot, an unknown id,
 * a slot not among its declared evidence ids, or a quote that is not in its
 * excerpt.
 */
import { countText, idNumber, pagesPhrase, type Fact } from "./facts";

export type Excerpt = { id: string; text: string };

const SLOT =
  /\{(F\d{2,3})(?:\.(n|of|v|di))?\}|\{(E\d{2,3}):"((?:[^"\\]|\\.)*)"\}/g;

export type SlotCheck = { ok: true } | { ok: false; problems: string[] };

const squash = (s: string) => s.replace(/\s+/g, " ").trim().toLowerCase();

export function factPhrase(
  f: Fact,
  part?: "n" | "of" | "v" | "di",
): string | null {
  if (part === "di")
    return f.pages?.length && f.n !== undefined
      ? pagesPhrase(f.n, f.pages)
      : null;
  if (part === "v") return f.value ?? null;
  if (part === "n") return f.n === undefined ? null : idNumber(f.n);
  if (part === "of") return f.of === undefined ? null : idNumber(f.of);
  if (f.n !== undefined && f.of !== undefined && f.unit)
    return countText(f.n, f.of, f.unit);
  if (f.n !== undefined) return idNumber(f.n);
  return f.value ?? null;
}

export function checkSlots(
  text: string,
  input: {
    facts: Map<string, Fact>;
    excerpts: Map<string, Excerpt>;
    /** The unit's declared evidence ids; when given, slots must be in it. */
    declared?: readonly string[];
  },
): SlotCheck {
  const problems: string[] = [];
  const declared = input.declared ? new Set(input.declared) : null;
  for (const m of text.matchAll(SLOT)) {
    const id = m[1] ?? m[3];
    if (m[1]) {
      const fact = input.facts.get(id);
      if (!fact) problems.push(`unknown fact ${id}`);
      else if (
        factPhrase(fact, m[2] as "n" | "of" | "v" | "di" | undefined) === null
      )
        problems.push(`${m[0]} has no such part`);
    } else {
      const excerpt = input.excerpts.get(id);
      const quote = m[4].replace(/\\(.)/g, "$1");
      if (!excerpt) problems.push(`unknown excerpt ${id}`);
      else if (!quote.trim() || !squash(excerpt.text).includes(squash(quote)))
        problems.push(`quote not in ${id}: "${quote}"`);
    }
    if (declared && !declared.has(id))
      problems.push(`${id} is not among the unit's evidence`);
  }
  const rest = text.replace(SLOT, "");
  if (/\d/.test(rest))
    problems.push(
      `digit outside a slot: "${rest.match(/[^.\n]{0,20}\d[^.\n]{0,20}/)?.[0]?.trim()}"`,
    );
  return problems.length ? { ok: false, problems } : { ok: true };
}

/** Fills the slots of a text that passed `checkSlots`. */
export function fillSlots(text: string, facts: Map<string, Fact>): string {
  return text.replace(SLOT, (whole, fid, part, _eid, quote) => {
    if (fid) return factPhrase(facts.get(fid)!, part) ?? whole;
    return String(quote).replace(/\\(.)/g, "$1");
  });
}

/** The fact and excerpt ids a text uses. */
export function slotIds(text: string): string[] {
  return [...new Set([...text.matchAll(SLOT)].map((m) => m[1] ?? m[3]))];
}
