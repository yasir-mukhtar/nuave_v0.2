import { findNames } from "@/lib/audit/find-names";
import type { AuditObservation } from "@/lib/audit/types";
import type { TwoSourceReport } from "@/lib/audit/two-source-report";
import {
  answerTexts,
  competitorRows,
  type Source,
} from "@/app/audit/report/report-v2-data";
import { PDF_ROW_ORDER } from "./row-order";

/**
 * Spec 024 S-02: Peta jawaban's competitor columns. The first four other
 * businesses in `competitorRows` order (the business's own row skipped),
 * and for each question whether each source's answer names it. Reports
 * saved with Spec 021 Part C read the saved question ids; older reports
 * look for the names in the saved answers, as `competitorRows` counts them.
 */

export type AnswerCell = "named" | "absent" | "none";

export type AnswerMapColumn = {
  name: string;
  /** By question ordinal: each source's cell. "none": no answer to read
   * (Google showed no AI Overview, or the check failed). */
  cells: Map<number, Record<Source, AnswerCell>>;
};

export const ANSWER_MAP_COLUMNS = 4;

export function answerMapColumns(
  two: TwoSourceReport,
  observations: readonly AuditObservation[],
  ownNames: readonly string[],
): AnswerMapColumn[] {
  const { counted } = competitorRows(
    two,
    observations,
    ownNames,
    PDF_ROW_ORDER,
  );
  const names = counted
    .filter((row) => !row.own)
    .slice(0, ANSWER_MAP_COLUMNS)
    .map((row) => row.name);
  const saved = new Map(
    (two.competitors?.others ?? []).map((fact) => [fact.name, fact]),
  );
  const allNames = [
    ...ownNames,
    ...new Set([
      ...two.other_businesses.chatgpt,
      ...two.other_businesses.google,
      ...names,
    ]),
  ];
  return names.map((name) => ({
    name,
    cells: new Map(
      two.questions.map((q) => {
        const texts = answerTexts(q, observations);
        const fact = saved.get(name);
        const cell = (source: Source): AnswerCell => {
          const answered =
            source === "chatgpt"
              ? q.chatgpt.outcome === "answered"
              : q.google.outcome === "summary";
          if (!answered) return "none";
          if (fact)
            return fact[source].includes(q.prompt_id) ? "named" : "absent";
          return findNames(texts[source], allNames).some((m) => m.name === name)
            ? "named"
            : "absent";
        };
        return [
          q.ordinal,
          { chatgpt: cell("chatgpt"), google: cell("google") },
        ];
      }),
    ),
  }));
}
