import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import * as text from "./fixed-text";
import { REPORT_TYPE_MIN, TYPE_TOKEN } from "./type-roles";

// Spec 024 G-05, AC-G4 (the fixed-text file) and F-02 (the type roles).

const FILE = join(process.cwd(), "src/lib/report-pdf/fixed-text.ts");

/** Every string the file can produce, with sample blanks. */
function allStrings(): string[] {
  const name = "Klinik Contoh";
  const out: string[] = [];
  const walk = (value: unknown) => {
    if (typeof value === "string") out.push(value);
    else if (typeof value === "function") {
      for (const subject of ["klinik", "bisnis"] as const)
        out.push(
          String((value as (...a: unknown[]) => unknown)(name, subject)),
        );
    } else if (Array.isArray(value)) value.forEach(walk);
    else if (value && typeof value === "object")
      Object.values(value).forEach(walk);
  };
  walk(text.PAGE_NAME);
  walk(text.COVER);
  walk(text.CONTENTS);
  walk(text.HOW_TO_READ);
  walk(text.DIVIDER);
  walk(text.CLOSING);
  walk(text.BACK_COVER);
  walk(text.FRONT_LABEL);
  for (const section of ["01", "02", "03", "04", "05"] as const) {
    out.push(
      text.sectionTitle(section, name),
      text.sectionPageLabel(section, name),
    );
    for (const q of text.SECTION_QUESTIONS[section]) {
      out.push(q.text("klinik", name), q.text("bisnis", name));
    }
  }
  out.push(
    text.HOW_TO_READ.asked(
      "Indonesia",
      "Jakarta",
      text.HOW_TO_READ.betweenDays("5 November 2026", "6 November 2026"),
    ),
    text.HOW_TO_READ.chatgptBase(0),
    text.HOW_TO_READ.chatgptBase(10),
    text.HOW_TO_READ.googleBase(7, 10),
    text.HOW_TO_READ.googleBase(0, 0),
    text.HOW_TO_READ.googleBase(0, 10),
    text.HOW_TO_READ.failed(1, 1)!,
    text.HOW_TO_READ.failed(0, 1)!,
    text.confidentialLabel(name),
    text.numbersDateLine("6 November 2026"),
    text.REAUDIT_ADVICE,
    text.SYNTHETIC_LABEL,
    text.CORRECTION_LINE("8 November 2026", CORRECTION_EXPLANATION),
  );
  return out;
}

/** A sample explanation for Spec 026 C-03's line (invented, 40 words or
 * fewer). */
const CORRECTION_EXPLANATION =
  "Versi pertama menghitung nama klinik lain sebagai nama klinik Anda di satu jawaban ChatGPT. Hitungan dan kalimat yang bergantung padanya sudah diperbaiki.";

describe("the fixed-text file (AC-G4)", () => {
  it("holds no em dash, and no en dash outside a range", () => {
    const source = readFileSync(FILE, "utf8");
    expect(source).not.toContain("—");
    // The only allowed en dash is inside a range such as "Minggu 1–2"
    // (VOICE.md §3); this file writes none.
    expect(source).not.toContain("–");
    for (const value of allStrings()) {
      expect(value).not.toMatch(/—/);
      expect(value).not.toMatch(/(?<!\d)–|–(?!\d)/);
      expect(value).not.toMatch(/\s-\s/);
    }
  });

  it("section titles are the approved D-12 titles", () => {
    expect(
      (["01", "02", "03", "04", "05"] as const).map(
        (s) => `${s} ${text.sectionTitle(s, "Ultima")}`,
      ),
    ).toEqual([
      "01 Posisi Ultima hari ini",
      "02 Apa kata AI tentang Ultima",
      "03 Apa yang dibaca AI",
      "04 Rencana delapan minggu",
      "05 Lampiran",
    ]);
  });

  it("no placeholder remains: the founder approved the wording on 2026-11-08", () => {
    const source = readFileSync(FILE, "utf8");
    expect(source).not.toMatch(/= placeholder\(/);
    expect(allStrings().filter(text.isPlaceholder)).toEqual([]);
    expect(text.isPlaceholder(text.placeholder("x", "y"))).toBe(true);
  });

  it("the approved wording", () => {
    expect(text.COVER.title("klinik")).toBe("Klinik Anda dalam jawaban AI");
    expect(text.COVER.title("bisnis")).toBe("Bisnis Anda dalam jawaban AI");
    expect(text.confidentialLabel("Klinik Contoh")).toBe(
      "Rahasia · Untuk Klinik Contoh",
    );
    expect(text.numbersDateLine("6 November 2026")).toBe(
      "Angka di halaman ini berasal dari jawaban AI pada 6 November 2026.",
    );
    expect(
      text.HOW_TO_READ.asked(
        "Indonesia",
        "Jakarta",
        text.HOW_TO_READ.onDay("6 November 2026"),
      ),
    ).toBe(
      "Nuave mengajukan setiap pertanyaan sekali ke ChatGPT dari Indonesia dan ke Google dari Jakarta, pada 6 November 2026.",
    );
    expect(text.HOW_TO_READ.chatgptBase(10)).toBe(
      "Angka ChatGPT di laporan ini dihitung dari 10 jawaban.",
    );
    expect(text.HOW_TO_READ.chatgptBase(0)).toBe("ChatGPT tidak dapat diuji.");
    expect(text.HOW_TO_READ.googleBase(7, 10)).toBe(
      "Google tidak selalu menampilkan AI Overview, jadi angka Google dihitung dari 7 pertanyaan yang menampilkannya.",
    );
    expect(text.HOW_TO_READ.googleBase(0, 0)).toBe("Google tidak dapat diuji.");
    expect(text.HOW_TO_READ.googleBase(0, 10)).toBe(
      "Google tidak menampilkan AI Overview untuk pertanyaan mana pun.",
    );
    expect(text.HOW_TO_READ.termsTitle).toBe("Arti istilah");
    expect(text.HOW_TO_READ.terms("Ultima")).not.toContain(
      "dihitung oleh kode",
    );
  });

  it("Spec 026 C-03: the correction line, from its date and explanation, with no dash and no 'semua jawaban'", () => {
    const line = text.CORRECTION_LINE(
      "8 November 2026",
      CORRECTION_EXPLANATION,
    );
    expect(line).toBe(
      `Laporan ini dikoreksi pada 8 November 2026. ${CORRECTION_EXPLANATION} Versi pertama tetap disimpan Nuave.`,
    );
    expect(allStrings()).toContain(line);
    expect(text.isPlaceholder(line)).toBe(false);
    // The founder's 2026-11-08 wish for the PDF's fixed text: never
    // "semua jawaban", which reads as if the whole report were made by AI.
    for (const value of allStrings())
      expect(value.toLocaleLowerCase("id-ID")).not.toContain("semua jawaban");
  });

  it("the failed line counts each source apart and drops a source with none (D-6)", () => {
    expect(text.HOW_TO_READ.failed(0, 0)).toBeNull();
    expect(text.HOW_TO_READ.failed(1, 2)).toBe(
      "Ada pertanyaan yang tidak dapat diuji, yaitu 1 di ChatGPT dan 2 di Google.",
    );
    expect(text.HOW_TO_READ.failed(0, 1)).toBe(
      "Ada pertanyaan yang tidak dapat diuji, yaitu 1 di Google.",
    );
    expect(text.HOW_TO_READ.failed(3, 0)).toBe(
      "Ada pertanyaan yang tidak dapat diuji, yaitu 3 di ChatGPT.",
    );
  });

  it("joins lists the Indonesian way", () => {
    expect(text.joinList(["A"])).toBe("A");
    expect(text.joinList(["A", "B"])).toBe("A dan B");
    expect(text.joinList(["A", "B", "C"])).toBe("A, B, dan C");
  });

  it("says pasien for a clinic and pelanggan otherwise (AC-20)", () => {
    expect(text.HOW_TO_READ.limits("klinik")).toContain("calon pasien");
    expect(text.HOW_TO_READ.limits("bisnis")).toContain("calon pelanggan");
  });
});

describe("the type roles (F-02, AC-F6)", () => {
  const tokens = readFileSync(
    join(process.cwd(), "src/styles/tokens.css"),
    "utf8",
  );
  const block = tokens.slice(tokens.indexOf(".report-pdf {"));

  it("every role's token in tokens.css is at least its minimum", () => {
    for (const [role, min] of Object.entries(REPORT_TYPE_MIN)) {
      const token = TYPE_TOKEN[role as keyof typeof TYPE_TOKEN];
      const match = block.match(
        new RegExp(`${token}:\\s*(\\d+(?:\\.\\d+)?)px`),
      );
      expect(match, `${role} (${token})`).not.toBeNull();
      expect(Number(match![1]), role).toBeGreaterThanOrEqual(min);
    }
  });

  it("no font loader exists outside src/app/fonts.ts", () => {
    const found = execFileSync(
      "git",
      ["grep", "-l", "-E", "next/font/(local|google)|@font-face", "--", "src"],
      { encoding: "utf8" },
    )
      .trim()
      .split("\n")
      .filter((file) => file && !/\.test\.tsx?$/.test(file));
    expect(found).toEqual(["src/app/fonts.ts"]);
  });
});
