import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { generateSyntheticLocalReport } from "../audit/local-direct-ten-audit";
import { syntheticCheckSend } from "../checks/synthetic";
import { sha256Hex } from "../orders/link-secret";
import type { MailMessage, MailSender } from "../orders/mail";
import { makeOrder, secretIn, T0 } from "../orders/orders.test-helper";
import {
  runOrders,
  sendReleasedClinicReport,
  type RunnerDeps,
} from "../orders/runner";
import {
  approveOrder,
  getOrder,
  reportForLink,
  type OrderRow,
} from "../orders/store";
import type { SpendDb } from "../spending/spend-ledger";
import { openFileD1 } from "../spending/sqlite-d1.test-helper";
import { clinicArea } from "./areas";
import { clinicIntakeJson } from "./intake";
import { syntheticClinicProviders } from "./providers-synthetic";
import { getRecord, listRecords, putRecord } from "./records";
import { passChecks } from "./release.test-helper";
import {
  closeFromQueue,
  queueForFounder,
  recordCardOpened,
  recordDecision,
  releaseVersion,
  resumeFromQueue,
  reviewCard,
  sendToWorkshop,
} from "./release";
import { faktaModels } from "./fakta-models";

// These tests run whole synthetic orders end to end (2-5 s each on a busy
// 4-core machine), which leaves no margin under vitest's 5 s default on a
// loaded CI runner. One file-wide limit instead of per-test exceptions.
vi.setConfig({ testTimeout: 20_000 });

// Spec 032 R-15, AC-05b (email and link; the PDF comes with PR C): Kirim
// releases one version, and that version gets one link and one email,
// whatever is retried. The real runner and migrations on the sqlite D1
// helper, synthetic providers, a sender that keeps Resend's idempotency
// rule. No network.

let dir: string;
let d1: ReturnType<typeof openFileD1>;
let clock: Date;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "nuave-release-send-"));
  d1 = openFileD1(join(dir, "orders.sqlite"));
  clock = T0;
});
afterEach(() => {
  d1.close();
  rmSync(dir, { recursive: true, force: true });
});

const DEPOK = clinicArea("depok")!;
const OWNER = "owner@example.com";
const ORIGIN = "https://v2.nuave.test";

/**
 * A sender that behaves like Resend: a message whose idempotency key was
 * seen before is answered with the first message's id and not delivered
 * again. `fail` makes a call refuse (nothing delivered).
 */
function resendLike(fail: (call: number) => boolean = () => false) {
  const calls: MailMessage[] = [];
  const delivered = new Map<string, MailMessage>();
  const sender: MailSender = async (message) => {
    calls.push(message);
    if (fail(calls.length)) return { accepted: false };
    if (!delivered.has(message.idempotencyKey))
      delivered.set(message.idempotencyKey, message);
    return { accepted: true, messageId: `re_${message.idempotencyKey}` };
  };
  return {
    sender,
    calls,
    /** What reached the recipient's inbox. */
    inbox: () => [...delivered.values()].filter((m) => m.to === OWNER),
  };
}

async function faktaOrder() {
  const orderId = await makeOrder(d1.db, {
    now: clock,
    limitUsd: 5,
    dailyLimitUsd: 20,
  });
  expect(
    await approveOrder(d1.db, {
      orderId,
      environment: "production",
      mode: "synthetic",
      intakeJson: clinicIntakeJson({
        name: "Nirmala Dental",
        website: "https://nirmala.test/",
        area: DEPOK,
        recipe: "fakta",
      }),
      businessName: "Nirmala Dental",
      promptIds: [],
      now: clock,
    }),
  ).toBe(true);
  return orderId;
}

/** A fakta order whose report is ready and waits for review, without
 * running the pipeline. */
async function readyOrder(title = "Nirmala Dental di jawaban AI") {
  const orderId = await faktaOrder();
  await d1.db
    .prepare("UPDATE orders SET state = 'reporting' WHERE id = ?1")
    .bind(orderId)
    .run();
  await putRecord(d1.db, {
    orderId,
    kind: "report",
    body: {
      title,
      markdown: `# ${title}\n\n## Cerita utama\n\nIsi laporan sintetis.`,
      fallback: [],
    },
    now: clock,
  });
  expect(
    await queueForFounder(d1.db, {
      orderId,
      reason: "report_done",
      now: clock,
    }),
  ).toBe(true);
  const order = (await getOrder(d1.db, orderId))!;
  const version = await passChecks(d1.db, orderId, clock);
  return { orderId, order, version };
}

function deps(sender: MailSender | null, db: SpendDb = d1.db) {
  return {
    db,
    sender,
    siteOrigin: ORIGIN,
    now: () => clock,
    sleep: async () => {},
  };
}

/** Kirim as the route does it: release the version, then send. */
async function kirim(
  orderId: string,
  version: string,
  sender: MailSender | null,
  db: SpendDb = d1.db,
) {
  const released = await releaseVersion(db, { orderId, version, now: clock });
  if (released === "version_changed" || released === "not_ready")
    return released;
  return sendReleasedClinicReport(deps(sender, db), orderId);
}

const notices = async (kind: string) =>
  (
    await d1.db
      .prepare("SELECT subject FROM founder_notices WHERE kind = ?1")
      .bind(kind)
      .all<{ subject: string }>()
  ).results;

const emails = async (orderId: string) =>
  (
    await d1.db
      .prepare(
        "SELECT kind, result, idempotency_key FROM order_emails WHERE order_id = ?1 ORDER BY created_at, attempt",
      )
      .bind(orderId)
      .all<{ kind: string; result: string; idempotency_key: string }>()
  ).results;

async function opens(secret: string) {
  return reportForLink(d1.db, {
    linkHash: await sha256Hex(secret),
    environment: "production",
    now: clock,
  });
}

function expectDelivered(order: OrderRow | null) {
  expect(order?.state).toBe("delivered");
  expect(order?.release_status).toBeNull();
  expect(order?.release_reason).toBeNull();
  expect(order?.release_link_pending).toBeNull();
  expect(order?.failure_code).toBeNull();
}

describe("Kirim: one link and one email per released version (Spec 032 R-15)", () => {
  it("runs from the queue to one delivered email whose link opens the reviewed version", async () => {
    const orderId = await faktaOrder();
    const providers = syntheticClinicProviders({
      name: "Nirmala Dental",
      area: "Depok",
    });
    const mail = resendLike();
    const d: RunnerDeps = {
      db: d1.db,
      environment: "production",
      mode: "synthetic",
      siteOrigin: ORIGIN,
      now: () => clock,
      execute: async () => {
        throw new Error("a clinic order never calls the one-source path");
      },
      generateReport: generateSyntheticLocalReport,
      checks: {
        send: async (input) => syntheticCheckSend({ ...input, now: clock }),
      },
      clinic: {
        providers: () => providers,
        faktaModels: () => faktaModels(providers),
      },
      sender: mail.sender,
      sleep: async () => {},
    };
    for (let i = 0; i < 160; i++) {
      await runOrders(d);
      clock = new Date(clock.getTime() + 61_000);
      if ((await getOrder(d1.db, orderId))?.release_status) break;
    }
    const waiting = await getOrder(d1.db, orderId);
    expect(waiting?.release_reason).toBe("report_done");
    expect(mail.inbox()).toEqual([]);
    // The queue entry and its notice came in one batch.
    expect(await notices("clinic_report_review")).toHaveLength(1);
    // The E5 report half has no R-08 result yet (PR E5 moves fakta orders
    // off it): the test gives it a passing one and an opened PDF.
    await passChecks(d1.db, orderId, clock);

    const card = await reviewCard(d1.db, {
      orderNumber: waiting!.order_number!,
      environment: "production",
      mode: "synthetic",
    });
    expect(card?.canSend).toBe(true);
    expect(card?.version).toMatch(/^[0-9a-f]{16}$/);
    expect(await kirim(orderId, card!.version!, mail.sender)).toBe("delivered");
    expect(mail.inbox()).toHaveLength(1);
    const delivered = await getOrder(d1.db, orderId);
    expectDelivered(delivered);
    const saved = await getRecord<{ title: string; markdown: string }>(
      d1.db,
      orderId,
      "report",
    );
    const opened = await opens(secretIn(mail.inbox()[0]));
    expect(JSON.parse(opened!.report_json)).toMatchObject({
      kind: "clinic-v1",
      title: saved!.title,
      markdown: saved!.markdown,
    });
    expect(await notices("clinic_order_delivered")).toEqual([
      { subject: delivered!.order_number },
    ]);
    // The runner leaves a delivered order alone: nothing more is sent.
    for (let i = 0; i < 3; i++) {
      await runOrders(d);
      clock = new Date(clock.getTime() + 61_000);
    }
    expect(mail.calls).toHaveLength(1);
  });

  it("Kirim twice (one after another, and at once) sends one email with one link", async () => {
    const { orderId, version } = await readyOrder();
    const mail = resendLike();
    const both = await Promise.all([
      kirim(orderId, version, mail.sender),
      kirim(orderId, version, mail.sender),
    ]);
    expect(both).toContain("delivered");
    expect(await kirim(orderId, version, mail.sender)).toBe("not_ready");
    expect(mail.inbox()).toHaveLength(1);
    // Every send carried the same key and the same link.
    expect(new Set(mail.calls.map((m) => m.idempotencyKey)).size).toBe(1);
    expect(new Set(mail.calls.map(secretIn)).size).toBe(1);
    expectDelivered(await getOrder(d1.db, orderId));
    expect(await opens(secretIn(mail.inbox()[0]))).not.toBeNull();
    expect(await notices("clinic_order_delivered")).toHaveLength(1);
    expect((await emails(orderId)).every((e) => e.kind === "ready")).toBe(true);
  });

  it("a crash after the email service accepted, then a retry: no second email, the link still opens the released version", async () => {
    const { orderId, version } = await readyOrder();
    const mail = resendLike();
    // The record of the accepted send is lost (the Worker stops there).
    let crashed = false;
    const crashing = new Proxy(d1.db, {
      get(target, prop, receiver) {
        if (prop !== "prepare") return Reflect.get(target, prop, receiver);
        return (sql: string) => {
          if (!crashed && sql.includes("INSERT INTO order_emails")) {
            crashed = true;
            throw new Error("worker stopped");
          }
          return target.prepare(sql);
        };
      },
    }) as SpendDb;
    await expect(
      kirim(orderId, version, mail.sender, crashing),
    ).rejects.toThrow("worker stopped");
    expect(mail.inbox()).toHaveLength(1);
    const between = await getOrder(d1.db, orderId);
    expect(between?.state).toBe("reporting");
    expect(between?.release_status).toBe("awaiting");
    // "Terkirim" is not recorded before an accepted send is on record.
    expect(await notices("clinic_order_delivered")).toEqual([]);
    const card = await reviewCard(d1.db, {
      orderNumber: between!.order_number!,
      environment: "production",
      mode: "synthetic",
    });
    expect(card?.released).toBe(true);
    expect(card?.canSend).toBe(false);

    clock = new Date(clock.getTime() + 5 * 60_000);
    expect(await kirim(orderId, version, mail.sender)).toBe("delivered");
    expect(mail.calls).toHaveLength(2);
    expect(mail.calls[1].idempotencyKey).toBe(mail.calls[0].idempotencyKey);
    expect(mail.inbox()).toHaveLength(1);
    expectDelivered(await getOrder(d1.db, orderId));
    const opened = await opens(secretIn(mail.inbox()[0]));
    expect(JSON.parse(opened!.report_json).title).toBe(
      "Nirmala Dental di jawaban AI",
    );
    expect(await notices("clinic_order_delivered")).toHaveLength(1);
  });

  it("a refused send keeps the order waiting with the same link: no failure email, no notice", async () => {
    const { orderId, version } = await readyOrder();
    const mail = resendLike((call) => call <= 3);
    expect(await kirim(orderId, version, mail.sender)).toBe("email_pending");
    const waiting = await getOrder(d1.db, orderId);
    expect(waiting?.state).toBe("reporting");
    expect(waiting?.release_status).toBe("awaiting");
    expect(waiting?.release_link_pending).toBeTruthy();
    expect(mail.inbox()).toEqual([]);
    expect(await notices("clinic_order_delivered")).toEqual([]);
    // Nothing to send without a sender; the stored link does not change.
    expect(await kirim(orderId, version, null)).toBe("email_pending");
    expect((await getOrder(d1.db, orderId))?.link_hash).toBe(
      waiting?.link_hash,
    );

    expect(await kirim(orderId, version, mail.sender)).toBe("delivered");
    expect(mail.inbox()).toHaveLength(1);
    expect(new Set(mail.calls.map(secretIn)).size).toBe(1);
    expect(await sha256Hex(secretIn(mail.inbox()[0]))).toBe(waiting?.link_hash);
    expect((await emails(orderId)).map((e) => e.kind)).not.toContain("failure");
    expectDelivered(await getOrder(d1.db, orderId));
  });

  it("refuses a version that changed since the card was opened, and an order not ready", async () => {
    const { orderId, version } = await readyOrder();
    const mail = resendLike();
    expect(await kirim(orderId, "0123456789abcdef", mail.sender)).toBe(
      "version_changed",
    );
    const untouched = await getOrder(d1.db, orderId);
    expect(untouched?.report_json).toBeNull();
    expect(untouched?.link_hash).toBeNull();
    expect(untouched?.release_version).toBeNull();
    expect(mail.calls).toEqual([]);

    // Released, then asked for another version: refused, nothing sent.
    expect(await releaseVersion(d1.db, { orderId, version, now: clock })).toBe(
      "released",
    );
    expect(
      await releaseVersion(d1.db, {
        orderId,
        version: "fedcba9876543210",
        now: clock,
      }),
    ).toBe("version_changed");

    // A held report has no record: nothing to release.
    const held = await faktaOrder();
    await queueForFounder(d1.db, {
      orderId: held,
      reason: "report_held",
      now: clock,
    });
    expect(await kirim(held, version, mail.sender)).toBe("not_ready");
    expect(mail.calls).toEqual([]);
  });

  it("Lanjutkan and Ke bengkel cannot undo a release, even past the route's check (two tabs at once)", async () => {
    const { orderId, version } = await readyOrder();
    expect(await releaseVersion(d1.db, { orderId, version, now: clock })).toBe(
      "released",
    );
    expect(
      await resumeFromQueue(d1.db, {
        orderId,
        now: clock,
        dailyLimitUnits: 20 * 100_000_000,
        deadlineMs: 4 * 60 * 60 * 1000,
      }),
    ).not.toBe("resumed");
    expect(await sendToWorkshop(d1.db, { orderId })).toBe(false);
    const order = await getOrder(d1.db, orderId);
    expect(order?.release_status).toBe("awaiting");
    expect(order?.release_version).toBe(version);
  });

  it("Tutup after a release whose email never went out stops the link and drops the pending secret", async () => {
    const { orderId, version } = await readyOrder();
    const mail = resendLike(() => true);
    expect(await kirim(orderId, version, mail.sender)).toBe("email_pending");
    expect(await closeFromQueue(d1.db, { orderId, now: clock })).toBe(true);
    const closed = await getOrder(d1.db, orderId);
    expect(closed?.state).toBe("failed");
    expect(closed?.link_hash).toBeNull();
    expect(closed?.release_link_pending).toBeNull();
    expect(await sendReleasedClinicReport(deps(mail.sender), orderId)).toBe(
      "not_released",
    );
  });

  it("records the time from opening the card to the decision (R-09), once per entry", async () => {
    const { orderId, order } = await readyOrder();
    const since = order.release_since!;
    await recordCardOpened(d1.db, { orderId, since, now: clock });
    const later = new Date(clock.getTime() + 90_000);
    await recordCardOpened(d1.db, { orderId, since, now: later });
    await recordDecision(d1.db, {
      orderId,
      since,
      decision: "kirim",
      now: later,
    });
    await recordDecision(d1.db, {
      orderId,
      since,
      decision: "kirim",
      now: new Date(later.getTime() + 1000),
    });
    const decisions = await listRecords<{
      decision: string;
      ms_from_open: number;
    }>(d1.db, orderId, "review-decision");
    expect(decisions).toHaveLength(1);
    expect(decisions[0].body).toMatchObject({
      decision: "kirim",
      ms_from_open: 90_000,
    });
  });
});
