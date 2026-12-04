import { NextResponse } from "next/server";
import {
  auditLiveCredentialsResponse,
  auditSwitchResponse,
} from "@/lib/audit/deployment-gate";
import { enforceAuditCallerRateLimit } from "@/lib/audit/rate-limit";
import { isSensitiveIntakeText } from "@/lib/audit/sensitive-intake";
import {
  INVALID_SOURCE_INPUT_MESSAGE,
  parseSourceInput,
} from "@/lib/audit/source-input";
import { clinicArea } from "@/lib/clinic-report/areas";
import {
  clinicIntakeJson,
  readIntakeAnswers,
} from "@/lib/clinic-report/intake";
import {
  emailOnAllowlist,
  orderSpendLimitUsd,
  parseOrderEmail,
  paymentSettingsReady,
  resendSettings,
  testPassCodeMatches,
} from "@/lib/orders/config";
import {
  orderModeIsExplicit,
  orderRuntime,
  orderUnavailableResponse,
} from "@/lib/orders/http";
import {
  approveOrder,
  CLINIC_ORDER_DEADLINE_MS,
  createOrder,
} from "@/lib/orders/store";
import { dailySpendLimitUsd } from "@/lib/spending/provider-spend";

export const runtime = "nodejs";

/**
 * Spec 029 R-01: a test order for the new clinic report. Only the founder's
 * test pass may make one, with an email on the founder's list (live), the
 * same as the test pass of the current flow (Spec 017 R-20). The order is
 * made and started in one request: there is no payment and no question
 * approval (both deferred, 2026-11-28). Every refusal gets the same neutral
 * answer, and the code is never logged or echoed.
 */
export async function POST(request: Request) {
  const switchedOff = auditSwitchResponse();
  if (switchedOff) return switchedOff;
  const rateLimited = await enforceAuditCallerRateLimit(
    request,
    (bindings) => bindings.orderCreateCaller,
  );
  if (rateLimited) return orderUnavailableResponse();
  if (!orderModeIsExplicit()) return orderUnavailableResponse();
  const credentialsError = auditLiveCredentialsResponse("order");
  if (credentialsError) return credentialsError;

  const body = (await request.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  const record =
    body && typeof body === "object" && !Array.isArray(body) ? body : {};
  const email = parseOrderEmail(record.email);
  if (!email) {
    return NextResponse.json(
      {
        error: "Masukkan satu alamat email yang valid.",
        code: "INVALID_EMAIL",
      },
      { status: 400 },
    );
  }
  const source = parseSourceInput(
    typeof record.website === "string" ? record.website : "",
  );
  const name = typeof record.name === "string" ? record.name.trim() : "";
  const area = clinicArea(record.area);
  if (
    !source ||
    !area ||
    !name ||
    name.length > 160 ||
    isSensitiveIntakeText(name)
  ) {
    return NextResponse.json(
      { error: INVALID_SOURCE_INPUT_MESSAGE, code: "INVALID_REQUEST" },
      { status: 400 },
    );
  }

  const server = orderRuntime();
  if (!server) return orderUnavailableResponse();
  if (server.mode === "live" && !resendSettings())
    return orderUnavailableResponse();
  if (server.mode === "live" && !emailOnAllowlist(email))
    return orderUnavailableResponse();
  if (
    !(await testPassCodeMatches(record.test_pass_code)) ||
    !paymentSettingsReady(server.mode)
  )
    return orderUnavailableResponse();

  let limitUsd: number;
  let dailyLimitUsd: number;
  try {
    limitUsd = orderSpendLimitUsd();
    dailyLimitUsd = dailySpendLimitUsd();
  } catch {
    return orderUnavailableResponse();
  }

  try {
    const now = new Date();
    const { result, orderId } = await createOrder(server.db, {
      email,
      businessName: name,
      website: source.normalizedUrl,
      mode: server.mode,
      environment: server.environment,
      paymentKind: "test",
      limitUsd,
      dailyLimitUsd,
      now,
    });
    if (result !== "created" || !orderId) return orderUnavailableResponse();
    // ISIAN: a note that looks like personal or medical data is dropped.
    const read = readIntakeAnswers(record.answers);
    const answers =
      read?.decision?.note && isSensitiveIntakeText(read.decision.note)
        ? { ...read, decision: { choice: read.decision.choice } }
        : read;
    const started = await approveOrder(server.db, {
      orderId,
      environment: server.environment,
      mode: server.mode,
      intakeJson: clinicIntakeJson({
        name,
        website: source.normalizedUrl,
        area,
        // Spec 031: the test page can ask for the E5 recipe, with the
        // customer's answers (ISIAN A).
        ...(record.recipe === "e5" ? { recipe: "e5" as const } : {}),
        ...(answers ? { answers } : {}),
      }),
      businessName: name,
      promptIds: [],
      now,
      deadlineMs: CLINIC_ORDER_DEADLINE_MS,
    });
    if (!started) return orderUnavailableResponse();
    return NextResponse.json({ order_id: orderId, state: "running" });
  } catch {
    return orderUnavailableResponse();
  }
}
