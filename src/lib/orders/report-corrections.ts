/**
 * Spec 026 Part C: a delivered report's corrections. A founder-approved
 * correction is a new version in `report_corrections` (C-01); the order's
 * `report_json` stays the first version, unchanged. Every reader of a
 * delivered report serves the latest version (C-02), with one notice line
 * that gives the date and the explanation (C-03). With no correction, every
 * reader works exactly as before.
 *
 * Corrections stay founder-run: only the NV-8XAPUF script writes one
 * (`scripts/nv-8xapuf-correction/`), and a second correction first gets a
 * reviewed change.
 */
import { words } from "../audit/two-source-writing";
import { containsPhoneNumber } from "../checks/phones";
import type { SpendDb } from "../spending/spend-ledger";

/** C-03: the explanation the notice line shows. */
export const EXPLANATION_MAX_WORDS = 40;
export const EXPLANATION_MAX_CHARACTERS = 280;
const REASON_MAX_CHARACTERS = 500;
const AUTHOR_MAX_CHARACTERS = 80;

/** What a reader shows about a corrected report (C-02, C-03): the version it
 * serves, when it was corrected (ISO time) and the explanation. */
export type ReportCorrectionNotice = {
  version: number;
  correctedAt: string;
  explanation: string;
};

/** One version of a delivered report, as the support export lists it. */
export type ReportVersion = {
  version: number;
  created_at: string;
  reason: string | null;
  author: string | null;
  explanation: string | null;
};

const EMAIL = /[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[a-z]{2,}/i;

/** Characters as SQLite's length() counts them (code points). */
function characters(text: string): number {
  return [...text].length;
}

function contactProblems(label: string, text: string): string[] {
  return [
    ...(EMAIL.test(text) ? [`${label} holds an email address.`] : []),
    ...(containsPhoneNumber(text) ? [`${label} holds a phone number.`] : []),
  ];
}

/**
 * The checks a correction's texts pass before it is saved (C-03, G-04): the
 * explanation is one line of at most 40 words and 280 characters, ending a
 * sentence, with no dash used as punctuation; no text holds an email address
 * or a phone number. Empty when all pass.
 */
export function correctionTextProblems(input: {
  explanation: string;
  reason: string;
  author: string;
}): string[] {
  const explanation = input.explanation.trim();
  const reason = input.reason.trim();
  const author = input.author.trim();
  const problems: string[] = [];
  if (!explanation) problems.push("The explanation is empty.");
  const count = words(explanation);
  if (count > EXPLANATION_MAX_WORDS)
    problems.push(
      `The explanation has ${count} words; the limit is ${EXPLANATION_MAX_WORDS}.`,
    );
  const length = characters(explanation);
  if (length > EXPLANATION_MAX_CHARACTERS)
    problems.push(
      `The explanation has ${length} characters; the limit is ${EXPLANATION_MAX_CHARACTERS}.`,
    );
  if (/[\r\n]/.test(explanation))
    problems.push("The explanation must be one line.");
  if (explanation && !/[.!?]$/.test(explanation))
    problems.push("The explanation must end a sentence (with a full stop).");
  if (/—|\s[–-]\s/.test(explanation))
    problems.push("The explanation uses a dash as punctuation (VOICE.md §3).");
  if (!reason) problems.push("The reason is empty.");
  if (characters(reason) > REASON_MAX_CHARACTERS)
    problems.push(
      `The reason has more than ${REASON_MAX_CHARACTERS} characters.`,
    );
  if (!author) problems.push("The author is empty.");
  if (characters(author) > AUTHOR_MAX_CHARACTERS || /[\r\n]/.test(author))
    problems.push(
      `The author must be one line of at most ${AUTHOR_MAX_CHARACTERS} characters.`,
    );
  problems.push(
    ...contactProblems("The explanation", explanation),
    ...contactProblems("The reason", reason),
    ...contactProblems("The author", author),
  );
  return problems;
}

/** A saved correction: the version, the corrected report and its notice. */
export type SavedCorrection = {
  version: number;
  report_json: string;
  explanation: string;
  created_at: string;
};

/** C-02: the order's latest correction, or null when it has none. */
export async function latestCorrection(
  db: SpendDb,
  orderId: string,
): Promise<SavedCorrection | null> {
  return db
    .prepare(
      `SELECT version, report_json, explanation, created_at
       FROM report_corrections WHERE order_id = ?1
       ORDER BY version DESC LIMIT 1`,
    )
    .bind(orderId)
    .first<SavedCorrection>();
}

/** C-03: what the notice line of a corrected report shows. */
export function correctionNotice(
  correction: SavedCorrection,
): ReportCorrectionNotice {
  return {
    version: correction.version,
    correctedAt: correction.created_at,
    explanation: correction.explanation,
  };
}

/** C-02: every version of a delivered report, the first one included, for
 * the support export. The first version is the order's own report. */
export async function reportVersions(
  db: SpendDb,
  order: { id: string; completed_at: string | null },
): Promise<ReportVersion[]> {
  const { results } = await db
    .prepare(
      `SELECT version, created_at, reason, author, explanation
       FROM report_corrections WHERE order_id = ?1 ORDER BY version`,
    )
    .bind(order.id)
    .all<ReportVersion>();
  return [
    {
      version: 1,
      created_at: order.completed_at ?? "",
      reason: null,
      author: null,
      explanation: null,
    },
    ...results,
  ];
}
