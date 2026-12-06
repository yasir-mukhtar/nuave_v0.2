/**
 * Spec 032 R-04 consistency checks, shared by the CI tests and the local
 * replay gate (Astra, PR D): every cohort total sums the answers of its
 * cells, and the investigator's compact dictionary reads exactly like the
 * full book.
 */
import type { ReportQuestion } from "./count";
import { compactFacts, lookupFact, type FactBook } from "./fact-book";

const sorted = (ids: string[]) => [...ids].sort().join(",");

/** Cohort totals that do not equal the sum of their per-question cells. */
export function cohortProblems(
  book: FactBook,
  questions: ReportQuestion[],
): string[] {
  const problems: string[] = [];
  const f = book.facts;
  for (const [key, total] of Object.entries(f)) {
    const m = /^(chatgpt|google)\.(bernama|tanpa_nama)\.(.+)$/.exec(key);
    if (!m) continue;
    const [, engine, cohort, measure] = m;
    const codes = questions
      .filter((q) => (cohort === "bernama") === q.named)
      .map((q) => q.code);
    let x = 0;
    let y = 0;
    const ids: string[] = [];
    for (const code of codes) {
      const own = f[`${engine}.${code}.sendiri`];
      if (!own) continue;
      if (measure === "pertanyaan_sendiri") {
        // Only questions with an answer count; see buildFactBook.
        const asked = f[`${engine}.${code}.tidak_terambil`];
        if (asked && asked.x === asked.y) continue;
        x += own.x > 0 ? 1 : 0;
        y += 1;
        ids.push(...own.ids);
        continue;
      }
      const cell = f[`${engine}.${code}.${measure}`];
      if (!cell) {
        problems.push(`${key}: no cell ${engine}.${code}.${measure}`);
        continue;
      }
      x += cell.x;
      y += cell.y;
      ids.push(...cell.ids);
    }
    if (x !== total.x || y !== total.y || sorted(ids) !== sorted(total.ids))
      problems.push(`${key}: total ${total.x}/${total.y}, cells ${x}/${y}`);
  }
  return problems;
}

/** The compact dictionary as a book, the way the investigator's text is
 * checked against it. */
export function compactBook(book: FactBook): FactBook {
  const compact = compactFacts(book);
  return {
    facts: Object.fromEntries(
      Object.entries(compact.facts).map(([k, [x, y]]) => [
        k,
        { x, y, ids: [] },
      ]),
    ),
    evidence: book.evidence,
    known: compact.known,
  };
}

/** Keys where the compact dictionary and the full book read differently,
 * and measures that are not computed but read as a number. */
export function compactProblems(book: FactBook): string[] {
  const slim = compactBook(book);
  const problems: string[] = [];
  for (const [key, full] of Object.entries(book.facts)) {
    const read = lookupFact(slim, key);
    if (!read || read.x !== full.x || read.y !== full.y)
      problems.push(
        `${key}: full ${full.x}/${full.y}, compact ${read ? `${read.x}/${read.y}` : "unknown"}`,
      );
  }
  for (const [key] of Object.entries(slim.facts))
    if (!book.facts[key]) problems.push(`${key}: only in the compact one`);
  // Not computed: Google's "first named", and maps per cohort.
  const brand = book.known?.merek[0];
  for (const key of [
    ...(brand
      ? [`google.tanpa_nama.pertama:${brand}`, `google.N1.pertama:${brand}`]
      : []),
    "google.tanpa_nama.peta",
    "chatgpt.tanpa_nama.situs:tidak-dikenal.example",
  ])
    if (lookupFact(slim, key) || lookupFact(book, key))
      problems.push(`${key}: not computed, yet it reads as a number`);
  return problems;
}
