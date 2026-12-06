/**
 * Spec 032 R-08 (PR E2): the one code check of a `fakta` report, used at
 * every stage. The same function reads the investigator's sheet (L1), the
 * writer's draft (L3), the draft after each reader pair (L5) and the
 * assembled report (`rakit`), so a rule lives in one place and one test
 * table (AC-02):
 *
 * - references are filled by `renderRefs` (`fact-refs.ts`): an unknown
 *   reference, a zero denominator, a quote not in the evidence it names, a
 *   count typed outside a reference, and an absolute word without its own
 *   matching reference in the same clause all hold;
 * - at `rakit`, code also assembles the report (`fakta-rakit.ts`: tables,
 *   Lampiran A with the name forms, Lampiran B, the AI Overview mock-up) and
 *   a missing required section holds;
 * - cosmetic faults with a standard replacement (a forbidden word, the long
 *   dash, an appendix heading) are fixed by code and never hold.
 *
 * The PDF check (does the printed PDF open, are both appendices in it) runs
 * on the printed file (`proof-pdf.ts`) and reports in the same problem
 * shape.
 */
import { renderRefs, type RefProblem } from "./fact-refs";
import type { FactBook } from "./fact-book";
import { rakit, type KasusRakit, type RakitResult } from "./fakta-rakit";
import { missingSections } from "./recipe-report";

export type Tahap = "L1" | "L3" | "L5" | "rakit";

/** A problem that holds the report, with where it was found. */
export type Masalah = (
  | RefProblem
  | { kind: "section"; name: string }
  | { kind: "pdf"; detail: string }
  /** R-06 (PR E4): the draft still failed its check after the one rewrite. */
  | { kind: "naskah"; detail: string }
) & {
  /** The clause or paragraph it was found in (at most 240 characters). */
  where?: string;
};

export type Periksa = {
  /** The text with references filled (at `rakit`: the whole report). */
  text: string;
  /** Problems that hold the report; empty when it passes. */
  problems: Masalah[];
  /** Cosmetic fixes code made (never a hold). */
  fixes: string[];
  /** Forbidden words with no standard replacement: shown, not fixed. */
  notes: string[];
};

/** Forbidden words with a standard replacement (`aturan-tulis.md` §7). */
const REPLACE: Array<[RegExp, string, string]> = [
  [/\bmutu\b/g, "kualitas", "mutu → kualitas"],
  [
    /halaman yang tetap/g,
    "halaman khusus",
    "halaman yang tetap → halaman khusus",
  ],
  [
    /seberapa banyak yang ada di tangan Anda sendiri/g,
    "seberapa besar kendali Anda",
    "seberapa banyak yang ada di tangan Anda sendiri → seberapa besar kendali Anda",
  ],
  [
    /isian pengelola/g,
    "informasi dari pengelola klinik",
    "isian pengelola → informasi dari pengelola klinik",
  ],
  [
    /pada hari yang sama/g,
    "pada hari jawaban AI diambil",
    "pada hari yang sama → pada hari jawaban AI diambil",
  ],
  [/\bsesi\b/g, "putaran", "sesi → putaran"],
  [/\s*—\s*/g, ", ", "tanda pisah panjang → koma"],
];

/** Forbidden with no standard replacement: listed for the founder. */
const NOTE_ONLY: RegExp[] = [/di tangan Anda/];

const APPENDIX_HEADING =
  /^#{1,3}[ \t]*(?:\d+\.[ \t]*)?Lampiran[ \t]+([AB])\b[ \t]*[.:]?[ \t]*/gm;

/**
 * Cosmetic fixes, outside references and quotes only: a quote must stay
 * as the evidence has it, or its check would fail for code's own edit.
 */
export function rapikan(text: string): {
  text: string;
  fixes: string[];
  notes: string[];
} {
  const fixes = new Set<string>();
  const parts = text.split(/(\{\{[^]*?\}\})/);
  const out = parts.map((part, i) => {
    if (i % 2 === 1) return part;
    let p = part;
    for (const [re, to, label] of REPLACE)
      p = p.replace(re, () => {
        fixes.add(label);
        return to;
      });
    p = p.replace(APPENDIX_HEADING, (m, letter: string) => {
      const fixed = `## Lampiran ${letter}. `;
      if (m !== fixed) fixes.add("judul lampiran dirapikan");
      return fixed;
    });
    return p;
  });
  const joined = out.join("");
  const plain = joined.replace(/\{\{[^]*?\}\}/g, "");
  const notes = NOTE_ONLY.filter((re) => re.test(plain)).map(
    (re) => `kata terlarang tanpa pengganti baku: ${re.source}`,
  );
  return { text: joined, fixes: [...fixes], notes };
}

const cut = (s: string) => s.replace(/\s+/g, " ").trim().slice(0, 240);

/** `renderRefs` paragraph by paragraph, so each problem says where it is.
 * The rules never cross a blank line (clauses split at line ends too). */
function renderByBlock(text: string, book: FactBook) {
  const problems: Masalah[] = [];
  const parts = text.split(/(\n[ \t]*\n+)/);
  const rendered = parts.map((part, i) => {
    if (i % 2 === 1 || !part.trim()) return part;
    const r = renderRefs(part, book);
    for (const p of r.problems)
      problems.push({
        ...p,
        where: cut(p.kind === "absolute" ? p.clause : part),
      });
    return r.text;
  });
  return { text: rendered.join(""), problems };
}

export function periksa(input: {
  tahap: "L1" | "L3" | "L5";
  text: string;
  book: FactBook;
}): Periksa;
export function periksa(input: {
  tahap: "rakit";
  text: string;
  book: FactBook;
  kasus: KasusRakit;
}): Periksa & { report: RakitResult };
export function periksa(input: {
  tahap: Tahap;
  text: string;
  book: FactBook;
  kasus?: KasusRakit;
}): Periksa & { report?: RakitResult } {
  const tidy = rapikan(input.text);
  const filled = renderByBlock(tidy.text, input.book);
  if (input.tahap !== "rakit")
    return {
      text: filled.text,
      problems: filled.problems,
      fixes: tidy.fixes,
      notes: tidy.notes,
    };
  if (!input.kasus) throw new Error("Spec 032 R-08: rakit needs the case.");
  const report = rakit(filled.text, input.book, input.kasus);
  const problems: Masalah[] = [
    ...filled.problems,
    ...report.problems,
    ...missingSections(report.markdown).map((f): Masalah => ({
      kind: "section",
      name: f.alasan
        .replace(/^Bagian wajib tidak ada: /, "")
        .replace(/\.$/, ""),
    })),
  ];
  return {
    text: report.markdown,
    problems,
    fixes: tidy.fixes,
    notes: tidy.notes,
    report,
  };
}

/** One problem in plain words, for the review card and the replay. */
export function uraiMasalah(m: Masalah): string {
  switch (m.kind) {
    case "unknown":
      return `Rujukan tidak dikenal: ${m.key}${m.hint ? ` (${m.hint})` : ""}`;
    case "uncertain":
      return `Hitungan belum dapat dipastikan: ${m.key} (${m.ids.join(", ")})`;
    case "zero":
      return `Rujukan berpenyebut nol: ${m.key}`;
    case "quote":
      return `Kutipan tidak ada di bukti ${m.id}: "${m.text.slice(0, 160)}"`;
    case "typed":
      return `Hitungan diketik di luar rujukan: "${m.text}"`;
    case "absolute":
      return m.key
        ? `Kata mutlak "${m.word}" bertentangan dengan rujukan ${m.key}`
        : `Kata mutlak "${m.word}" tanpa rujukannya sendiri di klausa yang sama`;
    case "section":
      return `Bagian wajib tidak ada: ${m.name}`;
    case "pdf":
      return `PDF: ${m.detail}`;
    case "naskah":
      return `Naskah L3 sesudah satu tulis ulang: ${m.detail}`;
  }
}
