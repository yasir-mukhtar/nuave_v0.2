import { CLAUDE_WRITERS } from "../../src/lib/audit/models";
import { roundUsd } from "./r2";

export const OPUS_MODEL: keyof typeof CLAUDE_WRITERS = "claude-opus-5-5";
export const OPUS_PRICE = CLAUDE_WRITERS[OPUS_MODEL].usdPerMillion;
export const CHARS_PER_TOKEN_WORST = 1.5;
export const CHARS_PER_TOKEN_REALISTIC = 1.85;

export interface ModelUsage {
  inputTokens?: number | null;
  outputTokens?: number | null;
  cacheReadTokens?: number | null;
  cacheWrite5mTokens?: number | null;
}

export interface ModelResponse {
  text: string;
  stopReason: string | null;
  usage: ModelUsage | null;
  costUsd: number;
  costKnown: boolean;
  durationMs: number;
}

export interface OpusCallInput {
  system: string;
  cached: string;
  user: string;
  maxTokens: number;
  timeoutMs: number;
  effort?: "low" | "medium";
  /** true on Step 1 (writes 5m cache) and Step 2 warm; false on Step 2 cold (no cache write). */
  useCacheControl: boolean;
  reservedUsd: number;
}

export interface ModelClient {
  callOpus(input: OpusCallInput): Promise<ModelResponse>;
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

export function realisticInputTokens(chars: number): number {
  return Math.ceil(Math.max(0, chars) / CHARS_PER_TOKEN_REALISTIC);
}

export function reserveOpusUsd(input: {
  cachedChars: number;
  uncachedChars: number;
  maxTokens: number;
  cacheMode: "write5m" | "read" | "cold";
}): number {
  const cachedTok = worstInputTokens(input.cachedChars);
  const uncachedTok = worstInputTokens(input.uncachedChars);
  const cachedRate =
    input.cacheMode === "write5m"
      ? OPUS_PRICE.input * 1.25
      : input.cacheMode === "read"
        ? OPUS_PRICE.cacheRead
        : OPUS_PRICE.input;
  const usd =
    (cachedTok * cachedRate +
      uncachedTok * OPUS_PRICE.input +
      input.maxTokens * OPUS_PRICE.output) /
    1_000_000;
  return roundUsd(usd);
}

export function estimateOpusActualUsd(input: {
  cachedChars: number;
  uncachedChars: number;
  expectedOutputTokens: number;
  cacheMode: "write5m" | "read" | "cold";
}): number {
  const cachedTok = realisticInputTokens(input.cachedChars);
  const uncachedTok = realisticInputTokens(input.uncachedChars);
  const cachedRate =
    input.cacheMode === "write5m"
      ? OPUS_PRICE.input * 1.25
      : input.cacheMode === "read"
        ? OPUS_PRICE.cacheRead
        : OPUS_PRICE.input;
  const usd =
    (cachedTok * cachedRate +
      uncachedTok * OPUS_PRICE.input +
      input.expectedOutputTokens * OPUS_PRICE.output) /
    1_000_000;
  return roundUsd(usd);
}

export function computeOpusActualUsd(usage: ModelUsage): number {
  const usd =
    ((usage.inputTokens ?? 0) * OPUS_PRICE.input +
      (usage.cacheWrite5mTokens ?? 0) * (OPUS_PRICE.input * 1.25) +
      (usage.cacheReadTokens ?? 0) * OPUS_PRICE.cacheRead +
      (usage.outputTokens ?? 0) * OPUS_PRICE.output) /
    1_000_000;
  return roundUsd(usd);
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
    async callOpus(input) {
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
        ...(input.cached
          ? [
              {
                type: "text",
                text: `=== CASE PACK ===\n${input.cached}`,
                ...(input.useCacheControl
                  ? { cache_control: { type: "ephemeral" } }
                  : {}),
              },
            ]
          : []),
      ];

      const body = {
        model: OPUS_MODEL,
        max_tokens: input.maxTokens,
        stream: true,
        thinking: { type: "adaptive" },
        output_config: { effort: input.effort ?? "medium" },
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
          costUsd: computeOpusActualUsd(usage),
          costKnown: true,
          durationMs: Date.now() - started,
        };
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
