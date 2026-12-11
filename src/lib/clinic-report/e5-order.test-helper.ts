import { parseSourceInput } from "../audit/source-input";
import {
  approveOrder,
  createOrder,
  ensureOrderNumber,
  getOrder,
  type OrderEnvironment,
  type OrderMode,
} from "../orders/store";
import { dailySpendLimitUsd } from "../spending/provider-spend";
import type { SpendDb } from "../spending/spend-ledger";
import { clinicArea } from "./areas";
import { clinicIntakeJson, type IntakeAnswers } from "./intake";
import { putRecord } from "./records";
import { RECIPE_TEST_DEADLINE_MS, recipeTestLimitUsd } from "./resume";

/**
 * PR 5 of the gold recipe port (11 December 2026): the test entry refuses
 * new E5 orders, but E5 orders made before that keep running and can be
 * carried on. Tests that need such an order make it here, the way the test
 * entry made it before PR 5 (`route.ts` at 51e78c4): a test order with the
 * E5 intake, started at once, with the recipe test limit and deadline.
 */
export async function existingE5Order(
  db: SpendDb,
  input: {
    email: string;
    now: Date;
    name?: string;
    website?: string;
    area?: string;
    answers?: IntakeAnswers;
    mode?: OrderMode;
    environment?: OrderEnvironment;
  },
): Promise<string> {
  const name = input.name ?? "Nirmala Dental";
  const website = parseSourceInput(
    input.website ?? "https://nirmala.test/",
  )!.normalizedUrl;
  const mode = input.mode ?? "synthetic";
  const environment = input.environment ?? "production";
  const dailyLimitUsd = dailySpendLimitUsd();
  const { result, orderId } = await createOrder(db, {
    email: input.email,
    businessName: name,
    website,
    mode,
    environment,
    paymentKind: "test",
    limitUsd: recipeTestLimitUsd({ dailyLimitUsd }),
    dailyLimitUsd,
    now: input.now,
  });
  if (result !== "created") throw new Error(`E5 order not made: ${result}`);
  const started = await approveOrder(db, {
    orderId,
    environment,
    mode,
    intakeJson: clinicIntakeJson({
      name,
      website,
      area: clinicArea(input.area ?? "depok")!,
      recipe: "e5",
      ...(input.answers ? { answers: input.answers } : {}),
    }),
    businessName: name,
    promptIds: [],
    now: input.now,
    deadlineMs: RECIPE_TEST_DEADLINE_MS,
  });
  if (!started) throw new Error("E5 order not started");
  return orderId;
}

/** A stopped E5 test order made before PR 5, with its investigator plan
 * saved, as `resume.ts` takes it: failed, so it can be carried on with
 * `resume_order`. Returns its id, its row and its order number. */
export async function stoppedE5Order(
  db: SpendDb,
  input: Parameters<typeof existingE5Order>[1],
) {
  const id = await existingE5Order(db, input);
  await putRecord(db, {
    orderId: id,
    kind: "r-l1-plan",
    body: { text: "Rencana yang sudah dibayar." },
    now: input.now,
  });
  await db
    .prepare("UPDATE orders SET state = 'failed' WHERE id = ?1")
    .bind(id)
    .run();
  const order = (await getOrder(db, id))!;
  return { id, order, number: await ensureOrderNumber(db, order) };
}
