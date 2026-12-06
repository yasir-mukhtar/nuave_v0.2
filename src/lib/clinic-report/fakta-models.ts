/**
 * Spec 032 PR E5a: the real `FaktaModels`, over the existing provider
 * clients (`providers.ts`), so each call reserves its bound in the order's
 * spend ledger before it is sent and settles to what the provider billed:
 *
 * - L1 (`penyelidik`): Opus, the analyst client: the plan, the four finding
 *   parts, the returns and the synthesis;
 * - L3 (`naskah`): GLM, the chat client, streamed: the draft and its one
 *   rewrite;
 * - L5 (`pembaca`): Opus, the analyst client: the reader, once.
 *
 * Nothing here asks a checker: the fakta path has no Qwen L2/L4/L6 (R-11).
 * The Qwen name-form classifier (R-03) runs before the fact book, in
 * `fakta-case.ts`, not here.
 *
 * Every call ends at `FAKTA_CALL_MS` at the latest: 80% of the runner's
 * clinic step (`CLINIC_STEP_MS`, 300 seconds), so the try record before the
 * call and the record after it fit in the same step (AC-07 asks no model
 * call to use more than 80% of its limit). The output allowance is the one
 * `savedCall` passes from `call-table.ts` (twice it after a cut answer).
 * An answer cut at the allowance is returned with `cut`, which `savedCall`
 * handles (one retry with twice the allowance, then the founder); an error,
 * a timeout or an empty answer throws, which `savedCall` counts as a
 * technical try (three, then the founder); an unreadable answer is caught by
 * the step's own parser, also as a technical try.
 *
 * PR E5a builds these but does not wire them: `fakta` orders keep the E5
 * report steps until PR E5b. `faktaModelsFromEnv` gives nothing under test
 * or outside live mode, so a test can only reach a real provider by passing
 * its own settings on purpose.
 */
import { L1_TOKENS, L3_TOKENS, L5_TOKENS } from "./call-table";
import type { FaktaModels, ModelAnswer, ModelCall } from "./fakta-report";
import {
  ANALYST_MODEL,
  liveClinicProviders,
  RECIPE_WRITER_MODEL,
  type ClinicProviders,
} from "./providers";

/** The runner's clinic step (`CLINIC_STEP_MS` in `orders/runner.ts`). */
export const FAKTA_STEP_MS = 300_000;
/** The time limit of each fakta model call: 80% of the step. */
export const FAKTA_CALL_MS = 240_000;

/** The model id each step sends. */
export const FAKTA_MODEL = {
  penyelidik: ANALYST_MODEL,
  naskah: RECIPE_WRITER_MODEL,
  pembaca: ANALYST_MODEL,
} as const;

/** The largest output allowance each step may ask for: twice its largest
 * allowance in `call-table.ts` (the one retry after a cut answer). A larger
 * one is refused before anything is reserved or sent. */
export const FAKTA_MAX_TOKENS = {
  penyelidik: 2 * Math.max(...Object.values(L1_TOKENS)),
  naskah: 2 * L3_TOKENS,
  pembaca: 2 * L5_TOKENS,
} as const;

/** Only the two model clients: the fakta report half reads no page and
 * asks no search (zero Firecrawl, zero DataForSEO). */
export type FaktaClients = Pick<ClinicProviders, "analyst" | "chat">;

function allowed(peran: keyof typeof FAKTA_MAX_TOKENS, call: ModelCall) {
  if (
    !Number.isInteger(call.maxTokens) ||
    call.maxTokens < 1 ||
    call.maxTokens > FAKTA_MAX_TOKENS[peran]
  )
    throw new Error(
      `Batas keluaran ${call.maxTokens} di luar tabel untuk ${peran}.`,
    );
}

export function faktaModels(clients: FaktaClients): FaktaModels {
  const opus = async (
    peran: "penyelidik" | "pembaca",
    tahap: "l1" | "l5",
    call: ModelCall,
  ): Promise<ModelAnswer> => {
    allowed(peran, call);
    const r = await clients.analyst({
      system: call.system,
      user: call.user,
      maxTokens: call.maxTokens,
      stage: "report",
      purpose: `f-${tahap}-${call.langkah}`,
      effort: "medium",
      timeoutMs: FAKTA_CALL_MS,
    });
    return {
      text: r.text,
      costUsd: r.costUsd,
      cut: r.cut,
      ...(r.meta ? { meta: r.meta } : {}),
    };
  };
  return {
    model: { ...FAKTA_MODEL },
    penyelidik: (call) => opus("penyelidik", "l1", call),
    pembaca: (call) => opus("pembaca", "l5", call),
    async naskah(call) {
      allowed("naskah", call);
      const r = await clients.chat({
        model: FAKTA_MODEL.naskah,
        system: call.system,
        user: call.user,
        maxTokens: call.maxTokens,
        stage: "report",
        purpose: `f-l3-${call.langkah}`,
        effort: "medium",
        // Streamed, as the E5 writer is: a long draft keeps flowing, so it
        // is not ended as an idle request.
        stream: true,
        timeoutMs: FAKTA_CALL_MS,
      });
      return {
        text: r.text,
        costUsd: r.costUsd,
        cut: !!r.cut,
        ...(r.meta ? { meta: r.meta } : {}),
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
 * runner, outside live mode, or without both model keys. PR E5b passes the
 * result to `faktaReportStep`; nothing calls this yet.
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
  if (
    !env.CHEAPERINFERENCE_API_KEY?.trim() ||
    !env.NUAVE_ANTHROPIC_API_KEY?.trim()
  )
    return null;
  // The model clients only: no page is read, so no Firecrawl key is used.
  const { analyst, chat } = liveClinicProviders({ firecrawlKey: "" });
  return faktaModels({ analyst, chat });
}
