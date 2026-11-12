import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import * as text from "./fixed-text";
import { words } from "@/lib/audit/two-source-writing";
import { KITCHEN_WORDS, markersIn } from "@/lib/audit/report-markers";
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
  walk(text.MOMENT);
  walk(text.PLAYBOOK_TAG);
  walk(text.DECISION);
  walk(text.READING_GUIDE);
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
    text.READING_GUIDE.where(
      "Jakarta",
      "Indonesia",
      text.READING_GUIDE.between("5 November 2026", "6 November 2026"),
    ),
    ...V3_SAMPLES(),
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

/** Spec 025 Part A's sentences built from data, with sample values. */
function V3_SAMPLES(): string[] {
  const line = {
    source: "chatgpt" as const,
    leaderAnswers: 8,
    denominator: 10,
    clinicAnswers: 4,
    capped: false,
  };
  return [
    text.countsLineText(
      { ...line, leaders: { names: ["Klinik A"] } },
      "klinik",
    ),
    text.countsLineText(
      { ...line, leaders: { names: ["Klinik A", "Klinik B"] } },
      "klinik",
    ),
    text.countsLineText({ ...line, leaders: { count: 4 } }, "bisnis"),
    text.countsLineText(
      { ...line, source: "google", leaders: { count: 4 }, capped: true },
      "klinik",
    ),
    text.densityText(
      {
        source: "chatgpt",
        answersWithBusiness: 7,
        denominator: 10,
        rounded: 3.3,
        capped: false,
      },
      "klinik",
    ),
    text.densityText(
      {
        source: "google",
        answersWithBusiness: 5,
        denominator: 7,
        rounded: 4,
        capped: true,
      },
      "bisnis",
    ),
    text.MOMENT.more(3),
    text.MOMENT.fullAnswer(3),
    text.MOMENT.evidence("google", 3),
    text.MOMENT.volume(1300),
  ];
}

/** A sample explanation for Spec 026 C-03's line (invented, 40 words or
 * fewer). */
const CORRECTION_EXPLANATION =
  "Versi pertama menghitung nama klinik lain sebagai nama klinik Anda di satu jawaban ChatGPT. Hitungan dan kalimat yang bergantung padanya sudah diperbaiki.";

describe("the fixed-text file (AC-G4)", () => {
  // Spec 027 B-10: no internal term in a fixed text; "Tidak dapat diuji"
  // stays, the settled term for a failed check.
  it("holds no kitchen word", () => {
    for (const value of allStrings())
      expect(markersIn(value, KITCHEN_WORDS), value).toEqual([]);
    expect(allStrings()).toContain("ChatGPT tidak dapat diuji.");
  });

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
    expect(text.MOMENT.eyebrow("klinik")).toBe("Saat calon pasien bertanya");
    expect(text.MOMENT.eyebrow("bisnis")).toBe("Saat calon pelanggan bertanya");
    expect(text.MOMENT.notNamed("klinik")).toBe("Klinik Anda: tidak disebut");
    expect(text.MOMENT.notNamed("bisnis")).toBe("Bisnis Anda: tidak disebut");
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

describe("Spec 025 Part A's fixed sentences (A-03 to A-06, A-12)", () => {
  const base = {
    source: "chatgpt" as const,
    leaderAnswers: 8,
    denominator: 10,
    clinicAnswers: 4,
    capped: false,
  };

  it("the counts line names one or two leaders and gives only the number of three or more (A-05)", () => {
    expect(
      text.countsLineText(
        { ...base, leaders: { names: ["Velora"] } },
        "klinik",
      ),
    ).toBe("Di ChatGPT, Velora muncul di 8 dari 10 jawaban; Klinik Anda di 4.");
    expect(
      text.countsLineText(
        {
          ...base,
          leaderAnswers: 4,
          clinicAnswers: 1,
          leaders: { names: ["A", "B"] },
        },
        "klinik",
      ),
    ).toBe(
      "Di ChatGPT, A dan B masing-masing muncul di 4 dari 10 jawaban; Klinik Anda di 1.",
    );
    expect(
      text.countsLineText(
        { ...base, leaderAnswers: 2, clinicAnswers: 3, leaders: { count: 4 } },
        "klinik",
      ),
    ).toBe(
      "Di ChatGPT, 4 bisnis lain masing-masing muncul di 2 dari 10 jawaban; Klinik Anda di 3.",
    );
    expect(
      text.countsLineText(
        {
          ...base,
          source: "google",
          leaderAnswers: 1,
          denominator: 7,
          clinicAnswers: 0,
          capped: true,
          leaders: { count: 10 },
        },
        "bisnis",
      ),
    ).toBe(
      "Di Google, setidaknya 10 bisnis lain masing-masing muncul di 1 dari 7 ringkasan AI; Bisnis Anda di 0.",
    );
  });

  it('the average sentence uses the card\'s unit and a decimal comma, "4,0" as "4" (A-06)', () => {
    // Spec 027 Q-2: "menyebut bisnis yang tercatat" became "menyebut klinik
    // lain" ("bisnis lain" for a business that is not a clinic).
    expect(
      text.densityText(
        {
          source: "chatgpt",
          answersWithBusiness: 7,
          denominator: 10,
          rounded: 3.3,
          capped: false,
        },
        "klinik",
      ),
    ).toBe(
      "7 dari 10 jawaban ChatGPT menyebut klinik lain; satu jawaban itu rata-rata menyebut 3,3 nama.",
    );
    expect(
      text.densityText(
        {
          source: "google",
          answersWithBusiness: 5,
          denominator: 7,
          rounded: 4,
          capped: true,
        },
        "bisnis",
      ),
    ).toBe(
      "5 dari 7 ringkasan AI menyebut bisnis lain; satu ringkasan itu rata-rata menyebut setidaknya 4 nama.",
    );
  });

  it("the moment page's fixed lines are Spec 025's words (A-03, A-04)", () => {
    expect(text.MOMENT.none).toBe(
      "Tidak ada bisnis lain yang tercatat di jawaban ini.",
    );
    expect(text.MOMENT.more(3)).toBe("dan 3 bisnis lain");
    expect(text.MOMENT.moreCapped).toBe("dan bisnis lain");
    expect(text.MOMENT.card("klinik")).toBe(
      "Klinik Anda tampil di kartu bisnis ChatGPT.",
    );
    expect(text.MOMENT.fullAnswer(4)).toBe("Jawaban lengkap: Lampiran A4");
    expect(text.MOMENT.fallback(false, "klinik")).toBe(
      "Jawaban ini menyebut bisnis lain, tetapi tidak menyebut Klinik Anda.",
    );
    expect(text.MOMENT.fallback(true, "klinik")).toBe(
      "Jawaban ini menyebut Klinik Anda.",
    );
    expect(text.PLAYBOOK_TAG).toEqual({
      by: "Biasanya oleh",
      time: "Perkiraan waktu",
      check: "Cek",
      basis: "Rujukan",
    });
    expect(text.DECISION).toBe("Keputusan Anda");
  });

  // Spec 027 B-10, Q-2: the lines lose their internal terms, word for word
  // as Q-2 gives them. Spec 025 AC-A10's 100-word total no longer holds:
  // Q-2's lines total 105 words with the prototype's places (126 with the
  // "Masuk daftar sumber" line, shown only where a dot shows that state).
  it("the reading guide's lines are Spec 027 Q-2's words, for a clinic and for another business", () => {
    const g = text.READING_GUIDE;
    expect(g.namedLabel).toBe("Disebut");
    expect(g.named).toBe(
      "Nama, atau nama lain yang Anda konfirmasi, ada di teks jawaban.",
    );
    expect(g.citedLabel).toBe("Dikutip");
    expect(g.cited("klinik")).toBe(
      "Situs Anda ada di daftar sumber jawaban, tetapi nama klinik Anda tidak ada di teksnya.",
    );
    expect(g.cited("bisnis")).toBe(
      "Situs Anda ada di daftar sumber jawaban, tetapi nama bisnis Anda tidak ada di teksnya.",
    );
    expect(g.listedLabel).toBe("Masuk daftar sumber");
    expect(g.listed("klinik")).toBe(
      "Halaman lain tentang klinik Anda, misalnya profil cabang, ada di daftar sumber, tetapi nama klinik Anda tidak ada di teks jawaban.",
    );
    expect(g.recommendedLabel).toBe("Direkomendasikan");
    expect(g.recommended("klinik")).toBe(
      "Jawaban menyarankan klinik Anda dengan jelas. Dihitung hanya untuk ChatGPT; untuk Google, penilaiannya tampil di jawaban itu.",
    );
    expect(g.recordedLabel("klinik")).toBe("Klinik lain yang disebut");
    expect(g.recordedLabel("bisnis")).toBe("Bisnis lain yang disebut");
    expect(g.recorded).toBe(
      "Paling banyak 10 per sumber ditampilkan; jawaban lengkap bisa memuat lebih banyak.",
    );
    expect(text.HOW_TO_READ.limitsTitle).toBe("Cakupan audit");
    expect(g.limits).toBe(
      "Sepuluh pertanyaan bukan seluruh pasar. Jawaban AI dapat berubah menurut waktu, akun, dan tempat.",
    );
    expect(g.asked).toBe(
      "Sepuluh pertanyaan, masing-masing ditanyakan sekali ke ChatGPT dan Google. Pertanyaan yang gagal diulang. Google tidak selalu menampilkan ringkasan AI, jadi angka Google dihitung dari pertanyaan yang memunculkannya.",
    );
    const lines = [
      g.asked,
      g.where("Depok", "Indonesia", "29 Oktober 2026"),
      g.named,
      g.cited("klinik"),
      g.recommended("klinik"),
      g.recorded,
      g.limits,
    ];
    expect(lines.reduce((sum, line) => sum + words(line), 0)).toBe(105);
    expect(g.where("Depok", "Indonesia", "29 Oktober 2026")).toBe(
      "Google dari Depok, ChatGPT dari Indonesia, 29 Oktober 2026.",
    );
  });
});
