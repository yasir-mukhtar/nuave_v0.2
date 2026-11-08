import type { ReportCorrectionNotice } from "../orders/report-corrections";
import { TWO_SOURCE_EXPORT_VERSION } from "./two-source-report";
import { makeEvidenceExport } from "./contracts";
import type { DirectTenAuditContext } from "./direct-ten-context-v2";
import {
  SYNTHETIC_LOCAL_FIXTURE_SYSTEM,
  type AuditCallTelemetry,
  type AuditObservation,
  type AuditPrompt,
  type AuditReport,
  type BusinessBrief,
} from "./types";

/** Spec 010 R-06: one GLM question-generation attempt as the browser
 * session records it (`nuave.localIntake.v1 → generation_attempts`).
 * `execution: "confirmed"` means a response reached the browser after the
 * provider stage ran — success or HTTP failure; `"unknown"` means the
 * response never arrived (interrupted, or the transport was invoked but
 * returned nothing) so provider execution cannot be asserted. */
export type GenerationAttemptRecord = {
  started_at: string;
  outcome: "succeeded" | "failed" | "interrupted";
  execution: "confirmed" | "unknown";
  cost_usd: number | null;
};

/** Spec 010 R-07: the successful pack's GLM generation record, projected to
 * the export's snake_case provenance shape. */
export type GenerationProvenance = {
  requested_model: string;
  returned_model: string | null;
  response_id: string | null;
  transport: string;
  billed_cost_usd: number | null;
  model_mismatch: boolean;
};

/**
 * Spec 010 R-07 provenance totals for the session audit export.
 *
 * - `provider_calls` counts confirmed real calls only: non-synthetic
 *   preparation/run/report telemetry (the existing allCalls counting, minus
 *   synthetic fixture entries) plus GLM attempts whose execution is
 *   "confirmed" — and only when the session's generation ran over the real
 *   provider transport (`generation` non-null), so labeled synthetic-stub
 *   attempts never inflate the count. Requests rejected before provider
 *   work (switch off, method 400, rate-limit 429) record no attempt, so they
 *   always contribute zero calls and zero cost.
 * - `uncertain_attempts` counts attempts whose execution is "unknown" — an
 *   uncertain call is never silently folded into or dropped from the
 *   confirmed total.
 * - `accounted_cost_usd` sums `accounted_cost_usd` over every
 *   preparation/run/report call record plus every known GLM attempt cost;
 *   `unknown_cost_attempts` counts attempts whose cost is null.
 */
export function auditSessionProvenance(input: {
  /** Preparation, observation and report call records for the session. */
  calls: AuditCallTelemetry[];
  /** The session's generation-attempt ledger (R-06). */
  attempts: readonly GenerationAttemptRecord[];
  /** The successful pack's generation provenance when it came from the real
   * provider transport; null for synthetic-stub or deterministic packs. */
  generation: GenerationProvenance | null;
}): {
  generation?: GenerationProvenance;
  generation_attempts: GenerationAttemptRecord[];
  provider_calls: number;
  uncertain_attempts: number;
  accounted_cost_usd: number;
  unknown_cost_attempts: number;
} {
  const stageCalls = input.calls.filter(
    (call) => call.requested_model !== SYNTHETIC_LOCAL_FIXTURE_SYSTEM,
  ).length;
  const confirmedAttempts = input.attempts.filter(
    (attempt) => attempt.execution === "confirmed",
  ).length;
  const accounted =
    input.calls.reduce((sum, call) => sum + call.accounted_cost_usd, 0) +
    input.attempts.reduce((sum, attempt) => sum + (attempt.cost_usd ?? 0), 0);
  return {
    ...(input.generation ? { generation: input.generation } : {}),
    generation_attempts: [...input.attempts],
    provider_calls:
      stageCalls + (input.generation === null ? 0 : confirmedAttempts),
    uncertain_attempts: input.attempts.filter(
      (attempt) => attempt.execution === "unknown",
    ).length,
    // Rounded to 6 decimals — binary float noise never reaches the export.
    accounted_cost_usd: Math.round(accounted * 1e6) / 1e6,
    unknown_cost_attempts: input.attempts.filter(
      (attempt) => attempt.cost_usd === null,
    ).length,
  };
}

/** Spec 010 R-07: each exported prompt keeps the exact approved text in
 * `question` and gains `original_question` (the generated text) plus
 * `edited`, indexed by the pack's locating prompt_id. A prompt with no
 * recorded original keeps its own text and is not marked edited. */
export function promptsWithOriginals(
  prompts: readonly AuditPrompt[],
  originalByPromptId: ReadonlyMap<string, string>,
): (AuditPrompt & { original_question: string; edited: boolean })[] {
  return prompts.map((prompt) => {
    const original = originalByPromptId.get(prompt.prompt_id);
    return {
      ...prompt,
      original_question: original ?? prompt.question,
      edited: original !== undefined && original !== prompt.question,
    };
  });
}

/**
 * The runtime evidence record keeps legacy metrics and operational diagnostics
 * for internal/debug consumers. Customer exports expose the validated
 * eligible-denominator report plus the observable evidence itself, without
 * internal call telemetry or provider failure diagnostics.
 */
export function makeCustomerEvidenceExport(
  brief: BusinessBrief,
  prompts: AuditPrompt[],
  observations: AuditObservation[],
  report: AuditReport,
  provenance?: Record<string, unknown>,
) {
  const evidence = makeEvidenceExport(brief, prompts, observations, report);
  const {
    facts: _legacyFacts,
    counts: _legacyCounts,
    operational_telemetry: _operationalTelemetry,
    ...validatedReport
  } = evidence.report;
  const customerObservations = evidence.observations.map(
    ({
      failure_reason: _failureReason,
      telemetry: _telemetry,
      ...observation
    }) => observation,
  );

  return {
    ...evidence,
    ...(provenance ? { provenance } : {}),
    observations: customerObservations,
    report: validatedReport,
  };
}

/** New sessions export the saved confirmed meaning, without a compatibility brief. */
const TWO_SOURCE_DISCLOSURE =
  "ChatGPT answers come from the ChatGPT app, asked from Indonesia, and Google answers from Google's AI Overview for the stated place, both through DataForSEO. Answers vary by time, account and place.";

export function makeSmartCustomerEvidenceExport(
  context: DirectTenAuditContext,
  prompts: AuditPrompt[],
  observations: AuditObservation[],
  report: AuditReport,
  provenance?: Record<string, unknown>,
) {
  const evidence = makeEvidenceExport(context, prompts, observations, report);
  const {
    facts: _facts,
    counts: _counts,
    operational_telemetry: _telemetry,
    ...validatedReport
  } = evidence.report;
  // Spec 018 R-29: a two-source report exports under its own version, with
  // its own disclosure. It holds only what the report shows (R-28): no raw
  // DataForSEO response, phone numbers already removed.
  const twoSource = report.two_source !== undefined;
  return {
    export_version: twoSource
      ? TWO_SOURCE_EXPORT_VERSION
      : ("nuave-evidence-v5" as const),
    exported_at: evidence.exported_at,
    disclosure: twoSource ? TWO_SOURCE_DISCLOSURE : evidence.disclosure,
    context,
    prompts,
    observations: evidence.observations.map(
      ({
        failure_reason: _failureReason,
        telemetry: _observationTelemetry,
        ...observation
      }) => observation,
    ),
    report: validatedReport,
    ...(provenance ? { provenance } : {}),
  };
}

/** What the report-data route returns for a valid link (spec 016 R-26). */
export type SavedReportData = {
  report: AuditReport;
  context: DirectTenAuditContext;
  prompts: AuditPrompt[];
  originals: string[];
  observations: AuditObservation[];
  synthetic: boolean;
  /** Spec 026 C-02, C-03: present only on a corrected report, whose `report`
   * is then the latest version. The web page and the PDF show its notice
   * line. */
  correction?: ReportCorrectionNotice | null;
};

/** The evidence JSON of a saved order. The report page's "Unduh bukti JSON"
 * (reports saved before Spec 018) and `npm run support -- export` (Spec 021
 * A-08) both build it here, so the two files are the same. */
export function savedReportEvidence(data: SavedReportData) {
  const originalByPromptId = new Map(
    data.prompts.map((prompt, index) => [
      prompt.prompt_id,
      data.originals[index] ?? prompt.question,
    ]),
  );
  return makeSmartCustomerEvidenceExport(
    data.context,
    promptsWithOriginals(data.prompts, originalByPromptId),
    data.observations,
    data.report,
    {
      report_context_version: data.context.version,
      question_method: "direct-ten",
      synthetic: data.synthetic,
    },
  );
}
