import { createHash } from "node:crypto";
import { getPostHogClient } from "./posthog-server";

type AIProvider = "anthropic" | "cheaper-inference" | "openai" | "opencodego";

type AIMessage = {
  role: "assistant" | "system" | "user";
  content: string;
};

type AITraceContext = {
  posthogProperties: {
    $ai_provider: AIProvider;
    $ai_session_id: string;
  };
  posthogTraceId: string;
};

function hash(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

/**
 * An audit order is the conversation. Its safety identifier is already derived
 * from the order id and intentionally contains neither the order id nor email.
 */
export function aiTraceContext(
  sessionId: string,
  turn: string,
  provider: AIProvider,
): AITraceContext {
  const session = `audit-${hash(sessionId).slice(0, 32)}`;
  return {
    posthogTraceId: `trace-${hash(`${session}:${turn}`).slice(0, 32)}`,
    posthogProperties: {
      $ai_session_id: session,
      $ai_provider: provider,
    },
  };
}

/** A safe fallback for one-shot calls whose caller has no order context. */
export function aiSessionIdFromValue(value: unknown) {
  return `request-${hash(JSON.stringify(value)).slice(0, 32)}`;
}

/**
 * Captures providers without a supported wrapper. Capture is deliberately
 * best-effort: analytics can never delay or fail an audit generation.
 */
export function captureManualAIGeneration(input: {
  context: AITraceContext;
  model: string;
  input: AIMessage[];
  output: string;
  inputTokens?: number;
  outputTokens?: number;
  latencyMs: number;
  status?: number;
  error?: string;
}) {
  const posthog = getPostHogClient();
  if (!posthog) return;

  posthog.capture({
    distinctId: "anonymous",
    event: "$ai_generation",
    properties: {
      $process_person_profile: false,
      $ai_trace_id: input.context.posthogTraceId,
      ...input.context.posthogProperties,
      $ai_model: input.model,
      $ai_input: input.input,
      $ai_output_choices: [{ role: "assistant", content: input.output }],
      $ai_input_tokens: input.inputTokens ?? 0,
      $ai_output_tokens: input.outputTokens ?? 0,
      $ai_latency: input.latencyMs / 1_000,
      ...(input.status === undefined ? {} : { $ai_http_status: input.status }),
      ...(input.error ? { $ai_is_error: true, $ai_error: input.error } : {}),
    },
  });
}
