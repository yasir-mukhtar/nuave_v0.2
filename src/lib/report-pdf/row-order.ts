/**
 * The order of the business rows on the designed PDF (Pesaing and Peta
 * jawaban's columns): Spec 025 G-03's shared sort, which the PDF and the
 * worksheet use. It has one source, `SHARED_ROW_ORDER` in
 * src/lib/audit/report-moment.ts (Spec 025 Part A); this name stays for
 * the PDF's own code. Founder, 2026-11-08: the PDF uses this order (and
 * Pesaing's rest is labelled "Bisnis lain yang juga disebut AI").
 */
export { SHARED_ROW_ORDER as PDF_ROW_ORDER } from "@/lib/audit/report-moment";
