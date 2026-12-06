import { describe, expect, it } from "vitest";

import { buildFactBook } from "./fact-book";
import {
  buildNameForms,
  harvestNameForms,
  harvestNameFormsCounted,
  literalPattern,
  MAX_CANDIDATES,
  NAME_FLAGS,
  nameTokens,
  readNameFormAnswer,
  type ClassifiedForm,
} from "./name-forms";

// Spec 032 R-03, synthetic: Nirmala-like answers, a stored classing.

const answers = [
  "**1. Nirmala Dental** – klinik di Margonda. Lihat [nirmaladental.com](https://nirmaladental.com/) atau nirmaladental.com.",
  "Pilihan lain: Klinik Gigi Nirmala Depok, buka sampai malam.",
  "Ada juga Nirmala Dental Bogor (cabang), dan Jalan Nirmala Raya.",
  "FDC Dental Clinic paling sering disebut.",
];

describe("Spec 032 R-03 name forms", () => {
  it("takes the distinctive word of the clinic's name", () => {
    expect(nameTokens("Nirmala Dental")).toEqual(["nirmala"]);
    expect(nameTokens("Klinik Gigi Orange Dental House")).toEqual(["orange"]);
  });

  it("harvests phrases around the name, never a site address", () => {
    const forms = harvestNameForms(answers, ["nirmala"]);
    expect(forms).toContain("Nirmala Dental");
    expect(forms).toContain("Klinik Gigi Nirmala Depok");
    expect(forms.some((f) => /nirmaladental|\.com/i.test(f))).toBe(false);
    // Deduplicated without regard to case.
    expect(
      harvestNameForms(["Nirmala Dental.", "nirmala dental."], ["nirmala"]),
    ).toEqual(["Nirmala Dental"]);
  });

  it("never cuts a harvest past 400 phrases silently: 401 snippets give 400 and one dropped", () => {
    expect(MAX_CANDIDATES).toBe(400);
    // 401 distinct snippets, each its own phrase (one sentence apiece).
    const snippets = Array.from(
      { length: 401 },
      (_, i) => `Nirmala Cabang ${i + 1}.`,
    );
    const all = harvestNameFormsCounted(snippets, ["nirmala"]);
    expect(all.candidates).toHaveLength(400);
    expect(all.dropped).toBe(1);
    expect(all.candidates.at(-1)).toBe("Nirmala Cabang 400");
    // Exactly at the cap nothing is dropped; repeats are not drops.
    const at = harvestNameFormsCounted(
      [...snippets.slice(0, 400), "nirmala cabang 1."],
      ["nirmala"],
    );
    expect(at).toMatchObject({ dropped: 0 });
    expect(at.candidates).toHaveLength(400);
    expect(harvestNameForms(snippets, ["nirmala"])).toEqual(all.candidates);
  });

  it("reads a classifier answer strictly", () => {
    const candidates = ["Klinik Gigi Nirmala Depok", "Jalan Nirmala Raya"];
    expect(
      readNameFormAnswer(
        JSON.stringify({
          bentuk: [
            { no: 1, golongan: "klinik_ini", nama: "klinik gigi nirmala" },
            { no: 2, golongan: "bukan_nama" },
          ],
        }),
        candidates,
        ["nirmala"],
      ),
    ).toEqual([
      {
        form: "Klinik Gigi Nirmala Depok",
        class: "klinik_ini",
        name: "Klinik Gigi Nirmala",
      },
      {
        form: "Jalan Nirmala Raya",
        class: "bukan_nama",
        name: "Jalan Nirmala Raya",
      },
    ]);
    // A missing or unknown class: unreadable.
    expect(
      readNameFormAnswer('{"bentuk":[{"no":1,"golongan":"ya"}]}', candidates, [
        "nirmala",
      ]),
    ).toBeNull();
    expect(
      readNameFormAnswer("tidak tahu", candidates, ["nirmala"]),
    ).toBeNull();
  });

  it("builds escaped, word-bounded forms that leave other branches and streets out", () => {
    const classes: ClassifiedForm[] = [
      { form: "1 Nirmala Dental", class: "klinik_ini", name: "Nirmala Dental" },
      {
        form: "Pilihan lain Klinik Gigi Nirmala Depok",
        class: "klinik_ini",
        name: "Klinik Gigi Nirmala",
      },
      {
        form: "Ada juga Nirmala Dental Bogor",
        class: "cabang_lain",
        name: "Nirmala Dental Bogor",
      },
      {
        form: "dan Jalan Nirmala Raya",
        class: "bukan_nama",
        name: "Jalan Nirmala Raya",
      },
    ];
    const record = buildNameForms({
      clinicName: "Nirmala Dental",
      tokens: ["nirmala"],
      classes,
    });
    expect(record.conflicts).toEqual([]);
    const own = new RegExp(
      record.own.forms.map((f) => `(?:${f})`).join("|"),
      "iu",
    );
    expect(own.test("Saya suka Nirmala Dental.")).toBe(true);
    expect(own.test("Klinik Gigi Nirmala buka.")).toBe(true);
    expect(own.test("Nirmala Dental Bogor buka.")).toBe(false);
    expect(own.test("Jalan Nirmala Raya")).toBe(false);
    expect(own.test("nirmaladentalia")).toBe(false);
    // Regex characters in a name are literals.
    expect(literalPattern("Dr. Smile+ Dental")).toBe(
      "(?<![\\p{L}\\p{N}_])Dr\\.\\s+Smile\\+\\s+Dental(?![\\p{L}\\p{N}_])",
    );
    expect(
      new RegExp(literalPattern("Dr. Smile+ Dental"), "iu").test(
        "drX Smile Dental",
      ),
    ).toBe(false);
  });

  it("always counts the clinic's name as entered, even with nothing classed", () => {
    const record = buildNameForms({
      clinicName: "Nirmala Dental",
      tokens: ["nirmala"],
      classes: [],
    });
    expect(record.own.forms).toEqual([literalPattern("Nirmala Dental")]);
  });

  // Fable, PR #259: a name without the distinctive word ("Klinik Gigi", "a")
  // would count every clinic sharing the generic words as this clinic.
  it("takes a name only when it holds the distinctive word; otherwise the whole phrase", () => {
    const snippet = "rekomendasi Klinik Gigi Nirmala di Depok";
    for (const nama of ["Klinik Gigi", "a", "Gigi Nirmal"]) {
      const read = readNameFormAnswer(
        JSON.stringify({ bentuk: [{ no: 1, golongan: "klinik_ini", nama }] }),
        [snippet],
        ["nirmala"],
      )!;
      expect(read[0].name).toBe(snippet);
      const record = buildNameForms({
        clinicName: "Nirmala Dental",
        tokens: ["nirmala"],
        classes: read,
      });
      const own = new RegExp(
        record.own.forms.map((f) => `(?:${f})`).join("|"),
        "iu",
      );
      expect(own.test("FDC adalah klinik gigi terbaik di Depok")).toBe(false);
      expect(own.test("Ada apa di Depok")).toBe(false);
      expect(own.test(`Coba ${snippet}.`)).toBe(true);
      expect(record.own.forms).not.toContain(literalPattern("Klinik Gigi"));
      expect(record.own.forms).not.toContain(literalPattern("a"));
    }
  });

  it("applies the same rule to a classifier passed in (tests, the replay)", () => {
    const record = buildNameForms({
      clinicName: "Nirmala Dental",
      tokens: ["nirmala"],
      classes: [
        {
          form: "rekomendasi Klinik Gigi Nirmala di Depok",
          class: "klinik_ini",
          name: "Klinik Gigi",
        },
        { form: "Nirmala di Depok", class: "klinik_ini", name: "a" },
      ],
    });
    const own = new RegExp(
      record.own.forms.map((f) => `(?:${f})`).join("|"),
      "iu",
    );
    expect(own.test("FDC adalah klinik gigi terbaik di Depok")).toBe(false);
    expect(own.test("ada apa")).toBe(false);
    expect(record.classes.map((c) => c.name)).toEqual([
      "rekomendasi Klinik Gigi Nirmala di Depok",
      "Nirmala di Depok",
    ]);
    // A real name with the distinctive word is still taken from the phrase.
    expect(
      buildNameForms({
        clinicName: "Nirmala Dental",
        tokens: ["nirmala"],
        classes: [
          {
            form: "rekomendasi Klinik Gigi Nirmala di Depok",
            class: "klinik_ini",
            name: "Klinik Gigi Nirmala",
          },
        ],
      }).own.forms,
    ).toContain(literalPattern("Klinik Gigi Nirmala"));
  });

  // Fable, PR #259: `\b` knows only ASCII letters, so a name that starts or
  // ends with an accented letter never matched, not even as entered.
  it("bounds words that start or end with an accented letter", () => {
    const record = buildNameForms({
      clinicName: "Élan Dental Café",
      tokens: nameTokens("Élan Dental Café"),
      classes: [],
    });
    const own = new RegExp(
      record.own.forms.map((f) => `(?:${f})`).join("|"),
      NAME_FLAGS,
    );
    expect(own.test("Coba Élan Dental Café di Depok.")).toBe(true);
    expect(own.test("coba élan dental café.")).toBe(true);
    // Still whole words: an accented letter on either side is a letter.
    expect(own.test("XÉlan Dental Café")).toBe(false);
    expect(own.test("Élan Dental Caféé")).toBe(false);
    expect(own.test("ÀÉlan Dental Café")).toBe(false);
    // The fact book counts it too.
    expect(
      buildFactBook({
        questions: [{ code: "P1", named: false } as never],
        chatgpt: [
          {
            code: "P1",
            repeat: 1,
            result: { markdown: "Pilihan: Élan Dental Café, Depok." } as never,
          },
        ],
        google: [],
        own: record.own,
        competitors: [],
      }).facts["chatgpt.P1.sendiri"].x,
    ).toBe(1);
  });
});
