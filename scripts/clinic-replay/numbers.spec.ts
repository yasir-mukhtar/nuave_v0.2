/**
 * Spec 032 PR E1b: prices and ratings by value on saved orders, against
 * Fable's reference list (`76-fable-acuan-angka.md`), made apart from the
 * reader. Offline and free; runs only with CLINIC_REPLAY=1 and the exports
 * in .clinic-fixtures/ (never in Git). The reference comparison runs when
 * `.clinic-fixtures/acuan-angka/<pesanan>.json` exists:
 *
 *   CLINIC_REPLAY=1 npx vitest run --config vitest.live-provider.config.ts scripts/clinic-replay/numbers.spec.ts
 */
import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import {
  lookupFact,
  type FactBook,
} from "../../src/lib/clinic-report/fact-book";
import { renderRefs } from "../../src/lib/clinic-report/fact-refs";
import { FIXTURES } from "./load";
import { cari } from "../../src/lib/clinic-report/evidence-table";
import {
  compareWithReference,
  savedIndex,
  savedTable,
} from "./numbers-reference";

const NIRMALA = "b59e09014e51537f7f2fdc930838d247";
const ORANGE = "849d94f1f2c5860f402aeaaf3abad841";
const REFERENCE: Record<string, string> = {
  [NIRMALA]: "NV-P93ZQN.json",
  [ORANGE]: "orange-849d94f1.json",
};
const refFile = (id: string) => join(FIXTURES, "acuan-angka", REFERENCE[id]);

/**
 * Where the reader and the reference read a snippet differently, both on
 * third-party pages and neither touching a value list. Recorded, not tuned
 * away (the PR body says why each one stands).
 */
const KNOWN: Record<string, string[]> = {
  [NIRMALA]: [
    // "Rental Mobil … Harga 2025 Mulai 820.000": the reader takes a price
    // word on the line as a price; the reference holds it ambiguous.
    'H-16@12677 "820.000": acuan ambigu, kode harga "820.000"',
    'H-16@12677 "820.000": kode harga, acuan tidak',
    // "23.487+ pasien": the reader takes the count word; the reference
    // holds it ambiguous.
    'H-17@4291 "23.487": acuan ambigu, kode angka_lain/jumlah "23.487"',
  ],
  [ORANGE]: [
    // "19 ribu+ ulasan" with no rating just before: "ribu" is a price
    // signal, so the count word alone cannot settle it (Fable 77, rule 2:
    // unsure goes to ambigu). The reference reads a review count. Safe
    // direction: it can only hold a claim about Rp19.000.
    'C-T1-4@648 "19 ribu": acuan angka_lain/jumlah_ulasan, kode ambigu "19 ribu"',
    'C-T1-4@648 "19 ribu": kode ambigu, acuan tidak',
    'C-T1-5@422 "19 ribu": acuan angka_lain/jumlah_ulasan, kode ambigu "19 ribu"',
    'C-T1-5@422 "19 ribu": kode ambigu, acuan tidak',
    'C-H2-2@1137 "19 ribu": acuan angka_lain/jumlah_ulasan, kode ambigu "19 ribu"',
    'C-H2-2@1137 "19 ribu": kode ambigu, acuan tidak',
  ],
};

const run =
  process.env.CLINIC_REPLAY === "1" && existsSync(join(FIXTURES, NIRMALA));

const nirmala = (): FactBook => ({
  facts: {},
  evidence: savedTable(join(FIXTURES, NIRMALA)),
});

describe.runIf(run)("Spec 032 PR E1b prices and ratings on Nirmala", () => {
  it("counts the 53 answers with rating 4,9, written with a comma or a dot", () => {
    const book = nirmala();
    const comma = lookupFact(book, "jawaban.rating:4,9")!;
    const dot = lookupFact(book, "jawaban.rating:4.9")!;
    expect(comma.x).toBe(53);
    expect(dot.ids).toEqual(comma.ids);
    expect(comma.uncertain).toEqual([]);
  });

  it("counts both ends of a range, and never a value inside it (Fable 74 C)", () => {
    const book = nirmala();
    const ids = (key: string) => lookupFact(book, key)!.ids;
    // "Rp350.000–650.000" in two answers.
    expect(ids("jawaban.harga:Rp650.000")).toEqual(["C-H1-1", "C-H1-2"]);
    // "Rp2,1–4,2 juta" in three answers: both ends.
    expect(ids("jawaban.harga:Rp4,2 juta")).toEqual([
      "C-P3-1",
      "C-P3-2",
      "C-P3-4",
    ]);
    expect(ids("jawaban.harga:2,1 juta")).toEqual([
      "C-P3-1",
      "C-P3-2",
      "C-P3-4",
    ]);
    // Rp500.000 sits inside "Rp350.000–650.000" there; not named by it.
    expect(ids("chatgpt.H1.harga:500000")).not.toContain("C-H1-1");
    // "Rp5–13 juta" is never five rupiah.
    expect(lookupFact(book, "jawaban.harga:5")!.x).toBe(0);
    expect(lookupFact(book, "jawaban.harga:13 juta")!.x).toBe(13);
  });

  it("counts numbers one way only: a plain-number frasa is rejected, not 0 of 140 (Fable 77 T1)", () => {
    const book = nirmala();
    expect(lookupFact(book, "jawaban.harga:2100000")!.x).toBe(3);
    for (const key of ["jawaban.frasa:2100000", "jawaban.frasa:650000"]) {
      expect(lookupFact(book, key)).toBeUndefined();
      expect(
        renderRefs(`Tidak pernah disebut: {{${key}}}.`, book).problems,
      ).toContainEqual(expect.objectContaining({ kind: "unknown", key }));
    }
    const index = savedIndex(join(FIXTURES, NIRMALA));
    expect(() => cari(index, "2100000")).toThrow();
    expect(
      cari(index, "harga:2100000")
        .found.map((h) => h.id)
        .filter((id) => !id.startsWith("H-")),
    ).toEqual(["C-P3-1", "C-P3-2", "C-P3-4"]);
  });

  it("never reads a price from a site address: no five rupiah anywhere in the index (Fable 77 T1)", () => {
    const index = savedIndex(join(FIXTURES, NIRMALA));
    const r = cari(index, "harga:5");
    expect(r.found).toEqual([]);
  });

  it("holds 'tidak pernah' for a price only some answers name in an -an form", () => {
    const book = nirmala();
    const f = lookupFact(book, "google.P1.harga:2000000")!;
    expect(f.x).toBe(0);
    expect(f.approx!.length).toBeGreaterThan(0);
    expect(
      renderRefs(
        "Tidak pernah, {{google.P1.harga:2000000}}.",
        book,
      ).problems.map((p) => p.kind),
    ).toEqual(["uncertain"]);
  });
});

for (const id of [NIRMALA, ORANGE])
  describe.runIf(
    run && existsSync(join(FIXTURES, id)) && existsSync(refFile(id)),
  )(`Spec 032 PR E1b reference list (${REFERENCE[id]})`, () => {
    const result = () => compareWithReference(join(FIXTURES, id), refFile(id));

    it("gives the reference's evidence ids for every price and rating, scope by scope", () => {
      const { summary, problems } = result();
      expect(summary.lists).toBeGreaterThan(400);
      expect(problems.filter((p) => /\.(harga|rating):/.test(p))).toEqual([]);
      expect(summary.listMismatches).toBe(0);
      // Both sides read the same pages (code: pageFailed; reference:
      // empty markdown).
      expect(summary.pageStatusDiff).toEqual([]);
    });

    it("records every reference snippet with the same kind and value", () => {
      const { summary, problems } = result();
      expect(summary.snippets).toBeGreaterThan(3000);
      // Every reference phone number is read as a phone (kind and reason).
      expect(summary.phones).toBeGreaterThan(300);
      expect(summary.phoneMismatches).toBe(0);
      expect(
        problems.filter((p) => !/\.(harga|rating):/.test(p)).sort(),
      ).toEqual([...KNOWN[id]].sort());
    });
  });
