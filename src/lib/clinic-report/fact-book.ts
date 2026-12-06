/**
 * Spec 032 R-02, R-04: the fact book. Every count in a recipe report comes
 * from here, keyed by a readable name the investigator writes as a
 * reference ({{chatgpt.P2.sendiri}}), with the evidence ids behind it.
 *
 * "Disebut" (Yasir, 2026-12-05): a name form classed as this clinic appears
 * in the body of the answer after links and site addresses are removed.
 * Map cards and link labels are counted separately and never in the main
 * number. A failed answer is left out of the denominator. An AI Overview
 * that did not show is "tidak muncul", never "0 dari 0".
 *
 * Phrase facts (`frasa:`) are counted on request from the evidence table
 * (`evidence-table.ts`), the same full texts the quote check reads.
 *
 * Still short of R-04 (recorded in the spec's verification record; each
 * reads "tidak dikenal", never a silent 0, through `lookupFact`):
 * - "disebut pertama" is counted for ChatGPT only; Google's is "belum
 *   dihitung" (Spec 032 PR E1 keeps it so);
 * - `muncul`, `peta`, `peta_sendiri` and `tidak_terambil` have cell facts
 *   but no cohort (bernama / tanpa_nama) totals;
 * - `pertanyaan_sendiri` counts questions in x, while its ids are the
 *   answers that named the clinic, so x is not the number of ids.
 */
import { answerText, hostOf } from "./answer-text";
import type { Ask, ChatgptRaw, GoogleRaw, ReportQuestion } from "./count";
import {
  buildEvidenceTable,
  holdsPhrase,
  type EvidenceKind,
  type EvidenceTable,
} from "./evidence-table";
import { PhraseError, phraseTokens } from "./phrase-match";
import type { ProfileRow, ReadPage } from "./recipe-evidence";

/** R-03: the name forms of one clinic, as regular-expression sources. */
export type NameForms = { brand: string; forms: string[] };

export type Fact = {
  /** Numerator; for a value-only fact, the value. */
  x: number;
  /** Denominator; 0 means the thing did not show (never printed as "0 dari 0"). */
  y: number;
  /** Evidence ids behind x (C-P2-3, G-H1-1, ...). */
  ids: string[];
};

/** The brands and sites known in the case, per engine. A known brand or
 * site with no fact for a cell is 0 of that cell's answers (`lookupFact`). */
export type KnownNames = {
  merek: string[];
  situs: Record<Engine, string[]>;
};

export type FactBook = {
  facts: Record<string, Fact>;
  /** Every evidence id with its full text, source and fetch status, for
   * quote checks, phrase facts and the search (R-05, R-08, R-16). */
  evidence: EvidenceTable;
  known?: KnownNames;
};

type Engine = "chatgpt" | "google";
type Cohort = "bernama" | "tanpa_nama";

type Cell = {
  /** Asks made, failed ones included. */
  asked: number;
  /** Asks that came back (the denominator for "muncul" and the map). */
  answers: number;
  shown: number;
  /** Ids of the answers that showed (Google: an AI Overview). */
  shownIds: string[];
  failed: string[];
  /** Google: answers with a map (local pack), and with the clinic in it. */
  map: string[];
  mapOwn: string[];
  own: string[];
  card: string[];
  linkOnly: string[];
  brand: Map<string, string[]>;
  first: Map<string, string[]>;
  site: Map<string, string[]>;
  noSite: string[];
};

const OWN = "__own__";

/** The clinic's own forms come from `literalPattern` (name-forms.ts), whose
 * Unicode word edges need the `u` flag; competitors keep the brand step's
 * patterns, compiled as before. */
function matcher(forms: string[], flags = "i"): RegExp {
  if (forms.length === 0 || forms.some((f) => f.trim() === ""))
    throw new Error("Spec 032 R-03: a name form list may not be empty.");
  return new RegExp(forms.map((f) => `(?:${f})`).join("|"), flags);
}

function emptyCell(): Cell {
  return {
    asked: 0,
    answers: 0,
    shown: 0,
    shownIds: [],
    failed: [],
    map: [],
    mapOwn: [],
    own: [],
    card: [],
    linkOnly: [],
    brand: new Map(),
    first: new Map(),
    site: new Map(),
    noSite: [],
  };
}

function push(map: Map<string, string[]>, key: string, id: string) {
  const list = map.get(key) ?? [];
  list.push(id);
  map.set(key, list);
}

/** Who is named first in a body, among the clinic and its competitors. */
function firstNamed(
  body: string,
  own: RegExp,
  competitors: Array<[string, RegExp]>,
): string | null {
  let best: [string, number] | null = null;
  for (const [name, re] of [[OWN, own] as [string, RegExp], ...competitors]) {
    const m = re.exec(body);
    if (m && (!best || m.index < best[1])) best = [name, m.index];
  }
  return best ? best[0] : null;
}

function cards(raw: ChatgptRaw): string[] {
  return (raw.items ?? [])
    .filter((i) => i.type === "chat_gpt_local_businesses")
    .flatMap((i) => i.items ?? [])
    .map((e) => e.title ?? "");
}

export function buildFactBook(input: {
  questions: ReportQuestion[];
  chatgpt: Ask<ChatgptRaw>[];
  google: Ask<GoogleRaw>[];
  own: NameForms;
  competitors: NameForms[];
  /** The pages read for the recipe (`H-n`) and the business profiles
   * (`P-n`); only quoted and searched, never counted. */
  pages?: ReadPage[];
  profiles?: ProfileRow[];
}): FactBook {
  const own = matcher(input.own.forms, "iu");
  const competitors: Array<[string, RegExp]> = input.competitors.map((c) => [
    c.brand,
    matcher(c.forms),
  ]);
  const named = new Map(input.questions.map((q) => [q.code, q.named]));
  const cells = new Map<string, Cell>();
  const cell = (e: Engine, code: string) => {
    const key = `${e}.${code}`;
    if (!cells.has(key)) cells.set(key, emptyCell());
    return cells.get(key)!;
  };

  for (const ask of input.chatgpt) {
    const id = `C-${ask.code}-${ask.repeat}`;
    const c = cell("chatgpt", ask.code);
    c.asked += 1;
    if (!ask.result) {
      c.failed.push(id);
      continue;
    }
    const text = answerText(ask.result.markdown);
    c.answers += 1;
    c.shown += 1;
    c.shownIds.push(id);
    const inBody = own.test(text.body);
    const inCard = cards(ask.result).some((t) => own.test(t));
    const inLink =
      own.test(text.linkLabels) || text.urls.some((u) => own.test(u));
    if (inBody) c.own.push(id);
    if (inCard) c.card.push(id);
    if (inLink && !inBody) c.linkOnly.push(id);
    for (const [brand, re] of competitors)
      if (re.test(text.body)) push(c.brand, brand, id);
    const first = firstNamed(text.body, own, competitors);
    if (first) push(c.first, first, id);
    const hosts = new Set(
      [...text.urls, ...(ask.result.sources ?? []).map((s) => s.url ?? "")].map(
        hostOf,
      ),
    );
    hosts.delete("");
    for (const h of hosts) push(c.site, h, id);
    if (hosts.size === 0) c.noSite.push(id);
  }

  for (const ask of input.google) {
    const id = `G-${ask.code}-${ask.repeat}`;
    const c = cell("google", ask.code);
    c.asked += 1;
    if (!ask.result) {
      c.failed.push(id);
      continue;
    }
    c.answers += 1;
    // The map (DataForSEO `local_pack`, one item per business).
    const pack = (ask.result.items ?? []).filter(
      (i) => i.type === "local_pack",
    );
    if (pack.length) {
      c.map.push(id);
      if (pack.some((i) => own.test(i.title ?? ""))) c.mapOwn.push(id);
    }
    const overviews = (ask.result.items ?? []).filter(
      (i) => i.type === "ai_overview",
    );
    if (overviews.length === 0) continue;
    c.shown += 1;
    c.shownIds.push(id);
    const text = answerText(overviews.map((i) => i.markdown ?? "").join("\n"));
    const inBody = own.test(text.body);
    const inLink =
      own.test(text.linkLabels) || text.urls.some((u) => own.test(u));
    if (inBody) c.own.push(id);
    if (inLink && !inBody) c.linkOnly.push(id);
    for (const [brand, re] of competitors)
      if (re.test(text.body)) push(c.brand, brand, id);
    const refs = new Set(
      overviews.flatMap((i) =>
        ((i.references as Array<{ url?: string }> | undefined) ?? []).map((r) =>
          hostOf(r.url),
        ),
      ),
    );
    refs.delete("");
    for (const h of refs) push(c.site, h, id);
  }

  const facts: Record<string, Fact> = {};
  const totals = new Map<string, Fact>();
  const add = (key: string, x: number, y: number, ids: string[]) => {
    const t = totals.get(key) ?? { x: 0, y: 0, ids: [] };
    t.x += x;
    t.y += y;
    t.ids.push(...ids);
    totals.set(key, t);
  };

  // Every known brand and site gets a fact in every cell, 0 when absent, so
  // "tidak pernah disebut / dikutip" has a reference to stand on.
  const allBrands = new Set(competitors.map(([b]) => b));
  const allSites = new Map<Engine, Set<string>>([
    ["chatgpt", new Set()],
    ["google", new Set()],
  ]);
  for (const [key, c] of cells)
    for (const h of c.site.keys())
      allSites.get(key.split(".")[0] as Engine)!.add(h);
  for (const [key, c] of cells) {
    const [engine, code] = key.split(".") as [Engine, string];
    for (const b of allBrands) if (!c.brand.has(b)) c.brand.set(b, []);
    // "Disebut pertama" is counted for ChatGPT only; there every known name
    // has a fact, 0 when it is never first.
    if (engine === "chatgpt")
      for (const b of [OWN, ...allBrands])
        if (!c.first.has(b)) c.first.set(b, []);
    for (const h of allSites.get(engine)!)
      if (!c.site.has(h)) c.site.set(h, []);
    const cohort: Cohort = named.get(code) ? "bernama" : "tanpa_nama";
    const y = c.shown;
    const set = (name: string, ids: string[], of = y) =>
      (facts[`${engine}.${code}.${name}`] = { x: ids.length, y: of, ids });
    set("sendiri", c.own);
    set("label_tautan", c.linkOnly);
    // Failed answers are out of every denominator; this says how many.
    set("tidak_terambil", c.failed, c.asked);
    if (engine === "google") {
      set("muncul", c.shownIds, c.answers);
      set("peta", c.map, c.answers);
      set("peta_sendiri", c.mapOwn, c.map.length);
    }
    if (engine === "chatgpt") {
      set("kartu_sendiri", c.card);
      set("tanpa_situs", c.noSite);
    }
    for (const [brand, ids] of c.brand) set(`merek:${brand}`, ids);
    for (const [brand, ids] of c.first)
      set(`pertama:${brand === OWN ? "sendiri" : brand}`, ids);
    for (const [host, ids] of c.site) set(`situs:${host}`, ids);

    add(`${engine}.${cohort}.sendiri`, c.own.length, y, c.own);
    add(`${engine}.${cohort}.label_tautan`, c.linkOnly.length, y, c.linkOnly);
    if (engine === "chatgpt")
      add(`${engine}.${cohort}.kartu_sendiri`, c.card.length, y, c.card);
    // A question whose every ask failed is not a question asked.
    if (c.answers > 0)
      add(
        `${engine}.${cohort}.pertanyaan_sendiri`,
        c.own.length > 0 ? 1 : 0,
        1,
        c.own,
      );
    add(`${engine}.${cohort}.jawaban`, y, 0, []);
    for (const [brand, ids] of c.brand)
      add(`${engine}.${cohort}.merek:${brand}`, ids.length, 0, ids);
    for (const [host, ids] of c.site)
      add(`${engine}.${cohort}.situs:${host}`, ids.length, 0, ids);
    // Every cohort total sums the same answers as its cells (Astra, PR D).
    for (const [brand, ids] of c.first)
      add(
        `${engine}.${cohort}.pertama:${brand === OWN ? "sendiri" : brand}`,
        ids.length,
        0,
        ids,
      );
    if (engine === "chatgpt")
      add(`${engine}.${cohort}.tanpa_situs`, c.noSite.length, 0, c.noSite);
  }
  // Brand and site totals share the cohort's answer count as denominator.
  for (const [key, t] of totals) {
    if (key.endsWith(".jawaban")) continue;
    if (/\.(merek|situs|pertama):|\.tanpa_situs$/.test(key)) {
      const [engine, cohort] = key.split(".");
      t.y = totals.get(`${engine}.${cohort}.jawaban`)?.x ?? 0;
    }
    facts[key] = t;
  }
  const known: KnownNames = {
    merek: [...allBrands].sort(),
    situs: {
      chatgpt: [...allSites.get("chatgpt")!].sort(),
      google: [...allSites.get("google")!].sort(),
    },
  };
  const evidence = buildEvidenceTable({
    questions: input.questions,
    chatgpt: input.chatgpt,
    google: input.google,
    pages: input.pages,
    profiles: input.profiles,
  });
  return { facts, evidence, known };
}

/** `[scope.]frasa:<tulisan>`: scope is `chatgpt`, `google`, `jawaban` (both,
 * the default) or `halaman`, optionally with a question code. */
const PHRASE_KEY =
  /^(?:(chatgpt|google|jawaban|halaman)(?:\.([A-Z]\d+))?\.)?frasa:(.+)$/;
const PHRASE_KINDS: Record<string, EvidenceKind[]> = {
  chatgpt: ["chatgpt"],
  google: ["google"],
  jawaban: ["chatgpt", "google"],
  halaman: ["halaman"],
};

/**
 * R-04 "frasa": how many answers (or pages) hold an exact phrase, such as a
 * price. x is the evidence holding it, y the evidence of that scope that
 * came back with text (a failed answer, or an AI Overview that did not
 * show, is not in y). Matching is `phrase-match.ts`: numbers by value
 * ("300.000" = "Rp300.000" = "Rp300 ribu"; never part of "Rp1.300.000"),
 * words whole. Undefined, read as an unknown reference, for a key that is
 * not a phrase fact, a phrase that cannot be matched (no number and under
 * three letters), or a page scope with a question code (pages have none).
 */
export function phraseFact(book: FactBook, key: string): Fact | undefined {
  const m = PHRASE_KEY.exec(key);
  if (!m) return undefined;
  const [, scope = "jawaban", code, phrase] = m;
  if (scope === "halaman" && code) return undefined;
  try {
    phraseTokens(phrase);
  } catch (error) {
    if (error instanceof PhraseError) return undefined;
    throw error;
  }
  const kinds = PHRASE_KINDS[scope];
  const rows = Object.values(book.evidence).filter(
    (r) =>
      kinds.includes(r.kind) &&
      r.status === "terambil" &&
      (!code || r.id.startsWith(`${r.id[0]}-${code}-`)),
  );
  const ids = rows.filter((r) => holdsPhrase(r, phrase)).map((r) => r.id);
  return { x: ids.length, y: rows.length, ids };
}

const NAMED_KEY = /^(chatgpt|google)\.([^.]+)\.(merek|situs|pertama):(.+)$/;

/**
 * A fact by key. A known brand or site with no fact of its own is 0 of the
 * cell's answers, so "tidak pernah disebut / dikutip" can be referenced
 * without the dictionary listing every brand and site in every cell (Fable,
 * PR #254: about 2,300 keys for Nirmala). The zero is given only where
 * the full book computes that measure (so the compact dictionary and the
 * full book read the same); anything else is unknown, never a silent 0.
 * "pertama" is counted for ChatGPT only.
 */
export function lookupFact(book: FactBook, key: string): Fact | undefined {
  const fact = book.facts[key];
  if (fact) return fact;
  if (/(?:^|\.)frasa:/.test(key)) return phraseFact(book, key);
  if (!book.known) return fact;
  const m = NAMED_KEY.exec(key);
  if (!m) return undefined;
  const [, engine, scope, kind, name] = m as unknown as [
    string,
    Engine,
    string,
    string,
    string,
  ];
  const known =
    kind === "situs"
      ? book.known.situs[engine].includes(name)
      : book.known.merek.includes(name) &&
        (kind === "merek" || engine === "chatgpt");
  const base = book.facts[`${engine}.${scope}.sendiri`];
  if (!known || !base) return undefined;
  return { x: 0, y: base.y, ids: [] };
}

/**
 * The dictionary the investigator receives (R-05): every fact except brand,
 * site and first-named facts of 0, plus the known brands and sites. Any
 * known name in any cell or cohort can still be referenced and reads 0
 * there (`lookupFact`).
 */
export function compactFacts(book: FactBook): {
  facts: Record<string, [number, number]>;
  known: KnownNames;
  rule: string;
} {
  const facts: Record<string, [number, number]> = {};
  for (const [key, f] of Object.entries(book.facts))
    if (f.x !== 0 || !/\.(?:merek|situs):|\.pertama:(?!sendiri$)/.test(key))
      facts[key] = [f.x, f.y];
  return {
    facts,
    known: book.known ?? { merek: [], situs: { chatgpt: [], google: [] } },
    rule: 'Merek dan situs yang dikenal tetapi tidak ada kuncinya bernilai 0 di sel atau kelompok itu: {{mesin.kode.merek:Nama}}, {{mesin.kode.situs:host}}, {{chatgpt.kode.pertama:Nama}}. Jumlah jawaban yang memuat tulisan persis: {{chatgpt.frasa:Rp269.000}}, {{google.frasa:…}}, {{jawaban.frasa:…}} (keduanya), {{halaman.frasa:…}}, atau dengan kode pertanyaan ({{chatgpt.P2.frasa:…}}). "Disebut pertama" di Google belum dihitung.',
  };
}
