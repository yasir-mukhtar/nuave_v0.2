import type { AuditSubject } from "../audit/direct-ten-context-v2";
import { readyEmailDetails } from "./ready-email-details";
import {
  parseClinicIntake,
  usesReleaseQueue,
  type ClinicIntake,
} from "../clinic-report/intake";
import {
  queueForFounder,
  reviewCardUrl,
  type ReleaseReason,
} from "../clinic-report/release";
import { clinicDataStep } from "../clinic-report/pipeline";
import { clinicReportStep, routeLine } from "../clinic-report/report-steps";
import {
  cekBuildSebelumData,
  catatGerbangBeku,
  gerbangEmas,
  langkahEmas,
  type HasilLangkahEmas,
} from "../clinic-report/emas/langkah";
import { emailRilisEmas } from "../clinic-report/emas/email";
import { dokumenRilis } from "../clinic-report/emas/versi";
import type { FaktaModels } from "../clinic-report/fakta-report";
import type { NameFormClassifier } from "../clinic-report/name-forms";
import type { ClinicProviders } from "../clinic-report/providers";
import {
  firstRecordAt,
  getRecord,
  listRecords,
  moveClinicOrderToReporting,
  putRecord,
  recordItems,
} from "../clinic-report/records";
import type { SavedReport as SavedClinicReport } from "../clinic-report/report-steps";
import {
  CLAUDE_REPORT_CALL_MS,
  OBSERVATION_CALL_TIMEOUT_MS,
  REPORT_CALL_TIMEOUT_MS,
} from "../audit/call-timeouts";
import {
  assertReportGenerationGate,
  createValidatedAuditReport,
  ReportPipelineError,
  type ReportGenerator,
} from "../audit/report-pipeline";
import {
  classifyReportRecovery,
  type ReportFailureCode,
} from "../audit/report-recovery";
import {
  classifyObservationFailure,
  markObservationFailed,
  failedTestReason,
  retryBackoffMs,
  stampTelemetryAttempt,
  stampTelemetryFailureCategory,
  MAX_ATTEMPTS_PER_QUESTION,
  type QuestionExecuteInput,
} from "../audit/retry";
import {
  AuditBudgetError,
  AuditCallExecutionError,
  serverOwnedAuditBudget,
} from "../audit/telemetry";
import { twoSourceMethodSentence } from "../audit/two-source-report";
import { followsPartB } from "../audit/two-source-writing";
import type {
  AuditCallTelemetry,
  AuditObservation,
  AuditPrompt,
  AuditReport,
} from "../audit/types";
import { SpendCapError, withOrderSpend } from "../spending/provider-spend";
import {
  endOrder,
  type OrderState,
  type SpendDb,
} from "../spending/spend-ledger";
import { reconcileDueAttempts } from "../payments/check";
import {
  MAX_PURGED_PER_RUN,
  MAX_SPEND_ROWS_PER_RUN,
  RETENTION_MINUTE,
  ordersDueForPurge,
  purgeOldSpendRows,
  purgeOrder,
} from "./retention";
import {
  dueFounderNotices,
  isRefundNotice,
  recordCapAlerts,
  sendFounderNotice,
  type NoticeRow,
} from "../payments/founder-notices";
import type { MidtransConfig } from "../payments/midtrans";
import {
  noticeStatement,
  recordFounderNotice,
  utcDayOf,
} from "../payments/notices";
import { reportConsistencyErrors } from "../audit/report-consistency";
import {
  chatgptCheckBody,
  failedChatGptObservation,
  readChatGptAttempt,
} from "../checks/chatgpt";
import {
  googleCheckBody,
  notShownAfterEmpty,
  readGoogleAttempt,
} from "../checks/google";
import {
  CHATGPT_CHECK_TIMEOUT_MS,
  GOOGLE_CHECK_TIMEOUT_MS,
  type CheckSend,
  type CheckSource,
} from "../checks/send";
import {
  buildTwoSourceReport,
  twoSourceGate,
  twoSourceObservations,
  twoSourceSetup,
  type TwoSourceSetup,
  twoSourceReportFacts,
  twoSourceWriterFacts,
} from "./two-source";
import { SYNTHETIC_LOCAL_FIXTURE_SYSTEM } from "../audit/types";
import { ORDER_GROSS_AMOUNT_TEXT } from "../payments/midtrans";
import { orderFailedNoticeStatement } from "../payments/notices";
import {
  duePaymentEmail,
  sendPaymentEmail,
  type DuePaymentEmail,
} from "../payments/payment-email";
import {
  failureEmail,
  readyEmail,
  sendWithinAttempt,
  type MailSender,
} from "./mail";
import { newLinkSecret, orderSafetyIdentifier, sha256Hex } from "./config";
import {
  addressesOnly,
  ownPagesSaved,
  MAX_READING_TRIES,
  orderCitedSources,
  orderOwnSite,
  pagesForWriter,
  parseSavedPages,
  type SavedPages,
} from "./pages";
import {
  READ_DEADLINE_MS,
  type CitedSource,
  type PagesRead,
  type ReadPage,
} from "../reading/page-reader";
import {
  activeOrders,
  claimOrderLease,
  claimQuestion,
  claimQuestionSources,
  dueSources,
  exhaustSpentSources,
  moveTwoSourceToReporting,
  saveSourceResults,
  type ChatGptSave,
  type GoogleSave,
  type OrderQuestionRow,
  claimReportAttempt,
  emailBackingOff,
  emailHistory,
  ensureOrderNumber,
  exhaustSpentQuestions,
  expireOpenOrders,
  failedOrdersNeedingEmail,
  getOrder,
  listQuestions,
  moveToReporting,
  ordersPastDeadline,
  paidNotStartedOrders,
  recordEmail,
  refundReportAttempt,
  releaseOrderLease,
  renewOrderLease,
  replaceLinkHash,
  saveQuestionDone,
  saveQuestionFailure,
  savePages,
  saveReport,
  type OrderEnvironment,
  type OrderMode,
  type OrderRow,
} from "./store";

/**
 * The server-side audit runner (spec 016 R-15..R-23). A cron trigger calls
 * `runOrders` every minute. Each run does at most ONE audit step per order (one
 * question attempt, or one report run including its language fix) and stops
 * starting new work when the time budget would be passed (R-16). Everything that
 * must survive a restart is in D1; nothing is kept in memory between runs.
 */

/** A question step is one provider call; a report step is up to two (the
 * report and its language fix). The margin covers D1 writes around the call. */
const STEP_MARGIN_MS = 15_000;
export const OBSERVATION_STEP_MS = OBSERVATION_CALL_TIMEOUT_MS + STEP_MARGIN_MS;
/** Spec 018 R-15: on the first attempt one step asks both sources, in
 * parallel; the longer timeout decides the step. */
export const TWO_SOURCE_STEP_MS =
  Math.max(CHATGPT_CHECK_TIMEOUT_MS, GOOGLE_CHECK_TIMEOUT_MS) + STEP_MARGIN_MS;
export const REPORT_STEP_MS = 2 * REPORT_CALL_TIMEOUT_MS + STEP_MARGIN_MS;
/** Spec 021 PR 6b: a report step written by Claude (two calls, each with its
 * own time limit over the token count and the whole stream). */
export const CLAUDE_REPORT_STEP_MS = 2 * CLAUDE_REPORT_CALL_MS + STEP_MARGIN_MS;
/** Spec 021 B-08: the pages step, one reading with its deadline. */
export const PAGES_STEP_MS = READ_DEADLINE_MS + STEP_MARGIN_MS;
/** The lease and the question claim last longer than the call timeout (R-18). */
export const LEASE_SLACK_MS = 30_000;
/** No new step starts unless it can finish inside this budget. */
export const RUN_BUDGET_MS = 300_000;
/** Spec 021 PR 6b: a Claude report step or a pages step is longer than the
 * usual budget allows. It may start only as a run's first audit step, inside
 * this longer budget, and nothing starts after it. With the email work after
 * the loop (about 165 seconds at most) a run still ends well inside the
 * cron's 15 minutes. */
export const LONG_RUN_BUDGET_MS = 570_000;
/** Spec 029: one step of a new-pipeline order. Its longest pieces are a
 * model call (up to 240 seconds) and a batch of pages read two at a time. */
export const CLINIC_STEP_MS = 300_000;
/** Spec 029: a new-pipeline order whose steps throw this many times fails. */
export const MAX_CLINIC_STEP_ERRORS = 6;

export type RunnerDeps = {
  db: SpendDb;
  /** Only orders of this environment and mode are ever touched (R-15). */
  environment: OrderEnvironment;
  mode: OrderMode;
  /** The fixed site address of this environment, for the private link. */
  siteOrigin: string;
  now: () => Date;
  /** One observation call. Throws or returns a failed observation on failure. */
  execute: (input: QuestionExecuteInput) => Promise<AuditObservation>;
  /** Spec 018: one ChatGPT or Google check call for a two-source order (live:
   * DataForSEO; synthetic: labelled answers). Absent: two-source orders wait. */
  checks?: {
    send: (input: CheckCallInput) => Promise<CheckSend>;
  };
  generateReport: ReportGenerator;
  /** Spec 021 PR 6b: true when the report writer is Claude, whose report
   * step takes `CLAUDE_REPORT_STEP_MS` for a two-source order. */
  claudeReports?: boolean;
  /** Spec 021 B-08: the pages read before a two-source order's report.
   * Absent (synthetic mode, tests): no pages step. `reader` null: live but no
   * Firecrawl key, so the order goes on without pages. */
  pages?: {
    reader:
      | ((input: {
          ownSite: string | null;
          sources: readonly CitedSource[];
          /** False when the own site was read at step 3. */
          readOwn?: boolean;
        }) => Promise<PagesRead & { requests: number }>)
      | null;
  };
  /** Spec 029: the outside calls of a new-pipeline order, made for its
   * intake. Absent, or null for an order: its steps wait. */
  clinic?: {
    providers: (intake: ClinicIntake) => ClinicProviders | null;
    /** Spec 030 AC-01: rules whose interpretation may stand in for the
     * analyst; absent: the rules Yasir's gate passed. */
    rulesPassed?: ReadonlySet<string>;
    /** Spec 030: the analyst switch; absent, `ANALYST_ENABLED`. */
    analystEnabled?: boolean;
    /** Spec 032 R-03: a stored name form classifier (tests); absent, the
     * model. */
    classifyNames?: NameFormClassifier;
    /** Spec 032 PR E5b: the model steps of a `fakta` order's report half
     * (`cron.ts`: the real adapters in live mode, the synthetic ones in
     * synthetic mode). Absent, or null: a fakta order waits for the founder
     * when its report half starts. */
    faktaModels?: (intake: ClinicIntake) => FaktaModels | null;
    /** Gold recipe port, PR 6b-2: the build this runner is (`cron.ts`: the
     * commit in the bundle, `buildIdUntuk`). A gold recipe ("emas") order
     * is checked against it before every step, data or report. Absent or
     * null: no build id, and such an order waits for the founder before
     * any call. */
    emasBuild?: string | null;
  };
  /** Spec 029 R-18: the founder's addresses for hidden copies of every
   * clinic report email. Empty or absent: no copies. */
  founderReportCopy?: readonly string[];
  /** Pause between email tries (tests pass a no-op). */
  sleep?: (ms: number) => Promise<void>;
  /** Null when no sender is configured: no email can be accepted. */
  sender: MailSender | null;
  runBudgetMs?: number;
  /** Spec 017 R-23: false when the emergency switch is off or the AI settings
   * are missing. Only audit steps (and the deadline sweep, which needs them)
   * stop; every other task still runs. Default true. */
  auditEnabled?: boolean;
  /** Spec 017 tasks that need settings. Absent: no reconciliation, no cap
   * alerts, no founder notices. */
  payments?: {
    /** Null in synthetic mode or when the key is missing: no reconciliation. */
    midtrans: MidtransConfig | null;
    /** Null when the cap settings are not valid: no reconciliation (it applies
     * payments) and no cap alerts; notices and emails still go out. */
    limitUnits: number | null;
    dailyLimitUnits: number | null;
    /** Null: no founder notice can be sent. */
    founderEmail: string | null;
  };
};

export type CheckCallInput = {
  source: CheckSource;
  body: Record<string, unknown>;
  /** The question's position (1–10); synthetic answers use it. */
  ordinal: number;
  attempt: number;
  /** The business name and confirmed aliases. */
  names: readonly string[];
};

export type StepOutcome =
  | "expired"
  | "failed_deadline"
  | "waiting"
  | "skipped"
  | "question_done"
  | "question_retry"
  | "question_failed"
  | "to_reporting"
  | "report_saved"
  | "pages_read"
  | "report_retry"
  | "report_failed"
  | "delivered"
  | "email_pending"
  | "failed"
  | "failure_email"
  | "reconciled"
  | "paid_not_started"
  | "payment_email"
  | "notice"
  | "purged"
  | "spend_rows_removed"
  | "clinic_step"
  | "clinic_retry"
  /** Spec 032 R-14: a `fakta` order now waits for the founder. */
  | "awaiting_founder";

export type RunSummary = {
  /** One entry per thing done. No ids, emails or secrets. */
  outcomes: StepOutcome[];
};

type Intake = {
  context: AuditSubject;
  prompts: AuditPrompt[];
  /** Spec 018: "chatgpt-google-v1" when the order asks both sources. */
  checks?: unknown;
  question_origins?: unknown;
};

/** The report pipeline's input for an order, built from its saved intake and
 * question rows. The report step uses it, and so does the report-writer test
 * (scripts/report-writer-test), so a test writer reads exactly what the
 * order's writer read. */
export async function orderReportInput(order: {
  orderId: string;
  intake: Intake;
  rows: readonly OrderQuestionRow[];
  mode: OrderMode;
  now: Date;
  /** Spec 021 B-08: the pages read for the order (none: the writer's input
   * is exactly as without the reading). */
  pages?: ReadPage[];
}) {
  const { intake, rows } = order;
  const setup = setupOf(intake);
  const observations = setup
    ? twoSourceObservations({
        rows,
        prompts: intake.prompts,
        synthetic: order.mode === "synthetic",
        now: order.now,
      })
    : rows.flatMap((row) =>
        row.observation_json
          ? [JSON.parse(row.observation_json) as AuditObservation]
          : [],
      );
  const input = {
    brief: intake.context,
    prompts: intake.prompts,
    observations,
    safety_identifier: await orderSafetyIdentifier(order.orderId),
    budget: serverOwnedAuditBudget(),
    language: "id" as const,
    question_method: "direct-ten" as const,
    // Server-internal: the labeled synthetic substitute's evidence is admitted
    // only in synthetic mode, never by request.
    ...(order.mode === "synthetic" ? { allow_synthetic_evidence: true } : {}),
    // Spec 018 R-19: failed ChatGPT checks are honest failed records; R-28:
    // the model reads code-built Google facts and both sources' counts.
    ...(setup
      ? {
          two_source: true,
          two_source_facts: {
            ...twoSourceReportFacts({
              rows,
              prompts: intake.prompts,
              subject: setup.subject,
              names: setup.names,
            }),
            // Spec 021 B-01: the new writer also reads Google's words, the
            // topics and the businesses each answer names.
            writer: {
              ...twoSourceWriterFacts({
                rows,
                prompts: intake.prompts,
                observations,
                setup,
              }),
              ...(order.pages?.length ? { pages: order.pages } : {}),
            },
          },
        }
      : {}),
  };
  return { setup, observations, input };
}

/** Spec 018: the code-built block, saved with a two-source report; the method
 * sentence counts both sources and names no internal system (N-10). A
 * one-source report is saved as written. */
export function withTwoSourceBlock(
  written: AuditReport,
  order: {
    rows: readonly OrderQuestionRow[];
    prompts: AuditPrompt[];
    observations: AuditObservation[];
    setup: TwoSourceSetup | null;
    orderNumber: string | null;
  },
): AuditReport {
  if (!order.setup) return written;
  const built = buildTwoSourceReport({
    report: written,
    rows: order.rows,
    prompts: order.prompts,
    observations: order.observations,
    setup: order.setup,
    orderNumber: order.orderNumber,
  });
  // Spec 027 B-07: a finding code adds must say what was seen and what it
  // means. The Google coverage finding has one fixed sentence and no
  // "means" code can write, so a report written under Part B has none (the
  // summary cards still show how often Google showed an AI Overview).
  const two =
    written.two_source_writing && followsPartB(written.two_source_writing)
      ? { ...built, google_finding: null }
      : built;
  // Spec 027 A-06: a report whose numbers disagree is not saved; it follows
  // the existing report-failure path (an integrity failure).
  const errors = reportConsistencyErrors({
    two,
    observations: order.observations,
    facts: twoSourceReportFacts({
      rows: order.rows,
      prompts: order.prompts,
      subject: order.setup.subject,
      names: order.setup.names,
    }),
    writing: written.two_source_writing,
  });
  if (errors.length)
    throw new ReportPipelineError(
      `The report's numbers do not agree: ${errors.join(" ")}`,
    );
  return {
    ...written,
    method_summary: twoSourceMethodSentence(two),
    two_source: two,
  };
}

function setupOf(intake: Intake | null): TwoSourceSetup | null {
  return intake
    ? twoSourceSetup(intake as Parameters<typeof twoSourceSetup>[0])
    : null;
}

export function parseIntake(
  order: Pick<OrderRow, "intake_json">,
): Intake | null {
  try {
    const value = JSON.parse(order.intake_json ?? "null") as Partial<Intake>;
    return value &&
      value.context &&
      Array.isArray(value.prompts) &&
      value.prompts.length === 10
      ? (value as Intake)
      : null;
  } catch {
    return null;
  }
}

const iso = (at: Date) => at.toISOString();

export { orderSafetyIdentifier, sha256Hex };

/** Per run limits. Cloudflare Free counts D1 queries as subrequests, 50 per
 * invocation shared with outbound requests (paid provider calls and Resend
 * sends). A run therefore keeps a meter of D1 queries plus outbound requests
 * and starts a piece of work only if its measured worst typical cost still
 * fits under RUN_UNIT_LIMIT (first 40, a margin under 50). Measured in
 * runner-worst-case.test.ts.
 *
 * Spec 017 R-23: Cloudflare's limits pages (read 2026-10-14) list "Subrequests per
 * invocation" (Free 50, Paid 10,000) and "Subrequests to internal services"
 * (Free 1,000, Paid default 10,000) but do not say which one D1 queries count
 * toward, so separate counting is not confirmed and the 40-unit meter stayed.
 *
 * Spec 018 R-15: production now runs on Workers Paid (founder, 2026-10-24),
 * where an invocation may make 10,000 subrequests and 1,000 D1 queries. A
 * two-source question step (two paid calls in parallel, each with its ledger
 * writes) measures 23 units, so two orders' steps no longer fit in 40. The
 * meter is raised to 80, still far under the Paid limits, and stays as the
 * check that one run cannot grow without bound. */
export const MAX_ORDERS_PER_RUN = 2;
export const MAX_EXPIRED_PER_RUN = 3;
export const MAX_FAILURE_EMAILS_PER_RUN = 1;
export const MAX_DEADLINE_FAILURES_PER_RUN = 1;
export const RUN_UNIT_LIMIT = 80;
/** Each piece of work, in D1 queries + outbound requests (with a small margin):
 * an expiry; a deadline failure with its failure email (three tries); a
 * question step with its paid calls (spec 018: both sources, measured 23); an email-only retry of a ready email; a
 * report step with up to two paid calls and the ready email; one failure-email
 * retry (three tries). */
export const RUN_COST = {
  expiry: 2,
  deadline: 12,
  question: 24,
  light: 9,
  // Spec 021 PR 6b: 27 measured, plus up to six Claude token counts (three
  // for each of the step's two calls, which the meter does not see).
  heavy: 33,
  retry: 7,
  /** One payment-received email (getting its number, three tries, the record). */
  paymentEmail: 6,
  /** One founder notice (the claim, three tries, the mark). */
  notice: 6,
  /** Spec 021 B-08: a pages step (up to 24 Firecrawl requests, the marker,
   * the question rows, the result and a notice). */
  pages: 30,
  /** Spec 029: a new-pipeline step: at most ten asks, each with its ledger
   * reservation and settlement, or ten saved pages, plus the record reads
   * (about 60; an ask step with retries can reach about 70). It runs alone
   * as a long step, so the rest of the run waits for the next minute. */
  clinic: 60,
} as const;
/** R-23: reconciliation may spend the meter up to here. The rest is kept for the
 * queries that follow it and cannot be skipped: the expiry, 7-day, deadline,
 * cap-alert (a select and a batch), payment-email, notice, active-order and
 * failure-email lists, and the two order reads of the audit loop (11).
 * Spec 018 kept it at the size measured for the 40-unit meter: the larger
 * meter is room for the two-source question steps, not for more Midtrans
 * checks in one run. */
export const RECONCILE_UNIT_LIMIT = 40 - 11;
/** R-23: a payment email or notice that is due and has existed this long has
 * already waited a run (runs are a minute apart): it goes before audit steps. */
export const RUN_INTERVAL_MS = 60_000;

/** The same dependencies, counting every D1 query and outbound request. */
function metered(deps: RunnerDeps, meter: { n: number }): RunnerDeps {
  type Bound = ReturnType<ReturnType<RunnerDeps["db"]["prepare"]>["bind"]>;
  const raw = new WeakMap<object, Bound>();
  const wrap = (statement: Bound): Bound => {
    const wrapped = {
      run: () => (meter.n++, statement.run()),
      first: <T>() => (meter.n++, statement.first<T>()),
      all: <T>() => (meter.n++, statement.all<T>()),
    } as Bound;
    raw.set(wrapped, statement);
    return wrapped;
  };
  return {
    ...deps,
    db: {
      prepare: (sql) => ({
        bind: (...values) => wrap(deps.db.prepare(sql).bind(...values)),
      }),
      batch: (statements) => {
        meter.n += 1;
        return deps.db.batch(statements.map((item) => raw.get(item) ?? item));
      },
    },
    payments: deps.payments && {
      ...deps.payments,
      midtrans: deps.payments.midtrans && {
        ...deps.payments.midtrans,
        fetch: (...args: Parameters<typeof fetch>) => {
          meter.n += 1;
          return (deps.payments!.midtrans!.fetch ?? fetch)(...args);
        },
      },
    },
    sender: deps.sender
      ? (message) => {
          meter.n += 1;
          return deps.sender!(message);
        }
      : null,
    execute: (input) => {
      meter.n += 1;
      return deps.execute(input);
    },
    checks: deps.checks && {
      send: (input) => {
        meter.n += 1;
        return deps.checks!.send(input);
      },
    },
    generateReport: ((...args: Parameters<RunnerDeps["generateReport"]>) => {
      meter.n += 1;
      return deps.generateReport(...args);
    }) as RunnerDeps["generateReport"],
    // Spec 021 B-08: every Firecrawl request a reading made.
    pages: deps.pages && {
      reader:
        deps.pages.reader &&
        (async (input) => {
          const read = await deps.pages!.reader!(input);
          meter.n += read.requests;
          return read;
        }),
    },
  };
}

export async function runOrders(input: RunnerDeps): Promise<RunSummary> {
  const outcomes: StepOutcome[] = [];
  const meter = { n: 0 };
  const deps = metered(input, meter);
  const fits = (cost: number) => meter.n + cost <= RUN_UNIT_LIMIT;
  const startedAt = deps.now().getTime();
  const budgetMs = deps.runBudgetMs ?? RUN_BUDGET_MS;
  const owner = crypto.randomUUID();
  const scope = { environment: deps.environment, mode: deps.mode };
  const failedNow = new Set<string>();
  const audit = deps.auditEnabled !== false;
  const payments = deps.payments;

  // R-14, R-23: reconciliation comes first (at most 2 attempts), inside the
  // run's meter. It runs with the emergency switch off too.
  if (
    payments?.midtrans &&
    payments.limitUnits !== null &&
    payments.dailyLimitUnits !== null
  ) {
    try {
      const checked = await reconcileDueAttempts({
        db: deps.db,
        now: deps.now(),
        midtrans: payments.midtrans,
        limitUnits: payments.limitUnits,
        dailyLimitUnits: payments.dailyLimitUnits,
        hasRoom: (units) => meter.n + units <= RECONCILE_UNIT_LIMIT,
      });
      outcomes.push(
        ...Array.from({ length: checked }, (): StepOutcome => "reconciled"),
      );
    } catch {
      // A failing check never stops the rest of the run.
    }
  }

  // R-22: an `open` order past its time becomes `expired`, which settles it.
  const expired = await expireOpenOrders(deps.db, {
    ...scope,
    now: deps.now(),
    limit: Math.min(
      MAX_EXPIRED_PER_RUN,
      Math.floor((RUN_UNIT_LIMIT - meter.n) / RUN_COST.expiry),
    ),
  });
  outcomes.push(...expired.map((): StepOutcome => "expired"));

  // R-13: a paid order whose questions were not approved within 7 days becomes
  // `failed` (code paid_not_started): hold returned, failure email, founder notice.
  for (const id of await paidNotStartedOrders(deps.db, {
    ...scope,
    now: deps.now(),
    limit: 1,
  })) {
    if (!fits(RUN_COST.deadline)) break; // it comes back on a later run
    if (await failOrder(deps, id, "paid_not_started", ["open"])) {
      failedNow.add(id);
      outcomes.push("paid_not_started");
    }
  }

  // R-23: at the deadline an order not yet delivered becomes `failed` (once)
  // and sends the failure email.
  for (const id of audit
    ? await ordersPastDeadline(deps.db, {
        ...scope,
        now: deps.now(),
        limit: MAX_DEADLINE_FAILURES_PER_RUN,
      })
    : []) {
    if (!fits(RUN_COST.deadline)) break; // it comes back on a later run
    // Spec 032 R-14: a `fakta` order waits for the founder instead.
    const due = await getOrder(deps.db, id).catch(() => null);
    // A failed read must never fall through to `failOrder`: the order may be
    // a `fakta` order that waits instead. It comes back on a later run.
    if (!due) continue;
    if (usesReleaseQueue(parseClinicIntake(due.intake_json))) {
      if ((await holdForFounder(deps, due, "deadline")) === "awaiting_founder")
        outcomes.push("awaiting_founder");
      continue;
    }
    if (await failOrder(deps, id, "deadline")) {
      failedNow.add(id);
      outcomes.push("failed_deadline");
      // Spec 029 R-20: a clinic order that ran out of time tells the founder.
      const failed = await getOrder(deps.db, id).catch(() => null);
      if (failed && parseClinicIntake(failed.intake_json))
        await clinicFailedNotice(deps, failed, "deadline");
    }
  }

  // Record lifetimes (privacy page section 9): once an hour, in the run that
  // started at the retention minute, orders past their lifetime are made
  // anonymous and old cost records removed. It runs with the emergency switch
  // off too, only when the meter has room for more than its first query, and
  // never stops the rest of the run.
  if (new Date(startedAt).getUTCMinutes() === RETENTION_MINUTE && fits(2)) {
    try {
      const due = await ordersDueForPurge(deps.db, {
        ...scope,
        now: deps.now(),
        limit: MAX_PURGED_PER_RUN,
      });
      for (const id of due) {
        if (!fits(1)) break; // it comes back next hour
        if (await purgeOrder(deps.db, { orderId: id, now: deps.now() })) {
          outcomes.push("purged");
        }
      }
      if (fits(1)) {
        const removed = await purgeOldSpendRows(deps.db, {
          now: deps.now(),
          limit: MAX_SPEND_ROWS_PER_RUN,
        });
        if (removed > 0) outcomes.push("spend_rows_removed");
      }
    } catch {
      // A failing cleanup is tried again next hour.
    }
  }

  // R-21: the day's cap use, then what is due to send. A payment email or a
  // refund notice that already waited a run goes before the audit steps.
  const founderEmail = payments?.founderEmail ?? null;
  if (
    founderEmail &&
    payments?.dailyLimitUnits != null &&
    deps.mode === "live"
  ) {
    await recordCapAlerts(deps.db, {
      now: deps.now(),
      dailyLimitUnits: payments.dailyLimitUnits,
    });
  }
  let email: DuePaymentEmail | null = deps.sender
    ? await duePaymentEmail(deps.db, { ...scope, now: deps.now() })
    : null;
  let notices: NoticeRow[] =
    deps.sender && founderEmail
      ? await dueFounderNotices(deps.db, deps.now())
      : [];
  const waited = (at: string) =>
    deps.now().getTime() - new Date(at).getTime() >= RUN_INTERVAL_MS;
  const sendEmail = async () => {
    if (!email || !deps.sender || !fits(RUN_COST.paymentEmail)) return;
    const due = email;
    email = null;
    try {
      if (
        await sendPaymentEmail(
          {
            db: deps.db,
            sender: deps.sender,
            now: deps.now(),
            sleep: deps.sleep,
          },
          due,
        )
      ) {
        outcomes.push("payment_email");
      }
    } catch {
      // Tried again on a later run; never stops the audit steps.
    }
  };
  const sendNotice = async (row: NoticeRow | undefined) => {
    if (!row || !deps.sender || !founderEmail || !fits(RUN_COST.notice)) return;
    notices = notices.filter((item) => item.id !== row.id);
    try {
      const sent = await sendFounderNotice(
        {
          db: deps.db,
          sender: deps.sender,
          to: founderEmail,
          now: deps.now(),
          sleep: deps.sleep,
        },
        row,
      );
      if (sent) outcomes.push("notice");
    } catch {
      // Tried again on a later run; never stops the audit steps.
    }
  };
  const refundNotice = () => notices.find((row) => isRefundNotice(row.kind));
  const otherNotice = () => notices.find((row) => !isRefundNotice(row.kind));
  if (email && waited(email.paid_at)) await sendEmail();
  const firstRefund = refundNotice();
  if (firstRefund && waited(firstRefund.created_at))
    await sendNotice(firstRefund);

  // The room kept for one payment email and one refund notice that are due but
  // have not waited yet. The first audit step needs only to fit on its own (a
  // report step is 33 of RUN_UNIT_LIMIT); later ones must leave this room (R-23).
  let reserve = 0;
  if (email) reserve += RUN_COST.paymentEmail;
  if (refundNotice()) reserve += RUN_COST.notice;
  let stepsStarted = 0;
  let longStepRan = false;

  for (const id of audit
    ? await activeOrders(deps.db, {
        ...scope,
        now: deps.now(),
        limit: MAX_ORDERS_PER_RUN,
      })
    : []) {
    const order = await getOrder(deps.db, id);
    if (
      !order ||
      order.mode !== deps.mode ||
      order.environment !== deps.environment
    ) {
      continue;
    }
    // A long step ran: nothing starts after it.
    if (longStepRan) {
      outcomes.push("waiting");
      continue;
    }
    const { cost, long, stepMs } = stepPlan(deps, order);
    // Start a step only if its cost still fits the run's meter; a heavy report
    // step goes first on a later run (rotation by last step).
    if (!fits(stepsStarted === 0 ? cost : cost + reserve)) {
      outcomes.push("waiting");
      continue;
    }
    // Spec 021 PR 6b: a long step only as the run's first audit step.
    const stepBudgetMs =
      long && stepsStarted === 0
        ? Math.max(budgetMs, LONG_RUN_BUDGET_MS)
        : budgetMs;
    if (deps.now().getTime() - startedAt + stepMs > stepBudgetMs) {
      outcomes.push("waiting");
      continue;
    }
    if (
      !(await claimOrderLease(deps.db, {
        orderId: id,
        owner,
        now: deps.now(),
        leaseMs: stepMs + LEASE_SLACK_MS,
      }))
    ) {
      outcomes.push("skipped"); // another runner has it
      continue;
    }
    stepsStarted += 1;
    if (long) longStepRan = true;
    try {
      // Read the order again now that the lease is ours: another runner may have
      // moved it on between the first read and the claim.
      const current = await getOrder(deps.db, id);
      if (
        !current ||
        current.mode !== deps.mode ||
        current.environment !== deps.environment ||
        (current.state !== "running" && current.state !== "reporting")
      ) {
        outcomes.push("skipped");
        continue;
      }
      // The step was sized from the first read. If another runner moved the
      // order on since (it read the pages, or saved the last answer), this
      // step's lease and budget may be too short for what is now next: leave
      // it to a later run, which sizes it again.
      const now = stepPlan(deps, current);
      if (now.stepMs !== stepMs || now.long !== long) {
        outcomes.push("waiting");
        continue;
      }
      const clinic = parseClinicIntake(current.intake_json);
      const outcome = clinic
        ? await clinicStep(deps, current, clinic, owner, stepMs)
        : current.state === "running"
          ? await questionStep(deps, current, owner, stepMs)
          : await reportStep(deps, current, owner, stepMs);
      if (
        outcome === "failed" ||
        outcome === "question_failed" ||
        outcome === "report_failed"
      ) {
        failedNow.add(id); // its failure email was just attempted
      }
      outcomes.push(outcome);
    } finally {
      await releaseOrderLease(deps.db, { orderId: id, owner }).catch(() => {});
    }
  }

  // R-23: then the emails and notices that had not waited yet.
  await sendEmail();
  await sendNotice(refundNotice());
  await sendNotice(otherNotice());

  // R-25: the failure email is retried for 24 hours after the failure.
  for (const id of await failedOrdersNeedingEmail(deps.db, {
    ...scope,
    now: deps.now(),
    limit: MAX_FAILURE_EMAILS_PER_RUN,
  })) {
    if (failedNow.has(id)) continue;
    if (!fits(RUN_COST.retry)) break;
    if (await sendFailureEmail(deps, id)) outcomes.push("failure_email");
  }
  return { outcomes };
}

/**
 * Spec 029: one step of a new-pipeline order. The data steps (Part A) run
 * while the order is `running`, the report steps (Part B) while it is
 * `reporting`; delivery (Part C) is not built yet, so a finished report
 * waits. A step that throws (a provider down) is
 * tried again on a later run; after `MAX_CLINIC_STEP_ERRORS` the order fails,
 * so a provider that keeps failing cannot keep spending until the deadline.
 */
async function clinicStep(
  deps: RunnerDeps,
  order: OrderRow,
  intake: ClinicIntake,
  owner: string,
  stepMs: number,
): Promise<StepOutcome> {
  const providers = deps.clinic?.providers(intake) ?? null;
  if (!providers || !deps.checks) return "waiting";
  const send = deps.checks.send;
  const leaseMs = stepMs + LEASE_SLACK_MS;
  const renew = () =>
    renewOrderLease(deps.db, {
      orderId: order.id,
      owner,
      now: deps.now(),
      leaseMs,
    });
  const scope = { db: deps.db, orderId: order.id, now: deps.now };
  const dataStep = () =>
    clinicDataStep(
      {
        db: deps.db,
        now: deps.now,
        providers,
        send,
        renew,
        sleep: deps.sleep,
        classifyNames: deps.clinic?.classifyNames,
      },
      order.id,
      intake,
    );
  // Gold recipe port, PR 6b-2: the stored recipe decides the path,
  // explicitly. A gold recipe ("emas") order never reaches the report steps
  // of another recipe, nor their model clients.
  const emas = intake.recipe === "emas";
  let result:
    | Awaited<ReturnType<typeof clinicDataStep>>
    | Awaited<ReturnType<typeof clinicReportStep>>
    | HasilLangkahEmas;
  try {
    result = await withOrderSpend<
      | Awaited<ReturnType<typeof clinicDataStep>>
      | Awaited<ReturnType<typeof clinicReportStep>>
      | HasilLangkahEmas
    >(scope, () =>
      emas
        ? emasStep(deps, order, intake, providers, dataStep)
        : order.state === "running"
          ? dataStep()
          : clinicReportStep(
              {
                db: deps.db,
                now: deps.now,
                providers,
                rulesPassed: deps.clinic?.rulesPassed,
                analystEnabled: deps.clinic?.analystEnabled,
                // By the stored recipe: only a fakta order gets the fakta
                // model steps.
                faktaModels:
                  intake.recipe === "fakta"
                    ? (deps.clinic?.faktaModels?.(intake) ?? null)
                    : undefined,
              },
              order.id,
              intake,
              new Date(order.started_at ?? order.created_at),
            ),
    );
  } catch (error) {
    if (error instanceof SpendCapError && error.reason === "order_limit") {
      if (usesReleaseQueue(intake))
        return holdForFounder(deps, order, "order_limit");
      await failClinicOrder(deps, order, "order_limit");
      return "failed";
    }
    const at = deps.now().toISOString();
    await putRecord(deps.db, {
      orderId: order.id,
      kind: "step-error",
      item: at,
      body: {
        // The order's state names the phase: data (running) or report.
        step: order.state,
        error:
          error instanceof Error
            ? `${error.name}: ${error.message}`.slice(0, 500)
            : "unknown",
      },
      now: deps.now(),
    }).catch(() => {});
    // Spec 032 R-14: errors before a Lanjutkan are not counted again.
    const resumedAt = order.release_resumed_at ?? null;
    const errors = (
      await recordItems(deps.db, order.id, "step-error").catch(() => [])
    ).filter((item) => !resumedAt || item > resumedAt);
    if (errors.length >= MAX_CLINIC_STEP_ERRORS) {
      if (usesReleaseQueue(intake))
        return holdForFounder(deps, order, "clinic_step_failed");
      await failClinicOrder(deps, order, "clinic_step_failed");
      return "failed";
    }
    return "clinic_retry";
  }
  if (result.kind === "failed") {
    if (usesReleaseQueue(intake))
      return holdForFounder(deps, order, result.code);
    await failClinicOrder(deps, order, result.code);
    return "failed";
  }
  if (result.kind === "data_done")
    return (await moveClinicOrderToReporting(deps.db, order.id))
      ? "to_reporting"
      : "skipped";
  if (result.kind === "report_done")
    // Spec 032 R-09: a `fakta` report waits for review; Kirim sends it.
    return usesReleaseQueue(intake)
      ? holdForFounder(deps, order, "report_done")
      : deliverClinicReport(deps, order, owner);
  return "clinic_step";
}

/**
 * Gold recipe port, PR 6b-2: one step of a gold recipe ("emas") order.
 *
 * - While it is `running`: the build pin is checked first, before any paid
 *   data work; then one E5 data step, as for a fakta order, ending with the
 *   fakta case steps (freeze, budget gate, name forms, fact book).
 * - While it is `reporting`: the gate before the first paid recipe call
 *   (`gerbangEmas`, until it has passed once under the build that runs),
 *   then `langkahEmas`, once per
 *   cron run, with this runner's build and the clients made for this
 *   runner's mode. The runner
 *   only ever touches orders of its own mode, so a live order gets the live
 *   clients and a synthetic order the synthetic ones; an order of another
 *   mode is left alone here too.
 *
 * What comes back is the shape the clinic step already routes: `failed`
 * (with its code; the reason is saved as `e-tunggu`) makes the order wait
 * for the founder, `report_done` makes it wait for review, and nothing is
 * ever sent to the customer.
 */
async function emasStep(
  deps: RunnerDeps,
  order: OrderRow,
  intake: ClinicIntake,
  providers: ClinicProviders,
  dataStep: () => ReturnType<typeof clinicDataStep>,
): Promise<Awaited<ReturnType<typeof clinicDataStep>> | HasilLangkahEmas> {
  if (order.mode !== deps.mode) return { kind: "progress", did: "e-mode" };
  const build = deps.clinic?.emasBuild ?? null;
  if (order.state === "running") {
    const beda = await cekBuildSebelumData(
      { db: deps.db, now: deps.now, build },
      { orderId: order.id },
    );
    if (beda) return beda;
    const hasil = await dataStep();
    // The budget gate of the case freeze saved its numbers; the reason is
    // saved in words too, for the review card (review 292-N8).
    if (hasil.kind === "failed" && hasil.code === "budget_short")
      await catatGerbangBeku(
        { db: deps.db, now: deps.now },
        { orderId: order.id },
      );
    return hasil;
  }
  // Before the first paid recipe call of this build: what is left of the
  // order's USD 10 must cover a normal run plus one retry. The result is
  // kept per build, so an approved replacement build is asked again.
  const sempit = await gerbangEmas(
    { db: deps.db, now: deps.now, build },
    { orderId: order.id },
  );
  if (sempit) return sempit;
  return langkahEmas(
    { db: deps.db, now: deps.now, klien: providers, build },
    { orderId: order.id, intake },
  );
}

/**
 * Spec 032 R-09, R-14: the order waits for the founder ("menunggu Yasir")
 * instead of failing or being sent: no failure email, nothing to the
 * recipient, no further paid call. The founder gets one notice per entry,
 * with the order number, the reason and the review card's address, never
 * the report itself.
 */
async function holdForFounder(
  deps: RunnerDeps,
  order: OrderRow,
  reason: ReleaseReason,
): Promise<StepOutcome> {
  const now = deps.now();
  // The notice is made first and written in the same batch as the entry
  // into the queue, so the order never waits without it.
  const orderNumber = await ensureOrderNumber(deps.db, order).catch(() => null);
  const notice = orderNumber
    ? {
        kind:
          reason === "report_done"
            ? "clinic_report_review"
            : "clinic_order_awaiting",
        // Unique per entry into the queue: the number and the entry time.
        subject: `${orderNumber} ${now.toISOString()}`,
        detail: {
          order_number: orderNumber,
          reason,
          card_url: reviewCardUrl(deps.siteOrigin, orderNumber),
          route: await routeLine(
            deps.db,
            order.id,
            new Date(order.started_at ?? order.created_at),
            now,
          ).catch(() => null),
        },
        now,
      }
    : undefined;
  return (await queueForFounder(deps.db, {
    orderId: order.id,
    reason,
    now,
    notice,
  }))
    ? "awaiting_founder"
    : "skipped";
}

/** Spec 029 R-20: the order fails (failure email as for any order), and
 * the founder is told which step stopped it. */
async function failClinicOrder(
  deps: RunnerDeps,
  order: OrderRow,
  code: string,
): Promise<void> {
  if (!(await failOrder(deps, order.id, code))) return;
  await clinicFailedNotice(deps, order, code);
}

async function clinicFailedNotice(
  deps: RunnerDeps,
  order: OrderRow,
  code: string,
): Promise<void> {
  const orderNumber = await ensureOrderNumber(deps.db, order).catch(() => null);
  if (!orderNumber) return;
  // R-20: the step that stopped it, with the last error for a step that
  // kept throwing.
  const errors = await listRecords<{ error: string; step?: string }>(
    deps.db,
    order.id,
    "step-error",
  ).catch(() => []);
  // The last error belongs to the failure only when errors stopped it.
  const last = code === "clinic_step_failed" ? errors.at(-1)?.body : undefined;
  await recordFounderNotice(deps.db, {
    kind: "clinic_order_failed",
    subject: orderNumber,
    detail: {
      order_number: orderNumber,
      reason: last
        ? `${code} (${last.step ?? order.state}: ${last.error})`
        : `${code} (${order.state})`,
      route: await routeLine(
        deps.db,
        order.id,
        new Date(order.started_at ?? order.created_at),
        deps.now(),
      ).catch(() => null),
    },
    now: deps.now(),
  }).catch(() => false);
}

/** Spec 029 R-17, R-18: the finished report is saved on the order (once),
 * then the ready email goes out with its private link. Spec 032: a `fakta`
 * order never comes here; Kirim sends it (`sendReleasedClinicReport`). */
export async function deliverClinicReport(
  deps: RunnerDeps,
  order: OrderRow,
  owner: string,
): Promise<StepOutcome> {
  // Gold recipe port, PR 6b-2: a gold recipe ("emas") order is never
  // delivered from here. Its report waits for the founder's review, and
  // only his Kirim releases it (PR 7b: `rilisEmas`).
  if (parseClinicIntake(order.intake_json)?.recipe === "emas") return "waiting";
  if (!order.report_json) {
    const report = await getRecord<SavedClinicReport>(
      deps.db,
      order.id,
      "report",
    );
    if (!report) return "waiting";
    await saveReport(deps.db, {
      orderId: order.id,
      owner,
      reportJson: JSON.stringify({
        kind: "clinic-v1",
        title: report.title,
        markdown: report.markdown,
        ...(report.overview ? { overview: report.overview } : {}),
      }),
      now: deps.now(),
    });
    // Spec 030 R-20: the founder sees the route, cost and time in one line.
    const orderNumber = await ensureOrderNumber(deps.db, order).catch(
      () => null,
    );
    if (orderNumber)
      await recordFounderNotice(deps.db, {
        kind: "clinic_order_delivered",
        subject: orderNumber,
        detail: {
          order_number: orderNumber,
          route: await routeLine(
            deps.db,
            order.id,
            new Date(order.started_at ?? order.created_at),
            deps.now(),
          ).catch(() => null),
        },
        now: deps.now(),
      }).catch(() => false);
  }
  const latest = await getOrder(deps.db, order.id);
  if (!latest?.report_json) return "waiting";
  return readyEmailStep(deps, latest);
}

export type ReleasedSendResult =
  /** The email service accepted the email; the order is delivered. */
  | "delivered"
  /** Not accepted (or no sender): the order keeps waiting, released, and
   * the next Kirim sends the same email with the same link. */
  | "email_pending"
  /** No released version waits to be sent. */
  | "not_released";

/**
 * Spec 032 R-15: the email of the version Kirim released (release.ts
 * `releaseVersion`; for a gold recipe order since PR 7b, `rilisEmas`, and
 * the email is the two-document one). Every try uses the link secret made at release
 * (`release_link_pending`), so the same hash and the same idempotency key:
 * a second click, or a retry after a crash once the email service accepted
 * the email, never sends a second email (the service answers the same key
 * with the first message) and the link keeps working. Only once the email
 * is accepted does the order become delivered, in one batch that also
 * clears the wait and the pending secret and records the founder's
 * "terkirim" notice; a failed send leaves the order waiting, never a
 * failure email.
 */
export async function sendReleasedClinicReport(
  deps: Pick<
    RunnerDeps,
    "db" | "sender" | "siteOrigin" | "now" | "sleep" | "founderReportCopy"
  >,
  orderId: string,
): Promise<ReleasedSendResult> {
  const order = await getOrder(deps.db, orderId);
  if (
    !order ||
    order.state !== "reporting" ||
    order.release_status !== "awaiting" ||
    !order.release_version ||
    !order.report_json
  )
    return "not_released";
  // Gold recipe port, PR 7b: a gold recipe ("emas") order is sent from
  // here only as the pair the founder's Kirim released (`rilisEmas`), and
  // only while that pair is whole: the report on the row is the released
  // version, reckoned again, and the appendix row of that version holds
  // its own text (`dokumenRilis`). Anything else on the row (a forged
  // version, a report of another shape, a damaged appendix) sends nothing.
  const emas = parseClinicIntake(order.intake_json)?.recipe === "emas";
  if (
    emas &&
    !(await dokumenRilis(deps.db, {
      orderId,
      row: {
        report_json: order.report_json,
        intake_json: order.intake_json ?? "",
        release_version: order.release_version,
      },
      dokumen: "laporan",
    }))
  )
    return "not_released";
  const orderNumber = await ensureOrderNumber(deps.db, order);
  const history = await emailHistory(deps.db, { orderId, kind: "ready" });
  if (history.accepted === 0) {
    const secret = order.release_link_pending;
    if (!deps.sender || !secret || order.link_off) return "email_pending";
    const linkHash = await sha256Hex(secret);
    // The stored hash is the one made at release; anything else (support
    // replaced the link) is not sent.
    if (linkHash !== order.link_hash) return "email_pending";
    const idempotencyKey = `nuave-order-${orderNumber}-release-${order.release_version.slice(0, 12)}-${linkHash.slice(0, 12)}`;
    const mail = emas
      ? // PR 7b: one email that names and links both documents, the
        // report and its appendix, under the one link secret.
        await emailRilisEmas(deps.db, {
          order,
          siteOrigin: deps.siteOrigin,
          secret,
          orderNumber,
        })
      : readyEmail({
          businessName: order.business_name,
          link: `${deps.siteOrigin}/r#${secret}`,
          orderNumber,
          scope: parseClinicIntake(order.intake_json)?.area.name,
          // The day the answers were asked (the first saved ChatGPT
          // answer), not the order's start: an order run from a stored one
          // keeps the stored order's answers and their times (Spec 032
          // R-13).
          observedAt:
            (
              await firstRecordAt(deps.db, orderId, "ask-chatgpt")
            )?.toISOString() ?? order.started_at,
          questionCount: 18,
          // Spec 032 R-15: the released version's PDF downloads from the
          // report page, so the email says so (other clinic emails keep
          // `pdf: false`).
          pdf: true,
        });
    const bcc = deps.founderReportCopy?.length
      ? [...deps.founderReportCopy]
      : undefined;
    const result = await sendWithinAttempt(
      deps.sender,
      { to: order.email, ...mail, idempotencyKey, ...(bcc ? { bcc } : {}) },
      { sleep: deps.sleep },
    );
    await recordEmail(deps.db, {
      orderId,
      kind: "ready",
      attempt: history.next,
      idempotencyKey,
      accepted: result.accepted,
      messageId: result.messageId ?? null,
      now: deps.now(),
    });
    if (!result.accepted) return "email_pending";
  }
  const now = deps.now();
  const route = await routeLine(
    deps.db,
    order.id,
    new Date(order.started_at ?? order.created_at),
    now,
  ).catch(() => null);
  const delivered = await endOrder(deps.db, {
    orderId,
    from: ["reporting"],
    to: "delivered",
    onlyIfReleaseQueued: true,
    now: deps.now,
    alsoRun: [
      deps.db
        .prepare(
          `UPDATE orders
           SET release_status = NULL, release_reason = NULL,
               release_since = NULL, release_link_pending = NULL
           WHERE id = ?1 AND state = 'delivered'`,
        )
        .bind(orderId),
      // Spec 030 R-20, Spec 032 R-09: "terkirim" only after acceptance.
      noticeStatement(
        deps.db,
        {
          kind: "clinic_order_delivered",
          subject: orderNumber,
          detail: { order_number: orderNumber, route },
          now,
        },
        {
          sql: `EXISTS (SELECT 1 FROM orders WHERE id = ?6
                        AND state = 'delivered')`,
          values: [orderId],
        },
      ),
    ],
  });
  return delivered ? "delivered" : "not_released";
}

/** Becoming `failed` happens once and sends the failure email. A paid order
 * (not a test pass, not a legacy order) that fails also records one founder
 * notice in the same write (R-21): `paid_not_started` for the 7-day sweep,
 * `paid_order_failed` for any other code. */
async function failOrder(
  deps: RunnerDeps,
  orderId: string,
  code: string,
  from: readonly OrderState[] = ["running", "reporting"],
): Promise<boolean> {
  const ended = await endOrder(deps.db, {
    orderId,
    from,
    to: "failed",
    failureCode: code,
    // No accepted ready email: a link that may have got through stops working.
    clearUndeliveredLink: true,
    now: deps.now,
    alsoRun: [
      orderFailedNoticeStatement(deps.db, {
        orderId,
        code,
        amount: ORDER_GROSS_AMOUNT_TEXT,
        now: deps.now(),
      }),
    ],
  });
  if (ended) await sendFailureEmail(deps, orderId);
  return ended;
}

async function sendFailureEmail(
  deps: RunnerDeps,
  orderId: string,
): Promise<boolean> {
  const order = await getOrder(deps.db, orderId);
  if (!order || !deps.sender) return false;
  const history = await emailHistory(deps.db, { orderId, kind: "failure" });
  // Retries back off; the cron's retry list already leaves out orders that
  // are still waiting, so this only guards a direct call.
  if (emailBackingOff(history, deps.now())) return false;
  const attempt = history.next;
  // R-03: the key names the order number, never the internal order ID. An order
  // made by S3 code gets its number now (R-23).
  const orderNumber = await ensureOrderNumber(deps.db, order);
  const idempotencyKey = `nuave-order-${orderNumber}-failure-${attempt}`;
  const mail = failureEmail({
    businessName: order.business_name,
    orderNumber,
  });
  const result = await sendWithinAttempt(
    deps.sender,
    { to: order.email, ...mail, idempotencyKey },
    { sleep: deps.sleep },
  );
  await recordEmail(deps.db, {
    orderId,
    kind: "failure",
    attempt,
    idempotencyKey,
    accepted: result.accepted,
    messageId: result.messageId ?? null,
    now: deps.now(),
  });
  return result.accepted;
}

/* --------------------------------- questions ------------------------------- */

async function questionStep(
  deps: RunnerDeps,
  order: OrderRow,
  owner: string,
  stepMs: number,
): Promise<StepOutcome> {
  const intake = parseIntake(order);
  if (!intake) {
    await failOrder(deps, order.id, "intake_invalid");
    return "failed";
  }
  const setup = setupOf(intake);
  if (setup) return twoSourceStep(deps, order, intake, setup, owner, stepMs);
  await exhaustSpentQuestions(deps.db, { orderId: order.id, now: deps.now() });
  const questions = await listQuestions(deps.db, order.id);
  // R-23: an order that cannot finish (attempts used) becomes `failed`.
  if (questions.some((question) => question.status === "exhausted")) {
    await failOrder(deps, order.id, "question_failed");
    return "question_failed";
  }
  // R-20: after ten saved results the order moves to `reporting`.
  if (questions.every((question) => question.status === "done")) {
    return (await moveToReporting(deps.db, order.id))
      ? "to_reporting"
      : "skipped";
  }
  const nowIso = iso(deps.now());
  const next = questions.find(
    (question) =>
      question.status === "pending" &&
      question.attempts < MAX_ATTEMPTS_PER_QUESTION &&
      (!question.claim_until || question.claim_until <= nowIso) &&
      (!question.next_attempt_at || question.next_attempt_at <= nowIso),
  );
  if (!next) return "waiting";
  const prompt = intake.prompts.find(
    (item) => item.prompt_id === next.prompt_id,
  );
  if (!prompt) {
    await failOrder(deps, order.id, "intake_invalid");
    return "failed";
  }

  const leaseMs = stepMs + LEASE_SLACK_MS;
  // R-18: renew before each question claim and each paid call; stop if it fails.
  if (
    !(await renewOrderLease(deps.db, {
      orderId: order.id,
      owner,
      now: deps.now(),
      leaseMs,
    }))
  ) {
    return "skipped";
  }
  const attempt = await claimQuestion(deps.db, {
    orderId: order.id,
    promptId: next.prompt_id,
    owner,
    now: deps.now(),
    claimMs: stepMs + LEASE_SLACK_MS,
  });
  if (attempt === null) return "skipped";
  if (
    !(await renewOrderLease(deps.db, {
      orderId: order.id,
      owner,
      now: deps.now(),
      leaseMs,
    }))
  ) {
    return "skipped";
  }

  const safetyIdentifier = await orderSafetyIdentifier(order.id);
  let observation: AuditObservation;
  try {
    observation = await withOrderSpend(
      { db: deps.db, orderId: order.id, now: deps.now },
      () =>
        deps.execute({
          prompt,
          brief: intake.context,
          safety_identifier: safetyIdentifier,
          // The browser's budget is never used; the order's hold decides (R-09).
          budget: serverOwnedAuditBudget(),
          signal: AbortSignal.timeout(OBSERVATION_CALL_TIMEOUT_MS),
        }),
    );
  } catch (error) {
    if (error instanceof SpendCapError) {
      if (error.reason === "order_limit") {
        // R-09/AC-06: the next call would pass the hold. It was not sent.
        await saveQuestionFailure(deps.db, {
          orderId: order.id,
          promptId: next.prompt_id,
          owner,
          exhausted: true,
          nextAttemptAt: null,
          failure: "order_limit",
          attemptsJson: next.attempts_json,
        });
        await failOrder(deps, order.id, "order_limit");
        return "failed";
      }
      if (error.reason === "order_refused") return "skipped";
      // The ledger was unavailable or the day's cap is full: nothing was sent,
      // so the attempt is given back and tried again on a later run.
      await saveQuestionFailure(deps.db, {
        orderId: order.id,
        promptId: next.prompt_id,
        owner,
        exhausted: false,
        nextAttemptAt: null,
        failure: "ledger_unavailable",
        attemptsJson: next.attempts_json,
        refund: true,
      });
      return "question_retry";
    }
    // Any other throw is one failed attempt: its cost, if any, stays held.
    observation = failedObservation(prompt, error);
  }

  const classification = classifyObservationFailure(observation);
  if (classification.evaluable) {
    const stamped = stampTelemetryAttempt(observation, attempt);
    const earlier = JSON.parse(next.attempts_json) as AuditCallTelemetry[];
    const saved = await saveQuestionDone(deps.db, {
      orderId: order.id,
      promptId: next.prompt_id,
      owner,
      observationJson: JSON.stringify({
        ...stamped,
        telemetry: [...earlier, ...stamped.telemetry],
      }),
    });
    if (!saved) return "skipped";
    await moveToReporting(deps.db, order.id);
    return "question_done";
  }

  const failed = stampTelemetryFailureCategory(
    stampTelemetryAttempt(
      observation.run_status === "failed"
        ? observation
        : markObservationFailed(observation, failedTestReason(observation)),
      attempt,
    ),
    classification.category,
  );
  const exhausted =
    classification.category === "non_retryable" ||
    attempt >= MAX_ATTEMPTS_PER_QUESTION;
  const earlier = JSON.parse(next.attempts_json) as AuditCallTelemetry[];
  await saveQuestionFailure(deps.db, {
    orderId: order.id,
    promptId: next.prompt_id,
    owner,
    exhausted,
    nextAttemptAt:
      !exhausted && classification.category !== "non_retryable"
        ? new Date(
            deps.now().getTime() +
              retryBackoffMs(classification.category, attempt),
          )
        : null,
    failure: classification.category,
    attemptsJson: JSON.stringify([...earlier, ...failed.telemetry]),
  });
  if (exhausted) {
    await failOrder(deps, order.id, "question_failed");
    return "question_failed";
  }
  return "question_retry";
}

/* ------------------------- Spec 018: two sources ------------------------- */

type Settled<T> = { ok: true; value: T } | { ok: false; error: unknown };
const settle = <T>(promise: Promise<T>): Promise<Settled<T>> =>
  promise.then(
    (value) => ({ ok: true as const, value }),
    (error: unknown) => ({ ok: false as const, error }),
  );

/** R-12..R-15, R-19: one step of a two-source order. On the first attempt
 * both sources are asked in parallel; a retry asks only the source that
 * failed (R-14). Once every check is final, the R-19 gate decides between the
 * report and the order failing as today. */
/** R-27: synthetic checks cost nothing and answer at once, so a synthetic
 * retry waits for no backoff; the journey reaches its report in one sitting. */
function checkBackoff(mode: OrderMode) {
  return (...args: Parameters<typeof retryBackoffMs>) =>
    mode === "synthetic" ? 0 : retryBackoffMs(...args);
}

async function twoSourceStep(
  deps: RunnerDeps,
  order: OrderRow,
  intake: Intake,
  setup: TwoSourceSetup,
  owner: string,
  stepMs: number,
): Promise<StepOutcome> {
  if (!deps.checks) return "waiting";
  const backoff = checkBackoff(deps.mode);
  await exhaustSpentSources(deps.db, { orderId: order.id, now: deps.now() });
  const rows = await listQuestions(deps.db, order.id);
  const settled = await settleTwoSourceGate(deps, order.id, rows);
  if (settled) return settled;
  const nowIso = iso(deps.now());
  let next: OrderQuestionRow | null = null;
  let due = { chatgpt: false, google: false };
  for (const row of rows) {
    if (row.claim_until && row.claim_until > nowIso) continue;
    const sources = dueSources(row, nowIso);
    if (sources.chatgpt || sources.google) {
      next = row;
      due = sources;
      break;
    }
  }
  if (!next) return "waiting";
  const prompt = intake.prompts.find(
    (item) => item.prompt_id === next.prompt_id,
  );
  if (!prompt) {
    await failOrder(deps, order.id, "intake_invalid");
    return "failed";
  }
  const leaseMs = stepMs + LEASE_SLACK_MS;
  const renew = () =>
    renewOrderLease(deps.db, {
      orderId: order.id,
      owner,
      now: deps.now(),
      leaseMs,
    });
  if (!(await renew())) return "skipped";
  const claimed = await claimQuestionSources(deps.db, {
    orderId: order.id,
    promptId: next.prompt_id,
    owner,
    now: deps.now(),
    claimMs: leaseMs,
    ...due,
  });
  if (!claimed) return "skipped";
  if (!(await renew())) return "skipped";

  const ordinal = intake.prompts.indexOf(prompt) + 1;
  const scope = { db: deps.db, orderId: order.id, now: deps.now };
  const ask = (source: CheckSource, attempt: number) =>
    settle(
      withOrderSpend(scope, () =>
        deps.checks!.send({
          source,
          // R-13: both sources receive the approved text, byte for byte.
          body:
            source === "chatgpt"
              ? chatgptCheckBody(prompt.question)
              : googleCheckBody(prompt.question, setup.google.code),
          ordinal,
          attempt,
          names: setup.names.confirmed,
        }),
      ),
    );
  const [chatgptCall, googleCall] = await Promise.all([
    due.chatgpt ? ask("chatgpt", claimed.attempts) : null,
    due.google ? ask("google", claimed.g_attempts) : null,
  ]);

  // The order's own hold would be passed: nothing more is sent (R-09).
  const spendError = (call: Settled<CheckSend> | null) =>
    call && !call.ok && call.error instanceof SpendCapError
      ? call.error.reason
      : null;
  const reasons = [spendError(chatgptCall), spendError(googleCall)];
  if (reasons.includes("order_limit")) {
    await saveSourceResults(deps.db, {
      orderId: order.id,
      promptId: next.prompt_id,
      owner,
      chatgpt: due.chatgpt
        ? {
            status: "exhausted",
            nextAttemptAt: null,
            failure: "order_limit",
            attemptsJson: next.attempts_json,
            observationJson: null,
            factsJson: null,
          }
        : null,
      google: due.google
        ? {
            status: "exhausted",
            nextAttemptAt: null,
            failure: "order_limit",
            empty: next.g_empty,
            resultJson: null,
          }
        : null,
    });
    await failOrder(deps, order.id, "order_limit");
    return "failed";
  }
  if (reasons.includes("order_refused")) return "skipped";

  const now = deps.now();
  let unavailable = false;
  const chatgpt: ChatGptSave | null = chatgptCall
    ? (() => {
        const earlier = JSON.parse(next.attempts_json) as AuditCallTelemetry[];
        if (!chatgptCall.ok) {
          if (chatgptCall.error instanceof SpendCapError)
            // The ledger refused or was unavailable: nothing was sent, so the
            // attempt is given back and tried again on a later run.
            return {
              status: "pending",
              nextAttemptAt: null,
              failure: "ledger_unavailable",
              attemptsJson: next.attempts_json,
              observationJson: null,
              factsJson: null,
              refund: true,
            };
        }
        const read = chatgptCall.ok
          ? readChatGptAttempt({
              send: chatgptCall.value,
              prompt,
              attempt: claimed.attempts,
              names: setup.names,
            })
          : null;
        if (read?.kind === "answered") {
          const observation =
            deps.mode === "synthetic"
              ? {
                  ...read.observation,
                  system: SYNTHETIC_LOCAL_FIXTURE_SYSTEM,
                  requested_model: SYNTHETIC_LOCAL_FIXTURE_SYSTEM,
                  returned_model: SYNTHETIC_LOCAL_FIXTURE_SYSTEM,
                }
              : read.observation;
          return {
            status: "done",
            nextAttemptAt: null,
            failure: null,
            attemptsJson: next.attempts_json,
            observationJson: JSON.stringify({
              ...observation,
              telemetry: [...earlier, ...observation.telemetry],
            }),
            factsJson: JSON.stringify(read.facts),
          };
        }
        const reason =
          read?.kind === "failed"
            ? read.reason
            : "The ChatGPT check could not be sent.";
        const telemetry =
          read?.kind === "failed" ? [...earlier, read.telemetry] : earlier;
        if (read?.kind === "failed" && read.unavailable) unavailable = true;
        const exhausted =
          (read?.kind === "failed" && !read.retry) ||
          claimed.attempts >= MAX_ATTEMPTS_PER_QUESTION;
        return {
          status: exhausted ? "exhausted" : "pending",
          nextAttemptAt: exhausted
            ? null
            : new Date(now.getTime() + backoff("temporary", claimed.attempts)),
          failure: reason,
          attemptsJson: JSON.stringify(telemetry),
          // R-20: the honest failed record the report shows.
          observationJson: exhausted
            ? JSON.stringify(
                failedChatGptObservation({
                  prompt,
                  reason,
                  telemetry,
                  at: now,
                }),
              )
            : null,
          factsJson: null,
        };
      })()
    : null;

  const google: GoogleSave | null = googleCall
    ? (() => {
        if (!googleCall.ok && googleCall.error instanceof SpendCapError)
          return {
            status: "pending",
            nextAttemptAt: null,
            failure: "ledger_unavailable",
            empty: next.g_empty,
            resultJson: null,
            refund: true,
          };
        const where = {
          promptId: prompt.prompt_id,
          question: prompt.question,
          locationCode: setup.google.code,
          locationName: setup.google.name,
        };
        const read = googleCall.ok
          ? readGoogleAttempt({
              send: googleCall.value,
              ...where,
              names: setup.names,
            })
          : null;
        if (read?.kind === "done")
          return {
            status: "done",
            nextAttemptAt: null,
            failure: null,
            empty: next.g_empty,
            resultJson: JSON.stringify(read.check),
          };
        if (read?.kind === "empty") {
          // R-17: an empty element is retried once, then counted as not shown.
          if (
            next.g_empty >= 1 ||
            claimed.g_attempts >= MAX_ATTEMPTS_PER_QUESTION
          )
            return {
              status: "done",
              nextAttemptAt: null,
              failure: null,
              empty: next.g_empty + 1,
              resultJson: JSON.stringify(
                notShownAfterEmpty({
                  send: (googleCall as { value: CheckSend }).value,
                  ...where,
                }),
              ),
            };
          return {
            status: "pending",
            nextAttemptAt: new Date(
              now.getTime() + backoff("empty_or_unusable", claimed.g_attempts),
            ),
            failure: "empty_overview",
            empty: next.g_empty + 1,
            resultJson: null,
          };
        }
        if (read?.kind === "failed" && read.unavailable) unavailable = true;
        const exhausted =
          (read?.kind === "failed" && !read.retry) ||
          claimed.g_attempts >= MAX_ATTEMPTS_PER_QUESTION;
        return {
          status: exhausted ? "exhausted" : "pending",
          nextAttemptAt: exhausted
            ? null
            : new Date(
                now.getTime() + backoff("temporary", claimed.g_attempts),
              ),
          failure:
            read?.kind === "failed"
              ? read.reason
              : "The Google check could not be sent.",
          empty: next.g_empty,
          resultJson: null,
        };
      })()
    : null;

  const saved = await saveSourceResults(deps.db, {
    orderId: order.id,
    promptId: next.prompt_id,
    owner,
    chatgpt,
    google,
  });
  if (!saved) return "skipped";
  if (unavailable) {
    // R-21: credentials, access, balance or cost limit; at most once a day.
    await recordFounderNotice(deps.db, {
      kind: "dataforseo_unavailable",
      subject: utcDayOf(now),
      now,
    }).catch(() => false);
  }
  const final = (status: string | null | undefined) =>
    status === "done" || status === "exhausted";
  const questionFinal =
    final(chatgpt?.status ?? next.status) &&
    final(google?.status ?? next.g_status);
  if (!questionFinal) return "question_retry";
  const after = await listQuestions(deps.db, order.id);
  // As the one-source step: the step that finishes a question is
  // "question_done", also when it moves the order on to its report.
  const ended = await settleTwoSourceGate(deps, order.id, after);
  return ended === null || ended === "to_reporting" ? "question_done" : ended;
}

/** R-19: once every check is final, the gate decides. Returns the step's
 * outcome, or null while checks are still open. */
async function settleTwoSourceGate(
  deps: RunnerDeps,
  orderId: string,
  rows: OrderQuestionRow[],
): Promise<StepOutcome | null> {
  const gate = twoSourceGate(rows);
  if (!gate.allFinal) return null;
  if (!gate.passes) {
    // Fewer than 5 of 10 checks for a source: no report, the order fails as
    // today (failure email, paid_order_failed notice).
    await failOrder(deps, orderId, "checks_below_gate");
    return "question_failed";
  }
  return (await moveTwoSourceToReporting(deps.db, orderId))
    ? "to_reporting"
    : "skipped";
}

function failedObservation(
  prompt: AuditPrompt,
  error: unknown,
): AuditObservation {
  return {
    prompt_id: prompt.prompt_id,
    category: prompt.category,
    branded: prompt.branded,
    question: prompt.question,
    instruction_version: "",
    system: "",
    requested_model: "",
    returned_model: "",
    response_id: "",
    observed_at: new Date().toISOString(),
    raw_answer: "",
    sources: [],
    run_status: "failed",
    failure_reason:
      error instanceof Error ? error.message : "The request failed.",
    telemetry: [],
  } as unknown as AuditObservation;
}

/* ---------------------------------- report -------------------------------- */

async function reportStep(
  deps: RunnerDeps,
  order: OrderRow,
  owner: string,
  stepMs: number,
): Promise<StepOutcome> {
  // The saved report never changes: once it exists, only the email is left.
  if (order.report_json) return readyEmailStep(deps, order);

  const intake = parseIntake(order);
  if (!intake) {
    await failOrder(deps, order.id, "intake_invalid");
    return "failed";
  }
  // Spec 021 B-08: a two-source order's pages are read first, in their own
  // step, which takes no report attempt.
  if (setupOf(intake) && needsPagesStep(deps, order))
    return pagesStep(deps, order, intake, owner);
  const savedPages = parseSavedPages(order.pages_json ?? null);
  const leaseMs = stepMs + LEASE_SLACK_MS;
  const attempt = await claimReportAttempt(deps.db, {
    orderId: order.id,
    owner,
  });
  if (attempt === null) {
    // No attempt could be claimed: either none is left (R-19, checked from D1:
    // final) or the report was saved or the order moved on since it was read.
    const latest = await getOrder(deps.db, order.id);
    if (latest?.state === "reporting" && latest.report_json) {
      return readyEmailStep(deps, latest);
    }
    if (latest?.state !== "reporting") return "skipped";
    await failOrder(deps, order.id, "report_limit");
    return "report_failed";
  }
  if (
    !(await renewOrderLease(deps.db, {
      orderId: order.id,
      owner,
      now: deps.now(),
      leaseMs,
    }))
  ) {
    return "skipped";
  }

  const rows = await listQuestions(deps.db, order.id);
  const { setup, observations, input } = await orderReportInput({
    orderId: order.id,
    intake,
    rows,
    mode: deps.mode,
    now: deps.now(),
    pages: pagesForWriter(savedPages),
  });

  let code: ReportFailureCode;
  try {
    assertReportGenerationGate(input);
    const report = await withOrderSpend(
      { db: deps.db, orderId: order.id, now: deps.now },
      () =>
        createValidatedAuditReport(input, async (...args) => {
          // R-18: the language-fix call is a second provider call; renew the
          // lease first so it cannot run on a lease that has lapsed.
          if (args[1] !== undefined) {
            const renewed = await renewOrderLease(deps.db, {
              orderId: order.id,
              owner,
              now: deps.now(),
              leaseMs,
            });
            if (!renewed) throw new SpendCapError("order_refused");
            // The language fix is a report provider call too (R-19): count it
            // in D1 before it is sent, so an order makes at most three report
            // calls in all, however the steps split them.
            const counted = await claimReportAttempt(deps.db, {
              orderId: order.id,
              owner,
            });
            if (counted === null) {
              throw new AuditBudgetError("The report call ceiling is reached.");
            }
          }
          return deps.generateReport(...args);
        }),
    );
    const saved = await saveReport(deps.db, {
      orderId: order.id,
      owner,
      reportJson: JSON.stringify(
        withTwoSourceBlock(report, {
          rows,
          prompts: intake.prompts,
          observations,
          setup,
          orderNumber: order.order_number,
        }),
      ),
      now: deps.now(),
      // Spec 021 B-08: once the report is saved, only the page addresses
      // stay, not their text.
      pagesJson:
        savedPages && addressesOnly(savedPages) !== savedPages
          ? JSON.stringify(addressesOnly(savedPages))
          : null,
    });
    if (!saved) return "skipped";
    // Send the ready email now; `delivered` needs Resend to accept it. A
    // failure here (for example a database error) never touches the saved
    // report: the next run retries through the report_json path.
    try {
      const fresh = await getOrder(deps.db, order.id);
      if (fresh) await readyEmailStep(deps, fresh);
    } catch {
      // retried on the next run
    }
    return "report_saved";
  } catch (error) {
    if (error instanceof SpendCapError) {
      if (error.reason === "order_limit") {
        await failOrder(deps, order.id, "order_limit");
        return "report_failed";
      }
      if (error.reason === "order_refused") return "skipped";
      // Nothing was sent: give the attempt back and try again on a later run.
      await refundReportAttempt(deps.db, { orderId: order.id, owner });
      return "report_retry";
    } else if (error instanceof ReportPipelineError) {
      code = error.code;
    } else if (error instanceof AuditCallExecutionError) {
      code = "REPORT_TRANSIENT_FAILURE";
    } else if (error instanceof AuditBudgetError) {
      code = "REPORT_LIMIT_EXHAUSTED";
    } else {
      code = "REPORT_INTEGRITY_FAILURE";
    }
  }
  // R-19: `classifyReportRecovery` decides, with the attempts stored in D1.
  // The calls made so far, as D1 counts them (a language fix counts as one).
  const latest = await getOrder(deps.db, order.id);
  const recovery = classifyReportRecovery(
    code,
    latest?.report_attempts ?? attempt,
  );
  if (!recovery.can_retry) {
    await failOrder(deps, order.id, code.toLowerCase());
    return "report_failed";
  }
  return "report_retry";
}

/** What an order's next audit step is and needs: its cost on the run's
 * meter, its time (the lease and the budget are built from it), and whether
 * it is a long step (a page reading or a Claude report). */
function stepPlan(
  deps: RunnerDeps,
  order: OrderRow,
): { cost: number; long: boolean; stepMs: number } {
  // Spec 029: a new-pipeline step runs alone, as the run's first step.
  if (parseClinicIntake(order.intake_json))
    return { cost: RUN_COST.clinic, long: true, stepMs: CLINIC_STEP_MS };
  const twoSource = setupOf(parseIntake(order)) !== null;
  const writing = order.state === "reporting" && !order.report_json;
  const readsPages = writing && twoSource && needsPagesStep(deps, order);
  const long =
    readsPages || (writing && twoSource && deps.claudeReports === true);
  return {
    cost:
      order.state === "running"
        ? RUN_COST.question
        : readsPages
          ? RUN_COST.pages
          : order.report_json
            ? RUN_COST.light
            : RUN_COST.heavy,
    long,
    stepMs:
      order.state === "reporting"
        ? readsPages
          ? PAGES_STEP_MS
          : long
            ? CLAUDE_REPORT_STEP_MS
            : REPORT_STEP_MS
        : twoSource
          ? TWO_SOURCE_STEP_MS
          : OBSERVATION_STEP_MS,
  };
}

/** Spec 021 B-08: true when the order's pages still need a pages step: the
 * runner reads pages (live), and the order has none saved, only its own
 * site's from step 3, or a reading started that may still be tried or must
 * be given up. */
function needsPagesStep(deps: RunnerDeps, order: OrderRow): boolean {
  if (!deps.pages) return false;
  const saved = parseSavedPages(order.pages_json ?? null);
  return (
    saved === null || saved.status === "reading" || saved.status === "own_read"
  );
}

/** Spec 021 B-08: one reading of the order's pages, saved for its report.
 * A marker is saved first, so a run that dies mid-read is counted; after
 * `MAX_READING_TRIES` the order goes on without pages. A stopped or given-up
 * reading records one founder notice a day. */
async function pagesStep(
  deps: RunnerDeps,
  order: OrderRow,
  intake: Intake,
  owner: string,
): Promise<StepOutcome> {
  const saved = parseSavedPages(order.pages_json ?? null);
  const tries = saved?.status === "reading" ? saved.tries : 0;
  // The own site read at step 3 (founder decision 2026-10-28): kept through
  // every marker, never read again, and joined by the cited pages.
  const own = ownPagesSaved(saved);
  const withOwn = (pages: SavedPages): SavedPages =>
    own && pages.status === "reading" ? { ...pages, own } : pages;
  const ownOnly = (): SavedPages => ({
    status: own!.stopped === undefined ? "read" : "partial",
    tries,
    pages: own!.pages,
    unread: own!.unread,
    ...(own!.stopped === undefined ? {} : { stopped: own!.stopped }),
    requests: own!.requests,
  });
  const save = (pages: SavedPages) =>
    savePages(deps.db, {
      orderId: order.id,
      owner,
      pagesJson: JSON.stringify(withOwn(pages)),
    });
  const notice = (status: number | null) =>
    recordFounderNotice(deps.db, {
      kind: "pages_unread",
      subject: utcDayOf(deps.now()),
      detail: { status, order_number: order.order_number },
      now: deps.now(),
    }).catch(() => false);
  const reader = deps.pages?.reader ?? null;
  if (!reader) {
    return (await save(own ? ownOnly() : { status: "no_key" }))
      ? "pages_read"
      : "skipped";
  }
  if (tries >= MAX_READING_TRIES) {
    if (!(await save(own ? ownOnly() : { status: "gave_up", tries })))
      return "skipped";
    await notice(null);
    return "pages_read";
  }
  if (!(await save({ status: "reading", tries: tries + 1 }))) return "skipped";
  try {
    const rows = await listQuestions(deps.db, order.id);
    const read = await reader({
      ownSite: orderOwnSite(intake),
      sources: orderCitedSources(rows),
      ...(own ? { readOwn: false } : {}),
    });
    const stopped = read.stopped ?? own?.stopped;
    if (
      !(await save({
        status: stopped === undefined ? "read" : "partial",
        tries: tries + 1,
        pages: [...(own?.pages ?? []), ...read.pages],
        unread: [...(own?.unread ?? []), ...read.unread],
        ...(stopped === undefined ? {} : { stopped }),
        requests: (own?.requests ?? 0) + read.requests,
      }))
    )
      return "skipped";
    if (read.stopped !== undefined) await notice(read.stopped);
  } catch {
    // The marker stays: a later run tries again, or gives up.
  }
  return "pages_read";
}

/** R-23/R-24: each send of the ready email makes a new link secret and
 * replaces the stored hash in the same write; `delivered` follows only when the
 * sender has accepted the email. */
async function readyEmailStep(
  deps: RunnerDeps,
  order: OrderRow,
): Promise<StepOutcome> {
  if (!deps.sender) return "email_pending";
  // Retries back off, and a waiting retry makes no new secret: the stored
  // link stays as it is until a real send happens.
  const history = await emailHistory(deps.db, {
    orderId: order.id,
    kind: "ready",
  });
  // An accepted ready email already exists (for example the founder resent it
  // by hand): the link is out, so only `delivered` is left. No second email.
  if (history.accepted > 0) {
    const finished = await endOrder(deps.db, {
      orderId: order.id,
      from: ["reporting"],
      to: "delivered",
      now: deps.now,
    });
    if (finished && order.order_number)
      await recordChecksFailed(deps, order, order.order_number);
    return finished ? "delivered" : "skipped";
  }
  if (emailBackingOff(history, deps.now())) return "email_pending";
  const secret = newLinkSecret();
  const linkHash = await sha256Hex(secret);
  const replaced = await replaceLinkHash(deps.db, {
    orderId: order.id,
    linkHash,
  });
  if (!replaced) return "email_pending"; // link switched off, or order moved on
  const attempt = history.next;
  // R-03: the order number, never the internal order ID (R-23: an order made by
  // S3 code gets its number now).
  const orderNumber = await ensureOrderNumber(deps.db, order);
  // The key names this secret: if a crash lost the record of an accepted send,
  // the next try has another secret and so another key, and is never refused
  // by Resend as the same key with a different body.
  const idempotencyKey = `nuave-order-${orderNumber}-ready-${attempt}-${linkHash.slice(0, 12)}`;
  // Spec 029: a clinic report names its area, asks 18 questions, has no
  // PDF yet, and the founder gets a hidden copy while the setting is on.
  const clinic = parseClinicIntake(order.intake_json);
  const mail = readyEmail({
    businessName: order.business_name,
    link: `${deps.siteOrigin}/r#${secret}`,
    orderNumber,
    ...(clinic
      ? {
          scope: clinic.area.name,
          observedAt: order.started_at,
          questionCount: 18,
          pdf: false,
        }
      : await readyEmailDetails(deps.db, order)),
  });
  const bcc =
    clinic && deps.founderReportCopy?.length
      ? [...deps.founderReportCopy]
      : undefined;
  const result = await sendWithinAttempt(
    deps.sender,
    { to: order.email, ...mail, idempotencyKey, ...(bcc ? { bcc } : {}) },
    { sleep: deps.sleep },
  );
  await recordEmail(deps.db, {
    orderId: order.id,
    kind: "ready",
    attempt,
    idempotencyKey,
    accepted: result.accepted,
    messageId: result.messageId ?? null,
    now: deps.now(),
  });
  if (!result.accepted) return "email_pending";
  const delivered = await endOrder(deps.db, {
    orderId: order.id,
    from: ["reporting"],
    to: "delivered",
    now: deps.now,
  });
  if (delivered) await recordChecksFailed(deps, order, orderNumber);
  return delivered ? "delivered" : "skipped";
}

/** Spec 018 R-21: one `checks_failed` notice per delivered order with at
 * least one failed check, naming the order number and the failed checks. */
async function recordChecksFailed(
  deps: RunnerDeps,
  order: OrderRow,
  orderNumber: string,
): Promise<void> {
  let failed: string[] = [];
  try {
    const report = JSON.parse(order.report_json ?? "null") as {
      two_source?: {
        questions: {
          ordinal: number;
          chatgpt: { outcome: string };
          google: { outcome: string };
        }[];
      };
    } | null;
    failed = (report?.two_source?.questions ?? []).flatMap((question) => [
      ...(question.chatgpt.outcome === "failed"
        ? [`pertanyaan ${question.ordinal} ChatGPT`]
        : []),
      ...(question.google.outcome === "failed"
        ? [`pertanyaan ${question.ordinal} Google`]
        : []),
    ]);
  } catch {
    return;
  }
  if (!failed.length) return;
  await recordFounderNotice(deps.db, {
    kind: "checks_failed",
    subject: orderNumber,
    detail: { order_number: orderNumber, failed: failed.join(", ") },
    now: deps.now(),
  }).catch(() => false);
}
