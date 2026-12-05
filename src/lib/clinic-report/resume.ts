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

/** Records a carried-on order does not take over: the old order's end and
 * run records. Everything else is kept, so the work already done (the sheet,
 * a fix, a check's true flags) is not paid for again. */
export const RESUME_DROP_KINDS = [
  "r-held",
  "report",
  "step-error",
  "call",
  "call-result",
] as const;

/** A flag that only says a checker run could not be read or failed: it is
 * not about the sheet, so a carried-on order drops it and keeps the rest. */
const TECHNICAL_FLAG = "tidak terbaca";

export type ResumeSource = {
  id: string;
  intake: ClinicIntake;
  /** What the old order spent, in USD. */
  spentUsd: number;
};

/** The order to carry on, or null when it cannot be carried on. Its spend
 * counts every order of the same chain (orders carried on from one another
 * share the copied investigator plan record). */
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
       WHERE kind = 'order_call' AND (order_id = ?1 OR order_id IN (
         SELECT other.order_id FROM clinic_records AS mine
         JOIN clinic_records AS other
           ON other.kind = mine.kind AND other.item = mine.item
          AND other.created_at = mine.created_at
         WHERE mine.order_id = ?1 AND mine.kind = 'r-l1-plan'))`,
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

/** Copies the old order's records to the new one, keeping their times.
 * Check results are copied without their technical flags. */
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
       FROM clinic_records WHERE order_id = ?1 AND kind NOT IN (${marks})
         AND kind NOT LIKE 'r-l_-%check%'`,
    )
    .bind(fromId, toId, ...RESUME_DROP_KINDS)
    .run();
  const { results } = await db
    .prepare(
      `SELECT kind, item, body, cost_usd, ms, created_at FROM clinic_records
       WHERE order_id = ?1 AND kind LIKE 'r-l_-%check%'
         AND kind NOT LIKE '%-try'`,
    )
    .bind(fromId)
    .all<{
      kind: string;
      item: string;
      body: string;
      cost_usd: number;
      ms: number;
      created_at: string;
    }>();
  for (const r of results) {
    const body = JSON.parse(r.body) as {
      flags?: Array<{ jenis?: unknown }> | null;
    };
    // A run that failed outright is run again; a technical flag is dropped.
    if (r.kind.endsWith("-run") && (body as { technical?: boolean }).technical)
      continue;
    if (Array.isArray(body.flags))
      body.flags = body.flags.filter((f) => f?.jenis !== TECHNICAL_FLAG);
    await db
      .prepare(
        `INSERT OR IGNORE INTO clinic_records
           (order_id, kind, item, body, cost_usd, ms, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`,
      )
      .bind(
        toId,
        r.kind,
        r.item,
        JSON.stringify(body),
        r.cost_usd,
        r.ms,
        r.created_at,
      )
      .run();
  }
}
