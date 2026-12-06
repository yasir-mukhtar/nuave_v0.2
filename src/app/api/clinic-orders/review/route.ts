import { NextResponse } from "next/server";
import { enforceAuditCallerRateLimit } from "@/lib/audit/rate-limit";
import {
  closeFromQueue,
  resumeFromQueue,
  reviewCard,
  sendToWorkshop,
  type ReviewCard,
} from "@/lib/clinic-report/release";
import { RECIPE_TEST_DEADLINE_MS } from "@/lib/clinic-report/resume";
import { testPassCodeMatches } from "@/lib/orders/config";
import {
  orderModeIsExplicit,
  orderRuntime,
  orderUnavailableResponse,
} from "@/lib/orders/http";
import { dailySpendLimitUsd } from "@/lib/spending/provider-spend";
import { usdToUnits } from "@/lib/spending/spend-ledger";

export const runtime = "nodejs";

const ACTIONS = ["view", "lanjutkan", "bengkel", "tutup"] as const;
type Action = (typeof ACTIONS)[number];

/** What the card shows: everything but the internal order ID. */
function cardBody(card: ReviewCard) {
  const { orderId: _internal, ...shown } = card;
  void _internal;
  return shown;
}

/**
 * Spec 032 R-09, R-14: the founder's review card for a `fakta` test order,
 * and its three decisions (Lanjutkan, Ke bengkel, Tutup). Guarded like the
 * test entry (/api/clinic-orders): the caller rate limit, an explicit mode,
 * then the test pass code in the request body. Every refusal, a wrong code
 * and an unknown order alike, gets the same neutral answer, so nothing about
 * an order can be learned without the code.
 */
export async function POST(request: Request) {
  const rateLimited = await enforceAuditCallerRateLimit(
    request,
    (bindings) => bindings.orderCreateCaller,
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
    const card = await reviewCard(server.db, scope);
    if (!card) return orderUnavailableResponse();
    const now = new Date();
    let result: string = "shown";
    if (action === "lanjutkan") {
      result = await resumeFromQueue(server.db, {
        orderId: card.orderId,
        now,
        dailyLimitUnits: usdToUnits(dailySpendLimitUsd()),
        deadlineMs: RECIPE_TEST_DEADLINE_MS,
      });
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
    const after = action === "view" ? card : await reviewCard(server.db, scope);
    if (!after) return orderUnavailableResponse();
    return NextResponse.json(
      { result, card: cardBody(after) },
      { headers: { "cache-control": "no-store" } },
    );
  } catch {
    return orderUnavailableResponse();
  }
}
