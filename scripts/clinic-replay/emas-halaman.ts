/**
 * PR 7b of the gold recipe port, for the free drill (`emas-kirim.spec.ts`):
 * the two pages of a gold recipe report as the reader's browser draws
 * them (the pages' own components, the site's tokens and the report's own
 * styles), and a local Chromium that stands in for Browser Run. It opens
 * a print address the way the real one does: the print page's own request
 * to the report route (with the print code from the address), the page
 * drawn from the answer, and a PDF printed with the options Browser Run
 * was asked for. Nothing here calls a model and nothing is paid.
 */
import { existsSync, readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import ClinicReportV2, { ClinicAppendix } from "../../src/app/r/ClinicReportV2";
import {
  isLampiranV2,
  isLaporanV2,
  type LampiranV2,
  type LaporanV2,
} from "../../src/lib/clinic-report/emas/dokumen";

/** A page as the reader's browser draws it. */
export function halaman(title: string, body: string): string {
  const css = [
    readFileSync("src/styles/tokens.css", "utf8"),
    ":root{--border:var(--line-200);--muted:var(--bg-muted);--background:#fff;--muted-foreground:var(--ink-500)}",
    "*{box-sizing:border-box}h1,h2,h3,h4,h5,p,ul,ol,figure,blockquote{margin:0;padding:0}",
    "body{margin:0;background:#fff;color:var(--ink-900);font-family:system-ui,-apple-system,'Segoe UI',Roboto,Arial,sans-serif}",
    "b,strong{font-weight:700}",
    readFileSync("src/app/r/clinic-report.module.css", "utf8"),
  ].join("\n");
  return `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title.replace(/</g, "&lt;")}</title><style>${css}</style></head><body>${body}</body></html>`;
}

export const halamanLaporan = (
  d: Pick<LaporanV2, "title" | "markdown" | "overview">,
) =>
  halaman(
    d.title,
    renderToStaticMarkup(
      createElement(ClinicReportV2, { report: d, synthetic: false }),
    ),
  );

export const halamanLampiran = (d: Pick<LampiranV2, "title" | "markdown">) =>
  halaman(
    `Lampiran: ${d.title}`,
    renderToStaticMarkup(
      createElement(ClinicAppendix, { appendix: d, synthetic: false }),
    ),
  );

/** The page of whichever document the report route answered; null when it
 * is neither. */
export function halamanDokumen(report: unknown): string | null {
  if (isLaporanV2(report)) return halamanLaporan(report);
  if (isLampiranV2(report)) return halamanLampiran(report);
  return null;
}

function chromiumPath(): string | undefined {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH;
  for (const path of [
    "/opt/pw-browsers/chromium_headless_shell",
    "/opt/pw-browsers/chromium",
    "/usr/bin/google-chrome",
  ])
    if (existsSync(path)) return path;
  return undefined;
}

export async function bukaChromium() {
  const { chromium } = await import("@playwright/test");
  const executablePath = chromiumPath();
  return chromium.launch({
    ...(executablePath ? { executablePath } : {}),
    // A root user (the cloud sessions) cannot use Chromium's sandbox.
    ...(process.getuid?.() === 0 ? { args: ["--no-sandbox"] } : {}),
  });
}

type Chromium = Awaited<ReturnType<typeof bukaChromium>>;

/** What Browser Run is asked for when a gold recipe page is printed. */
type PermintaanPdf = {
  url: string;
  pdfOptions: {
    landscape?: boolean;
    printBackground?: boolean;
    displayHeaderFooter?: boolean;
    headerTemplate?: string;
    footerTemplate?: string;
    margin?: { top: string; right: string; bottom: string; left: string };
    tagged?: boolean;
    outline?: boolean;
  };
};

/**
 * Browser Run's `quickAction("pdf", …)`, done by a local Chromium. `baca`
 * is the report route. Every print is kept in `cetakan`: its address, the
 * document the page read, and the PDF's bytes.
 */
export function browserRunLokal(
  browser: Chromium,
  baca: (request: Request) => Promise<Response>,
) {
  const cetakan: Array<{
    jalur: string;
    report: unknown;
    pdf: Uint8Array | null;
  }> = [];
  return {
    cetakan,
    async quickAction(_action: string, options: PermintaanPdf) {
      const url = new URL(options.url);
      const doc =
        url.pathname === "/r/print/laporan"
          ? "laporan"
          : url.pathname === "/r/print/lampiran"
            ? "lampiran"
            : null;
      // The print page's own request: the code from the fragment, and the
      // document its address names.
      const read = await baca(
        new Request(`${url.origin}/api/report`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            print_token: url.hash.slice(1),
            ...(doc ? { doc } : {}),
          }),
        }),
      );
      const report = read.ok
        ? ((await read.json()) as { report?: unknown }).report
        : null;
      const html = halamanDokumen(report);
      if (!html) {
        cetakan.push({ jalur: url.pathname, report: null, pdf: null });
        // A page the route refuses never shows its ready mark.
        return new Response(
          "TimeoutError: Waiting for selector failed: 20000ms exceeded",
          { status: 422 },
        );
      }
      const page = await browser.newPage();
      await page.setContent(html, { waitUntil: "load" });
      await page.waitForSelector('[data-saved-report="ready"]');
      const o = options.pdfOptions;
      const pdf = new Uint8Array(
        await page.pdf({
          format: "A4",
          landscape: o.landscape,
          printBackground: o.printBackground,
          displayHeaderFooter: o.displayHeaderFooter,
          headerTemplate: o.headerTemplate,
          footerTemplate: o.footerTemplate,
          margin: o.margin,
          tagged: o.tagged,
          outline: o.outline,
        }),
      );
      await page.close();
      cetakan.push({ jalur: url.pathname, report, pdf });
      return new Response(pdf.slice().buffer, {
        headers: { "Content-Type": "application/pdf" },
      });
    },
  };
}
