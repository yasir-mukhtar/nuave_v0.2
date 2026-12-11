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
import { ensureOrderNumber, getOrder } from "../orders/store";
import { openFileD1 } from "../spending/sqlite-d1.test-helper";
import { existingE5Order } from "./e5-order.test-helper";
import { parseClinicIntake } from "./intake";
import { getRecord, putRecord } from "./records";

// PR 5 of the gold recipe port (Yasir, 11 December 2026): the test entry
// refuses new E5 orders with a clear answer, once the test code is right.
// An E5 order made before stays E5, and a stopped one can still be carried
// on (`resume_order`), with its own intake.

const TEST_CODE = "test-pass-code-of-at-least-24-chars";
const EMAIL = "owner@example.com";
const allow = { limit: async () => ({ success: true }) };

let dir: string;
let d1: ReturnType<typeof openFileD1>;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "nuave-e5-closed-"));
  d1 = openFileD1(join(dir, "orders.sqlite"));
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

const ask = (body: Record<string, unknown>) =>
  clinicOrderPOST(
    new Request("https://nuave.test/api/clinic-orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        test_pass_code: TEST_CODE,
        website: "https://nirmala.test/",
        name: "Nirmala Dental",
        area: "depok",
        email: EMAIL,
        answers: { services: ["Behel"] },
        ...body,
      }),
    }),
  );

const orderCount = async () =>
  (await d1.db
    .prepare("SELECT COUNT(*) AS n FROM orders WHERE 1 = ?1")
    .bind(1)
    .first<{ n: number }>())!.n;

function stubLive() {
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
}

describe("new E5 orders are refused (PR 5, 11 December 2026)", () => {
  it.each(["synthetic", "live"])(
    "refuses a new E5 order in %s mode with a clear answer, and makes no order",
    async (mode) => {
      if (mode === "live") stubLive();
      const r = await ask({ recipe: "e5" });
      expect(r.status).toBe(400);
      expect(await r.json()).toEqual({
        error:
          "Resep E5 tidak lagi menerima pesanan baru. Pilih jenis laporan lain.",
        code: "RECIPE_CLOSED",
      });
      expect(await orderCount()).toBe(0);
    },
  );

  it("gives the clear answer only with the right test code", async () => {
    const wrong = await ask({ recipe: "e5", test_pass_code: "x".repeat(30) });
    const plainWrong = await ask({ test_pass_code: "x".repeat(30) });
    expect(wrong.status).toBe(503);
    expect(await wrong.json()).toEqual(await plainWrong.json());
    expect(await orderCount()).toBe(0);
  });

  it("still starts a plain clinic order", async () => {
    const r = await ask({});
    expect(r.status).toBe(200);
    const { order_id } = (await r.json()) as { order_id: string };
    const order = (await getOrder(d1.db, order_id))!;
    expect(parseClinicIntake(order.intake_json)?.recipe).toBeUndefined();
  });
});

describe("E5 orders made before PR 5 keep going", () => {
  /** A stopped E5 test order with its sheet saved, as `resume.ts` takes. */
  async function stoppedE5Order() {
    const now = new Date();
    const id = await existingE5Order(d1.db, {
      email: EMAIL,
      now,
      answers: { services: ["Behel"] },
    });
    await putRecord(d1.db, {
      orderId: id,
      kind: "r-l1-plan",
      body: { text: "Rencana yang sudah dibayar." },
      now,
    });
    await d1.db
      .prepare("UPDATE orders SET state = 'failed' WHERE id = ?1")
      .bind(id)
      .run();
    const order = (await getOrder(d1.db, id))!;
    return { id, order, number: await ensureOrderNumber(d1.db, order) };
  }

  it("reads an E5 order made before as E5", async () => {
    const { order } = await stoppedE5Order();
    expect(parseClinicIntake(order.intake_json)?.recipe).toBe("e5");
  });

  it("carries on a stopped E5 order as E5, with its intake and saved work", async () => {
    const old = await stoppedE5Order();
    const r = await ask({
      recipe: "e5",
      resume_order: old.number,
      // Ignored: a carried-on order keeps the old order's clinic.
      name: "Klinik Lain",
    });
    expect(r.status).toBe(200);
    const { order_id } = (await r.json()) as { order_id: string };
    const order = (await getOrder(d1.db, order_id))!;
    expect(order.intake_json).toBe(old.order.intake_json);
    expect(parseClinicIntake(order.intake_json)?.recipe).toBe("e5");
    expect(await getRecord(d1.db, order_id, "r-l1-plan")).toEqual({
      text: "Rencana yang sudah dibayar.",
    });
  });

  it("refuses to carry on an order that is not a stopped E5 order", async () => {
    const r = await ask({ recipe: "e5", resume_order: "NV-NOPE00" });
    expect(r.status).toBe(503);
    expect(await orderCount()).toBe(0);
  });
});
