/**
 * Spec 025 A-04: the word lists that send a new writer field back once (the
 * moment's caption, the page intros, the owner's decisions). One file, which
 * the report-writer test imports too (`scripts/report-writer-test/style.ts`).
 */

/** Words that may claim a cause, a guarantee or the sample as the market
 * (Spec 023 R-09). Moved here from the report-writer test (A-04). */
export const CAUSE_MARKERS = [
  "karena",
  "dipilih",
  "lebih percaya",
  "dijamin",
  "pasti",
  "paling dicari",
] as const;

/** Spec 027 B-01: the guarantee and market words among `CAUSE_MARKERS`.
 * These stay forbidden; the cause words may be written as a grounded
 * judgement. */
export const GUARANTEE_MARKERS = ["dijamin", "pasti", "paling dicari"] as const;

/** Spec 027 B-01: the words that mark a sentence as Nuave's judgement. A
 * cause or a meaning is allowed only with one of them and the evidence it
 * rests on. */
export const JUDGEMENT_MARKERS = [
  "kemungkinan besar",
  "menurut penilaian kami",
  "tampaknya",
] as const;

/** Spec 027 B-01: words that state why a result happened. */
export const RESULT_CAUSE_WORDS = [
  "karena",
  "sebab",
  "disebabkan",
  "penyebab",
  "penyebabnya",
  "berkat",
  "gara-gara",
] as const;

/** Spec 027 B-01: what the writer was given, named in a judgement's
 * cause: an answer, a question, a page or site, a source, a count. */
export const EVIDENCE_WORDS = [
  "jawaban",
  "jawabannya",
  "ringkasan",
  "pertanyaan",
  "halaman",
  "halamannya",
  "situs",
  "situsnya",
  "sumber",
  "dikutip",
  "mengutip",
  "kutipan",
  "tautan",
] as const;

/** Spec 027 B-10: internal terms that never appear in report text. */
export const KITCHEN_WORDS = [
  "diputuskan kode",
  "dinilai model AI penulis laporan",
  "bisnis yang tercatat",
  "batas audit",
] as const;

/** Spec 027 B-02: lost revenue, never written. */
export const LOSS_LINES = [
  "kehilangan pendapatan",
  "kehilangan omzet",
  "pendapatan yang hilang",
  "omzet yang hilang",
  "potensi pendapatan",
] as const;

/** Money words (A-04): a writer field never states an amount. */
export const AMOUNT_WORDS = ["Rp", "rupiah", "ribu", "juta", "miliar"] as const;

/** Lines on what patients do (A-04; G-02). */
export const PATIENT_LINES = [
  "pasien memilih",
  "pasien pergi",
  "pasien beralih",
  "kehilangan pasien",
] as const;

function escapeRegExp(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** The phrases of a list found in a text, whole words, any case ("Rp" also
 * when a figure follows it, as in "Rp250.000"). */
export function markersIn(text: string, list: readonly string[]): string[] {
  return list.filter((phrase) =>
    new RegExp(
      `(?<![\\p{L}\\p{N}])${escapeRegExp(phrase)}(?![\\p{L}])`,
      "iu",
    ).test(text),
  );
}
