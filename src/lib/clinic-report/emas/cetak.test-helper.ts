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

/**
 * A real PDF, as a PDF reader opens it (PR 8: `bukaPdf` loads it with
 * pdf-lib): a catalog, a page tree with `halaman` pages, a cross-reference
 * table with the right offsets, the trailer and the end marker. With
 * `judul`, one outline entry (bookmark) per title, UTF-16BE as Chromium
 * writes them; with none (or null), no outline at all, as the customer's
 * print settings give.
 */
export function pdfTiruan(
  judul: string[] | null = null,
  halaman = 3,
): Uint8Array {
  const hex = (s: string) =>
    `FEFF${[...s]
      .flatMap((c) => {
        const out: number[] = [];
        for (let i = 0; i < c.length; i++) out.push(c.charCodeAt(i));
        return out;
      })
      .map((n) => n.toString(16).padStart(4, "0").toUpperCase())
      .join("")}`;
  const t = judul ?? [];
  // 1 catalog, 2 page tree, 3 outline root, then the pages, then the
  // bookmarks.
  const halamanAwal = 4;
  const judulAwal = halamanAwal + halaman;
  const obj: string[] = [];
  obj[1] = `<< /Type /Catalog /Pages 2 0 R${t.length ? " /Outlines 3 0 R" : ""} >>`;
  obj[2] = `<< /Type /Pages /Kids [${Array.from({ length: halaman }, (_, i) => `${halamanAwal + i} 0 R`).join(" ")}] /Count ${halaman} >>`;
  obj[3] = t.length
    ? `<< /Type /Outlines /First ${judulAwal} 0 R /Last ${judulAwal + t.length - 1} 0 R /Count ${t.length} >>`
    : "<< >>";
  for (let i = 0; i < halaman; i++)
    obj[halamanAwal + i] =
      "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] >>";
  t.forEach((j, i) => {
    const n = judulAwal + i;
    obj[n] =
      `<< /Title <${hex(j)}> /Parent 3 0 R${i > 0 ? ` /Prev ${n - 1} 0 R` : ""}${i < t.length - 1 ? ` /Next ${n + 1} 0 R` : ""} >>`;
  });
  let text = "%PDF-1.7\n";
  const letak: number[] = [];
  for (let n = 1; n < obj.length; n++) {
    letak[n] = text.length;
    text += `${n} 0 obj\n${obj[n]}\nendobj\n`;
  }
  const xref = text.length;
  text += `xref\n0 ${obj.length}\n0000000000 65535 f \n`;
  for (let n = 1; n < obj.length; n++)
    text += `${String(letak[n]).padStart(10, "0")} 00000 n \n`;
  text += `trailer\n<< /Size ${obj.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(text);
}

/** The 59-byte stand-in of Astra's critique (gap 7): three key words that
 * the old structural look took for a PDF of one page. No PDF reader opens
 * it. */
export const PDF_PALSU_59 = new TextEncoder().encode(
  "%PDF-1.7\n/Type /Catalog\n/Type /Page\nstartxref\n999999\n%%EOF\n",
);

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
      // Chromium writes bookmarks only when asked for an outline; the
      // customer's print settings (PR 8, the proof's too) ask for none.
      const garis =
        (options.pdfOptions as { outline?: boolean } | undefined)?.outline ===
        true;
      const judul = o.ubah ? o.ubah(c) : garis ? c.judul : [];
      return new Response(
        judul === null
          ? new TextEncoder().encode("not a pdf")
          : pdfTiruan(judul).slice().buffer,
        { headers: { "Content-Type": "application/pdf" } },
      );
    },
  };
}
