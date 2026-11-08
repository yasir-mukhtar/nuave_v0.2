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
