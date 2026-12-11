/**
 * Spec 032 R-09, R-14: "menunggu Yasir". A `fakta` recipe test order that
 * the engine cannot finish, or whose report is ready, waits here for the
 * founder instead of failing or being sent. It keeps its state (running or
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
  /** R-03: the name form classifier failed three times. */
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
         WHERE id = ?1 AND release_status = 'awaiting' AND release_version IS NULL
           AND release_reason IN ('order_limit', 'budget_short') AND release_extra_usd = 0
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
                OR release_resumed_at = ?2)`,
      )
      .bind(input.orderId, at, deadline),
  ]);
  if (results[2]?.meta?.changes === 1) return "resumed";
  const row = await db
    .prepare(
      `SELECT release_status, release_reason, release_extra_usd
       FROM orders WHERE id = ?1`,
    )
    .bind(input.orderId)
    .first<{
      release_status: string | null;
      release_reason: string | null;
      release_extra_usd: number;
    }>();
  if (
    row?.release_status !== "awaiting" ||
    !LIMIT_REASONS.includes(row.release_reason ?? "")
  )
    return "not_waiting";
  return row.release_extra_usd > 0 ? "limit_used" : "cap_full";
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
  /** Nothing to release: not waiting with a finished report. */
  | "not_ready";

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

export type ReviewDecision = "kirim" | "lanjutkan" | "bengkel" | "tutup";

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
  /** Kirim is available (`releaseChecksPassed`). */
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
  const record = await reportRecord(db, row.id);
  const saved = record?.report ?? null;
  const held = await getRecord<{ stage?: string }>(db, row.id, "r-held");
  const r08 = r08Of(saved);
  const proof = record ? await proofRecord(db, row.id, record.version) : null;
  const percobaanGagal = r08 ? [] : await failedCallsOf(db, row.id);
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
    canSend:
      row.release_version === null &&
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
