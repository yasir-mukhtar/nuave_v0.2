import { NextResponse } from "next/server";
import { enforceAuditCallerRateLimit } from "@/lib/audit/rate-limit";
import { sha256Hex } from "@/lib/orders/config";
import { orderRuntime } from "@/lib/orders/http";
import {
  EMAS_PRINT_PATH,
  clinicName,
  clinicPdfRequest,
  countPdf,
  designedPdfRequest,
  emasPdfRequest,
  isReadyTimeout,
  issuePrintToken,
  pdfBrowser,
  pdfContentDisposition,
  printOrigin,
  releasedClinicPdf,
} from "@/lib/orders/report-pdf";
import { tandaiKodeCetak } from "@/lib/clinic-report/emas/bukti-pdf";
import {
  KIND_LAPORAN_V2,
  dokumenEmas,
  type DokumenEmas,
} from "@/lib/clinic-report/emas/dokumen";
import { dokumenRilis } from "@/lib/clinic-report/emas/versi";
import { parseClinicIntake } from "@/lib/clinic-report/intake";
import { reportForLink } from "@/lib/orders/store";
import {
  PRIVATE_HEADERS,
  SECRET_PATTERN,
  neutral,
  unavailable,
} from "@/lib/orders/report-route";
import { reportPdfPages, type PageListInput } from "@/lib/report-pdf/page-list";

export const runtime = "nodejs";

function answer(status: number, code: string, error: string) {
  return NextResponse.json(
    { error, code },
    { status, headers: PRIVATE_HEADERS },
  );
}

/** The report's business name, for the footer and the file name. */
function businessName(intakeJson: string): string {
  try {
    const name = (
      JSON.parse(intakeJson) as { context?: { identity?: { name?: unknown } } }
    ).context?.identity?.name;
    return typeof name === "string" ? name.trim() : "";
  } catch {
    return "";
  }
}

/** One line per PDF, numbers and codes only: never the secret, the print
 * code, the address or any report data. */
function logPdf(status: string, extra: Record<string, number> = {}) {
  const line = JSON.stringify({ event: "report_pdf", status, ...extra });
  if (status === "ok") console.info(line);
  else console.warn(line);
}

/**
 * Spec 021 Part P: "Download PDF". The page POSTs the link secret (as for the
 * report data); the server makes a single-use print code, Browser Run opens
 * `/r/print#<code>` and prints it, and the PDF comes back as a download.
 * Nothing is stored (P-04). Without Browser Run (local development, offline
 * tests) or for a report saved before Spec 018, the answer is
 * `pdf_unavailable` and the page uses the browser's print (P-05).
 *
 * Gold recipe port, PR 7a: a released gold recipe ("emas") report has two
 * PDFs under the one link, the report and its appendix (`doc`). Each is
 * printed with its own print code, made for that order, version and
 * document (`emasPdf`).
 */
export async function POST(request: Request) {
  const rateLimited = await enforceAuditCallerRateLimit(
    request,
    (bindings) => bindings.reportPdfCaller,
  );
  if (rateLimited) {
    for (const [key, value] of Object.entries(PRIVATE_HEADERS)) {
      rateLimited.headers.set(key, value);
    }
    return rateLimited;
  }

  const body = (await request.json().catch(() => null)) as {
    secret?: unknown;
    doc?: unknown;
  } | null;
  const secret = body?.secret;
  if (typeof secret !== "string" || !SECRET_PATTERN.test(secret)) {
    return neutral();
  }
  // The document asked for (a gold recipe report only).
  const doc = dokumenEmas(body?.doc);
  if (body?.doc !== undefined && !doc) return neutral();
  const server = orderRuntime();
  if (!server) return unavailable();
  const now = new Date();

  let saved: Awaited<ReturnType<typeof reportForLink>>;
  try {
    saved = await reportForLink(server.db, {
      linkHash: await sha256Hex(secret),
      environment: server.environment,
      now,
    });
  } catch {
    return unavailable();
  }
  if (!saved) return neutral();
  let twoSource = false;
  let report: unknown;
  try {
    report = JSON.parse(saved.report_json);
    twoSource = Boolean((report as { two_source?: unknown }).two_source);
  } catch {
    return neutral();
  }
  // Gold recipe port, PR 7a: a released gold recipe pair has its own print
  // path. Any other report has no documents.
  if (
    doc ||
    (report as { kind?: unknown } | null)?.kind === KIND_LAPORAN_V2 ||
    parseClinicIntake(saved.intake_json)?.recipe === "emas"
  )
    return emasPdf(request, server, saved, doc ?? "laporan", now);
  // Spec 032 R-15: a `fakta` clinic report that Kirim released prints too,
  // in its own portrait layout. Every other clinic report keeps no PDF.
  const clinic =
    !twoSource &&
    releasedClinicPdf({
      report,
      intakeJson: saved.intake_json,
      releaseVersion: saved.release_version,
    });
  // Reports saved before Spec 018, and deployments without Browser Run,
  // keep the browser's print. Checked after the secret, so a wrong secret
  // gets the same answer everywhere.
  const browser = pdfBrowser();
  if ((!twoSource && !clinic) || !browser) {
    return answer(501, "pdf_unavailable", "PDF dibuat lewat cetak browser.");
  }
  const origin = printOrigin(request, server.environment);
  if (!origin) return unavailable();
  // Made before Browser Run is asked, so a name the header cannot carry
  // never costs browser time.
  const name = clinic
    ? clinicName(saved.intake_json)
    : businessName(saved.intake_json);
  const disposition = pdfContentDisposition(name);
  // Spec 024 F-07: texts over their page budget, from the same page list
  // the designed print uses. A count only; left out when the saved report
  // cannot be read as a page list.
  const counts: Record<string, number> = {};
  if (!clinic) {
    try {
      counts.long_texts = reportPdfPages(report as PageListInput).longTexts;
    } catch {
      // An incomplete saved report: no count.
    }
  }

  let token: string;
  try {
    if (!(await countPdf(server.db, { orderId: saved.order_id, now }))) {
      logPdf("daily_limit", counts);
      return answer(
        429,
        "pdf_daily_limit",
        "Batas unduhan PDF hari ini sudah tercapai. Coba lagi besok.",
      );
    }
    token = await issuePrintToken(server.db, {
      orderId: saved.order_id,
      now,
      hash: sha256Hex,
    });
  } catch {
    return unavailable();
  }

  let pdf: Response;
  try {
    const url = `${origin}/r/print#${token}`;
    // Spec 024 L-07: every two-source report prints the designed 16:9
    // pages (the F-03 request; the page draws its own header and footer).
    // Spec 032: a released clinic report prints portrait A4.
    pdf = await browser.quickAction(
      "pdf",
      clinic ? clinicPdfRequest({ url }) : designedPdfRequest({ url }),
    );
  } catch {
    logPdf("browser_error", counts);
    return answer(502, "pdf_failed", "PDF belum bisa dibuat. Coba lagi.");
  }
  // Browser time for this PDF, from Browser Run's own header.
  const used = pdf.headers.get("X-Browser-Ms-Used");
  const timing: Record<string, number> =
    used !== null && Number.isFinite(Number(used))
      ? { browser_ms: Number(used) }
      : {};
  if (!pdf.ok) {
    // F-07: read only to tell a ready timeout apart; never logged.
    const body = await pdf.text().catch(() => "");
    logPdf(
      isReadyTimeout(pdf.status, body) ? "ready_timeout" : "browser_failed",
      {
        http: pdf.status,
        ...timing,
        ...counts,
      },
    );
    return answer(502, "pdf_failed", "PDF belum bisa dibuat. Coba lagi.");
  }
  logPdf("ok", { ...timing, ...counts });
  return new Response(pdf.body, {
    headers: {
      ...PRIVATE_HEADERS,
      "Content-Type": "application/pdf",
      "Content-Disposition": disposition,
    },
  });
}

/**
 * Gold recipe port, PR 7a: the PDF of one document of a released gold
 * recipe pair. The pair is read first and must be whole (`dokumenRilis`:
 * the stored recipe, the released version reckoned again, the appendix of
 * that version); anything else gets the neutral answer. The print code is
 * marked for the order, the released version and this document, so it
 * opens nothing else.
 */
async function emasPdf(
  request: Request,
  server: NonNullable<ReturnType<typeof orderRuntime>>,
  saved: NonNullable<Awaited<ReturnType<typeof reportForLink>>>,
  dokumen: DokumenEmas,
  now: Date,
) {
  let versi: string;
  try {
    const terbaca = await dokumenRilis(server.db, {
      orderId: saved.order_id,
      row: {
        report_json: saved.report_json,
        intake_json: saved.intake_json,
        release_version: saved.release_version,
      },
      dokumen,
    });
    if (!terbaca) return neutral();
    versi = terbaca.version;
  } catch {
    return unavailable();
  }
  const browser = pdfBrowser();
  if (!browser)
    return answer(501, "pdf_unavailable", "PDF dibuat lewat cetak browser.");
  const origin = printOrigin(request, server.environment);
  if (!origin) return unavailable();
  const disposition = pdfContentDisposition(
    clinicName(saved.intake_json),
    dokumen === "lampiran" ? "Lampiran-Nuave" : "Laporan-Nuave",
  );
  let token: string;
  try {
    if (!(await countPdf(server.db, { orderId: saved.order_id, now }))) {
      logPdf("daily_limit");
      return answer(
        429,
        "pdf_daily_limit",
        "Batas unduhan PDF hari ini sudah tercapai. Coba lagi besok.",
      );
    }
    token = await issuePrintToken(server.db, {
      orderId: saved.order_id,
      now,
      hash: sha256Hex,
    });
    await tandaiKodeCetak(server.db, {
      orderId: saved.order_id,
      tokenHash: await sha256Hex(token),
      tanda: { versi, dokumen, guna: "rilis" },
      now,
    });
  } catch {
    return unavailable();
  }
  let pdf: Response;
  try {
    pdf = await browser.quickAction(
      "pdf",
      emasPdfRequest({
        url: `${origin}${EMAS_PRINT_PATH[dokumen]}#${token}`,
        dokumen,
      }),
    );
  } catch {
    logPdf("browser_error");
    return answer(502, "pdf_failed", "PDF belum bisa dibuat. Coba lagi.");
  }
  const used = pdf.headers.get("X-Browser-Ms-Used");
  const timing: Record<string, number> =
    used !== null && Number.isFinite(Number(used))
      ? { browser_ms: Number(used) }
      : {};
  if (!pdf.ok) {
    const text = await pdf.text().catch(() => "");
    logPdf(
      isReadyTimeout(pdf.status, text) ? "ready_timeout" : "browser_failed",
      { http: pdf.status, ...timing },
    );
    return answer(502, "pdf_failed", "PDF belum bisa dibuat. Coba lagi.");
  }
  logPdf("ok", timing);
  return new Response(pdf.body, {
    headers: {
      ...PRIVATE_HEADERS,
      "Content-Type": "application/pdf",
      "Content-Disposition": disposition,
    },
  });
}
