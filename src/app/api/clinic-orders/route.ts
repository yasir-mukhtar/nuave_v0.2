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
import { buildIdUntuk } from "@/lib/orders/build-id";
import {
  emailOnAllowlist,
  faktaAc07Open,
  orderSpendLimitUsd,
  parseOrderEmail,
  paymentSettingsReady,
  resendSettings,
  resepEmasOpen,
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
import { endOrder } from "@/lib/spending/spend-ledger";
import { JENIS_EMAS, pasangBuild } from "@/lib/clinic-report/emas/percobaan";
import {
  copyClinicRecords,
  copyRawDataRecords,
  RECIPE_TEST_DEADLINE_MS,
  recipeTestLimitUsd,
  resumeSource,
  storedOrderSource,
} from "@/lib/clinic-report/resume";
import { getRecord, putRecord } from "@/lib/clinic-report/records";

export const runtime = "nodejs";

/** The answer to a new E5 order (PR 5, 11 December 2026). */
const E5_CLOSED_MESSAGE =
  "Resep E5 tidak lagi menerima pesanan baru. Pilih jenis laporan lain.";

/**
 * Gold recipe port, PR 6b-2: why a gold recipe ("emas") request is refused,
 * each with its own code. Every one of these is answered before any order
 * is made, so a refused request leaves no order row and no spending
 * reservation. They are said only to a caller with the test pass code
 * (review 292-N6): the code is checked first, and without it the request
 * gets the one neutral answer of every other test entry, whatever the
 * switch, the email list or the build say.
 */
const EMAS_REFUSALS = {
  /** The founder's switch `NUAVE_RESEP_EMAS` is not exactly "on". */
  EMAS_OFF: {
    status: 403,
    error: "Resep emas belum dibuka, jadi pesanan ini tidak dibuat.",
  },
  /** The email is not on the founder's list. */
  EMAS_EMAIL: {
    status: 403,
    error:
      "Email ini tidak ada di daftar izin, jadi pesanan resep emas tidak dibuat.",
  },
  /** This server has no build id to pin the order to. */
  EMAS_BUILD: {
    status: 503,
    error:
      "Server ini belum punya nomor versi mesin, jadi pesanan resep emas tidak dibuat.",
  },
  /** `from_order` or `resume_order` came with it: a gold recipe order is
   * always a new order with its own data. */
  EMAS_INPUT: {
    status: 400,
    error:
      "Pesanan resep emas selalu pesanan baru. Kosongkan nomor pesanan tersimpan atau pesanan yang dilanjutkan, lalu coba lagi.",
  },
} as const;

function emasRefused(code: keyof typeof EMAS_REFUSALS) {
  const { status, error } = EMAS_REFUSALS[code];
  return NextResponse.json({ error, code }, { status });
}

/** The answer to a `recipe` value that is not a recipe's name (292-N9). */
const RECIPE_UNKNOWN_MESSAGE =
  "Jenis laporan ini tidak dikenal, jadi pesanan tidak dibuat. Pilih jenis laporan dari daftar.";

/** A request field that was filled in (a non-empty string). */
const filled = (value: unknown) =>
  typeof value === "string" && value.trim() !== "";

/**
 * Spec 029 R-01: a test order for the new clinic report. Only the founder's
 * test pass may make one, with an email on the founder's list (live), the
 * same as the test pass of the current flow (Spec 017 R-20). The order is
 * made and started in one request: there is no payment and no question
 * approval (both deferred, 2026-11-28). Every refusal gets the same neutral
 * answer, and the code is never logged or echoed. A caller with the right
 * code gets a named answer in three cases: a gold recipe ("emas") request
 * (`EMAS_REFUSALS`), a recipe name that is not one (`RECIPE_UNKNOWN`), and a
 * new E5 order (`RECIPE_CLOSED`).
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
  // Spec 031: "e5". Spec 032: "fakta"; it runs the E5 data steps, then its
  // own report half (PR E5b), and waits for the founder instead of failing
  // or sending. Gold recipe port, PR 6b-2: "emas".
  const recipeName = readClinicRecipe(record.recipe);
  const emas = recipeName === "emas";
  // Review 292-N9: something is in the recipe field and it is not a recipe's
  // name ("EMAS", "Emas ", a number). It is refused below, never read as "no
  // recipe": that would make a plain clinic order, which emails its report
  // by itself. An absent, null or empty field is the plain order it always
  // was.
  const recipeUnknown =
    recipeName === undefined &&
    record.recipe !== undefined &&
    record.recipe !== null &&
    record.recipe !== "";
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
  // The test pass code comes first for the two requests that can get a
  // named answer below (review 292-N6): without it they get the neutral
  // answer of every other test entry, so a caller without the code learns
  // nothing of the switch, the list, the build or the recipe names.
  if (
    (emas || recipeUnknown) &&
    !(await testPassCodeMatches(record.test_pass_code))
  )
    return orderUnavailableResponse();
  if (recipeUnknown)
    return NextResponse.json(
      { error: RECIPE_UNKNOWN_MESSAGE, code: "RECIPE_UNKNOWN" },
      { status: 400 },
    );
  // Gold recipe admission, in this order and all before `createOrder`: the
  // test pass code (above), the founder's switch, an email on the founder's
  // list (in every mode), and a build id to pin the order to
  // (`buildIdUntuk`: the commit in the bundle; a live order has no
  // stand-in). Then the inputs that do not fit a gold recipe order, refused
  // by name, never ignored.
  let emasBuild: string | null = null;
  if (emas) {
    if (!resepEmasOpen()) return emasRefused("EMAS_OFF");
    if (!emailOnAllowlist(email)) return emasRefused("EMAS_EMAIL");
    emasBuild = buildIdUntuk({
      mode: server.mode,
      environment: server.environment,
    });
    if (!emasBuild) return emasRefused("EMAS_BUILD");
    if (filled(record.from_order) || filled(record.resume_order))
      return emasRefused("EMAS_INPUT");
  }
  if (server.mode === "live" && !resendSettings())
    return orderUnavailableResponse();
  if (server.mode === "live" && !emailOnAllowlist(email))
    return orderUnavailableResponse();
  if (
    !(await testPassCodeMatches(record.test_pass_code)) ||
    !paymentSettingsReady(server.mode)
  )
    return orderUnavailableResponse();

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
  // an order run from a stored one is a new chain with its own limit. Gold
  // recipe: this USD 10 hold is the whole order's cap. Every paid call of
  // the order is reserved inside it in the ledger, and Lanjutkan never
  // raises it (`resumeFromQueue`).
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
    // From here the order row and its hold are on record. Whatever stops
    // the order from starting (the build not saved, a copy that failed, a
    // start that was refused or threw) ends it here, unstarted, with its
    // hold settled to nothing spent (review 292-N4). Only an order still
    // `open` is ended, so one that did start is never touched.
    const endUnstarted = () =>
      endOrder(server.db, {
        orderId,
        from: ["open"],
        to: "expired",
        now: () => now,
      }).catch(() => false);
    let started = false;
    try {
      // Gold recipe: the build is saved before the order can run.
      const pinned = emasBuild
        ? await pasangBuild(server.db, { orderId, build: emasBuild, now })
            .then(() => getRecord(server.db, orderId, JENIS_EMAS.build))
            .catch(() => null)
        : true;
      if (pinned) {
        // Copied before the order starts, so the runner finds the data
        // there.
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
        started = await approveOrder(server.db, {
          orderId,
          environment: server.environment,
          mode: server.mode,
          // A carried-on order keeps the old order's intake exactly.
          intakeJson: from
            ? JSON.stringify(from.intake)
            : stored
              ? // The stored order's clinic, area and answers, as a fakta
                // order.
                JSON.stringify({ ...stored.intake, recipe: "fakta" })
              : clinicIntakeJson({
                  name,
                  website: source.normalizedUrl,
                  area,
                  // Spec 031: the customer's answers (ISIAN A). Spec 032:
                  // the test page can ask for the fakta recipe (new E5
                  // orders are refused above). Gold recipe: "emas",
                  // admitted above.
                  ...(recipeName ? { recipe: recipeName } : {}),
                  ...(answers ? { answers } : {}),
                }),
          businessName: kept ? kept.name : name,
          promptIds: [],
          now,
          deadlineMs: recipe
            ? RECIPE_TEST_DEADLINE_MS
            : CLINIC_ORDER_DEADLINE_MS,
        });
      }
    } catch {
      started = false;
    }
    if (!started) {
      await endUnstarted();
      return orderUnavailableResponse();
    }
    return NextResponse.json({ order_id: orderId, state: "running" });
  } catch {
    return orderUnavailableResponse();
  }
}
