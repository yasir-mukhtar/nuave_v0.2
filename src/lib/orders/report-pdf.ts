import { getCloudflareContext } from "@opennextjs/cloudflare";
import {
  tandaiKodeCetak,
  type PencetakEmas,
} from "../clinic-report/emas/bukti-pdf";
import type { DokumenEmas } from "../clinic-report/emas/dokumen";
import { parseClinicIntake } from "../clinic-report/intake";
import { markProofToken, type ProofPrinter } from "../clinic-report/proof-pdf";
import type { SpendDb } from "../spending/spend-ledger";
import { siteOrigin } from "./config";
import type { OrderEnvironment } from "./store";

/**
 * Spec 021 Part P: the server-made report PDF. Browser Run opens the report
 * page with a single-use print code (never the link secret, which would show
 * in Browser Run's list of target URLs) and prints it.
 */

/** P-02: at most this many PDFs per report per UTC day. */
export const PDF_DAILY_CAP = 20;
/** A print code works once, within this time. */
export const PRINT_TOKEN_TTL_MS = 60_000;
/** The print code: 32 random bytes, URL-safe base64, 43 characters. */
export const PRINT_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;
/** The element the report page shows once the report is drawn. */
export const PRINT_READY_SELECTOR = '[data-saved-report="ready"]';

const iso = (at: Date) => at.toISOString();

export function newPrintToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}

/** Counts one PDF for the report today. False when today's cap is reached
 * (the count then stays at the cap). Older days are cleared on the way. */
export async function countPdf(
  db: SpendDb,
  input: { orderId: string; now: Date },
): Promise<boolean> {
  const day = iso(input.now).slice(0, 10);
  await db
    .prepare("DELETE FROM report_pdf_days WHERE day < ?1")
    .bind(day)
    .run();
  const row = await db
    .prepare(
      `INSERT INTO report_pdf_days (order_id, day, count) VALUES (?1, ?2, 1)
       ON CONFLICT (order_id, day) DO UPDATE SET count = count + 1
         WHERE count < ?3
       RETURNING count`,
    )
    .bind(input.orderId, day, PDF_DAILY_CAP)
    .first<{ count: number }>();
  return row !== null;
}

/** A new print code for the report; only its hash is kept. Expired codes are
 * cleared on the way. */
export async function issuePrintToken(
  db: SpendDb,
  input: {
    orderId: string;
    now: Date;
    hash: (value: string) => Promise<string>;
  },
): Promise<string> {
  await db
    .prepare("DELETE FROM report_print_tokens WHERE expires_at <= ?1")
    .bind(iso(input.now))
    .run();
  const token = newPrintToken();
  await db
    .prepare(
      `INSERT INTO report_print_tokens (token_hash, order_id, expires_at)
       VALUES (?1, ?2, ?3)`,
    )
    .bind(
      await input.hash(token),
      input.orderId,
      iso(new Date(input.now.getTime() + PRINT_TOKEN_TTL_MS)),
    )
    .run();
  return token;
}

/** Spends a print code: the order it was made for, or null when it is
 * unknown, expired or already used. Deleted in the same write, so a code
 * read from a log afterwards opens nothing. */
export async function spendPrintToken(
  db: SpendDb,
  input: { tokenHash: string; now: Date },
): Promise<string | null> {
  const row = await db
    .prepare(
      `DELETE FROM report_print_tokens
       WHERE token_hash = ?1 AND expires_at > ?2
       RETURNING order_id`,
    )
    .bind(input.tokenHash, iso(input.now))
    .first<{ order_id: string }>();
  return row?.order_id ?? null;
}

/** The Browser Run binding's PDF Quick Action. */
export type PdfBrowser = {
  quickAction(
    action: "pdf",
    options: Record<string, unknown>,
  ): Promise<Response>;
};

/** Browser Run, when this deployment has it (production and PR previews).
 * Local development and the offline tests do not (P-05). */
export function pdfBrowser(): PdfBrowser | null {
  try {
    const value = (
      getCloudflareContext().env as unknown as Record<string, unknown>
    ).BROWSER;
    return typeof value === "object" &&
      value !== null &&
      "quickAction" in value &&
      typeof value.quickAction === "function"
      ? (value as PdfBrowser)
      : null;
  } catch {
    return null;
  }
}

/** The address Browser Run opens: the fixed site address in production; a
 * PR preview has none, so its own address (requests reach this Worker only
 * on its own hostnames). */
export function printOrigin(
  request: Request,
  environment: OrderEnvironment,
): string | null {
  const fixed = siteOrigin();
  if (fixed || environment === "production") return fixed;
  const url = new URL(request.url);
  return url.protocol === "https:" ? url.origin : null;
}

/** The business name as part of a file name: no path, quote or control
 * characters, spaces as dashes, at most 80 characters (whole characters, so
 * an emoji is never cut in half). */
export function fileNamePart(name: string): string {
  const cleaned = name
    .normalize("NFC")
    // A lone surrogate cannot be percent-encoded.
    .replace(
      /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g,
      "",
    )
    .replace(/\s+/g, " ")
    .replace(/[\u0000-\u001f\u007f/\\:*?"<>|]/g, "")
    .trim()
    .replace(/ /g, "-")
    .replace(/-+/g, "-");
  return Array.from(cleaned)
    .slice(0, 80)
    .join("")
    .replace(/^[-.]+|[-.]+$/g, "");
}

/** `Laporan-Nuave-<business>.pdf`, with a plain ASCII fallback for browsers
 * that skip `filename*` (RFC 6266). `awal` names another file of the same
 * report: a gold recipe report's appendix is `Lampiran-Nuave-<business>.pdf`. */
export function pdfContentDisposition(
  name: string,
  awal: "Laporan-Nuave" | "Lampiran-Nuave" = "Laporan-Nuave",
): string {
  const part = fileNamePart(name);
  const full = part ? `${awal}-${part}.pdf` : `${awal}.pdf`;
  const encoded = encodeURIComponent(full).replace(
    /['()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `attachment; filename="${awal}.pdf"; filename*=UTF-8''${encoded}`;
}

/** Spec 024 F-03: the designed print. The page's own CSS page size
 * (1440 x 810 px), its backgrounds, no Browser Run header or footer (each
 * page draws its own), and zero margins. The waits, the ready selector and
 * the print code are today's. */
export function designedPdfRequest(input: { url: string }) {
  return {
    url: input.url,
    gotoOptions: { waitUntil: "networkidle0", timeout: 30_000 },
    waitForSelector: { selector: PRINT_READY_SELECTOR, timeout: 20_000 },
    pdfOptions: {
      preferCSSPageSize: true,
      printBackground: true,
      displayHeaderFooter: false,
      margin: { top: "0", right: "0", bottom: "0", left: "0" },
    },
  };
}

/**
 * Spec 032 R-15: a clinic report has a PDF only when it is a `fakta` order's
 * report that Kirim released (`release_version`, set only by Kirim). Every
 * other clinic report (E5, the plain clinic pipeline) keeps no PDF. By the
 * stored recipe: a gold recipe ("emas") order has none here. A released
 * gold recipe pair has its own two PDFs, read by its own rule (PR 7a:
 * `emasPdf` in the PDF route, `dokumenRilis`).
 */
export function releasedClinicPdf(input: {
  report: unknown;
  intakeJson: string;
  releaseVersion: string | null;
}): boolean {
  const report = input.report as { kind?: unknown; markdown?: unknown } | null;
  return (
    report?.kind === "clinic-v1" &&
    typeof report.markdown === "string" &&
    typeof input.releaseVersion === "string" &&
    input.releaseVersion.length > 0 &&
    parseClinicIntake(input.intakeJson)?.recipe === "fakta"
  );
}

/** The clinic's name from a clinic intake, for the file name. */
export function clinicName(intakeJson: string): string {
  return parseClinicIntake(intakeJson)?.name.trim() ?? "";
}

/** Browser Run's footer on every clinic report page: the page number only
 * (no name, no link), in the report's muted ink. */
export const CLINIC_PDF_FOOTER =
  '<div style="width:100%;font-size:8px;color:#6b6a85;text-align:center;font-family:sans-serif;">Laporan Nuave · halaman <span class="pageNumber"></span> dari <span class="totalPages"></span></div>';

/**
 * Spec 032 R-15: the clinic report's print. A long text report, so portrait
 * A4 with margins, Browser Run's page number in the footer, and the page's
 * own print styles (clinic-report.module.css `@media print`). The waits, the
 * ready selector and the print code are the designed print's.
 */
export function clinicPdfRequest(input: { url: string }) {
  return {
    url: input.url,
    gotoOptions: { waitUntil: "networkidle0", timeout: 30_000 },
    waitForSelector: { selector: PRINT_READY_SELECTOR, timeout: 20_000 },
    pdfOptions: {
      format: "a4",
      landscape: false,
      preferCSSPageSize: false,
      printBackground: true,
      displayHeaderFooter: true,
      headerTemplate: "<span></span>",
      footerTemplate: CLINIC_PDF_FOOTER,
      margin: { top: "16mm", right: "16mm", bottom: "18mm", left: "16mm" },
    },
  };
}

/**
 * Spec 024 F-07: whether Browser Run's failed answer is the ready marker
 * never appearing. Browser Run answers a Quick Action that ran out of time
 * with HTTP 422 (Browser Run FAQ, "422 unprocessable entity": "most often
 * ... a timeout"), and its body carries the browser's error for the wait,
 * which names the selector wait and its timeout ("Waiting for selector
 * `...` failed: 20000ms exceeded", "TimeoutError: waiting for selector").
 * The body is read here only to classify it; it is never logged. Anything
 * else stays `browser_failed`.
 */
export function isReadyTimeout(status: number, body: string): boolean {
  const text = body.slice(0, 4_000);
  return (
    status === 422 &&
    /wait(?:ing)?\s*for\s*selector|waitForSelector/i.test(text) &&
    /time(?:d)?\s*out|timeout|exceeded/i.test(text)
  );
}

/**
 * Spec 032 R-08 (PR E2): the proof print's request: the recipient's
 * (`clinicPdfRequest`, unchanged, so the released PDF never depends on
 * them) plus bookmarks from the headings, so both appendices can be seen in
 * the PDF (`proof-pdf.ts`). Chromium writes the outline only into a tagged
 * PDF. Not yet run on Browser Run itself: if it refuses these options the
 * proof print fails, nothing is recorded, and Kirim stays unavailable.
 */
export function clinicProofPdfRequest(input: { url: string }) {
  const request = clinicPdfRequest(input);
  return {
    ...request,
    pdfOptions: { ...request.pdfOptions, tagged: true, outline: true },
  };
}

/**
 * Spec 032 R-08 (PR E2): the proof printer of the review card. Browser Run
 * prints `/r/print` with a print code made for one version of a `fakta`
 * report (`markProofToken`), with the recipient's request plus bookmarks
 * (`clinicProofPdfRequest`), and the bytes come back to be opened.
 */
export function browserProofPrinter(input: {
  db: SpendDb;
  browser: PdfBrowser;
  origin: string;
  now: () => Date;
  hash: (value: string) => Promise<string>;
}): ProofPrinter {
  return async ({ orderId, version }) => {
    const now = input.now();
    const token = await issuePrintToken(input.db, {
      orderId,
      now,
      hash: input.hash,
    });
    await markProofToken(input.db, {
      orderId,
      tokenHash: await input.hash(token),
      version,
      now,
    });
    const pdf = await input.browser.quickAction(
      "pdf",
      clinicProofPdfRequest({ url: `${input.origin}/r/print#${token}` }),
    );
    if (!pdf.ok) throw new Error(`Browser Run answered ${pdf.status}`);
    return new Uint8Array(await pdf.arrayBuffer());
  };
}

/** Gold recipe port, PR 7a: the pages Browser Run prints for a gold recipe
 * ("emas") report, one per document. Each sends its print code together
 * with the document it draws, and the code opens only that document
 * (`dokumenKodeCetak`). */
export const EMAS_PRINT_PATH: Record<DokumenEmas, string> = {
  laporan: "/r/print/laporan",
  lampiran: "/r/print/lampiran",
};

/** Browser Run's footer on every page of a gold recipe appendix. */
export const LAMPIRAN_PDF_FOOTER = CLINIC_PDF_FOOTER.replace(
  "Laporan Nuave",
  "Lampiran laporan Nuave",
);

/** A gold recipe document's print: the clinic report's portrait A4
 * (`clinicPdfRequest`), with the appendix's own footer on the appendix. */
export function emasPdfRequest(input: { url: string; dokumen: DokumenEmas }) {
  const request = clinicPdfRequest({ url: input.url });
  return input.dokumen === "lampiran"
    ? {
        ...request,
        pdfOptions: {
          ...request.pdfOptions,
          footerTemplate: LAMPIRAN_PDF_FOOTER,
        },
      }
    : request;
}

/** The proof print's request for a gold recipe document: the recipient's
 * plus bookmarks from the headings, which the proof reads
 * (`masalahPdf`). */
export function emasProofPdfRequest(input: {
  url: string;
  dokumen: DokumenEmas;
}) {
  const request = emasPdfRequest(input);
  return {
    ...request,
    pdfOptions: { ...request.pdfOptions, tagged: true, outline: true },
  };
}

/**
 * Gold recipe port, PR 7a: the proof printer of the review card for a gold
 * recipe report. Browser Run prints one document's own page with a print
 * code made for exactly that order, version and document
 * (`tandaiKodeCetak`), and the bytes come back to be opened.
 */
export function browserPencetakEmas(input: {
  db: SpendDb;
  browser: PdfBrowser;
  origin: string;
  now: () => Date;
  hash: (value: string) => Promise<string>;
}): PencetakEmas {
  return async ({ orderId, versi, dokumen }) => {
    const now = input.now();
    const token = await issuePrintToken(input.db, {
      orderId,
      now,
      hash: input.hash,
    });
    await tandaiKodeCetak(input.db, {
      orderId,
      tokenHash: await input.hash(token),
      tanda: { versi, dokumen, guna: "bukti" },
      now,
    });
    const pdf = await input.browser.quickAction(
      "pdf",
      emasProofPdfRequest({
        url: `${input.origin}${EMAS_PRINT_PATH[dokumen]}#${token}`,
        dokumen,
      }),
    );
    if (!pdf.ok) throw new Error(`Browser Run answered ${pdf.status}`);
    return new Uint8Array(await pdf.arrayBuffer());
  };
}
