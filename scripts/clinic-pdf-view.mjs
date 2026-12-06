#!/usr/bin/env node
/**
 * Spec 032 PR C, local only (not CI): shows how the released clinic report
 * looks on screen and on paper, without D1, secrets or Browser Run.
 *
 * Start the dev server first (`npm run dev`), then:
 *   node scripts/clinic-pdf-view.mjs [outDir] [baseUrl] [report.md]
 * (CHROMIUM_PATH=/path/to/chrome when Playwright's own browser is missing.)
 *
 * Playwright's Chromium opens `/r` and `/r/print` with the report data
 * route answered from the committed Nirmala report, saves a screenshot of
 * the page with its "Download PDF" button, a print-media screenshot, and a PDF
 * printed with the same options the PDF route sends Browser Run
 * (`clinicPdfRequest` in src/lib/orders/report-pdf.ts, copied below).
 * Nothing is sent anywhere.
 */
import { mkdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { chromium } from "playwright";

const outDir = resolve(process.argv[2] ?? join(tmpdir(), "clinic-pdf-view"));
const base = (process.argv[3] ?? "http://localhost:3000").replace(/\/$/, "");
const reportFile =
  process.argv[4] ??
  "experiments/laporan-konsultan/m5-nirmala-selesai/hasil/laporan.md";

const markdown = readFileSync(reportFile, "utf8");
const report = {
  kind: "clinic-v1",
  title: markdown.split("\n")[0].replace(/^#\s+/, ""),
  markdown,
};

// Keep in step with clinicPdfRequest / CLINIC_PDF_FOOTER.
const pdfOptions = {
  format: "a4",
  landscape: false,
  preferCSSPageSize: false,
  printBackground: true,
  displayHeaderFooter: true,
  headerTemplate: "<span></span>",
  footerTemplate:
    '<div style="width:100%;font-size:8px;color:#6b6a85;text-align:center;font-family:sans-serif;">Laporan Nuave · halaman <span class="pageNumber"></span> dari <span class="totalPages"></span></div>',
  margin: { top: "16mm", right: "16mm", bottom: "18mm", left: "16mm" },
};

mkdirSync(outDir, { recursive: true });
// CHROMIUM_PATH: a Chromium other than the one this Playwright downloads.
const browser = await chromium.launch(
  process.env.CHROMIUM_PATH
    ? { executablePath: process.env.CHROMIUM_PATH }
    : {},
);
try {
  const context = await browser.newContext({
    viewport: { width: 1200, height: 900 },
  });
  await context.route("**/api/report", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ report, synthetic: false, pdf: true }),
    }),
  );
  const page = await context.newPage();

  await page.goto(`${base}/r#${"S".repeat(32)}`);
  await page.waitForSelector('[data-saved-report="ready"]');
  await page.screenshot({ path: join(outDir, "layar.png") });

  await page.goto(`${base}/r/print#${"P".repeat(43)}`);
  await page.waitForSelector('[data-saved-report="ready"]');
  await page.emulateMedia({ media: "print" });
  await page.setViewportSize({ width: 794, height: 1123 });
  await page.screenshot({ path: join(outDir, "cetak.png") });
  await page.pdf({ path: join(outDir, "laporan.pdf"), ...pdfOptions });
  console.log(`Saved layar.png, cetak.png and laporan.pdf in ${outDir}`);
} finally {
  await browser.close();
}
