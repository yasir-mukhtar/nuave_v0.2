import { describe, expect, it } from "vitest";

import {
  buildNameForms,
  harvestNameForms,
  literalPattern,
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
      "i",
    );
    expect(own.test("Saya suka Nirmala Dental.")).toBe(true);
    expect(own.test("Klinik Gigi Nirmala buka.")).toBe(true);
    expect(own.test("Nirmala Dental Bogor buka.")).toBe(false);
    expect(own.test("Jalan Nirmala Raya")).toBe(false);
    expect(own.test("nirmaladentalia")).toBe(false);
    // Regex characters in a name are literals.
    expect(literalPattern("Dr. Smile+ Dental")).toBe(
      "\\bDr\\.\\s+Smile\\+\\s+Dental\\b",
    );
    expect(
      new RegExp(literalPattern("Dr. Smile+ Dental"), "i").test(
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
    expect(record.own.forms).toEqual(["\\bNirmala\\s+Dental\\b"]);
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
        "i",
      );
      expect(own.test("FDC adalah klinik gigi terbaik di Depok")).toBe(false);
      expect(own.test("Ada apa di Depok")).toBe(false);
      expect(own.test(`Coba ${snippet}.`)).toBe(true);
      expect(record.own.forms).not.toContain("\\bKlinik\\s+Gigi\\b");
      expect(record.own.forms).not.toContain("\\ba\\b");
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
      "i",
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
    ).toContain("\\bKlinik\\s+Gigi\\s+Nirmala\\b");
  });
});
