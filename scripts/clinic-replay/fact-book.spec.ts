/**
 * Spec 032 AC-01, AC-03: the fact book on saved orders, against reference
 * numbers checked by hand (`experiments/laporan-konsultan/m6-pendekatan/
 * 20-uji-gratis.md`; Spec 032 wins where they differ). Offline and free; runs
 * only with CLINIC_REPLAY=1 and the exports in .clinic-fixtures/ (never in Git):
 *
 *   CLINIC_REPLAY=1 npx vitest run --config vitest.live-provider.config.ts scripts/clinic-replay/fact-book.spec.ts
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import type {
  Ask,
  ChatgptRaw,
  GoogleRaw,
  ReportQuestion,
} from "../../src/lib/clinic-report/count";
import {
  buildFactBook,
  compactFacts,
  lookupFact,
  type FactBook,
  type NameForms,
} from "../../src/lib/clinic-report/fact-book";
import {
  buildSearchIndex,
  cari,
} from "../../src/lib/clinic-report/evidence-table";
import { renderRefs } from "../../src/lib/clinic-report/fact-refs";
import {
  factBookFor,
  nameFormTexts,
} from "../../src/lib/clinic-report/fakta-case";
import {
  buildNameForms,
  harvestNameForms,
  nameTokens,
  type ClassifiedForm,
} from "../../src/lib/clinic-report/name-forms";
import {
  cohortProblems,
  compactProblems,
} from "../../src/lib/clinic-report/fact-book.test-helper";
import { FIXTURES } from "./load";

const NIRMALA = "b59e09014e51537f7f2fdc930838d247";
const ORANGE = "849d94f1f2c5860f402aeaaf3abad841";

type Row = { item: string; body: string };
const rows = (id: string, kind: string): Row[] =>
  JSON.parse(readFileSync(join(FIXTURES, id, `${kind}.json`), "utf8"))[0]
    .results as Row[];

function asks<T>(id: string, kind: string): Ask<T>[] {
  return rows(id, kind).map((r) => {
    const [code, repeat] = r.item.split("-");
    return {
      code,
      repeat: Number(repeat),
      result: (JSON.parse(r.body).result ?? null) as T | null,
    };
  });
}

/** R-03 name forms, stored as a test file instead of a model call. */
const FORMS: Record<string, NameForms> = {
  [NIRMALA]: { brand: "Nirmala Dental", forms: ["\\bnirmala\\b"] },
  [ORANGE]: { brand: "Orange Dental House", forms: ["orange\\s*dental"] },
};

function bookFor(id: string, drop?: string): FactBook {
  const questions = JSON.parse(rows(id, "questions")[0].body)
    .questions as ReportQuestion[];
  const brands = JSON.parse(rows(id, "brands")[0].body) as {
    own: string;
    brands: Array<{ brand: string; pattern: string }>;
  };
  return buildFactBook({
    questions,
    chatgpt: asks<ChatgptRaw>(id, "ask-chatgpt").filter(
      (a) => `C-${a.code}-${a.repeat}` !== drop,
    ),
    google: asks<GoogleRaw>(id, "ask-google"),
    own: FORMS[id],
    competitors: brands.brands
      .filter((b) => b.pattern !== brands.own)
      .map((b) => ({ brand: b.brand, forms: [b.pattern] })),
  });
}

const run =
  process.env.CLINIC_REPLAY === "1" &&
  existsSync(join(FIXTURES, NIRMALA)) &&
  existsSync(join(FIXTURES, ORANGE));

describe.runIf(run)("Spec 032 AC-01 reference numbers", () => {
  it("Nirmala", () => {
    const f = bookFor(NIRMALA).facts;
    const xy = (k: string) => [f[k]?.x, f[k]?.y];
    expect(xy("chatgpt.tanpa_nama.sendiri")).toEqual([15, 70]);
    expect(xy("google.tanpa_nama.sendiri")).toEqual([6, 30]);
    expect(xy("chatgpt.P2.sendiri")).toEqual([3, 5]);
    expect(xy("chatgpt.T3.sendiri")).toEqual([1, 5]);
    expect(xy("chatgpt.N1.situs:caribisnis.id")).toEqual([5, 5]);
    expect(xy("chatgpt.P2.situs:damessa.id")).toEqual([5, 5]);
    expect(xy("chatgpt.tanpa_nama.merek:FDC Dental Clinic")).toEqual([44, 70]);
    expect(f["chatgpt.H1.merek:FDC Dental Clinic"].ids).not.toContain("C-H1-5");
    expect(xy("chatgpt.tanpa_nama.situs:nirmaladental.com")).toEqual([9, 70]);
  });

  it("Nirmala without name variants: 7 of 70", () => {
    const questions = JSON.parse(rows(NIRMALA, "questions")[0].body).questions;
    const f = buildFactBook({
      questions,
      chatgpt: asks<ChatgptRaw>(NIRMALA, "ask-chatgpt"),
      google: asks<GoogleRaw>(NIRMALA, "ask-google"),
      own: { brand: "Nirmala Dental", forms: ["nirmala\\s*dental"] },
      competitors: [],
    }).facts;
    expect([
      f["chatgpt.tanpa_nama.sendiri"].x,
      f["google.tanpa_nama.sendiri"].x,
    ]).toEqual([7, 0]);
  });

  it("Orange: the E5 table, cell by cell", () => {
    const f = bookFor(ORANGE).facts;
    // Spec 031 E5 Orange table (`e5-orange/orange.md`): ChatGPT, then AI
    // Overview ("-" = did not show). N4 Google is 5, as in the report: the
    // fifth mention is link text inside an answer sentence, counted since
    // the counting rule of 7 December 2026.
    const table: Record<string, [string, string]> = {
      H1: ["5/5", "5/5"],
      H2: ["5/5", "0/5"],
      H3: ["0/5", "0/4"],
      A2: ["5/5", "-"],
      L2: ["2/5", "-"],
      L1: ["1/5", "-"],
      T1: ["0/5", "-"],
      A3: ["0/5", "0/5"],
      T2: ["0/5", "-"],
      T3: ["0/5", "-"],
      P1: ["0/5", "0/3"],
      P2: ["0/5", "-"],
      P3: ["0/5", "-"],
      A1: ["0/5", "-"],
      N1: ["5/5", "5/5"],
      N2: ["5/5", "2/2"],
      N3: ["5/5", "-"],
      N4: ["5/5", "5/5"],
    };
    for (const [code, [c, g]] of Object.entries(table)) {
      const own = (e: string) => f[`${e}.${code}.sendiri`];
      expect(`${own("chatgpt").x}/${own("chatgpt").y}`, `${code} ChatGPT`).toBe(
        c,
      );
      const shown = f[`google.${code}.muncul`].x;
      expect(
        shown === 0 ? "-" : `${own("google").x}/${own("google").y}`,
        `${code} Google`,
      ).toBe(g);
    }
    expect(f["chatgpt.tanpa_nama.sendiri"].x).toBe(18);
  });
});

/** R-03 on the replay: a stored classing instead of the model. Nirmala:
 * every phrase is this clinic (the AC-01 reading). Orange: "Sahabat Orange"
 * (the clinic's own greeting) is not a name; the rest is this clinic. */
const STORED_NAMES: Record<string, { name: string; core: RegExp }> = {
  [NIRMALA]: {
    name: "Nirmala Dental",
    core: /(?:klinik\s+(?:gigi\s+)?)?nirmala(?:\s+dental)?/i,
  },
  [ORANGE]: {
    name: "Orange Dental House",
    core: /orange\s*dental(?:\s+house)?/i,
  },
};

function storedClasses(id: string, candidates: string[]): ClassifiedForm[] {
  const { core } = STORED_NAMES[id];
  return candidates.map((form) => {
    const m = core.exec(form);
    return m && /dental|nirmala/i.test(m[0]) && !/sahabat orange/i.test(form)
      ? { form, class: "klinik_ini", name: m[0] }
      : { form, class: "bukan_nama", name: form };
  });
}

function namedBook(id: string) {
  const sitePages = JSON.parse(rows(id, "site-pages")[0].body) as Array<{
    title?: string;
    text?: string;
  }>;
  const chatgpt = asks<ChatgptRaw>(id, "ask-chatgpt");
  const google = asks<GoogleRaw>(id, "ask-google");
  const { name } = STORED_NAMES[id];
  const tokens = nameTokens(name);
  const candidates = harvestNameForms(
    nameFormTexts({ chatgpt, google, sitePages }),
    tokens,
  );
  const forms = buildNameForms({
    clinicName: name,
    tokens,
    classes: storedClasses(id, candidates),
  });
  const brands = JSON.parse(rows(id, "brands")[0].body) as {
    own: string;
    brands: Array<{ brand: string; pattern: string }>;
  };
  const book = factBookFor({
    questions: JSON.parse(rows(id, "questions")[0].body).questions,
    chatgpt,
    google,
    own: forms.own,
    brands,
  });
  return { candidates, forms, book, chatgpt, google };
}

describe.runIf(run)("Spec 032 R-03 name forms on saved orders", () => {
  it("Nirmala: harvested forms give the AC-01 numbers; no site address is a form", () => {
    const { candidates, forms, book } = namedBook(NIRMALA);
    expect(candidates).toContain("Klinik Gigi Nirmala Depok");
    expect(candidates).toContain("Nirmala Dental");
    expect(candidates.some((c) => /\.com|nirmaladental/i.test(c))).toBe(false);
    expect(forms.conflicts).toEqual([]);
    const f = book.facts;
    expect([
      f["chatgpt.tanpa_nama.sendiri"].x,
      f["chatgpt.tanpa_nama.sendiri"].y,
    ]).toEqual([15, 70]);
    expect([
      f["google.tanpa_nama.sendiri"].x,
      f["google.tanpa_nama.sendiri"].y,
    ]).toEqual([6, 30]);
    expect([f["chatgpt.P2.sendiri"].x, f["chatgpt.P2.sendiri"].y]).toEqual([
      3, 5,
    ]);
  });

  it("Orange: harvested forms keep the E5 total, and the greeting is not a name", () => {
    const { candidates, forms, book } = namedBook(ORANGE);
    expect(candidates.some((c) => /sahabat orange/i.test(c))).toBe(true);
    expect(forms.conflicts).toEqual([]);
    expect(book.facts["chatgpt.tanpa_nama.sendiri"].x).toBe(18);
    // G-N4-2 names Orange as link text inside its sentence ("informasi
    // resmi [Orange Dental] dan …"): counted since 7 December 2026.
    expect(book.facts["google.N4.sendiri"].x).toBe(5);
  });
});

describe.runIf(run)("Spec 032 R-04 new vocabulary on saved orders", () => {
  for (const id of [NIRMALA, ORANGE])
    it(`is consistent with the answers (${id === NIRMALA ? "Nirmala" : "Orange"})`, () => {
      const { book, chatgpt, google } = namedBook(id);
      const f = book.facts;
      const failed =
        chatgpt.filter((a) => !a.result).length +
        google.filter((a) => !a.result).length;
      const notTaken = Object.entries(f)
        .filter(([k]) => /^(chatgpt|google)\.[A-Z]\d\.tidak_terambil$/.test(k))
        .reduce((s, [, v]) => s + v.x, 0);
      expect(notTaken).toBe(failed);
      for (const [key, fact] of Object.entries(f)) {
        if (/\.(muncul|pertanyaan_sendiri)$/.test(key) && fact.x > 0)
          expect(fact.ids.length, key).toBeGreaterThan(0);
        if (/\.muncul$/.test(key)) expect(fact.ids.length, key).toBe(fact.x);
        if (/\.peta(_sendiri)?$/.test(key))
          expect(fact.x, key).toBeLessThanOrEqual(fact.y);
      }
      const maps = google.filter((a) =>
        (a.result?.items ?? []).some((i) => i.type === "local_pack"),
      ).length;
      expect(
        Object.entries(f)
          .filter(([k]) => /^google\.[A-Z]\d\.peta$/.test(k))
          .reduce((s, [, v]) => s + v.x, 0),
      ).toBe(maps);
      for (const cohort of ["tanpa_nama", "bernama"]) {
        expect(f[`chatgpt.${cohort}.kartu_sendiri`]).toBeDefined();
        expect(f[`chatgpt.${cohort}.label_tautan`]).toBeDefined();
        expect(f[`google.${cohort}.label_tautan`]).toBeDefined();
      }
    });

  it("Orange: the clinic is in Google's map for its named questions", () => {
    const f = namedBook(ORANGE).book.facts;
    expect([
      f["google.N4.peta_sendiri"].x,
      f["google.N4.peta_sendiri"].y,
    ]).toEqual([5, 5]);
  });

  for (const id of [NIRMALA, ORANGE])
    it(`sums every cohort from its cells, and the compact dictionary reads like the full book (${id === NIRMALA ? "Nirmala" : "Orange"})`, () => {
      const { book } = namedBook(id);
      const questions = JSON.parse(rows(id, "questions")[0].body)
        .questions as ReportQuestion[];
      expect(cohortProblems(book, questions)).toEqual([]);
      expect(compactProblems(book)).toEqual([]);
      if (id === NIRMALA) {
        // Astra's case: FDC first in the body of 22 of 70 unnamed answers.
        const fdc = book.facts["chatgpt.tanpa_nama.pertama:FDC Dental Clinic"];
        expect([fdc.x, fdc.y]).toEqual([22, 70]);
      }
    });

  it("the compact dictionary is a fraction of the full one, and its zeros still render", () => {
    const { book } = namedBook(NIRMALA);
    const compact = compactFacts(book);
    expect(Object.keys(book.facts).length).toBeGreaterThan(2_000);
    expect(Object.keys(compact.facts).length).toBeLessThan(800);
    // A known site with no fact in the compact dictionary reads 0 of y.
    const site = "nirmaladental.com";
    expect(compact.known.situs.chatgpt).toContain(site);
    const slim: FactBook = {
      facts: Object.fromEntries(
        Object.entries(compact.facts).map(([k, [x, y]]) => [
          k,
          { x, y, ids: [] },
        ]),
      ),
      evidence: book.evidence,
      known: compact.known,
    };
    expect(renderRefs(`{{chatgpt.T1.situs:${site}}}`, slim).text).toBe(
      renderRefs(`{{chatgpt.T1.situs:${site}}}`, book).text,
    );
  });
});

describe.runIf(run)("Spec 032 AC-03 fact tests", () => {
  it("dropping one answer lowers the denominator", () => {
    const full = bookFor(NIRMALA).facts["chatgpt.P2.sendiri"];
    const less = bookFor(NIRMALA, "C-P2-1").facts["chatgpt.P2.sendiri"];
    expect(less.y).toBe(full.y - 1);
  });

  it("a quote moved to another answer is held", () => {
    const book = bookFor(NIRMALA);
    const { id, text: body } = Object.values(book.evidence).find((r) =>
      r.id.startsWith("C-N2-"),
    )!;
    const quote = body.replace(/\s+/g, " ").trim().slice(0, 60);
    const ok = renderRefs(`{{kutip:${id}:"${quote}"}}`, book).problems;
    const other = id === "C-T1-1" ? "C-T1-2" : "C-T1-1";
    const moved = renderRefs(`{{kutip:${other}:"${quote}"}}`, book).problems;
    expect(ok).toEqual([]);
    expect(moved.map((p) => p.kind)).toEqual(["quote"]);
  });
});

/** The recipe pages (`H-n`) and profiles (`P-n`) of a saved order, the way
 * `frozenSources` reads them from the frozen case. */
function sourcesFor(id: string) {
  const urls = JSON.parse(rows(id, "recipe-pages")[0].body).urls as string[];
  const read = new Map(
    rows(id, "recipe-page").map((r) => [
      r.item,
      JSON.parse(r.body).markdown as string | null,
    ]),
  );
  return {
    pages: urls.map((url) => ({ url, markdown: read.get(url) ?? null })),
    profiles: JSON.parse(rows(id, "profiles")[0].body),
  };
}

describe.runIf(run)("Spec 032 PR E1 evidence table on Nirmala", () => {
  const nirmala = () => {
    const base = bookFor(NIRMALA);
    const { pages, profiles } = sourcesFor(NIRMALA);
    const book = factBookFor({
      questions: JSON.parse(rows(NIRMALA, "questions")[0].body).questions,
      chatgpt: asks<ChatgptRaw>(NIRMALA, "ask-chatgpt"),
      google: asks<GoogleRaw>(NIRMALA, "ask-google"),
      own: FORMS[NIRMALA],
      brands: JSON.parse(rows(NIRMALA, "brands")[0].body),
      pages,
      profiles,
    });
    return { base, book, pages };
  };

  it("keeps the AC-01 numbers with pages and profiles in the book", () => {
    const { base, book } = nirmala();
    expect(book.facts).toEqual(base.facts);
    const xy = (k: string) => [book.facts[k].x, book.facts[k].y];
    expect(xy("chatgpt.tanpa_nama.sendiri")).toEqual([15, 70]);
    expect(xy("google.tanpa_nama.sendiri")).toEqual([6, 30]);
    expect(xy("chatgpt.tanpa_nama.merek:FDC Dental Clinic")).toEqual([44, 70]);
  });

  it("accepts a quote from H-2 with its site label, and holds it under another id", () => {
    const { book } = nirmala();
    const h2 = book.evidence["H-2"];
    expect(h2.label).toBe("halaman situs nirmaladental.com/pasang-behel");
    expect(h2.status).toBe("terambil");
    const quote = h2.text
      .replace(/\s+/g, " ")
      .trim()
      .slice(400, 460)
      .replace(/"/g, "")
      .trim();
    const ok = renderRefs(`{{kutip:H-2:"${quote}"}}`, book);
    expect(ok.problems).toEqual([]);
    expect(ok.text).toContain("(halaman situs nirmaladental.com/pasang-behel)");
    expect(
      renderRefs(`{{kutip:C-N1-1:"${quote}"}}`, book).problems.map(
        (p) => p.kind,
      ),
    ).toEqual(["quote"]);
  });

  it("keeps every page whole (no 12,000-character cut) and marks the failed reads", () => {
    const { book, pages } = nirmala();
    const longest = Object.values(book.evidence)
      .filter((r) => r.kind === "halaman")
      .sort((a, b) => b.text.length - a.text.length)[0];
    expect(longest.text.length).toBeGreaterThan(12_000);
    const tail = longest.text
      .replace(/\s+/g, " ")
      .trim()
      .slice(-80, -20)
      .replace(/"/g, "");
    expect(
      renderRefs(`{{kutip:${longest.id}:"${tail}"}}`, book).problems,
    ).toEqual([]);
    const failed = Object.values(book.evidence)
      .filter((r) => r.kind === "halaman" && r.status === "gagal")
      .map((r) => r.url);
    expect(failed).toContain("https://wa.me/628111766161");
    expect(failed.length).toBeLessThan(pages.length);
    // The profiles: the clinic's own first, and the ones not fetched marked.
    expect(book.evidence["P-1"].label).toBe("profil Google Nirmala Dental");
    expect(
      Object.values(book.evidence).filter(
        (r) => r.kind === "profil" && r.status === "gagal",
      ).length,
    ).toBeGreaterThan(0);
  });

  it("counts a price by value: 300.000 and Rp300.000 give the same answers (Fable, PR #262 round 2; harga since PR E1b)", () => {
    const { book } = nirmala();
    const plain = lookupFact(book, "chatgpt.harga:300.000")!;
    const rp = lookupFact(book, "chatgpt.harga:Rp300.000")!;
    expect([plain.x, plain.y]).toEqual([rp.x, rp.y]);
    expect(plain.ids).toEqual(rp.ids);
    // Six of 90 ChatGPT answers name the price, however it is spelled.
    expect([rp.x, rp.y]).toEqual([6, 90]);
  });

  it("finds a phrase on a page and says where (cari)", () => {
    const { book } = nirmala();
    const index = buildSearchIndex({
      table: book.evidence,
      chatgpt: asks<ChatgptRaw>(NIRMALA, "ask-chatgpt"),
      google: asks<GoogleRaw>(NIRMALA, "ask-google"),
    });
    const r = cari(index, "Rp12.000.000");
    expect(r.found.map((f) => f.label)).toContain(
      "halaman situs lifestyle.espos.id/mau-merapikan-gigi-ini-biaya-pasang-behel-di-berbagai-kota-1781626/amp",
    );
  });
});
