// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CLINIC_STEP_MS } from "../orders/runner";
import { SpendCapError } from "../spending/provider-spend";
import { L1_TOKENS, L3_JATAH, L3_TOKENS, L5_TOKENS } from "./call-table";
import {
  FAKTA_GLM_SPEED_TOKENS_PER_S,
  faktaMaxTokens,
  faktaReadMs,
  faktaSpeed,
  FAKTA_TARGET_MS,
} from "./call-table";
import {
  FAKTA_CALL_MS,
  FAKTA_L3_CALL_MS,
  FAKTA_MAX_TOKENS,
  FAKTA_MODEL,
  FAKTA_STEP_MS,
  faktaModels,
  faktaModelsFromEnv,
  type FaktaClients,
} from "./fakta-models";
import { ModelTimeoutError, type ModelCall } from "./fakta-report";
import {
  ANALYST_MODEL,
  CHECKER_MODEL,
  liveClinicProviders,
  RECIPE_WRITER_MODEL,
} from "./providers";

// Spec 032 PR E5a: the real fakta adapters. No test here reaches a provider:
// the clients are fakes, or the real clients over a stubbed `fetch`.

const call = (langkah: string, maxTokens: number): ModelCall => ({
  orderId: "o1",
  langkah,
  system: "sistem",
  user: "tugas",
  maxTokens,
});

function recordingClients() {
  const seen: Array<Record<string, unknown>> = [];
  const meta = {
    model: "m",
    inputTokens: 10,
    outputTokens: 5,
    stop: "end",
  };
  const clients: FaktaClients = {
    analyst: async (c) => (
      seen.push({ client: "analyst", ...c }),
      { text: "{}", costUsd: 0.1, cut: false, meta }
    ),
    chat: async (c) => (
      seen.push({ client: "chat", ...c }),
      { text: "# Judul", costUsd: 0.01, meta }
    ),
  };
  return { clients, seen };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("the fakta adapters (PR E5a)", () => {
  it("end every call at 80% of the runner's clinic step: 240 of 300 seconds", () => {
    expect(FAKTA_STEP_MS).toBe(CLINIC_STEP_MS);
    expect(FAKTA_CALL_MS).toBe(240_000);
    expect(FAKTA_CALL_MS).toBeLessThanOrEqual(0.8 * CLINIC_STEP_MS);
  });

  it("send L1 and L5 to Opus and L3 to the GLM writer, streamed, with the allowance asked and the time limit", async () => {
    const { clients, seen } = recordingClients();
    const m = faktaModels(clients);
    expect(m.model).toEqual({
      penyelidik: ANALYST_MODEL,
      naskah: RECIPE_WRITER_MODEL,
      pembaca: ANALYST_MODEL,
    });
    const a = await m.penyelidik(call("bagian-1", L1_TOKENS.bagian));
    await m.naskah(call("naskah", L3_TOKENS));
    await m.pembaca(call("pembaca", L5_TOKENS));
    expect(a).toEqual({
      text: "{}",
      costUsd: 0.1,
      cut: false,
      meta: { model: "m", inputTokens: 10, outputTokens: 5, stop: "end" },
      // PR E5b: measured from sending to the whole answer.
      ms: expect.any(Number),
    });
    expect(seen).toEqual([
      {
        client: "analyst",
        system: "sistem",
        user: "tugas",
        maxTokens: 16_000,
        stage: "report",
        purpose: "f-l1-bagian-1",
        effort: "medium",
        timeoutMs: 240_000,
      },
      {
        client: "chat",
        model: RECIPE_WRITER_MODEL,
        system: "sistem",
        user: "tugas",
        maxTokens: L3_TOKENS,
        stage: "report",
        purpose: "f-l3-naskah",
        effort: "medium",
        stream: true,
        // L3 measures: its own 285-second limit.
        timeoutMs: 285_000,
      },
      {
        client: "analyst",
        system: "sistem",
        user: "tugas",
        maxTokens: 16_000,
        stage: "report",
        purpose: "f-l5-pembaca",
        effort: "medium",
        timeoutMs: 240_000,
      },
    ]);
  });

  it("never double the allowance of an L1 part or L5, never pass the L3 ladder's top, and refuse what does not fit 192 seconds (L1, L5), before anything is sent (PR E5b)", async () => {
    expect(FAKTA_MAX_TOKENS).toEqual({
      penyelidik: 16_000,
      naskah: 40_000,
      pembaca: 16_000,
    });
    const { clients, seen } = recordingClients();
    const m = faktaModels(clients);
    await m.penyelidik(call("bagian-1", 16_000));
    // The small calls' one retry at twice their allowance stays below.
    await m.penyelidik(call("rencana", 2 * L1_TOKENS.rencana));
    await m.penyelidik(call("sintesis", 2 * L1_TOKENS.sintesis));
    await expect(m.penyelidik(call("bagian-1", 32_000))).rejects.toThrow(
      /Batas keluaran/,
    );
    await expect(m.naskah(call("naskah", 48_000))).rejects.toThrow(
      /Batas keluaran/,
    );
    await expect(m.pembaca(call("pembaca", 32_000))).rejects.toThrow(
      /Batas keluaran/,
    );
    // An input so large that 16,000 tokens would not fit the target.
    const huge = { ...call("bagian-1", 16_000), user: "x".repeat(400_000) };
    expect(faktaMaxTokens(400_000 + 6)).toBeLessThan(16_000);
    await expect(m.penyelidik(huge)).rejects.toThrow(/paling banyak 13/);
    expect(seen).toHaveLength(3);
  });

  it("bound the allowance by 100 tokens a second after reading the input: the numbers in the table (PR E5b)", () => {
    expect(FAKTA_TARGET_MS).toBe(0.8 * FAKTA_CALL_MS);
    expect(FAKTA_TARGET_MS).toBe(192_000);
    // Reading: 10 seconds, plus 1 second per 4,000 input tokens at 2
    // characters a token.
    expect(faktaReadMs(0)).toBe(10_000);
    expect(faktaReadMs(72_000)).toBe(19_000);
    expect(faktaReadMs(100_000)).toBe(22_500);
    // The most each table input may ask for, above the table's allowance.
    expect(faktaMaxTokens(72_000)).toBe(17_300);
    expect(faktaMaxTokens(72_000)).toBeGreaterThanOrEqual(L1_TOKENS.bagian);
    expect(faktaMaxTokens(100_000)).toBe(16_950);
    expect(faktaMaxTokens(100_000)).toBeGreaterThanOrEqual(L5_TOKENS);
    expect(faktaMaxTokens(30_000)).toBe(17_825);
    expect(faktaMaxTokens(50_000)).toBe(17_575);
    expect(faktaMaxTokens(45_000)).toBe(17_637);
    expect(faktaMaxTokens(45_000)).toBeGreaterThanOrEqual(
      2 * L1_TOKENS.rencana,
    );
    // The old retry after a cut did not fit: 32,000 tokens is 320 seconds
    // of writing alone (Fable, PR #268 1a).
    expect(faktaMaxTokens(0)).toBeLessThan(32_000);
  });

  it("measure the writer (L3, GLM): its speed is the one measured on the paid AC-07 order (about 110 tokens a second), and no L3 call on the ladder is held back by the 192-second guard", async () => {
    // 10,000 tokens in 89 seconds on order 70bd8f53…: about 112.
    expect(FAKTA_GLM_SPEED_TOKENS_PER_S).toBe(110);
    expect(faktaSpeed("l1")).toBe(100);
    expect(faktaSpeed("l5")).toBe(100);
    expect(faktaSpeed("l3")).toBe(110);
    expect(faktaMaxTokens(30_000, "l3")).toBe(19_607);
    expect(faktaMaxTokens(50_000, "l3")).toBe(19_332);
    // Every step of the ladder is sent, even at an input where the guard
    // would not fit it: L3 measures.
    expect(L3_JATAH).toEqual([20_000, 30_000, 40_000]);
    expect(L3_TOKENS).toBe(20_000);
    const { clients, seen } = recordingClients();
    const m = faktaModels(clients);
    for (const jatah of L3_JATAH)
      await m.naskah({ ...call("naskah", jatah), user: "x".repeat(50_000) });
    expect(seen.map((s) => s.maxTokens)).toEqual([20_000, 30_000, 40_000]);
    expect(faktaMaxTokens(50_006, "l3")).toBeLessThan(40_000);
  });

  it("give an L3 call 285 seconds: above the other calls' 240, and inside the clinic step's lease (300-second step plus 30 seconds), so the step is not taken over mid-call", () => {
    expect(FAKTA_L3_CALL_MS).toBe(285_000);
    expect(FAKTA_L3_CALL_MS).toBeGreaterThan(FAKTA_CALL_MS);
    expect(FAKTA_L3_CALL_MS).toBeLessThan(CLINIC_STEP_MS);
    // The 192-second AC-07 target is unchanged: an L3 call past it is
    // still flagged.
    expect(FAKTA_TARGET_MS).toBe(192_000);
  });
});

describe("building the real adapters from settings (PR E5a)", () => {
  const live = {
    NUAVE_AUDIT_MODE: "live",
    CHEAPERINFERENCE_API_KEY: "ci",
    NUAVE_ANTHROPIC_API_KEY: "an",
  };
  it("gives nothing under the test runner, even with live settings", () => {
    vi.stubEnv("NUAVE_AUDIT_MODE", "live");
    vi.stubEnv("CHEAPERINFERENCE_API_KEY", "ci");
    vi.stubEnv("NUAVE_ANTHROPIC_API_KEY", "an");
    expect(faktaModelsFromEnv()).toBeNull();
    expect(faktaModelsFromEnv({ ...live, VITEST: "true" })).toBeNull();
    expect(faktaModelsFromEnv({ ...live, NODE_ENV: "test" })).toBeNull();
  });
  it("gives nothing outside live mode or without both model keys", () => {
    expect(
      faktaModelsFromEnv({ ...live, NUAVE_AUDIT_MODE: "synthetic" }),
    ).toBeNull();
    expect(
      faktaModelsFromEnv({ ...live, CHEAPERINFERENCE_API_KEY: " " }),
    ).toBeNull();
    expect(
      faktaModelsFromEnv({ ...live, NUAVE_ANTHROPIC_API_KEY: "" }),
    ).toBeNull();
  });
  it("builds the adapters only from explicit live settings (built, never called here)", () => {
    vi.stubEnv("NUAVE_AUDIT_MODE", "live");
    expect(faktaModelsFromEnv(live)?.model).toEqual(FAKTA_MODEL);
  });
  it("never from constructed settings while the Worker itself is not in live mode: the ledger would reserve nothing (Fable, PR #268 2b)", () => {
    vi.stubEnv("NUAVE_AUDIT_MODE", "synthetic");
    expect(faktaModelsFromEnv(live)).toBeNull();
    vi.stubEnv("NUAVE_AUDIT_MODE", "");
    expect(faktaModelsFromEnv(live)).toBeNull();
  });
});

describe("the real clients under the adapters (stubbed fetch)", () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    fetchMock = vi.fn(async () => {
      throw new Error("no network in this test");
    });
    vi.stubGlobal("fetch", fetchMock);
  });

  it("refuse before sending when the spending ledger refuses (live mode, no order)", async () => {
    vi.stubEnv("NUAVE_AUDIT_MODE", "live");
    vi.stubEnv("NUAVE_ANTHROPIC_API_KEY", "an");
    const { analyst, chat } = liveClinicProviders({ firecrawlKey: "" });
    const m = faktaModels({ analyst, chat });
    await expect(
      m.penyelidik(call("rencana", L1_TOKENS.rencana)),
    ).rejects.toBeInstanceOf(SpendCapError);
    await expect(m.naskah(call("naskah", L3_TOKENS))).rejects.toBeInstanceOf(
      SpendCapError,
    );
    await expect(m.pembaca(call("pembaca", L5_TOKENS))).rejects.toBeInstanceOf(
      SpendCapError,
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("GLM: a streamed answer stopped at the allowance comes back cut, with the model and tokens; the call carries the 285-second L3 limit", async () => {
    const timeouts = vi.spyOn(AbortSignal, "timeout");
    const chunks = [
      { choices: [{ delta: { content: "# Judul\n\nsebagian" } }] },
      { choices: [{ delta: {}, finish_reason: "length" }] },
      {
        choices: [],
        usage: { prompt_tokens: 4_000, completion_tokens: 12_000 },
        billing: { billed_cost_usd: 0.011 },
      },
    ];
    fetchMock.mockImplementation(
      async () =>
        new Response(
          chunks.map((c) => `data: ${JSON.stringify(c)}\n\n`).join("") +
            "data: [DONE]\n\n",
        ),
    );
    const { analyst, chat } = liveClinicProviders({ firecrawlKey: "" });
    const r = await faktaModels({ analyst, chat }).naskah(
      call("naskah", L3_TOKENS),
    );
    expect(r).toEqual({
      text: "# Judul\n\nsebagian",
      costUsd: 0.011,
      cut: true,
      meta: {
        model: RECIPE_WRITER_MODEL,
        inputTokens: 4_000,
        outputTokens: 12_000,
        stop: "length",
      },
      ms: expect.any(Number),
    });
    expect(timeouts).toHaveBeenCalledWith(285_000);
    const sent = JSON.parse(
      (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1]
        .body as string,
    );
    expect(sent).toMatchObject({
      model: RECIPE_WRITER_MODEL,
      max_tokens: L3_TOKENS,
      stream: true,
      messages: [
        { role: "system", content: "sistem" },
        { role: "user", content: "tugas" },
      ],
    });
  });

  it("GLM: an empty answer stopped at the allowance (thinking used it all) is a cut answer with its billed cost, not an error (Fable, PR #268 4a)", async () => {
    const chunks = [
      { choices: [{ delta: {}, finish_reason: "length" }] },
      {
        choices: [],
        usage: { prompt_tokens: 4_000, completion_tokens: 12_000 },
        billing: { billed_cost_usd: 0.012 },
      },
    ];
    fetchMock.mockImplementation(
      async () =>
        new Response(
          chunks.map((c) => `data: ${JSON.stringify(c)}\n\n`).join("") +
            "data: [DONE]\n\n",
        ),
    );
    const { analyst, chat } = liveClinicProviders({ firecrawlKey: "" });
    const r = await faktaModels({ analyst, chat }).naskah(
      call("naskah", L3_TOKENS),
    );
    expect(r).toMatchObject({ text: "", costUsd: 0.012, cut: true });
    expect(r.meta?.stop).toBe("length");
    // Every other caller of the chat client still gets the old error.
    await expect(
      chat({
        model: RECIPE_WRITER_MODEL,
        user: "tugas",
        maxTokens: 10,
        stage: "report",
        purpose: "lain",
        stream: true,
      }),
    ).rejects.toThrow("Cheaper Inference gave an empty answer.");
  });

  it("a call ended by its time limit is a timeout (never an ordinary error), with how long it ran", async () => {
    fetchMock.mockImplementation(async () => {
      throw new DOMException("The operation timed out.", "TimeoutError");
    });
    const { analyst, chat } = liveClinicProviders({ firecrawlKey: "" });
    const error = await faktaModels({ analyst, chat })
      .naskah(call("naskah", L3_TOKENS))
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ModelTimeoutError);
    expect((error as ModelTimeoutError).ms).toEqual(expect.any(Number));
    // An ordinary refusal stays an ordinary error.
    fetchMock.mockImplementation(async () => {
      throw new TypeError("fetch failed");
    });
    const other = await faktaModels({ analyst, chat })
      .naskah(call("naskah", L3_TOKENS))
      .catch((e: unknown) => e);
    expect(other).not.toBeInstanceOf(ModelTimeoutError);
  });

  it("Opus: an answer stopped at max_tokens comes back cut, with the model, tokens and cost; the call carries the 285-second L3 limit", async () => {
    vi.stubEnv("NUAVE_ANTHROPIC_API_KEY", "an");
    const timeouts = vi.spyOn(AbortSignal, "timeout");
    const events: Array<[string, unknown]> = [
      [
        "message_start",
        {
          type: "message_start",
          message: {
            id: "msg_1",
            type: "message",
            role: "assistant",
            model: ANALYST_MODEL,
            content: [],
            stop_reason: null,
            stop_sequence: null,
            usage: { input_tokens: 20_000, output_tokens: 1 },
          },
        },
      ],
      [
        "content_block_start",
        {
          type: "content_block_start",
          index: 0,
          content_block: { type: "text", text: "" },
        },
      ],
      [
        "content_block_delta",
        {
          type: "content_block_delta",
          index: 0,
          delta: { type: "text_delta", text: '{"temuan": [' },
        },
      ],
      ["content_block_stop", { type: "content_block_stop", index: 0 }],
      [
        "message_delta",
        {
          type: "message_delta",
          delta: { stop_reason: "max_tokens", stop_sequence: null },
          usage: { output_tokens: 16_000 },
        },
      ],
      ["message_stop", { type: "message_stop" }],
    ];
    fetchMock.mockImplementation(
      async () =>
        new Response(
          events
            .map(([e, d]) => `event: ${e}\ndata: ${JSON.stringify(d)}\n\n`)
            .join(""),
          { headers: { "content-type": "text/event-stream" } },
        ),
    );
    const { analyst, chat } = liveClinicProviders({ firecrawlKey: "" });
    const r = await faktaModels({ analyst, chat }).penyelidik(
      call("bagian-1", L1_TOKENS.bagian),
    );
    expect(r.text).toBe('{"temuan": [');
    expect(r.cut).toBe(true);
    expect(r.meta).toEqual({
      model: ANALYST_MODEL,
      inputTokens: 20_000,
      outputTokens: 16_000,
      stop: "max_tokens",
    });
    // 20,000 input tokens at USD 4/M and 16,000 output at USD 20/M.
    expect(r.costUsd).toBeCloseTo(0.08 + 0.32, 6);
    expect(timeouts).toHaveBeenCalledWith(240_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("the fakta report half has no path to the Qwen checkers (R-11)", () => {
  const dir = join(process.cwd(), "src/lib/clinic-report");
  const read = (f: string) => readFileSync(join(dir, f), "utf8");
  /** The code without its comments (which may name the checkers). */
  const code = (f: string) =>
    read(f)
      .replace(/\/\*[^]*?\*\//g, "")
      .replace(/^\s*\/\/.*$/gm, "");

  it("its files name no checker model, checker prompt or checker module", () => {
    for (const f of [
      "fakta-report.ts",
      "fakta-lembar.ts",
      "fakta-naskah.ts",
      "fakta-rakit.ts",
      "fakta-models.ts",
      "periksa.ts",
    ]) {
      const text = code(f);
      expect(text, f).not.toMatch(
        /CHECKER_MODEL|qwen|from "\.\/checker"|checkSection|SHEET_CHECK_SYSTEM|REPORT_CHECK_SYSTEM|recipeReportStep/i,
      );
    }
  });

  it("the case step uses Qwen only for the name-form classifier (R-03)", () => {
    const text = read("fakta-case.ts");
    const uses = [...text.matchAll(/model: CHECKER_MODEL/g)];
    expect(uses).toHaveLength(1);
    const at = text.indexOf("model: CHECKER_MODEL");
    expect(text.lastIndexOf("export function modelNameClassifier", at)).toBe(
      text.lastIndexOf("export function", at),
    );
    expect(CHECKER_MODEL).not.toBe(FAKTA_MODEL.naskah);
  });
});
