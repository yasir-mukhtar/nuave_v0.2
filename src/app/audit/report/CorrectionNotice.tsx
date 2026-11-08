import type { ReportCorrectionNotice } from "@/lib/orders/report-corrections";
import { CORRECTION_LINE } from "@/lib/report-pdf/fixed-text";
import { reportDay } from "./TwoSourceSections";

/** Spec 026 C-03: a corrected report's one line, from the same sentence the
 * PDF's cover prints (`CORRECTION_LINE`), dated in the report's date
 * format. */
export function correctionLine(correction: ReportCorrectionNotice): string {
  return CORRECTION_LINE(
    reportDay(correction.correctedAt),
    correction.explanation,
  );
}

/** The line near the top of the web report, shown only on a corrected
 * report (Q-7 (a), one of the two exceptions to the frozen web report). */
export function CorrectionNotice({
  correction,
}: {
  correction: ReportCorrectionNotice;
}) {
  return (
    <p
      role="note"
      data-correction-notice={correction.version}
      className="type-copy-sm m-0 rounded-lg border border-[var(--action)] bg-[var(--action-soft)] px-4 py-3 text-foreground"
    >
      {correctionLine(correction)}
    </p>
  );
}
