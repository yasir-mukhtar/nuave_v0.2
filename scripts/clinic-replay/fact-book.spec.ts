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
  type FactBook,
  type NameForms,
} from "../../src/lib/clinic-report/fact-book";
import { renderRefs } from "../../src/lib/clinic-report/fact-refs";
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
    // Overview ("-" = did not show). N4 Google is 4, not the report's 5: the
    // fifth mention is only a link label (Spec 032 R-02).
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
      N4: ["5/5", "4/5"],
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

describe.runIf(run)("Spec 032 AC-03 fact tests", () => {
  it("dropping one answer lowers the denominator", () => {
    const full = bookFor(NIRMALA).facts["chatgpt.P2.sendiri"];
    const less = bookFor(NIRMALA, "C-P2-1").facts["chatgpt.P2.sendiri"];
    expect(less.y).toBe(full.y - 1);
  });

  it("a quote moved to another answer is held", () => {
    const book = bookFor(NIRMALA);
    const [id, body] = Object.entries(book.bodies).find(([k]) =>
      k.startsWith("C-N2-"),
    )!;
    const quote = body.replace(/\s+/g, " ").trim().slice(0, 60);
    const ok = renderRefs(`{{kutip:${id}:"${quote}"}}`, book).problems;
    const other = id === "C-T1-1" ? "C-T1-2" : "C-T1-1";
    const moved = renderRefs(`{{kutip:${other}:"${quote}"}}`, book).problems;
    expect(ok).toEqual([]);
    expect(moved.map((p) => p.kind)).toEqual(["quote"]);
  });
});
