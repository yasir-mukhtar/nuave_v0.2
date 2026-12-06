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
      readNameFormAnswer('{"bentuk":[{"no":1,"golongan":"ya"}]}', candidates),
    ).toBeNull();
    expect(readNameFormAnswer("tidak tahu", candidates)).toBeNull();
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
});
