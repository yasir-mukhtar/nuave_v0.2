// @vitest-environment node
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getCloudflareContext: vi.fn() }));
vi.mock("@opennextjs/cloudflare", () => ({
  getCloudflareContext: mocks.getCloudflareContext,
}));

import { POST as clinicOrderPOST } from "../../app/api/clinic-orders/route";
import { generateSyntheticLocalReport } from "../audit/local-direct-ten-audit";
import { syntheticCheckSend } from "../checks/synthetic";
import { mailbox } from "../orders/orders.test-helper";
import { runOrders, type RunnerDeps } from "../orders/runner";
import { ensureOrderNumber, getOrder } from "../orders/store";
import { usdToUnits } from "../spending/spend-ledger";
import { openFileD1 } from "../spending/sqlite-d1.test-helper";
import { faktaReportNeedUsd } from "./call-table";
import type { BrandPattern } from "./count";
import {
  caseFingerprint,
  factBookFor,
  frozenAnswers,
  frozenCaseHolds,
  FrozenCaseError,
  RAW_DATA_KINDS,
  readFrozen,
  type FrozenCase,
} from "./fakta-case";
import type { Fact } from "./fact-book";
import { parseClinicIntake } from "./intake";
import type { NameFormClassifier, NameFormsRecord } from "./name-forms";
import type { ClinicProviders } from "./providers";
import { syntheticClinicProviders } from "./providers-synthetic";
import { firstRecordAt, getRecord, listRecords } from "./records";
import { resumeFromQueue } from "./release";
import { RECIPE_TEST_DEADLINE_MS, recipeTestLimitUsd } from "./resume";

// Spec 032 PR D (R-03, R-04, R-10, R-11, R-13): a fakta test order from the
// test entry (the real route) through the real runner to its fact book, on
// the sqlite D1 helper. DataForSEO, Firecrawl and the models are recording
// doubles: every attempted call is counted. No network.

const TEST_CODE = "test-pass-code-of-at-least-24-chars";
const EMAIL = "owner@example.com";
const allow = { limit: async () => ({ success: true }) };
/** The provider calls that reach DataForSEO or Firecrawl. */
const DATA_CALL =
  /^(siteMap|plain|rendered|markdown|searchVolume|businessInfo)\b/;

let dir: string;
let d1: ReturnType<typeof openFileD1>;
let clock: Date;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "nuave-fakta-"));
  d1 = openFileD1(join(dir, "orders.sqlite"));
  clock = new Date();
  mocks.getCloudflareContext.mockReturnValue({
    env: { SPEND_DB: d1.db, ORDER_CREATE_CALLER_RATE_LIMITER: allow },
  });
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => {
      throw new Error("no network in this test");
    }),
  );
  vi.stubEnv("NUAVE_NEW_AUDIT_ENABLED", "true");
  vi.stubEnv("NUAVE_AUDIT_MODE", "synthetic");
  vi.stubEnv("NUAVE_ENVIRONMENT", "production");
  vi.stubEnv("NUAVE_TEST_PASS_CODE", TEST_CODE);
  vi.stubEnv("NUAVE_ORDER_SPEND_LIMIT_USD", "");
  vi.stubEnv("NUAVE_DAILY_SPEND_LIMIT_USD", "");
});
afterEach(() => {
  d1.close();
  rmSync(dir, { recursive: true, force: true });
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  mocks.getCloudflareContext.mockReset();
});

async function order(body: Record<string, unknown>) {
  const response = await clinicOrderPOST(
    new Request("https://nuave.test/api/clinic-orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        test_pass_code: TEST_CODE,
        website: "https://nirmala.test/",
        name: "Nirmala Dental",
        area: "depok",
        email: EMAIL,
        ...body,
      }),
    }),
  );
  if (response.status !== 200) return null;
  return ((await response.json()) as { order_id: string }).order_id;
}

/** Recording doubles for every outside call. */
function setup(
  options: {
    classify?: NameFormClassifier;
    replace?: (base: ClinicProviders) => Partial<ClinicProviders>;
  } = {},
) {
  const base = syntheticClinicProviders({
    name: "Nirmala Dental",
    area: "Depok",
  });
  const providers: ClinicProviders = {
    ...base,
    ...(options.replace?.(base) ?? {}),
  };
  const checks: string[] = [];
  const d: RunnerDeps = {
    db: d1.db,
    environment: "production",
    mode: "synthetic",
    siteOrigin: "https://v2.nuave.test",
    now: () => clock,
    execute: async () => {
      throw new Error("a clinic order never calls the one-source path");
    },
    generateReport: generateSyntheticLocalReport,
    checks: {
      send: async (input) => {
        checks.push(input.source);
        return syntheticCheckSend({ ...input, now: clock });
      },
    },
    clinic: { providers: () => providers, classifyNames: options.classify },
    sender: mailbox().sender,
    sleep: async () => {},
    payments: {
      midtrans: null,
      limitUnits: null,
      dailyLimitUnits: null,
      founderEmail: "founder@nuave.test",
    },
  };
  return {
    d,
    /** DataForSEO (asks, volume, profiles) and Firecrawl calls so far. */
    dataCalls: () => [
      ...checks,
      ...base.calls.filter((c) => DATA_CALL.test(c)),
    ],
    modelCalls: () => base.calls.filter((c) => /^(chat|analyst)\b/.test(c)),
  };
}

/** Runs until the order waits for the founder, ends, or `until` holds. */
async function run(
  d: RunnerDeps,
  orderId: string,
  until: () => Promise<boolean> = async () => false,
) {
  for (let i = 0; i < 200; i++) {
    if (await until()) break;
    await runOrders(d);
    clock = new Date(clock.getTime() + 61_000);
    const o = await getOrder(d1.db, orderId);
    if (
      o?.release_status ||
      (o?.state !== "running" && o?.state !== "reporting")
    )
      break;
  }
  return (await getOrder(d1.db, orderId))!;
}

/** A synthetic order has no hold; this gives it one of `usd`. */
async function hold(orderId: string, usd: number) {
  await d1.db
    .prepare(
      `INSERT INTO provider_spend (id, day, status, provider, stage, reserved_units,
         held_units, created_at, kind, order_id, test)
       VALUES (?1, ?2, 'reserved', 'nuave', 'order_hold', ?3, ?3, ?4, 'order_hold', ?5, 1)`,
    )
    .bind(
      crypto.randomUUID(),
      clock.toISOString().slice(0, 10),
      usdToUnits(usd),
      clock.toISOString(),
      orderId,
    )
    .run();
}

async function spend(orderId: string, usd: number) {
  await d1.db
    .prepare(
      `INSERT INTO provider_spend (id, day, status, provider, stage, reserved_units,
         held_units, created_at, kind, order_id, test)
       VALUES (?1, ?2, 'settled', 'anthropic', 'observation', ?3, ?3, ?4, 'order_call', ?5, 1)`,
    )
    .bind(
      crypto.randomUUID(),
      clock.toISOString().slice(0, 10),
      usdToUnits(usd),
      clock.toISOString(),
      orderId,
    )
    .run();
}

const kindsOf = async (orderId: string) =>
  (
    await d1.db
      .prepare(
        "SELECT DISTINCT kind FROM clinic_records WHERE order_id = ?1 ORDER BY kind",
      )
      .bind(orderId)
      .all<{ kind: string }>()
  ).results.map((r) => r.kind);

const ledgerRows = async (orderId: string, kind = "order_call") =>
  (
    await d1.db
      .prepare(
        "SELECT provider FROM provider_spend WHERE order_id = ?1 AND kind = ?2",
      )
      .bind(orderId, kind)
      .all<{ provider: string }>()
  ).results;

/** A stored classifier: every phrase is this clinic. */
const storedClassifier: NameFormClassifier = async ({ candidates }) => ({
  classes: candidates.map((form) => ({
    form,
    class: "klinik_ini",
    name: form,
  })),
  costUsd: 0,
});

describe("the fakta case (Spec 032 R-11, R-03, R-04)", () => {
  it("freezes the data, builds the name forms and the fact book, then runs the report half", async () => {
    const orderId = (await order({ recipe: "fakta" }))!;
    let classified: string[] = [];
    const s = setup({
      classify: async (input) => {
        classified = input.candidates;
        return storedClassifier(input);
      },
    });
    const done = await run(s.d, orderId);
    expect(done.release_reason).toBe("report_done");

    // R-11: one freeze record, listing the data kinds and their fingerprint.
    const frozen = (await getRecord<FrozenCase>(
      d1.db,
      orderId,
      "case-frozen",
    ))!;
    expect(
      Object.keys(frozen.kinds).every((k) =>
        (RAW_DATA_KINDS as readonly string[]).includes(k),
      ),
    ).toBe(true);
    expect(Object.keys(frozen.kinds)).toEqual(
      expect.arrayContaining([
        "questions",
        "ask-chatgpt",
        "ask-google",
        "page",
        "site-pages",
        "recipe-page",
        "recipe-parse",
      ]),
    );
    expect(frozen.kinds["ask-chatgpt"].items).toHaveLength(90);
    expect(frozen.kinds["questions"].items).toEqual([""]);
    expect(frozen.kinds["brands"]).toBeUndefined();
    expect(frozen.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect((await caseFingerprint(d1.db, orderId, clock)).sha256).toBe(
      frozen.sha256,
    );
    expect(await frozenCaseHolds(d1.db, orderId)).toBe(true);
    // The freeze comes after every data record and before the report half.
    const at = async (kind: string) =>
      (await firstRecordAt(d1.db, orderId, kind))!.getTime();
    expect(await at("case-frozen")).toBeGreaterThanOrEqual(
      await at("recipe-evidence"),
    );
    expect(await at("r-l1-plan")).toBeGreaterThan(await at("fact-book"));

    // R-03: harvested from the answers; the stored list made the forms.
    expect(classified.length).toBeGreaterThan(0);
    expect(classified.every((c) => /nirmala/i.test(c))).toBe(true);
    const forms = (await getRecord<NameFormsRecord>(
      d1.db,
      orderId,
      "name-forms",
    ))!;
    expect(forms.own.forms.length).toBeGreaterThan(0);
    expect(forms.conflicts).toEqual([]);

    // R-04: the saved fact book is exactly buildFactBook on the frozen case.
    const saved = (await getRecord<{
      caseSha256: string;
      facts: Record<string, Fact>;
    }>(d1.db, orderId, "fact-book"))!;
    const brands = (await getRecord<{ own: string; brands: BrandPattern[] }>(
      d1.db,
      orderId,
      "brands",
    ))!;
    const book = factBookFor({
      ...(await frozenAnswers(d1.db, orderId, frozen)),
      own: forms.own,
      brands,
    });
    expect(saved.facts).toEqual(book.facts);
    expect(saved.caseSha256).toBe(frozen.sha256);
    expect(saved.facts["google.bernama.sendiri"].x).toBeGreaterThan(0);

    // A changed data record breaks the fingerprint.
    await d1.db
      .prepare(
        "UPDATE clinic_records SET body = '{\"result\":null}' WHERE order_id = ?1 AND kind = 'ask-google' AND item = 'N1-1'",
      )
      .bind(orderId)
      .run();
    expect(await frozenCaseHolds(d1.db, orderId)).toBe(false);
    await expect(
      readFrozen(d1.db, orderId, frozen, "ask-google"),
    ).rejects.toBeInstanceOf(FrozenCaseError);
  });

  it("waits for the founder (budget_short) at the freeze, before L1, and Lanjutkan raises the limit once", async () => {
    const orderId = (await order({ recipe: "fakta" }))!;
    await hold(orderId, 10);
    const s = setup({ classify: storedClassifier });
    await run(
      s.d,
      orderId,
      async () => (await getRecord(d1.db, orderId, "case-frozen")) !== null,
    );
    // The data half spent nearly all of it.
    await spend(orderId, 10 - faktaReportNeedUsd() + 0.5);
    const waiting = await run(s.d, orderId);
    expect(waiting.state).toBe("running");
    expect(waiting.release_status).toBe("awaiting");
    expect(waiting.release_reason).toBe("budget_short");
    expect(waiting.failure_code).toBeNull();
    expect(
      await listRecords(d1.db, orderId, "report-budget-short"),
    ).toHaveLength(1);
    const kinds = await kindsOf(orderId);
    expect(kinds).not.toContain("name-forms");
    expect(kinds.some((k) => k.startsWith("r-l1"))).toBe(false);
    const calls = s.modelCalls().length;
    await run(s.d, orderId);
    expect(s.modelCalls().length).toBe(calls);

    expect(
      await resumeFromQueue(d1.db, {
        orderId,
        now: clock,
        dailyLimitUnits: usdToUnits(50),
        deadlineMs: RECIPE_TEST_DEADLINE_MS,
      }),
    ).toBe("resumed");
    const after = await run(s.d, orderId);
    expect(after.release_reason).toBe("report_done");
    expect(after.release_extra_usd).toBe(10);
    expect(await getRecord(d1.db, orderId, "fact-book")).not.toBeNull();
  });

  it("waits for the founder when the name form classifier keeps failing, never fails", async () => {
    const orderId = (await order({ recipe: "fakta" }))!;
    let tries = 0;
    const s = setup({
      classify: async () => {
        tries++;
        throw new Error("classifier down");
      },
    });
    const o = await run(s.d, orderId);
    expect(o.release_reason).toBe("name_forms_failed");
    expect(o.failure_code).toBeNull();
    expect(tries).toBe(3);
    expect(await getRecord(d1.db, orderId, "fact-book")).toBeNull();
  });
});

describe("a fakta order run from a stored order (Spec 032 R-13)", () => {
  /** A stored test order: an E5 order whose data steps are complete. */
  async function storedOrder() {
    const id = (await order({ recipe: "e5" }))!;
    const s = setup();
    const o = await run(
      s.d,
      id,
      async () => (await getOrder(d1.db, id))?.state === "reporting",
    );
    expect(o.state).toBe("reporting");
    return { id, number: await ensureOrderNumber(d1.db, o) };
  }

  it("copies only the raw data, keeps the observation date, and calls no data provider", async () => {
    const source = await storedOrder();
    const orderId = (await order({
      recipe: "fakta",
      from_order: source.number,
      name: "Lain",
      website: "https://lain.test/",
    }))!;
    expect(orderId).not.toBe(source.id);
    const created = (await getOrder(d1.db, orderId))!;
    // The stored order's clinic, as a fakta order; a new order number.
    const intake = parseClinicIntake(created.intake_json)!;
    expect(intake.recipe).toBe("fakta");
    expect(intake.name).toBe("Nirmala Dental");
    expect(intake.website).toBe("https://nirmala.test/");

    // Only raw data (and the note of where it came from) before it runs.
    const copied = await kindsOf(orderId);
    expect(
      copied
        .filter((k) => k !== "source-order")
        .every((k) => (RAW_DATA_KINDS as readonly string[]).includes(k)),
    ).toBe(true);
    for (const kind of [
      "brands",
      "counts",
      "recipe-evidence",
      "name-forms",
      "fact-book",
      "case-frozen",
    ])
      expect(copied).not.toContain(kind);
    expect(copied).toEqual(
      expect.arrayContaining([
        "questions",
        "ask-chatgpt",
        "ask-google",
        "page",
        "site-map",
        "site-pages",
        "site-facts",
        "profiles",
        "search-volume",
        "logos",
        "recipe-pages",
        "recipe-page",
        "recipe-parse",
      ]),
    );
    const sourceAsked = await firstRecordAt(d1.db, source.id, "ask-chatgpt");

    const s = setup({ classify: storedClassifier });
    const done = await run(s.d, orderId);
    expect(done.release_reason).toBe("report_done");
    // Zero DataForSEO or Firecrawl calls, attempted or booked.
    expect(s.dataCalls()).toEqual([]);
    expect(
      (await ledgerRows(orderId)).filter((r) =>
        /dataforseo|firecrawl/i.test(r.provider),
      ),
    ).toEqual([]);
    // The observation date is the stored order's.
    expect(await firstRecordAt(d1.db, orderId, "ask-chatgpt")).toEqual(
      sourceAsked,
    );
    // The numbers come from the stored answers: every id names an answer
    // of the stored order that mentions the clinic.
    const facts = (await getRecord<{ facts: Record<string, Fact> }>(
      d1.db,
      orderId,
      "fact-book",
    ))!.facts;
    const own = facts["google.bernama.sendiri"];
    expect(own.x).toBeGreaterThan(0);
    for (const id of own.ids) {
      const [, code, repeat] = id.split("-");
      const ask = await getRecord<{
        result: { items: Array<{ markdown?: string }> };
      }>(d1.db, source.id, "ask-google", `${code}-${repeat}`);
      expect(JSON.stringify(ask)).toContain("Nirmala Dental");
    }
    const sourceOrder = await getRecord<{ order_number: string }>(
      d1.db,
      orderId,
      "source-order",
    );
    expect(sourceOrder?.order_number).toBe(source.number);
  });

  it("waits for the founder, without any call, when a stored page is missing", async () => {
    const source = await storedOrder();
    await d1.db
      .prepare(
        "DELETE FROM clinic_records WHERE order_id = ?1 AND kind = 'page' AND item = '001'",
      )
      .bind(source.id)
      .run();
    const orderId = (await order({
      recipe: "fakta",
      from_order: source.number,
    }))!;
    const s = setup({ classify: storedClassifier });
    const o = await run(s.d, orderId);
    expect(o.release_status).toBe("awaiting");
    expect(o.release_reason).toBe("stored_data_incomplete");
    expect(o.failure_code).toBeNull();
    expect(s.dataCalls()).toEqual([]);
    expect(s.modelCalls()).toEqual([]);
  });

  it("waits for the founder before its first model call when its room is too small", async () => {
    const source = await storedOrder();
    const orderId = (await order({
      recipe: "fakta",
      from_order: source.number,
    }))!;
    await hold(orderId, 2);
    const s = setup({ classify: storedClassifier });
    const o = await run(s.d, orderId);
    expect(o.release_reason).toBe("budget_short");
    expect(s.dataCalls()).toEqual([]);
    expect(s.modelCalls()).toEqual([]);
    expect(await ledgerRows(orderId)).toEqual([]);
  });

  it("refuses a source of another email, or one whose data steps are not complete", async () => {
    const source = await storedOrder();
    expect(
      await order({
        recipe: "fakta",
        from_order: source.number,
        email: "lain@example.com",
      }),
    ).toBeNull();
    await d1.db
      .prepare(
        "DELETE FROM clinic_records WHERE order_id = ?1 AND kind = 'logos'",
      )
      .bind(source.id)
      .run();
    expect(
      await order({ recipe: "fakta", from_order: source.number }),
    ).toBeNull();
    // from_order is only for fakta orders.
    const e5 = await order({ recipe: "e5", from_order: source.number });
    expect(await kindsOf(e5!)).toEqual([]);
  });

  it("is a new chain with its own test limit, whatever the stored order spent", () => {
    expect(recipeTestLimitUsd({ dailyLimitUsd: 50 })).toBe(10);
    expect(
      recipeTestLimitUsd({ dailyLimitUsd: 50, carriedOnSpentUsd: 7 }),
    ).toBe(3);
    expect(recipeTestLimitUsd({ dailyLimitUsd: 8 })).toBe(8);
  });
});
