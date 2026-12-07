/**
 * Spec 032 PR E5a, E5b: the real `FaktaModels`, over the existing provider
 * clients (`providers.ts`), so each call reserves its bound in the order's
 * spend ledger before it is sent and settles to what the provider billed:
 *
 * - L1 (`penyelidik`): Opus, the analyst client: the plan, the four finding
 *   parts (or the two halves of a part that was cut), the returns and the
 *   synthesis;
 * - L3 (`naskah`): GLM, the chat client, streamed: the draft and its one
 *   rewrite;
 * - L5 (`pembaca`): Opus, the analyst client: the reader, once.
 *
 * Nothing here asks a checker: the fakta path has no Qwen L2/L4/L6 (R-11).
 * The Qwen name-form classifier (R-03) runs before the fact book, in
 * `fakta-case.ts`, not here.
 *
 * Time (PR E5b, Astra's decision `91-astra-batas-waktu.md`): every call
 * ends at `FAKTA_CALL_MS` (240 seconds), except L3 while it measures (the
 * allowance ladder): `FAKTA_L3_CALL_MS` (285 seconds), with no time guard
 * on its allowance; AC-07 asks every call to finish
 * within 80% of that, 192 seconds. Each adapter measures its call from
 * sending to the whole answer and returns it as `ms`. The output allowance
 * must fit 192 seconds at a conservative speed (100 tokens a second for
 * Opus; PR E5c: 60 for GLM, unmeasured until AC-07) after a reading
 * allowance for the input (`faktaMaxTokens` in `call-table.ts`);
 * a larger one is refused here before anything is reserved or sent, and no
 * allowance above the table's own is ever asked for an L1 part, L3 or L5.
 * A call ended by its time limit throws `ModelTimeoutError`, which
 * `savedCall` never sends again. A GLM answer emptied by the allowance comes
 * back as a cut answer with its billed cost.
 *
 * PR E5b wires these into the engine: the runner gets them from
 * `faktaModelsFromEnv`, which gives nothing under test, outside live mode
 * (the Worker's own setting, whatever settings are passed in), or without
 * both model keys; a fakta order then waits for the founder.
 */
import { auditMode } from "../audit/deployment-gate";
import { SpendCapError } from "../spending/provider-spend";
import {
  FAKTA_CALL_MS,
  FAKTA_L3_CALL_MS,
  FAKTA_TARGET_MS,
  faktaMaxTokens,
  L1_TOKENS,
  L3_JATAH,
  L5_TOKENS,
} from "./call-table";
import {
  ModelTimeoutError,
  type FaktaModels,
  type ModelAnswer,
  type ModelCall,
} from "./fakta-report";
import {
  ANALYST_MODEL,
  EmptyCutAnswerError,
  liveClinicProviders,
  RECIPE_WRITER_MODEL,
  type ClinicProviders,
} from "./providers";

/** The runner's clinic step (`CLINIC_STEP_MS` in `orders/runner.ts`). */
export const FAKTA_STEP_MS = 300_000;
/** The time limit of each fakta model call (AC-07's limit; its target is
 * 80% of it, `FAKTA_TARGET_MS`); L3, while it measures, has its own
 * (`FAKTA_L3_CALL_MS`, 285 seconds). */
export { FAKTA_CALL_MS, FAKTA_L3_CALL_MS, FAKTA_TARGET_MS };

/** The model id each step sends. */
export const FAKTA_MODEL = {
  penyelidik: ANALYST_MODEL,
  naskah: RECIPE_WRITER_MODEL,
  pembaca: ANALYST_MODEL,
} as const;

/** The largest output allowance each step may ask for (PR E5b): the
 * table's largest for L1 (a finding part; the plan's, the returns' and the
 * synthesis's one retry at twice theirs stay below it), the table's own for
 * L5, never twice it, and the top of the ladder for L3 (`L3_JATAH`). A
 * larger one, or (L1 and L5) one that does not fit the time target for the
 * call's input, is refused before anything is reserved or sent. L3 is in
 * measurement mode: not held to the time target. */
export const FAKTA_MAX_TOKENS = {
  penyelidik: Math.max(...Object.values(L1_TOKENS)),
  naskah: L3_JATAH[L3_JATAH.length - 1],
  pembaca: L5_TOKENS,
} as const;

/** Only the two model clients: the fakta report half reads no page and
 * asks no search (zero Firecrawl, zero DataForSEO). */
export type FaktaClients = Pick<ClinicProviders, "analyst" | "chat">;

/** The guard's speed per step (PR E5c): Opus for L1 and L5, GLM for L3. */
const TAHAP = { penyelidik: "l1", naskah: "l3", pembaca: "l5" } as const;

function allowed(peran: keyof typeof FAKTA_MAX_TOKENS, call: ModelCall) {
  // L3 measures (the ladder): only the table's top bounds it.
  const fits =
    peran === "naskah"
      ? FAKTA_MAX_TOKENS.naskah
      : faktaMaxTokens(call.system.length + call.user.length, TAHAP[peran]);
  if (
    !Number.isInteger(call.maxTokens) ||
    call.maxTokens < 1 ||
    call.maxTokens > FAKTA_MAX_TOKENS[peran] ||
    call.maxTokens > fits
  )
    throw new Error(
      `Batas keluaran ${call.maxTokens} di luar tabel untuk ${peran} (paling banyak ${Math.min(FAKTA_MAX_TOKENS[peran], fits)} untuk masukan ini).`,
    );
}

/** Errors that mean the call's time limit ended it (an abort signal's
 * timeout, as `fetch` or the Anthropic client reports it). */
const TIMEOUT_NAMES = new Set([
  "TimeoutError",
  "AbortError",
  "APIUserAbortError",
  "APIConnectionTimeoutError",
]);

/** Runs one call, measuring it from sending to the whole answer; a call
 * ended by its time limit (or one that failed at the limit) becomes a
 * `ModelTimeoutError`. */
async function timed<R>(
  run: () => Promise<R>,
  limitMs = FAKTA_CALL_MS,
): Promise<{ r: R; ms: number }> {
  const started = Date.now();
  try {
    return { r: await run(), ms: Date.now() - started };
  } catch (error) {
    const ms = Date.now() - started;
    if (
      error instanceof SpendCapError ||
      !(error instanceof Error) ||
      !(TIMEOUT_NAMES.has(error.name) || ms >= limitMs - 1_000)
    )
      throw error;
    throw new ModelTimeoutError(ms, error);
  }
}

export function faktaModels(clients: FaktaClients): FaktaModels {
  const opus = async (
    peran: "penyelidik" | "pembaca",
    tahap: "l1" | "l5",
    call: ModelCall,
  ): Promise<ModelAnswer> => {
    allowed(peran, call);
    const { r, ms } = await timed(() =>
      clients.analyst({
        system: call.system,
        user: call.user,
        maxTokens: call.maxTokens,
        stage: "report",
        purpose: `f-${tahap}-${call.langkah}`,
        effort: "medium",
        timeoutMs: FAKTA_CALL_MS,
      }),
    );
    return {
      text: r.text,
      costUsd: r.costUsd,
      cut: r.cut,
      ...(r.meta ? { meta: r.meta } : {}),
      ms,
    };
  };
  return {
    model: { ...FAKTA_MODEL },
    penyelidik: (call) => opus("penyelidik", "l1", call),
    pembaca: (call) => opus("pembaca", "l5", call),
    async naskah(call) {
      allowed("naskah", call);
      const { r, ms } = await timed(async () => {
        try {
          return await clients.chat({
            model: FAKTA_MODEL.naskah,
            system: call.system,
            user: call.user,
            maxTokens: call.maxTokens,
            stage: "report",
            purpose: `f-l3-${call.langkah}`,
            effort: "medium",
            // Streamed, as the E5 writer is: a long draft keeps flowing, so
            // it is not ended as an idle request.
            stream: true,
            timeoutMs: FAKTA_L3_CALL_MS,
          });
        } catch (error) {
          // Thinking used the whole allowance: a cut answer, billed (Fable,
          // PR #268 4a), never an error tried again at the same allowance.
          if (error instanceof EmptyCutAnswerError)
            return {
              text: "",
              costUsd: error.costUsd,
              cut: true,
              meta: error.meta,
            };
          throw error;
        }
      }, FAKTA_L3_CALL_MS);
      return {
        text: r.text,
        costUsd: r.costUsd,
        cut: !!r.cut,
        ...(r.meta ? { meta: r.meta } : {}),
        ms,
      };
    },
  };
}

type FaktaEnvKey =
  | "VITEST"
  | "NODE_ENV"
  | "NUAVE_AUDIT_MODE"
  | "CHEAPERINFERENCE_API_KEY"
  | "NUAVE_ANTHROPIC_API_KEY";

/**
 * The real adapters from the Worker's settings, or null: under a test
 * runner, outside live mode, or without both model keys. Live mode is read
 * from the Worker's own setting too (`auditMode()`), whatever `env` says:
 * outside live mode the spend ledger reserves nothing, so a constructed
 * `env` must never build clients that would send unreserved paid calls
 * (Fable, PR #268 2b). The runner (`orders/cron.ts`) calls it with no
 * argument.
 */
export function faktaModelsFromEnv(
  env: Partial<Record<FaktaEnvKey, string>> = {
    VITEST: process.env.VITEST,
    NODE_ENV: process.env.NODE_ENV,
    NUAVE_AUDIT_MODE: process.env.NUAVE_AUDIT_MODE,
    CHEAPERINFERENCE_API_KEY: process.env.CHEAPERINFERENCE_API_KEY,
    NUAVE_ANTHROPIC_API_KEY: process.env.NUAVE_ANTHROPIC_API_KEY,
  },
): FaktaModels | null {
  if (env.VITEST || env.NODE_ENV === "test") return null;
  if (env.NUAVE_AUDIT_MODE?.trim() !== "live") return null;
  if (auditMode() !== "live") return null;
  if (
    !env.CHEAPERINFERENCE_API_KEY?.trim() ||
    !env.NUAVE_ANTHROPIC_API_KEY?.trim()
  )
    return null;
  // The model clients only: no page is read, so no Firecrawl key is used.
  const { analyst, chat } = liveClinicProviders({ firecrawlKey: "" });
  return faktaModels({ analyst, chat });
}
