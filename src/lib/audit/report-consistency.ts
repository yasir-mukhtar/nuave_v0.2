/**
 * Spec 027 A-06: the numbers agree before a report is saved. Every count
 * the summary, the answer map and the per-question pages show is checked
 * against the same per-question facts, and no page may carry two notes that
 * contradict each other. A report that fails is not delivered: the caller
 * follows the order's existing report-failure path. Pure, with no server
 * imports.
 */
import { mentionState, twoSourceView } from "@/app/audit/report/report-v2-data";
import { appendixNotes } from "@/lib/report-pdf/appendix";
import type {
  TwoSourceReport,
  TwoSourceReportFacts,
} from "./two-source-report";
import type { AuditObservation, AuditReport } from "./types";

const SOURCES = ["chatgpt", "google"] as const;

/** Every disagreement found, in plain words for the log; empty when the
 * report's numbers agree. */
export function reportConsistencyErrors(input: {
  two: TwoSourceReport;
  observations: readonly AuditObservation[];
  /** The counts the writer was given and its sentences were checked
   * against. */
  facts?: Pick<TwoSourceReportFacts, "counts" | "hedged">;
  /** The writer's block saved beside it: the page shows its readings. */
  writing?: AuditReport["two_source_writing"];
}): string[] {
  const { two, observations } = input;
  const errors: string[] = [];
  const { questions, counts } = two;
  const answered = questions.filter((q) => q.chatgpt.outcome === "answered");
  const completed = questions.filter((q) => q.google.outcome !== "failed");
  const summaries = questions.filter((q) => q.google.outcome === "summary");
  const expect = (label: string, shown: number, fromFacts: number) => {
    if (shown !== fromFacts)
      errors.push(
        `${label} is ${shown}, but the per-question facts give ${fromFacts}.`,
      );
  };

  // The summary's counts and the answer map's dots.
  expect("ChatGPT completed", counts.chatgpt.completed, answered.length);
  expect(
    "ChatGPT named",
    counts.chatgpt.named,
    answered.filter((q) => q.chatgpt.named === "named").length,
  );
  expect(
    "ChatGPT recommended",
    counts.chatgpt.recommended,
    answered.filter((q) => q.chatgpt.recommended).length,
  );
  expect("ChatGPT failed", counts.chatgpt.failed, 10 - answered.length);
  expect("Google completed", counts.google.completed, completed.length);
  expect("Google summaries", counts.google.summaries, summaries.length);
  expect(
    "Google named",
    counts.google.named,
    summaries.filter((q) => q.google.named === "named").length,
  );
  expect("Google failed", counts.google.failed, 10 - completed.length);
  expect(
    "Failed checks",
    counts.failed,
    20 - answered.length - completed.length,
  );
  for (const q of questions)
    if (q.chatgpt.recommended && q.chatgpt.named !== "named")
      errors.push(`Question ${q.ordinal} is recommended but not named.`);

  // The counts the writer's text was checked against.
  if (input.facts) {
    const { chatgpt, google } = input.facts.counts;
    expect(
      "The writer's ChatGPT completed",
      chatgpt.completed,
      answered.length,
    );
    expect("The writer's ChatGPT named", chatgpt.named, counts.chatgpt.named);
    expect("The writer's Google completed", google.completed, completed.length);
    expect("The writer's Google summaries", google.summaries, summaries.length);
    expect("The writer's Google named", google.named, counts.google.named);
  }

  // The competitor rows: each count is a set of answers that exist.
  const ids = {
    chatgpt: new Set(answered.map((q) => q.prompt_id)),
    google: new Set(summaries.map((q) => q.prompt_id)),
  };
  for (const fact of two.competitors?.others ?? [])
    for (const source of SOURCES)
      if (
        new Set(fact[source]).size !== fact[source].length ||
        fact[source].some((id) => !ids[source].has(id))
      )
        errors.push(
          `${fact.name}'s ${source} count does not match the answers.`,
        );

  // The topic rows: only questions no answer named.
  for (const row of two.topics_missing) {
    const q = questions.find((item) => item.prompt_id === row.prompt_id);
    if (!q || q.chatgpt.named === "named" || q.google.named === "named")
      errors.push(`Topic row ${row.ordinal} is a question that was named.`);
  }

  // The rendered page: every dot shows the state the saved facts decided.
  // A hedged answer is never shown or counted as recommended.
  const view = twoSourceView({
    two_source: two,
    two_source_writing: input.writing,
  });
  for (const q of questions) {
    const hedged = input.facts?.hedged?.[q.prompt_id];
    if (q.chatgpt.recommended && hedged?.chatgpt)
      errors.push(
        `Question ${q.ordinal}: chatgpt is recommended though its mention is hedged.`,
      );
    const shown = view.questions.find((item) => item.prompt_id === q.prompt_id);
    if (!shown) continue;
    if (mentionState(shown, "chatgpt") !== mentionState(q, "chatgpt"))
      errors.push(
        `Question ${q.ordinal}: the page shows chatgpt as ${mentionState(shown, "chatgpt")}, the saved facts as ${mentionState(q, "chatgpt")}.`,
      );
    // Google: the saved state, "recommended" exactly when the saved reading
    // says so and the mention is not hedged.
    const googleShown = mentionState(shown, "google");
    const reading = input.writing?.google_readings.some(
      (item) => item.prompt_id === q.prompt_id && item.recommended,
    );
    const googleSaved = mentionState(q, "google");
    const googleExpected =
      googleSaved === "mentioned" && reading && !hedged?.google
        ? "recommended"
        : googleSaved;
    if (googleShown === "recommended" && hedged?.google)
      errors.push(
        `Question ${q.ordinal}: the page shows google as recommended though its mention is hedged.`,
      );
    else if (googleShown !== googleExpected)
      errors.push(
        `Question ${q.ordinal}: the page shows google as ${googleShown}, the saved facts as ${googleExpected}.`,
      );
  }

  // The per-question pages: no two notes that contradict each other.
  const ownNames = two.match_names ?? [];
  for (const q of questions) {
    const notes = appendixNotes(two, q, observations, ownNames);
    const has = (kind: string, source: string) =>
      notes.some(
        (note) =>
          note.kind === kind && "source" in note && note.source === source,
      );
    for (const source of SOURCES) {
      const state = mentionState(q, source);
      if (has("cited", source) && has("no_sources", source))
        errors.push(
          `Question ${q.ordinal}: ${source} says its site was cited and that the answer cites no source.`,
        );
      if (
        (state === "mentioned" || state === "recommended") &&
        has("no_business", source)
      )
        errors.push(
          `Question ${q.ordinal}: ${source} names the business and says it names no recorded business.`,
        );
    }
  }
  return errors;
}
