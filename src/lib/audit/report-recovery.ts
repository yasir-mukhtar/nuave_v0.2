export const REPORT_FAILURE_CODES = [
  "REPORT_TRANSIENT_FAILURE",
  "REPORT_INTEGRITY_FAILURE",
  "REPORT_LIMIT_EXHAUSTED",
  "REPORT_USEFULNESS_FAILURE",
] as const;

export type ReportFailureCode = (typeof REPORT_FAILURE_CODES)[number];

export const REPORT_DIAGNOSTIC_CODES = [
  "observation_gate_failure",
  "excerpt_repaired",
  "invalid_source_removed",
  "unsupported_competitor_removed",
  "unsupported_priority_removed",
  "language_warning",
  "prohibited_claim_removed",
  "minimum_report_fallback_used",
  "noncorrective_action_inserted",
  "usefulness_minimum_not_met",
  "unrecoverable_report_failure",
  "source_sentence_replaced",
  "revision_discarded",
  // Spec 021 Part B (B-05, B-06).
  "headline_dropped",
  "banned_title_repaired",
  "writing_label_removed",
  "writing_item_dropped",
  "writing_block_dropped",
  "verdict_cut",
  // Spec 023 R-03 and R-11.
  "source_sentence_dropped",
  "finding_dropped",
  "dash_replaced",
  // Spec 023, founder's guide: a quotation not found in the saved texts.
  "quote_dropped",
  // Spec 025 A-04, A-07, A-08: a new writer field dropped past the
  // revision; A-09: a playbook item outside 1 to 9 (Claude's format).
  "v3_field_dropped",
  "playbook_item_dropped",
  // Spec 027 B-02, B-03: a sentence that still broke a hard writing rule
  // past the revision was removed.
  "writing_rule_sentence_dropped",
  // Spec 027 Part B: a writing rule the report still breaks past the
  // revision, by name (the text is left as written).
  "writing_rule_unrepaired:this_business",
  "writing_rule_unrepaired:internal_term",
  "writing_rule_unrepaired:cause_as_fact",
  "writing_rule_unrepaired:cause_without_evidence",
  "writing_rule_unrepaired:lost_revenue",
  "writing_rule_unrepaired:patients",
  "writing_rule_unrepaired:money",
  "writing_rule_unrepaired:promise",
  // Spec 027 B-04, B-07: delivered with fewer than three findings, or a
  // finding outside two to four paragraphs.
  "findings_below_minimum",
  "finding_shape_unrepaired",
] as const;

export type ReportDiagnosticCode = (typeof REPORT_DIAGNOSTIC_CODES)[number];

export type ReportRecoveryState = {
  kind: "retryable" | "terminal_integrity" | "terminal_limit";
  can_retry: boolean;
};

export function isReportFailureCode(
  value: unknown,
): value is ReportFailureCode {
  return REPORT_FAILURE_CODES.some((code) => code === value);
}

/**
 * Pure UI recovery classification. Deterministic evidence failures never
 * invite another paid synthesis call. Provider/transport failures may retry
 * only while the report-stage call ceiling still has headroom.
 * Spec 012 R-15: REPORT_USEFULNESS_FAILURE keeps the default retryable path —
 * explicit report retry stays permitted only under the existing report-call
 * and cost ceilings, and the answers-only recovery remains readable when the
 * ceiling is exhausted.
 */
export function classifyReportRecovery(
  code: ReportFailureCode | undefined,
  reportCalls: number,
  reportCallLimit = 3,
): ReportRecoveryState {
  if (code === "REPORT_INTEGRITY_FAILURE") {
    return { kind: "terminal_integrity", can_retry: false };
  }
  if (code === "REPORT_LIMIT_EXHAUSTED" || reportCalls >= reportCallLimit) {
    return { kind: "terminal_limit", can_retry: false };
  }
  return { kind: "retryable", can_retry: true };
}
