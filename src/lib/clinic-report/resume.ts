/**
 * Spec 031 testing (Yasir, 2026-12-05): a founder test order of the E5 recipe
 * that stopped part way can be carried on in a new test order. The new order
 * gets a copy of the old order's saved data and investigator sheet, so the
 * engine skips what is already done and starts again at the sheet check (L2).
 * The old order stays as it was. Only failed live test orders of the recipe,
 * for the same email, can be carried on.
 */
import { RAW_DATA_KINDS } from "./fakta-case";
import { parseClinicIntake, type ClinicIntake } from "./intake";
import { ASKS_PER_QUESTION } from "./pipeline";
import { getRecord, recordItems } from "./records";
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

/** Spec 032 R-13: a stored test order a `fakta` order can run from. */
export type StoredOrderSource = {
  id: string;
  orderNumber: string;
  intake: ClinicIntake;
  /** When the source order started (its observation date is kept). */
  startedAt: string | null;
};

/**
 * Spec 032 R-13: the stored order a new `fakta` test order runs from, or
 * null. Any test order of the same email, any recipe and any state, whose
 * data steps are complete: the frozen questions, every ask saved (as an
 * answer or as missing), the site facts, profiles, search volume and logos,
 * and the recipe's chosen pages all read, so the new order makes no
 * DataForSEO or Firecrawl call.
 */
export async function storedOrderSource(
  db: SpendDb,
  input: { orderNumber: string; email: string; mode: string },
): Promise<StoredOrderSource | null> {
  const row = await db
    .prepare(
      `SELECT id, email, intake_json, order_number, started_at FROM orders
       WHERE order_number = ?1 AND payment_kind = 'test' AND mode = ?2`,
    )
    .bind(input.orderNumber.trim().toUpperCase(), input.mode)
    .first<{
      id: string;
      email: string;
      intake_json: string | null;
      order_number: string;
      started_at: string | null;
    }>();
  if (!row || row.email.toLowerCase() !== input.email.toLowerCase())
    return null;
  const intake = parseClinicIntake(row.intake_json);
  if (!intake) return null;
  const has = async (kind: string) =>
    (await getRecord(db, row.id, kind)) !== null;
  const questions = await getRecord<{ questions: unknown[] }>(
    db,
    row.id,
    "questions",
  );
  if (!questions?.questions?.length) return null;
  const asks = questions.questions.length * ASKS_PER_QUESTION;
  for (const source of ["ask-chatgpt", "ask-google"])
    if ((await recordItems(db, row.id, source)).length < asks) return null;
  for (const kind of [
    "site-map",
    "site-facts",
    "profiles",
    "search-volume",
    "logos",
  ])
    if (!(await has(kind))) return null;
  const pages = await getRecord<{ urls: string[] }>(db, row.id, "recipe-pages");
  if (!pages) return null;
  const read = new Set(await recordItems(db, row.id, "recipe-page"));
  if (pages.urls.some((u) => !read.has(u))) return null;
  return {
    id: row.id,
    orderNumber: row.order_number,
    intake,
    startedAt: row.started_at,
  };
}

/** Spec 032 R-13: copies only the raw data records, keeping their times,
 * so the new order's asks keep the source's observation date. Nothing made
 * from them is copied (brands, counts, evidence pack, name forms, fact
 * book, report steps). */
export async function copyRawDataRecords(
  db: SpendDb,
  fromId: string,
  toId: string,
): Promise<void> {
  const marks = RAW_DATA_KINDS.map((_, i) => `?${i + 3}`).join(", ");
  await db
    .prepare(
      `INSERT OR IGNORE INTO clinic_records
         (order_id, kind, item, body, cost_usd, ms, created_at)
       SELECT ?2, kind, item, body, cost_usd, ms, created_at
       FROM clinic_records WHERE order_id = ?1 AND kind IN (${marks})`,
    )
    .bind(fromId, toId, ...RAW_DATA_KINDS)
    .run();
}

/** A recipe test order's limit: USD 10, or what is left of it for a
 * carried-on E5 order. An order run from a stored one (Spec 032 R-13) is a
 * new chain: the stored order's spend is not counted. Never above the day's
 * cap. */
export function recipeTestLimitUsd(input: {
  dailyLimitUsd: number;
  carriedOnSpentUsd?: number;
}): number {
  return Math.min(
    input.dailyLimitUsd,
    input.carriedOnSpentUsd === undefined
      ? RECIPE_TEST_LIMIT_USD
      : resumeLimitUsd(input.carriedOnSpentUsd),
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
