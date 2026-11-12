import { describe, expect, it } from "vitest";
import {
  canonicalLockedDirectTenPack,
  DIRECT_TEN_PROMPT_IDS,
} from "./locked-question-pack";
import { generateSyntheticLocalReport } from "./local-direct-ten-audit";
import {
  createValidatedAuditReport,
  type ReportGenerator,
} from "./report-pipeline";
import {
  SYNTHETIC_LOCAL_FIXTURE_SYSTEM,
  type AuditCallTelemetry,
  type AuditObservation,
  type AuditPrompt,
  type BusinessBrief,
} from "./types";

// Spec 025 Part A on the report pipeline: the new fields' checks feed the
// one revision, and past it code drops what still fails (A-04, A-07) and
// turns a playbook item outside 1 to 9 into "no item" (A-09 as amended,
// founder 2026-11-08). Offline: the writer is the labelled synthetic one.

function brief(): BusinessBrief {
  return {
    brand_name: "Klinik Fiksi",
    entity_scope: "Depok",
    brand_type: "klinik kecantikan",
    category: "klinik kecantikan",
    market_context: "Depok",
    target_customer: "pasien",
    official_sources: ["https://fiksi.example/"],
    verified_offerings: ["facial"],
    verified_customer_needs: ["perawatan jerawat"],
    verified_decision_criteria: ["lokasi"],
    verified_competitor: { name: "", scope: "", source_url: "" },
    similar_businesses: [],
    brand_name_variants: [],
    priority_offering: "facial",
    conversion_action: "datang ke klinik",
    customer_supplied_facts: [],
    known_accuracy_questions: [],
    usp: "",
    regulated_category_notes: "",
    language: "en-US",
    agency_name: "",
    agency_logo_data_url: "",
  };
}

function prompts(): AuditPrompt[] {
  return canonicalLockedDirectTenPack(
    DIRECT_TEN_PROMPT_IDS.map((prompt_id, index) => ({
      prompt_id,
      question: `Klinik jerawat di Depok untuk kebutuhan ${index + 1}?`,
      review_status: "needs_human_review" as const,
    })),
    brief(),
  ).prompts;
}

function call(promptId: string): AuditCallTelemetry {
  const at = "2026-11-08T00:00:00.000Z";
  return {
    stage: "observation",
    attempt: 1,
    status: "completed",
    started_at: at,
    completed_at: at,
    latency_ms: 0,
    requested_model: SYNTHETIC_LOCAL_FIXTURE_SYSTEM,
    returned_model: SYNTHETIC_LOCAL_FIXTURE_SYSTEM,
    response_id: `synthetic-local-${promptId}`,
    service_tier: "none",
    usage: {
      input_tokens: 0,
      cached_input_tokens: 0,
      cache_write_input_tokens: 0,
      output_tokens: 0,
      reasoning_output_tokens: 0,
      total_tokens: 0,
    },
    web_search_calls: 0,
    accounted_cost_usd: 0,
    cost_basis: "provider_usage",
    pricing_version: SYNTHETIC_LOCAL_FIXTURE_SYSTEM,
    failure_reason: "",
    provider_status: "synthetic",
    incomplete_reason: "",
    output_text_present: true,
    refusal_present: false,
  };
}

function observation(prompt: AuditPrompt): AuditObservation {
  return {
    prompt_id: prompt.prompt_id,
    category: prompt.category,
    branded: prompt.branded,
    question: prompt.question,
    system: SYNTHETIC_LOCAL_FIXTURE_SYSTEM,
    requested_model: SYNTHETIC_LOCAL_FIXTURE_SYSTEM,
    returned_model: SYNTHETIC_LOCAL_FIXTURE_SYSTEM,
    response_id: `synthetic-local-${prompt.prompt_id}`,
    observed_at: "2026-11-08T00:00:00.000Z",
    raw_answer: "[SINTETIS] Klinik Satu dan Klinik Dua menangani jerawat.",
    sources: [],
    run_status: "completed",
    failure_reason: "",
    telemetry: [call(prompt.prompt_id)],
  };
}

function input() {
  const locked = prompts();
  const observations = locked.map(observation);
  const ids = locked.map((p) => p.prompt_id);
  return {
    brief: brief(),
    prompts: locked,
    observations,
    safety_identifier: "test-safety",
    budget: { limit_usd: 5 as const, carryover_cost_usd: 0, calls: [] },
    language: "id" as const,
    question_method: "direct-ten" as const,
    allow_synthetic_evidence: true,
    two_source: true,
    two_source_facts: {
      subject: "klinik" as const,
      names: ["Klinik Fiksi"],
      counts: {
        chatgpt: { completed: 10, named: 0 },
        google: { completed: 10, summaries: 0, named: 0 },
      },
      google: ids.map((prompt_id) => ({
        prompt_id,
        outcome: "not_shown" as const,
        business_named: null,
        cited_domains: [],
      })),
      writer: {
        questions: ids.map((prompt_id, i) => ({
          prompt_id,
          ordinal: i + 1,
          topic: "jerawat",
          volume: null,
          named: { chatgpt: "absent" as const, google: null },
          google_text: "",
          businesses: { chatgpt: ["Klinik Satu", "Klinik Dua"], google: [] },
        })),
        businesses: ["Klinik Satu", "Klinik Dua"],
        moment: { prompt_id: ids[0]!, source: "chatgpt" as const },
      },
    },
  };
}

const ELEVEN_WORDS =
  "Setujui satu dua tiga empat lima enam tujuh delapan sembilan sepuluh";

describe("Spec 025 Part A on createValidatedAuditReport", () => {
  it("revises once, then drops the failing caption and decision and the item outside 1 to 9, and saves the report", async () => {
    const revisions: string[][] = [];
    // The writer answers the same way both times: the revision keeps the
    // caption with a digit and the 11-word decision.
    const generate: ReportGenerator = async (...args) => {
      const result = await generateSyntheticLocalReport(...args);
      if (args[1]) revisions.push(args[1].violations);
      const writing = result.content.two_source_writing!;
      return {
        ...result,
        content: {
          ...result.content,
          priorities: result.content.priorities.map((priority, i) =>
            i === 0 ? { ...priority, playbook_item: 12 } : priority,
          ),
          two_source_writing: {
            ...writing,
            moment: {
              ...writing.moment!,
              caption: "Jawaban ini menyebut 2 bisnis lain.",
            },
            plan: writing.plan.map((step, i) =>
              i === 0 ? { ...step, decision: ELEVEN_WORDS } : step,
            ),
          },
        },
      };
    };
    let diagnostics: string[] = [];
    const report = await createValidatedAuditReport(
      input(),
      generate,
      (calls) => {
        diagnostics = calls.flatMap(
          (c) =>
            (c as { report_diagnostics?: string[] }).report_diagnostics ?? [],
        );
      },
    );

    expect(revisions).toHaveLength(1);
    expect(revisions[0]!.join(" ")).toMatch(/moment caption has a digit/);
    expect(revisions[0]!.join(" ")).toMatch(/decision has 11 words/);

    const writing = report.two_source_writing!;
    expect(writing.moment).toEqual({
      prompt_id: DIRECT_TEN_PROMPT_IDS[0],
      source: "chatgpt",
    });
    expect(writing.plan[0]).not.toHaveProperty("decision");
    expect(writing.plan).toHaveLength(3);
    expect(report.priorities[0]).not.toHaveProperty("playbook_item");
    expect(report.priorities[1]!.playbook_item).toBe(3);
    expect(diagnostics).toEqual(
      expect.arrayContaining(["playbook_item_dropped", "v3_field_dropped"]),
    );
  });
});

// Spec 027 Part B (review items 2 and 4) on the pipeline: the number of
// findings is never a revision violation, so a revision that keeps two
// findings keeps its language fixes; soft rules stay as written and are
// recorded; a hard-rule sentence is removed before the source repair.
describe("Spec 027 Part B on createValidatedAuditReport", () => {
  async function run(
    first: (content: import("./types").ReportContent) => void,
    second: (content: import("./types").ReportContent) => void,
  ) {
    const revisions: string[][] = [];
    const generate: ReportGenerator = async (...args) => {
      const result = await generateSyntheticLocalReport(...args);
      if (args[1]) revisions.push(args[1].violations);
      const content = structuredClone(result.content);
      (args[1] ? second : first)(content);
      return { ...result, content };
    };
    let diagnostics: string[] = [];
    const report = await createValidatedAuditReport(
      input(),
      generate,
      (calls) => {
        diagnostics = calls.flatMap(
          (c) =>
            (c as { report_diagnostics?: string[] }).report_diagnostics ?? [],
        );
      },
    );
    return { report, revisions, diagnostics };
  }

  it("two findings and one language violation: the revision's fix is kept and the count is only recorded", async () => {
    const { report, revisions, diagnostics } = await run(
      (content) => {
        content.key_findings = content.key_findings.slice(0, 2);
        content.key_findings[0]!.title = "Periksa jawaban sintetis";
      },
      (content) => {
        content.key_findings = content.key_findings.slice(0, 2);
        content.key_findings[0]!.title = "Jawaban sintetis diperiksa";
      },
    );
    expect(revisions).toHaveLength(1);
    expect(revisions[0]!.join(" ")).toMatch(/Finding 1 title starts with/);
    expect(revisions[0]!.join(" ")).not.toMatch(/key findings/);
    expect(report.key_findings).toHaveLength(2);
    expect(report.key_findings[0]!.title).toBe("Jawaban sintetis diperiksa");
    expect(diagnostics).not.toContain("revision_discarded");
    expect(diagnostics).toContain("findings_below_minimum");
  });

  it("a soft rule the revision leaves stays as written and is recorded; a hard one is removed", async () => {
    const soft = "Klinik ini belum disebut di jawaban sintetis.";
    const hard = "Klinik Anda bisa kehilangan Rp50 juta per bulan.";
    const write = (content: import("./types").ReportContent) => {
      const [seen, means] = content.key_findings[0]!.explanation.split("\n\n");
      content.key_findings[0]!.explanation = `${seen} ${soft}\n\n${means} ${hard}`;
    };
    const { report, revisions, diagnostics } = await run(write, write);
    expect(revisions[0]!.join(" ")).toMatch(/uses "klinik ini"/);
    expect(revisions[0]!.join(" ")).toMatch(/money figure/);
    const explanation = report.key_findings[0]!.explanation;
    expect(explanation).toContain(soft);
    expect(explanation).not.toContain(hard);
    expect(explanation.split("\n\n")).toHaveLength(2);
    expect(diagnostics).toEqual(
      expect.arrayContaining([
        "writing_rule_sentence_dropped",
        "writing_rule_unrepaired:this_business",
      ]),
    );
    expect(diagnostics).not.toContain("writing_rule_unrepaired:money");
  });
});
