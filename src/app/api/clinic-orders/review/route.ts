import { NextResponse } from "next/server";
import { enforceAuditCallerRateLimit } from "@/lib/audit/rate-limit";
import {
  approveBuildFromQueue,
  closeFromQueue,
  EMAS_BELUM_KIRIM,
  recordCardOpened,
  recordDecision,
  releaseVersion,
  resumeFromQueue,
  reviewCard,
  sendToWorkshop,
  type ReviewCard,
  type ReviewDecision,
} from "@/lib/clinic-report/release";
import { setujuiCalon } from "@/lib/clinic-report/fakta-report";
import { parseClinicIntake } from "@/lib/clinic-report/intake";
import { proofPrint } from "@/lib/clinic-report/proof-pdf";
import { buildIdUntuk } from "@/lib/orders/build-id";
import { getOrder } from "@/lib/orders/store";
import { RECIPE_TEST_DEADLINE_MS } from "@/lib/clinic-report/resume";
import {
  founderReportCopy,
  resendSettings,
  sha256Hex,
  siteOrigin,
  testPassCodeMatches,
} from "@/lib/orders/config";
import {
  orderModeIsExplicit,
  orderRuntime,
  orderUnavailableResponse,
} from "@/lib/orders/http";
import {
  fakeMailSender,
  resendMailSender,
  type MailSender,
} from "@/lib/orders/mail";
import {
  browserProofPrinter,
  pdfBrowser,
  printOrigin,
} from "@/lib/orders/report-pdf";
import { sendReleasedClinicReport } from "@/lib/orders/runner";
import type { OrderMode } from "@/lib/orders/store";
import { dailySpendLimitUsd } from "@/lib/spending/provider-spend";
import { usdToUnits } from "@/lib/spending/spend-ledger";

export const runtime = "nodejs";

const ACTIONS = [
  "view",
  "kirim",
  "lanjutkan",
  "bengkel",
  "tutup",
  "cetak",
  "setujui",
  "setujui_build",
] as const;
type Action = (typeof ACTIONS)[number];

/** What the card shows: everything but the internal order ID. */
function cardBody(card: ReviewCard) {
  const { orderId: _internal, ...shown } = card;
  void _internal;
  return shown;
}

/** The sender the cron uses in this mode: Resend in live mode (null when it
 * is not set up), the fake sender in synthetic mode. */
function modeSender(mode: OrderMode): MailSender | null {
  if (mode !== "live") return fakeMailSender();
  const resend = resendSettings();
  return resend ? resendMailSender(resend) : null;
}

/** The version on the card passed R-08 and waits to be sent, but its PDF
 * was not printed and opened yet. */
function needsProof(card: ReviewCard, retry: boolean): boolean {
  return (
    card.releaseStatus === "awaiting" &&
    card.reason === "report_done" &&
    !card.released &&
    card.version !== null &&
    card.checks?.passed === true &&
    (retry ? card.pdf?.ok !== true : card.pdf === null)
  );
}

/** The decisions that changed something, for R-09's decision time. */
const DECIDED: Record<string, ReviewDecision> = {
  sent: "kirim",
  send_pending: "kirim",
  resumed: "lanjutkan",
  bengkel: "bengkel",
  closed: "tutup",
  build_approved: "setujui_build",
};

/** Gold recipe port, PR 6b-2: the actions that prepare a PDF, release a
 * version, publish a link or email the customer (Kirim, Cetak ulang PDF,
 * and Setujui, which assembles a fakta report again). None exists for a
 * gold recipe ("emas") order yet. */
const RELEASE_ACTIONS: readonly Action[] = ["kirim", "cetak", "setujui"];

/**
 * Spec 032 R-09, R-14, R-15: the founder's review card for a `fakta` test
 * order (since PR 6b-2 of the gold recipe port, also a gold recipe "emas"
 * test order), and its decisions (Kirim, Lanjutkan, Ke bengkel, Tutup). A
 * gold recipe order's report cannot be sent yet: every release action is
 * refused for it before any PDF is prepared (`EMAS_BELUM_KIRIM`). Guarded
 * like the test entry (/api/clinic-orders): a caller rate limit of its own,
 * an explicit mode, then the test pass code in the request body. Every
 * refusal, a wrong code and an unknown order alike, gets the same neutral
 * answer, so nothing about an order can be learned without the code.
 */
export async function POST(request: Request) {
  const rateLimited = await enforceAuditCallerRateLimit(
    request,
    (bindings) => bindings.reviewCaller,
  );
  if (rateLimited) return orderUnavailableResponse();
  if (!orderModeIsExplicit()) return orderUnavailableResponse();

  const body = (await request.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  const record =
    body && typeof body === "object" && !Array.isArray(body) ? body : {};
  if (!(await testPassCodeMatches(record.test_pass_code)))
    return orderUnavailableResponse();
  const server = orderRuntime();
  if (!server) return orderUnavailableResponse();
  const action = (ACTIONS as readonly unknown[]).includes(record.action)
    ? (record.action as Action)
    : null;
  const orderNumber =
    typeof record.order_number === "string" ? record.order_number : "";
  if (!action || !orderNumber) return orderUnavailableResponse();

  try {
    const scope = {
      orderNumber,
      environment: server.environment,
      mode: server.mode,
    };
    let card = await reviewCard(server.db, scope);
    if (!card) return orderUnavailableResponse();
    const now = new Date();
    // Gold recipe port, PR 6b-2: by the stored recipe, before anything
    // else. For a gold recipe order no PDF is printed on any action, and
    // a release action is refused with its named reason.
    const emas = card.recipe === "emas";
    const refused = emas && RELEASE_ACTIONS.includes(action);
    // Spec 032 R-08 (PR E2): before Kirim is available, the PDF of the
    // version on the card is printed and opened, once per version.
    let pdfNote: "print_unavailable" | "print_failed" | null = null;
    // "cetak" (Cetak ulang PDF) prints a version whose PDF failed again.
    const retry = action === "cetak";
    if (
      !emas &&
      (action === "view" || action === "kirim" || retry) &&
      needsProof(card, retry)
    ) {
      const browser = pdfBrowser();
      const origin = printOrigin(request, server.environment);
      if (!browser || !origin) pdfNote = "print_unavailable";
      else {
        const proof = await proofPrint(
          server.db,
          browserProofPrinter({
            db: server.db,
            browser,
            origin,
            now: () => new Date(),
            hash: sha256Hex,
          }),
          { orderId: card.orderId, version: card.version!, now, retry },
        );
        if ("error" in proof) pdfNote = "print_failed";
        card = (await reviewCard(server.db, scope)) ?? card;
      }
    }
    let result: string = "shown";
    if (refused) {
      result = EMAS_BELUM_KIRIM;
    } else if (action === "view") {
      // R-09: the first opening of the card for this entry into the queue.
      if (card.releaseStatus === "awaiting" && card.since)
        await recordCardOpened(server.db, {
          orderId: card.orderId,
          since: card.since,
          now,
        }).catch(() => {});
    } else if (action === "kirim") {
      result = await kirim(server, card, record.version, now);
    } else if (action === "cetak") {
      result = card.pdf?.ok ? "printed" : "print_failed";
    } else if (card.released && action !== "tutup") {
      // A released version only goes out (Kirim again) or is closed.
      result = "released";
    } else if (action === "lanjutkan") {
      result = await resumeFromQueue(server.db, {
        orderId: card.orderId,
        now,
        dailyLimitUnits: usdToUnits(dailySpendLimitUsd()),
        deadlineMs: RECIPE_TEST_DEADLINE_MS,
      });
    } else if (action === "setujui_build") {
      // Gold recipe port, PR 6b-2: Yasir approves going on under the new
      // build. The request names the build and the wait the card showed;
      // a stale or repeated click approves nothing (`approveBuildFromQueue`).
      result = !emas
        ? "not_waiting"
        : await approveBuildFromQueue(server.db, {
            orderId: card.orderId,
            build: typeof record.build === "string" ? record.build : "",
            since: typeof record.since === "string" ? record.since : "",
            running: buildIdUntuk({
              mode: server.mode,
              environment: server.environment,
            }),
            now,
            deadlineMs: RECIPE_TEST_DEADLINE_MS,
          });
    } else if (action === "setujui") {
      // PR E4 round 2 (P3): Yasir approves a word-evidence candidate; the
      // report is assembled again as a new version.
      const order = await getOrder(server.db, card.orderId);
      const intake = order ? parseClinicIntake(order.intake_json) : null;
      const nomor = Number(record.nomor);
      result = card.released
        ? "released"
        : card.releaseStatus !== "awaiting"
          ? "not_waiting"
          : intake &&
              Number.isInteger(nomor) &&
              typeof record.version === "string"
            ? await setujuiCalon(
                { db: server.db, now: () => new Date() },
                {
                  orderId: card.orderId,
                  intake,
                  version: record.version,
                  currentVersion: card.version,
                  nomor,
                },
              )
            : "not_candidate";
    } else if (action === "bengkel") {
      result = (await sendToWorkshop(server.db, { orderId: card.orderId }))
        ? "bengkel"
        : "not_waiting";
    } else if (action === "tutup") {
      result = (await closeFromQueue(server.db, {
        orderId: card.orderId,
        now,
      }))
        ? "closed"
        : "not_waiting";
    }
    // R-09: when the decision was recorded, once per decision and entry.
    const decided = DECIDED[result];
    if (decided && card.since)
      await recordDecision(server.db, {
        orderId: card.orderId,
        since: card.since,
        decision: decided,
        now,
      }).catch(() => {});
    const after = action === "view" ? card : await reviewCard(server.db, scope);
    if (!after) return orderUnavailableResponse();
    return NextResponse.json(
      { result, card: { ...cardBody(after), pdfNote } },
      { headers: { "cache-control": "no-store" } },
    );
  } catch {
    return orderUnavailableResponse();
  }
}

/**
 * Kirim (R-15): only for an order waiting with a finished report that
 * passed the checks (`card.canSend`, or a version already released whose
 * email is not yet accepted), and only for the version the card showed.
 * The version is released once; the email then goes out with that
 * version's one link, and a repeat sends the same email again, which the
 * email service does not deliver twice.
 */
async function kirim(
  server: NonNullable<ReturnType<typeof orderRuntime>>,
  card: ReviewCard,
  version: unknown,
  now: Date,
): Promise<string> {
  if (!card.canSend && !card.released)
    return card.releaseStatus === "awaiting" ? "not_ready" : "not_waiting";
  if (typeof version !== "string" || version !== card.version)
    return "version_changed";
  const origin = siteOrigin();
  const sender = modeSender(server.mode);
  // Nothing is released while no email could be sent.
  if (!origin || !sender) return "send_unavailable";
  const released = await releaseVersion(server.db, {
    orderId: card.orderId,
    version,
    now,
  });
  if (
    released === "version_changed" ||
    released === "not_ready" ||
    released === EMAS_BELUM_KIRIM
  )
    return released;
  const sent = await sendReleasedClinicReport(
    {
      db: server.db,
      sender,
      siteOrigin: origin,
      now: () => new Date(),
      founderReportCopy: founderReportCopy(),
    },
    card.orderId,
  );
  return sent === "delivered"
    ? "sent"
    : sent === "email_pending"
      ? "send_pending"
      : "not_ready";
}
