/**
 * PR 8 of the gold recipe port (the founder, 14 December 2026): a printed
 * PDF counts as "opens" only when a real PDF reader loads the whole file
 * and finds at least one page. The old structural look (`inspectPdf` in
 * proof-pdf.ts) took a 59-byte stand-in with three key words for a PDF of
 * one page; it is kept for the `fakta` proof, untouched.
 *
 * The reader is pdf-lib, a PDF library in plain JavaScript that runs in
 * Cloudflare Workers. It reads the bytes already printed: no second print,
 * no call to Browser Run. Three things must hold:
 *
 * - the whole file came back: it starts with the PDF header and ends with
 *   the end marker after `startxref`, as every PDF Chromium writes does;
 * - pdf-lib parses it, refusing any object it cannot read
 *   (`throwOnInvalidObject`), and finds its catalog;
 * - its page tree holds at least one page.
 *
 * The outline (bookmarks) is read too, when the PDF has one, for the notes
 * on its content (`catatanIsiPdf` in bukti-pdf.ts). The print settings of
 * the customer's own download write none, so those notes usually say that
 * the content was not checked.
 */
import {
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFString,
} from "pdf-lib";

export type PdfTerbuka = {
  /** pdf-lib loaded the whole file and found at least one page. */
  terbuka: boolean;
  /** The pages pdf-lib found; 0 when it did not load. */
  halaman: number;
  /** The outline's titles, in order; null when the PDF has no outline (or
   * did not open). */
  judul: string[] | null;
  /** Why it did not open, in short; null when it opened. */
  galat: string | null;
};

/** The most outline titles read: a report's headings are far fewer. */
const MAKS_JUDUL = 5_000;

/** The PDF header at the start and the end marker after `startxref` at
 * the end: the file came back whole. */
function utuh(data: Uint8Array): boolean {
  const awal = String.fromCharCode(...data.subarray(0, 5));
  const ekor = String.fromCharCode(
    ...data.subarray(Math.max(0, data.length - 2048)),
  );
  return awal === "%PDF-" && /startxref\s+\d+\s+%%EOF\s*$/.test(ekor);
}

/** The outline's titles, depth first, as a reader lists its bookmarks;
 * null when the catalog names no outline. */
function judulOutline(doc: PDFDocument): string[] | null {
  const akar = doc.catalog.lookup(PDFName.of("Outlines"));
  if (!(akar instanceof PDFDict)) return null;
  const out: string[] = [];
  const dilihat = new Set<PDFDict>();
  const tumpuk: PDFDict[] = [];
  const anak = (d: PDFDict, kunci: string) => {
    const x = d.lookup(PDFName.of(kunci));
    return x instanceof PDFDict ? x : null;
  };
  let simpul = anak(akar, "First");
  while ((simpul || tumpuk.length) && out.length < MAKS_JUDUL) {
    if (!simpul || dilihat.has(simpul)) {
      simpul = tumpuk.pop() ?? null;
      continue;
    }
    dilihat.add(simpul);
    const t = simpul.lookup(PDFName.of("Title"));
    if (t instanceof PDFString || t instanceof PDFHexString)
      out.push(t.decodeText().trim());
    const lanjut = anak(simpul, "Next");
    if (lanjut) tumpuk.push(lanjut);
    simpul = anak(simpul, "First");
  }
  return out;
}

/** Opens a printed PDF with a real reader (see the module note). */
export async function bukaPdf(data: Uint8Array): Promise<PdfTerbuka> {
  const gagal = (galat: string): PdfTerbuka => ({
    terbuka: false,
    halaman: 0,
    judul: null,
    galat,
  });
  if (!utuh(data)) return gagal("berkas PDF tidak utuh");
  let doc: PDFDocument;
  try {
    doc = await PDFDocument.load(data, {
      ignoreEncryption: true,
      throwOnInvalidObject: true,
      updateMetadata: false,
    });
  } catch (error) {
    return gagal(
      error instanceof Error
        ? `${error.name}: ${error.message}`.slice(0, 160)
        : "tidak terbaca",
    );
  }
  let halaman = 0;
  let judul: string[] | null = null;
  try {
    halaman = doc.getPageCount();
    judul = judulOutline(doc);
  } catch (error) {
    return gagal(
      error instanceof Error
        ? `${error.name}: ${error.message}`.slice(0, 160)
        : "halaman tidak terbaca",
    );
  }
  if (halaman < 1) return { ...gagal("PDF tanpa halaman"), halaman };
  return { terbuka: true, halaman, judul, galat: null };
}
