/**
 * Spec 029 R-09: the analyst groups the clinic names found in the answers
 * into brands (a chain's branches under one name), each with a pattern code
 * uses to count. Code checks every pattern before it is used.
 */
import type { BrandPattern, ChatgptRaw, GoogleRaw } from "./count";
import { withoutImages } from "./count";
import { jsonFromAnswer } from "./questions";

/** Names that look like clinics in the answers: ChatGPT's business cards,
 * bold names in its text, Google's map pack and bold names in the AI
 * Overview. */
export function namesInAnswers(
  chatgpt: Array<ChatgptRaw | null>,
  google: Array<GoogleRaw | null>,
): Array<[string, number]> {
  const counts = new Map<string, number>();
  const add = (raw: string) => {
    const name = raw.replace(/\s+/g, " ").trim();
    if (name.length < 3 || name.length > 90) return;
    counts.set(name, (counts.get(name) ?? 0) + 1);
  };
  const bold = (md: string) => {
    for (const m of md.matchAll(/\*\*([^*\n]{3,90})\*\*/g)) add(m[1]);
  };
  for (const c of chatgpt) {
    if (!c) continue;
    bold(withoutImages(c.markdown));
    for (const group of c.items ?? [])
      if (group.type === "chat_gpt_local_businesses")
        for (const e of group.items ?? []) if (e.title) add(e.title);
  }
  for (const g of google) {
    for (const i of g?.items ?? []) {
      if (i.type === "local_pack" && i.title) add(i.title);
      if (i.type === "ai_overview") bold(i.markdown ?? "");
    }
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]);
}

export function brandPrompt(input: {
  clinicName: string;
  areaName: string;
  names: Array<[string, number]>;
}): { system: string; user: string } {
  return {
    system: "You group dental clinic names into brands. Answer with JSON only.",
    user: [
      `The clinic we report on: ${input.clinicName} (${input.areaName}).`,
      "",
      "Below are names found in ChatGPT answers and Google results, with how often each appeared.",
      "Group them into brands: branches of one chain, and spelling variants, are one brand.",
      "Leave out anything that is not a dental clinic or dental hospital (doctors' names, treatments, directories, generic phrases).",
      "For each brand give a JavaScript regular expression, case-insensitive, that finds the brand in a sentence and nothing else.",
      "Use \\s* between words and \\b around short or common words, for example orange\\s*dental or \\bOMDC\\b.",
      "Mark the clinic we report on with own: true. It must be in the list even if it does not appear below.",
      "",
      'Format: {"brands":[{"brand":"Orange Dental","pattern":"orange\\\\s*dental","own":false}]}',
      "",
      "Names:",
      ...input.names.slice(0, 300).map(([n, c]) => `${c}\t${n}`),
    ].join("\n"),
  };
}

export type BrandCheck =
  | { ok: true; own: string; brands: BrandPattern[]; dropped: string[] }
  | { ok: false; problems: string[] };

/** Patterns that would match any clinic are refused. */
const GENERIC_PROBES = [
  "klinik gigi terbaik di depok",
  "dental clinic jakarta selatan",
  "dokter gigi spesialis ortodonti",
  "rumah sakit gigi dan mulut",
];

/** A competitor whose pattern fails is dropped and named; the clinic's own
 * pattern failing fails the whole answer. */
export function checkBrands(answer: unknown, clinicName: string): BrandCheck {
  const list = (answer as { brands?: unknown } | null)?.brands;
  if (!Array.isArray(list)) return { ok: false, problems: ["no list"] };
  const brands: BrandPattern[] = [];
  const dropped: string[] = [];
  const problems: string[] = [];
  let own: string | null = null;
  // At most 60 brands, but the clinic's own is never cut off.
  const ownItem = list.find((x) => (x as { own?: unknown })?.own === true);
  const kept = list.slice(0, 60);
  if (ownItem && !kept.includes(ownItem)) kept.push(ownItem);
  for (const item of kept) {
    const b = item as { brand?: unknown; pattern?: unknown; own?: unknown };
    if (typeof b.brand !== "string" || typeof b.pattern !== "string") continue;
    let re: RegExp | null = null;
    try {
      re = new RegExp(b.pattern, "i");
    } catch {
      re = null;
    }
    const usable = re !== null && !GENERIC_PROBES.some((p) => re!.test(p));
    if (b.own === true) {
      if (!usable || !re!.test(clinicName))
        problems.push(`own pattern unusable for "${clinicName}"`);
      else own = b.pattern;
    }
    if (!usable) {
      dropped.push(b.brand);
      continue;
    }
    const brand = b.brand.trim();
    if (!brands.some((x) => x.brand === brand))
      brands.push({ brand, pattern: b.pattern });
  }
  if (!own && !problems.length) problems.push("no own brand");
  return own && !problems.length
    ? { ok: true, own, brands, dropped }
    : { ok: false, problems };
}

export function parseBrandAnswer(text: string, clinicName: string): BrandCheck {
  return checkBrands(jsonFromAnswer(text), clinicName);
}

/** Words that do not tell one clinic from another. */
const GENERIC_NAME_WORD =
  /^(?:klinik|clinic|dental|dent|gigi|dokter|drg|house|care|center|centre|family|the|and|dan|of)$/;

/**
 * Spec 031 (Nirmala test, 2026-12-05): AI also writes a clinic as "Klinik
 * Gigi Nirmala" when its brand pattern is "nirmala\s*dental", so those
 * answers were not counted. For recipe orders the clinic's own pattern also
 * matches its distinctive name after "klinik", "klinik gigi", "dental" or
 * "drg". Only the clinic's own pattern changes; a name with no distinctive
 * word of four letters or more is left as it is.
 */
export function withNameVariants(
  brands: { own: string; brands: BrandPattern[] },
  clinicName: string,
): { own: string; brands: BrandPattern[] } {
  const core = clinicName
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w && !GENERIC_NAME_WORD.test(w));
  if (!core.length || core.join("").length < 4) return brands;
  const name = core
    .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("\\s*");
  const own = `(?:${brands.own})|(?:\\b(?:klinik(?:\\s+gigi)?|dental|drg\\.?)\\s+${name}\\b)`;
  return {
    own,
    brands: brands.brands.map((b) =>
      b.pattern === brands.own ? { ...b, pattern: own } : b,
    ),
  };
}
