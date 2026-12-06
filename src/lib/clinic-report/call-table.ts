/**
 * Spec 030 R-14 / R-16: what each model call of a clinic order may cost at
 * most. A call reserves this bound in the spend ledger before it is sent,
 * and a call whose cost stays unknown (a timeout) keeps it.
 *
 * Prices are USD per million tokens. Cheaper Inference rows were read from
 * its `/v1/models` catalogue on 2026-11-30; the Claude row is the one in
 * `src/lib/audit/models.ts`.
 */

export type ModelPrice = { inputPerM: number; outputPerM: number };

export const MODEL_PRICES: Readonly<Record<string, ModelPrice>> = {
  "glm-5.3-flashx": { inputPerM: 0.2405, outputPerM: 0.8125 },
  // Spec 031: the recipe's writer. No catalogue row was read for it; the
  // FlashX row bounds it (the M3 run cost USD 0.02 for two calls).
  "glm-5.3-flash": { inputPerM: 0.2405, outputPerM: 0.8125 },
  "qwen4-max": { inputPerM: 0.975, outputPerM: 2.925 },
  "claude-opus-5-5": { inputPerM: 4, outputPerM: 20 },
};

/** Input tokens are bounded from characters. Indonesian text, JSON and
 * links run at about 3 to 4 characters a token; 2 keeps the bound above the
 * real count. */
export const CHARS_PER_TOKEN_BOUND = 2;
/** An image in a vision call, counted as this many input tokens. */
export const IMAGE_TOKEN_BOUND = 3_000;

export function inputTokenBound(chars: number, images = 0): number {
  return Math.ceil(chars / CHARS_PER_TOKEN_BOUND) + images * IMAGE_TOKEN_BOUND;
}

/** The most a call can cost: its input bound plus every output token
 * allowed (thinking counts as output). Unknown models are refused. */
export function callBoundUsd(input: {
  model: string;
  inputChars: number;
  images?: number;
  maxTokens: number;
}): number {
  const price = MODEL_PRICES[input.model];
  if (!price) throw new Error(`No price row for ${input.model}.`);
  const usd =
    (inputTokenBound(input.inputChars, input.images) * price.inputPerM +
      input.maxTokens * price.outputPerM) /
    1_000_000;
  return Math.ceil(usd * 1_000_000) / 1_000_000;
}

/**
 * Spec 030 R-14: the report steps' calls. Every bound below is reachable by
 * the code in `report-steps.ts`; `orderWorstCaseUsd` adds them up.
 *
 * - analyst: one compact call, tried twice when it throws (R-16).
 * - reask: one smaller call, never retried (a failure goes to the rules).
 * - writer: one call per restyled section.
 * - checker: two runs per section on the first check; the recheck covers
 *   only interpretation sections (at most `recheckSections`), because a fact
 *   section that drew a flag returns to its code text, which R-12a lets
 *   through. An unreadable answer counts as flagged (R-12a), never retried.
 */
export const REPORT_LIMITS = {
  analyst: { model: "claude-opus-5-5", maxTokens: 12_000, tries: 2 },
  reask: { model: "claude-opus-5-5", maxTokens: 6_000, tries: 1 },
  writer: { model: "glm-5.3-flashx", maxTokens: 6_000 },
  // Measured 2026-12-01: a section of seven rule interpretations used about
  // 8,000 output tokens a run at medium effort; report sections are smaller.
  checker: { model: "qwen4-max", maxTokens: 8_000, runs: 2 },
  sections: 20,
  recheckSections: 10,
  /** R-04: the pack is capped (measured 70,000 to 78,000 characters). */
  packChars: 80_000,
  /** The checker's system text, claims and tables plus one section. */
  checkerInputChars: 20_000,
  writerInputChars: 12_000,
  /** R-16 K: calls that never returned before the order takes the cheapest
   * remaining path (no re-ask, no writer). */
  timeoutsBeforeCheapest: 3,
} as const;

/** The data steps of one order, as a bound: the three Depok orders spent
 * USD 0.80 to 0.84 (DataForSEO searches and ChatGPT answers, Firecrawl,
 * brand grouping, questions, logos), with reservations up to 0.09 each. */
export const DATA_STEPS_WORST_USD = 1.5;
/** Spec 030 R-14: the most one order may cost, whatever path it takes. */
export const ORDER_WORST_LIMIT_USD = 5;
/** The analyst's system text, added to the pack. */
const ANALYST_SYSTEM_CHARS = 6_000;

export function reportWorstCaseUsd(input: { packChars: number }): number {
  const L = REPORT_LIMITS;
  const pack = Math.max(input.packChars, 0) + ANALYST_SYSTEM_CHARS;
  const analyst =
    L.analyst.tries *
    callBoundUsd({
      model: L.analyst.model,
      inputChars: pack,
      maxTokens: L.analyst.maxTokens,
    });
  const reask =
    L.reask.tries *
    callBoundUsd({
      model: L.reask.model,
      inputChars: pack + 2_000,
      maxTokens: L.reask.maxTokens,
    });
  const writer =
    L.sections *
    callBoundUsd({
      model: L.writer.model,
      inputChars: L.writerInputChars,
      maxTokens: L.writer.maxTokens,
    });
  const checker =
    (L.sections + L.recheckSections) *
    L.checker.runs *
    callBoundUsd({
      model: L.checker.model,
      inputChars: L.checkerInputChars,
      maxTokens: L.checker.maxTokens,
    });
  return analyst + reask + writer + checker;
}

export function orderWorstCaseUsd(): number {
  return (
    DATA_STEPS_WORST_USD +
    reportWorstCaseUsd({ packChars: REPORT_LIMITS.packChars })
  );
}

/**
 * Spec 032 R-10: the measured real cost of each model call in the `fakta`
 * report half, in USD. The gate at the case freeze (`fakta-case.ts`) adds
 * them up with one retry per call; the order waits for the founder before
 * L1 when its room is smaller.
 *
 * Starting numbers (to be replaced by the recipe's own orders):
 * - name forms: the brand grouping's measured cost (Opus, USD 0.064,
 *   `experiments/laporan-konsultan/m4/40-data-produksi.md`); the Qwen
 *   classifier that does this costs less;
 * - L1 (PR E3, ESTIMATE until AC-07 measures it): a plan, four finding
 *   parts, a return for each part and for the synthesis (counted as if
 *   every one came back), and the synthesis. Each is its input size from
 *   the free Nirmala replay (characters, at 3.5 a token) at the Opus price
 *   row, plus its whole output allowance (`L1_TOKENS`, thinking included):
 *   the most it can cost at that input. Replaces the E5 sheet's plan and
 *   two halves (0.929, 0.458, 0.728; m4/40, NV-TG9QQZ);
 * - L3: about 0.04 (Spec 032 cost estimate);
 * - L5: 0.5 to 1.0 (Spec 032 cost estimate); the top of the range.
 *
 * Until the fakta report half is built (PR E), fakta still runs the E5
 * report half after this gate; its extra checks are not counted here, and
 * the order limit still stops it before any call that would pass the limit.
 */
export function l1EstimateUsd(inputChars: number, maxTokens: number): number {
  const price = MODEL_PRICES["claude-opus-5-5"];
  const usd =
    ((inputChars / 3.5) * price.inputPerM + maxTokens * price.outputPerM) /
    1_000_000;
  return Math.ceil(usd * 1000) / 1000;
}

/** Input sizes of the L1 calls on the Nirmala replay (PR E3), rounded up:
 * the plan reads the dictionary and the evidence list; a part reads the
 * plan, the dictionary and at most 40,000 characters of evidence; a
 * return reads its part and the problems; the synthesis reads the plan
 * and the findings that passed. */
const L1_INPUT_CHARS = {
  rencana: 45_000,
  bagian: 52_000,
  koreksi: 12_000,
  sintesis: 15_000,
} as const;
/** Spec 032 R-05 (PR E3): the output allowance of each L1 call, thinking
 * included (`fakta-lembar.ts`). */
export const L1_TOKENS = {
  rencana: 3_000,
  bagian: 8_000,
  koreksi: 4_000,
  sintesis: 4_000,
} as const;
const l1 = (kind: keyof typeof L1_INPUT_CHARS) =>
  l1EstimateUsd(L1_INPUT_CHARS[kind], L1_TOKENS[kind]);

export const FAKTA_REPORT_CALLS_USD: ReadonlyArray<{
  step: string;
  usd: number;
}> = [
  { step: "name-forms", usd: 0.064 },
  { step: "f-l1-rencana", usd: l1("rencana") },
  ...[1, 2, 3, 4].flatMap((n) => [
    { step: `f-l1-bagian-${n}`, usd: l1("bagian") },
    { step: `f-l1-koreksi-bagian-${n}`, usd: l1("koreksi") },
  ]),
  { step: "f-l1-sintesis", usd: l1("sintesis") },
  { step: "f-l1-koreksi-sintesis", usd: l1("koreksi") },
  { step: "r-l3", usd: 0.04 },
  { step: "r-l5", usd: 1.0 },
];

/** R-10: what the report half needs at the freeze: every call once, and
 * one retry each. */
export function faktaReportNeedUsd(): number {
  const once = FAKTA_REPORT_CALLS_USD.reduce((sum, c) => sum + c.usd, 0);
  return Math.round(once * 2 * 1_000_000) / 1_000_000;
}
