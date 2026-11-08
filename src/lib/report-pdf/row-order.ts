import { sortRows, type RowOrder } from "@/app/audit/report/report-v2-data";

/**
 * The order of the business rows on the designed PDF (Pesaing and Peta
 * jawaban's columns). Today it is the web report's `sortRows`. Spec 025
 * Part A swaps this one line for its shared sort (G-03). The web report keeps
 * `sortRows` unchanged, so on an exact tie the two may order rows
 * differently, with the same counts.
 */
export const PDF_ROW_ORDER: RowOrder = sortRows;
