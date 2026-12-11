import { parseSourceInput } from "../audit/source-input";
import {
  approveOrder,
  createOrder,
  type OrderEnvironment,
  type OrderMode,
} from "../orders/store";
import { dailySpendLimitUsd } from "../spending/provider-spend";
import type { SpendDb } from "../spending/spend-ledger";
import { clinicArea } from "./areas";
import { clinicIntakeJson, type IntakeAnswers } from "./intake";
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
