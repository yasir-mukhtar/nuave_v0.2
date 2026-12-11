/**
 * The gold recipe ("emas"), PR 6a-2 of its port to the engine: the report
 * body and its one appendix ("Lampiran. Pertanyaan dan jawaban lengkap,
 * per putaran") as two texts. The founder decided on 10 and 11 December
 * 2026 that the appendix is a separate file: the clinic gets it free, as a
 * second file on the same link as the report (Spec 032 A11).
 *
 * The assembly of `fakta-rakit.ts` ("kotak-depan") still writes one text:
 * the body, a rule, then the appendix. `pisahLampiran` cuts it at that
 * rule, and `laporanUtuh` joins the two again, to the byte, for the checks
 * that read the report as the local runner did (READY and the fact
 * checker) and for the byte-identity check against the runner.
 */
import { JUDUL_LAMPIRAN } from "../fakta-rakit";

/** What stands between the body and the appendix in the joined text
 * (`rakit`, "kotak-depan": the body, a horizontal rule, the appendix). */
export const PEMISAH_LAMPIRAN = "\n\n---\n\n";

/** A report as two texts: the body (title to the last footnote, with no
 * trailing line break) and the appendix (from its heading, ending with a
 * line break). An appendix of "" means the report has none. */
export type IsiDanLampiran = { isi: string; lampiran: string };

/**
 * A joined report cut into its body and its appendix: at the first
 * appendix heading of code's that follows the rule. A text with no such
 * heading is all body. `laporanUtuh` gives back the very same text.
 */
export function pisahLampiran(markdown: string): IsiDanLampiran {
  const at = markdown.indexOf(`${PEMISAH_LAMPIRAN}${JUDUL_LAMPIRAN}\n`);
  if (at < 0) return { isi: markdown, lampiran: "" };
  return {
    isi: markdown.slice(0, at),
    lampiran: markdown.slice(at + PEMISAH_LAMPIRAN.length),
  };
}

/** The report as one text, as the local runner wrote `laporan.md`: the
 * body, the rule, and the appendix (the body alone when there is none). */
export function laporanUtuh(laporan: IsiDanLampiran): string {
  return laporan.lampiran
    ? `${laporan.isi}${PEMISAH_LAMPIRAN}${laporan.lampiran}`
    : laporan.isi;
}
