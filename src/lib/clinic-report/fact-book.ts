/**
 * Spec 032 R-02, R-04: the fact book. Every count in a recipe report comes
 * from here, keyed by a readable name the investigator writes as a
 * reference ({{chatgpt.P2.sendiri}}), with the evidence ids behind it.
 *
 * "Disebut" (Yasir, 2026-12-05): a name form classed as this clinic appears
 * in the body of the answer after links and site addresses are removed.
 * Map cards and link labels are counted separately and never in the main
 * number. Since 7 December 2026 a link whose label is part of an answer
 * sentence counts: mentions are read in `answerText(...).countBody`, the
 * body with those labels in place; citation labels, sources lines and bare
 * addresses still do not count. The evidence texts keep `body`. A failed answer is left out of the denominator. An AI Overview
 * that did not show is "tidak muncul", never "0 dari 0".
 *
 * Phrase facts (`frasa:`) and value facts (`harga:`, `rating:`) are counted
 * on request from the evidence table (`evidence-table.ts`), the same full
 * texts the quote check reads; values from the numbers read once per row
 * (`numbers.ts`).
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
import { approxCovers, namesValue, readValue, wordsCover } from "./numbers";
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
  /** Price and rating facts only: evidence with an ambiguous number that
   * could change x. Not empty: the fact is "belum dapat dipastikan". */
  uncertain?: string[];
  /** Price and rating facts only: evidence in scope that failed to fetch.
   * With x = 0, the "tidak ada" the fact would say is not sure (R-16). */
  unread?: string[];
  /** Price facts only: evidence not counted that names the value in an
   * "-an" form ("Rp2,9 jutaan") or in words ("sejuta"). With x = 0,
   * "tidak ada" is not sure. */
  approx?: string[];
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
  /** The counting rule the mention facts were counted with
   * (`COUNTING_RULE`); none means rule 1 (`countingRuleOf`). */
  countingRule?: number;
};

/**
 * The counting rule a new fact book is counted with. A saved book keeps
 * the rule it was counted with, and Lampiran A explains that rule
 * (`fakta-rakit.ts`): an order resumed or assembled again after a deploy
 * reuses its saved book, so it must not explain a rule its numbers were
 * not counted with.
 * - 1: a name in link text never counts. A book saved before this
 *   version existed has none and is read as 1.
 * - 2: the counting rule of 7 December 2026: link text inside an answer
 *   sentence counts (`answerText(...).countBody`).
 * Raise it whenever a change to the count would make Lampiran A wrong
 * for books counted before it.
 */
export const COUNTING_RULE = 2;

/** The counting rule a book was counted with; a book with none is rule 1. */
export function countingRuleOf(book: { countingRule?: number }): number {
  return book.countingRule ?? 1;
}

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
    const inBody = own.test(text.countBody);
    const inCard = cards(ask.result).some((t) => own.test(t));
    const inLink =
      own.test(text.linkLabels) || text.urls.some((u) => own.test(u));
    if (inBody) c.own.push(id);
    if (inCard) c.card.push(id);
    if (inLink && !inBody) c.linkOnly.push(id);
    for (const [brand, re] of competitors)
      if (re.test(text.countBody)) push(c.brand, brand, id);
    const first = firstNamed(text.countBody, own, competitors);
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
    const inBody = own.test(text.countBody);
    const inLink =
      own.test(text.linkLabels) || text.urls.some((u) => own.test(u));
    if (inBody) c.own.push(id);
    if (inLink && !inBody) c.linkOnly.push(id);
    for (const [brand, re] of competitors)
      if (re.test(text.countBody)) push(c.brand, brand, id);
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
  return { facts, evidence, known, countingRule: COUNTING_RULE };
}

/** `[scope.]frasa:<tulisan>`, `[scope.]harga:<nilai>`, `[scope.]rating:<nilai>`:
 * scope is `chatgpt`, `google`, `jawaban` (both, the default) or `halaman`,
 * optionally with a question code. */
const SCOPED_KEY =
  /^(?:(chatgpt|google|jawaban|halaman)(?:\.([A-Z]\d+))?\.)?(frasa|harga|rating):(.+)$/;
const SCOPE_KINDS: Record<string, EvidenceKind[]> = {
  chatgpt: ["chatgpt"],
  google: ["google"],
  jawaban: ["chatgpt", "google"],
  halaman: ["halaman"],
};

/** The evidence rows a scoped key reads, fetched or not; undefined for a
 * page scope with a question code (pages have none). */
function scopeRows(book: FactBook, scope: string, code?: string) {
  if (scope === "halaman" && code) return undefined;
  const kinds = SCOPE_KINDS[scope];
  return Object.values(book.evidence).filter(
    (r) =>
      kinds.includes(r.kind) &&
      (!code || r.id.startsWith(`${r.id[0]}-${code}-`)),
  );
}

/**
 * Why a key is unknown, when the reason is worth telling the investigator:
 * a `frasa` that holds a digit (count prices and ratings with `harga:` or
 * `rating:`, so there is one way to count numbers), or a value that does
 * not read as one price or rating.
 */
export function unknownHint(key: string): string | undefined {
  const m = SCOPED_KEY.exec(key);
  if (!m) return undefined;
  const [, , , kind, text] = m;
  if (kind === "frasa") {
    try {
      phraseTokens(text);
    } catch (error) {
      if (!(error instanceof PhraseError)) throw error;
      if (error.reason === "nilai")
        return "frasa memuat harga atau rating: pakai harga: atau rating:";
      if (error.reason === "telepon")
        return "pencarian nomor telepon belum tersedia: kutip nomornya dari bukti";
      if (error.reason === "angka")
        return "frasa hanya boleh memuat angka jam atau tahun (dicocokkan menurut tulisannya); harga dan rating lewat harga: atau rating:";
    }
    return undefined;
  }
  if (
    kind !== "frasa" &&
    readValue(kind as "harga" | "rating", text) === undefined
  )
    return `bukan satu nilai ${kind}`;
  return undefined;
}

/**
 * R-04 "frasa": how many answers (or pages) hold an exact phrase of words.
 * x is the evidence holding it, y the evidence of that scope that came back
 * with text (a failed answer, or an AI Overview that did not show, is not
 * in y). Matching is `phrase-match.ts`: words whole. Undefined, read as an
 * unknown reference, for a key that is not a phrase fact, a phrase that
 * cannot be matched (any digit: numbers are counted only by `harga:` and
 * `rating:`; or under three letters), or a page scope with a question
 * code.
 */
export function phraseFact(book: FactBook, key: string): Fact | undefined {
  const m = SCOPED_KEY.exec(key);
  if (!m || m[3] !== "frasa") return undefined;
  const [, scope = "jawaban", code, , phrase] = m;
  try {
    phraseTokens(phrase);
  } catch (error) {
    if (error instanceof PhraseError) return undefined;
    throw error;
  }
  const all = scopeRows(book, scope, code);
  if (!all) return undefined;
  const rows = all.filter((r) => r.status === "terambil");
  const ids = rows.filter((r) => holdsPhrase(r, phrase)).map((r) => r.id);
  return { x: ids.length, y: rows.length, ids };
}

/**
 * R-04 "harga" and "rating" (PR E1b): how many answers (or pages) name a
 * price or a rating, read by value from the numbers of each row
 * (`numbers.ts`). A row counts when the value stands alone or as a range
 * end ("Rp350.000–650.000" names 350000 and 650000, not 500000); a rating
 * reads the same written "4,9" or "4.9". y is as for `frasa`.
 *
 * `uncertain` lists rows not counted whose ambiguous numbers could be the
 * value; `unread` lists rows in scope that failed to fetch; `approx` lists
 * rows not counted that name the price in an "-an" form ("Rp2,9 jutaan",
 * never counted as the value). A reference to a fact with `uncertain`, or
 * with `unread` or `approx` and x = 0, is held as "belum dapat dipastikan"
 * (`fact-refs.ts`), never rendered as a sure count or a sure "tidak ada".
 */
export function valueFact(book: FactBook, key: string): Fact | undefined {
  const m = SCOPED_KEY.exec(key);
  if (!m || m[3] === "frasa") return undefined;
  const [, scope = "jawaban", code, kind, raw] = m as unknown as [
    string,
    string | undefined,
    string | undefined,
    "harga" | "rating",
    string,
  ];
  const value = readValue(kind, raw);
  if (value === undefined) return undefined;
  const all = scopeRows(book, scope ?? "jawaban", code);
  if (!all) return undefined;
  const rows = all.filter((r) => r.status === "terambil");
  const ids: string[] = [];
  const uncertain: string[] = [];
  const approx: string[] = [];
  for (const r of rows) {
    const mentions = r.numbers.filter((n) => namesValue(n, kind, value));
    if (mentions.some((n) => n.kind === kind)) ids.push(r.id);
    else if (mentions.length) uncertain.push(r.id);
    else if (
      r.numbers.some(
        (n) =>
          approxCovers(n, value) || (kind === "harga" && wordsCover(n, value)),
      )
    )
      approx.push(r.id);
  }
  const unread = all.filter((r) => r.status === "gagal").map((r) => r.id);
  return { x: ids.length, y: rows.length, ids, uncertain, unread, approx };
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
  if (/(?:^|\.)(?:harga|rating):/.test(key)) return valueFact(book, key);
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
    rule: 'Merek dan situs yang dikenal tetapi tidak ada kuncinya bernilai 0 di sel atau kelompok itu: {{mesin.kode.merek:Nama}}, {{mesin.kode.situs:host}}, {{chatgpt.kode.pertama:Nama}}. Jumlah jawaban yang menyebut harga atau rating tertentu, menurut nilainya: {{jawaban.harga:650000}} (Rp650.000 sendiri atau sebagai ujung rentang, misalnya "Rp350.000–650.000"; harga di tengah rentang tidak dihitung), {{chatgpt.rating:4,9}} (4,9 dan 4.9 sama). Jumlah jawaban yang memuat kata persis: {{chatgpt.frasa:gigi palsu}}; angka di frasa hanya jam atau tahun, dicocokkan menurut tulisannya (nomor telepon belum bisa dicari: kutip dari bukti). Lingkupnya {{chatgpt.…}}, {{google.…}}, {{jawaban.…}} (keduanya), {{halaman.…}}, atau dengan kode pertanyaan ({{chatgpt.P2.harga:…}}). Frasa yang memuat harga, rating, atau angka lain tidak dikenal: pakai harga: atau rating:. Bentuk "-an" ("Rp2,9 jutaan", "Rp1.9 juta-an") tidak dihitung sebagai nilainya. Hitungan harga atau rating yang bisa berubah karena angka yang tidak jelas maksudnya, atau karena sumber gagal diambil atau bentuk "-an", berstatus "belum dapat dipastikan" dan kalimatnya ditahan. "Disebut pertama" di Google belum dihitung.',
  };
}
