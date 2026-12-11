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
  readClinicRecipe,
  readIntakeAnswers,
} from "@/lib/clinic-report/intake";
import {
  emailOnAllowlist,
  faktaAc07Open,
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
import {
  copyClinicRecords,
  copyRawDataRecords,
  RECIPE_TEST_DEADLINE_MS,
  recipeTestLimitUsd,
  resumeSource,
  storedOrderSource,
} from "@/lib/clinic-report/resume";
import { putRecord } from "@/lib/clinic-report/records";

export const runtime = "nodejs";

/** The answer to a new E5 order (PR 5, 11 December 2026). */
const E5_CLOSED_MESSAGE =
  "Resep E5 tidak lagi menerima pesanan baru. Pilih jenis laporan lain.";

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

  // Spec 031: "e5". Spec 032: "fakta"; it runs the E5 data steps, then its
  // own report half (PR E5b), and waits for the founder instead of failing
  // or sending.
  const recipeName = readClinicRecipe(record.recipe);
  const recipe = recipeName !== undefined;
  // Spec 031 testing: carry on an E5 test order that stopped part way.
  const resumeNumber =
    recipeName === "e5" && typeof record.resume_order === "string"
      ? record.resume_order.trim()
      : "";
  const from = resumeNumber
    ? await resumeSource(server.db, {
        orderNumber: resumeNumber,
        email,
        mode: server.mode,
      }).catch(() => null)
    : null;
  if (resumeNumber && !from) return orderUnavailableResponse();
  // PR 5 of the gold recipe port (Yasir, 11 December 2026): E5 takes no new
  // orders. An E5 order already running, or a stopped one carried on with
  // `resume_order` above, keeps going with E5's frozen texts
  // (`recipe-texts-e5.ts`). The test code was checked above, so this clear
  // answer reaches only the founder.
  if (recipeName === "e5" && !from)
    return NextResponse.json(
      { error: E5_CLOSED_MESSAGE, code: "RECIPE_CLOSED" },
      { status: 400 },
    );
  // Spec 032 R-13: a fakta test order run from a stored test order's data,
  // as a new chain with its own test limit. Asked with any other recipe,
  // it is refused rather than ignored: ignoring it would start a full paid
  // order the founder did not ask for (Fable, PR #259).
  if (
    recipeName !== "fakta" &&
    typeof record.from_order === "string" &&
    record.from_order.trim()
  )
    return orderUnavailableResponse();
  const storedNumber =
    recipeName === "fakta" && typeof record.from_order === "string"
      ? record.from_order.trim()
      : "";
  // Spec 032 PR E5b: in live mode a fakta order makes paid model calls
  // through the fakta report half. Until AC-06 passes it starts only for
  // the AC-07 test: from a stored order's data (no data call), with the
  // founder's switch on (`faktaAc07Open`). Anything else is refused, never
  // turned into another order.
  if (
    recipeName === "fakta" &&
    server.mode === "live" &&
    (!storedNumber || !faktaAc07Open())
  )
    return orderUnavailableResponse();
  const stored = storedNumber
    ? await storedOrderSource(server.db, {
        orderNumber: storedNumber,
        email,
        mode: server.mode,
      }).catch(() => null)
    : null;
  if (storedNumber && !stored) return orderUnavailableResponse();
  const kept = from?.intake ?? stored?.intake ?? null;

  let limitUsd: number;
  let dailyLimitUsd: number;
  try {
    limitUsd = orderSpendLimitUsd();
    dailyLimitUsd = dailySpendLimitUsd();
  } catch {
    return orderUnavailableResponse();
  }
  // Yasir, 2026-12-05: a recipe test order has a loose limit (counting what
  // a carried-on order already spent) and a longer deadline. Spec 032 R-10:
  // an order run from a stored one is a new chain with its own limit.
  if (recipe)
    limitUsd = recipeTestLimitUsd({
      dailyLimitUsd,
      carriedOnSpentUsd: from?.spentUsd,
    });

  try {
    const now = new Date();
    const { result, orderId } = await createOrder(server.db, {
      email,
      businessName: kept ? kept.name : name,
      website: kept ? kept.website : source.normalizedUrl,
      mode: server.mode,
      environment: server.environment,
      paymentKind: "test",
      limitUsd,
      dailyLimitUsd,
      now,
    });
    if (result !== "created" || !orderId) return orderUnavailableResponse();
    // Copied before the order starts, so the runner finds the data there.
    if (from) await copyClinicRecords(server.db, from.id, orderId);
    if (stored) {
      await copyRawDataRecords(server.db, stored.id, orderId);
      await putRecord(server.db, {
        orderId,
        kind: "source-order",
        body: {
          order_number: stored.orderNumber,
          started_at: stored.startedAt,
        },
        now,
      });
    }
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
      // A carried-on order keeps the old order's intake exactly.
      intakeJson: from
        ? JSON.stringify(from.intake)
        : stored
          ? // The stored order's clinic, area and answers, as a fakta order.
            JSON.stringify({ ...stored.intake, recipe: "fakta" })
          : clinicIntakeJson({
              name,
              website: source.normalizedUrl,
              area,
              // Spec 031: the customer's answers (ISIAN A). Spec 032: the
              // test page can ask for the fakta recipe (new E5 orders are
              // refused above).
              ...(recipeName ? { recipe: recipeName } : {}),
              ...(answers ? { answers } : {}),
            }),
      businessName: kept ? kept.name : name,
      promptIds: [],
      now,
      deadlineMs: recipe ? RECIPE_TEST_DEADLINE_MS : CLINIC_ORDER_DEADLINE_MS,
    });
    if (!started) return orderUnavailableResponse();
    return NextResponse.json({ order_id: orderId, state: "running" });
  } catch {
    return orderUnavailableResponse();
  }
}
