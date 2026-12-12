/**
 * Test-only (gold recipe port, PR 7a): a stand-in for Browser Run that
 * does what the real one does with a gold recipe print page, without a
 * browser. It opens the page it is asked to print by sending that page's
 * request to the real report route (the print code from the fragment, and
 * the document the page draws), renders the answer with the pages' own
 * components, and answers a PDF whose bookmarks are that page's headings,
 * as Chromium writes them. A page the route refuses never shows its ready
 * mark, so the answer is Browser Run's timeout.
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { POST as reportPOST } from "../../../app/api/report/route";
import ClinicReport, { isClinicReport } from "../../../app/r/ClinicReport";
import ClinicReportV2, { ClinicAppendix } from "../../../app/r/ClinicReportV2";
import { isLampiranV2, isLaporanV2 } from "./dokumen";

/** A PDF as `inspectPdf` opens it: a header, a catalog, pages, one
 * bookmark per title (UTF-16BE, as Chromium writes them) and the end
 * marker. */
export function pdfTiruan(judul: string[], halaman = 3): Uint8Array {
  const hex = (s: string) =>
    `FEFF${[...s]
      .flatMap((c) => {
        const out: number[] = [];
        for (let i = 0; i < c.length; i++) out.push(c.charCodeAt(i));
        return out;
      })
      .map((n) => n.toString(16).padStart(4, "0").toUpperCase())
      .join("")}`;
  const text = [
    "%PDF-1.7",
    "1 0 obj << /Type /Catalog >> endobj",
    ...Array.from(
      { length: halaman },
      (_, i) => `${i + 2} 0 obj << /Type /Page >> endobj`,
    ),
    ...judul.map((t) => `<< /Title <${hex(t)}> >>`),
    "startxref",
    "123",
    "%%EOF",
    "",
  ].join("\n");
  return new TextEncoder().encode(text);
}

const ENTITAS: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#x27;": "'",
  "&#39;": "'",
};

/** The headings of a rendered page, in order, as plain text. */
export function judulHalaman(html: string): string[] {
  return [...html.matchAll(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/g)].map((m) =>
    m[2]
      .replace(/<[^>]+>/g, "")
      .replace(/&(?:amp|lt|gt|quot|#x27|#39);/g, (e) => ENTITAS[e] ?? e)
      .replace(/\s+/g, " ")
      .trim(),
  );
}

/** The page a print address draws, from what the report route answered. */
export function halamanCetak(report: unknown): string | null {
  if (isLaporanV2(report))
    return renderToStaticMarkup(
      createElement(ClinicReportV2, { report, synthetic: false }),
    );
  if (isLampiranV2(report))
    return renderToStaticMarkup(
      createElement(ClinicAppendix, { appendix: report, synthetic: false }),
    );
  if (isClinicReport(report))
    return renderToStaticMarkup(
      createElement(ClinicReport, { report, synthetic: false }),
    );
  return null;
}

/** The document a print page asks for, by its path. */
export function dokumenAlamat(url: string): "laporan" | "lampiran" | null {
  const path = new URL(url).pathname;
  return path === "/r/print/laporan"
    ? "laporan"
    : path === "/r/print/lampiran"
      ? "lampiran"
      : null;
}

/** The request a print page sends for its address. */
export function permintaanCetak(url: string): Request {
  const u = new URL(url);
  const doc = dokumenAlamat(url);
  return new Request(`${u.origin}/api/report`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      print_token: u.hash.slice(1),
      ...(doc ? { doc } : {}),
    }),
  });
}

export type Cetakan = {
  url: string;
  /** What the page read (null: refused). */
  report: unknown;
  /** The page's headings (the PDF's bookmarks). */
  judul: string[];
};

/**
 * Browser Run's stand-in. `ubah` may change the bookmarks of a PDF before
 * it is answered (a PDF that lost a section, say).
 */
export function perambanTiruan(
  o: { ubah?: (c: Cetakan) => string[] | null } = {},
) {
  const cetakan: Cetakan[] = [];
  return {
    cetakan,
    async cetak(options: Record<string, unknown>): Promise<Response> {
      const url = String(options.url);
      const read = await reportPOST(permintaanCetak(url));
      const body = read.ok
        ? ((await read.json()) as { report?: unknown })
        : null;
      const html = body ? halamanCetak(body.report) : null;
      const c: Cetakan = {
        url,
        report: body?.report ?? null,
        judul: html ? judulHalaman(html) : [],
      };
      cetakan.push(c);
      if (!html)
        return new Response(
          "TimeoutError: Waiting for selector failed: 20000ms exceeded",
          { status: 422 },
        );
      const judul = o.ubah ? o.ubah(c) : c.judul;
      return new Response(
        judul === null
          ? new TextEncoder().encode("not a pdf")
          : pdfTiruan(judul).slice().buffer,
        { headers: { "Content-Type": "application/pdf" } },
      );
    },
  };
}
