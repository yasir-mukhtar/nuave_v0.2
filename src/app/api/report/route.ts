import { NextResponse } from "next/server";
import { enforceAuditCallerRateLimit } from "@/lib/audit/rate-limit";
import { sha256Hex } from "@/lib/orders/config";
import { orderRuntime } from "@/lib/orders/http";
import {
  PRINT_TOKEN_PATTERN,
  releasedClinicPdf,
  spendPrintToken,
} from "@/lib/orders/report-pdf";
import {
  PRIVATE_HEADERS,
  SECRET_PATTERN,
  neutral,
  unavailable,
} from "@/lib/orders/report-route";
import { reportForLink, reportForOrder } from "@/lib/orders/store";
import { dokumenKodeCetak } from "@/lib/clinic-report/emas/bukti-pdf";
import { KIND_LAPORAN_V2, dokumenEmas } from "@/lib/clinic-report/emas/dokumen";
import { dokumenRilis } from "@/lib/clinic-report/emas/versi";
import { parseClinicIntake } from "@/lib/clinic-report/intake";
import { proofReport } from "@/lib/clinic-report/proof-pdf";

export const runtime = "nodejs";

/**
 * Spec 016 R-26/R-27: the report page POSTs the link secret (from the URL
 * fragment, never in a URL the server sees) and gets the saved report. No login,
 * no provider call. The route is rate-limited per IP.
 *
 * Spec 021 P-02: Browser Run's print page sends a single-use print code
 * (`print_token`) instead; it is spent on this read, so it opens the report
 * once.
 *
 * Gold recipe port, PR 7a: a gold recipe ("emas") report is two documents
 * under one link, the report and its appendix. The appendix page, and both
 * of its print pages, name the document they draw (`doc`). Only a gold
 * recipe report has documents: with `doc`, nothing else is ever answered.
 * A gold recipe print code opens exactly the document of the version it
 * was made for (`dokumenKodeCetak`), and never falls through to a released
 * report; a print code sent without `doc` never opens a gold recipe report.
 */
export async function POST(request: Request) {
  const rateLimited = await enforceAuditCallerRateLimit(
    request,
    (bindings) => bindings.reportDataCaller,
  );
  if (rateLimited) {
    for (const [key, value] of Object.entries(PRIVATE_HEADERS)) {
      rateLimited.headers.set(key, value);
    }
    return rateLimited;
  }

  const body = (await request.json().catch(() => null)) as {
    secret?: unknown;
    print_token?: unknown;
    doc?: unknown;
  } | null;
  const secret = body?.secret;
  const printToken = body?.print_token;
  // The document asked for (gold recipe pages only). A `doc` that names no
  // document is refused like any wrong request.
  const doc = dokumenEmas(body?.doc);
  if (body?.doc !== undefined && !doc) return neutral();
  const bySecret = typeof secret === "string" && SECRET_PATTERN.test(secret);
  const byPrintToken =
    !bySecret &&
    typeof printToken === "string" &&
    PRINT_TOKEN_PATTERN.test(printToken);
  if (!bySecret && !byPrintToken) return neutral();
  const server = orderRuntime();
  if (!server) return unavailable();

  let saved: Awaited<ReturnType<typeof reportForLink>>;
  try {
    const now = new Date();
    if (bySecret) {
      saved = await reportForLink(server.db, {
        linkHash: await sha256Hex(secret),
        environment: server.environment,
        now,
      });
    } else {
      const tokenHash = await sha256Hex(printToken as string);
      const orderId = await spendPrintToken(server.db, { tokenHash, now });
      // A gold recipe print page: the document its code was made for, or
      // nothing. No other report is looked for.
      if (doc) {
        const opened = orderId
          ? await dokumenKodeCetak(server.db, {
              orderId,
              tokenHash,
              dokumen: doc,
              environment: server.environment,
              now,
            })
          : null;
        if (!opened) return neutral();
        return NextResponse.json(
          {
            report: opened.dokumen,
            context: null,
            prompts: [],
            originals: [],
            observations: [],
            synthetic: opened.synthetic,
          },
          { headers: PRIVATE_HEADERS },
        );
      }
      // Spec 032 R-08 (PR E2): a print code made to proof one version of a
      // `fakta` report before Kirim opens that saved version, unreleased.
      const proof = orderId
        ? await proofReport(server.db, {
            orderId,
            tokenHash,
            environment: server.environment,
          })
        : null;
      if (proof)
        return NextResponse.json(
          {
            report: proof.report,
            context: null,
            prompts: [],
            originals: [],
            observations: [],
            synthetic: proof.mode === "synthetic",
          },
          { headers: PRIVATE_HEADERS },
        );
      saved = orderId
        ? await reportForOrder(server.db, {
            orderId,
            environment: server.environment,
            now,
          })
        : null;
    }
  } catch {
    return unavailable();
  }
  if (!saved) return neutral();

  try {
    const intake = JSON.parse(saved.intake_json) as {
      context: unknown;
      prompts: unknown;
      originals?: unknown;
    };
    const report = JSON.parse(saved.report_json) as unknown;
    // Gold recipe port, PR 7a: a released gold recipe pair. It is read
    // only with the link secret, and only whole: the report and the
    // appendix must be the ones the released version was reckoned with
    // (`dokumenRilis`). Any other report has no documents.
    const emas =
      (report as { kind?: unknown } | null)?.kind === KIND_LAPORAN_V2 ||
      parseClinicIntake(saved.intake_json)?.recipe === "emas";
    if (emas || doc) {
      let dokumen: Awaited<ReturnType<typeof dokumenRilis>> = null;
      if (emas && bySecret) {
        try {
          dokumen = await dokumenRilis(server.db, {
            orderId: saved.order_id,
            row: {
              report_json: saved.report_json,
              intake_json: saved.intake_json,
              release_version: saved.release_version,
            },
            dokumen: doc ?? "laporan",
          });
        } catch {
          return unavailable();
        }
      }
      if (!dokumen) return neutral();
      return NextResponse.json(
        {
          report: dokumen,
          context: null,
          prompts: [],
          originals: [],
          observations: [],
          synthetic: saved.mode === "synthetic",
          pdf: true,
        },
        { headers: PRIVATE_HEADERS },
      );
    }
    return NextResponse.json(
      {
        report,
        context: intake.context,
        prompts: intake.prompts,
        originals: intake.originals ?? [],
        observations: saved.observations.map((item) => JSON.parse(item)),
        synthetic: saved.mode === "synthetic",
        // Spec 026 C-02, C-03: a corrected report carries its notice; a
        // report never corrected is answered exactly as before.
        ...(saved.correction ? { correction: saved.correction } : {}),
        // Spec 032 R-15: a released `fakta` clinic report offers its PDF;
        // every other report is answered exactly as before.
        ...(releasedClinicPdf({
          report,
          intakeJson: saved.intake_json,
          releaseVersion: saved.release_version,
        })
          ? { pdf: true }
          : {}),
      },
      { headers: PRIVATE_HEADERS },
    );
  } catch {
    return neutral();
  }
}
