import { describe, expect, it } from "vitest";

import { readAnalystAnswer } from "./analyst";
import type { Fact } from "./facts";
import { fillSlots } from "./slots";
import {
  factFinder,
  jobParagraph,
  nominate,
  onlyDoctorPages,
  renderTemplate,
  readHours,
  ruleAnswer,
  RULES,
  type Nomination,
} from "./rules";

let next = 1;
const f = (over: Partial<Fact>): Fact => ({
  id: `F${String(next++).padStart(2, "0")}`,
  subject: "Klinik A",
  source: "website Anda",
  cohort: "semua",
  measure: "x",
  text: "",
  from: "test",
  ...over,
});

/** A catalog where every rule fires (gaps everywhere). */
function weakClinic(): Fact[] {
  next = 1;
  return [
    f({ measure: "halaman dibaca", n: 0, of: 20, unit: "halaman" }),
    f({
      source: "peta Google",
      cohort: "tanpa-nama",
      measure: "tampil",
      n: 50,
      of: 60,
      unit: "halaman",
    }),
    f({
      source: "peta Google",
      cohort: "tanpa-nama",
      measure: "memuat",
      n: 1,
      of: 50,
      unit: "halaman",
    }),
    f({
      source: "peta Google",
      cohort: "tanpa-nama",
      measure: "memuat",
      subject: "Pesaing",
      n: 40,
      of: 50,
      unit: "halaman",
    }),
    f({
      source: "ChatGPT",
      cohort: "tanpa-nama",
      measure: "menyebut",
      n: 5,
      of: 70,
      unit: "jawaban",
    }),
    f({
      source: "ChatGPT",
      cohort: "tanpa-nama",
      measure: "menyebut",
      subject: "Pesaing",
      n: 40,
      of: 70,
      unit: "jawaban",
    }),
    f({
      source: "ChatGPT",
      cohort: "tanpa-nama",
      measure: "halaman situs dikutip",
      n: 3,
      value: "https://a.test/cabang",
    }),
    f({
      source: "ringkasan AI Google",
      cohort: "tanpa-nama",
      measure: "tampil",
      group: "Harga",
      n: 14,
      of: 15,
      unit: "halaman",
      value: "0",
    }),
    f({ measure: "halaman harga", n: 0 }),
    f({
      measure: "jam buka tertulis",
      n: 20,
      value: "Senin–Jumat 08.00–21.00",
    }),
    f({
      measure: "jam buka tertulis",
      n: 2,
      value: "Senin - Jumat 09:00 AM - 20:00 PM",
    }),
    f({ measure: "data terstruktur klinik", value: "tidak ada" }),
    f({ measure: "teks hanya dengan JavaScript", n: 5 }),
    f({ measure: "logo mitra", n: 1, of: 9, unit: "logo" }),
    f({
      source: "profil bisnis di Google",
      measure: "rating",
      value: "tidak tersedia",
    }),
  ];
}

/** A catalog where no gap rule fires. */
function strongClinic(): Fact[] {
  next = 1;
  return [
    f({ measure: "halaman dibaca", n: 0, of: 20, unit: "halaman" }),
    f({
      source: "peta Google",
      cohort: "tanpa-nama",
      measure: "tampil",
      n: 50,
      of: 60,
      unit: "halaman",
    }),
    f({
      source: "peta Google",
      cohort: "tanpa-nama",
      measure: "memuat",
      n: 30,
      of: 50,
      unit: "halaman",
    }),
    f({
      source: "peta Google",
      cohort: "tanpa-nama",
      measure: "memuat",
      subject: "Pesaing",
      n: 20,
      of: 50,
      unit: "halaman",
    }),
    f({
      source: "ChatGPT",
      cohort: "tanpa-nama",
      measure: "menyebut",
      n: 50,
      of: 70,
      unit: "jawaban",
    }),
    f({
      source: "ChatGPT",
      cohort: "tanpa-nama",
      measure: "menyebut",
      subject: "Pesaing",
      n: 30,
      of: 70,
      unit: "jawaban",
    }),
    f({
      source: "ringkasan AI Google",
      cohort: "tanpa-nama",
      measure: "tampil",
      group: "Harga",
      n: 14,
      of: 15,
      unit: "halaman",
      value: "6",
    }),
    f({ measure: "halaman harga", n: 2 }),
    f({
      measure: "jam buka tertulis",
      n: 20,
      value: "Senin–Jumat 08.00–21.00",
    }),
    f({
      measure: "jam buka tertulis",
      n: 4,
      value: "Senin, Rabu, Jumat 08.00–15.00",
    }),
    f({ measure: "data terstruktur klinik", value: "ada" }),
    f({ measure: "teks hanya dengan JavaScript", n: 0 }),
    f({ measure: "logo mitra", n: 9, of: 9, unit: "logo" }),
    f({
      source: "profil bisnis di Google",
      measure: "rating",
      value: "4.9/120",
    }),
  ];
}

const input = (facts: Fact[]) => ({
  facts,
  find: factFinder(facts),
  clinic: "Klinik A",
  ownBrand: "Klinik A",
  area: "Depok",
});

describe("rule library (Spec 030 R-05 to R-07)", () => {
  it("every rule fires on data that shows its gap", () => {
    const fired = nominate(input(weakClinic())).map((n: Nomination) => n.rule);
    const gaps = RULES.map((r) => r.id).filter((id) => id !== "chatgpt-sering");
    expect(fired.sort()).toEqual(gaps.sort());
  });
  it("no gap rule fires on data without the gap", () => {
    const fired = nominate(input(strongClinic())).map((n) => n.rule);
    expect(fired).toEqual(["chatgpt-sering"]);
  });
  it("gives three distinct jobs and a priority that pass the code checks", () => {
    const facts = weakClinic();
    const answer = ruleAnswer(nominate(input(facts)), {
      klinik: "Klinik A",
      area: "Depok",
    });
    expect(answer.jobs).toHaveLength(3);
    expect(answer.priority?.finding).toBe("R1");
    const read = readAnalystAnswer(JSON.stringify(answer), {
      facts,
      excerpts: [],
    });
    expect(read.rejected).toEqual([]);
  });
  it("holds no digit outside a slot in any template", () => {
    for (const n of nominate(input(weakClinic())))
      for (const t of [
        n.title,
        n.meaning,
        n.why,
        ...n.jobs.flatMap((j) => [j.title, j.what, j.where, j.done_when]),
      ])
        expect(t.replace(/\{[a-z.]+\}/g, "")).not.toMatch(/\d/);
  });
  it("reads the days and hours of a written version", () => {
    expect(readHours("Senin–Jumat 08.00–21.00")).toEqual({
      days: new Set([1, 2, 3, 4, 5]),
      range: "08.00-21.00",
    });
    expect(readHours("Senin, Rabu, Jumat: 8:00 AM - 15:00 PM")).toEqual({
      days: new Set([1, 3, 5]),
      range: "08.00-15.00",
    });
    expect(readHours("Damessa Grand Depok City").days.size).toBe(0);
  });
  it("skips the hours finding when the other version is only on doctors' pages", () => {
    const facts = weakClinic().map((x) =>
      x.measure !== "jam buka tertulis"
        ? x
        : {
            ...x,
            pages:
              x.n === 2
                ? ["/tim-detail-dokterkevin", "/dokter/drg-sari"]
                : ["/", "/blog"],
          },
    );
    expect(nominate(input(facts)).some((n) => n.rule === "jam-berbeda")).toBe(
      false,
    );
  });
  it("tells a doctor's page from a service page", () => {
    const f = (pages: string[]) =>
      onlyDoctorPages({
        id: "F01",
        subject: "x",
        source: "website Anda",
        cohort: "semua",
        measure: "jam buka tertulis",
        n: pages.length,
        pages,
        text: "",
        from: "",
      });
    expect(f(["/tim-detail-dokterkevin", "/dokter/drg-sari"])).toBe(true);
    expect(f(["/tim/", "/drg-ayu"])).toBe(true);
    expect(f(["/dokter-gigi-depok"])).toBe(false);
    expect(f(["/cari-dokter", "/tim-detail-dokterkevin"])).toBe(false);
    expect(f(["/jakarta-timur"])).toBe(false);
  });
  it("keeps a name at the start of a job clause", () => {
    const job = { what: "Pasang.", where: "Beranda.", title: "x" };
    expect(
      jobParagraph({ ...job, done_when: "Schema Markup Validator membaca." }),
    ).toBe(
      "Pasang. Lokasinya di beranda. Dianggap selesai kalau Schema Markup Validator membaca.",
    );
    expect(jobParagraph({ ...job, done_when: "Alamat bisa disalin." })).toBe(
      "Pasang. Lokasinya di beranda. Dianggap selesai kalau alamat bisa disalin.",
    );
  });
  it("names the pages of each hours version when they are known", () => {
    const facts = weakClinic().map((x) =>
      x.measure !== "jam buka tertulis"
        ? x
        : { ...x, pages: x.n === 2 ? ["/kontak", "/cabang"] : ["/", "/blog"] },
    );
    const jam = nominate(input(facts)).find((n) => n.rule === "jam-berbeda")!;
    const text = fillSlots(
      renderTemplate(jam.meaning, jam, { klinik: "Klinik A", area: "Depok" }),
      new Map(facts.map((x) => [x.id, x])),
    );
    expect(text).toContain(
      'Contohnya, "Senin–Jumat 08.00–21.00" tertulis di 20 halaman, misalnya di beranda dan halaman /blog, sedangkan "Senin - Jumat 09:00 AM - 20:00 PM" tertulis di halaman /kontak dan /cabang.',
    );
  });
});
