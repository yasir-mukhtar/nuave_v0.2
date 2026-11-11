import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getCloudflareContext: vi.fn() }));
vi.mock("@opennextjs/cloudflare", () => ({
  getCloudflareContext: mocks.getCloudflareContext,
}));

import { generateSyntheticLocalReport } from "../audit/local-direct-ten-audit";
import { TWO_SOURCE_PROMPT_VERSION, type AuditReport } from "../audit/types";
import { makeSmartCustomerEvidenceExport } from "../audit/customer-evidence-export";
import { buildReportPresentation } from "../audit/report-presentation";
import { containsPhoneNumber } from "../checks/phones";
import type { CheckSend } from "../checks/send";
import { syntheticCheckSend } from "../checks/synthetic";
import { openFileD1 } from "../spending/sqlite-d1.test-helper";
import {
  CLAUDE_REPORT_STEP_MS,
  LONG_RUN_BUDGET_MS,
  PAGES_STEP_MS,
  RUN_BUDGET_MS,
  runOrders,
  type CheckCallInput,
  type RunnerDeps,
} from "./runner";
import { orderStatus } from "./store";
import { SpendCapError } from "../spending/provider-spend";
import { AuditBudgetError } from "../audit/telemetry";
import { competitorFacts } from "./two-source";
import { pickMoment } from "../audit/report-moment";
import { EMAIL_PDF_LINE } from "../report-pdf/fixed-text";
import type { BusinessListing } from "../checks/listings";
import {
  approveTwoSource,
  makeOrder,
  mailbox,
  T0,
  TWO_SOURCE_PROMPTS,
} from "./orders.test-helper";

// Spec 018 PR 2: the real runner, ledger and migrations on the sqlite D1
// helper, with the check calls answered offline (labelled synthetic answers
// or scripted DataForSEO-shaped answers). No network, no provider call.

let dir: string;
let d1: ReturnType<typeof openFileD1>;
let clock: Date;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "nuave-two-source-"));
  d1 = openFileD1(join(dir, "orders.sqlite"));
  clock = T0;
});
afterEach(() => {
  d1.close();
  rmSync(dir, { recursive: true, force: true });
  vi.unstubAllEnvs();
});

const minute = () => {
  clock = new Date(clock.getTime() + 60_000);
};
const rows = <T = Record<string, unknown>>(sql: string) => d1.query<T>(sql);
const orderRow = (id: string) =>
  rows<Record<string, string | null>>(
    `SELECT * FROM orders WHERE id = '${id}'`,
  )[0]!;

type Call = CheckCallInput & { at: number };

function deps(
  send: (input: CheckCallInput, now: Date) => CheckSend = (input, now) =>
    syntheticCheckSend({ ...input, now }),
  overrides: Partial<RunnerDeps> = {},
) {
  const calls: Call[] = [];
  const reportInputs: unknown[] = [];
  const mail = mailbox();
  let runs = 0;
  const d: RunnerDeps = {
    db: d1.db,
    environment: "production",
    mode: "synthetic",
    siteOrigin: "https://v2.nuave.test",
    now: () => clock,
    execute: async () => {
      throw new Error("a two-source order never calls the one-source path");
    },
    generateReport: async (...args) => {
      reportInputs.push(args[0]);
      return generateSyntheticLocalReport(...args);
    },
    checks: {
      send: async (input) => {
        calls.push({ ...input, at: runs });
        return send(input, clock);
      },
    },
    sender: mail.sender,
    sleep: async () => {},
    ...overrides,
  };
  return {
    d,
    calls,
    mail,
    reportInputs,
    run: async () => {
      runs += 1;
      return runOrders(d);
    },
  };
}

async function runUntilEnded(t: ReturnType<typeof deps>, id: string) {
  for (let i = 0; i < 40; i += 1) {
    const state = orderRow(id).state;
    if (state === "delivered" || state === "failed") return;
    await t.run();
    minute();
  }
  throw new Error(`order still ${orderRow(id).state}`);
}

describe("a two-source order, synthetic, whole path (R-12..R-20, AC-02, AC-06, AC-07, AC-09, AC-11, AC-16)", () => {
  it("asks both sources in one step, retries only the failed source, and delivers the report with per-source counts", async () => {
    const id = await makeOrder(d1.db, { now: clock });
    await approveTwoSource(d1.db, id, { now: clock });
    const t = deps();

    // The first step asks question 1 to both sources, in the same run (R-15).
    await t.run();
    expect(t.calls.map((c) => `${c.source}:${c.ordinal}:${c.at}`)).toEqual([
      "chatgpt:1:1",
      "google:1:1",
    ]);
    minute();
    await runUntilEnded(t, id);
    expect(orderRow(id).state).toBe("delivered");

    // AC-06: every check got the approved text, byte for byte; ChatGPT from
    // Indonesia (AC-02), Google from Surabaya.
    for (const call of t.calls) {
      expect(call.body.keyword).toBe(
        TWO_SOURCE_PROMPTS[call.ordinal - 1]!.question,
      );
      expect(call.body.location_code).toBe(
        call.source === "chatgpt" ? 2360 : 1007715,
      );
    }
    // A retry asks only the source that failed: question 3's empty AI
    // Overview is asked again alone, question 7's ChatGPT check alone.
    const byRun = new Map<number, string[]>();
    for (const call of t.calls)
      byRun.set(call.at, [
        ...(byRun.get(call.at) ?? []),
        `${call.source}:${call.ordinal}`,
      ]);
    const retries = [...byRun.values()].filter(
      (sources) => sources.length === 1,
    );
    expect(retries).toEqual(
      expect.arrayContaining([["google:3"], ["chatgpt:7"], ["chatgpt:7"]]),
    );
    expect(
      t.calls.filter((c) => c.source === "chatgpt" && c.ordinal === 7),
    ).toHaveLength(3);
    expect(
      t.calls.filter((c) => c.source === "google" && c.ordinal === 3),
    ).toHaveLength(2);
    // A completed answer is never asked again.
    expect(
      t.calls.filter((c) => c.source === "chatgpt" && c.ordinal === 1),
    ).toHaveLength(1);

    const report = JSON.parse(orderRow(id).report_json!) as AuditReport;
    const two = report.two_source!;
    expect(two.places).toEqual({
      google: { code: 1007715, name: "Surabaya" },
      chatgpt: { code: 2360, name: "Indonesia" },
    });
    // R-19 denominators: N = 9 (question 7 failed), M = 10, Z = 8 (question 3
    // empty twice and question 5 not shown), W = summaries naming the
    // business (odd questions 1, 7, 9), K = 1.
    expect(two.counts).toEqual({
      chatgpt: { completed: 9, named: 0, recommended: 0, failed: 1 },
      google: { completed: 10, summaries: 8, named: 3, failed: 0 },
      failed: 1,
    });
    // AC-07: an element empty twice is "not shown", with no text.
    expect(two.questions[2]!.google).toMatchObject({
      outcome: "not_shown",
      text: "",
    });
    expect(two.questions[6]!.chatgpt).toEqual({
      outcome: "failed",
      named: null,
      recommended: null,
    });
    // AC-11 as amended by Spec 027 B-07: the Q-3 finding is one fixed
    // sentence with no "means", so a report written under Part B has none;
    // the counts above still say Google showed 8 of 10.
    expect(two.google_finding).toBeNull();
    // R-18: questions with an answer and no mention, by demand (question 1
    // and 7 are named by Google; question 1 also has the lowest number).
    expect(two.topics_missing.map((row) => row.ordinal)).toEqual([
      2, 3, 4, 5, 6,
    ]);
    expect(two.topics_missing[0]).toMatchObject({
      topic: "coffee shop",
      volume: 12_000,
      domains: ["contoh.test"],
    });
    expect(two.questions[0]).toMatchObject({
      label_text: "Dicari di Google",
      topic_line:
        "Topik: coffee shop surabaya · ±2.400 pencarian/bulan di Google, seluruh Indonesia (data September 2026)",
    });
    expect(two.search_data_available).toBe(true);
    expect(two.other_businesses.chatgpt).toEqual(["Klinik Sintesa Contoh"]);
    // N-19: Google's summaries name the other business, so its list does too.
    expect(two.other_businesses.google).toEqual(["Klinik Sintesa Contoh"]);

    // The model's details keep the failed record (R-20); the report measures
    // count only completed answers.
    expect(report.details[6]!.run).toBe("failed");
    expect(report.measures.recommendation.assessed).toBe(9);

    // AC-09: one checks_failed notice with the order number.
    const notices = rows<{
      kind: string;
      subject: string;
      detail_json: string;
    }>("SELECT kind, subject, detail_json FROM founder_notices");
    expect(notices.filter((n) => n.kind === "checks_failed")).toHaveLength(1);
    expect(
      JSON.parse(notices.find((n) => n.kind === "checks_failed")!.detail_json),
    ).toMatchObject({
      failed: "pertanyaan 7 ChatGPT",
    });

    // AC-12: no phone number anywhere the browser or the report model sees.
    // The synthetic answers hold "0812-3456-7890" and "+62 812 3456 7890".
    // The whole stored JSON is checked for those exact numbers (its random
    // ids and hashes can look like a phone number to the general detector,
    // which is used on the answer texts).
    const hasPhone = (text: string) =>
      /3456[\s-]?7890/.test(text) ||
      (JSON.parse(text || "null")?.raw_answer !== undefined &&
        containsPhoneNumber(String(JSON.parse(text).raw_answer)));
    const saved = rows<{
      observation_json: string | null;
      g_result_json: string | null;
    }>(
      `SELECT observation_json, g_result_json FROM order_questions WHERE order_id = '${id}'`,
    );
    for (const row of saved) {
      expect(hasPhone(row.observation_json ?? "")).toBe(false);
      expect(hasPhone(row.g_result_json ?? "")).toBe(false);
      const google = JSON.parse(row.g_result_json ?? "null") as {
        text?: string;
      } | null;
      expect(containsPhoneNumber(google?.text ?? "")).toBe(false);
    }
    expect(hasPhone(orderRow(id).report_json!)).toBe(false);
    expect(hasPhone(JSON.stringify(t.reportInputs))).toBe(false);
    // The page can show it: the observations the report link returns (one
    // per question, the failed ChatGPT record included) bind to the report.
    expect(
      buildReportPresentation(
        report,
        saved.map((row) => JSON.parse(row.observation_json!)),
      ).status,
    ).toBe("ready");
    // The JSON export built from the same data (R-28, R-29): its own version,
    // no phone number and nothing of the raw DataForSEO response.
    const intake = JSON.parse(orderRow(id).intake_json!) as {
      context: Parameters<typeof makeSmartCustomerEvidenceExport>[0];
      prompts: Parameters<typeof makeSmartCustomerEvidenceExport>[1];
    };
    const exported = JSON.stringify(
      makeSmartCustomerEvidenceExport(
        intake.context,
        intake.prompts,
        saved.map((row) => JSON.parse(row.observation_json!)),
        report,
      ),
    );
    expect(JSON.parse(exported).export_version).toBe(
      "nuave-evidence-two-source-v1",
    );
    expect(hasPhone(exported)).toBe(false);
    for (const seen of [
      exported,
      orderRow(id).report_json!,
      JSON.stringify(t.reportInputs),
      ...saved.map((row) => row.observation_json ?? ""),
    ]) {
      expect(seen).not.toMatch(
        /chat_gpt_local_businesses|brand_entities|"phone"|ai_overview_element/,
      );
    }
    // The ready email went out once, and it says what the PDF holds
    // (Spec 024 W-02).
    const ready = t.mail.sent.filter((m) => m.subject.includes("siap"));
    expect(ready).toHaveLength(1);
    expect(ready[0]!.text).toContain(EMAIL_PDF_LINE);
  });

  it("progress counts a question once both its checks are final", async () => {
    const id = await makeOrder(d1.db, { now: clock });
    await approveTwoSource(d1.db, id, { now: clock });
    const t = deps();
    await t.run();
    const status = await orderStatus(d1.db, {
      orderId: id,
      environment: "production",
      now: clock,
    });
    expect(status?.total).toBe(10);
    expect(status?.questions[0]).toEqual({
      prompt_id: "NUAVE-DT-01",
      status: "completed",
    });
    expect(status?.completed).toBe(1);
  });
});

/** An answer for every question (no planned failure), each with its own
 * DataForSEO task id. */
const ok = (input: CheckCallInput, now: Date): CheckSend => ({
  ...syntheticCheckSend({ ...input, ordinal: 1, now }),
  taskId: `task-${input.source}-${input.ordinal}-${input.attempt}`,
});
const refused = (statusCode: number, now: Date): CheckSend => ({
  outcome:
    statusCode === 50301
      ? "retry"
      : statusCode >= 40100 && statusCode <= 40210
        ? "unavailable"
        : "failed",
  statusCode,
  result: null,
  costUsd: 0,
  taskId: "",
  startedAt: now,
  completedAt: now,
  transportError: null,
});

describe("source-aware writing and search-data claims (R-28, AC-05, B-2, B-3)", () => {
  it("the synthetic conclusion and findings name their source and agree with the counts; the method counts both sources", async () => {
    const id = await makeOrder(d1.db, { now: clock });
    await approveTwoSource(d1.db, id, { now: clock });
    await runUntilEnded(deps(), id);
    const report = JSON.parse(orderRow(id).report_json!) as AuditReport;
    const two = report.two_source!;
    expect(two.counts.google.named).toBeGreaterThan(0);
    expect(report.conclusion).toContain("Di ChatGPT");
    expect(report.conclusion).toContain("Google AI Overview");
    expect(report.conclusion).not.toMatch(/mana pun/);
    expect(report.conclusion).toContain(
      `di ${two.counts.google.named} dari ${two.counts.google.summaries} ringkasan`,
    );
    for (const finding of report.key_findings)
      expect(`${finding.title} ${finding.explanation}`).toMatch(
        /ChatGPT|Google/,
      );
    expect(report.method_summary).toBe(
      "Audit ini menanyakan 10 pertanyaan yang sama ke aplikasi ChatGPT dan ke Google AI Overview melalui DataForSEO. 9 dari 10 pemeriksaan ChatGPT dan 10 dari 10 pemeriksaan Google selesai; 1 pemeriksaan tidak dapat diuji.",
    );
    expect(report.method_summary).not.toMatch(/LLM Scraper|synthetic-local/);
  });

  it("B-4: a draft that keeps contradicting the counts after its one revision is repaired by code and the paid order is delivered", async () => {
    const id = await makeOrder(d1.db, { now: clock });
    await approveTwoSource(d1.db, id, { now: clock });
    const revisions: unknown[] = [];
    const t = deps(undefined, {
      generateReport: async (...args) => {
        const result = await generateSyntheticLocalReport(...args);
        if (args[1]) revisions.push(args[1].violations);
        // The draft says Google did not name the business, which the counts
        // contradict; the revision says the same again.
        return {
          ...result,
          content: {
            ...result.content,
            conclusion:
              "Di Google AI Overview, bisnis Anda tidak disebut sama sekali.",
          },
        };
      },
    });
    await runUntilEnded(t, id);
    // One revision names the contradiction; when the writer keeps it, code
    // swaps the sentence for the per-source count sentence and delivers.
    expect(revisions).toHaveLength(1);
    expect(JSON.stringify(revisions[0])).toContain("contradicts the counts");
    expect(orderRow(id).state).toBe("delivered");
    const report = JSON.parse(orderRow(id).report_json!) as AuditReport;
    const two = report.two_source!;
    expect(report.conclusion).not.toMatch(/sama sekali/);
    expect(report.conclusion).toBe(
      `Di Google AI Overview, bisnis Anda disebut di ${two.counts.google.named} dari ${two.counts.google.summaries} ringkasan.`,
    );
  });

  it("B-4: true partial sentences pass without revision and the order is delivered", async () => {
    const id = await makeOrder(d1.db, { now: clock });
    await approveTwoSource(d1.db, id, { now: clock });
    const revisions: unknown[] = [];
    const t = deps(undefined, {
      generateReport: async (...args) => {
        const result = await generateSyntheticLocalReport(...args);
        if (args[1]) revisions.push(args[1].violations);
        return {
          ...result,
          content: {
            ...result.content,
            conclusion:
              "Di Google AI Overview, bisnis Anda disebut di 3 dari 8 ringkasan dan tidak disebut di 5 ringkasan lainnya. Di ChatGPT, bisnis Anda tidak muncul pada kebutuhan lain.",
          },
        };
      },
    });
    await runUntilEnded(t, id);
    expect(revisions).toHaveLength(0);
    expect(orderRow(id).state).toBe("delivered");
    const report = JSON.parse(orderRow(id).report_json!) as AuditReport;
    expect(report.conclusion).toContain("tidak disebut di 5 ringkasan lainnya");
  });

  it("Spec 023 AC-02: a long sentence is neither sent back nor cut", async () => {
    const id = await makeOrder(d1.db, { now: clock });
    await approveTwoSource(d1.db, id, { now: clock });
    const revisions: unknown[] = [];
    const long =
      "Di ChatGPT, jawaban untuk pertanyaan umum tentang kota dan untuk pertanyaan yang lebih spesifik tentang layanan serta harga masih mengarah ke tempat lain yang menulis halamannya dengan lebih lengkap dan lebih jelas.";
    expect(long.split(/\s+/).length).toBeGreaterThan(30);
    const t = deps(undefined, {
      generateReport: async (...args) => {
        const result = await generateSyntheticLocalReport(...args);
        if (args[1]) revisions.push(args[1].violations);
        return { ...result, content: { ...result.content, conclusion: long } };
      },
    });
    await runUntilEnded(t, id);
    expect(revisions).toHaveLength(0);
    const report = JSON.parse(orderRow(id).report_json!) as AuditReport;
    expect(report.conclusion).toBe(long);
  });

  it("Spec 023 AC-04 and AC-10: a dash alone is replaced by code without a revision, and the report records the new writer", async () => {
    const id = await makeOrder(d1.db, { now: clock });
    await approveTwoSource(d1.db, id, { now: clock });
    const revisions: unknown[] = [];
    const t = deps(undefined, {
      generateReport: async (...args) => {
        const result = await generateSyntheticLocalReport(...args);
        if (args[1]) revisions.push(args[1].violations);
        return {
          ...result,
          content: {
            ...result.content,
            conclusion: `${result.content.conclusion} Langkah pertama jelas — mulai dari halaman layanan.`,
          },
        };
      },
    });
    await runUntilEnded(t, id);
    expect(revisions).toHaveLength(0);
    const report = JSON.parse(orderRow(id).report_json!) as AuditReport;
    expect(report.conclusion).toContain(
      "Langkah pertama jelas, mulai dari halaman layanan.",
    );
    expect(report.conclusion).not.toContain("—");
    expect(report.provenance.report_prompt_version).toBe(
      TWO_SOURCE_PROMPT_VERSION,
    );
    // The storyline is never saved.
    expect(orderRow(id).report_json).not.toContain("storyline");
  });

  it("B-5: a plain negation the counts contradict is revised once, then repaired by code, and the order is delivered", async () => {
    const id = await makeOrder(d1.db, { now: clock });
    await approveTwoSource(d1.db, id, { now: clock });
    const revisions: unknown[] = [];
    const t = deps(undefined, {
      generateReport: async (...args) => {
        const result = await generateSyntheticLocalReport(...args);
        if (args[1]) revisions.push(args[1].violations);
        return {
          ...result,
          content: {
            ...result.content,
            conclusion: "Di Google AI Overview, bisnis Anda tidak disebut.",
          },
        };
      },
    });
    await runUntilEnded(t, id);
    expect(revisions).toHaveLength(1);
    expect(JSON.stringify(revisions[0])).toContain("contradicts the counts");
    expect(orderRow(id).state).toBe("delivered");
    const report = JSON.parse(orderRow(id).report_json!) as AuditReport;
    const two = report.two_source!;
    expect(report.conclusion).toBe(
      `Di Google AI Overview, bisnis Anda disebut di ${two.counts.google.named} dari ${two.counts.google.summaries} ringkasan.`,
    );
  });

  it("N-32: a wrong count in a positive sentence is revised once, then repaired by code, and the order is delivered", async () => {
    const id = await makeOrder(d1.db, { now: clock });
    await approveTwoSource(d1.db, id, { now: clock });
    const revisions: unknown[] = [];
    const t = deps(undefined, {
      generateReport: async (...args) => {
        const result = await generateSyntheticLocalReport(...args);
        if (args[1]) revisions.push(args[1].violations);
        const counts = (
          args[0] as {
            two_source_facts: {
              counts: { chatgpt: { completed: number; named: number } };
            };
          }
        ).two_source_facts.counts.chatgpt;
        return {
          ...result,
          content: {
            ...result.content,
            conclusion: `Di ChatGPT, bisnis Anda disebut di ${counts.named + 2} dari ${counts.completed} jawaban.`,
          },
        };
      },
    });
    await runUntilEnded(t, id);
    expect(revisions).toHaveLength(1);
    expect(orderRow(id).state).toBe("delivered");
    const report = JSON.parse(orderRow(id).report_json!) as AuditReport;
    const two = report.two_source!;
    expect(report.conclusion).toBe(
      `Di ChatGPT, bisnis Anda disebut di ${two.counts.chatgpt.named} dari ${two.counts.chatgpt.completed} jawaban.`,
    );
  });

  it("N-33: a false sentence with drg. is replaced whole, not split, and the order is delivered", async () => {
    const id = await makeOrder(d1.db, { now: clock });
    await approveTwoSource(d1.db, id, { now: clock });
    const t = deps(undefined, {
      generateReport: async (...args) => {
        const result = await generateSyntheticLocalReport(...args);
        return {
          ...result,
          content: {
            ...result.content,
            conclusion:
              "Di Google AI Overview, drg. Linda Dental tidak disebut. Di ChatGPT, klinik lain lebih sering dipilih.",
          },
        };
      },
    });
    await runUntilEnded(t, id);
    expect(orderRow(id).state).toBe("delivered");
    const report = JSON.parse(orderRow(id).report_json!) as AuditReport;
    const two = report.two_source!;
    expect(report.conclusion).toBe(
      `Di Google AI Overview, bisnis Anda disebut di ${two.counts.google.named} dari ${two.counts.google.summaries} ringkasan. Di ChatGPT, klinik lain lebih sering dipilih.`,
    );
  });

  it("N-35: a revision that changes a finding's evidence is discarded; the first draft is repaired and the order is delivered", async () => {
    const id = await makeOrder(d1.db, { now: clock });
    await approveTwoSource(d1.db, id, { now: clock });
    let revised = false;
    const t = deps(undefined, {
      generateReport: async (...args) => {
        const result = await generateSyntheticLocalReport(...args);
        const revision = Boolean(args[1]);
        if (revision) revised = true;
        const findings = result.content.key_findings.map((f, index) =>
          index === 0
            ? {
                ...f,
                title: "Di Google AI Overview, bisnis Anda tidak muncul",
                ...(revision
                  ? {
                      evidence_prompt_ids: [...f.evidence_prompt_ids]
                        .reverse()
                        .slice(0, 1)
                        .map((pid) =>
                          pid.endsWith("01")
                            ? pid.replace(/01$/, "02")
                            : pid.replace(/\d\d$/, "01"),
                        ),
                    }
                  : {}),
              }
            : f,
        );
        return {
          ...result,
          content: { ...result.content, key_findings: findings },
        };
      },
    });
    await runUntilEnded(t, id);
    expect(revised).toBe(true);
    expect(orderRow(id).state).toBe("delivered");
    const report = JSON.parse(orderRow(id).report_json!) as AuditReport;
    const two = report.two_source!;
    expect(report.key_findings[0]!.title).toBe(
      `Di Google AI Overview, bisnis Anda disebut di ${two.counts.google.named} dari ${two.counts.google.summaries} ringkasan`,
    );
    expect(orderRow(id).report_json).toContain("revision_discarded");
  });

  it("the report writer reads code-built Google facts for both sources (R-28)", async () => {
    const id = await makeOrder(d1.db, { now: clock });
    await approveTwoSource(d1.db, id, { now: clock });
    const t = deps();
    await runUntilEnded(t, id);
    const input = t.reportInputs[0] as {
      two_source_facts: {
        counts: { chatgpt: unknown; google: { named: number } };
        google: {
          outcome: string;
          business_named: boolean | null;
          cited_domains: string[];
        }[];
      };
    };
    expect(input.two_source_facts.counts.google.named).toBe(3);
    expect(input.two_source_facts.google).toHaveLength(10);
    expect(input.two_source_facts.google[4]!.outcome).toBe("not_shown");
    const text = JSON.stringify(input.two_source_facts);
    expect(containsPhoneNumber(text)).toBe(false);
    expect(text).not.toMatch(/"text"|raw/);
  });

  it("AC-20: a clinic order saves Klinik Anda and tells the writer to use it; a coffee shop keeps Bisnis Anda", async () => {
    const id = await makeOrder(d1.db, { now: clock });
    await approveTwoSource(d1.db, id, {
      now: clock,
      category: "Klinik kecantikan",
    });
    const t = deps();
    await runUntilEnded(t, id);
    expect(orderRow(id).state).toBe("delivered");
    const report = JSON.parse(orderRow(id).report_json!) as AuditReport;
    expect(report.two_source!.subject).toBe("klinik");
    const input = t.reportInputs[0] as {
      two_source_facts: { subject?: string };
    };
    expect(input.two_source_facts.subject).toBe("klinik");

    const other = await makeOrder(d1.db, { now: clock });
    await approveTwoSource(d1.db, other, { now: clock });
    await runUntilEnded(deps(), other);
    const coffee = JSON.parse(orderRow(other).report_json!) as AuditReport;
    expect(coffee.two_source!.subject).toBe("bisnis");
  });

  it("AC-05: an edited question in a fallback pack does not claim Google search data", async () => {
    const id = await makeOrder(d1.db, { now: clock });
    const fallback = {
      label: "disusun_dari_profil",
      topic: null,
      volume: null,
      dataMonth: null,
      core: null,
    };
    const edited = { ...fallback, label: "diubah_oleh_anda" };
    await approveTwoSource(d1.db, id, {
      now: clock,
      questionMode: "fallback",
      origins: [edited, ...Array.from({ length: 9 }, () => fallback)],
    });
    await runUntilEnded(deps(), id);
    const report = JSON.parse(orderRow(id).report_json!) as AuditReport;
    expect(report.two_source!.search_data_available).toBe(false);
  });

  it("a grounded pack keeps its search data when the customer edits a question", async () => {
    const id = await makeOrder(d1.db, { now: clock });
    await approveTwoSource(d1.db, id, { now: clock, questionMode: "grounded" });
    await runUntilEnded(deps(), id);
    const report = JSON.parse(orderRow(id).report_json!) as AuditReport;
    expect(report.two_source!.search_data_available).toBe(true);
  });
});

describe("the report gate and failures (R-14, R-19, R-21, AC-10, AC-13)", () => {
  it("AC-10: with 6 failed ChatGPT checks no report is made; the order fails as today with one paid_order_failed notice", async () => {
    vi.stubEnv("NUAVE_AUDIT_MODE", "live");
    const id = await makeOrder(d1.db, {
      mode: "live",
      payment: "paid",
      dailyLimitUsd: 100,
      now: clock,
    });
    await approveTwoSource(d1.db, id, { mode: "live", now: clock });
    const t = deps(
      (input, now) =>
        input.source === "chatgpt" && input.ordinal <= 6
          ? refused(40501, now) // an unknown code: one failed attempt, no retry
          : ok(input, now),
      { mode: "live" },
    );
    await runUntilEnded(t, id);
    const order = orderRow(id);
    expect(order.state).toBe("failed");
    expect(order.failure_code).toBe("checks_below_gate");
    expect(order.report_json).toBeNull();
    expect(t.reportInputs).toHaveLength(0);
    // An unknown code is not retried: six ChatGPT calls for questions 1–6.
    expect(
      t.calls.filter((c) => c.source === "chatgpt" && c.ordinal <= 6),
    ).toHaveLength(6);
    const notices = rows<{ kind: string }>("SELECT kind FROM founder_notices");
    expect(notices.filter((n) => n.kind === "paid_order_failed")).toHaveLength(
      1,
    );
    expect(notices.filter((n) => n.kind === "checks_failed")).toHaveLength(0);
    expect(t.mail.sent.some((m) => m.subject.includes("belum bisa"))).toBe(
      true,
    );
  });

  it("AC-13: credentials or balance errors are not retried and raise one dataforseo_unavailable notice per day; 50301 is retried", async () => {
    vi.stubEnv("NUAVE_AUDIT_MODE", "live");
    const id = await makeOrder(d1.db, {
      mode: "live",
      payment: "paid",
      dailyLimitUsd: 100,
      now: clock,
    });
    await approveTwoSource(d1.db, id, { mode: "live", now: clock });
    let google = 0;
    const t = deps(
      (input, now) => {
        if (input.source === "chatgpt" && input.ordinal === 2)
          return refused(40210, now);
        if (input.source === "chatgpt" && input.ordinal === 3)
          return refused(40100, now);
        if (input.source === "google" && input.ordinal === 4 && google++ === 0)
          return refused(50301, now);
        return ok(input, now);
      },
      { mode: "live" },
    );
    await runUntilEnded(t, id);
    expect(orderRow(id).failure_code).toBeNull();
    expect(orderRow(id).state).toBe("delivered");
    expect(
      t.calls.filter((c) => c.source === "chatgpt" && c.ordinal === 2),
    ).toHaveLength(1);
    expect(
      t.calls.filter((c) => c.source === "google" && c.ordinal === 4),
    ).toHaveLength(2);
    const unavailable = rows<{ kind: string }>(
      "SELECT kind FROM founder_notices WHERE kind = 'dataforseo_unavailable'",
    );
    expect(unavailable).toHaveLength(1);
    const report = JSON.parse(orderRow(id).report_json!) as AuditReport;
    expect(report.two_source!.counts.chatgpt.failed).toBe(2);
    expect(report.two_source!.counts.google.failed).toBe(0);
  });

  it("AC-13: when the order's hold would be passed, no DataForSEO call is sent", async () => {
    vi.stubEnv("NUAVE_AUDIT_MODE", "live");
    const id = await makeOrder(d1.db, {
      mode: "live",
      payment: "paid",
      limitUsd: 0.005,
      dailyLimitUsd: 100,
      now: clock,
    });
    await approveTwoSource(d1.db, id, { mode: "live", now: clock });
    const sent: string[] = [];
    const t = deps(
      (input, now) => {
        sent.push(input.source);
        return ok(input, now);
      },
      { mode: "live" },
    );
    // The send function the runner calls reserves first (sendCheck); this
    // stand-in reserves the same way the live sender does.
    t.d.checks = {
      send: async (input) => {
        const { reserveProviderSpend } =
          await import("../spending/provider-spend");
        await reserveProviderSpend({
          provider: "dataforseo",
          stage: "observation",
          usd: 0.006,
        });
        sent.push(input.source);
        return ok(input, clock);
      },
    };
    await t.run();
    expect(sent).toEqual([]);
    expect(orderRow(id).state).toBe("failed");
    expect(orderRow(id).failure_code).toBe("order_limit");
  });
});

/* ------------------- Spec 021 Part C: competitor data ------------------- */

describe("competitor data saved with the report (Spec 021 C-01, C-02, AC-C1, AC-C2)", () => {
  it("a synthetic order saves each business's counts, recommendations, website, rating and reviews, with no phone or address", async () => {
    const id = await makeOrder(d1.db, { now: clock });
    await approveTwoSource(d1.db, id, { now: clock });
    const t = deps();
    await runUntilEnded(t, id);
    const report = JSON.parse(orderRow(id).report_json!) as AuditReport;
    const two = report.two_source!;
    // Spec 026 B-04: v3 saves the matching names (no search phrase here).
    // Spec 027 A-07: Part A's rules are the block's version step to v4.
    expect(two.version).toBe("nuave-two-source-v4");
    expect(two.match_names).toEqual(["Kopi Nuave", "Nuave Coffee"]);
    // Klinik Sintesa Contoh: named in the 9 ChatGPT answers and the 8 AI
    // Overviews, shown as a ChatGPT business card in all 9 answers.
    const fact = two.competitors!.others.find(
      (item) => item.name === "Klinik Sintesa Contoh",
    )!;
    expect(fact.chatgpt).toHaveLength(9);
    expect(fact.google).toHaveLength(8);
    expect(fact.cards).toHaveLength(9);
    expect(fact.chatgpt).not.toContain(two.questions[6]!.prompt_id);
    expect(fact).toMatchObject({
      website: "https://klinik-sintesa.test/",
      rating: { value: 4.6, max: 5 },
      // The listing with the most reviews: Google's map result.
      reviews: 131,
    });
    expect(two.competitors!.own).toEqual({
      cards: [],
      website: null,
      rating: null,
      reviews: null,
    });
    // AC-C2: no phone number and no address in what is saved about
    // businesses, in the report or in the saved checks.
    const saved = [
      JSON.stringify(two.competitors),
      ...rows<{ c_facts_json: string | null; g_result_json: string | null }>(
        `SELECT c_facts_json, g_result_json FROM order_questions WHERE order_id = '${id}'`,
      ).flatMap((row) => [
        JSON.stringify(
          (JSON.parse(row.c_facts_json ?? "{}") as { listings?: unknown })
            .listings ?? [],
        ),
        JSON.stringify(
          (JSON.parse(row.g_result_json ?? "{}") as { listings?: unknown })
            .listings ?? [],
        ),
      ]),
    ].join("\n");
    expect(saved).toContain("klinik-sintesa.test");
    expect(containsPhoneNumber(saved)).toBe(false);
    expect(saved).not.toContain("Jl. Contoh");
  });
});

describe("competitorFacts (C-02)", () => {
  const card = (
    name: string,
    more: Partial<BusinessListing> = {},
  ): BusinessListing => ({
    name,
    website: null,
    rating: null,
    reviews: null,
    card: true,
    ...more,
  });
  const own = {
    confirmed: ["Erha Clinic"],
    matching: ["Erha Clinic"],
    source: "https://erha.example/",
  };

  it("counts answers once per source, longest name first, owner's names matched too; a card counts once per answer that names the business", () => {
    const facts = competitorFacts({
      answers: [
        {
          id: "q1",
          chatgpt:
            "Erha Clinic dan Natasha Skin Clinic. Natasha Skin Clinic lagi.",
          google: "Natasha Skin Clinic.",
          listings: {
            chatgpt: [
              card("Natasha Skin Clinic", {
                website: "https://natasha.example/",
                rating: { value: 4.5, max: 5 },
                reviews: 40,
              }),
              card("Natasha Skin Clinic"),
              card("Erha Clinic", {
                website: "https://erha.example/",
                rating: { value: 4.8, max: 5 },
                reviews: 900,
              }),
              // A branch: neither the owner nor a competitor.
              card("Erha Clinic Surabaya", {
                rating: { value: 3.1, max: 5 },
                reviews: 5000,
              }),
              // A card for a business the answer does not name: no card.
              card("Klinik Kosong"),
            ],
            google: [
              card("Natasha Skin Clinic", {
                card: false,
                rating: { value: 4.6, max: 5 },
                reviews: 300,
              }),
            ],
          },
        },
        // "Erha" alone is not "Erha Clinic"; "Natasha" alone is a competitor.
        {
          id: "q2",
          chatgpt: "Coba Natasha atau Erha.",
          google: "",
          listings: { chatgpt: [], google: [] },
        },
      ],
      names: ["Natasha Skin Clinic", "Natasha", "Klinik  Kosong"],
      own,
    });
    expect(facts.others).toEqual([
      {
        name: "Natasha Skin Clinic",
        chatgpt: ["q1"],
        google: ["q1"],
        cards: ["q1"],
        website: "https://natasha.example/",
        rating: { value: 4.6, max: 5 },
        reviews: 300,
      },
      {
        name: "Natasha",
        chatgpt: ["q2"],
        google: [],
        cards: [],
        website: null,
        rating: null,
        reviews: null,
      },
      // Spec 027 A-02: the name shown is folded (one space); the spelling
      // as listed is kept beside it.
      {
        name: "Klinik Kosong",
        spellings: ["Klinik  Kosong"],
        chatgpt: [],
        google: [],
        cards: [],
        website: null,
        rating: null,
        reviews: null,
      },
    ]);
    // The owner's details come only from listings under its own name: the
    // branch's 3.1 with 5,000 reviews is not the owner's rating.
    expect(facts.own).toEqual({
      cards: ["q1"],
      website: "https://erha.example/",
      rating: { value: 4.8, max: 5 },
      reviews: 900,
    });
  });
});

describe("Spec 021 Part B: the new writer on the whole path (AC-B1, AC-B2)", () => {
  it("AC-B1: the writer's request holds Google's words, the topics, the businesses per answer and the playbook, and no phone number", async () => {
    const id = await makeOrder(d1.db, { now: clock });
    await approveTwoSource(d1.db, id, { now: clock });
    const t = deps();
    await runUntilEnded(t, id);
    expect(orderRow(id).state).toBe("delivered");
    const input = t.reportInputs[0] as Parameters<
      typeof import("../audit/openai").reportRequest
    >[0];
    const { reportRequest } = await import("../audit/openai");
    const request = reportRequest(input);
    const developer = request.input[0].content;
    const user = request.input[1].content;
    expect(developer).toContain("# Nuave report playbook");
    // Spec 027 B-01: grounded judgement replaced "no causes".
    expect(developer).toContain("Rule 3, grounded judgement");
    const sent = JSON.parse(user) as {
      questions: {
        prompt_id: string;
        google_text: string;
        businesses: { chatgpt: string[] };
      }[];
      google_ai_overview: { prompt_id: string; outcome: string }[];
      other_businesses: string[];
    };
    const summaries = sent.google_ai_overview.filter(
      (fact) => fact.outcome === "summary",
    );
    expect(summaries.length).toBeGreaterThan(0);
    for (const fact of summaries)
      expect(
        sent.questions.find((q) => q.prompt_id === fact.prompt_id)!.google_text,
      ).not.toBe("");
    expect(sent.other_businesses.length).toBeGreaterThan(0);
    expect(sent.questions.some((q) => q.businesses.chatgpt.length > 0)).toBe(
      true,
    );
    // The synthetic ChatGPT answers carry "0812-3456-7890": none reaches
    // the writer.
    expect(containsPhoneNumber(developer)).toBe(false);
    expect(containsPhoneNumber(user)).toBe(false);
  });

  it("saves the new block", async () => {
    const id = await makeOrder(d1.db, { now: clock });
    await approveTwoSource(d1.db, id, { now: clock });
    await runUntilEnded(deps(), id);
    const report = JSON.parse(orderRow(id).report_json!) as AuditReport;
    const writing = report.two_source_writing!;
    // Spec 027 Part B: the writing contract's own version.
    expect(writing.version).toBe("nuave-two-source-writing-v3");
    // Spec 027 B-07: Google did not show an AI Overview for every check, yet
    // code adds no one-sentence finding to a Part B report.
    const { google } = report.two_source!.counts;
    expect(google.summaries).toBeLessThan(google.completed);
    expect(report.two_source!.google_finding).toBeNull();
    // The report says which writer wrote it (the side-by-side test reads it;
    // Spec 023 R-12 gives the new instructions their own version).
    expect(report.provenance.report_prompt_version).toBe(
      "nuave-two-source-prompt-v4",
    );
    // Spec 025 Part A: the new fields survive the whole path, the moment's
    // ids are code's choice and equal the PDF's (A-02), and each
    // recommendation keeps its playbook item.
    const ids = report.two_source!.questions.map((q) => q.prompt_id);
    // AC-A1: the writer's facts and the saved report pick the same answer.
    const savedObservations = rows<{ observation_json: string | null }>(
      `SELECT observation_json FROM order_questions WHERE order_id = '${id}'`,
    ).flatMap((row) =>
      row.observation_json ? [JSON.parse(row.observation_json)] : [],
    );
    const picked = pickMoment({
      two: report.two_source!,
      observations: savedObservations,
      ownNames: report.two_source!.match_names ?? [],
    });
    expect(picked).not.toBeNull();
    expect(
      writing.moment && {
        prompt_id: writing.moment.prompt_id,
        source: writing.moment.source,
      },
    ).toEqual(picked && { prompt_id: picked.prompt_id, source: picked.source });
    expect(writing.plan[0]!.decision).toBe(
      "Setujui satu audit nyata sebagai uji berikutnya",
    );
    expect(writing.plan[1]).not.toHaveProperty("decision");
    expect(writing.intros?.competitors).toMatch(/^Bagian ini/);
    expect(report.priorities.map((p) => p.playbook_item)).toEqual([9, 3, 8]);
    if (writing.moment) {
      expect(ids).toContain(writing.moment.prompt_id);
      expect(writing.moment.caption).toMatch(/^Jawaban sintetis/);
    }
    expect(writing.verdict).toMatch(/^Uji alur sintetis/);
    expect(writing.plan).toHaveLength(3);
    expect(report.key_findings[0]!.headline?.number).toMatch(/^\d+ dari \d+$/);
    // The new writer's recommendations carry a title and one paragraph only.
    expect(report.priorities[0]).not.toHaveProperty("done_when");
    expect(report.priorities[0]).not.toHaveProperty("owner");
    // The page check (status "ready") runs on this same synthetic report in
    // the whole-path test above.
  });

  it("AC-B2: a banned title start is revised once; one the revision keeps is removed by code; a wrong headline number is dropped", async () => {
    const id = await makeOrder(d1.db, { now: clock });
    await approveTwoSource(d1.db, id, { now: clock });
    const revisions: string[][] = [];
    const t = deps(undefined, {
      generateReport: async (...args) => {
        const result = await generateSyntheticLocalReport(...args);
        if (args[1]) revisions.push(args[1].violations);
        return {
          ...result,
          content: {
            ...result.content,
            key_findings: result.content.key_findings.map((finding, i) =>
              i === 1
                ? {
                    ...finding,
                    headline: {
                      number: "42",
                      caption: "salah",
                      basis: "cited_domains" as const,
                    },
                  }
                : finding,
            ),
            priorities: result.content.priorities.map((priority, i) =>
              i === 0
                ? { ...priority, action: "Pastikan audit nyata berjalan" }
                : priority,
            ),
          },
        };
      },
    });
    await runUntilEnded(t, id);
    expect(revisions).toHaveLength(1);
    expect(revisions[0]!.join("\n")).toMatch(
      /Recommendation 1 title starts with/,
    );
    expect(orderRow(id).state).toBe("delivered");
    const report = JSON.parse(orderRow(id).report_json!) as AuditReport;
    expect(report.priorities[0]!.action).toBe("Audit nyata berjalan");
    for (const text of [
      ...report.key_findings.map((f) => f.title),
      ...report.priorities.map((p) => p.action),
    ])
      expect(text).not.toMatch(
        /^(Periksa|Pertahankan|Pertimbangkan|Pastikan)\b/i,
      );
    expect(report.key_findings[1]!.headline).toBeUndefined();
    // The confirmed headline stays.
    expect(report.key_findings[0]!.headline).toBeDefined();
  });
});

describe("Spec 021 B-08: the pages read before the report (AC-B5)", () => {
  const page = (url: string) => ({
    url,
    domain: new URL(url).hostname,
    title: "Judul",
    kind: "cited" as const,
    cited_in: ["q1"],
    text: `Isi ${url}`,
  });
  type Reader = NonNullable<NonNullable<RunnerDeps["pages"]>["reader"]>;
  const writerPages = (input: unknown) =>
    (
      input as {
        two_source_facts?: { writer?: { pages?: { url: string }[] } };
      }
    ).two_source_facts?.writer?.pages;

  it("reads once, in its own step, with no report attempt; the writer gets the pages; only the addresses stay", async () => {
    const id = await makeOrder(d1.db, { now: clock });
    await approveTwoSource(d1.db, id, { now: clock });
    const reader = vi.fn<Reader>(async (input) => {
      expect(input.sources.length).toBeGreaterThan(0);
      return {
        pages: [page("https://hadirr.example/a")],
        unread: ["https://b.example/"],
        requests: 3,
      };
    });
    const t = deps(undefined, { pages: { reader } });
    const outcomes: string[] = [];
    for (let i = 0; i < 40 && orderRow(id).state !== "delivered"; i += 1) {
      if (orderRow(id).state === "reporting" && !orderRow(id).report_json)
        expect(orderRow(id).report_attempts).toBe(0);
      outcomes.push(...(await t.run()).outcomes);
      minute();
    }
    expect(orderRow(id).state).toBe("delivered");
    expect(reader).toHaveBeenCalledTimes(1);
    expect(outcomes.indexOf("pages_read")).toBeLessThan(
      outcomes.indexOf("report_saved"),
    );
    expect(writerPages(t.reportInputs[0])!.map((p) => p.url)).toEqual([
      "https://hadirr.example/a",
    ]);
    expect(JSON.parse(orderRow(id).pages_json!)).toEqual({
      status: "kept_addresses",
      read: "read",
      urls: ["https://hadirr.example/a"],
      unread: ["https://b.example/"],
    });
    expect(
      rows("SELECT * FROM founder_notices WHERE kind = 'pages_unread'"),
    ).toHaveLength(0);
  });

  it("no Firecrawl key: no reading, no notice, the report is written without pages", async () => {
    const id = await makeOrder(d1.db, { now: clock });
    await approveTwoSource(d1.db, id, { now: clock });
    const t = deps(undefined, { pages: { reader: null } });
    await runUntilEnded(t, id);
    expect(orderRow(id).state).toBe("delivered");
    expect(writerPages(t.reportInputs[0])).toBeUndefined();
    expect(JSON.parse(orderRow(id).pages_json!)).toEqual({ status: "no_key" });
    expect(
      rows("SELECT * FROM founder_notices WHERE kind = 'pages_unread'"),
    ).toHaveLength(0);
  });

  it("a stopped reading keeps its pages and records one notice for the day", async () => {
    const id = await makeOrder(d1.db, { now: clock });
    await approveTwoSource(d1.db, id, { now: clock });
    const t = deps(undefined, {
      pages: {
        reader: async () => ({
          pages: [page("https://a.example/")],
          unread: ["https://b.example/"],
          stopped: 402,
          requests: 2,
        }),
      },
    });
    await runUntilEnded(t, id);
    expect(orderRow(id).state).toBe("delivered");
    expect(writerPages(t.reportInputs[0])).toHaveLength(1);
    expect(JSON.parse(orderRow(id).pages_json!).read).toBe("partial");
    const notices = rows<{ kind: string; detail_json: string }>(
      "SELECT kind, detail_json FROM founder_notices WHERE kind != 'checks_failed'",
    );
    expect(notices.map((n) => n.kind)).toEqual(["pages_unread"]);
    expect(JSON.parse(notices[0]!.detail_json).status).toBe(402);
  });

  it("a reading that never finishes is tried twice, then the report goes on without pages", async () => {
    const id = await makeOrder(d1.db, { now: clock });
    await approveTwoSource(d1.db, id, { now: clock });
    const reader = vi.fn<Reader>(async () => {
      throw new Error("the run died mid-read");
    });
    const t = deps(undefined, { pages: { reader } });
    await runUntilEnded(t, id);
    expect(orderRow(id).state).toBe("delivered");
    expect(reader).toHaveBeenCalledTimes(2);
    expect(writerPages(t.reportInputs[0])).toBeUndefined();
    expect(JSON.parse(orderRow(id).pages_json!)).toEqual({
      status: "gave_up",
      tries: 2,
    });
    expect(
      rows<{ kind: string }>(
        "SELECT kind FROM founder_notices WHERE kind != 'checks_failed'",
      ).map((n) => n.kind),
    ).toEqual(["pages_unread"]);
  });

  const ownRead = (id: string) => {
    const own = {
      pages: [{ ...page("https://fiksi.example/"), kind: "own", cited_in: [] }],
      unread: ["https://fiksi.example/harga"],
      requests: 3,
    };
    rows(
      `UPDATE orders SET pages_json = '${JSON.stringify({ status: "own_read", own })}' WHERE id = '${id}' RETURNING 1`,
    );
  };

  it("with the own site read at step 3, only the cited pages are read; the writer gets both", async () => {
    const id = await makeOrder(d1.db, { now: clock });
    await approveTwoSource(d1.db, id, { now: clock });
    ownRead(id);
    const reader = vi.fn<Reader>(async () => ({
      pages: [page("https://hadirr.example/a")],
      unread: [],
      requests: 1,
    }));
    const t = deps(undefined, { pages: { reader } });
    await runUntilEnded(t, id);
    expect(orderRow(id).state).toBe("delivered");
    expect(reader).toHaveBeenCalledTimes(1);
    expect(reader.mock.calls[0]![0].readOwn).toBe(false);
    expect(writerPages(t.reportInputs[0])!.map((p) => p.url)).toEqual([
      "https://fiksi.example/",
      "https://hadirr.example/a",
    ]);
    expect(JSON.parse(orderRow(id).pages_json!)).toEqual({
      status: "kept_addresses",
      read: "read",
      urls: ["https://fiksi.example/", "https://hadirr.example/a"],
      unread: ["https://fiksi.example/harga"],
    });
  });

  it("a cited reading that never finishes still leaves the step 3 pages to the writer", async () => {
    const id = await makeOrder(d1.db, { now: clock });
    await approveTwoSource(d1.db, id, { now: clock });
    ownRead(id);
    const reader = vi.fn<Reader>(async () => {
      throw new Error("the run died mid-read");
    });
    const t = deps(undefined, { pages: { reader } });
    await runUntilEnded(t, id);
    expect(orderRow(id).state).toBe("delivered");
    expect(reader).toHaveBeenCalledTimes(2);
    expect(writerPages(t.reportInputs[0])!.map((p) => p.url)).toEqual([
      "https://fiksi.example/",
    ]);
  });

  it("without the page reader, the step 3 page text is still dropped when the report is saved", async () => {
    const id = await makeOrder(d1.db, { now: clock });
    await approveTwoSource(d1.db, id, { now: clock });
    ownRead(id);
    const t = deps();
    await runUntilEnded(t, id);
    expect(orderRow(id).state).toBe("delivered");
    expect(JSON.parse(orderRow(id).pages_json!)).toEqual({
      status: "kept_addresses",
      read: "read",
      urls: ["https://fiksi.example/"],
      unread: ["https://fiksi.example/harga"],
    });
  });

  it("without the page reader (synthetic mode) there is no pages step", async () => {
    const id = await makeOrder(d1.db, { now: clock });
    await approveTwoSource(d1.db, id, { now: clock });
    const t = deps();
    await runUntilEnded(t, id);
    expect(orderRow(id).pages_json).toBeNull();
  });
});

describe("Spec 021 PR 6b: long steps (a Claude report, a page reading)", () => {
  it("fit the longer budget, which with the email work after them ends inside the cron's 15 minutes", () => {
    expect(CLAUDE_REPORT_STEP_MS).toBeGreaterThan(RUN_BUDGET_MS);
    expect(CLAUDE_REPORT_STEP_MS).toBeLessThanOrEqual(LONG_RUN_BUDGET_MS);
    expect(PAGES_STEP_MS).toBeLessThanOrEqual(LONG_RUN_BUDGET_MS);
    // The ready email, payment email, two notices and failure email, each
    // up to about 36 seconds (mail.ts), after the step.
    expect(LONG_RUN_BUDGET_MS + 5 * 36_000).toBeLessThan(900_000);
  });

  it("a Claude report step starts as a run's first audit step, and nothing starts after it", async () => {
    // The test clock stands still within a run, so two short report steps
    // fit one run; two Claude report steps never do.
    const most = async (claudeReports: boolean) => {
      const a = await makeOrder(d1.db, { now: clock });
      await approveTwoSource(d1.db, a, { now: clock });
      const b = await makeOrder(d1.db, { now: clock });
      await approveTwoSource(d1.db, b, { now: clock });
      const t = deps(undefined, { claudeReports });
      let max = 0;
      for (let i = 0; i < 60; i += 1) {
        const { outcomes } = await t.run();
        max = Math.max(
          max,
          outcomes.filter((o) => o === "report_saved").length,
        );
        minute();
        if (
          orderRow(a).state === "delivered" &&
          orderRow(b).state === "delivered"
        )
          return max;
      }
      throw new Error("not delivered");
    };
    expect(await most(false)).toBe(2);
    expect(await most(true)).toBe(1);
  });

  it("a step sized from the first read is not run when the order moved on before the claim", async () => {
    const id = await makeOrder(d1.db, { now: clock });
    await approveTwoSource(d1.db, id, { now: clock });
    // Bring the order to its pages step without reading them.
    const t = deps(undefined, {
      claudeReports: true,
      pages: {
        reader: async () => ({ pages: [], unread: [], requests: 0 }),
      },
    });
    for (let i = 0; i < 40 && orderRow(id).state !== "reporting"; i += 1) {
      await t.run();
      minute();
    }
    expect(orderRow(id).pages_json).toBeNull();
    // Another runner reads the pages between this run's first read and its
    // claim: the step was sized as a pages step, the order now needs a
    // Claude report.
    let moved = false;
    const db: RunnerDeps["db"] = {
      ...d1.db,
      prepare: (sql) => {
        if (!moved && sql.includes("SET lease_owner = ?2, lease_until = ?3")) {
          moved = true;
          d1.query(
            `UPDATE orders SET pages_json = '{"status":"no_key"}' WHERE id = '${id}' RETURNING 1`,
          );
        }
        return d1.db.prepare(sql);
      },
      batch: (statements) => d1.db.batch(statements),
    };
    const before = t.reportInputs.length;
    const { outcomes } = await runOrders({ ...t.d, db });
    expect(moved).toBe(true);
    expect(outcomes).toContain("waiting");
    expect(outcomes).not.toContain("pages_read");
    expect(t.reportInputs.length).toBe(before);
    expect(orderRow(id).lease_owner).toBeNull();
    // The next run sizes the step again and writes the report.
    minute();
    await t.run();
    expect(t.reportInputs.length).toBe(before + 1);
  });

  it("a language fix the Claude writer cannot send (busy, or over the ceiling) keeps the first draft, and its attempt is spent", async () => {
    for (const failure of [
      new SpendCapError("unavailable"),
      new AuditBudgetError("over the ceiling"),
    ]) {
      const id = await makeOrder(d1.db, { now: clock });
      await approveTwoSource(d1.db, id, { now: clock });
      let revisions = 0;
      const t = deps(undefined, {
        claudeReports: true,
        generateReport: async (...args) => {
          if (args[1]) {
            revisions += 1;
            throw failure;
          }
          const result = await generateSyntheticLocalReport(...args);
          return {
            ...result,
            content: {
              ...result.content,
              priorities: result.content.priorities.map((priority, i) =>
                i === 0
                  ? { ...priority, action: "Pastikan audit nyata berjalan" }
                  : priority,
              ),
            },
          };
        },
      });
      await runUntilEnded(t, id);
      expect(revisions).toBe(1);
      expect(orderRow(id).state).toBe("delivered");
      expect(Number(orderRow(id).report_attempts)).toBe(2);
      const report = JSON.parse(orderRow(id).report_json!) as AuditReport;
      // The first draft, with the banned start removed by code.
      expect(report.priorities[0]!.action).toBe("Audit nyata berjalan");
    }
  });
});
