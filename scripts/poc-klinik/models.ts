import { CLAUDE_WRITERS } from "../../src/lib/audit/models";
import { roundUsd } from "./r2";

export type VariantName = "opus" | "sonnet";

export const VARIANT_MODELS: Readonly<Record<VariantName, keyof typeof CLAUDE_WRITERS>> = {
  opus: "claude-opus-5-5",
  sonnet: "claude-sonnet-5-5",
};

export const GLM_MODEL = "glm-5.3-flash";
export const GLM_PRICE = { inputPerM: 0.2405, outputPerM: 0.8125 } as const;
export const CHARS_PER_TOKEN_WORST = 1.5;

export interface ModelUsage {
  inputTokens?: number | null;
  outputTokens?: number | null;
  cacheReadTokens?: number | null;
  cacheWrite5mTokens?: number | null;
  billedCostUsd?: number | null;
}

export interface ModelResponse {
  text: string;
  stopReason: string | null;
  usage: ModelUsage | null;
  costUsd: number;
  costKnown: boolean;
  durationMs: number;
}

export interface ClaudeCallInput {
  variant: VariantName;
  system: string;
  cached: string;
  user: string;
  maxTokens: number;
  timeoutMs: number;
  /** true on Step 1 (writes 5m cache) and Step 2 warm; false on Step 2 cold (no cache write). */
  useCacheControl: boolean;
  reservedUsd: number;
}

export interface GlmCallInput {
  user: string;
  maxTokens: number;
  timeoutMs: number;
  reservedUsd: number;
}

export interface ModelClient {
  callClaude(input: ClaudeCallInput): Promise<ModelResponse>;
  callGlm(input: GlmCallInput): Promise<ModelResponse>;
}

/** Failed before request reached billable model execution (e.g., 401/403/429/529 initial status). */
export class PreSendError extends Error {
  constructor(
    message: string,
    readonly retryable: boolean,
    readonly status?: number,
  ) {
    super(message);
    this.name = "PreSendError";
  }
}

/** Connection dropped or timed out after request was sent, with no usage returned. */
export class UncertainCallError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UncertainCallError";
  }
}

export function worstInputTokens(chars: number): number {
  return Math.ceil(Math.max(0, chars) / CHARS_PER_TOKEN_WORST);
}

export function reserveClaudeUsd(input: {
  variant: VariantName;
  cachedChars: number;
  uncachedChars: number;
  maxTokens: number;
  cacheMode: "write5m" | "read" | "cold";
}): number {
  const modelName = VARIANT_MODELS[input.variant];
  const price = CLAUDE_WRITERS[modelName].usdPerMillion;
  const cachedTok = worstInputTokens(input.cachedChars);
  const uncachedTok = worstInputTokens(input.uncachedChars);
  const cachedRate =
    input.cacheMode === "write5m"
      ? price.input * 1.25
      : input.cacheMode === "read"
        ? price.cacheRead
        : price.input;
  const usd =
    (cachedTok * cachedRate +
      uncachedTok * price.input +
      input.maxTokens * price.output) /
    1_000_000;
  return roundUsd(usd);
}

export function reserveGlmUsd(input: {
  inputChars: number;
  maxTokens: number;
}): number {
  const inTok = worstInputTokens(input.inputChars);
  const usd =
    (inTok * GLM_PRICE.inputPerM + input.maxTokens * GLM_PRICE.outputPerM) /
    1_000_000;
  return roundUsd(usd);
}

export function computeClaudeActualUsd(
  variant: VariantName,
  usage: ModelUsage,
): number {
  const price = CLAUDE_WRITERS[VARIANT_MODELS[variant]].usdPerMillion;
  const inTok = usage.inputTokens ?? 0;
  const outTok = usage.outputTokens ?? 0;
  const crTok = usage.cacheReadTokens ?? 0;
  const cwTok = usage.cacheWrite5mTokens ?? 0;
  return roundUsd(
    (inTok * price.input +
      crTok * price.cacheRead +
      cwTok * price.input * 1.25 +
      outTok * price.output) /
      1_000_000,
  );
}

export function parseCheaperBilledUsd(body: unknown): number | null {
  const b = body as {
    billing?: { billed_cost_usd?: unknown };
    usage?: { cost?: unknown };
  } | null;
  for (const v of [b?.billing?.billed_cost_usd, b?.usage?.cost]) {
    if (typeof v === "string" && !v.trim()) continue;
    const n = typeof v === "string" ? Number(v) : v;
    if (typeof n === "number" && Number.isFinite(n) && n >= 0) return n;
  }
  return null;
}

export function computeGlmActualUsd(input: {
  billedCostUsd: number | null;
  promptTokens: number | null;
  completionTokens: number | null;
  reservedUsd: number;
}): { costUsd: number; costKnown: boolean } {
  if (input.billedCostUsd !== null) {
    return { costUsd: roundUsd(input.billedCostUsd), costKnown: true };
  }
  if (
    typeof input.promptTokens === "number" &&
    typeof input.completionTokens === "number"
  ) {
    const usd =
      (input.promptTokens * GLM_PRICE.inputPerM +
        input.completionTokens * GLM_PRICE.outputPerM) /
      1_000_000;
    return { costUsd: roundUsd(usd), costKnown: true };
  }
  return { costUsd: roundUsd(input.reservedUsd), costKnown: false };
}

function isPreSendStatus(status: number): boolean {
  return (
    status === 400 ||
    status === 401 ||
    status === 403 ||
    status === 429 ||
    status === 502 ||
    status === 503 ||
    status === 529
  );
}

async function readSseLines(
  body: ReadableStream<Uint8Array>,
  onData: (payload: string) => void,
): Promise<void> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    let nl = buf.indexOf("\n");
    while (nl >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (line.startsWith("data:")) {
        onData(line.slice(5).trim());
      }
      nl = buf.indexOf("\n");
    }
  }
  if (buf.trim().startsWith("data:")) {
    onData(buf.trim().slice(5).trim());
  }
}

export function createLiveModelClient(
  env: Record<string, string | undefined> = process.env,
  fetchFn: typeof fetch = globalThis.fetch,
): ModelClient {
  return {
    async callClaude(input) {
      const apiKey = env.NUAVE_ANTHROPIC_API_KEY?.trim();
      if (!apiKey) {
        throw new PreSendError("NUAVE_ANTHROPIC_API_KEY belum disetel.", false);
      }
      const workspaceId = env.NUAVE_ANTHROPIC_WORKSPACE_ID?.trim();
      if (!workspaceId) {
        throw new PreSendError(
          "NUAVE_ANTHROPIC_WORKSPACE_ID belum disetel.",
          false,
        );
      }

      const systemBlocks = [
        { type: "text", text: input.system },
        {
          type: "text",
          text: `=== CASE PACK ===\n${input.cached}`,
          ...(input.useCacheControl
            ? { cache_control: { type: "ephemeral" } }
            : {}),
        },
      ];

      const body = {
        model: VARIANT_MODELS[input.variant],
        max_tokens: input.maxTokens,
        stream: true,
        thinking: { type: "adaptive" },
        output_config: { effort: "medium" },
        system: systemBlocks,
        messages: [{ role: "user", content: input.user }],
      };

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), input.timeoutMs);
      const started = Date.now();

      try {
        let res: Response;
        try {
          res = await fetchFn("https://api.anthropic.com/v1/messages", {
            method: "POST",
            signal: controller.signal,
            headers: {
              "content-type": "application/json",
              "x-api-key": apiKey,
              "anthropic-version": "2023-06-01",
              "anthropic-workspace-id": workspaceId,
            },
            body: JSON.stringify(body),
          });
        } catch (err) {
          throw new UncertainCallError(
            `Koneksi Anthropic gagal/habis waktu: ${err instanceof Error ? err.message : String(err)}`,
          );
        }

        if (!res.ok) {
          if (isPreSendStatus(res.status)) {
            throw new PreSendError(
              `Anthropic menolak permintaan (HTTP ${res.status}).`,
              res.status === 429 || res.status >= 500,
              res.status,
            );
          }
          throw new UncertainCallError(
            `Anthropic mengembalikan HTTP ${res.status} tanpa rincian tagihan.`,
          );
        }
        if (!res.body) {
          throw new UncertainCallError("Respons stream Anthropic kosong.");
        }

        const chunks: string[] = [];
        let stopReason: string | null = null;
        let sawUsage = false;
        const usage: ModelUsage = {
          inputTokens: 0,
          outputTokens: 0,
          cacheReadTokens: 0,
          cacheWrite5mTokens: 0,
        };

        try {
          await readSseLines(res.body, (payload) => {
            if (!payload || payload === "[DONE]") return;
            const ev = JSON.parse(payload) as {
              type?: string;
              message?: { usage?: Record<string, number> };
              delta?: { type?: string; text?: string; stop_reason?: string };
              usage?: Record<string, number>;
            };
            if (ev.type === "message_start" && ev.message?.usage) {
              sawUsage = true;
              const u = ev.message.usage;
              usage.inputTokens = u.input_tokens ?? usage.inputTokens;
              usage.cacheReadTokens =
                u.cache_read_input_tokens ?? usage.cacheReadTokens;
              usage.cacheWrite5mTokens =
                u.cache_creation_input_tokens ?? usage.cacheWrite5mTokens;
            } else if (
              ev.type === "content_block_delta" &&
              ev.delta?.type === "text_delta" &&
              typeof ev.delta.text === "string"
            ) {
              chunks.push(ev.delta.text);
            } else if (ev.type === "message_delta") {
              if (ev.delta?.stop_reason) stopReason = ev.delta.stop_reason;
              if (ev.usage?.output_tokens !== undefined) {
                sawUsage = true;
                usage.outputTokens = ev.usage.output_tokens;
              }
            }
          });
        } catch (err) {
          throw new UncertainCallError(
            `Stream Anthropic terputus di tengah: ${err instanceof Error ? err.message : String(err)}`,
          );
        }

        if (!sawUsage) {
          throw new UncertainCallError(
            "Stream Anthropic berakhir tanpa data usage.",
          );
        }

        return {
          text: chunks.join(""),
          stopReason,
          usage,
          costUsd: computeClaudeActualUsd(input.variant, usage),
          costKnown: true,
          durationMs: Date.now() - started,
        };
      } finally {
        clearTimeout(timer);
      }
    },

    async callGlm(input) {
      const apiKey = env.CHEAPERINFERENCE_API_KEY?.trim();
      if (!apiKey) {
        throw new PreSendError(
          "CHEAPERINFERENCE_API_KEY belum disetel.",
          false,
        );
      }

      const body = {
        model: GLM_MODEL,
        max_tokens: input.maxTokens,
        reasoning_effort: "low",
        stream: true,
        stream_options: { include_usage: true },
        messages: [{ role: "user", content: input.user }],
      };

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), input.timeoutMs);
      const started = Date.now();

      try {
        let res: Response;
        try {
          res = await fetchFn(
            "https://api.cheaperinference.com/v1/chat/completions",
            {
              method: "POST",
              signal: controller.signal,
              headers: {
                "content-type": "application/json",
                authorization: `Bearer ${apiKey}`,
              },
              body: JSON.stringify(body),
            },
          );
        } catch (err) {
          throw new UncertainCallError(
            `Koneksi Cheaper Inference gagal/habis waktu: ${err instanceof Error ? err.message : String(err)}`,
          );
        }

        if (!res.ok) {
          if (isPreSendStatus(res.status)) {
            throw new PreSendError(
              `Cheaper Inference menolak permintaan (HTTP ${res.status}).`,
              res.status === 429 || res.status >= 500,
              res.status,
            );
          }
          throw new UncertainCallError(
            `Cheaper Inference mengembalikan HTTP ${res.status}.`,
          );
        }
        if (!res.body) {
          throw new UncertainCallError("Respons stream GLM kosong.");
        }

        const chunks: string[] = [];
        let stopReason: string | null = null;
        let promptTokens: number | null = null;
        let completionTokens: number | null = null;
        let billedCostUsd: number | null = null;

        try {
          await readSseLines(res.body, (payload) => {
            if (!payload || payload === "[DONE]") return;
            const ev = JSON.parse(payload) as {
              choices?: Array<{
                delta?: { content?: string | null };
                finish_reason?: string | null;
              }>;
              usage?: {
                prompt_tokens?: number;
                completion_tokens?: number;
                cost?: unknown;
              };
              billing?: { billed_cost_usd?: unknown };
            };
            const billed = parseCheaperBilledUsd(ev);
            if (billed !== null) billedCostUsd = billed;
            if (typeof ev.usage?.prompt_tokens === "number") {
              promptTokens = ev.usage.prompt_tokens;
            }
            if (typeof ev.usage?.completion_tokens === "number") {
              completionTokens = ev.usage.completion_tokens;
            }
            for (const ch of ev.choices ?? []) {
              if (typeof ch.delta?.content === "string") {
                chunks.push(ch.delta.content);
              }
              if (typeof ch.finish_reason === "string") {
                stopReason = ch.finish_reason;
              }
            }
          });
        } catch (err) {
          throw new UncertainCallError(
            `Stream GLM terputus di tengah: ${err instanceof Error ? err.message : String(err)}`,
          );
        }

        const { costUsd, costKnown } = computeGlmActualUsd({
          billedCostUsd,
          promptTokens,
          completionTokens,
          reservedUsd: input.reservedUsd,
        });

        return {
          text: chunks.join(""),
          stopReason,
          usage:
            promptTokens !== null || completionTokens !== null
              ? {
                  inputTokens: promptTokens,
                  outputTokens: completionTokens,
                  billedCostUsd,
                }
              : null,
          costUsd,
          costKnown,
          durationMs: Date.now() - started,
        };
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
