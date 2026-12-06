/**
 * Prints each report of the test B review pack (run.spec.ts) through the
 * designed print page, /r/print, as "Download PDF" does (Spec 024; Spec 025
 * A-14's blind test reads the PDF, where Part A's sections show), and saves
 * the PDF:
 * .local-evidence/report-writer-test/review/<order>/Laporan <letter>.pdf for
 * the blind reports, and "Referensi - laporan yang dikirim.pdf" for the
 * delivered report, labelled.
 *
 *   npx vitest run --config vitest.live-provider.config.ts scripts/report-writer-test/review.spec.ts
 *
 * It starts the app locally (next dev) and answers the page's report request
 * with the saved file, so no link, database or provider is used. Every page is
 * also checked for writer names. CHROMIUM_PATH points at a browser when
 * Playwright's own is not installed.
 *
 * Spec 023: with REPORT_TEST_SHARED_DIR set, it also prints the
 * before/after pairs in <shared>/style-review/<order>/ ("Pasangan 1 - 1.pdf").
 * Run it from the after writer's build, so both reports of a pair are
 * printed by the same page.
 */
import { spawn, type ChildProcess } from "node:child_process";
import {
  existsSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { chromium, type Browser } from "playwright";
import { afterAll, beforeAll, expect, it } from "vitest";
import { EVIDENCE_DIR } from "./harness";
import {
  PRINT_READY_SELECTOR,
  designedPdfRequest,
} from "../../src/lib/orders/report-pdf";

const PORT = 3417;
const ORIGIN = `http://localhost:${PORT}`;

function pages(): { file: string; pdf: string }[] {
  const out: { file: string; pdf: string }[] = [];
  // The blind set, the reading test's blind pairs and its page-reading set,
  // and Spec 023's before/after pairs.
  const shared = process.env.REPORT_TEST_SHARED_DIR?.trim();
  const roots: [string, string][] = [
    ...["review", "review-pages", "review-pages-set"].map(
      (root): [string, string] => [EVIDENCE_DIR, root],
    ),
    ...(shared ? [[shared, "style-review"] as [string, string]] : []),
  ];
  for (const [base, root] of roots) {
    const review = join(base, root);
    if (!existsSync(review)) continue;
    for (const order of readdirSync(review).filter((name) =>
      statSync(join(review, name)).isDirectory(),
    ))
      for (const name of readdirSync(join(review, order)).filter((n) =>
        n.endsWith(".json"),
      ))
        out.push({
          file: join(review, order, name),
          pdf: join(
            review,
            order,
            name === "reference.json"
              ? "Referensi - laporan yang dikirim.pdf"
              : root === "review-pages" || root === "style-review"
                ? name.replace(/\.json$/, ".pdf")
                : `Laporan ${name.replace(/\.json$/, "")}.pdf`,
          ),
        });
  }
  return out;
}

let server: ChildProcess;
let browser: Browser;
// next dev rewrites tsconfig.json; it is put back as it was afterwards.
const tsconfig = readFileSync("tsconfig.json", "utf8");

beforeAll(async () => {
  // Its own process group, so stopping it also stops the next server npx
  // starts under it.
  server = spawn("npx", ["next", "dev", "-p", String(PORT)], {
    stdio: "ignore",
    detached: true,
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
  });
  for (let i = 0; i < 120; i += 1) {
    try {
      if ((await fetch(`${ORIGIN}/r`)).ok) break;
    } catch {
      // not up yet
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
  });
}, 180_000);

afterAll(async () => {
  await browser?.close();
  if (server?.pid) process.kill(-server.pid, "SIGTERM");
  writeFileSync("tsconfig.json", tsconfig);
});

it.skipIf(pages().length === 0)(
  "every review report prints through the designed print page and names no writer",
  { timeout: 30 * 60 * 1000 },
  async () => {
    for (const { file, pdf } of pages()) {
      const body = readFileSync(file, "utf8");
      // The 16:9 page the designed print sets, and Browser Run's own
      // request options (src/lib/orders/report-pdf.ts).
      const request = designedPdfRequest({ url: "" });
      const page = await browser.newPage({
        viewport: { width: 1440, height: 810 },
      });
      await page.route("**/api/report", (route) =>
        route.fulfill({ status: 200, contentType: "application/json", body }),
      );
      await page.goto(`${ORIGIN}/r/print#${"x".repeat(43)}`);
      await page.waitForLoadState("networkidle");
      await page.waitForSelector(PRINT_READY_SELECTOR, { timeout: 60_000 });
      const text = await page.locator("body").innerText();
      expect(text, file).toMatch(/ChatGPT/);
      expect(text, file).not.toMatch(
        /gpt-5\.6|\bluna\b|claude|sonnet|haiku|anthropic/i,
      );
      await page.emulateMedia({ media: "print" });
      await page.pdf({ path: pdf, ...request.pdfOptions });
      await page.close();
      console.log(`printed ${pdf}`);
    }
  },
);
