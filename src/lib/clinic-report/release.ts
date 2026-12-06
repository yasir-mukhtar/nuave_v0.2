/**
 * Spec 032 R-09, R-14: "menunggu Yasir". A `fakta` recipe test order that
 * the engine cannot finish, or whose report is ready, waits here for the
 * founder instead of failing or being sent. It keeps its state (running or
 * reporting); `release_status` (migration 0019) takes it out of the runner,
 * the deadline sweep, the lease and paid calls (store.ts, spend-ledger.ts).
 * The founder decides on the review card (/uji/klinik/tinjau/<nomor>):
 * Lanjutkan, Ke bengkel or Tutup. Kirim comes with R-15.
 */
import {
  endOrder,
  usdToUnits,
  SPEND_UNITS_PER_USD,
  type SpendDb,
} from "../spending/spend-ledger";
import type { OrderEnvironment, OrderMode } from "../orders/store";
import { parseClinicIntake, usesReleaseQueue } from "./intake";
import { getRecord } from "./records";
import type { SavedReport } from "./report-steps";

/** Why an order waits. `report_done`: the report is ready for review. */
export type ReleaseReason =
  | "clinic_data_missing"
  | "order_limit"
  | "clinic_step_failed"
  | "deadline"
  | "region_mismatch"
  | "report_held"
  | "report_done"
  | (string & {});

/** R-14: Lanjutkan after the order limit adds this once. */
export const RELEASE_EXTRA_USD = 10;
/** R-14: an order's limit never passes this, raised or not. */
export const RELEASE_MAX_LIMIT_USD = 20;
/** The code a founder-closed order ends with; it sends no failure email. */
export const CLOSED_BY_FOUNDER = "closed_by_founder";

export const REVIEW_PATH = "/uji/klinik/tinjau";

export function reviewCardUrl(siteOrigin: string, orderNumber: string): string {
  return `${siteOrigin.replace(/\/$/, "")}${REVIEW_PATH}/${encodeURIComponent(orderNumber)}`;
}

/** The order starts waiting for the founder. Only a running or reporting
 * order that is not waiting already; true when this call moved it. */
export async function queueForFounder(
  db: SpendDb,
  input: { orderId: string; reason: ReleaseReason; now: Date },
): Promise<boolean> {
  const result = await db
    .prepare(
      `UPDATE orders
       SET release_status = 'awaiting', release_reason = ?2, release_since = ?3
       WHERE id = ?1 AND state IN ('running', 'reporting')
         AND release_status IS NULL`,
    )
    .bind(input.orderId, input.reason, input.now.toISOString())
    .run();
  return result.meta?.changes === 1;
}

export type ResumeResult =
  /** The order runs again from its last saved step. */
  | "resumed"
  /** It stopped at the order limit and the day's cap has no room for the
   * raise: it keeps waiting. */
  | "cap_full"
  /** It was not waiting (a second click, or already closed). */
  | "not_waiting";

/**
 * Lanjutkan (R-14): the order runs again from its last saved step, with a
 * new deadline. When it stopped at the order limit, the limit goes up once by
 * USD 10, to at most USD 20, and only if the day's cap has room for the
 * raise. One batch, so a double click or a retry changes nothing more: the
 * second batch finds the order no longer waiting.
 */
export async function resumeFromQueue(
  db: SpendDb,
  input: {
    orderId: string;
    now: Date;
    /** The daily cap in units (R-10: unchanged by Lanjutkan). */
    dailyLimitUnits: number;
    /** How long the order may run from now. */
    deadlineMs: number;
  },
): Promise<ResumeResult> {
  const at = input.now.toISOString();
  const addUnits = usdToUnits(RELEASE_EXTRA_USD);
  const maxUnits = usdToUnits(RELEASE_MAX_LIMIT_USD);
  const deadline = new Date(
    input.now.getTime() + input.deadlineMs,
  ).toISOString();
  const results = await db.batch([
    // 1. Mark the raise, once, when the cap of the hold's day has room.
    db
      .prepare(
        `UPDATE orders SET release_extra_usd = ?2, release_resumed_at = ?3
         WHERE id = ?1 AND release_status = 'awaiting'
           AND release_reason = 'order_limit' AND release_extra_usd = 0
           AND state IN ('running', 'reporting')
           AND (mode = 'synthetic' OR EXISTS (
             SELECT 1 FROM provider_spend h
             WHERE h.kind = 'order_hold' AND h.order_id = ?1
               AND h.status = 'reserved'
               AND (SELECT COALESCE(SUM(d.held_units), 0) FROM provider_spend d
                    WHERE d.day = h.day AND d.kind != 'order_call')
                   + MAX(0, MIN(h.reserved_units + ?4, ?5) - h.reserved_units)
                   <= ?6))`,
      )
      .bind(
        input.orderId,
        RELEASE_EXTRA_USD,
        at,
        addUnits,
        maxUnits,
        input.dailyLimitUnits,
      ),
    // 2. Raise the hold, only when step 1 marked it in this batch.
    db
      .prepare(
        `UPDATE provider_spend
         SET reserved_units = MAX(reserved_units, MIN(reserved_units + ?2, ?3)),
             held_units = MAX(reserved_units, MIN(reserved_units + ?2, ?3))
         WHERE kind = 'order_hold' AND order_id = ?1 AND status = 'reserved'
           AND EXISTS (SELECT 1 FROM orders
                       WHERE id = ?1 AND release_status = 'awaiting'
                         AND release_resumed_at = ?4
                         AND release_extra_usd > 0)`,
      )
      .bind(input.orderId, addUnits, maxUnits, at),
    // 3. Run again, unless it waits for a raise that did not happen.
    db
      .prepare(
        `UPDATE orders
         SET release_status = NULL, release_reason = NULL, release_since = NULL,
             release_resumed_at = ?2,
             deadline_at = MAX(COALESCE(deadline_at, ?3), ?3)
         WHERE id = ?1 AND release_status = 'awaiting'
           AND state IN ('running', 'reporting')
           AND NOT (release_reason = 'order_limit' AND release_extra_usd = 0)`,
      )
      .bind(input.orderId, at, deadline),
  ]);
  if (results[2]?.meta?.changes === 1) return "resumed";
  const row = await db
    .prepare(`SELECT release_status, release_reason FROM orders WHERE id = ?1`)
    .bind(input.orderId)
    .first<{ release_status: string | null; release_reason: string | null }>();
  return row?.release_status === "awaiting" &&
    row.release_reason === "order_limit"
    ? "cap_full"
    : "not_waiting";
}

/** Ke bengkel (R-09): the report is finished by hand outside the engine.
 * The engine stays stopped and nothing is sent. */
export async function sendToWorkshop(
  db: SpendDb,
  input: { orderId: string },
): Promise<boolean> {
  const result = await db
    .prepare(
      `UPDATE orders SET release_status = 'bengkel'
       WHERE id = ?1 AND release_status = 'awaiting'
         AND state IN ('running', 'reporting')`,
    )
    .bind(input.orderId)
    .run();
  return result.meta?.changes === 1;
}

/** Tutup (R-14): the order ends `failed` with `closed_by_founder`, its hold
 * is settled, and no email goes to anyone. The usual cleanup applies from
 * then on. Only an order that waits (awaiting or bengkel). */
export async function closeFromQueue(
  db: SpendDb,
  input: { orderId: string; now: Date },
): Promise<boolean> {
  return endOrder(db, {
    orderId: input.orderId,
    from: ["running", "reporting"],
    to: "failed",
    failureCode: CLOSED_BY_FOUNDER,
    onlyIfReleaseQueued: true,
    now: () => input.now,
  });
}

export type ReviewCard = {
  orderId: string;
  orderNumber: string;
  clinic: string;
  area: string;
  state: string;
  releaseStatus: "awaiting" | "bengkel" | null;
  reason: string | null;
  since: string | null;
  failureCode: string | null;
  synthetic: boolean;
  costUsd: number;
  limitUsd: number | null;
  extraUsd: number;
  /** The stage that held the report, when one did. */
  heldStage: string | null;
  report: {
    title: string;
    firstSection: string;
    markdown: string;
    overview: SavedReport["overview"] | null;
  } | null;
};

/** The first `## ` section of a report (its opening story). */
export function firstSection(markdown: string): string {
  const parts = markdown.split(/\n(?=## )/);
  const first = parts.find((p) => p.startsWith("## ")) ?? parts[0] ?? "";
  return first.trim().slice(0, 2000);
}

/** The card of one `fakta` test order in this environment and mode, by its
 * number; null for any other order. */
export async function reviewCard(
  db: SpendDb,
  input: {
    orderNumber: string;
    environment: OrderEnvironment;
    mode: OrderMode;
  },
): Promise<ReviewCard | null> {
  const number = input.orderNumber.trim().toUpperCase();
  if (!/^[A-Z0-9-]{3,32}$/.test(number)) return null;
  const row = await db
    .prepare(
      `SELECT id, order_number, state, intake_json, failure_code, mode,
              release_status, release_reason, release_since, release_extra_usd,
              (SELECT COALESCE(SUM(held_units), 0) FROM provider_spend
                WHERE kind = 'order_call' AND order_id = orders.id) AS used,
              (SELECT reserved_units FROM provider_spend
                WHERE kind = 'order_hold' AND order_id = orders.id) AS hold
       FROM orders
       WHERE order_number = ?1 AND environment = ?2 AND mode = ?3
         AND payment_kind = 'test'`,
    )
    .bind(number, input.environment, input.mode)
    .first<{
      id: string;
      order_number: string;
      state: string;
      intake_json: string | null;
      failure_code: string | null;
      mode: string;
      release_status: "awaiting" | "bengkel" | null;
      release_reason: string | null;
      release_since: string | null;
      release_extra_usd: number;
      used: number;
      hold: number | null;
    }>();
  if (!row) return null;
  const intake = parseClinicIntake(row.intake_json);
  if (!intake || !usesReleaseQueue(intake)) return null;
  const saved = await getRecord<SavedReport>(db, row.id, "report");
  const held = await getRecord<{ stage?: string }>(db, row.id, "r-held");
  return {
    orderId: row.id,
    orderNumber: row.order_number,
    clinic: intake.name,
    area: intake.area.name,
    state: row.state,
    releaseStatus: row.release_status,
    reason: row.release_reason,
    since: row.release_since,
    failureCode: row.failure_code,
    synthetic: row.mode === "synthetic",
    costUsd: Math.round((row.used / SPEND_UNITS_PER_USD) * 10000) / 10000,
    limitUsd: row.hold === null ? null : row.hold / SPEND_UNITS_PER_USD,
    extraUsd: row.release_extra_usd,
    heldStage: held ? (held.stage ?? "?") : null,
    report: saved
      ? {
          title: saved.title,
          firstSection: firstSection(saved.markdown),
          markdown: saved.markdown,
          overview: saved.overview ?? null,
        }
      : null,
  };
}
