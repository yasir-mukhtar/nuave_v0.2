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
 */
import { answerText, hostOf } from "./answer-text";
import type { Ask, ChatgptRaw, GoogleRaw, ReportQuestion } from "./count";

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

export type FactBook = {
  facts: Record<string, Fact>;
  /** Cleaned body per evidence id, for quote checks (R-05, R-08). */
  bodies: Record<string, string>;
};

type Engine = "chatgpt" | "google";
type Cohort = "bernama" | "tanpa_nama";

type Cell = {
  answers: number;
  shown: number;
  own: string[];
  card: string[];
  linkOnly: string[];
  brand: Map<string, string[]>;
  first: Map<string, string[]>;
  site: Map<string, string[]>;
  noSite: string[];
};

const OWN = "__own__";

function matcher(forms: string[]): RegExp {
  if (forms.length === 0 || forms.some((f) => f.trim() === ""))
    throw new Error("Spec 032 R-03: a name form list may not be empty.");
  return new RegExp(forms.map((f) => `(?:${f})`).join("|"), "i");
}

function emptyCell(): Cell {
  return {
    answers: 0,
    shown: 0,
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
}): FactBook {
  const own = matcher(input.own.forms);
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
  const bodies: Record<string, string> = {};

  for (const ask of input.chatgpt) {
    if (!ask.result) continue;
    const id = `C-${ask.code}-${ask.repeat}`;
    const c = cell("chatgpt", ask.code);
    const text = answerText(ask.result.markdown);
    bodies[id] = text.body;
    c.answers += 1;
    c.shown += 1;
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
    if (!ask.result) continue;
    const id = `G-${ask.code}-${ask.repeat}`;
    const c = cell("google", ask.code);
    c.answers += 1;
    const overviews = (ask.result.items ?? []).filter(
      (i) => i.type === "ai_overview",
    );
    if (overviews.length === 0) continue;
    c.shown += 1;
    const text = answerText(overviews.map((i) => i.markdown ?? "").join("\n"));
    bodies[id] = text.body;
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
    for (const h of allSites.get(engine)!)
      if (!c.site.has(h)) c.site.set(h, []);
    const cohort: Cohort = named.get(code) ? "bernama" : "tanpa_nama";
    const y = c.shown;
    const set = (name: string, ids: string[], of = y) =>
      (facts[`${engine}.${code}.${name}`] = { x: ids.length, y: of, ids });
    set("sendiri", c.own);
    set("label_tautan", c.linkOnly);
    if (engine === "google")
      facts[`google.${code}.muncul`] = {
        x: c.shown,
        y: c.answers,
        ids: [],
      };
    if (engine === "chatgpt") {
      set("kartu_sendiri", c.card);
      set("tanpa_situs", c.noSite);
      set("pertama:sendiri", c.first.get(OWN) ?? []);
    }
    for (const [brand, ids] of c.brand) set(`merek:${brand}`, ids);
    for (const [brand, ids] of c.first)
      if (brand !== OWN) set(`pertama:${brand}`, ids);
    for (const [host, ids] of c.site) set(`situs:${host}`, ids);

    add(`${engine}.${cohort}.sendiri`, c.own.length, y, c.own);
    add(
      `${engine}.${cohort}.pertanyaan_sendiri`,
      c.own.length > 0 ? 1 : 0,
      1,
      [],
    );
    add(`${engine}.${cohort}.jawaban`, y, 0, []);
    for (const [brand, ids] of c.brand)
      add(`${engine}.${cohort}.merek:${brand}`, ids.length, 0, ids);
    for (const [host, ids] of c.site)
      add(`${engine}.${cohort}.situs:${host}`, ids.length, 0, ids);
    if (engine === "chatgpt")
      add(`${engine}.${cohort}.tanpa_situs`, c.noSite.length, 0, c.noSite);
  }
  // Brand and site totals share the cohort's answer count as denominator.
  for (const [key, t] of totals) {
    if (key.endsWith(".jawaban")) continue;
    if (/\.(merek|situs):|\.tanpa_situs$/.test(key)) {
      const [engine, cohort] = key.split(".");
      t.y = totals.get(`${engine}.${cohort}.jawaban`)?.x ?? 0;
    }
    facts[key] = t;
  }
  return { facts, bodies };
}
