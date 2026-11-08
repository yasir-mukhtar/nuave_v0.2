import type {
  CompetitorRow,
  RowOrder,
} from "@/app/audit/report/report-v2-data";

/**
 * The order of the business rows on the designed PDF (Pesaing and Peta
 * jawaban's columns): Spec 025 G-03's shared sort, which the PDF and the
 * worksheet use. It follows the web report's `sortRows` (more mentions in
 * both sources first, the business's own row first on a tie, then more
 * ChatGPT cards), and breaks the last tie by name with the "id" locale, so
 * a browser and the server order rows the same way. The frozen web report
 * keeps `sortRows`, so on an exact tie the web page may order two rows
 * differently, with the same counts. Founder, 2026-11-08: the PDF uses this
 * order (and Pesaing's rest is labelled "Bisnis lain yang juga disebut AI").
 */
export const PDF_ROW_ORDER: RowOrder = (rows: CompetitorRow[]) =>
  [...rows].sort(
    (a, b) =>
      b.chatgpt + b.google - (a.chatgpt + a.google) ||
      (a.own ? -1 : b.own ? 1 : 0) ||
      (b.cards ?? 0) - (a.cards ?? 0) ||
      a.name.localeCompare(b.name, "id"),
  );
