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
 * - L1 (PR E3, ESTIMATE until AC-07 measures it; Fable, PR #265): a plan,
 *   four finding parts, a return for each part and for the synthesis
 *   (counted as if every one came back), and the synthesis. Each is its
 *   largest input (a part with the plan's full 40,000-character evidence
 *   allowance, measured at about 72,000 characters) at 3 characters a token
 *   and the Opus price row, plus its whole output allowance (`L1_TOKENS`,
 *   thinking included; a part may write 16,000 tokens). L1 comes to about
 *   USD 2.36, above the E5 sheet's measured 2.115 (plan 0.929, halves 0.458
 *   and 0.728; m4/40, NV-TG9QQZ): the larger of the two is kept until
 *   AC-07 measures the new calls. The gate (every call twice) is about
 *   USD 6.94;
 * - L3 (PR E4): the draft and its one rewrite, each the larger of the
 *   Spec 032 estimate (0.04) and the estimate from sizes (`L3_L5_STEPS`);
 * - L5 (PR E4): one reader call, the larger of the top of the Spec 032
 *   range (1.0) and the estimate from sizes.
 *
 * PR E5b: a cut L1 part is split into two halves (the cut try and both
 * halves are paid), never retried at twice its allowance; L3 and L5 wait for
 * the founder when cut. The gate below still counts one retry per call at
 * its own allowance; the cost and size table for AC-07 (with the split)
 * comes with the next PR, and the order limit still stops any call that
 * would pass it.
 */
export function l1EstimateUsd(inputChars: number, maxTokens: number): number {
  const price = MODEL_PRICES["claude-opus-5-5"];
  const usd =
    ((inputChars / 3) * price.inputPerM + maxTokens * price.outputPerM) /
    1_000_000;
  return Math.ceil(usd * 1000) / 1000;
}

/** The largest input of each L1 call, in characters: the plan reads the
 * dictionary and the evidence list (Nirmala: 43,226); a part reads the
 * plan, the dictionary and up to 40,000 characters of evidence (Fable
 * measured 72,000 at the full allowance); a return reads its part and the
 * problems; the synthesis reads the plan and the findings that passed. */
const L1_INPUT_CHARS = {
  rencana: 45_000,
  bagian: 72_000,
  koreksi: 12_000,
  sintesis: 15_000,
} as const;
/** Spec 032 R-05 (PR E3): the output allowance of each L1 call, thinking
 * included (`fakta-lembar.ts`). */
export const L1_TOKENS = {
  rencana: 3_000,
  bagian: 16_000,
  koreksi: 4_000,
  sintesis: 4_000,
} as const;
const l1 = (kind: keyof typeof L1_INPUT_CHARS) =>
  l1EstimateUsd(L1_INPUT_CHARS[kind], L1_TOKENS[kind]);
/** The E5 sheet's measured L1 cost (m4/40): the floor until AC-07. */
const L1_MEASURED_E5_USD = 0.929 + 0.458 + 0.728;
const L1_STEPS = [
  { step: "f-l1-rencana", usd: l1("rencana") },
  ...[1, 2, 3, 4].flatMap((n) => [
    { step: `f-l1-bagian-${n}`, usd: l1("bagian") },
    { step: `f-l1-koreksi-bagian-${n}`, usd: l1("koreksi") },
  ]),
  { step: "f-l1-sintesis", usd: l1("sintesis") },
  { step: "f-l1-koreksi-sintesis", usd: l1("koreksi") },
];
const L1_ESTIMATE_USD = L1_STEPS.reduce((sum, c) => sum + c.usd, 0);

/** Spec 032 R-06, R-07 (PR E4): the output allowance of the writer's draft
 * (and its one rewrite) and of the reader, thinking included. */
export const L3_TOKENS = 12_000;
export const L5_TOKENS = 16_000;
/** The largest input of each, in characters (ESTIMATE until AC-07): the
 * writer reads its system text and the claim sheet (Nirmala replay: about
 * 13,000), its rewrite adds the draft and the problems; the reader reads
 * the draft, the sheet, the dictionary and the passages per suggestion
 * (Nirmala replay: about 51,000). Rounded up about twice, for a longer
 * sheet. */
const L3_INPUT_CHARS = { naskah: 30_000, ulang: 50_000 } as const;
const L5_INPUT_CHARS = 100_000;
/** The writer's price row, at 3 characters a token like L1. */
function glmEstimateUsd(inputChars: number, maxTokens: number): number {
  const price = MODEL_PRICES["glm-5.3-flash"];
  const usd =
    ((inputChars / 3) * price.inputPerM + maxTokens * price.outputPerM) /
    1_000_000;
  return Math.ceil(usd * 1000) / 1000;
}
/** The Spec 032 cost estimates (L3 about 0.04, L5 0.5 to 1.0): until AC-07
 * measures real calls, each call keeps the larger of this and the estimate
 * from sizes. */
const L3_SPEC_USD = 0.04;
const L5_SPEC_USD = 1.0;
export const L3_L5_STEPS: ReadonlyArray<{ step: string; usd: number }> = [
  {
    step: "f-l3-naskah",
    usd: Math.max(
      L3_SPEC_USD,
      glmEstimateUsd(L3_INPUT_CHARS.naskah, L3_TOKENS),
    ),
  },
  {
    step: "f-l3-naskah-ulang",
    usd: Math.max(L3_SPEC_USD, glmEstimateUsd(L3_INPUT_CHARS.ulang, L3_TOKENS)),
  },
  {
    step: "f-l5-pembaca",
    usd: Math.max(L5_SPEC_USD, l1EstimateUsd(L5_INPUT_CHARS, L5_TOKENS)),
  },
];

export const FAKTA_REPORT_CALLS_USD: ReadonlyArray<{
  step: string;
  usd: number;
}> = [
  { step: "name-forms", usd: 0.064 },
  ...L1_STEPS,
  // Until AC-07: whatever the measured E5 sheet cost above the estimate.
  ...(L1_MEASURED_E5_USD > L1_ESTIMATE_USD
    ? [{ step: "f-l1-floor", usd: L1_MEASURED_E5_USD - L1_ESTIMATE_USD }]
    : []),
  ...L3_L5_STEPS,
];

/** R-10: what the report half needs at the freeze: every call once, and
 * one retry each. */
export function faktaReportNeedUsd(): number {
  const once = FAKTA_REPORT_CALLS_USD.reduce((sum, c) => sum + c.usd, 0);
  return Math.round(once * 2 * 1_000_000) / 1_000_000;
}

/**
 * Spec 032 AC-07, as Astra decided it (`m6-pendekatan/91-astra-batas-waktu.md`,
 * after Fable's review of PR E5a, `90-fable-pr268.md`): every fakta model
 * call ends at `FAKTA_CALL_MS` (240 seconds), and AC-07 passes only when
 * every call took at most 80% of that, `FAKTA_TARGET_MS` (192 seconds),
 * measured from sending the request to the whole answer, the wait for the
 * first token included. A call past 192 seconds still counts against AC-07
 * when its answer was saved; a faster try later does not erase it.
 *
 * The output allowance a call may ask for is bound by code from a
 * conservative speed (PR E5b), so that even an answer that uses all of it
 * should end inside the target:
 *
 * - writing at `FAKTA_SPEED_TOKENS_PER_S` (100 tokens a second, below the
 *   lowest measured Opus speed of 112 to 137, thinking included);
 * - after a reading allowance: `FAKTA_FIRST_TOKEN_MS` (10 seconds) plus one
 *   second per `FAKTA_READ_TOKENS_PER_S` (4,000) input tokens, the input
 *   bounded at 2 characters a token (`CHARS_PER_TOKEN_BOUND`).
 *
 * So the most a call may ask for is `(192 s - reading) × 100`. At the
 * table's largest inputs: an L1 part (72,000 characters, 19 s reading)
 * 17,300 tokens, above its 16,000; the reader (100,000 characters, 22.5 s)
 * 16,950, above its 16,000; the writer (30,000 characters, 13.75 s) 17,825,
 * above its 12,000, and its rewrite (50,000 characters) 17,575; the plan
 * (45,000 characters) 17,637, room for its one retry at 6,000. These numbers are a guard, not a measurement: AC-07
 * measures real calls, and the speed is replaced by the measured one then.
 */
export const FAKTA_CALL_MS = 240_000;
export const FAKTA_TARGET_MS = 192_000;
export const FAKTA_SPEED_TOKENS_PER_S = 100;
export const FAKTA_FIRST_TOKEN_MS = 10_000;
export const FAKTA_READ_TOKENS_PER_S = 4_000;

/** The reading allowance of a call with this many input characters. */
export function faktaReadMs(inputChars: number): number {
  return (
    FAKTA_FIRST_TOKEN_MS +
    Math.ceil(
      (inputTokenBound(Math.max(inputChars, 0)) / FAKTA_READ_TOKENS_PER_S) *
        1000,
    )
  );
}

/** The largest output allowance that still fits the 192-second target
 * after reading this many input characters (0 when none fits). */
export function faktaMaxTokens(inputChars: number): number {
  const ms = FAKTA_TARGET_MS - faktaReadMs(inputChars);
  return ms > 0 ? Math.floor((ms / 1000) * FAKTA_SPEED_TOKENS_PER_S) : 0;
}
