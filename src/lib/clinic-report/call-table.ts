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
 * the founder when cut. PR E5c: the gate counts every part as split
 * (`faktaReportNeedUsd`); the AC-07 size and cost table is
 * `m6-pendekatan/93-tabel-ac07.md`.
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
 * (and its one rewrite) and of the reader, thinking included. PR E5c: the
 * writer's came down from 12,000 to 10,000 so it fits 192 seconds at the
 * conservative GLM speed (`FAKTA_GLM_SPEED_TOKENS_PER_S`); the Nirmala
 * sample draft is about 900 words, well inside it. */
export const L3_TOKENS = 10_000;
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

/** One L1 finding part at its largest input: what each half of a cut part
 * is counted at too (a half reads half the evidence, so this bounds it). */
export const L1_PART_USD = l1("bagian");

/** The brand grouping (`analyst brands`, Opus) an order from stored data
 * (R-13) still makes in its data half, with its own gate before it
 * (`pipeline.ts`): its measured cost (`m4/40-data-produksi.md`). */
export const FAKTA_BRANDS_USD = 0.064;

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

/** The L1 finding parts, each counted as split by the gate. */
export const FAKTA_SPLIT_PARTS = 4;

/**
 * The small L1 calls (plan, returns, synthesis) retry a cut answer once at
 * TWICE their output allowance (`CutPolicy` "double", `fakta-report.ts`
 * `savedCall`). PR AC-07 sample (Fable, PR #270 1b): the gate counts that
 * retry at the doubled allowance, not at the first try's: plan 6,000
 * tokens (0.180), each return 8,000 (0.176), the synthesis 8,000 (0.180).
 */
export const L1_DOUBLED_RETRY_USD: Readonly<Record<string, number>> =
  Object.fromEntries(
    L1_STEPS.filter((c) => !/^f-l1-bagian-\d$/.test(c.step)).map((c) => {
      const kind = c.step.startsWith("f-l1-koreksi-")
        ? "koreksi"
        : (c.step.slice("f-l1-".length) as "rencana" | "sintesis");
      return [c.step, l1EstimateUsd(L1_INPUT_CHARS[kind], L1_TOKENS[kind] * 2)];
    }),
  );

/**
 * R-10: what the report half needs at the freeze (`faktaGateRows`, summed).
 * PR E5c (Fable, PR #269 notes 2 and 5): every call once and one retry
 * each, except that each of the four finding parts is counted as split (its
 * cut try plus its two halves, the split being that part's retry): the
 * worst case the code reaches when every part is cut once. PR AC-07 sample
 * (Fable, PR #270 1b): the small L1 calls' one retry is counted at twice
 * their allowance, as the code sends it. A half that fails again, a third
 * try, or a resend after Lanjutkan is not in it; the order limit (USD 10,
 * then 20 after Lanjutkan on `order_limit` or `budget_short`) still stops
 * any call that would pass it.
 *
 * At the starting numbers: every call once 3.508, one retry each 7.016,
 * every part split instead of retried +4 × 0.416 = 8.680, the small calls'
 * retry doubled +0.06 (plan) + 5 × 0.08 (returns) + 0.08 (synthesis) =
 * 9.220. The same calls at the 2-characters reservation bound (L3 and L5
 * without the Spec floor) come to about 8.89 (8.35 before the doubled
 * retries, Fable, PR #270 1b); the code does not use that number.
 */
export function faktaReportNeedUsd(): number {
  const need = faktaGateRows().reduce((sum, r) => sum + r.usd * r.times, 0);
  return Math.round(need * 1_000_000) / 1_000_000;
}

/** R-10: what an order from stored data (R-13) needs before its brand
 * grouping: the brands call with one retry, and the report half. */
export function faktaStoredOrderNeedUsd(): number {
  return (
    Math.round((FAKTA_BRANDS_USD * 2 + faktaReportNeedUsd()) * 1_000_000) /
    1_000_000
  );
}

/** The gate as rows for the AC-07 table and `clinic:ac07-measure`: each
 * call with how many times the gate counts it. A small L1 call's doubled
 * retry is its own row (`<step>#ulang-ganda`). */
export function faktaGateRows(): Array<{
  step: string;
  usd: number;
  times: number;
}> {
  const rows: Array<{ step: string; usd: number; times: number }> = [];
  for (const c of FAKTA_REPORT_CALLS_USD) {
    if (/^f-l1-bagian-\d$/.test(c.step)) {
      rows.push({ step: c.step, usd: c.usd, times: 1 });
      rows.push({ step: `${c.step}a`, usd: L1_PART_USD, times: 1 });
      rows.push({ step: `${c.step}b`, usd: L1_PART_USD, times: 1 });
    } else if (c.step in L1_DOUBLED_RETRY_USD) {
      rows.push({ ...c, times: 1 });
      rows.push({
        step: `${c.step}#ulang-ganda`,
        usd: L1_DOUBLED_RETRY_USD[c.step],
        times: 1,
      });
    } else rows.push({ ...c, times: 2 });
  }
  return rows;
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
 * So the most a call may ask for is `(192 s - reading) × speed`. At the
 * table's largest inputs: an L1 part (72,000 characters, 19 s reading)
 * 17,300 tokens, above its 16,000; the reader (100,000 characters, 22.5 s)
 * 16,950, above its 16,000; the plan (45,000 characters) 17,637, room for
 * its one retry at 6,000. The writer runs on GLM at its own speed
 * (`FAKTA_GLM_SPEED_TOKENS_PER_S`, 60, PR E5c): its draft (30,000
 * characters, 13.75 s) 10,695 and its rewrite (50,000 characters) 10,545,
 * both above its 10,000. These numbers are a guard, not a measurement: AC-07
 * measures real calls, and the speeds are replaced by the measured ones then.
 */
export const FAKTA_CALL_MS = 240_000;
export const FAKTA_TARGET_MS = 192_000;
export const FAKTA_SPEED_TOKENS_PER_S = 100;
/**
 * PR E5c (Fable, PR #269 note 5): the writer (L3) runs on GLM, not Opus,
 * so its guard has its own speed. UNMEASURED in the engine until AC-07: the
 * one reading is the manual E5 Orange draft (about 24,000 output tokens,
 * thinking included, in 5.6 minutes with 18,000 input tokens, so about 71
 * tokens a second, `e5-orange/langkah.md`). 60 stays below it. At 60 the
 * writer's 10,000 fits inputs up to about 120,000 characters; its old
 * 12,000 would fit none. AC-07 replaces it with the measured speed.
 */
export const FAKTA_GLM_SPEED_TOKENS_PER_S = 60;
export const FAKTA_FIRST_TOKEN_MS = 10_000;
export const FAKTA_READ_TOKENS_PER_S = 4_000;

/** The model steps of the report half: L1 and L5 run on Opus, L3 on GLM. */
export type FaktaTahap = "l1" | "l3" | "l5";

/** The conservative writing speed the guard uses for a step. */
export function faktaSpeed(tahap: FaktaTahap = "l1"): number {
  return tahap === "l3"
    ? FAKTA_GLM_SPEED_TOKENS_PER_S
    : FAKTA_SPEED_TOKENS_PER_S;
}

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
 * after reading this many input characters (0 when none fits), at the
 * step's conservative speed (Opus for L1 and L5, GLM for L3). */
export function faktaMaxTokens(
  inputChars: number,
  tahap: FaktaTahap = "l1",
): number {
  const ms = FAKTA_TARGET_MS - faktaReadMs(inputChars);
  return ms > 0 ? Math.floor((ms / 1000) * faktaSpeed(tahap)) : 0;
}
