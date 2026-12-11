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
import { observedOnText } from "../orders/mail";
import {
  runOrders,
  sendReleasedClinicReport,
  type RunnerDeps,
} from "../orders/runner";
import { ensureOrderNumber, getOrder } from "../orders/store";
import { SpendCapError } from "../spending/provider-spend";
import { usdToUnits } from "../spending/spend-ledger";
import { openFileD1 } from "../spending/sqlite-d1.test-helper";
import { faktaReportNeedUsd } from "./call-table";
import type { BrandPattern } from "./count";
import {
  caseFingerprint,
  faktaCaseStep,
  factBookFor,
  frozenAnswers,
  frozenCaseHolds,
  FrozenCaseError,
  FROZEN_KINDS,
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
import {
  releaseVersion,
  reportRecord,
  resumeFromQueue,
  reviewCard,
} from "./release";
import { existingE5Order } from "./e5-order.test-helper";
import { passChecks } from "./release.test-helper";
import { indonesianDate } from "./report-steps";
import { RECIPE_TEST_DEADLINE_MS, recipeTestLimitUsd } from "./resume";
import { faktaModels } from "./fakta-models";

// These tests run whole synthetic orders end to end (2-5 s each on a busy
// 4-core machine), which leaves no margin under vitest's 5 s default on a
// loaded CI runner. One file-wide limit instead of per-test exceptions.
vi.setConfig({ testTimeout: 20_000 });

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

/** The order route's answer to a test order with these fields. */
function post(body: Record<string, unknown>) {
  return clinicOrderPOST(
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
}

async function order(body: Record<string, unknown>) {
  const response = await post(body);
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
    clinic: {
      providers: () => providers,
      classifyNames: options.classify,
      faktaModels: () => faktaModels(providers),
    },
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

    // R-11: one freeze record, listing the data kinds (and the brand list)
    // and their fingerprint.
    const frozen = (await getRecord<FrozenCase>(
      d1.db,
      orderId,
      "case-frozen",
    ))!;
    expect(
      Object.keys(frozen.kinds).every((k) =>
        (FROZEN_KINDS as readonly string[]).includes(k),
      ),
    ).toBe(true);
    expect(FROZEN_KINDS).toEqual([...RAW_DATA_KINDS, "brands"]);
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
    expect(frozen.kinds["brands"].items).toEqual([""]);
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
    expect(await at("f-l1-call")).toBeGreaterThan(await at("fact-book"));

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

    // The fingerprint covers the saved times the report prints (the day the
    // pages were read): a changed time breaks it.
    const page = (await d1.db
      .prepare(
        "SELECT item, created_at FROM clinic_records WHERE order_id = ?1 AND kind = 'recipe-page' ORDER BY item LIMIT 1",
      )
      .bind(orderId)
      .first<{ item: string; created_at: string }>())!;
    const setPageTime = (at: string) =>
      d1.db
        .prepare(
          "UPDATE clinic_records SET created_at = ?3 WHERE order_id = ?1 AND kind = 'recipe-page' AND item = ?2",
        )
        .bind(orderId, page.item, at)
        .run();
    await setPageTime("2020-01-01T00:00:00.000Z");
    expect(await frozenCaseHolds(d1.db, orderId)).toBe(false);
    await expect(
      readFrozen(d1.db, orderId, frozen, "recipe-page"),
    ).rejects.toBeInstanceOf(FrozenCaseError);
    await setPageTime(page.created_at);
    expect(await frozenCaseHolds(d1.db, orderId)).toBe(true);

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

    // Fable, PR #259: Lanjutkan gives the classifier new tries; the old
    // ones are not counted again (as step errors after a Lanjutkan).
    let after = 0;
    s.d.clinic!.classifyNames = async (input) => {
      after++;
      return storedClassifier(input);
    };
    expect(
      await resumeFromQueue(d1.db, {
        orderId,
        now: clock,
        dailyLimitUnits: usdToUnits(50),
        deadlineMs: RECIPE_TEST_DEADLINE_MS,
      }),
    ).toBe("resumed");
    const resumed = await run(s.d, orderId);
    expect(after).toBe(1);
    expect(resumed.release_reason).toBe("report_done");
    expect(await getRecord(d1.db, orderId, "fact-book")).not.toBeNull();
  });

  it("tries the name forms again after the daily cap refused the call, without counting a try or a step error", async () => {
    const orderId = (await order({ recipe: "fakta" }))!;
    let calls = 0;
    const s = setup({
      classify: async (input) => {
        calls++;
        if (calls <= 4) throw new SpendCapError("limit_reached");
        return storedClassifier(input);
      },
    });
    const o = await run(s.d, orderId);
    expect(o.release_reason).toBe("report_done");
    expect(calls).toBe(5);
    expect(await listRecords(d1.db, orderId, "name-forms-try")).toEqual([]);
    expect(await listRecords(d1.db, orderId, "step-error")).toEqual([]);
  });

  it("shows the name forms on the review card: disputed phrases, their sources, and the main numbers with and without the variants", async () => {
    const orderId = (await order({ recipe: "fakta" }))!;
    // Two phrases with "Nirmala Dental": the first is this clinic, the
    // second is classed another clinic with the same name, which the
    // patterns cannot tell apart, so it is disputed.
    let disputedForm = "";
    const s = setup({
      classify: async ({ candidates }) => {
        let seen = 0;
        return {
          costUsd: 0,
          classes: candidates.map((form) => {
            const holds = /Nirmala Dental/.test(form);
            if (holds) seen++;
            if (holds && seen === 2) {
              disputedForm = form;
              return {
                form,
                class: "klinik_lain" as const,
                name: "Nirmala Dental",
              };
            }
            return {
              form,
              class: "klinik_ini" as const,
              name: holds ? "Nirmala Dental" : form,
            };
          }),
        };
      },
    });
    const done = await run(s.d, orderId);
    expect(done.release_reason).toBe("report_done");
    expect(disputedForm).not.toBe("");
    const card = (await reviewCard(d1.db, {
      orderNumber: await ensureOrderNumber(d1.db, done),
      environment: "production",
      mode: "synthetic",
    }))!;
    const nf = card.nameForms!;
    expect(nf.forms.length).toBeGreaterThan(0);
    expect(nf.classes.some((c) => c.class === "klinik_lain")).toBe(true);
    expect(nf.disputed).toHaveLength(1);
    expect(nf.dropped).toBe(0);
    const d = nf.disputed[0];
    expect(d.form).toBe(disputedForm);
    expect(d.class).toBe("klinik_lain");
    expect(d.counted).toBe(true);
    expect(d.sources.length).toBeGreaterThan(0);
    expect(d.sources.every((id) => /^(C|G)-|^situs:/.test(id))).toBe(true);
    expect(d.countedIn.every((id) => d.sources.includes(id))).toBe(true);
    // The main numbers, with every form and with the name as entered only;
    // the first is what the fact book holds.
    const facts = (await getRecord<{ facts: Record<string, Fact> }>(
      d1.db,
      orderId,
      "fact-book",
    ))!.facts;
    expect(nf.main.map((m) => m.key)).toEqual([
      "chatgpt.tanpa_nama.sendiri",
      "google.tanpa_nama.sendiri",
      "chatgpt.bernama.sendiri",
      "google.bernama.sendiri",
    ]);
    for (const m of nf.main) {
      expect(m.withVariants).toEqual([facts[m.key].x, facts[m.key].y]);
      expect(m.nameOnly[1]).toBe(m.withVariants[1]);
      expect(m.nameOnly[0]).toBeLessThanOrEqual(m.withVariants[0]);
    }
  });
});

describe("the frozen case is checked when the name forms and the report steps start, and after every Lanjutkan (Spec 032 R-11, PR E1)", () => {
  const frozenNow = async (orderId: string) =>
    (await getRecord(d1.db, orderId, "case-frozen")) !== null;
  const setBrands = (orderId: string) =>
    d1.db
      .prepare(
        "UPDATE clinic_records SET body = ?2 WHERE order_id = ?1 AND kind = 'brands'",
      )
      .bind(
        orderId,
        JSON.stringify({
          own: "nirmala",
          brands: [{ brand: "Merek Baru", pattern: "merek\\s+baru" }],
        }),
      )
      .run();
  const setAskTime = (orderId: string) =>
    d1.db
      .prepare(
        `UPDATE clinic_records SET created_at = '2020-01-01T00:00:00.000Z'
         WHERE order_id = ?1 AND kind = 'ask-chatgpt'
           AND item = (SELECT MIN(item) FROM clinic_records
                       WHERE order_id = ?1 AND kind = 'ask-chatgpt')`,
      )
      .bind(orderId)
      .run();

  for (const [what, change] of [
    ["the brand list", setBrands],
    ["the date an answer was asked", setAskTime],
  ] as const)
    it(`stops with case_changed, before the name form call, when ${what} changes after the freeze`, async () => {
      const orderId = (await order({ recipe: "fakta" }))!;
      let classified = 0;
      const s = setup({
        classify: async (input) => {
          classified++;
          return storedClassifier(input);
        },
      });
      await run(s.d, orderId, () => frozenNow(orderId));
      const calls = s.modelCalls().length;
      await change(orderId);
      const o = await run(s.d, orderId);
      expect(o.release_status).toBe("awaiting");
      expect(o.release_reason).toBe("case_changed");
      expect(o.failure_code).toBeNull();
      expect(classified).toBe(0);
      expect(s.modelCalls().length).toBe(calls);
      const kinds = await kindsOf(orderId);
      expect(kinds).not.toContain("name-forms");
      expect(kinds).not.toContain("fact-book");
    });

  it("checks again when the report steps start: a change after the fact book stops the order before L1", async () => {
    const orderId = (await order({ recipe: "fakta" }))!;
    const s = setup({ classify: storedClassifier });
    const reporting = await run(
      s.d,
      orderId,
      async () => (await getOrder(d1.db, orderId))?.state === "reporting",
    );
    expect(reporting.state).toBe("reporting");
    expect(await getRecord(d1.db, orderId, "fact-book")).not.toBeNull();
    const calls = s.modelCalls().length;
    await setBrands(orderId);
    const o = await run(s.d, orderId);
    expect(o.release_reason).toBe("case_changed");
    expect(s.modelCalls().length).toBe(calls);
    expect((await kindsOf(orderId)).some((k) => k.startsWith("r-l1"))).toBe(
      false,
    );
  });

  it("checks again after Lanjutkan: a brand change while waiting stops the order before the classifier is called again", async () => {
    const orderId = (await order({ recipe: "fakta" }))!;
    let tries = 0;
    const s = setup({
      classify: async () => {
        tries++;
        throw new Error("classifier down");
      },
    });
    const waiting = await run(s.d, orderId);
    expect(waiting.release_reason).toBe("name_forms_failed");
    expect(tries).toBe(3);
    await setBrands(orderId);
    clock = new Date(clock.getTime() + 61_000);
    expect(
      await resumeFromQueue(d1.db, {
        orderId,
        now: clock,
        dailyLimitUnits: usdToUnits(50),
        deadlineMs: RECIPE_TEST_DEADLINE_MS,
      }),
    ).toBe("resumed");
    const o = await run(s.d, orderId);
    expect(o.release_reason).toBe("case_changed");
    expect(tries).toBe(3);
  });

  it("checks again after Lanjutkan in the report steps: a brand change while waiting stops the order before the next report call", async () => {
    const orderId = (await order({ recipe: "fakta" }))!;
    let failing = false;
    let reportCalls = 0;
    const s = setup({
      classify: storedClassifier,
      replace: (base) => ({
        analyst: async (call) => {
          if (call.purpose !== "brands") {
            reportCalls++;
            if (failing) throw new Error("report model down");
          }
          return base.analyst(call);
        },
        chat: async (call) => {
          if (call.purpose !== "name-forms" && call.purpose !== "logos") {
            reportCalls++;
            if (failing) throw new Error("report model down");
          }
          return base.chat(call);
        },
      }),
    });
    await run(
      s.d,
      orderId,
      async () => (await getOrder(d1.db, orderId))?.state === "reporting",
    );
    failing = true;
    const waiting = await run(s.d, orderId);
    expect(waiting.state).toBe("reporting");
    expect(waiting.release_reason).toBe("clinic_step_failed");
    // The report steps started, so the case was checked once there.
    expect(
      (await listRecords(d1.db, orderId, "case-check")).some((r) =>
        r.item.startsWith("report "),
      ),
    ).toBe(true);
    await setBrands(orderId);
    failing = false;
    const before = reportCalls;
    clock = new Date(clock.getTime() + 61_000);
    expect(
      await resumeFromQueue(d1.db, {
        orderId,
        now: clock,
        dailyLimitUnits: usdToUnits(50),
        deadlineMs: RECIPE_TEST_DEADLINE_MS,
      }),
    ).toBe("resumed");
    const o = await run(s.d, orderId);
    expect(o.release_reason).toBe("case_changed");
    expect(reportCalls).toBe(before);
    expect(await getRecord(d1.db, orderId, "report")).toBeNull();
  });

  it("deleting one answer before the freeze lowers the denominator (AC-03)", async () => {
    const intakeOf = async (orderId: string) =>
      parseClinicIntake((await getOrder(d1.db, orderId))!.intake_json)!;
    const factsOf = async (orderId: string) =>
      (await getRecord<{ facts: Record<string, Fact> }>(
        d1.db,
        orderId,
        "fact-book",
      ))!.facts;

    const full = (await order({ recipe: "fakta" }))!;
    const s = setup({ classify: storedClassifier });
    await run(
      s.d,
      full,
      async () => (await getRecord(d1.db, full, "fact-book")) !== null,
    );
    const code = (await listRecords(d1.db, full, "ask-chatgpt"))[0].item.split(
      "-",
    )[0];
    const before = (await factsOf(full))[`chatgpt.${code}.sendiri`];

    const less = (await order({ recipe: "fakta", email: "lain@example.com" }))!;
    const s2 = setup({ classify: storedClassifier });
    // Every data record is saved; the next step would freeze the case.
    await run(
      s2.d,
      less,
      async () =>
        (await getRecord(d1.db, less, "recipe-evidence")) !== null &&
        !(await frozenNow(less)),
    );
    expect(await frozenNow(less)).toBe(false);
    await d1.db
      .prepare(
        "DELETE FROM clinic_records WHERE order_id = ?1 AND kind = 'ask-chatgpt' AND item = ?2",
      )
      .bind(less, `${code}-1`)
      .run();
    // The case steps themselves, so the data steps do not ask again.
    const deps = {
      db: d1.db,
      now: () => clock,
      providers: syntheticClinicProviders({
        name: "Nirmala Dental",
        area: "Depok",
      }),
      classify: storedClassifier,
    };
    const intake = await intakeOf(less);
    for (let i = 0; i < 10; i++) {
      const step = await faktaCaseStep(deps, { orderId: less, intake });
      expect(step?.failed).toBeUndefined();
      if (!step) break;
    }
    const frozen = (await getRecord<FrozenCase>(d1.db, less, "case-frozen"))!;
    expect(frozen.kinds["ask-chatgpt"].items).not.toContain(`${code}-1`);
    const after = (await factsOf(less))[`chatgpt.${code}.sendiri`];
    expect(after.y).toBe(before.y - 1);
    expect(after.ids).not.toContain(`C-${code}-1`);
  });
});

describe("a fakta order run from a stored order (Spec 032 R-13)", () => {
  /** A stored test order: an E5 order whose data steps are complete. New
   * E5 orders are refused since PR 5, so it is one made before that. */
  async function storedOrder() {
    const id = await existingE5Order(d1.db, { email: EMAIL, now: clock });
    const s = setup();
    const o = await run(
      s.d,
      id,
      async () => (await getOrder(d1.db, id))?.state === "reporting",
    );
    expect(o.state).toBe("reporting");
    return { id, number: await ensureOrderNumber(d1.db, o) };
  }

  // Spec 032 PR E5b (task D): in live mode a fakta order starts only for
  // AC-07: from a stored order's data, with the founder's switch on, and
  // the test pass code. No order is run here: nothing is called.
  it("in live mode, starts a fakta order only from a stored order and only while the AC-07 switch is on", async () => {
    const source = await storedOrder();
    await d1.db
      .prepare("UPDATE orders SET mode = 'live' WHERE id = ?1")
      .bind(source.id)
      .run();
    vi.stubEnv("NUAVE_AUDIT_MODE", "live");
    vi.stubEnv("NUAVE_PROVIDER", "openai");
    vi.stubEnv("OPENAI_API_KEY", "offline-test-key");
    vi.stubEnv("CHEAPERINFERENCE_API_KEY", "offline-test-key");
    vi.stubEnv("RESEND_API_KEY", "offline-test-resend-key");
    vi.stubEnv("NUAVE_MAIL_FROM", "Nuave <laporan@nuave.test>");
    vi.stubEnv("MIDTRANS_SERVER_KEY", "offline-test-midtrans-key");
    vi.stubEnv("MIDTRANS_IS_PRODUCTION", "false");
    vi.stubEnv("NUAVE_FOUNDER_ALERT_EMAIL", "founder@nuave.test");
    vi.stubEnv("NUAVE_ORDER_EMAIL_ALLOWLIST", EMAIL);
    const count = async () =>
      (await d1.db
        .prepare("SELECT COUNT(*) AS n FROM orders WHERE 1 = ?1")
        .bind(1)
        .first<{ n: number }>())!.n;
    const before = await count();
    // Switch off: refused, with or without a stored order.
    vi.stubEnv("NUAVE_FAKTA_AC07", "");
    expect(
      await order({ recipe: "fakta", from_order: source.number }),
    ).toBeNull();
    vi.stubEnv("NUAVE_FAKTA_AC07", "yes");
    expect(
      await order({ recipe: "fakta", from_order: source.number }),
    ).toBeNull();
    // Switch on: a fresh fakta order (data calls) is still refused.
    vi.stubEnv("NUAVE_FAKTA_AC07", "on");
    expect(await order({ recipe: "fakta" })).toBeNull();
    // A wrong test code is refused too.
    expect(
      await order({
        recipe: "fakta",
        from_order: source.number,
        test_pass_code: "x".repeat(30),
      }),
    ).toBeNull();
    expect(await count()).toBe(before);
    // From the stored order, with the code: a new live fakta test order.
    const id = (await order({ recipe: "fakta", from_order: source.number }))!;
    const created = (await getOrder(d1.db, id))!;
    expect(created.mode).toBe("live");
    expect(created.payment_kind).toBe("test");
    expect(parseClinicIntake(created.intake_json)?.recipe).toBe("fakta");
    expect(await getRecord(d1.db, id, "source-order")).not.toBeNull();
    expect(
      vi.mocked(globalThis.fetch as (...a: unknown[]) => unknown),
    ).not.toHaveBeenCalled();
  });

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

  // Fable and Astra, PR #259: the evidence pack, Lampiran B and the email
  // after Kirim show the day the stored order's answers were asked and its
  // pages read, not the day the new order runs.
  it("shows the stored order's dates in the evidence pack, Lampiran B and the release email, on a later day", async () => {
    const source = await storedOrder();
    // The stored order observed nine days before the new order runs.
    await d1.db
      .prepare(
        "UPDATE clinic_records SET created_at = strftime('%Y-%m-%dT%H:%M:%fZ', created_at, '-9 days') WHERE order_id = ?1",
      )
      .bind(source.id)
      .run();
    const askedAt = (await firstRecordAt(d1.db, source.id, "ask-chatgpt"))!;
    const readAt = (await firstRecordAt(d1.db, source.id, "recipe-page"))!;
    const day = (d: Date) => d.toISOString().slice(0, 10);
    expect(day(clock)).not.toBe(day(askedAt));
    expect(day(clock)).not.toBe(day(readAt));
    const orderId = (await order({
      recipe: "fakta",
      from_order: source.number,
    }))!;
    const s = setup({ classify: storedClassifier });
    const done = await run(s.d, orderId);
    expect(done.release_reason).toBe("report_done");

    const pack = JSON.stringify(
      await getRecord(d1.db, orderId, "recipe-evidence"),
    );
    expect(pack).toContain(`Halaman dibaca: ${day(readAt)}`);
    expect(pack).toContain(
      `Jawaban ChatGPT dan Google diambil: ${day(askedAt)}`,
    );
    expect(pack).not.toContain(`Halaman dibaca: ${day(clock)}`);

    const record = (await reportRecord(d1.db, orderId))!;
    expect(record.report.markdown).toContain(
      `seperti yang kami terima pada ${indonesianDate(askedAt)}.`,
    );
    expect(record.report.markdown).not.toContain(
      `seperti yang kami terima pada ${indonesianDate(clock)}.`,
    );

    // Kirim, then the one email to the recipient.
    expect(
      await releaseVersion(d1.db, {
        orderId,
        // The E5 report half has no R-08 result (PR E5 moves fakta orders
        // off it): passed here, with its PDF opened.
        version: await passChecks(d1.db, orderId, clock),
        now: clock,
      }),
    ).toBe("released");
    const mail = mailbox();
    expect(
      await sendReleasedClinicReport({ ...s.d, sender: mail.sender }, orderId),
    ).toBe("delivered");
    const email = mail.sent.filter((m) => m.to === EMAIL);
    expect(email).toHaveLength(1);
    expect(email[0].text).toContain(
      `Jawaban diamati pada ${observedOnText(askedAt.toISOString())}.`,
    );
    expect(email[0].text).not.toContain(
      `Jawaban diamati pada ${observedOnText(clock.toISOString())}.`,
    );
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
    // from_order is only for fakta orders: with any other recipe, or none,
    // it is refused, never ignored for a full paid order. With e5, the
    // refusal of new E5 orders (PR 5) answers first, before the from_order
    // guard; with no recipe, the from_order guard refuses it.
    const e5 = await post({ recipe: "e5", from_order: source.number });
    expect(e5.status).toBe(400);
    expect(await e5.json()).toMatchObject({ code: "RECIPE_CLOSED" });
    expect(await order({ from_order: source.number })).toBeNull();
  });

  it("is a new chain with its own test limit, whatever the stored order spent", () => {
    expect(recipeTestLimitUsd({ dailyLimitUsd: 50 })).toBe(10);
    expect(
      recipeTestLimitUsd({ dailyLimitUsd: 50, carriedOnSpentUsd: 7 }),
    ).toBe(3);
    expect(recipeTestLimitUsd({ dailyLimitUsd: 8 })).toBe(8);
  });
});
