/**
 * Spec 032 R-09, R-14: "menunggu Yasir". A `fakta` recipe test order that
 * the engine cannot finish, or whose report is ready, waits here for the
 * founder instead of failing or being sent. Since PR 6b-2 of the gold
 * recipe port a gold recipe ("emas") test order waits here too, and
 * Lanjutkan never raises its USD 10 cap (`resumeFromQueue`). Since PR 7a
 * the founder can read its finished report on the card, as two documents,
 * and print both as proofs (`emas/kartu.ts`, `emas/versi.ts`,
 * `emas/bukti-pdf.ts`). Since PR 7b he gives his verdict on the version
 * (`emas/putusan.ts`) and Kirim releases it, only through its own gate
 * (`emas/kirim.ts`: READY passed, the latest proof print of both PDFs
 * opened, or since PR 8 the founder chose "Kirim tanpa PDF" after a proof
 * print failed, and the verdict is "layak kirim"). It keeps its state (running or
 * reporting); `release_status` (migration 0019) takes it out of the runner,
 * the deadline sweep, the lease and paid calls (store.ts, spend-ledger.ts).
 * The founder decides on the review card (/uji/klinik/tinjau/<nomor>):
 * Kirim (R-15), Lanjutkan, Ke bengkel or Tutup. Kirim releases the version
 * the card showed: one link and one email for that version, whatever is
 * retried (runner.ts `sendReleasedClinicReport`).
 */
import {
  endOrder,
  usdToUnits,
  SPEND_UNITS_PER_USD,
  type SpendDb,
} from "../spending/spend-ledger";
import { newLinkSecret, sha256Hex } from "../orders/link-secret";
import type { OrderEnvironment, OrderMode } from "../orders/store";
import { noticeStatement, type NoticeInput } from "../payments/notices";
import { countingRuleOf } from "./fact-book";
import type { NameFormsReview } from "./fakta-case";
import { perluJalanBaru } from "./emas/gerbang";
import { kartuEmas, type KartuEmas } from "./emas/kartu";
import { gerbangKirim, rilisEmas, type GerbangKirim } from "./emas/kirim";
import { parseClinicIntake, usesReleaseQueue } from "./intake";
import type { ClassifiedForm, NameFormsRecord } from "./name-forms";
import {
  failedCallsOf,
  l3NextOf,
  type FaktaSavedReport,
  type HasilR08,
  type PanggilanGagal,
  type Saran,
} from "./fakta-report";
import { uraiMasalah } from "./periksa";
import { proofRecord, type ProofRecord } from "./proof-pdf";
import { getRecord, putRecord } from "./records";
import type { SavedReport } from "./report-steps";

/** Why an order waits. `report_done`: the report is ready for review. */
export type ReleaseReason =
  | "clinic_data_missing"
  | "order_limit"
  /** R-10: the room left at the case freeze cannot cover the report half. */
  | "budget_short"
  /** R-03: the name form classifier failed three times (a gold recipe
   * order: twice, then once more per Lanjutkan). */
  | "name_forms_failed"
  /** R-11: the frozen case (data, saved times or brands) changed. */
  | "case_changed"
  | "clinic_step_failed"
  | "deadline"
  | "region_mismatch"
  | "report_held"
  | "report_done"
  | (string & {});

/** R-14: the reasons Lanjutkan raises the limit for ("jatah habis"): the
 * order limit, and too little room at the case freeze (R-10). */
const LIMIT_REASONS: readonly string[] = ["order_limit", "budget_short"];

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
 * order that is not waiting already; true when this call moved it. The
 * founder's notice, when given, rides in the same batch and is written only
 * when this entry was made, so an order never waits without its notice. */
export async function queueForFounder(
  db: SpendDb,
  input: {
    orderId: string;
    reason: ReleaseReason;
    now: Date;
    notice?: NoticeInput;
  },
): Promise<boolean> {
  const at = input.now.toISOString();
  const results = await db.batch([
    db
      .prepare(
        `UPDATE orders
         SET release_status = 'awaiting', release_reason = ?2, release_since = ?3
         WHERE id = ?1 AND state IN ('running', 'reporting')
           AND release_status IS NULL`,
      )
      .bind(input.orderId, input.reason, at),
    ...(input.notice
      ? [
          noticeStatement(db, input.notice, {
            sql: `EXISTS (SELECT 1 FROM orders WHERE id = ?6
                          AND release_status = 'awaiting'
                          AND release_reason = ?7 AND release_since = ?8)`,
            values: [input.orderId, input.reason, at],
          }),
        ]
      : []),
  ]);
  return results[0]?.meta?.changes === 1;
}

export type ResumeResult =
  /** The order runs again from its last saved step. */
  | "resumed"
  /** It stopped at the order limit and the day's cap has no room for the
   * raise: it keeps waiting. */
  | "cap_full"
  /** It stopped at the order limit after the one raise was used (R-14: the
   * limit goes up once, to at most USD 20): it keeps waiting, for Ke bengkel
   * or Tutup. */
  | "limit_used"
  /** A gold recipe ("emas") order that waits at its USD 10 cap
   * (`EMAS_CAP_REASONS`): Lanjutkan never raises the cap, so it keeps
   * waiting, for Ke bengkel or Tutup (the founder, 11 December 2026). */
  | "emas_cap"
  /** It was not waiting (a second click, or already closed). */
  | "not_waiting";

/** The stored recipe of an order row, in SQL (`intake_json`'s `recipe`);
 * the empty string when the intake is missing or not JSON. */
const RECIPE_SQL = `COALESCE(CASE WHEN json_valid(intake_json)
  THEN json_extract(intake_json, '$.recipe') END, '')`;

/** Gold recipe port, PR 6b-2: the reasons a gold recipe order waits at its
 * cap. `order_limit`: the ledger refused a call that would pass the order's
 * hold. `budget_short`: the room left at the case freeze cannot cover the
 * report. `emas_batas`: a recipe call's ceiling would pass USD 10. For such
 * an order Lanjutkan changes nothing: the wait stays a wait. */
export const EMAS_CAP_REASONS: readonly string[] = [
  "order_limit",
  "budget_short",
  "emas_batas",
];

/**
 * Lanjutkan (R-14): the order runs again from its last saved step, with a
 * new deadline. When it stopped at the order limit, the limit goes up once by
 * USD 10, to at most USD 20, and only if the day's cap has room for the
 * raise. One batch, so a double click or a retry changes nothing more: the
 * second batch finds the order no longer waiting.
 *
 * Gold recipe port, PR 6b-2: the raise is a `fakta` order's only. It is
 * written only when the stored recipe is `fakta` (the check is in the
 * statement itself), so a gold recipe order's hold stays at the USD 10 it
 * reserved at intake, and every call of that order, data steps and name
 * classifier included, stays inside it (the ledger's own hold check). A
 * gold recipe order that waits at its cap keeps waiting (`emas_cap`); any
 * other wait of it runs again, as `langkahEmas` defines.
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
         WHERE id = ?1 AND release_status = 'awaiting' AND release_version IS NULL
           AND release_reason IN ('order_limit', 'budget_short') AND release_extra_usd = 0
           AND state IN ('running', 'reporting')
           AND ${RECIPE_SQL} = 'fakta'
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
    // 3. Run again. An order stopped at the order limit runs again only
    // when step 1 raised its limit in this batch: without more room it would
    // stop again at once.
    db
      .prepare(
        `UPDATE orders
         SET release_status = NULL, release_reason = NULL, release_since = NULL,
             release_resumed_at = ?2,
             deadline_at = MAX(COALESCE(deadline_at, ?3), ?3)
         WHERE id = ?1 AND release_status = 'awaiting' AND release_version IS NULL
           AND state IN ('running', 'reporting')
           AND (COALESCE(release_reason, '') NOT IN ('order_limit', 'budget_short')
                OR release_resumed_at = ?2)
           AND NOT (${RECIPE_SQL} = 'emas'
                    AND COALESCE(release_reason, '') IN (${EMAS_CAP_REASONS.map((r) => `'${r}'`).join(", ")}))`,
      )
      .bind(input.orderId, at, deadline),
  ]);
  if (results[2]?.meta?.changes === 1) return "resumed";
  const row = await db
    .prepare(
      `SELECT release_status, release_reason, release_extra_usd,
              ${RECIPE_SQL} AS recipe
       FROM orders WHERE id = ?1`,
    )
    .bind(input.orderId)
    .first<{
      release_status: string | null;
      release_reason: string | null;
      release_extra_usd: number;
      recipe: string;
    }>();
  if (
    row?.release_status === "awaiting" &&
    row.recipe === "emas" &&
    EMAS_CAP_REASONS.includes(row.release_reason ?? "")
  )
    return "emas_cap";
  if (
    row?.release_status !== "awaiting" ||
    !LIMIT_REASONS.includes(row.release_reason ?? "")
  )
    return "not_waiting";
  return row.release_extra_usd > 0 ? "limit_used" : "cap_full";
}

export type BuildApproval =
  /** The build was approved for this wait and the order runs again. */
  | "build_approved"
  /** The order does not wait for a build approval, or not for this entry
   * into the queue (a repeated click, a card opened before another wait):
   * nothing was approved. */
  | "not_waiting"
  /** The build named is not the one the order waits on, or no longer the
   * one that is running (a stale card, a deploy since): nothing was
   * approved. */
  | "build_changed"
  /** PR 6b-3 (292b-N1): what the order has left is below what a full new
   * run needs (`perluJalanBaru`). Under the new build every paid step is
   * made again, so the approval would end an order that can still finish
   * on its own build. Nothing was approved; the wait is as it was. */
  | "build_kurang";

/**
 * Gold recipe port, PR 6b-2 (Astra's critique of 12 December, point 2,
 * "accidental paid replay"): the founder approves going on under a new
 * build. Under it every call of the recipe is made, and paid, again, so
 * the approval is bound to exactly what he was shown:
 *
 * - the order: it must be waiting with `emas_build_beda`, in this very
 *   entry into the queue (`since`);
 * - the build: the one named must be the build that wait recorded as
 *   running (its `e-tunggu`), and the build this server runs now.
 *
 * The approval and the order's going on are ONE batch, both guarded on
 * that wait: the approval is written only while the order waits so, and
 * the order runs again only when the approval is on record. A second
 * click, or a click from a card opened before another wait or another
 * deploy, finds the wait gone or the build changed, writes nothing, and
 * starts nothing.
 */
export async function approveBuildFromQueue(
  db: SpendDb,
  input: {
    orderId: string;
    /** The build the card showed as running, sent back by the card. */
    build: string;
    /** The entry into the queue the card showed (`release_since`). */
    since: string;
    /** The build this server runs (`buildIdUntuk`); null: none. */
    running: string | null;
    now: Date;
    deadlineMs: number;
  },
): Promise<BuildApproval> {
  const waiting = await db
    .prepare(
      `SELECT release_since FROM orders
       WHERE id = ?1 AND release_status = 'awaiting'
         AND release_reason = 'emas_build_beda' AND release_version IS NULL
         AND state IN ('running', 'reporting') AND ${RECIPE_SQL} = 'emas'`,
    )
    .bind(input.orderId)
    .first<{ release_since: string | null }>();
  if (!waiting || !input.since || waiting.release_since !== input.since)
    return "not_waiting";
  const shown = await emasWait(db, input.orderId);
  if (
    !input.build ||
    input.build !== input.running ||
    shown?.code !== "emas_build_beda" ||
    shown.build?.berjalan !== input.build
  )
    return "build_changed";
  // PR 6b-3 (292b-N1): an approval the order cannot pay for is refused,
  // and the wait is left exactly as it is. The gate before the new build's
  // first paid step asks the same question with the same reckoning
  // (`gerbangEmas`), so an approval given here is not refused there.
  if ((await perluJalanBaru(db, input.orderId)).cukup === false)
    return "build_kurang";
  const at = input.now.toISOString();
  const deadline = new Date(
    input.now.getTime() + input.deadlineMs,
  ).toISOString();
  const results = await db.batch([
    db
      .prepare(
        `INSERT OR IGNORE INTO clinic_records
           (order_id, kind, item, body, cost_usd, ms, created_at)
         SELECT ?1, 'e-build-setuju', ?2, ?3, 0, 0, ?4
         WHERE EXISTS (SELECT 1 FROM orders
                       WHERE id = ?1 AND release_status = 'awaiting'
                         AND release_reason = 'emas_build_beda'
                         AND release_since = ?5 AND release_version IS NULL
                         AND state IN ('running', 'reporting'))`,
      )
      .bind(
        input.orderId,
        input.build,
        JSON.stringify({ build: input.build, since: input.since }),
        at,
        input.since,
      ),
    db
      .prepare(
        `UPDATE orders
         SET release_status = NULL, release_reason = NULL, release_since = NULL,
             release_resumed_at = ?2,
             deadline_at = MAX(COALESCE(deadline_at, ?3), ?3)
         WHERE id = ?1 AND release_status = 'awaiting'
           AND release_reason = 'emas_build_beda' AND release_since = ?4
           AND release_version IS NULL AND state IN ('running', 'reporting')
           AND EXISTS (SELECT 1 FROM clinic_records
                       WHERE order_id = ?1 AND kind = 'e-build-setuju'
                         AND item = ?5)`,
      )
      .bind(input.orderId, at, deadline, input.since, input.build),
  ]);
  return results[1]?.meta?.changes === 1 ? "build_approved" : "not_waiting";
}

/** The last wait a gold recipe order's step saved (`e-tunggu`): its code,
 * its reason in words, the call it waits on, and for `emas_build_beda` the
 * two builds. Null: none saved. */
export type EmasWait = {
  at: string;
  code: string;
  alasan: string;
  langkah: string | null;
  build: { asal: string; berjalan: string } | null;
};

export async function emasWait(
  db: SpendDb,
  orderId: string,
): Promise<EmasWait | null> {
  const row = await db
    .prepare(
      `SELECT item, body FROM clinic_records
       WHERE order_id = ?1 AND kind = 'e-tunggu'
       ORDER BY item DESC LIMIT 1`,
    )
    .bind(orderId)
    .first<{ item: string; body: string }>();
  if (!row) return null;
  const b = JSON.parse(row.body) as {
    code?: unknown;
    alasan?: unknown;
    langkah?: unknown;
    build?: { asal?: unknown; berjalan?: unknown };
  };
  return {
    at: row.item,
    code: typeof b.code === "string" ? b.code : "",
    alasan: typeof b.alasan === "string" ? b.alasan : "",
    langkah: typeof b.langkah === "string" ? b.langkah : null,
    build:
      typeof b.build?.asal === "string" && typeof b.build.berjalan === "string"
        ? { asal: b.build.asal, berjalan: b.build.berjalan }
        : null,
  };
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
       WHERE id = ?1 AND release_status = 'awaiting' AND release_version IS NULL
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
    // A version released by Kirim whose email was never accepted: its link
    // stops working and its pending secret goes.
    clearUndeliveredLink: true,
    alsoRun: [
      db
        .prepare(
          `UPDATE orders SET release_link_pending = NULL
           WHERE id = ?1 AND state = 'failed'
             AND release_link_pending IS NOT NULL`,
        )
        .bind(input.orderId),
    ],
    now: () => input.now,
  });
}

/** The saved report record and its version: the first 16 hex characters of
 * the SHA-256 of the stored body, so any change to the record is a new
 * version. Null when there is no report yet. */
export async function reportRecord(
  db: SpendDb,
  orderId: string,
): Promise<{ version: string; report: SavedReport } | null> {
  const row = await db
    .prepare(
      `SELECT body FROM clinic_records
       WHERE order_id = ?1 AND kind = 'report' AND item = ''`,
    )
    .bind(orderId)
    .first<{ body: string }>();
  if (!row) return null;
  const report = JSON.parse(row.body) as SavedReport;
  if (typeof report?.title !== "string" || typeof report.markdown !== "string")
    return null;
  return { version: (await sha256Hex(row.body)).slice(0, 16), report };
}

/**
 * Spec 032 R-08, R-15 (PR E2): Kirim needs the version on the card to have
 * passed the code checks (its R-08 result is saved inside the report body,
 * so it belongs to that version) and its PDF to have been printed and
 * opened with both appendices (`report-pdf` record of that version). A
 * report without an R-08 result (one the E5 report half made for a
 * `fakta` order before PR E5b) cannot be sent.
 */
export function releaseChecksPassed(input: {
  releaseStatus: string | null;
  reason: string | null;
  report: SavedReport | null;
  pdf: ProofRecord | null;
}): boolean {
  return (
    input.releaseStatus === "awaiting" &&
    input.reason === "report_done" &&
    r08Of(input.report)?.passed === true &&
    input.pdf?.ok === true
  );
}

/** The R-08 result saved in a report body, or null when it has none. */
export function r08Of(report: SavedReport | null): HasilR08 | null {
  const r = (report as Partial<FaktaSavedReport> | null)?.periksa;
  return r && typeof r.passed === "boolean" && Array.isArray(r.problems)
    ? r
    : null;
}

export type ReleaseResult =
  /** This call released the version: saved, with its link made. */
  | "released"
  /** The same version was released before (a second click, or a retry
   * after the email failed): the same link and email are sent again. */
  | "already_released"
  /** The saved report is not the version the card showed. */
  | "version_changed"
  /** Nothing to release: not waiting with a finished report (for a gold
   * recipe order: its own gate is not passed). */
  | "not_ready";

/** Gold recipe port: the two release actions of a `fakta` report that do
 * not exist for a gold recipe ("emas") order, "Cetak ulang PDF" and
 * "Setujui" (which assembles a fakta report again). They are refused for
 * it before anything is read or prepared. (PR 6b-2 refused them, and
 * Kirim, as `emas_belum_kirim`. Since PR 7b Kirim goes through the gold
 * recipe's own gate, `rilisEmas`; these two stay refused.) */
export const EMAS_BUKAN_AKSI = "emas_bukan_aksi";

/** The stored recipe of an order (`intake_json`), or null. */
async function storedRecipe(
  db: SpendDb,
  orderId: string,
): Promise<string | null> {
  const row = await db
    .prepare(`SELECT intake_json FROM orders WHERE id = ?1`)
    .bind(orderId)
    .first<{ intake_json: string | null }>();
  return parseClinicIntake(row?.intake_json)?.recipe ?? null;
}

/** The link of a released report works 12 months, as any report's. */
function linkEnds(now: Date): Date {
  const ends = new Date(now);
  ends.setUTCMonth(ends.getUTCMonth() + 12);
  return ends;
}

/**
 * Kirim (R-15): releases exactly the version the card showed. In one write
 * the report is saved on the order as that version and its link secret is
 * made, once: the hash for the report page, and the secret itself until the
 * email service accepts the email (`release_link_pending`). A second Kirim,
 * a double click or a retry finds the version released and changes nothing;
 * the email is then sent again with the stored secret and the same key.
 */
export async function releaseVersion(
  db: SpendDb,
  input: { orderId: string; version: string; now: Date },
): Promise<ReleaseResult> {
  // Gold recipe port, PR 7b: a gold recipe order is released only by its
  // own write, through its own gate (`rilisEmas`). Nothing below is read
  // or written for it: the write below refuses a stored recipe of `emas`
  // by itself as well.
  if ((await storedRecipe(db, input.orderId)) === "emas")
    return rilisEmas(db, input);
  const current = await reportRecord(db, input.orderId);
  if (!current) return "not_ready";
  if (current.version !== input.version) return "version_changed";
  // R-08: only a version that passed the code checks; the PDF of that
  // version is re-checked by the write itself.
  if (r08Of(current.report)?.passed !== true) return "not_ready";
  // The write itself re-checks what `releaseChecksPassed` reads (waiting,
  // `report_done`, the opened PDF of this version), so a decision taken
  // meanwhile is never overridden.
  const secret = newLinkSecret();
  const { report } = current;
  const result = await db
    .prepare(
      `UPDATE orders
       SET report_json = ?3, completed_at = ?4, link_expires_at = ?5,
           link_hash = ?6, release_link_pending = ?7, release_version = ?2
       WHERE id = ?1 AND state = 'reporting' AND release_status = 'awaiting'
         AND release_reason = 'report_done' AND report_json IS NULL
         AND release_version IS NULL AND link_off = 0
         AND ${RECIPE_SQL} != 'emas'
         AND EXISTS (SELECT 1 FROM clinic_records
                     WHERE order_id = ?1 AND kind = 'report-pdf' AND item = ?2
                       AND json_extract(body, '$.ok') = 1)`,
    )
    .bind(
      input.orderId,
      input.version,
      JSON.stringify({
        kind: "clinic-v1",
        title: report.title,
        markdown: report.markdown,
        ...(report.overview ? { overview: report.overview } : {}),
      }),
      input.now.toISOString(),
      linkEnds(input.now).toISOString(),
      await sha256Hex(secret),
      secret,
    )
    .run();
  if (result.meta?.changes === 1) return "released";
  const row = await db
    .prepare(
      `SELECT state, release_status, release_version FROM orders WHERE id = ?1`,
    )
    .bind(input.orderId)
    .first<{
      state: string;
      release_status: string | null;
      release_version: string | null;
    }>();
  if (!row?.release_version) return "not_ready";
  if (row.release_version !== input.version) return "version_changed";
  return row.state === "reporting" && row.release_status === "awaiting"
    ? "already_released"
    : "not_ready";
}

export type ReviewDecision =
  | "kirim"
  | "lanjutkan"
  | "bengkel"
  | "tutup"
  /** Gold recipe: going on under a new build was approved. */
  | "setujui_build";

/** R-09: the card was opened with a valid code while the order waits. Once
 * per entry into the queue (`since`): later openings keep the first time. */
export async function recordCardOpened(
  db: SpendDb,
  input: { orderId: string; since: string; now: Date },
): Promise<void> {
  await putRecord(db, {
    orderId: input.orderId,
    kind: "review-opened",
    item: input.since,
    body: { opened_at: input.now.toISOString() },
    now: input.now,
  });
}

/** R-09: a decision on this entry into the queue, with the time from the
 * card's first opening to the decision. Once per decision per entry (Ke
 * bengkel then Tutup are two). Nothing of this reaches the recipient. */
export async function recordDecision(
  db: SpendDb,
  input: {
    orderId: string;
    since: string;
    decision: ReviewDecision;
    now: Date;
  },
): Promise<void> {
  const opened = await getRecord<{ opened_at: string }>(
    db,
    input.orderId,
    "review-opened",
    input.since,
  );
  await putRecord(db, {
    orderId: input.orderId,
    kind: "review-decision",
    item: `${input.since} ${input.decision}`,
    body: {
      decision: input.decision,
      opened_at: opened?.opened_at ?? null,
      decided_at: input.now.toISOString(),
      ms_from_open: opened
        ? input.now.getTime() - new Date(opened.opened_at).getTime()
        : null,
    },
    now: input.now,
  });
}

export type ReviewCard = {
  orderId: string;
  orderNumber: string;
  clinic: string;
  area: string;
  /** The stored recipe: the card is a fakta order's or a gold recipe
   * ("emas") order's. */
  recipe: "fakta" | "emas";
  /** Gold recipe port: why a gold recipe order waits, as its step saved
   * it, and the finished report's title and READY status (PR 6b-2); and,
   * since PR 7a, what the card shows for reading (`KartuEmas`: the status
   * in words, the warnings, the frozen version and its two proof prints,
   * the paid steps with their cost from the ledger). Never a field of the
   * fact checker's flags. Since PR 7b: the founder's verdict on the
   * frozen version, Kirim's gate (`kirim`), and, only once a verdict
   * exists, the flags as the list "perlu dilihat". Null for a fakta
   * order. */
  emas:
    | ({
        /** PR 7b: whether Kirim is open for the frozen version, and what
         * is still missing, each as a sentence. */
        kirim: GerbangKirim;
        /** The wait the step saved for this entry into the queue
         * (`e-tunggu`, when its code is the order's reason); null when the
         * runner placed the hold itself, or the report is ready. */
        tunggu: EmasWait | null;
        /** The assembled report (`e-laporan`, `e-isi`); null before it. */
        laporan: { judul: string; status: string } | null;
        /** PR 6b-3 (292b-N1), for an order that waits on a new build: what
         * a full new run needs, what the order has left, and whether the
         * approval would be accepted (`perluJalanBaru`). `dariBahan`: the
         * need is the estimate from the order's own material. Null
         * otherwise, and for an order with no hold. */
        setujuVersi: {
          needUsd: number;
          roomUsd: number;
          cukup: boolean;
          dariBahan: boolean;
        } | null;
        /** Review 294b-N1: the estimate could not be read when the card
         * was drawn (it threw). The card shows no amounts, says so, and
         * keeps the approval closed. */
        setujuVersiTakTerbaca: boolean;
      } & KartuEmas)
    | null;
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
  /** R-15: the version of the saved report the card shows. Kirim sends it
   * back and is refused when the saved report changed since. */
  version: string | null;
  /** Kirim is available (`releaseChecksPassed`; for a gold recipe order,
   * its own gate: `gerbangKirim`). */
  canSend: boolean;
  /** R-08 for this version; null when the report has no R-08 result. */
  checks: {
    passed: boolean;
    problems: Array<{ text: string; where: string | null }>;
    fixes: string[];
    notes: string[];
    dropped: HasilR08["dropped"];
    undone: HasilR08["undone"];
    accepted: NonNullable<HasilR08["accepted"]>;
    saran: Saran[];
    /** PR E3: the investigator's suggestions with their state now and its
     * evidence, its guesses, the known references on the first answers,
     * and the size of every L1 call; null for a report from before E3. */
    lembar: HasilR08["lembar"] | null;
    /** PR E4: the writer's drafts and the reader's verdicts. */
    naskah: HasilR08["naskah"] | null;
    pembaca: HasilR08["pembaca"] | null;
    /** F2: the report has no main suggestion. */
    peringatan: string | null;
    /** PR E5a: the L3 and L5 calls (model, sizes, tokens, time, cost) and
     * the tries of L1, L3 and L5 that gave no saved answer. */
    panggilanModel: NonNullable<HasilR08["panggilanModel"]>;
    gagalModel: NonNullable<HasilR08["gagalModel"]>;
  } | null;
  /** PR E5b: with no report yet, the model tries that gave no answer
   * (reason, time, flags, cost; never the raw answer). */
  percobaanGagal: PanggilanGagal[];
  /** The L3 allowance ladder: when the order waits on an L3 try that gave
   * no answer (`model_cut` or `model_timeout`), the allowance Lanjutkan
   * sends it at next (`jatah`; null when the ladder is used up), so the
   * card can say so. Null otherwise. */
  l3Lanjut: { langkah: string; jatah: number | null } | null;
  /** The printed and opened PDF of this version; null before printing. */
  pdf: {
    ok: boolean;
    pages: number;
    problems: string[];
    printedAt: string;
  } | null;
  /** Kirim released a version whose email is not yet accepted. */
  released: boolean;
  report: {
    title: string;
    firstSection: string;
    markdown: string;
    overview: SavedReport["overview"] | null;
  } | null;
  /** R-03: the name forms, their classes, the main numbers with and
   * without the variants, and the phrases the patterns class otherwise
   * than the classifier (Astra, pemantauan 2). Null before the step. */
  nameForms: {
    forms: string[];
    classes: ClassifiedForm[];
    main: NameFormsReview["main"];
    disputed: NameFormsReview["disputed"];
    /** Phrases past the classifier's cap, left unclassed (0 when none). */
    dropped: number;
  } | null;
};

/** The first `## ` section of a report (its opening story). */
export function firstSection(markdown: string): string {
  const parts = markdown.split(/\n(?=## )/);
  const first = parts.find((p) => p.startsWith("## ")) ?? parts[0] ?? "";
  return first.trim().slice(0, 2000);
}

/**
 * The name forms' numbers the review card shows (second review of PR
 * #282): always counted with the fact book's rule, as the report is. The
 * fact book saves its own (`fakta-case.ts`, step 4), so name forms saved by
 * an older deploy before it cannot put another rule's numbers on the card. A
 * book saved before it kept them shows the name forms' numbers only when
 * they were counted with its rule, and none otherwise; before the book,
 * the name forms' own.
 */
export function cardNameFormsReview(
  forms: { review?: NameFormsReview },
  book: { countingRule?: number; review?: NameFormsReview } | null,
): NameFormsReview | undefined {
  if (!book) return forms.review;
  if (book.review) return book.review;
  return forms.review && countingRuleOf(forms.review) === countingRuleOf(book)
    ? forms.review
    : undefined;
}

/** The card of one release-queue test order (`fakta`, or the gold recipe
 * "emas") in this environment and mode, by its number; null for any other
 * order. */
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
              release_version,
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
      release_version: string | null;
      used: number;
      hold: number | null;
    }>();
  if (!row) return null;
  const intake = parseClinicIntake(row.intake_json);
  if (!intake || !usesReleaseQueue(intake)) return null;
  // By the stored recipe: a gold recipe order has no fakta report record,
  // no R-08 result, no proof print and no fakta call tries, and none is
  // looked for.
  const emas = intake.recipe === "emas";
  const record = emas ? null : await reportRecord(db, row.id);
  const saved = record?.report ?? null;
  const held = emas
    ? null
    : await getRecord<{ stage?: string }>(db, row.id, "r-held");
  const r08 = r08Of(saved);
  const proof = record ? await proofRecord(db, row.id, record.version) : null;
  const percobaanGagal = emas || r08 ? [] : await failedCallsOf(db, row.id);
  const tunggu =
    emas && row.release_status === "awaiting"
      ? await emasWait(db, row.id)
      : null;
  const laporanEmas = emas
    ? await getRecord<{ status?: unknown }>(db, row.id, "e-laporan")
    : null;
  // Review 294b-N1: the estimate can throw (a failed read is never taken
  // for "no material"). The card must still open then, so that Lanjutkan,
  // Ke bengkel and Tutup stay within reach: it is drawn without the two
  // amounts, says the estimate cannot be read, and keeps the approval
  // closed. The approval itself asks again and still fails closed
  // (`approveBuildFromQueue`).
  const menungguVersi =
    tunggu?.code === "emas_build_beda" &&
    row.release_reason === "emas_build_beda";
  const perluVersi = menungguVersi
    ? await perluJalanBaru(db, row.id).catch(() => "tak_terbaca" as const)
    : null;
  const isiEmas = laporanEmas
    ? await getRecord<{ judul?: unknown }>(db, row.id, "e-isi")
    : null;
  // PR 7b: the gold recipe card, and Kirim's gate read from it. The link's
  // switch is read here, for a gold recipe order only.
  const kartu = emas ? await kartuEmas(db, row.id) : null;
  const gerbang = kartu
    ? gerbangKirim({
        ada: kartu.baca !== null,
        menunggu:
          row.state === "reporting" &&
          row.release_status === "awaiting" &&
          row.release_reason === "report_done",
        dilepas:
          row.release_version !== null &&
          row.release_status === "awaiting" &&
          row.state === "reporting",
        tautanMati:
          ((
            await db
              .prepare(`SELECT link_off FROM orders WHERE id = ?1`)
              .bind(row.id)
              .first<{ link_off: number }>()
          )?.link_off ?? 1) !== 0,
        siap: kartu.baca?.siap === true,
        versi: kartu.baca?.versi ?? null,
        lampiranUtuh: kartu.baca?.lampiranUtuh === true,
        pdf: kartu.baca?.pdf ?? { laporan: null, lampiran: null },
        tanpaPdf: kartu.baca?.tanpaPdf?.dipilih === true,
        putusan: kartu.putusan?.sekarang.putusan ?? null,
      })
    : null;
  const forms = await getRecord<
    NameFormsRecord & { review?: NameFormsReview; dropped?: number }
  >(db, row.id, "name-forms");
  const review = forms
    ? cardNameFormsReview(
        forms,
        await getRecord<{ countingRule?: number; review?: NameFormsReview }>(
          db,
          row.id,
          "fact-book",
        ),
      )
    : undefined;
  return {
    orderId: row.id,
    orderNumber: row.order_number,
    clinic: intake.name,
    area: intake.area.name,
    recipe: emas ? "emas" : "fakta",
    emas:
      kartu && gerbang
        ? {
            ...kartu,
            kirim: gerbang,
            tunggu:
              tunggu && tunggu.code === row.release_reason ? tunggu : null,
            setujuVersiTakTerbaca: perluVersi === "tak_terbaca",
            setujuVersi:
              perluVersi &&
              perluVersi !== "tak_terbaca" &&
              perluVersi.roomUsd !== null
                ? {
                    needUsd: perluVersi.needUsd,
                    roomUsd: perluVersi.roomUsd,
                    cukup: perluVersi.cukup !== false,
                    dariBahan: perluVersi.dariBahan,
                  }
                : null,
            laporan: laporanEmas
              ? {
                  judul:
                    typeof isiEmas?.judul === "string" ? isiEmas.judul : "",
                  status:
                    typeof laporanEmas.status === "string"
                      ? laporanEmas.status
                      : "",
                }
              : null,
          }
        : null,
    state: row.state,
    releaseStatus: row.release_status,
    reason: row.release_reason,
    since: row.release_since,
    failureCode: row.failure_code,
    synthetic: row.mode === "synthetic",
    costUsd: Math.round((row.used / SPEND_UNITS_PER_USD) * 10000) / 10000,
    limitUsd: row.hold === null ? null : row.hold / SPEND_UNITS_PER_USD,
    extraUsd: row.release_extra_usd,
    heldStage: held ? (held.stage ?? "?") : r08 && !r08.passed ? "R-08" : null,
    version: record?.version ?? null,
    canSend: gerbang
      ? gerbang.bisa
      : row.release_version === null &&
        releaseChecksPassed({
          releaseStatus: row.release_status,
          reason: row.release_reason,
          report: saved,
          pdf: proof,
        }),
    checks: r08
      ? {
          passed: r08.passed,
          problems: r08.problems.map((p) => ({
            text: uraiMasalah(p),
            where: p.where ?? null,
          })),
          fixes: r08.fixes ?? [],
          notes: r08.notes ?? [],
          dropped: r08.dropped ?? [],
          undone: r08.undone ?? [],
          accepted: r08.accepted ?? [],
          saran: r08.saran ?? [],
          lembar: r08.lembar ?? null,
          naskah: r08.naskah ?? null,
          pembaca: r08.pembaca ?? null,
          peringatan: r08.peringatan ?? null,
          panggilanModel: r08.panggilanModel ?? [],
          gagalModel: r08.gagalModel ?? [],
        }
      : null,
    percobaanGagal,
    l3Lanjut:
      !emas &&
      !r08 &&
      (row.release_reason === "model_cut" ||
        row.release_reason === "model_timeout")
        ? await l3NextOf(db, row.id)
        : null,
    pdf: proof
      ? {
          ok: proof.ok,
          pages: proof.pages,
          problems: proof.problems,
          printedAt: proof.printedAt,
        }
      : null,
    released:
      row.release_version !== null &&
      row.release_status === "awaiting" &&
      row.state === "reporting",
    report: saved
      ? {
          title: saved.title,
          firstSection: firstSection(saved.markdown),
          markdown: saved.markdown,
          overview: saved.overview ?? null,
        }
      : null,
    nameForms: forms
      ? {
          forms: forms.own.forms,
          classes: forms.classes,
          main: review?.main ?? [],
          // A record saved before the review was added still shows its
          // conflicts, without sources.
          disputed:
            review?.disputed ??
            forms.conflicts.map((c) => ({
              form: c.form,
              class: c.class,
              counted: c.matched,
              sources: [],
              countedIn: [],
            })),
          dropped: forms.dropped ?? 0,
        }
      : null,
  };
}
