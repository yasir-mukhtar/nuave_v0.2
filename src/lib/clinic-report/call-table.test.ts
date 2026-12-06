import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { withOrderSpend } from "../spending/provider-spend";
import { openFileD1 } from "../spending/sqlite-d1.test-helper";
import {
  callBoundUsd,
  inputTokenBound,
  ORDER_WORST_LIMIT_USD,
  orderWorstCaseUsd,
  REPORT_LIMITS,
  reportWorstCaseUsd,
} from "./call-table";
import { CHECKER_MODEL, liveClinicProviders, WRITER_MODEL } from "./providers";
import { listRecords } from "./records";

describe("callBoundUsd (Spec 030 R-16)", () => {
  it("bounds input at two characters a token and counts every output token", () => {
    // 10,000 chars -> 5,000 tokens at 0.975/M; 8,000 output at 2.925/M.
    expect(
      callBoundUsd({
        model: CHECKER_MODEL,
        inputChars: 10_000,
        maxTokens: 8_000,
      }),
    ).toBeCloseTo(0.004875 + 0.0234, 6);
  });
  it("counts images at a fixed bound", () => {
    expect(inputTokenBound(0, 2)).toBe(6_000);
  });
  it("refuses a model with no price row", () => {
    expect(() =>
      callBoundUsd({ model: "unknown", inputChars: 1, maxTokens: 1 }),
    ).toThrow(/No price row/);
  });
  it("keeps today's checker call under the old flat USD 0.15 reservation", () => {
    expect(
      callBoundUsd({
        model: CHECKER_MODEL,
        inputChars: 40_000,
        maxTokens: 32_000,
      }),
    ).toBeLessThan(0.15);
  });
});

describe("model call records (Spec 030 R-16)", () => {
  let dir: string;
  let d1: ReturnType<typeof openFileD1>;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "nuave-calls-"));
    d1 = openFileD1(join(dir, "orders.sqlite"));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    d1.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it("records each call before it is sent and its usage when it returns", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({
          choices: [{ message: { content: "halo" }, finish_reason: "stop" }],
          usage: {
            prompt_tokens: 120,
            completion_tokens: 30,
            completion_tokens_details: { reasoning_tokens: 10 },
            cost: 0.0002,
          },
        }),
      ),
    );
    const providers = liveClinicProviders({ firecrawlKey: "x" });
    const answer = await withOrderSpend({ db: d1.db, orderId: "o1" }, () =>
      providers.chat({
        model: WRITER_MODEL,
        user: "tulis",
        maxTokens: 1_000,
        stage: "report",
        purpose: "write",
      }),
    );
    expect(answer.text).toBe("halo");
    const sent = await listRecords<{ purpose: string; boundUsd: number }>(
      d1.db,
      "o1",
      "call",
    );
    const done = await listRecords<{ inputTokens: number; stop: string }>(
      d1.db,
      "o1",
      "call-result",
    );
    expect(sent).toHaveLength(1);
    expect(sent[0].body.purpose).toBe("write");
    expect(sent[0].body.boundUsd).toBeGreaterThan(0);
    expect(done).toHaveLength(1);
    expect(done[0].item).toBe(sent[0].item);
    expect(done[0].body.inputTokens).toBe(120);
    expect(done[0].body.stop).toBe("stop");
  });

  it("leaves a call with no result record when the connection fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("timeout");
      }),
    );
    const providers = liveClinicProviders({ firecrawlKey: "x" });
    await expect(
      withOrderSpend({ db: d1.db, orderId: "o2" }, () =>
        providers.chat({
          model: CHECKER_MODEL,
          user: "cek",
          maxTokens: 1_000,
          stage: "report",
          purpose: "check",
        }),
      ),
    ).rejects.toThrow("timeout");
    expect(await listRecords(d1.db, "o2", "call")).toHaveLength(1);
    expect(await listRecords(d1.db, "o2", "call-result")).toHaveLength(0);
  });
});

describe("the worst case of one order (Spec 030 R-14, AC-03)", () => {
  it("stays at or under USD 5 for every path the code allows", () => {
    expect(orderWorstCaseUsd()).toBeLessThanOrEqual(ORDER_WORST_LIMIT_USD);
  });
  it("grows with the pack, so a larger pack is caught before spending", () => {
    expect(reportWorstCaseUsd({ packChars: 200_000 })).toBeGreaterThan(
      reportWorstCaseUsd({ packChars: REPORT_LIMITS.packChars }),
    );
  });
});

describe("Spec 032 R-10 (PR E3, Fable PR #265): the fakta gate keeps the larger L1 estimate", () => {
  it("sizes a part for the full evidence allowance and 16,000 output tokens: the gate is about USD 7.02 with PR E4's L3 rewrite, under the USD 10 limit", async () => {
    const { FAKTA_REPORT_CALLS_USD, faktaReportNeedUsd, L1_TOKENS } =
      await import("./call-table");
    expect(L1_TOKENS.bagian).toBe(16_000);
    const l1 = FAKTA_REPORT_CALLS_USD.filter((c) =>
      c.step.startsWith("f-l1-"),
    ).reduce((s, c) => s + c.usd, 0);
    // Above the E5 sheet's measured 2.115 until AC-07 measures the calls.
    expect(l1).toBeGreaterThanOrEqual(2.115);
    // PR E4: the draft, its one rewrite and the reader, each the larger of
    // the Spec 032 estimate and the estimate from sizes (until AC-07).
    expect(
      FAKTA_REPORT_CALLS_USD.filter((c) => /^f-l[35]-/.test(c.step)),
    ).toEqual([
      { step: "f-l3-naskah", usd: 0.04 },
      { step: "f-l3-naskah-ulang", usd: 0.04 },
      { step: "f-l5-pembaca", usd: 1.0 },
    ]);
    expect(faktaReportNeedUsd()).toBeCloseTo(7.02, 1);
    expect(faktaReportNeedUsd()).toBeLessThan(10);
  });
});
