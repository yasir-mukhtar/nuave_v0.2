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
import { POST as reviewPOST } from "../../app/api/clinic-orders/review/route";
import ReviewPage, { metadata } from "../../app/uji/klinik/tinjau/[nomor]/page";
import { renderToStaticMarkup } from "react-dom/server";
import { ensureOrderNumber, getOrder } from "../orders/store";
import { openFileD1 } from "../spending/sqlite-d1.test-helper";
import { parseClinicIntake } from "./intake";
import { listRecords, putRecord } from "./records";
import { queueForFounder } from "./release";
import { existingE5Order } from "./e5-order.test-helper";
import { passChecks } from "./release.test-helper";

// Spec 032 R-09 AC-05: the review card's endpoint is guarded like the test
// entry, and nothing about an order comes back without the test code.

const TEST_CODE = "test-pass-code-of-at-least-24-chars";
const allow = { limit: async () => ({ success: true }) };

let dir: string;
let d1: ReturnType<typeof openFileD1>;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "nuave-review-"));
  d1 = openFileD1(join(dir, "orders.sqlite"));
  mocks.getCloudflareContext.mockReturnValue({
    env: {
      SPEND_DB: d1.db,
      ORDER_CREATE_CALLER_RATE_LIMITER: allow,
      REVIEW_CALLER_RATE_LIMITER: allow,
    },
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

const post = (path: string, body: unknown) =>
  new Request(`https://nuave.test${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

async function createOrder(recipe: string | undefined) {
  const response = await clinicOrderPOST(
    post("/api/clinic-orders", {
      test_pass_code: TEST_CODE,
      website: "https://nirmala.test/",
      name: "Nirmala Dental",
      area: "depok",
      email: "owner@example.com",
      ...(recipe ? { recipe } : {}),
    }),
  );
  expect(response.status).toBe(200);
  const { order_id } = (await response.json()) as { order_id: string };
  const order = (await getOrder(d1.db, order_id))!;
  return { order, number: await ensureOrderNumber(d1.db, order) };
}

const review = (body: Record<string, unknown>) =>
  reviewPOST(post("/api/clinic-orders/review", body));

describe("the fakta test order and its review card (Spec 032)", () => {
  it("accepts the fakta recipe at the test entry", async () => {
    const { order } = await createOrder("fakta");
    expect(parseClinicIntake(order.intake_json)?.recipe).toBe("fakta");
    // The recipe test deadline (4 hours), as for E5.
    expect(
      new Date(order.deadline_at!).getTime() -
        new Date(order.started_at!).getTime(),
    ).toBe(4 * 60 * 60 * 1000);
  });

  it("reveals nothing without the code, and the same refusal for an unknown or non-fakta order", async () => {
    const { order, number } = await createOrder("fakta");
    // An E5 order made before PR 5 (new ones are refused).
    const e5Number = await ensureOrderNumber(
      d1.db,
      (await getOrder(
        d1.db,
        await existingE5Order(d1.db, {
          email: "owner@example.com",
          now: new Date(),
        }),
      ))!,
    );
    const refusals = [
      await review({ order_number: number, action: "view" }),
      await review({
        test_pass_code: "wrong-code-of-at-least-24-chars!",
        order_number: number,
        action: "view",
      }),
      await review({
        test_pass_code: TEST_CODE,
        order_number: "NV-NOPE00",
        action: "view",
      }),
      await review({
        test_pass_code: TEST_CODE,
        order_number: e5Number,
        action: "view",
      }),
      await review({
        test_pass_code: TEST_CODE,
        order_number: number,
        action: "hapus",
      }),
    ];
    const bodies = await Promise.all(refusals.map((r) => r.text()));
    for (const [i, r] of refusals.entries()) {
      expect(r.status).toBe(503);
      expect(bodies[i]).toBe(bodies[0]);
      expect(bodies[i]).not.toContain("Nirmala");
    }
    // A decision without the code changes nothing.
    await queueForFounder(d1.db, {
      orderId: order.id,
      reason: "report_held",
      now: new Date(),
    });
    expect(
      (await review({ order_number: number, action: "tutup" })).status,
    ).toBe(503);
    expect((await getOrder(d1.db, order.id))?.state).toBe("running");
  });

  it("refuses when its own rate limit is reached, and leaves the order form's quota alone", async () => {
    const { number } = await createOrder("fakta");
    const formLimit = vi.fn(async () => ({ success: true }));
    mocks.getCloudflareContext.mockReturnValue({
      env: {
        SPEND_DB: d1.db,
        ORDER_CREATE_CALLER_RATE_LIMITER: { limit: formLimit },
        REVIEW_CALLER_RATE_LIMITER: {
          limit: async () => ({ success: false }),
        },
      },
    });
    const response = await review({
      test_pass_code: TEST_CODE,
      order_number: number,
      action: "view",
    });
    expect(response.status).toBe(503);
    expect(formLimit).not.toHaveBeenCalled();
  });

  it("shows the card with the code, and applies Lanjutkan, Ke bengkel and Tutup", async () => {
    const { order, number } = await createOrder("fakta");
    const view = await review({
      test_pass_code: TEST_CODE,
      order_number: number.toLowerCase(),
      action: "view",
    });
    expect(view.status).toBe(200);
    const shown = (await view.json()) as {
      card: Record<string, unknown>;
    };
    expect(shown.card).toMatchObject({
      orderNumber: number,
      clinic: "Nirmala Dental",
      releaseStatus: null,
      report: null,
    });
    expect(JSON.stringify(shown)).not.toContain(order.id);

    const act = async (action: string) =>
      (await (
        await review({
          test_pass_code: TEST_CODE,
          order_number: number,
          action,
        })
      ).json()) as { result: string; card: { releaseStatus: string | null } };

    // Not waiting: no decision applies.
    expect((await act("lanjutkan")).result).toBe("not_waiting");
    await queueForFounder(d1.db, {
      orderId: order.id,
      reason: "clinic_step_failed",
      now: new Date(),
    });
    const resumed = await act("lanjutkan");
    expect(resumed.result).toBe("resumed");
    expect(resumed.card.releaseStatus).toBeNull();
    expect((await act("lanjutkan")).result).toBe("not_waiting");

    await queueForFounder(d1.db, {
      orderId: order.id,
      reason: "report_done",
      now: new Date(),
    });
    const workshop = await act("bengkel");
    expect(workshop.result).toBe("bengkel");
    expect(workshop.card.releaseStatus).toBe("bengkel");
    expect((await act("tutup")).result).toBe("closed");
    const closed = await getOrder(d1.db, order.id);
    expect(closed?.state).toBe("failed");
    expect(closed?.failure_code).toBe("closed_by_founder");
    expect((await act("tutup")).result).toBe("not_waiting");
  });

  it("Kirim releases the version the card showed, once, and only with the code (R-15)", async () => {
    vi.stubEnv("NUAVE_SITE_URL", "https://v2.nuave.test");
    const { order, number } = await createOrder("fakta");
    await d1.db
      .prepare("UPDATE orders SET state = 'reporting' WHERE id = ?1")
      .bind(order.id)
      .run();
    await putRecord(d1.db, {
      orderId: order.id,
      kind: "report",
      body: {
        title: "Laporan uji",
        markdown: "## Cerita\n\nIsi.",
        fallback: [],
      },
      now: new Date(),
    });
    await queueForFounder(d1.db, {
      orderId: order.id,
      reason: "report_done",
      now: new Date(),
    });
    // R-08 passed and the PDF of this version opened (PR E2).
    await passChecks(d1.db, order.id, new Date());
    type Answer = {
      result: string;
      card: { version: string | null; canSend: boolean; state: string };
    };
    const call = async (body: Record<string, unknown>) =>
      (await (
        await review({
          test_pass_code: TEST_CODE,
          order_number: number,
          ...body,
        })
      ).json()) as Answer;

    const shown = await call({ action: "view" });
    expect(shown.card.canSend).toBe(true);
    expect(shown.card.version).toMatch(/^[0-9a-f]{16}$/);

    // Without the code: the neutral refusal, nothing released.
    const refused = await review({
      order_number: number,
      action: "kirim",
      version: shown.card.version,
    });
    expect(refused.status).toBe(503);
    // A version other than the one shown: "muat ulang", nothing released.
    expect(
      (await call({ action: "kirim", version: "0123456789abcdef" })).result,
    ).toBe("version_changed");
    expect((await call({ action: "kirim" })).result).toBe("version_changed");
    expect((await getOrder(d1.db, order.id))?.report_json).toBeNull();

    const sent = await call({ action: "kirim", version: shown.card.version });
    expect(sent.result).toBe("sent");
    expect(sent.card.state).toBe("delivered");
    expect(
      (await call({ action: "kirim", version: shown.card.version })).result,
    ).toBe("not_waiting");

    const rows = await d1.db
      .prepare("SELECT kind, result FROM order_emails WHERE order_id = ?1")
      .bind(order.id)
      .all<{ kind: string; result: string }>();
    expect(rows.results).toEqual([{ kind: "ready", result: "accepted" }]);
    const delivered = await d1.db
      .prepare(
        "SELECT COUNT(*) AS n FROM founder_notices WHERE kind = 'clinic_order_delivered'",
      )
      .bind()
      .first<{ n: number }>();
    expect(delivered?.n).toBe(1);
    // R-09: the opening and the decision were recorded, for the founder only.
    expect(await listRecords(d1.db, order.id, "review-opened")).toHaveLength(1);
    const decisions = await listRecords<{ decision: string }>(
      d1.db,
      order.id,
      "review-decision",
    );
    expect(decisions.map((d) => d.body.decision)).toEqual(["kirim"]);
  });

  it("the page is kept out of search results and shows only the code form", async () => {
    expect(metadata.robots).toMatchObject({ index: false, follow: false });
    const html = renderToStaticMarkup(
      await ReviewPage({ params: Promise.resolve({ nomor: "NV-ABC123" }) }),
    );
    expect(html).toContain("Kode uji");
    expect(html).not.toContain("Alasan");
  });
});
