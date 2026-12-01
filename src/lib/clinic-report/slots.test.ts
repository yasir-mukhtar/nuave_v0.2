import { describe, expect, it } from "vitest";

import { idNumber, type Fact } from "./facts";
import { checkSlots, fillSlots, slotIds } from "./slots";

const fact = (id: string, over: Partial<Fact> = {}): Fact => ({
  id,
  subject: "Damessa",
  source: "ChatGPT",
  cohort: "tanpa-nama",
  measure: "menyebut",
  n: 26,
  of: 70,
  unit: "jawaban",
  text: "",
  from: "test",
  ...over,
});

const facts = new Map([
  ["F03", fact("F03")],
  [
    "F80",
    fact("F80", { n: undefined, of: undefined, unit: undefined, value: "4,9" }),
  ],
]);
const excerpts = new Map([
  [
    "E07",
    { id: "E07", text: "Behel konvensional Rp5,5 juta sampai Rp15 juta." },
  ],
]);

describe("slots (Spec 030 R-03)", () => {
  it("fills facts and quotes", () => {
    const text =
      'ChatGPT menyebut Damessa di {F03}, dari {F03.of} jawaban, dan menulis {E07:"Rp5,5 juta"}.';
    expect(checkSlots(text, { facts, excerpts }).ok).toBe(true);
    expect(fillSlots(text, facts)).toBe(
      "ChatGPT menyebut Damessa di 26 dari 70 jawaban, dari 70 jawaban, dan menulis Rp5,5 juta.",
    );
    expect(slotIds(text)).toEqual(["F03", "E07"]);
  });
  it("rejects a digit outside a slot, an unknown id, a missing part and a false quote", () => {
    const check = checkSlots('Di 26 jawaban {F99} {F80.n} {E07:"Rp4 juta"}', {
      facts,
      excerpts,
    });
    expect(check.ok).toBe(false);
    expect(!check.ok && check.problems.join(" | ")).toMatch(
      /unknown fact F99.*has no such part.*quote not in E07.*digit outside a slot/,
    );
  });
  it("rejects a slot not among the unit's evidence", () => {
    const check = checkSlots("Di {F03}.", {
      facts,
      excerpts,
      declared: ["F80"],
    });
    expect(!check.ok && check.problems).toEqual([
      "F03 is not among the unit's evidence",
    ]);
  });
  it("names the pages of a fact", () => {
    const f = fact("F09", { n: 3, of: undefined, pages: ["/", "/a", "/b"] });
    const map = new Map([["F09", f]]);
    expect(fillSlots("{F09.di}", map)).toBe("di beranda, halaman /a dan /b");
    const g = fact("F10", { n: 73, pages: ["/blog"] });
    expect(fillSlots("{F10.di}", new Map([["F10", g]]))).toBe(
      "di 73 halaman, misalnya di halaman /blog",
    );
    expect(
      checkSlots("{F03.di}", { facts, excerpts, declared: ["F03"] }).ok,
    ).toBe(false);
  });
  it("writes Indonesian numbers", () => {
    expect(idNumber(19282)).toBe("19.282");
    expect(idNumber(4.9)).toBe("4,9");
    expect(idNumber(70)).toBe("70");
  });
});
