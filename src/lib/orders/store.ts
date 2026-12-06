import {
  createOrderWithHold,
  endOrder,
  usdToUnits,
  type CreateOrderResult,
  type OrderState,
  type SpendDb,
} from "../spending/spend-ledger";
import {
  isOrderNumberCollision,
  newOrderNumber as makeOrderNumber,
} from "./order-number";
import {
  correctionNotice,
  latestCorrection,
  type ReportCorrectionNotice,
} from "./report-corrections";

/**
 * D1 access for orders (spec 016). Every state change is one conditional
 * statement or one batch, so two runners or two requests cannot both win.
 * Times are ISO-8601 UTC text, which compares correctly as text.
 */

export const ORDER_OPEN_MS = 2 * 60 * 60 * 1000; // Q2: 2 hours
export const ORDER_DEADLINE_MS = 24 * 60 * 60 * 1000; // D2: start + 24 hours
/** Spec 030 R-15: a clinic order ends 120 minutes after entry; at 90 it
 * switches to valid units plus rules (`report-steps.ts`). */
export const CLINIC_ORDER_DEADLINE_MS = 120 * 60 * 1000;
/** Spec 017 R-11/R-13: a paid order waits this long, from payment, for its
 * questions to be approved. */
export const ORDER_PAID_MS = 7 * 24 * 60 * 60 * 1000;
export const FAILURE_EMAIL_WINDOW_MS = 24 * 60 * 60 * 1000; // R-25
/** Email retries back off: after the first failed attempt wait 2 minutes, then
 * 4, 8, 16 and 32, and at most 60 minutes between attempts from then on. */
export const EMAIL_RETRY_BASE_MS = 2 * 60 * 1000;
export const EMAIL_RETRY_MAX_MS = 60 * 60 * 1000;
export function emailRetryDelayMs(failedAttempts: number): number {
  if (failedAttempts <= 0) return 0;
  return Math.min(
    EMAIL_RETRY_BASE_MS * 2 ** (failedAttempts - 1),
    EMAIL_RETRY_MAX_MS,
  );
}
export const MAX_ATTEMPTS_PER_QUESTION = 3; // R-19, as retry.ts
export const MAX_REPORT_ATTEMPTS = 3; // R-19, as classifyReportRecovery

export type OrderMode = "live" | "synthetic";
export type OrderEnvironment = "production" | "preview";

/** Spec 017 R-23. NULL in the database means `legacy`: made by S3 code. */
export type PaymentKind = "unpaid" | "test" | "midtrans" | "simulated";

export const ORDER_ID_PATTERN = /^[0-9a-f]{32}$/;

/** R-02: 128 random bits, made by the server. */
export function newOrderId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
}

export function isOrderId(value: unknown): value is string {
  return typeof value === "string" && ORDER_ID_PATTERN.test(value);
}

export type OrderRow = {
  id: string;
  /** Emptied when the order is made anonymous (retention.ts). */
  email: string;
  business_name: string;
  website: string;
  mode: OrderMode;
  environment: OrderEnvironment;
  state: OrderState;
  created_at: string;
  expires_at: string;
  started_at: string | null;
  deadline_at: string | null;
  intake_json: string | null;
  lease_owner: string | null;
  lease_until: string | null;
  report_json: string | null;
  completed_at: string | null;
  report_attempts: number;
  prepared_json: string | null;
  link_hash: string | null;
  link_expires_at: string | null;
  link_off: number;
  ended_at: string | null;
  failure_code: string | null;
  overrun: number;
  /** Spec 017 (migration 6). */
  order_number: string | null;
  paid_at: string | null;
  /** NULL = legacy (R-23). */
  payment_kind: PaymentKind | null;
  replaced_by: string | null;
  paid_attempt_id: string | null;
  paid_transaction_id: string | null;
  refunded_at: string | null;
  /** Spec 018 R-07 (migration 9). */
  discovery_json: string | null;
  discovery_key: string | null;
  discovery_runs: number;
  questions_json: string | null;
  /** Set when the hourly cleanup made the order anonymous (migration 0011). */
  purged_at?: string | null;
  /** A support hold keeps the order past its lifetime until then. */
  hold_until?: string | null;
  /** When `support email` last replaced a mistyped email. */
  email_changed_at?: string | null;
  /** Spec 022 (migration 0015): the Purchase event code, made with the
   * payment; and the one server send's time, consent version and outcome. */
  meta_event_id?: string | null;
  /** Spec 021 B-08 (migration 0016): the pages read for the report
   * (`SavedPages` in pages.ts). */
  pages_json?: string | null;
  meta_sent_at?: string | null;
  meta_consent_version?: string | null;
  meta_outcome?: string | null;
  /** Spec 032 R-14 (migration 0019): "menunggu Yasir". NULL: not waiting. */
  release_status?: "awaiting" | "bengkel" | null;
  release_reason?: string | null;
  release_since?: string | null;
  release_extra_usd?: number;
  release_resumed_at?: string | null;
  /** Spec 032 R-15 (migration 0020): the version Kirim released, and its
   * link secret until the email service accepted the email. */
  release_version?: string | null;
  release_link_pending?: string | null;
};

/** R-18: SQL for "this order may run paid work": paid through Midtrans, a
 * founder test pass, legacy (NULL), or the synthetic-mode simulated payment (in
 * a synthetic order only), and not replaced. An `unpaid` order never passes. */
export const PAID_GATE_SQL = `(payment_kind IS NULL
  OR payment_kind IN ('midtrans', 'test')
  OR (payment_kind = 'simulated' AND mode = 'synthetic'))
  AND replaced_by IS NULL`;

/** R-18: the same rule on a row already read. */
export function orderMayRunPaidWork(
  order: Pick<OrderRow, "payment_kind" | "mode" | "replaced_by">,
): boolean {
  if (order.replaced_by !== null) return false;
  switch (order.payment_kind) {
    case null:
    case "midtrans":
    case "test":
      return true;
    case "simulated":
      return order.mode === "synthetic";
    default:
      return false;
  }
}

const ACTIVE_STATES = `'running', 'reporting'`;
/** Spec 032 R-14: an order waiting for the founder keeps its state but gets
 * no step, no lease and no deadline until the founder acts. */
const NOT_WAITING = "release_status IS NULL";
const iso = (at: Date) => at.toISOString();

/** R-07: one rule for "the order's end time has passed". `expires_at` is the end
 * time: created + 2 hours; pushed out to the attempt's window end + grace when a
 * payment attempt starts; paid time + 7 days once paid (R-11, R-13). An order
 * with an open payment attempt never ends. `now` is a SQL parameter (`?2`). */
export const orderPastEndSql = (now: string) =>
  `(expires_at <= ${now} AND NOT EXISTS (SELECT 1 FROM payment_attempts a
                                         WHERE a.order_id = orders.id AND a.status = 'open'))`;

/** R-07 on a row already read. */
export async function orderPastEnd(
  db: SpendDb,
  order: Pick<OrderRow, "id" | "state" | "expires_at">,
  now: Date,
): Promise<boolean> {
  if (order.state !== "open" || order.expires_at > iso(now)) return false;
  return !(await hasOpenAttempt(db, order.id));
}

export async function hasOpenAttempt(
  db: SpendDb,
  orderId: string,
): Promise<boolean> {
  const row = await db
    .prepare(
      "SELECT 1 AS open FROM payment_attempts WHERE order_id = ?1 AND status = 'open' LIMIT 1",
    )
    .bind(orderId)
    .first<{ open: number }>();
  return row !== null;
}

export async function getOrder(
  db: SpendDb,
  orderId: string,
): Promise<OrderRow | null> {
  if (!isOrderId(orderId)) return null;
  return db
    .prepare("SELECT * FROM orders WHERE id = ?1")
    .bind(orderId)
    .first<OrderRow>();
}

/** R-03: a paid route's gate. The order must exist in this environment and
 * mode, and be in one of the states the call allows. */
export async function orderInState(
  db: SpendDb,
  input: {
    orderId: unknown;
    environment: OrderEnvironment;
    mode: OrderMode;
    states: readonly OrderState[];
    now: Date;
  },
): Promise<OrderRow | null> {
  if (!isOrderId(input.orderId)) return null;
  const order = await getOrder(db, input.orderId);
  if (
    !order ||
    order.environment !== input.environment ||
    order.mode !== input.mode ||
    !input.states.includes(order.state) ||
    // R-18: an unpaid or replaced order is refused like a missing one.
    !orderMayRunPaidWork(order)
  ) {
    return null;
  }
  // An open order past its end time is as good as expired (R-22, R-07).
  if (await orderPastEnd(db, order, input.now)) return null;
  return order;
}

/** How many times a new order number is drawn when the unique index says it is
 * taken (R-01). 31^6 numbers make even one retry very unlikely. */
const ORDER_NUMBER_TRIES = 5;

/**
 * Spec 017: make one order. `unpaid` (the customer's order) holds nothing
 * (R-10, AC-10); `test` (the founder test pass, R-20) reserves its hold now,
 * live mode only and only if the daily cap has room. The order number is made
 * here, and a collision with an existing one is retried (R-01). With
 * `previousOrderId` the older order is replaced in the same write (R-19): the
 * result is "previous_active" when it is paid, has an open payment attempt or
 * (Q14) an attempt closed as unknown.
 */
export async function createOrder(
  db: SpendDb,
  input: {
    email: string;
    businessName: string;
    website: string;
    mode: OrderMode;
    environment: OrderEnvironment;
    paymentKind: "unpaid" | "test";
    /** The test pass's hold, against the daily cap (R-08, R-10). */
    limitUsd: number;
    dailyLimitUsd: number;
    previousOrderId?: unknown;
    now: Date;
    /** Tests only: where order numbers come from. */
    newOrderNumber?: () => string;
  },
): Promise<{
  result: CreateOrderResult;
  orderId: string;
  orderNumber: string;
  /** With "previous_active": why the older order could not be replaced. */
  previousState?: "paid" | "payment_open" | "payment_unknown";
}> {
  const orderId = newOrderId();
  const draw = input.newOrderNumber ?? makeOrderNumber;
  for (let tries = 1; ; tries += 1) {
    const orderNumber = draw();
    try {
      const result = await createOrderWithHold(
        db,
        {
          id: orderId,
          orderNumber,
          paymentKind: input.paymentKind,
          email: input.email,
          businessName: input.businessName,
          website: input.website,
          mode: input.mode,
          environment: input.environment,
          createdAt: input.now,
          expiresAt: new Date(input.now.getTime() + ORDER_OPEN_MS),
          ...(isOrderId(input.previousOrderId)
            ? { replacing: { orderId: input.previousOrderId } }
            : {}),
        },
        input.paymentKind === "test" && input.mode === "live"
          ? {
              limitUnits: usdToUnits(input.limitUsd),
              dailyLimitUnits: usdToUnits(input.dailyLimitUsd),
            }
          : null,
      );
      return {
        result,
        orderId,
        orderNumber,
        ...(result === "previous_active"
          ? {
              previousState: await previousOrderState(
                db,
                input.previousOrderId as string,
              ),
            }
          : {}),
      };
    } catch (error) {
      if (!isOrderNumberCollision(error) || tries >= ORDER_NUMBER_TRIES) {
        throw error;
      }
    }
  }
}

async function previousOrderState(
  db: SpendDb,
  orderId: string,
): Promise<"paid" | "payment_open" | "payment_unknown"> {
  const row = await db
    .prepare(
      `SELECT payment_kind,
              EXISTS (SELECT 1 FROM payment_attempts
                      WHERE order_id = ?1 AND status = 'closed_unknown') AS unknown
       FROM orders WHERE id = ?1`,
    )
    .bind(orderId)
    .first<{ payment_kind: PaymentKind | null; unknown: number }>();
  if (row?.payment_kind === "midtrans" || row?.payment_kind === "simulated") {
    return "paid";
  }
  // Q14: only an attempt still closed as unknown says so; anything else (an
  // open attempt, or one that changed since the refusal) stays "payment_open".
  return row?.unknown ? "payment_unknown" : "payment_open";
}

/** R-23: an order made by S3 code has no number. Give it one before its next
 * email (the S3 ready and failure emails do). Returns the order's number,
 * whoever wrote it; a collision with another order's number draws again. */
export async function ensureOrderNumber(
  db: SpendDb,
  order: Pick<OrderRow, "id" | "order_number">,
  draw: () => string = makeOrderNumber,
): Promise<string> {
  if (order.order_number) return order.order_number;
  for (let tries = 1; ; tries += 1) {
    const candidate = draw();
    try {
      const result = await db
        .prepare(
          `UPDATE orders SET order_number = ?2
           WHERE id = ?1 AND order_number IS NULL`,
        )
        .bind(order.id, candidate)
        .run();
      if (result.meta?.changes === 1) return candidate;
      // Another run gave it a number first: use that one.
      const row = await db
        .prepare("SELECT order_number FROM orders WHERE id = ?1")
        .bind(order.id)
        .first<{ order_number: string | null }>();
      if (row?.order_number) return row.order_number;
      throw new Error("order number could not be assigned");
    } catch (error) {
      if (!isOrderNumberCollision(error) || tries >= ORDER_NUMBER_TRIES) {
        throw error;
      }
    }
  }
}

export type OrderQuestionRow = {
  order_id: string;
  prompt_id: string;
  position: number;
  status: "pending" | "done" | "exhausted";
  attempts: number;
  claim_owner: string | null;
  claim_until: string | null;
  next_attempt_at: string | null;
  last_failure: string | null;
  attempts_json: string;
  observation_json: string | null;
  /** Spec 018 (migration 10): the Google check. NULL g_status = an order
   * approved before Spec 018 (one source). */
  g_status: "pending" | "done" | "exhausted" | null;
  g_attempts: number;
  g_next_attempt_at: string | null;
  g_last_failure: string | null;
  g_empty: number;
  g_result_json: string | null;
  c_facts_json: string | null;
};

/**
 * R-17: move the order to `running` and save, unchanged from then on, the
 * confirmed business details, the approved and original questions, the start
 * time (the D2 clock) and the deadline. One batch; only an `open` order that
 * has not passed its time, and that is paid, a test pass or legacy (R-18), can
 * be approved.
 */
export async function approveOrder(
  db: SpendDb,
  input: {
    orderId: string;
    environment: OrderEnvironment;
    mode: OrderMode;
    intakeJson: string;
    businessName: string;
    promptIds: readonly string[];
    now: Date;
    /** Spec 018: each question is also asked to Google (migration 10). */
    twoSource?: boolean;
    /** Spec 030 R-15: a clinic order's deadline is shorter. */
    deadlineMs?: number;
  },
): Promise<boolean> {
  const startedAt = iso(input.now);
  const deadlineAt = iso(
    new Date(input.now.getTime() + (input.deadlineMs ?? ORDER_DEADLINE_MS)),
  );
  const results = await db.batch([
    db
      .prepare(
        `UPDATE orders
         SET state = 'running', started_at = ?2, deadline_at = ?3,
             intake_json = ?4, business_name = ?5
         WHERE id = ?1 AND state = 'open' AND NOT ${orderPastEndSql("?2")}
           AND environment = ?6 AND mode = ?7 AND ${PAID_GATE_SQL}`,
      )
      .bind(
        input.orderId,
        startedAt,
        deadlineAt,
        input.intakeJson,
        input.businessName,
        input.environment,
        input.mode,
      ),
    ...input.promptIds.map((promptId, position) =>
      db
        .prepare(
          `INSERT INTO order_questions (order_id, prompt_id, position, g_status)
           SELECT ?1, ?2, ?3, ?5
           WHERE EXISTS (SELECT 1 FROM orders
                         WHERE id = ?1 AND state = 'running' AND started_at = ?4)`,
        )
        .bind(
          input.orderId,
          promptId,
          position,
          startedAt,
          input.twoSource ? "pending" : null,
        ),
    ),
  ]);
  return results[0]?.meta?.changes === 1;
}

export async function listQuestions(
  db: SpendDb,
  orderId: string,
): Promise<OrderQuestionRow[]> {
  const { results } = await db
    .prepare(
      "SELECT * FROM order_questions WHERE order_id = ?1 ORDER BY position",
    )
    .bind(orderId)
    .all<OrderQuestionRow>();
  return results;
}

export type QuestionProgress =
  "pending" | "running" | "retrying" | "completed" | "failed";

/** R-21: what the tab may see: the state and question progress only. Never
 * the report, the email or the link secret. `started_at` (S5) lets a reloaded
 * page tell when the audit passed the 30-minute promise. */
export type OrderStatus = {
  state: OrderState;
  completed: number;
  total: number;
  questions: Array<{ prompt_id: string; status: QuestionProgress }>;
  started_at: string | null;
};

export async function orderStatus(
  db: SpendDb,
  input: { orderId: unknown; environment: OrderEnvironment; now: Date },
): Promise<OrderStatus | null> {
  if (!isOrderId(input.orderId)) return null;
  const order = await getOrder(db, input.orderId);
  if (!order || order.environment !== input.environment) return null;
  const questions = order.started_at ? await listQuestions(db, order.id) : [];
  const now = iso(input.now);
  const mapped = questions.map((question) => ({
    prompt_id: question.prompt_id,
    status: (question.g_status !== null
      ? twoSourceProgress(question, now)
      : question.status === "done"
        ? "completed"
        : question.status === "exhausted"
          ? "failed"
          : question.claim_until && question.claim_until > now
            ? "running"
            : question.attempts > 0
              ? "retrying"
              : "pending") as QuestionProgress,
  }));
  return {
    // An open order past its end time reads as expired even before the cron
    // settles it, so a returning customer is sent back to the order screen. An
    // order with an open payment attempt never does (R-07): its `payment` shows
    // "checking".
    state: (await orderPastEnd(db, order, input.now)) ? "expired" : order.state,
    completed: mapped.filter((item) => item.status === "completed").length,
    total: 10,
    questions: mapped,
    started_at: order.started_at,
  };
}

/** Spec 018: a question counts as completed once both checks have their
 * final outcome (a failed check is shown in the report, R-20); "failed" only
 * when neither source answered. */
function twoSourceProgress(
  question: OrderQuestionRow,
  now: string,
): QuestionProgress {
  const final = (status: string | null) =>
    status === "done" || status === "exhausted";
  if (final(question.status) && final(question.g_status))
    return question.status === "exhausted" && question.g_status === "exhausted"
      ? "failed"
      : "completed";
  if (question.claim_until && question.claim_until > now) return "running";
  return question.attempts > 0 || question.g_attempts > 0
    ? "retrying"
    : "pending";
}

/* ---------------------------- runner statements --------------------------- */

export async function expireOpenOrders(
  db: SpendDb,
  input: {
    environment: OrderEnvironment;
    mode: OrderMode;
    now: Date;
    limit: number;
  },
): Promise<string[]> {
  const ids = await orderIds(
    db,
    `SELECT id FROM orders WHERE state = 'open' AND paid_at IS NULL AND ${orderPastEndSql("?1")}
       AND environment = ?2 AND mode = ?3 ORDER BY expires_at LIMIT ?4`,
    [iso(input.now), input.environment, input.mode, input.limit],
  );
  const expired: string[] = [];
  for (const id of ids) {
    if (
      await endOrder(db, {
        orderId: id,
        from: ["open"],
        to: "expired",
        // R-07: re-checked inside the ending write itself.
        onlyIfUnpaidPastEnd: true,
        now: () => input.now,
      })
    ) {
      expired.push(id);
    }
  }
  return expired;
}

export async function ordersPastDeadline(
  db: SpendDb,
  input: {
    environment: OrderEnvironment;
    mode: OrderMode;
    now: Date;
    limit: number;
  },
): Promise<string[]> {
  return orderIds(
    db,
    // An order another run holds (for example while it sends the ready email)
    // is not failed under it; the sweep comes back once the lease is free.
    `SELECT id FROM orders WHERE state IN (${ACTIVE_STATES}) AND deadline_at <= ?1
       AND environment = ?2 AND mode = ?3 AND ${NOT_WAITING}
       AND (lease_owner IS NULL OR lease_until <= ?1)
     ORDER BY created_at LIMIT ?4`,
    [iso(input.now), input.environment, input.mode, input.limit],
  );
}

/** R-13: paid orders whose questions were not approved within 7 days of payment
 * (`expires_at` is paid time + 7 days, R-11). A founder test pass is never in
 * this list: it keeps the 2-hour rule. */
export async function paidNotStartedOrders(
  db: SpendDb,
  input: {
    environment: OrderEnvironment;
    mode: OrderMode;
    now: Date;
    limit: number;
  },
): Promise<string[]> {
  return orderIds(
    db,
    `SELECT id FROM orders
     WHERE state = 'open' AND payment_kind IN ('midtrans', 'simulated')
       AND paid_at IS NOT NULL AND expires_at <= ?1
       AND environment = ?2 AND mode = ?3 ORDER BY expires_at LIMIT ?4`,
    [iso(input.now), input.environment, input.mode, input.limit],
  );
}

export async function activeOrders(
  db: SpendDb,
  input: {
    environment: OrderEnvironment;
    mode: OrderMode;
    now: Date;
    limit: number;
  },
): Promise<string[]> {
  // Orders past their deadline never get another paid step (they are failed
  // by `ordersPastDeadline`), and an order another runner holds is skipped so
  // it cannot take a slot. The longest-waiting order goes first (never-stepped
  // first), so a few slow orders cannot hold the slots for ever.
  return orderIds(
    db,
    `SELECT id FROM orders WHERE state IN (${ACTIVE_STATES})
       AND environment = ?1 AND mode = ?2 AND ${NOT_WAITING}
       AND ${PAID_GATE_SQL}
       AND deadline_at > ?3
       AND (lease_owner IS NULL OR lease_until <= ?3)
     ORDER BY last_step_at IS NOT NULL, last_step_at, created_at LIMIT ?4`,
    [input.environment, input.mode, iso(input.now), input.limit],
  );
}

/** Failed orders whose failure email is not yet accepted, within 24 hours of
 * the failure (R-25), and whose last attempt is old enough: attempts back off
 * (2, 4, 8, 16, 32, then 60 minutes). The due test is in SQL (one cutoff time
 * per number of tries), so waiting orders never fill the limit. The order that
 * waited longest since its last attempt goes first, so one failing email cannot
 * block the others. */
export async function failedOrdersNeedingEmail(
  db: SpendDb,
  input: {
    environment: OrderEnvironment;
    mode: OrderMode;
    now: Date;
    limit: number;
  },
): Promise<string[]> {
  const cutoff = (tries: number) =>
    iso(new Date(input.now.getTime() - emailRetryDelayMs(tries)));
  return orderIds(
    db,
    `SELECT id FROM (
       SELECT id, ended_at,
         (SELECT COUNT(*) FROM order_emails e
           WHERE e.order_id = orders.id AND e.kind = 'failure') AS tries,
         (SELECT MAX(e.created_at) FROM order_emails e
           WHERE e.order_id = orders.id AND e.kind = 'failure') AS last_at
       FROM orders
       WHERE state = 'failed' AND environment = ?1 AND mode = ?2 AND ended_at > ?3
         -- R-15: a refund ended this order; the customer already has their money.
         -- Spec 032 R-14: the founder closed it; nobody is told.
         AND (failure_code IS NULL
              OR failure_code NOT IN ('refunded', 'closed_by_founder'))
         AND NOT EXISTS (SELECT 1 FROM order_emails e
                         WHERE e.order_id = orders.id AND e.kind = 'failure'
                           AND e.result = 'accepted'))
     WHERE last_at IS NULL OR last_at <= CASE MIN(tries, 6)
       WHEN 1 THEN ?5 WHEN 2 THEN ?6 WHEN 3 THEN ?7
       WHEN 4 THEN ?8 WHEN 5 THEN ?9 ELSE ?10 END
     ORDER BY last_at IS NOT NULL, last_at, ended_at
     LIMIT ?4`,
    [
      input.environment,
      input.mode,
      iso(new Date(input.now.getTime() - FAILURE_EMAIL_WINDOW_MS)),
      input.limit,
      cutoff(1),
      cutoff(2),
      cutoff(3),
      cutoff(4),
      cutoff(5),
      cutoff(6),
    ],
  );
}

async function orderIds(
  db: SpendDb,
  sql: string,
  values: unknown[],
): Promise<string[]> {
  const { results } = await db
    .prepare(sql)
    .bind(...values)
    .all<{ id: string }>();
  return results.map((row) => row.id);
}

/** R-18: claim the order with an owner token and a lease that expires. */
export async function claimOrderLease(
  db: SpendDb,
  input: { orderId: string; owner: string; now: Date; leaseMs: number },
): Promise<boolean> {
  const result = await db
    .prepare(
      `UPDATE orders SET lease_owner = ?2, lease_until = ?3, last_step_at = ?4
       WHERE id = ?1 AND state IN (${ACTIVE_STATES}) AND ${NOT_WAITING}
         AND ${PAID_GATE_SQL}
         AND deadline_at > ?4
         AND (lease_owner IS NULL OR lease_until <= ?4)`,
    )
    .bind(
      input.orderId,
      input.owner,
      iso(new Date(input.now.getTime() + input.leaseMs)),
      iso(input.now),
    )
    .run();
  return result.meta?.changes === 1;
}

/** Renew before each question claim and each paid call; false means stop. */
export async function renewOrderLease(
  db: SpendDb,
  input: { orderId: string; owner: string; now: Date; leaseMs: number },
): Promise<boolean> {
  const result = await db
    .prepare(
      `UPDATE orders SET lease_until = ?3
       WHERE id = ?1 AND lease_owner = ?2 AND state IN (${ACTIVE_STATES})
         AND ${NOT_WAITING}
         AND (deadline_at IS NULL OR deadline_at > ?4)`,
    )
    .bind(
      input.orderId,
      input.owner,
      iso(new Date(input.now.getTime() + input.leaseMs)),
      iso(input.now),
    )
    .run();
  return result.meta?.changes === 1;
}

export async function releaseOrderLease(
  db: SpendDb,
  input: { orderId: string; owner: string },
): Promise<void> {
  await db
    .prepare(
      `UPDATE orders SET lease_owner = NULL, lease_until = NULL
       WHERE id = ?1 AND lease_owner = ?2`,
    )
    .bind(input.orderId, input.owner)
    .run();
}

/** R-18/R-19: claim one question. The attempt is counted now, so a call cut
 * off mid-flight still counts. Returns the new attempt number, or null. */
export async function claimQuestion(
  db: SpendDb,
  input: {
    orderId: string;
    promptId: string;
    owner: string;
    now: Date;
    claimMs: number;
  },
): Promise<number | null> {
  const row = await db
    .prepare(
      `UPDATE order_questions
       SET claim_owner = ?3, claim_until = ?4, attempts = attempts + 1
       WHERE order_id = ?1 AND prompt_id = ?2 AND status = 'pending'
         AND attempts < ${MAX_ATTEMPTS_PER_QUESTION}
         AND (claim_owner IS NULL OR claim_until <= ?5)
         AND (next_attempt_at IS NULL OR next_attempt_at <= ?5)
         AND EXISTS (SELECT 1 FROM orders
                     WHERE id = ?1 AND state = 'running' AND lease_owner = ?3)
       RETURNING attempts`,
    )
    .bind(
      input.orderId,
      input.promptId,
      input.owner,
      iso(new Date(input.now.getTime() + input.claimMs)),
      iso(input.now),
    )
    .first<{ attempts: number }>();
  return row ? row.attempts : null;
}

export async function saveQuestionDone(
  db: SpendDb,
  input: {
    orderId: string;
    promptId: string;
    owner: string;
    observationJson: string;
  },
): Promise<boolean> {
  const result = await db
    .prepare(
      `UPDATE order_questions
       SET status = 'done', observation_json = ?4, last_failure = NULL,
           claim_owner = NULL, claim_until = NULL
       WHERE order_id = ?1 AND prompt_id = ?2 AND claim_owner = ?3
         AND status = 'pending'`,
    )
    .bind(input.orderId, input.promptId, input.owner, input.observationJson)
    .run();
  return result.meta?.changes === 1;
}

/** An attempt that did not give a usable answer: back to `pending` after a
 * backoff, or `exhausted` when no attempt is left or the failure is final. */
export async function saveQuestionFailure(
  db: SpendDb,
  input: {
    orderId: string;
    promptId: string;
    owner: string;
    exhausted: boolean;
    nextAttemptAt: Date | null;
    failure: string;
    attemptsJson: string;
    /** Nothing was sent (the ledger was unavailable): give the attempt back. */
    refund?: boolean;
  },
): Promise<boolean> {
  const result = await db
    .prepare(
      `UPDATE order_questions
       SET status = ?4, next_attempt_at = ?5, last_failure = ?6, attempts_json = ?7,
           attempts = attempts - ?8, claim_owner = NULL, claim_until = NULL
       WHERE order_id = ?1 AND prompt_id = ?2 AND claim_owner = ?3
         AND status = 'pending'`,
    )
    .bind(
      input.orderId,
      input.promptId,
      input.owner,
      input.exhausted ? "exhausted" : "pending",
      input.nextAttemptAt ? iso(input.nextAttemptAt) : null,
      input.failure,
      input.attemptsJson,
      input.refund ? 1 : 0,
    )
    .run();
  return result.meta?.changes === 1;
}

/** A pending question whose attempts are all used (for example the third
 * attempt was cut off) can never finish: mark it exhausted. */
export async function exhaustSpentQuestions(
  db: SpendDb,
  input: { orderId: string; now: Date },
): Promise<number> {
  const result = await db
    .prepare(
      `UPDATE order_questions SET status = 'exhausted'
       WHERE order_id = ?1 AND status = 'pending'
         AND attempts >= ${MAX_ATTEMPTS_PER_QUESTION}
         AND (claim_owner IS NULL OR claim_until <= ?2)`,
    )
    .bind(input.orderId, iso(input.now))
    .run();
  return result.meta?.changes ?? 0;
}

/* ------------------------- Spec 018: two sources ------------------------- */

/** Which checks of a question are due now: pending, attempts left, its
 * back-off passed (R-14). */
export function dueSources(
  question: OrderQuestionRow,
  now: string,
): { chatgpt: boolean; google: boolean } {
  const due = (status: string | null, attempts: number, next: string | null) =>
    status === "pending" &&
    attempts < MAX_ATTEMPTS_PER_QUESTION &&
    (!next || next <= now);
  return {
    chatgpt: due(question.status, question.attempts, question.next_attempt_at),
    google: due(
      question.g_status,
      question.g_attempts,
      question.g_next_attempt_at,
    ),
  };
}

/** R-14/R-15: claim one question for the checks that are due. Each claimed
 * source counts its attempt now, so a call cut off mid-flight still counts.
 * Returns the new attempt numbers, or null. */
export async function claimQuestionSources(
  db: SpendDb,
  input: {
    orderId: string;
    promptId: string;
    owner: string;
    now: Date;
    claimMs: number;
    chatgpt: boolean;
    google: boolean;
  },
): Promise<{ attempts: number; g_attempts: number } | null> {
  const c = input.chatgpt ? 1 : 0;
  const g = input.google ? 1 : 0;
  if (c + g === 0) return null;
  return db
    .prepare(
      `UPDATE order_questions
       SET claim_owner = ?3, claim_until = ?4,
           attempts = attempts + ?6, g_attempts = g_attempts + ?7
       WHERE order_id = ?1 AND prompt_id = ?2
         AND (claim_owner IS NULL OR claim_until <= ?5)
         AND (?6 = 0 OR (status = 'pending'
              AND attempts < ${MAX_ATTEMPTS_PER_QUESTION}
              AND (next_attempt_at IS NULL OR next_attempt_at <= ?5)))
         AND (?7 = 0 OR (g_status = 'pending'
              AND g_attempts < ${MAX_ATTEMPTS_PER_QUESTION}
              AND (g_next_attempt_at IS NULL OR g_next_attempt_at <= ?5)))
         AND EXISTS (SELECT 1 FROM orders
                     WHERE id = ?1 AND state = 'running' AND lease_owner = ?3)
       RETURNING attempts, g_attempts`,
    )
    .bind(
      input.orderId,
      input.promptId,
      input.owner,
      iso(new Date(input.now.getTime() + input.claimMs)),
      iso(input.now),
      c,
      g,
    )
    .first<{ attempts: number; g_attempts: number }>();
}

/** What one step decided for one source. `refund` gives the attempt back
 * (nothing was sent: the ledger refused or was unavailable). */
export type ChatGptSave = {
  status: "pending" | "done" | "exhausted";
  nextAttemptAt: Date | null;
  failure: string | null;
  attemptsJson: string;
  observationJson: string | null;
  factsJson: string | null;
  refund?: boolean;
};
export type GoogleSave = {
  status: "pending" | "done" | "exhausted";
  nextAttemptAt: Date | null;
  failure: string | null;
  empty: number;
  resultJson: string | null;
  refund?: boolean;
};

/** R-14/R-15: save the step's results for the sources it asked, and free the
 * claim, in one write. A source not asked keeps its columns. */
export async function saveSourceResults(
  db: SpendDb,
  input: {
    orderId: string;
    promptId: string;
    owner: string;
    chatgpt: ChatGptSave | null;
    google: GoogleSave | null;
  },
): Promise<boolean> {
  const c = input.chatgpt;
  const g = input.google;
  const result = await db
    .prepare(
      `UPDATE order_questions SET
         status = CASE WHEN ?4 = 1 THEN ?5 ELSE status END,
         next_attempt_at = CASE WHEN ?4 = 1 THEN ?6 ELSE next_attempt_at END,
         last_failure = CASE WHEN ?4 = 1 THEN ?7 ELSE last_failure END,
         attempts_json = CASE WHEN ?4 = 1 THEN ?8 ELSE attempts_json END,
         observation_json = CASE WHEN ?4 = 1 THEN ?9 ELSE observation_json END,
         c_facts_json = CASE WHEN ?4 = 1 THEN ?10 ELSE c_facts_json END,
         attempts = attempts - CASE WHEN ?4 = 1 THEN ?11 ELSE 0 END,
         g_status = CASE WHEN ?12 = 1 THEN ?13 ELSE g_status END,
         g_next_attempt_at = CASE WHEN ?12 = 1 THEN ?14 ELSE g_next_attempt_at END,
         g_last_failure = CASE WHEN ?12 = 1 THEN ?15 ELSE g_last_failure END,
         g_empty = CASE WHEN ?12 = 1 THEN ?16 ELSE g_empty END,
         g_result_json = CASE WHEN ?12 = 1 THEN ?17 ELSE g_result_json END,
         g_attempts = g_attempts - CASE WHEN ?12 = 1 THEN ?18 ELSE 0 END,
         claim_owner = NULL, claim_until = NULL
       WHERE order_id = ?1 AND prompt_id = ?2 AND claim_owner = ?3`,
    )
    .bind(
      input.orderId,
      input.promptId,
      input.owner,
      c ? 1 : 0,
      c?.status ?? null,
      c?.nextAttemptAt ? iso(c.nextAttemptAt) : null,
      c?.failure ?? null,
      c?.attemptsJson ?? "[]",
      c?.observationJson ?? null,
      c?.factsJson ?? null,
      c?.refund ? 1 : 0,
      g ? 1 : 0,
      g?.status ?? null,
      g?.nextAttemptAt ? iso(g.nextAttemptAt) : null,
      g?.failure ?? null,
      g?.empty ?? 0,
      g?.resultJson ?? null,
      g?.refund ? 1 : 0,
    )
    .run();
  return result.meta?.changes === 1;
}

/** A pending check whose attempts are all used (its last call was cut off)
 * can never finish: it is failed (R-20). One write for both sources. */
export async function exhaustSpentSources(
  db: SpendDb,
  input: { orderId: string; now: Date },
): Promise<number> {
  const result = await db
    .prepare(
      `UPDATE order_questions SET
         status = CASE WHEN status = 'pending'
           AND attempts >= ${MAX_ATTEMPTS_PER_QUESTION} THEN 'exhausted' ELSE status END,
         g_status = CASE WHEN g_status = 'pending'
           AND g_attempts >= ${MAX_ATTEMPTS_PER_QUESTION} THEN 'exhausted' ELSE g_status END
       WHERE order_id = ?1 AND (claim_owner IS NULL OR claim_until <= ?2)
         AND ((status = 'pending' AND attempts >= ${MAX_ATTEMPTS_PER_QUESTION})
           OR (g_status = 'pending' AND g_attempts >= ${MAX_ATTEMPTS_PER_QUESTION}))`,
    )
    .bind(input.orderId, iso(input.now))
    .run();
  return result.meta?.changes ?? 0;
}

/** Spec 018: once every check of all ten questions has its final outcome,
 * the order moves to `reporting` (the R-19 gate is checked first). */
export async function moveTwoSourceToReporting(
  db: SpendDb,
  orderId: string,
): Promise<boolean> {
  const result = await db
    .prepare(
      `UPDATE orders SET state = 'reporting'
       WHERE id = ?1 AND state = 'running'
         AND (SELECT COUNT(*) FROM order_questions
              WHERE order_id = ?1 AND status IN ('done', 'exhausted')
                AND g_status IN ('done', 'exhausted')) = 10`,
    )
    .bind(orderId)
    .run();
  return result.meta?.changes === 1;
}

/** R-20: after ten saved results the order moves to `reporting`. */
export async function moveToReporting(
  db: SpendDb,
  orderId: string,
): Promise<boolean> {
  const result = await db
    .prepare(
      `UPDATE orders SET state = 'reporting'
       WHERE id = ?1 AND state = 'running'
         AND (SELECT COUNT(*) FROM order_questions
              WHERE order_id = ?1 AND status = 'done') = 10`,
    )
    .bind(orderId)
    .run();
  return result.meta?.changes === 1;
}

/** R-19: report attempts are stored in D1 and checked from there. Returns the
 * attempt number, or null when none is left. */
export async function claimReportAttempt(
  db: SpendDb,
  input: { orderId: string; owner: string },
): Promise<number | null> {
  const row = await db
    .prepare(
      `UPDATE orders SET report_attempts = report_attempts + 1
       WHERE id = ?1 AND state = 'reporting' AND lease_owner = ?2
         AND report_json IS NULL AND report_attempts < ${MAX_REPORT_ATTEMPTS}
       RETURNING report_attempts`,
    )
    .bind(input.orderId, input.owner)
    .first<{ report_attempts: number }>();
  return row ? row.report_attempts : null;
}

/** Nothing was sent (the ledger was unavailable): give the attempt back. */
export async function refundReportAttempt(
  db: SpendDb,
  input: { orderId: string; owner: string },
): Promise<void> {
  await db
    .prepare(
      `UPDATE orders SET report_attempts = report_attempts - 1
       WHERE id = ?1 AND lease_owner = ?2 AND report_attempts > 0`,
    )
    .bind(input.orderId, input.owner)
    .run();
}

/** R-20: the saved report never changes. `completed_at` is the moment it is
 * saved (R-23); the link works 12 months after it. A founder-approved
 * correction adds a version beside it and leaves it as saved (Spec 026 C-01,
 * report-corrections.ts). */
export async function saveReport(
  db: SpendDb,
  input: {
    orderId: string;
    owner: string;
    reportJson: string;
    now: Date;
    /** Spec 021 B-08: the pages kept once the report is saved (addresses
     * only); null leaves the column as it is. */
    pagesJson?: string | null;
  },
): Promise<boolean> {
  const completed = new Date(input.now);
  const linkEnds = new Date(completed);
  linkEnds.setUTCMonth(linkEnds.getUTCMonth() + 12);
  const result = await db
    .prepare(
      `UPDATE orders SET report_json = ?3, completed_at = ?4, link_expires_at = ?5,
         pages_json = COALESCE(?6, pages_json)
       WHERE id = ?1 AND state = 'reporting' AND lease_owner = ?2
         AND report_json IS NULL`,
    )
    .bind(
      input.orderId,
      input.owner,
      input.reportJson,
      iso(completed),
      iso(linkEnds),
      input.pagesJson ?? null,
    )
    .run();
  return result.meta?.changes === 1;
}

/** Spec 021 B-08: saves the order's pages (a reading's marker or its
 * result) while the order is still reporting, has no report, and the lease
 * is ours. */
export async function savePages(
  db: SpendDb,
  input: { orderId: string; owner: string; pagesJson: string },
): Promise<boolean> {
  const result = await db
    .prepare(
      `UPDATE orders SET pages_json = ?3
       WHERE id = ?1 AND state = 'reporting' AND lease_owner = ?2
         AND report_json IS NULL`,
    )
    .bind(input.orderId, input.owner, input.pagesJson)
    .run();
  return result.meta?.changes === 1;
}

/** The own site's pages read at the paid website reading (step 3, founder
 * decision 2026-10-28), saved while the order is open and has no pages yet,
 * for its report's pages step to build on. */
export async function saveOwnPages(
  db: SpendDb,
  input: { orderId: string; pagesJson: string },
): Promise<void> {
  await db
    .prepare(
      `UPDATE orders SET pages_json = ?2
       WHERE id = ?1 AND state = 'open' AND pages_json IS NULL`,
    )
    .bind(input.orderId, input.pagesJson)
    .run();
}

/** R-24: each send of the ready email makes a new secret and replaces the
 * stored hash in the same write. Only the hash is stored. */
export async function replaceLinkHash(
  db: SpendDb,
  input: { orderId: string; linkHash: string },
): Promise<boolean> {
  const result = await db
    .prepare(
      `UPDATE orders SET link_hash = ?2
       WHERE id = ?1 AND state = 'reporting' AND report_json IS NOT NULL
         AND link_off = 0`,
    )
    .bind(input.orderId, input.linkHash)
    .run();
  return result.meta?.changes === 1;
}

export async function recordEmail(
  db: SpendDb,
  input: {
    orderId: string;
    kind: "ready" | "failure";
    attempt: number;
    idempotencyKey: string;
    accepted: boolean;
    messageId: string | null;
    now: Date;
  },
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO order_emails
         (id, order_id, kind, attempt, idempotency_key, result, provider_message_id, created_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)`,
    )
    .bind(
      crypto.randomUUID(),
      input.orderId,
      input.kind,
      input.attempt,
      input.idempotencyKey,
      input.accepted ? "accepted" : "failed",
      input.messageId,
      iso(input.now),
    )
    .run();
}

/** The sends so far for one kind of email: the next attempt number, and when
 * the last attempt was made and how many failed, so a retry can back off. */
export async function emailHistory(
  db: SpendDb,
  input: { orderId: string; kind: "ready" | "failure" },
): Promise<{
  next: number;
  failed: number;
  accepted: number;
  lastAt: Date | null;
}> {
  const row = await db
    .prepare(
      `SELECT COALESCE(MAX(attempt), 0) + 1 AS next,
              COALESCE(SUM(result = 'failed'), 0) AS failed,
              COALESCE(SUM(result = 'accepted'), 0) AS accepted,
              MAX(created_at) AS last_at
       FROM order_emails WHERE order_id = ?1 AND kind = ?2`,
    )
    .bind(input.orderId, input.kind)
    .first<{
      next: number;
      failed: number;
      accepted: number;
      last_at: string | null;
    }>();
  return {
    next: row?.next ?? 1,
    failed: row?.failed ?? 0,
    accepted: row?.accepted ?? 0,
    lastAt: row?.last_at ? new Date(row.last_at) : null,
  };
}

/** True when the last failed attempt is too recent for another one (backoff). */
export function emailBackingOff(
  history: { failed: number; lastAt: Date | null },
  now: Date,
): boolean {
  return (
    history.lastAt !== null &&
    history.lastAt.getTime() + emailRetryDelayMs(history.failed) > now.getTime()
  );
}

/** A saved report as the report page reads it, with its order's id. */
export type SavedReportRow = {
  order_id: string;
  /** Spec 026 C-02: the latest version (a correction's, when there is one). */
  report_json: string;
  intake_json: string;
  observations: string[];
  mode: OrderMode;
  /** Spec 026 C-02, C-03: the correction the report serves, for its notice
   * line on the web page and the PDF; null for a report never corrected. */
  correction: ReportCorrectionNotice | null;
  /** Spec 032 R-15: the clinic report version Kirim released; null for any
   * other report. */
  release_version: string | null;
};

/** R-24/R-26: the saved report behind a link secret. Only the secret's hash is
 * compared. A wrong, expired or switched-off secret all give null, so the
 * caller cannot tell them apart. No provider is involved. */
export async function reportForLink(
  db: SpendDb,
  input: { linkHash: string; environment: OrderEnvironment; now: Date },
): Promise<SavedReportRow | null> {
  return savedReport(db, "link_hash = ?1", input.linkHash, input);
}

/** Spec 021 P-02: the same saved report by order id, for a spent print code.
 * The link must still work (not expired, not switched off). */
export async function reportForOrder(
  db: SpendDb,
  input: { orderId: string; environment: OrderEnvironment; now: Date },
): Promise<SavedReportRow | null> {
  return savedReport(db, "id = ?1", input.orderId, input);
}

async function savedReport(
  db: SpendDb,
  match: "link_hash = ?1" | "id = ?1",
  key: string,
  input: { environment: OrderEnvironment; now: Date },
): Promise<SavedReportRow | null> {
  const order = await db
    .prepare(
      `SELECT id, report_json, intake_json, mode, release_version FROM orders
       WHERE ${match} AND link_off = 0 AND report_json IS NOT NULL
         AND link_expires_at > ?2 AND environment = ?3`,
    )
    .bind(key, iso(input.now), input.environment)
    .first<{
      id: string;
      report_json: string;
      intake_json: string;
      mode: OrderMode;
      release_version: string | null;
    }>();
  if (!order) return null;
  const questions = await listQuestions(db, order.id);
  // Spec 026 C-02: a corrected report is read at its latest version; the
  // order's own report_json stays the first version.
  const correction = await latestCorrection(db, order.id);
  return {
    order_id: order.id,
    report_json: correction?.report_json ?? order.report_json,
    intake_json: order.intake_json,
    observations: questions.flatMap((question) =>
      question.observation_json ? [question.observation_json] : [],
    ),
    mode: order.mode,
    correction: correction ? correctionNotice(correction) : null,
    release_version: order.release_version ?? null,
  };
}

/** R-32 `off`: the link stops working; the order state does not change. */
export async function switchLinkOff(
  db: SpendDb,
  orderId: string,
): Promise<boolean> {
  const result = await db
    .prepare("UPDATE orders SET link_off = 1 WHERE id = ?1")
    .bind(orderId)
    .run();
  return result.meta?.changes === 1;
}

/** R-32 `resend`: a new secret replaces the stored hash, in the same write, for
 * any order with a saved report (also one already delivered or failed). A link
 * the founder switched off is switched on again by an explicit resend: the old
 * secret stays dead either way. */
export async function replaceLinkHashForSupport(
  db: SpendDb,
  input: { orderId: string; linkHash: string; now: Date },
): Promise<boolean> {
  const result = await db
    .prepare(
      `UPDATE orders SET link_hash = ?2, link_off = 0
       WHERE id = ?1 AND report_json IS NOT NULL AND link_expires_at > ?3
       RETURNING id`,
    )
    .bind(input.orderId, input.linkHash, iso(input.now))
    .first<{ id: string }>();
  // RETURNING, not meta.changes: `wrangler d1 execute --local` reports no
  // change count.
  return result !== null;
}

/** Spec 016 R-08: the prepared website reading is saved on the order the first
 * time it succeeds, so a repeated request never pays for it again. */
export async function savePreparedReading(
  db: SpendDb,
  input: { orderId: string; preparedJson: string },
): Promise<void> {
  await db
    .prepare(
      `UPDATE orders SET prepared_json = ?2
       WHERE id = ?1 AND state = 'open' AND prepared_json IS NULL`,
    )
    .bind(input.orderId, input.preparedJson)
    .run();
}

/** Spec 018 R-07: discovery runs at most twice per order. */
export const MAX_DISCOVERY_RUNS = 2;

/** Spec 018 R-07: saves a discovery pool on an open order and counts the
 * run. False when the order is not open or has used both runs. */
export async function saveDiscoveryPool(
  db: SpendDb,
  input: { orderId: string; poolJson: string; key: string },
): Promise<boolean> {
  const result = await db
    .prepare(
      `UPDATE orders
       SET discovery_json = ?2, discovery_key = ?3,
           discovery_runs = discovery_runs + 1
       WHERE id = ?1 AND state = 'open' AND discovery_runs < ?4`,
    )
    .bind(input.orderId, input.poolJson, input.key, MAX_DISCOVERY_RUNS)
    .run();
  return result.meta?.changes === 1;
}

/** Spec 018 R-07: the ten questions the writer returned and their
 * server-owned origins, re-checked when the customer approves. */
export async function saveGeneratedQuestions(
  db: SpendDb,
  input: { orderId: string; questionsJson: string },
): Promise<void> {
  await db
    .prepare(
      `UPDATE orders SET questions_json = ?2
       WHERE id = ?1 AND state = 'open'`,
    )
    .bind(input.orderId, input.questionsJson)
    .run();
}
