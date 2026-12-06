import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { generateSyntheticLocalReport } from "../audit/local-direct-ten-audit";
import { syntheticCheckSend } from "../checks/synthetic";
import { mailbox, makeOrder, T0 } from "../orders/orders.test-helper";
import { runOrders, type RunnerDeps } from "../orders/runner";
import { ordersDueForPurge } from "../orders/retention";
import { approveOrder, getOrder, type OrderMode } from "../orders/store";
import { SpendCapError } from "../spending/provider-spend";
import {
  reserveOrderCall,
  SpendLedgerError,
  usdToUnits,
} from "../spending/spend-ledger";
import { openFileD1 } from "../spending/sqlite-d1.test-helper";
import { clinicArea } from "./areas";
import {
  clinicIntakeJson,
  parseClinicIntake,
  usesE5Steps,
  usesReleaseQueue,
} from "./intake";
import type { ClinicProviders } from "./providers";
import { syntheticClinicProviders } from "./providers-synthetic";
import { getRecord } from "./records";
import {
  closeFromQueue,
  queueForFounder,
  resumeFromQueue,
  reviewCard,
  sendToWorkshop,
} from "./release";
import { RECIPE_TEST_DEADLINE_MS } from "./resume";
import { faktaModels } from "./fakta-models";

// These tests run whole synthetic orders end to end (2-5 s each on a busy
// 4-core machine), which leaves no margin under vitest's 5 s default on a
// loaded CI runner. One file-wide limit instead of per-test exceptions.
vi.setConfig({ testTimeout: 20_000 });

// Spec 032 AC-05 (PR A): a `fakta` recipe test order waits for the founder
// ("menunggu Yasir") instead of failing or being sent. The real runner, the
// real migrations on the sqlite D1 helper, synthetic providers. No network.

let dir: string;
let d1: ReturnType<typeof openFileD1>;
let clock: Date;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "nuave-release-"));
  d1 = openFileD1(join(dir, "orders.sqlite"));
  clock = T0;
});
afterEach(() => {
  d1.close();
  rmSync(dir, { recursive: true, force: true });
});

const DEPOK = clinicArea("depok")!;
const FOUNDER = "founder@nuave.test";

async function faktaOrder(
  options: { mode?: OrderMode; limitUsd?: number; dailyLimitUsd?: number } = {},
) {
  const mode = options.mode ?? "synthetic";
  const orderId = await makeOrder(d1.db, {
    now: clock,
    mode,
    limitUsd: options.limitUsd ?? 5,
    dailyLimitUsd: options.dailyLimitUsd ?? 20,
  });
  const started = await approveOrder(d1.db, {
    orderId,
    environment: "production",
    mode,
    intakeJson: clinicIntakeJson({
      name: "Nirmala Dental",
      website: "https://nirmala.test/",
      area: DEPOK,
      recipe: "fakta",
    }),
    businessName: "Nirmala Dental",
    promptIds: [],
    now: clock,
  });
  expect(started).toBe(true);
  return orderId;
}

/** One provider set for the whole order, so every call is counted. */
function setup(
  replace: (base: ClinicProviders) => Partial<ClinicProviders> = () => ({}),
  send: RunnerDeps["checks"] = {
    send: async (input) => syntheticCheckSend({ ...input, now: clock }),
  },
  /** The place the made-up site names. */
  siteArea = "Depok",
) {
  const base = syntheticClinicProviders({
    name: "Nirmala Dental",
    area: siteArea,
  });
  const providers: ClinicProviders = { ...base, ...replace(base) };
  const mail = mailbox();
  let checkCalls = 0;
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
        checkCalls++;
        return send!.send(input);
      },
    },
    clinic: {
      providers: () => providers,
      faktaModels: () => faktaModels(providers),
    },
    sender: mail.sender,
    sleep: async () => {},
    payments: {
      midtrans: null,
      limitUnits: null,
      dailyLimitUnits: null,
      founderEmail: FOUNDER,
    },
  };
  return {
    d,
    mail,
    /** Every outside call so far: providers and checks. */
    calls: () => base.calls.length + checkCalls,
  };
}

/** Runs until the order waits for the founder or ends. */
async function runUntilWaiting(d: RunnerDeps, orderId: string, maxRuns = 160) {
  for (let i = 0; i < maxRuns; i++) {
    await runOrders(d);
    clock = new Date(clock.getTime() + 61_000);
    const order = await getOrder(d1.db, orderId);
    if (
      order?.release_status ||
      (order?.state !== "running" && order?.state !== "reporting")
    )
      return order;
  }
  return getOrder(d1.db, orderId);
}

/** More runs after the order stopped: nothing may be called or sent. */
async function expectStopped(
  s: ReturnType<typeof setup>,
  orderId: string,
  runs = 5,
) {
  const before = s.calls();
  const order = await getOrder(d1.db, orderId);
  for (let i = 0; i < runs; i++) {
    await runOrders(s.d);
    clock = new Date(clock.getTime() + 61_000);
  }
  expect(s.calls()).toBe(before);
  const after = await getOrder(d1.db, orderId);
  expect(after?.state).toBe(order?.state);
  expect(after?.release_status).toBe(order?.release_status);
}

function expectNoCustomerEmail(s: ReturnType<typeof setup>) {
  expect(s.mail.sent.filter((m) => m.to !== FOUNDER)).toEqual([]);
}

const noticesOf = async (kind: string) =>
  (
    await d1.db
      .prepare(
        "SELECT subject, detail_json FROM founder_notices WHERE kind = ?1",
      )
      .bind(kind)
      .all<{ subject: string; detail_json: string }>()
  ).results;

describe("the fakta recipe (Spec 032)", () => {
  it("is read from the intake and runs the E5 data steps; e5 keeps no queue", () => {
    const fakta = parseClinicIntake(
      clinicIntakeJson({
        name: "Nirmala",
        website: "https://n.test/",
        area: DEPOK,
        recipe: "fakta",
      }),
    );
    expect(fakta?.recipe).toBe("fakta");
    expect(usesE5Steps(fakta!)).toBe(true);
    expect(usesReleaseQueue(fakta)).toBe(true);
    const e5 = parseClinicIntake(
      clinicIntakeJson({
        name: "Nirmala",
        website: "https://n.test/",
        area: DEPOK,
        recipe: "e5",
      }),
    );
    expect(usesReleaseQueue(e5)).toBe(false);
    expect(
      parseClinicIntake(JSON.stringify({ ...e5, recipe: "something-else" }))
        ?.recipe,
    ).toBeUndefined();
  });
});

describe("menunggu Yasir (Spec 032 AC-05)", () => {
  it("puts a finished report in the queue: nothing to the recipient, one notice with the card address", async () => {
    const orderId = await faktaOrder();
    const s = setup();
    const order = await runUntilWaiting(s.d, orderId);
    expect(order?.state).toBe("reporting");
    expect(order?.release_status).toBe("awaiting");
    expect(order?.release_reason).toBe("report_done");
    expect(order?.report_json).toBeNull();
    expect(order?.link_hash).toBeNull();
    expect(await getRecord(d1.db, orderId, "report")).not.toBeNull();
    await expectStopped(s, orderId);
    expectNoCustomerEmail(s);

    const notices = await noticesOf("clinic_report_review");
    expect(notices).toHaveLength(1);
    const detail = JSON.parse(notices[0].detail_json) as Record<string, string>;
    expect(detail.card_url).toBe(
      `https://v2.nuave.test/uji/klinik/tinjau/${order!.order_number}`,
    );
    const founderMail = s.mail.sent.filter((m) => m.to === FOUNDER);
    expect(founderMail).toHaveLength(1);
    expect(founderMail[0].subject).toContain("Laporan siap ditinjau");
    expect(founderMail[0].text).toContain(detail.card_url);
    // The notice carries no report content.
    const saved = await getRecord<{ title: string; markdown: string }>(
      d1.db,
      orderId,
      "report",
    );
    expect(founderMail[0].text).not.toContain(saved!.title);
  });

  it("holds a report the final check flags in the queue, without a failure email", async () => {
    const orderId = await faktaOrder();
    // PR E5b: the fakta writer types a count in both drafts, so the draft
    // fails its check after the one rewrite (R-06) and the report is held.
    const s = setup((base) => ({
      chat: async (call) => {
        if (!call.purpose.startsWith("f-l3-")) return base.chat(call);
        const good = await base.chat(call);
        return {
          ...good,
          text: good.text.replace(
            "Klinik yang kami periksa adalah",
            "Klinik disebut di 3 dari 5 jawaban. Klinik yang kami periksa adalah",
          ),
        };
      },
    }));
    const order = await runUntilWaiting(s.d, orderId);
    expect(order?.state).toBe("reporting");
    expect(order?.release_status).toBe("awaiting");
    expect(order?.release_reason).toBe("report_held");
    expect(order?.failure_code).toBeNull();
    await expectStopped(s, orderId);
    expectNoCustomerEmail(s);
    const card = await reviewCard(d1.db, {
      orderNumber: order!.order_number!,
      environment: "production",
      mode: "synthetic",
    });
    expect(card?.heldStage).toBe("R-08");
    // The held report is saved and readable on the card; Kirim is not.
    expect(card?.report).not.toBeNull();
    expect(card?.canSend).toBe(false);
    const mail = s.mail.sent.filter((m) => m.to === FOUNDER);
    expect(mail.map((m) => m.subject)).toEqual([
      `Nuave: Pesanan menunggu Anda (${order!.order_number})`,
    ]);
  });

  it("waits when too many answers are missing (data missing)", async () => {
    const orderId = await faktaOrder();
    const s = setup(undefined, {
      send: async () => ({
        outcome: "failed",
        statusCode: 500,
        transportError: "down",
        costUsd: 0,
        taskId: "",
        startedAt: clock,
        completedAt: clock,
        result: null,
      }),
    });
    const order = await runUntilWaiting(s.d, orderId);
    expect(order?.state).toBe("running");
    expect(order?.release_status).toBe("awaiting");
    expect(order?.release_reason).toBe("clinic_data_missing");
    await expectStopped(s, orderId);
    expectNoCustomerEmail(s);
  });

  it("waits at the order limit, before the next paid call", async () => {
    const orderId = await faktaOrder();
    const s = setup((base) => ({
      chat: async (call) => {
        if (call.purpose === "recipe-parse")
          throw new SpendCapError("order_limit");
        return base.chat(call);
      },
    }));
    const order = await runUntilWaiting(s.d, orderId);
    expect(order?.release_status).toBe("awaiting");
    expect(order?.release_reason).toBe("order_limit");
    expect(order?.state).toBe("running");
    await expectStopped(s, orderId);
    expectNoCustomerEmail(s);
  });

  it("waits after repeated step errors, and Lanjutkan counts only new errors", async () => {
    const orderId = await faktaOrder();
    let broken = true;
    const s = setup((base) => ({
      plain: async (url) => {
        if (broken) throw new Error("provider down");
        return base.plain(url);
      },
    }));
    const order = await runUntilWaiting(s.d, orderId);
    expect(order?.release_status).toBe("awaiting");
    expect(order?.release_reason).toBe("clinic_step_failed");
    await expectStopped(s, orderId);
    expectNoCustomerEmail(s);

    // Lanjutkan with the provider still down: it tries again (old errors
    // are not counted), then waits again after six new errors.
    const resumed = await resumeFromQueue(d1.db, {
      orderId,
      now: clock,
      dailyLimitUnits: usdToUnits(20),
      deadlineMs: RECIPE_TEST_DEADLINE_MS,
    });
    expect(resumed).toBe("resumed");
    await runOrders(s.d);
    clock = new Date(clock.getTime() + 61_000);
    expect((await getOrder(d1.db, orderId))?.release_status).toBeNull();
    const again = await runUntilWaiting(s.d, orderId);
    expect(again?.release_reason).toBe("clinic_step_failed");
    expect(await noticesOf("clinic_order_awaiting")).toHaveLength(2);

    // Fixed provider: Lanjutkan runs on from the last saved step.
    broken = false;
    expect(
      await resumeFromQueue(d1.db, {
        orderId,
        now: clock,
        dailyLimitUnits: usdToUnits(20),
        deadlineMs: RECIPE_TEST_DEADLINE_MS,
      }),
    ).toBe("resumed");
    const done = await runUntilWaiting(s.d, orderId);
    expect(done?.release_reason).toBe("report_done");
    expectNoCustomerEmail(s);
  });

  it("waits past the deadline instead of failing, and the sweep leaves it alone", async () => {
    const orderId = await faktaOrder();
    const s = setup();
    await runOrders(s.d); // one step
    clock = new Date(clock.getTime() + 25 * 60 * 60 * 1000);
    const order = await runUntilWaiting(s.d, orderId, 3);
    expect(order?.state).toBe("running");
    expect(order?.release_status).toBe("awaiting");
    expect(order?.release_reason).toBe("deadline");
    expect(order?.failure_code).toBeNull();
    await expectStopped(s, orderId);
    expectNoCustomerEmail(s);

    // Lanjutkan gives it a new deadline, so it can run again.
    expect(
      await resumeFromQueue(d1.db, {
        orderId,
        now: clock,
        dailyLimitUnits: usdToUnits(20),
        deadlineMs: RECIPE_TEST_DEADLINE_MS,
      }),
    ).toBe("resumed");
    const before = s.calls();
    await runOrders(s.d);
    expect(s.calls()).toBeGreaterThan(before);
  });

  it("never fails a fakta order past its deadline when reading it fails once", async () => {
    const orderId = await faktaOrder();
    const s = setup();
    await runOrders(s.d); // one step
    clock = new Date(clock.getTime() + 25 * 60 * 60 * 1000);
    // The deadline sweep's read of the order fails once (a dropped connection).
    let failed = false;
    const flaky = new Proxy(s.d.db, {
      get(target, prop, receiver) {
        if (prop !== "prepare") return Reflect.get(target, prop, receiver);
        return (sql: string) => {
          if (!failed && sql === "SELECT * FROM orders WHERE id = ?1") {
            failed = true;
            throw new Error("D1 read dropped");
          }
          return target.prepare(sql);
        };
      },
    });
    await runOrders({ ...s.d, db: flaky });
    expect(failed).toBe(true);
    const after = await getOrder(d1.db, orderId);
    expect(after?.state).not.toBe("failed");
    expect(after?.failure_code).toBeNull();
    expectNoCustomerEmail(s);
    // The next run puts it in the queue.
    const order = await runUntilWaiting(s.d, orderId, 3);
    expect(order?.release_reason).toBe("deadline");
  });

  it("stops before the questions are sent when the site has no branch in the area", async () => {
    const orderId = await faktaOrder();
    const s = setup(
      () => ({
        siteMap: async (url) => {
          const base = url.replace(/\/$/, "");
          return ["kemang", "pondok-bambu", "bintaro"].map(
            (b) => `${base}/lokasi/${b}`,
          );
        },
      }),
      undefined,
      "Kemang",
    );
    const order = await runUntilWaiting(s.d, orderId);
    expect(order?.state).toBe("running");
    expect(order?.release_status).toBe("awaiting");
    expect(order?.release_reason).toBe("region_mismatch");
    expect(await getRecord(d1.db, orderId, "questions")).toBeNull();
    await expectStopped(s, orderId);
    expectNoCustomerEmail(s);
  });
});

describe("the founder's decisions (Spec 032 R-14)", () => {
  it("raises the order limit once on Lanjutkan, to at most USD 20, and a double click adds nothing", async () => {
    const orderId = await faktaOrder({
      mode: "live",
      limitUsd: 10,
      dailyLimitUsd: 50,
    });
    const hold = async () =>
      (
        await d1.db
          .prepare(
            "SELECT reserved_units FROM provider_spend WHERE kind = 'order_hold' AND order_id = ?1",
          )
          .bind(orderId)
          .first<{ reserved_units: number }>()
      )?.reserved_units;
    expect(
      await queueForFounder(d1.db, {
        orderId,
        reason: "order_limit",
        now: clock,
      }),
    ).toBe(true);
    // No paid call while it waits.
    await expect(
      reserveOrderCall(d1.db, {
        orderId,
        provider: "x",
        stage: "observation",
        usd: 0.01,
        now: () => clock,
      }),
    ).rejects.toMatchObject({
      code: "order_refused",
    } satisfies Partial<SpendLedgerError>);

    const input = {
      orderId,
      now: clock,
      dailyLimitUnits: usdToUnits(50),
      deadlineMs: RECIPE_TEST_DEADLINE_MS,
    };
    const both = await Promise.all([
      resumeFromQueue(d1.db, input),
      resumeFromQueue(d1.db, input),
    ]);
    expect(both.sort()).toEqual(["not_waiting", "resumed"]);
    expect(await hold()).toBe(usdToUnits(20));
    expect((await getOrder(d1.db, orderId))?.release_extra_usd).toBe(10);
    expect(await resumeFromQueue(d1.db, input)).toBe("not_waiting");

    // While it runs, paid calls are allowed again.
    await reserveOrderCall(d1.db, {
      orderId,
      provider: "x",
      stage: "observation",
      usd: 0.01,
      now: () => clock,
    });

    // Stopped at the limit again: the one raise is used, so Lanjutkan says
    // so and the order keeps waiting (it would only stop again at once).
    clock = new Date(clock.getTime() + 60_000);
    await queueForFounder(d1.db, {
      orderId,
      reason: "order_limit",
      now: clock,
    });
    expect(await resumeFromQueue(d1.db, { ...input, now: clock })).toBe(
      "limit_used",
    );
    expect(await hold()).toBe(usdToUnits(20));
    const waiting = await getOrder(d1.db, orderId);
    expect(waiting?.release_status).toBe("awaiting");
    expect(waiting?.release_reason).toBe("order_limit");
  });

  it("keeps the order waiting when the day's cap has no room for the raise", async () => {
    const orderId = await faktaOrder({
      mode: "live",
      limitUsd: 10,
      dailyLimitUsd: 15,
    });
    await queueForFounder(d1.db, {
      orderId,
      reason: "order_limit",
      now: clock,
    });
    expect(
      await resumeFromQueue(d1.db, {
        orderId,
        now: clock,
        dailyLimitUnits: usdToUnits(15),
        deadlineMs: RECIPE_TEST_DEADLINE_MS,
      }),
    ).toBe("cap_full");
    const order = await getOrder(d1.db, orderId);
    expect(order?.release_status).toBe("awaiting");
    expect(order?.release_extra_usd).toBe(0);
  });

  it("Ke bengkel stops the engine and sends nothing", async () => {
    const orderId = await faktaOrder();
    const s = setup();
    const order = await runUntilWaiting(s.d, orderId);
    expect(order?.release_reason).toBe("report_done");
    expect(await sendToWorkshop(d1.db, { orderId })).toBe(true);
    expect(await sendToWorkshop(d1.db, { orderId })).toBe(false);
    expect((await getOrder(d1.db, orderId))?.release_status).toBe("bengkel");
    // Lanjutkan is only for an order that waits for a decision.
    expect(
      await resumeFromQueue(d1.db, {
        orderId,
        now: clock,
        dailyLimitUnits: usdToUnits(20),
        deadlineMs: RECIPE_TEST_DEADLINE_MS,
      }),
    ).toBe("not_waiting");
    await expectStopped(s, orderId);
    expectNoCustomerEmail(s);
  });

  it("Tutup ends the order failed without an email, and the usual cleanup applies", async () => {
    const orderId = await faktaOrder({
      mode: "live",
      limitUsd: 10,
      dailyLimitUsd: 50,
    });
    // Not waiting: Tutup does nothing.
    expect(await closeFromQueue(d1.db, { orderId, now: clock })).toBe(false);
    await queueForFounder(d1.db, {
      orderId,
      reason: "report_held",
      now: clock,
    });
    expect(await sendToWorkshop(d1.db, { orderId })).toBe(true);
    expect(await closeFromQueue(d1.db, { orderId, now: clock })).toBe(true);
    expect(await closeFromQueue(d1.db, { orderId, now: clock })).toBe(false);
    const order = await getOrder(d1.db, orderId);
    expect(order?.state).toBe("failed");
    expect(order?.failure_code).toBe("closed_by_founder");
    const hold = await d1.db
      .prepare(
        "SELECT status FROM provider_spend WHERE kind = 'order_hold' AND order_id = ?1",
      )
      .bind(orderId)
      .first<{ status: string }>();
    expect(hold?.status).toBe("settled");

    // The runner never sends a failure email for it.
    const mail = mailbox();
    for (let i = 0; i < 3; i++) {
      await runOrders({
        db: d1.db,
        environment: "production",
        mode: "live",
        siteOrigin: "https://v2.nuave.test",
        now: () => clock,
        execute: async () => {
          throw new Error("no paid call");
        },
        generateReport: generateSyntheticLocalReport,
        sender: mail.sender,
        sleep: async () => {},
        auditEnabled: false,
      });
      clock = new Date(clock.getTime() + 10 * 60_000);
    }
    expect(mail.sent).toEqual([]);

    const purgeable = (now: Date) =>
      ordersDueForPurge(d1.db, {
        environment: "production",
        mode: "live",
        now,
        limit: 10,
      });
    expect(await purgeable(clock)).not.toContain(orderId);
    expect(
      await purgeable(new Date(clock.getTime() + 31 * 24 * 60 * 60 * 1000)),
    ).toContain(orderId);
  });

  it("is never cleaned up while it waits", async () => {
    const orderId = await faktaOrder({
      mode: "live",
      limitUsd: 10,
      dailyLimitUsd: 50,
    });
    await queueForFounder(d1.db, { orderId, reason: "deadline", now: clock });
    expect(
      await ordersDueForPurge(d1.db, {
        environment: "production",
        mode: "live",
        now: new Date(clock.getTime() + 400 * 24 * 60 * 60 * 1000),
        limit: 10,
      }),
    ).not.toContain(orderId);
  });
});
