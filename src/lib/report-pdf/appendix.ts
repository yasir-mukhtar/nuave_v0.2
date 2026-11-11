import { findNames } from "@/lib/audit/find-names";
import type { AuditObservation } from "@/lib/audit/types";
import {
  followsPartA,
  type TwoSourceQuestion,
  type TwoSourceReport,
} from "@/lib/audit/two-source-report";
import {
  answerTexts,
  mentionState,
  type Source,
} from "@/app/audit/report/report-v2-data";

/**
 * Spec 024 L-04, plan D-5: the facts behind the appendix's "Catatan Nuave".
 * A note appears only for a fact the saved report holds; each is a fixed
 * sentence with blanks (fixed-text.ts `APPENDIX.note`). The "berbeda" claim
 * note and the stability re-ask note wait for their data (v3 P1.2, P3.2).
 */

export type AppendixNote =
  | { kind: "cited"; source: Source }
  | { kind: "noaio" }
  | { kind: "failed"; source: Source }
  | { kind: "no_volume" }
  | { kind: "no_sources"; source: Source }
  | { kind: "no_business"; source: Source };

/** Whether a source's answer to this question was read (a text exists). */
export function answered(question: TwoSourceQuestion, source: Source): boolean {
  return source === "chatgpt"
    ? question.chatgpt.outcome === "answered"
    : question.google.outcome === "summary";
}

/**
 * Spec 025 G-07: the businesses the saved report records (both sources'
 * lists, and the business's own names) found in one answer, as
 * `competitorRows` finds them.
 */
export function namesInAnswer(
  two: TwoSourceReport,
  text: string,
  ownNames: readonly string[],
): string[] {
  const recorded = [
    ...ownNames,
    ...two.other_businesses.chatgpt,
    ...two.other_businesses.google,
    ...(two.competitors?.others.map((fact) => fact.name) ?? []),
  ].filter((name) => name.trim());
  return [...new Set(findNames(text, recorded).map((m) => m.name))];
}

/** The notes for one question, in a fixed order. */
export function appendixNotes(
  two: TwoSourceReport,
  question: TwoSourceQuestion,
  observations: readonly AuditObservation[],
  ownNames: readonly string[],
): AppendixNote[] {
  const texts = answerTexts(question, observations);
  const observation = observations.find(
    (o) => o.prompt_id === question.prompt_id,
  );
  const notes: AppendixNote[] = [];
  for (const source of ["chatgpt", "google"] as const) {
    if (mentionState(question, source) === "cited")
      notes.push({ kind: "cited", source });
  }
  if (question.google.outcome === "not_shown") notes.push({ kind: "noaio" });
  for (const source of ["chatgpt", "google"] as const) {
    if (mentionState(question, source) === "failed")
      notes.push({ kind: "failed", source });
  }
  if (question.volume === null) notes.push({ kind: "no_volume" });
  for (const source of ["chatgpt", "google"] as const) {
    if (!answered(question, source)) continue;
    const cited =
      source === "chatgpt"
        ? (observation?.sources.length ?? 0)
        : question.google.references.length;
    if (cited === 0) notes.push({ kind: "no_sources", source });
    // Spec 026 B-04: on a report saved with its matching names, an answer the
    // saved outcome counts as naming the business (for example through the
    // owner's own card titled with a search-phrase name) is never described
    // as naming no business. Older reports keep today's rule.
    const namedBySaved =
      two.match_names !== undefined && question[source].named === "named";
    // Spec 027 A-06: on a Part A report the note reads the saved
    // per-question facts only, the facts every count comes from.
    const recorded =
      followsPartA(two) && two.competitors
        ? namedBySaved ||
          (two.competitors?.others ?? []).some((fact) =>
            fact[source].includes(question.prompt_id),
          )
        : namedBySaved ||
          namesInAnswer(two, texts[source], ownNames).length > 0;
    if (!recorded) notes.push({ kind: "no_business", source });
  }
  return notes;
}
