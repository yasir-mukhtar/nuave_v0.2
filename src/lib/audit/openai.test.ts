import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  auditObservationSearchTool,
  auditModel,
  auditReasoningEffort,
  executeAuditPrompt,
  generateReportContent,
  extractBusinessDraft,
  extractionDraftOrManualFallback,
  EXTRACTION_NAME_VARIANTS_INSTRUCTION,
  normalizeSourceTitle,
  observationInstructionText,
  structuredOutputOrThrow,
} from "./openai";
import {
  REPORT_SYNTHESIS_PROMPT_VERSION,
  REPORT_SYNTHESIS_PROMPT_VERSION_V2,
  DEFAULT_OBSERVATION_INSTRUCTION_VERSION,
  OBSERVATION_INSTRUCTION_VERSION_LEGACY_EN,
  OBSERVATION_INSTRUCTION_VERSION_NEUTRAL_ID,
} from "./contracts";
import { OPENCODEGO_SESSION_HEADER, OPENCODEGO_USER_AGENT } from "./opencodego";
import {
  auditObservationSchema,
  extractionDraftSchema,
  SOURCE_TITLE_MAX_LENGTH,
  sourceSchema,
  type AuditPrompt,
  type BusinessBrief,
} from "./types";
import { fixtureBudget, fixtureCallTelemetry } from "./fixtures/telemetry";
import {
  goldenBrief,
  goldenObservations,
  goldenPrompts,
  goldenReportContent,
} from "./fixtures/report-golden";
import { DIRECT_TEN_REPORT_CONTENT_INSTRUCTIONS } from "./report-prompt-contract";
import { extractBusinessDraft as extractGeminiDraft } from "./gemini";
import {
  initialSmartSelection,
  prepareUnderstanding,
} from "../intake/smart-intake-contract";
import {
  DIRECT_TEN_CONTEXT_VERSION,
  type DirectTenAuditContext,
} from "./direct-ten-context-v2";
import { readingEffort, readingModel } from "./models";
import { AUDIT_CALL_LIMITS } from "./telemetry";

describe("v2 report model request", () => {
  it("sends exact confirmed context and authority instead of a filled verified brief", async () => {
    vi.stubEnv("OPENAI_API_KEY", "dummy-offline-key");
    mockResponsesParse.mockReset();
    mockResponsesParse.mockRejectedValue(
      new Error("offline stop after request capture"),
    );
    const context: DirectTenAuditContext = {
      version: DIRECT_TEN_CONTEXT_VERSION,
      identity: {
        name: "Toko Fiksi",
        source: "https://toko-fiksi.example/",
        sourceOrigin: "owner",
        aliases: [],
        origin: "owner",
      },
      focus: { value: { kind: "brand" }, origin: "nuave" },
      category: { value: "toko", origin: "website" },
      offerings: { value: ["barang fiksi"], origin: "website" },
      serviceChannels: { value: ["delivery"], origin: "website" },
      market: { value: { reach: "seluruh", areas: [] }, origin: "owner" },
      comparators: { value: { mode: "unknown" }, origin: "nuave" },
    };
    await expect(
      generateReportContent({
        brief: context,
        prompts: [],
        observations: [],
        safety_identifier: "offline-v2-report-test",
        budget: fixtureBudget,
        language: "id",
        question_method: "direct-ten",
      }),
    ).rejects.toThrow();
    expect(mockResponsesParse).toHaveBeenCalledTimes(1);
    const request = mockResponsesParse.mock.calls[0]![0] as {
      input: { content: string }[];
    };
    const user = JSON.parse(request.input[1]!.content) as Record<
      string,
      unknown
    >;
    expect(user).toHaveProperty("confirmed_context");
    expect(user).not.toHaveProperty("verified_brief");
    expect(JSON.stringify(user)).toContain("Toko Fiksi");
    expect(JSON.stringify(user)).toContain("owner");
    expect(JSON.stringify(user)).not.toContain("not specified");
    vi.unstubAllEnvs();
  });

  it("sends B1 direct-ten content guidance on initial and language-retry requests (AC-12)", async () => {
    vi.stubEnv("OPENAI_API_KEY", "dummy-offline-key");
    mockResponsesParse.mockReset();
    mockResponsesParse.mockRejectedValue(
      new Error("offline stop after request capture"),
    );
    const context: DirectTenAuditContext = {
      version: DIRECT_TEN_CONTEXT_VERSION,
      identity: {
        name: "Toko Fiksi",
        source: "https://toko-fiksi.example/",
        sourceOrigin: "owner",
        aliases: [],
        origin: "owner",
      },
      focus: { value: { kind: "brand" }, origin: "nuave" },
      category: { value: "toko", origin: "website" },
      offerings: { value: ["barang fiksi"], origin: "website" },
      serviceChannels: { value: ["delivery"], origin: "website" },
      market: { value: { reach: "seluruh", areas: [] }, origin: "owner" },
      comparators: { value: { mode: "unknown" }, origin: "nuave" },
    };
    const input = {
      brief: context,
      prompts: [],
      observations: [],
      safety_identifier: "offline-b1-report-test",
      budget: fixtureBudget,
      language: "id" as const,
      question_method: "direct-ten" as const,
    };
    const draft = goldenReportContent();
    await expect(generateReportContent(input)).rejects.toThrow();
    await expect(
      generateReportContent(input, { draft, violations: ["kalimat panjang"] }),
    ).rejects.toThrow();
    const [initial, retry] = mockResponsesParse.mock.calls.map(
      (call) => call[0] as { input: { content: string }[] },
    );
    for (const request of [initial!, retry!]) {
      const developer = request.input[0]!.content;
      for (const line of DIRECT_TEN_REPORT_CONTENT_INSTRUCTIONS)
        expect(developer).toContain(line);
      expect(developer).toContain(
        "Return no more than ten key findings and no more than ten priorities. Each priority's evidence_prompt_ids must include at least one observed gap",
      );
      expect(developer).not.toContain("no more than five priorities");
      expect(developer).toContain(
        `Use synthesis contract ${REPORT_SYNTHESIS_PROMPT_VERSION_V2}.`,
      );
    }
    expect(REPORT_SYNTHESIS_PROMPT_VERSION_V2).toBe(
      "report-synthesis-v7-context",
    );
    // Language-only retry keeps evidence, order, timing and owner invariants.
    const retryDeveloper = retry!.input[0]!.content;
    expect(retryDeveloper).toContain(
      "Keep accuracy status, assessment order and classifications, prompt IDs, evidence prompt IDs, priority timing, and owner exactly as supplied in the draft.",
    );
    const retryUser = JSON.parse(retry!.input[1]!.content) as {
      report_draft: { priorities: unknown };
    };
    expect(retryUser.report_draft.priorities).toEqual(draft.priorities);
    expect(mockResponsesParse).toHaveBeenCalledTimes(2);
    vi.unstubAllEnvs();
  });

  it("keeps historical (non-direct-ten) report instructions unchanged", async () => {
    vi.stubEnv("OPENAI_API_KEY", "dummy-offline-key");
    mockResponsesParse.mockReset();
    mockResponsesParse.mockRejectedValue(new Error("offline stop"));
    await expect(
      generateReportContent({
        brief: goldenBrief,
        prompts: goldenPrompts,
        observations: goldenObservations,
        safety_identifier: "offline-b1-historical",
        budget: fixtureBudget,
      }),
    ).rejects.toThrow();
    const developer = (
      mockResponsesParse.mock.calls[0]![0] as { input: { content: string }[] }
    ).input[0]!.content;
    expect(developer).toContain("Return no more than five priorities.");
    expect(developer).not.toContain(DIRECT_TEN_REPORT_CONTENT_INSTRUCTIONS[0]);
    expect(developer).toContain(
      `Use synthesis contract ${REPORT_SYNTHESIS_PROMPT_VERSION}.`,
    );
    vi.unstubAllEnvs();
  });
});

// Mock the OpenAI SDK so the live observation path can be exercised without a
// network call. vi.hoisted keeps the mocks reachable from the hoisted factory.
const { mockOpenAIClient, mockResponsesCreate, mockResponsesParse } =
  vi.hoisted(() => {
    const mockResponsesCreate = vi.fn();
    const mockResponsesParse = vi.fn();
    // Regular function (not an arrow) so `new OpenAI(...)` can construct it.
    const mockOpenAIClient = vi.fn(function () {
      return {
        responses: {
          create: mockResponsesCreate,
          parse: mockResponsesParse,
        },
      };
    });
    return { mockOpenAIClient, mockResponsesCreate, mockResponsesParse };
  });

vi.mock("openai", async (importOriginal) => {
  const actual = await importOriginal<typeof import("openai")>();
  return { ...actual, default: mockOpenAIClient };
});

const originalReasoningEffort = process.env.OPENAI_AUDIT_REASONING_EFFORT;
const originalAuditModel = process.env.OPENAI_AUDIT_MODEL;

afterEach(() => {
  if (originalReasoningEffort === undefined) {
    delete process.env.OPENAI_AUDIT_REASONING_EFFORT;
  } else {
    process.env.OPENAI_AUDIT_REASONING_EFFORT = originalReasoningEffort;
  }
  if (originalAuditModel === undefined) {
    delete process.env.OPENAI_AUDIT_MODEL;
  } else {
    process.env.OPENAI_AUDIT_MODEL = originalAuditModel;
  }
});

describe("audit model", () => {
  it("uses the directly priced Luna model for the private cost-capped run", () => {
    delete process.env.OPENAI_AUDIT_MODEL;
    expect(auditModel()).toBe("gpt-5.6-luna");
  });
});

describe("audit reasoning effort", () => {
  it("preserves the stage default when no override is configured", () => {
    delete process.env.OPENAI_AUDIT_REASONING_EFFORT;
    expect(auditReasoningEffort("none")).toBe("none");
    expect(auditReasoningEffort("low")).toBe("low");
    expect(auditReasoningEffort("medium")).toBe("medium");
  });

  it("uses one valid override for every stage", () => {
    process.env.OPENAI_AUDIT_REASONING_EFFORT = "max";
    expect(auditReasoningEffort("low")).toBe("max");
    expect(auditReasoningEffort("medium")).toBe("max");
  });

  it("rejects an unsupported override before making an API request", () => {
    process.env.OPENAI_AUDIT_REASONING_EFFORT = "extra-high";
    expect(() => auditReasoningEffort("low")).toThrow(
      "OPENAI_AUDIT_REASONING_EFFORT must be one of",
    );
  });
});

describe("audit observation web search", () => {
  it("does not inject an unverified provider location", () => {
    expect(auditObservationSearchTool()).toEqual({
      type: "web_search",
      search_context_size: "medium",
    });
  });
});

describe("website extraction fallback", () => {
  const input = {
    website_url: "https://example.com",
    brand_name: "Founder supplied brand",
    market_context: "Founder supplied market",
    category: "Founder supplied category",
  };

  it("opens a manual brief when a completed response has no parsed output", () => {
    const draft = extractionDraftOrManualFallback(input, {
      status: "completed",
      incomplete_details: null,
      output: [],
      output_parsed: null,
    });

    expect(draft).toMatchObject({
      brand_name: input.brand_name,
      market_context: input.market_context,
      category: input.category,
      official_sources: [input.website_url],
      evidence: [],
    });
    expect(draft.verified_offerings).toEqual([]);
    expect(draft.warnings.join(" ")).toContain(
      "completed without a usable structured draft",
    );
    expect(draft.warnings.join(" ")).toContain(
      "No extracted business facts were retained",
    );
    expect(extractionDraftSchema.parse(draft)).toEqual(draft);
  });

  it("explains an output-limit completion without retrying or retaining partial content", () => {
    const draft = extractionDraftOrManualFallback(input, {
      status: "incomplete",
      incomplete_details: { reason: "max_output_tokens" },
      output: [],
      output_parsed: null,
    });

    expect(draft.warnings[0]).toContain("reached its output limit");
    expect(draft.evidence).toEqual([]);
    expect(draft.entity_scope).toBe("");
    expect(draft.target_customer).toBe("");
  });

  it("returns a valid parsed draft unchanged", () => {
    const parsed = extractionDraftOrManualFallback(input, {
      status: "completed",
      incomplete_details: null,
      output: [],
      output_parsed: {
        brand_name: "Extracted brand",
        entity_scope: "Extracted entity",
        brand_type: "Extracted type",
        category: "Extracted category",
        market_context: "Extracted market",
        service_channels: ["delivery"],
        market_reach: "sekitar",
        market_areas: ["Jakarta Selatan"],
        published_locations: [
          {
            name: "Gerai Fiksi",
            address: "Jl. Fiksi 1, Jakarta Selatan",
            source_url: "https://klinikgigisehat.example/lokasi",
          },
        ],
        category_suggestions: ["kategori fiksi"],
        offering_category_suggestions: [
          { offering: "Extracted offer", category: "kategori penawaran" },
        ],
        target_customer: "Extracted customer",
        official_sources: [input.website_url],
        verified_offerings: ["Extracted offer"],
        verified_customer_needs: [],
        verified_decision_criteria: [],
        brand_name_variants: [],
        priority_offering: "",
        conversion_action: "",
        customer_supplied_facts: [],
        known_accuracy_questions: [],
        usp: "",
        regulated_category_notes: "",
        evidence: [],
        warnings: [],
      },
    });

    expect(parsed.brand_name).toBe("Extracted brand");
    expect(parsed.verified_offerings).toEqual(["Extracted offer"]);
    // Spec 013 J3: a parsed draft's new fields pass through untouched.
    expect(parsed.published_locations).toHaveLength(1);
    expect(parsed.offering_category_suggestions).toEqual([
      { offering: "Extracted offer", category: "kategori penawaran" },
    ]);
    expect(parsed.warnings).toEqual([]);
  });
});

describe("live website extraction", () => {
  const input = {
    website_url: "https://klinikgigisehat.example",
    brand_name: "Klinik Gigi Sehat",
    market_context: "Depok, Jawa Barat",
    category: "klinik gigi",
    safety_identifier: "fixture-user-123",
    budget: fixtureBudget,
  };

  function extractionResponse(
    overrides: Record<string, unknown> = {},
  ): Record<string, unknown> {
    return {
      model: "gpt-5.6-luna",
      id: "resp_extract",
      status: "completed",
      service_tier: "default",
      incomplete_details: null,
      output: [],
      output_parsed: null,
      usage: {
        input_tokens: 900,
        input_tokens_details: { cached_tokens: 0, cache_write_tokens: 0 },
        output_tokens: 1_200,
        output_tokens_details: { reasoning_tokens: 200 },
        total_tokens: 2_100,
      },
      ...overrides,
    };
  }

  const parsedDraft = {
    brand_name: "Klinik Gigi Sehat",
    entity_scope: "Klinik Gigi Sehat di Depok",
    brand_type: "klinik gigi",
    category: "klinik gigi",
    market_context: "Depok, Jawa Barat",
    target_customer: "Keluarga di Depok",
    official_sources: ["https://klinikgigisehat.example"],
    verified_offerings: ["Perawatan gigi umum"],
    verified_customer_needs: [],
    verified_decision_criteria: [],
    brand_name_variants: [],
    priority_offering: "",
    conversion_action: "",
    customer_supplied_facts: [],
    known_accuracy_questions: [],
    usp: "",
    regulated_category_notes: "",
    evidence: [],
    warnings: [],
  };

  beforeEach(() => {
    vi.stubEnv("OPENAI_API_KEY", "test-dummy-key");
    delete process.env.OPENAI_AUDIT_MODEL;
    delete process.env.OPENAI_BASE_URL;
    mockResponsesParse.mockReset();
    mockOpenAIClient.mockClear();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("with pages read, the model reads them and does not search the web", async () => {
    mockResponsesParse.mockResolvedValue(
      extractionResponse({ output_parsed: parsedDraft }),
    );
    await extractBusinessDraft({
      ...input,
      pages_read: [
        {
          url: "https://klinikgigisehat.example/",
          title: "Klinik Gigi Sehat",
          text: "Layanan: tambal gigi, behel.",
        },
      ],
    });
    const request = mockResponsesParse.mock.calls[0]![0];
    expect(request.tools).toBeUndefined();
    expect(request.tool_choice).toBeUndefined();
    expect(request.max_tool_calls).toBeUndefined();
    const developer = request.input[0].content as string;
    expect(developer).not.toContain("Web search remains restricted");
    expect(developer).toContain(
      "pages_read holds pages of the official website",
    );
    expect(developer).toContain("Tulis semua teks penjelasan");
    expect(JSON.parse(request.input[1].content).pages_read).toEqual([
      {
        url: "https://klinikgigisehat.example/",
        title: "Klinik Gigi Sehat",
        text: "Layanan: tambal gigi, behel.",
      },
    ]);
  });

  it("Spec 026 A-03 (AC-A3): tells both reading paths, once, which names brand_name_variants may hold", async () => {
    mockResponsesParse.mockResolvedValue(
      extractionResponse({ output_parsed: parsedDraft }),
    );
    await extractBusinessDraft(input);
    await extractBusinessDraft({
      ...input,
      pages_read: [
        {
          url: "https://klinikgigisehat.example/",
          title: "Klinik Gigi Sehat",
          text: "Layanan: tambal gigi.",
        },
      ],
    });
    const developers = mockResponsesParse.mock.calls.map(
      ([request]) => request.input[0].content as string,
    );
    // Web search on the official domain, then pages read: the live paths.
    expect(developers).toHaveLength(2);
    for (const developer of developers) {
      const lines = developer.split("\n");
      expect(
        lines.filter((line) => line === EXTRACTION_NAME_VARIANTS_INSTRUCTION),
      ).toHaveLength(1);
    }
    // The instruction itself (A-03): the business's own names, never others.
    for (const part of [
      "brand_name_variants holds only the names this business uses for itself on its own pages",
      "a short name, an older name, or a sub-brand its branches trade under",
      "Never another business's name",
      "never the name of a service",
      "never a search phrase",
    ])
      expect(EXTRACTION_NAME_VARIANTS_INSTRUCTION).toContain(part);
    // The call, its model and its limits are unchanged.
    expect(mockResponsesParse.mock.calls[0]![0]).toMatchObject({
      model: readingModel(),
      reasoning: { effort: readingEffort() },
      max_output_tokens: AUDIT_CALL_LIMITS.extract.max_output_tokens,
      max_tool_calls: AUDIT_CALL_LIMITS.extract.max_tool_calls,
    });
  });

  it("sends the OpenCode Go session header when the endpoint is OpenCode Go", async () => {
    // OpenCode Go rejects requests without `x-opencode-session` (observed
    // live 2026-09-12: HTTP 400 MissingSessionID). The protected path points
    // OPENAI_BASE_URL at the OpenCode Go endpoint.
    vi.stubEnv("OPENAI_BASE_URL", "https://opencode.ai/zen/go/v1");
    mockResponsesParse.mockResolvedValue(
      extractionResponse({ output_parsed: parsedDraft }),
    );

    await extractBusinessDraft(input);

    const ctorArgs = (
      mockOpenAIClient.mock.calls.at(-1) as
        [{ defaultHeaders?: Record<string, string> }] | undefined
    )?.[0];
    expect(ctorArgs?.defaultHeaders?.[OPENCODEGO_SESSION_HEADER]).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    );
    expect(ctorArgs?.defaultHeaders?.["User-Agent"]).toBe(
      OPENCODEGO_USER_AGENT,
    );
  });

  it("sends no OpenCode Go session header to other endpoints", async () => {
    vi.stubEnv("OPENAI_BASE_URL", "https://api.openai.com/v1");
    mockResponsesParse.mockResolvedValue(
      extractionResponse({ output_parsed: parsedDraft }),
    );

    await extractBusinessDraft(input);

    const ctorArgs = (
      mockOpenAIClient.mock.calls.at(-1) as
        [{ defaultHeaders?: Record<string, string> }] | undefined
    )?.[0];
    expect(ctorArgs?.defaultHeaders).toBeUndefined();
  });

  it("bounds the drafted lists so a rich website cannot overrun the allowance", async () => {
    mockResponsesParse.mockResolvedValue(
      extractionResponse({ output_parsed: parsedDraft }),
    );

    await extractBusinessDraft(input);

    const request = mockResponsesParse.mock.calls[0][0];
    expect(request.max_output_tokens).toBe(16_000);
    expect(request.input[0].content).toContain(
      "Return at most eight items in any list, except published_locations: at most twenty.",
    );
    expect(request.input[0].content).toContain(
      "Return at most twelve evidence records",
    );
    expect(request.input[0].content).not.toContain("previous attempt");
  });

  it("carries an unverified identity into extraction without treating it as confirmed", async () => {
    mockResponsesParse.mockResolvedValue(
      extractionResponse({ output_parsed: parsedDraft }),
    );

    await extractBusinessDraft({ ...input, identity_unverified: true });

    const request = mockResponsesParse.mock.calls[0][0];
    expect(request.input[0].content).toContain(
      "The supplied brand name is unverified.",
    );
    expect(JSON.parse(request.input[1].content)).toMatchObject({
      supplied_brand_name_unverified: true,
    });
  });

  it("reads with step 3's own model and effort, whatever the other calls use", async () => {
    vi.stubEnv("OPENAI_AUDIT_REASONING_EFFORT", "low");
    vi.stubEnv("OPENAI_AUDIT_MODEL", "gpt-5.6-luna");
    vi.stubEnv("NUAVE_READING_MODEL", "gpt-6-luna");
    vi.stubEnv("NUAVE_READING_EFFORT", "high");
    mockResponsesParse.mockResolvedValue(
      extractionResponse({
        model: "gpt-6-luna",
        output_parsed: extractionDraftSchema.parse(parsedDraft),
      }),
    );
    const result = await extractBusinessDraft(input);
    expect(mockResponsesParse.mock.calls[0][0]).toMatchObject({
      model: "gpt-6-luna",
      reasoning: { effort: "high" },
    });
    expect(result.telemetry[0]).toMatchObject({
      requested_model: "gpt-6-luna",
      returned_model: "gpt-6-luna",
    });
  });

  it("sends the approved location rules to both extraction adapters with their existing settings", async () => {
    const draft = extractionDraftSchema.parse(parsedDraft);
    mockResponsesParse.mockResolvedValue(
      extractionResponse({ output_parsed: draft }),
    );
    await extractBusinessDraft(input);
    const request = mockResponsesParse.mock.calls[0][0];
    // Step 3 reads at medium effort (founder decision 2026-10-28).
    expect(request).toMatchObject({
      model: "gpt-5.6-luna",
      reasoning: { effort: "medium" },
      store: false,
      service_tier: "default",
      max_output_tokens: 16000,
      max_tool_calls: 1,
      tools: [
        {
          type: "web_search",
          filters: { allowed_domains: ["klinikgigisehat.example"] },
          search_context_size: "medium",
        },
      ],
      tool_choice: "required",
      include: ["web_search_call.action.sources"],
      text: { verbosity: "low" },
    });
    const instruction: string = request.input[0].content;
    for (const rule of [
      "Gunakan bukti halaman awal terlebih dahulu",
      "paling banyak satu halaman relevan pada host kanonis",
      "jangan menebak path",
      "Jangan gabungkan daftar parsial",
      "jaringan operasional domestik yang tersebar secara geografis",
      "Kehadiran nasional tidak berarti pengiriman ke setiap alamat",
      "kehadiran saat ini di Indonesia dan luar negeri",
      "Jangan memilih delapan kota pertama atau terbesar",
      "pertahankan jangkauan yang didukung dan kosongkan market_areas",
      "Pemesanan online saja bukan penggunaan layanan secara online",
    ])
      expect(instruction).toContain(rule);

    vi.stubEnv("GEMINI_API_KEY", "dummy-offline-key");
    const fetchMock = vi.fn<typeof fetch>(async () =>
      Response.json({
        candidates: [{ content: { parts: [{ text: JSON.stringify(draft) }] } }],
        modelVersion: "dummy-model",
        responseId: "fictional-parity",
      }),
    );
    vi.stubGlobal("fetch", fetchMock);
    try {
      await extractGeminiDraft(input);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      const body = JSON.parse(String(fetchMock.mock.calls[0][1]!.body));
      const geminiInstruction: string = body.systemInstruction.parts[0].text;
      // Compare the actual bounded geographic instruction block, not the
      // adapters' intentionally different competitor or transport contracts.
      const geography = instruction.slice(
        instruction.indexOf("Gunakan bukti halaman awal terlebih dahulu"),
        instruction.indexOf("Leave unsupported scalar fields empty"),
      );
      expect(geography.length).toBeGreaterThan(500);
      expect(geminiInstruction).toContain(geography.trimEnd());
      expect(body.tools).toEqual([{ googleSearch: {} }]);
      expect(body.generationConfig).toMatchObject({
        temperature: 0.2,
        maxOutputTokens: 4096,
        responseMimeType: "application/json",
      });
      expect(JSON.parse(body.contents[0].parts[0].text)).toEqual({
        official_website: input.website_url,
        supplied_brand_name: input.brand_name,
        supplied_market_context: input.market_context,
        supplied_category: input.category,
      });
    } finally {
      vi.unstubAllGlobals();
    }
    expect(mockResponsesParse).toHaveBeenCalledTimes(1);
  });

  it("exempts six supported regional areas from retry shortening and retains every area", async () => {
    const areas = [
      "Cimahi",
      "Bandung",
      "Sumedang",
      "Garut",
      "Tasikmalaya",
      "Cianjur",
    ];
    const regional = extractionDraftSchema.parse({
      ...parsedDraft,
      market_reach: "beberapa",
      market_areas: areas,
      target_customer: "",
    });
    mockResponsesParse
      .mockResolvedValueOnce(
        extractionResponse({
          status: "incomplete",
          incomplete_details: { reason: "max_output_tokens" },
        }),
      )
      .mockResolvedValueOnce(extractionResponse({ output_parsed: regional }));
    const result = await extractBusinessDraft(input);
    expect(mockResponsesParse).toHaveBeenCalledTimes(2);
    const [initial, retry] = mockResponsesParse.mock.calls.map(
      ([request]) => request,
    );
    const extra = retry.input[0].content.slice(
      initial.input[0].content.indexOf("The values are suggestions"),
    );
    expect(extra).toContain("except market_areas");
    expect(extra).toContain("up to eight supported geographic areas");
    expect(retry.input[1]).toEqual(initial.input[1]);
    expect({ ...retry, input: initial.input }).toEqual(initial);
    const prepared = prepareUnderstanding({
      typedName: input.brand_name,
      discoveredName: null,
      canonicalSource: input.website_url,
      draft: result.draft,
    });
    expect(initialSmartSelection(prepared).marketAreas).toEqual(areas);
    expect(result.draft.target_customer).toBe("");
    expect(result.telemetry.map((call) => call.attempt)).toEqual([1, 2]);
  });

  it("preserves service category and offerings through preparation when channels and reach are unsupported", async () => {
    const serviceDraft = extractionDraftSchema.parse({
      ...parsedDraft,
      brand_name: "Studio Layanan Fiksi",
      entity_scope: "",
      brand_type: "",
      category: "jasa pengembangan perangkat lunak",
      market_context: "",
      service_channels: [],
      market_reach: "",
      market_areas: [],
      target_customer: "",
      official_sources: ["https://studio-layanan.example/"],
      verified_offerings: ["Pembuatan aplikasi", "Integrasi sistem"],
    });
    mockResponsesParse.mockResolvedValue(
      extractionResponse({ output_parsed: serviceDraft }),
    );

    const result = await extractBusinessDraft({
      ...input,
      website_url: "https://studio-layanan.example/",
      brand_name: "Studio Layanan Fiksi",
      category: "",
      market_context: "",
      identity_unverified: true,
    });
    const prepared = prepareUnderstanding({
      typedName: "Studio Layanan Fiksi",
      discoveredName: "Studio Layanan Fiksi",
      canonicalSource: "https://studio-layanan.example/",
      draft: result.draft,
    });
    const selection = initialSmartSelection(prepared);

    expect(mockResponsesParse).toHaveBeenCalledTimes(1);
    expect(result.draft).toEqual(serviceDraft);
    expect(prepared.category).toEqual({
      proposed: "jasa pengembangan perangkat lunak",
      origin: "website",
    });
    expect(selection.category).toBe(serviceDraft.category);
    expect(selection.offerings).toEqual(serviceDraft.verified_offerings);
    expect(selection.serviceChannels).toEqual([]);
    expect(selection.marketReach).toBe("");
    expect(selection.marketAreas).toEqual([]);
    expect(selection.origins.category).toBe("website");
    expect(selection.origins.offerings).toBe("website");
  });

  it("keeps a valid empty extraction and its paid attempt without inventing facts or retrying", async () => {
    const emptyDraft = extractionDraftSchema.parse({
      ...parsedDraft,
      brand_name: "",
      entity_scope: "",
      brand_type: "",
      category: "",
      market_context: "",
      service_channels: [],
      market_reach: "",
      market_areas: [],
      target_customer: "",
      official_sources: ["https://studio-layanan.example/"],
      verified_offerings: [],
      customer_supplied_facts: ["Nama dari pemilik", "URL dari pemilik"],
      known_accuracy_questions: [
        "Kategori belum diketahui",
        "Layanan belum diketahui",
      ],
      warnings: ["Fakta bisnis belum diperoleh dari sumber resmi."],
    });
    mockResponsesParse.mockResolvedValue(
      extractionResponse({ output_parsed: emptyDraft }),
    );

    const result = await extractBusinessDraft({
      ...input,
      website_url: "https://studio-layanan.example/",
      brand_name: "Studio Layanan Fiksi",
      category: "",
      market_context: "",
      identity_unverified: true,
    });
    const prepared = prepareUnderstanding({
      typedName: "Studio Layanan Fiksi",
      discoveredName: "Studio Layanan Fiksi",
      canonicalSource: "https://studio-layanan.example/",
      draft: result.draft,
    });
    const selection = initialSmartSelection(prepared);

    expect(mockResponsesParse).toHaveBeenCalledTimes(1);
    expect(result.draft).toEqual(emptyDraft);
    expect(result.telemetry).toHaveLength(1);
    expect(result.telemetry[0]).toMatchObject({
      stage: "extract",
      attempt: 1,
      status: "completed",
      cost_basis: "provider_usage",
    });
    expect(result.telemetry[0]!.accounted_cost_usd).toBeGreaterThan(0);
    expect(prepared.category.proposed).toBeNull();
    expect(selection.category).toBe("");
    expect(selection.offerings).toEqual([]);
    expect(selection.serviceChannels).toEqual([]);
    expect(selection.marketReach).toBe("");
    expect(prepared.sourceLinks).toEqual([]);
  });

  it("retries once with a stricter brevity instruction after an output-limit truncation", async () => {
    // `docs/journey/03-business-facts.md`: an empty structured output is retried
    // once within the preparation allowance before manual entry.
    mockResponsesParse
      .mockResolvedValueOnce(
        extractionResponse({
          status: "incomplete",
          incomplete_details: { reason: "max_output_tokens" },
        }),
      )
      .mockResolvedValueOnce(
        extractionResponse({
          id: "resp_extract_retry",
          output_parsed: parsedDraft,
        }),
      );

    const result = await extractBusinessDraft(input);

    expect(mockResponsesParse).toHaveBeenCalledTimes(2);
    expect(mockResponsesParse.mock.calls[1][0].input[0].content).toContain(
      "The previous attempt ran past its output limit.",
    );
    expect(result.draft.warnings).toEqual([]);
    expect(result.draft.entity_scope).toBe("Klinik Gigi Sehat di Depok");
    expect(result.response_id).toBe("resp_extract_retry");
    expect(result.telemetry).toHaveLength(2);
    expect(result.telemetry.map((call) => call.attempt)).toEqual([1, 2]);
  });

  it("opens the manual brief when the single retry also returns nothing usable", async () => {
    mockResponsesParse.mockResolvedValue(
      extractionResponse({
        status: "incomplete",
        incomplete_details: { reason: "max_output_tokens" },
      }),
    );

    const result = await extractBusinessDraft(input);

    expect(mockResponsesParse).toHaveBeenCalledTimes(2);
    expect(result.draft.warnings[0]).toContain("reached its output limit");
    expect(result.draft.warnings[1]).toContain("retried the automatic");
    expect(result.draft.warnings[2]).toContain(
      "No extracted business facts were retained",
    );
    expect(extractionDraftSchema.parse(result.draft)).toEqual(result.draft);
  });

  it("keeps the first attempt's diagnosis when the retry itself fails", async () => {
    mockResponsesParse
      .mockResolvedValueOnce(extractionResponse())
      .mockRejectedValueOnce(new Error("simulated provider timeout"));

    const result = await extractBusinessDraft(input);

    expect(result.draft.warnings[0]).toContain(
      "completed without a usable structured draft",
    );
    expect(result.telemetry).toHaveLength(2);
    expect(result.telemetry[1].status).toBe("failed");
    expect(result.telemetry[1].failure_reason).toBe(
      "simulated provider timeout",
    );
  });

  it("does not retry a first attempt that failed outright", async () => {
    mockResponsesParse.mockRejectedValue(new Error("simulated provider 500"));

    await expect(extractBusinessDraft(input)).rejects.toThrow(
      "simulated provider 500",
    );
    expect(mockResponsesParse).toHaveBeenCalledTimes(1);
  });

  it("falls back to the manual brief instead of retrying past the cost ceiling", async () => {
    // The first attempt fits the remaining headroom; its own recorded spend
    // then leaves too little for the ~USD 0.41 a second extract call reserves.
    mockResponsesParse.mockResolvedValue(
      extractionResponse({
        usage: {
          input_tokens: 300_000,
          input_tokens_details: { cached_tokens: 0, cache_write_tokens: 0 },
          output_tokens: 16_000,
          output_tokens_details: { reasoning_tokens: 2_000 },
          total_tokens: 316_000,
        },
      }),
    );

    const result = await extractBusinessDraft({
      ...input,
      budget: {
        ...fixtureBudget,
        calls: [fixtureCallTelemetry({ accounted_cost_usd: 4.45 })],
      },
    });

    expect(mockResponsesParse).toHaveBeenCalledTimes(1);
    expect(result.draft.warnings.join(" ")).not.toContain(
      "retried the automatic",
    );
    expect(result.telemetry).toHaveLength(1);
  });
});

describe("structured output failures", () => {
  it("explains the provider completion state without retaining its content", () => {
    expect(() =>
      structuredOutputOrThrow(null, "Report generation", {
        status: "incomplete",
        incomplete_details: { reason: "max_output_tokens" },
        output: [],
      }),
    ).toThrow(
      "Report generation did not return usable structured data. Provider status: incomplete; incomplete reason: max_output_tokens; no output text was returned.",
    );
  });

  it("returns a parsed value unchanged", () => {
    expect(
      structuredOutputOrThrow({ ok: true }, "Report generation", {
        status: "completed",
        incomplete_details: null,
        output: [],
      }),
    ).toEqual({ ok: true });
  });
});

describe("audit source titles", () => {
  it("preserves a provider title that fits the observation contract", () => {
    expect(
      normalizeSourceTitle("  Example source title  ", "https://example.com"),
    ).toBe("Example source title");
  });

  it("shortens an overlong provider title without changing its URL", () => {
    const url = "https://example.com/source";
    const title = "Source title ".repeat(40);
    const normalized = { url, title: normalizeSourceTitle(title, url) };

    expect(normalized.title.length).toBeLessThanOrEqual(
      SOURCE_TITLE_MAX_LENGTH,
    );
    expect(normalized.title.endsWith("…")).toBe(true);
    expect(normalized.url).toBe(url);
    expect(sourceSchema.parse(normalized)).toEqual(normalized);
  });

  it("uses a contract-safe display title when a long URL has no title", () => {
    const url = `https://example.com/?query=${"a".repeat(400)}`;
    const normalized = { url, title: normalizeSourceTitle(undefined, url) };

    expect(normalized.title.length).toBeLessThanOrEqual(
      SOURCE_TITLE_MAX_LENGTH,
    );
    expect(sourceSchema.parse(normalized).url).toBe(url);
  });
});

describe("versioned neutral observation instruction (Spec 003 R-14)", () => {
  const brief: BusinessBrief = {
    brand_name: "Klinik Gigi Sehat",
    entity_scope: "Klinik Gigi Sehat di Depok",
    brand_type: "klinik gigi",
    category: "klinik gigi",
    market_context: "Depok, Jawa Barat",
    target_customer: "RAHASIA-TARGET-PELANGGAN",
    official_sources: ["https://klinikgigisehat.example"],
    verified_offerings: ["RAHASIA-LAYANAN-UNGULAN"],
    verified_customer_needs: [],
    verified_decision_criteria: [],
    verified_competitor: {
      name: "Klinik Gigi Lain",
      scope: "Depok",
      source_url: "https://klinikgigilain.example",
    },
    brand_name_variants: [],
    priority_offering: "",
    conversion_action: "",
    customer_supplied_facts: [],
    known_accuracy_questions: [],
    usp: "",
    regulated_category_notes: "",
    language: "en-US",
    agency_name: "",
    agency_logo_data_url: "",
  };

  const prompt: AuditPrompt = {
    prompt_id: "NUAVE-BRAND-VALIDATION-01",
    category: "validation",
    role: "Verify an important public fact",
    branded: true,
    question: "Apakah Klinik Gigi Sehat buka pada akhir pekan di Depok?",
    rationale: "Validasi fakta publik yang penting.",
    inputs_used: ["brand_name"],
    review_status: "needs_human_review",
  };

  beforeEach(() => {
    vi.stubEnv("OPENAI_API_KEY", "test-dummy-key");
    delete process.env.OPENAI_AUDIT_MODEL;
    mockResponsesCreate.mockReset();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("defaults the live observation path to the neutral Indonesian instruction", () => {
    expect(DEFAULT_OBSERVATION_INSTRUCTION_VERSION).toBe(
      OBSERVATION_INSTRUCTION_VERSION_NEUTRAL_ID,
    );
    const text = observationInstructionText(
      DEFAULT_OBSERVATION_INSTRUCTION_VERSION,
    );
    expect(text).toContain(
      "Jawab pertanyaan pengguna secara alami dalam Bahasa Indonesia.",
    );
    expect(text).toContain("Gunakan pencarian web.");
    expect(text).toContain(
      "Jangan membahas Nuave, audit, skor, metodologi, atau cara pertanyaan dibuat.",
    );
    expect(text).toContain("Jangan mengutamakan bisnis tertentu.");
    expect(text).toContain(
      "Jika informasi publik tidak lengkap atau berbeda, jelaskan ketidakpastiannya.",
    );
    expect(text).not.toContain(
      "Answer the user's question naturally in English",
    );
  });

  it("keeps the legacy English instruction available under its own version", () => {
    const legacy = observationInstructionText(
      OBSERVATION_INSTRUCTION_VERSION_LEGACY_EN,
    );
    expect(legacy).toContain(
      "Answer the user's question naturally in English as a standalone customer query.",
    );
    expect(legacy).not.toContain("Bahasa Indonesia");
  });

  it("sends only the Indonesian instruction and the exact locked question on the live path", async () => {
    mockResponsesCreate.mockResolvedValue({
      output_text:
        "Klinik Gigi Sehat di Depok buka pada akhir pekan mulai pukul 09.00.",
      model: "gpt-5.6-luna",
      id: "resp_live_instruction_test",
      created_at: 1_752_000_000,
      output: [
        {
          type: "web_search_call",
          id: "ws_call_1",
          action: {
            type: "search",
            sources: [
              {
                type: "url",
                url: "https://klinikgigisehat.example/jadwal",
                title: "Klinik Gigi Sehat — Jadwal",
              },
            ],
          },
        },
        {
          type: "message",
          role: "assistant",
          content: [
            {
              type: "output_text",
              text: "Klinik Gigi Sehat di Depok buka pada akhir pekan mulai pukul 09.00.",
              annotations: [],
            },
          ],
        },
      ],
      status: "completed",
      service_tier: "default",
      usage: {
        input_tokens: 120,
        input_tokens_details: { cached_tokens: 0, cache_write_tokens: 0 },
        output_tokens: 40,
        output_tokens_details: { reasoning_tokens: 0 },
        total_tokens: 160,
      },
    });

    const observation = await executeAuditPrompt({
      prompt,
      brief,
      safety_identifier: "fixture-user-123",
      budget: fixtureBudget,
    });

    expect(mockResponsesCreate).toHaveBeenCalledTimes(1);
    const request = mockResponsesCreate.mock.calls[0][0];
    expect(request.input).toHaveLength(2);
    expect(request.input[0]).toEqual({
      role: "developer",
      content: observationInstructionText(
        DEFAULT_OBSERVATION_INSTRUCTION_VERSION,
      ),
    });
    expect(request.input[1]).toEqual({
      role: "user",
      content: prompt.question,
    });
    // No business brief and no secret context reach the provider (R-15).
    const serialized = JSON.stringify(request);
    expect(serialized).not.toContain("RAHASIA-TARGET-PELANGGAN");
    expect(serialized).not.toContain("RAHASIA-LAYANAN-UNGULAN");
    expect(serialized).not.toContain("verified_offerings");

    expect(observation.run_status).toBe("completed");
    expect(observation.instruction_version).toBe(
      OBSERVATION_INSTRUCTION_VERSION_NEUTRAL_ID,
    );
    expect(auditObservationSchema.safeParse(observation).success).toBe(true);
  });

  it("records the instruction version on a failed live attempt too", async () => {
    mockResponsesCreate.mockRejectedValue(
      new Error("simulated provider timeout"),
    );

    const observation = await executeAuditPrompt({
      prompt,
      brief,
      safety_identifier: "fixture-user-123",
      budget: fixtureBudget,
    });

    expect(observation.run_status).toBe("failed");
    expect(observation.instruction_version).toBe(
      OBSERVATION_INSTRUCTION_VERSION_NEUTRAL_ID,
    );
    expect(auditObservationSchema.safeParse(observation).success).toBe(true);
  });

  it("treats a completed response without executed web search as a retryable technical failure", async () => {
    // Spec 003 R-16/R-18: web search is required for every observation. A
    // response that never executed the search tool is NOT an evaluable
    // non-appearance — it is a technical failure the 1+2 retry policy reruns.
    mockResponsesCreate.mockResolvedValue({
      output_text: "Klinik Gigi Sehat buka di Depok pada akhir pekan.",
      model: "gpt-5.6-luna",
      id: "resp_no_search",
      created_at: 1_752_000_000,
      output: [
        {
          type: "message",
          role: "assistant",
          content: [
            {
              type: "output_text",
              text: "Klinik Gigi Sehat buka di Depok pada akhir pekan.",
              annotations: [],
            },
          ],
        },
      ],
      status: "completed",
      service_tier: "default",
      usage: {
        input_tokens: 120,
        input_tokens_details: { cached_tokens: 0, cache_write_tokens: 0 },
        output_tokens: 40,
        output_tokens_details: { reasoning_tokens: 0 },
        total_tokens: 160,
      },
    });

    const observation = await executeAuditPrompt({
      prompt,
      brief,
      safety_identifier: "fixture-user-123",
      budget: fixtureBudget,
    });

    expect(observation.run_status).toBe("failed");
    expect(observation.failure_reason).toContain("web search did not execute");
    expect(observation.sources).toEqual([]);
    expect(auditObservationSchema.safeParse(observation).success).toBe(true);
  });
});
