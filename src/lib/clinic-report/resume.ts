/**
 * Spec 031 testing (Yasir, 2026-12-05): a founder test order of the E5 recipe
 * that stopped part way can be carried on in a new test order. The new order
 * gets a copy of the old order's saved data and investigator sheet, so the
 * engine skips what is already done and starts again at the sheet check (L2).
 * The old order stays as it was. Only failed live test orders of the recipe,
 * for the same email, can be carried on.
 */
import { parseClinicIntake, type ClinicIntake } from "./intake";
import type { SpendDb } from "../spending/spend-ledger";

/** A recipe test order's limit and deadline (Yasir, 2026-12-05): loose while
 * testing, so a test is not lost to a wrong cost guess. The real cost is
 * still recorded and the USD 5 target is judged on it. */
export const RECIPE_TEST_LIMIT_USD = 10;
export const RECIPE_TEST_DEADLINE_MS = 4 * 60 * 60 * 1000;

/** Records a carried-on order does not take over: the report steps from the
 * sheet check on (so the new checks run), and the old order's run records. */
export const RESUME_DROP_KINDS = [
  "r-l2-check",
  "r-l2-fix",
  "r-l2-recheck",
  "r-l3-write-1",
  "r-l3-write-2",
  "r-l4-check",
  "r-l5-edit",
  "r-l6-check",
  "r-held",
  "report",
  "step-error",
  "call",
  "call-result",
] as const;

export type ResumeSource = {
  id: string;
  intake: ClinicIntake;
  /** What the old order spent, in USD. */
  spentUsd: number;
};

/** The order to carry on, or null when it cannot be carried on. */
export async function resumeSource(
  db: SpendDb,
  input: { orderNumber: string; email: string; mode: string },
): Promise<ResumeSource | null> {
  const row = await db
    .prepare(
      `SELECT id, email, intake_json FROM orders
       WHERE order_number = ?1 AND payment_kind = 'test' AND state = 'failed'
         AND mode = ?2`,
    )
    .bind(input.orderNumber.trim().toUpperCase(), input.mode)
    .first<{ id: string; email: string; intake_json: string | null }>();
  if (!row || row.email.toLowerCase() !== input.email.toLowerCase())
    return null;
  const intake = parseClinicIntake(row.intake_json);
  if (!intake || intake.recipe !== "e5") return null;
  const spent = await db
    .prepare(
      `SELECT COALESCE(SUM(held_units), 0) AS units FROM provider_spend
       WHERE order_id = ?1 AND kind = 'order_call'`,
    )
    .bind(row.id)
    .first<{ units: number }>();
  return { id: row.id, intake, spentUsd: (spent?.units ?? 0) / 1e8 };
}

/** The new order's limit: what is left of the test limit, counting what the
 * old order spent, and never below one dollar. */
export function resumeLimitUsd(spentUsd: number): number {
  return Math.max(
    1,
    Math.round((RECIPE_TEST_LIMIT_USD - spentUsd) * 100) / 100,
  );
}

/** Copies the old order's records to the new one, keeping their times. */
export async function copyClinicRecords(
  db: SpendDb,
  fromId: string,
  toId: string,
): Promise<void> {
  const marks = RESUME_DROP_KINDS.map((_, i) => `?${i + 3}`).join(", ");
  await db
    .prepare(
      `INSERT OR IGNORE INTO clinic_records
         (order_id, kind, item, body, cost_usd, ms, created_at)
       SELECT ?2, kind, item, body, cost_usd, ms, created_at
       FROM clinic_records WHERE order_id = ?1 AND kind NOT IN (${marks})`,
    )
    .bind(fromId, toId, ...RESUME_DROP_KINDS)
    .run();
}
