// @vitest-environment node
/**
 * Gold recipe port, PR 6b-2 (second review of #290, "Left for 6b-2"): the
 * real runner with the live clients, unwrapped, the network mocked. A live
 * gold recipe ("emas") order in its report half is run by `runOrders` one
 * cron run at a time through `liveClinicProviders`; every attempt books
 * exactly one `order_call` row, the one its attempt reserved and the client
 * claimed, and the clients book none of their own. No model is called and
 * no key is real.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { generateSyntheticLocalReport } from "../../audit/local-direct-ten-audit";
import { mailbox } from "../../orders/orders.test-helper";
import { runOrders, type RunnerDeps } from "../../orders/runner";
import { getOrder } from "../../orders/store";
import { ANALYST_MODEL, CLAIM_KIND, liveClinicProviders } from "../providers";
import { jawabanTiruan } from "./jawaban-tiruan.test-helper";
import { INTAKE_SINTETIS, ORDER_SINTETIS } from "./kasus-sintetis.test-helper";
import { BUILD_A, dunia, type Dunia } from "./langkah.test-helper";
import { idReservasi, JENIS_EMAS, type BodyCoba } from "./percobaan";

vi.setConfig({ testTimeout: 30_000 });

const J = jawabanTiruan({ intake: INTAKE_SINTETIS });
let w: Dunia;
let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  vi.stubEnv("NUAVE_AUDIT_MODE", "live");
  vi.stubEnv("NUAVE_ANTHROPIC_API_KEY", "an");
  vi.stubEnv("CHEAPERINFERENCE_API_KEY", "ck");
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  w?.tutup();
});

const sse = (events: Array<[string, unknown]>) =>
  new Response(
    events
      .map(([e, d]) => `event: ${e}\ndata: ${JSON.stringify(d)}\n\n`)
      .join(""),
    { headers: { "content-type": "text/event-stream" } },
  );
/** The analyst's streamed answer, with the usage it bills. */
const analystOk = (text: string) =>
  sse([
    [
      "message_start",
      {
        type: "message_start",
        message: {
          id: "msg_1",
          type: "message",
          role: "assistant",
          model: ANALYST_MODEL,
          content: [],
          stop_reason: null,
          stop_sequence: null,
          usage: {
            input_tokens: 2_000,
            cache_creation_input_tokens: 3_000,
            cache_read_input_tokens: 0,
            output_tokens: 1,
          },
        },
      },
    ],
    [
      "content_block_start",
      {
        type: "content_block_start",
        index: 0,
        content_block: { type: "text", text: "" },
      },
    ],
    [
      "content_block_delta",
      {
        type: "content_block_delta",
        index: 0,
        delta: { type: "text_delta", text },
      },
    ],
    ["content_block_stop", { type: "content_block_stop", index: 0 }],
    [
      "message_delta",
      {
        type: "message_delta",
        delta: { stop_reason: "end_turn", stop_sequence: null },
        usage: { output_tokens: 900 },
      },
    ],
    ["message_stop", { type: "message_stop" }],
  ]);
/** The writer's stream: finished, with usage and no bill. */
const chatStream = (text: string) =>
  new Response(
    [
      { choices: [{ delta: { content: text } }] },
      { choices: [{ delta: {}, finish_reason: "stop" }] },
      { choices: [], usage: { prompt_tokens: 900, completion_tokens: 700 } },
    ]
      .map((l) => `data: ${JSON.stringify(l)}\n\n`)
      .join("") + "data: [DONE]\n\n",
    { headers: { "content-type": "text/event-stream" } },
  );

describe("the runner with the live clients, the network mocked", () => {
  it("a live gold recipe order's report half: one request, one claim and one ledger row per attempt, the attempt's own; then it waits for review", async () => {
    w = dunia();
    await w.siapkan();
    // The stored recipe decides the route.
    w.rows(
      "UPDATE orders SET intake_json = json_set(intake_json, '$.recipe', 'emas') WHERE id = ?",
      ORDER_SINTETIS,
    );
    const requests: Array<{ host: string; rows: number; reserved: boolean }> =
      [];
    fetchMock.mockImplementation(async (url: unknown) => {
      const u = String(url);
      // The attempt this request is for: the last one written.
      const coba = w
        .rows<{ item: string; body: string }>(
          "SELECT item, body FROM clinic_records WHERE kind = ? ORDER BY rowid DESC LIMIT 1",
          JENIS_EMAS.coba,
        )
        .map((r) => JSON.parse(r.body) as BodyCoba)[0];
      const rows = w.rows<{ id: string; status: string }>(
        "SELECT id, status FROM provider_spend WHERE kind = 'order_call' AND order_id = ?",
        ORDER_SINTETIS,
      );
      requests.push({
        host: new URL(u).host,
        rows: rows.length,
        reserved:
          rows.find((r) => r.id === coba.reservasi)?.status === "reserved",
      });
      w.majukan(30_000);
      return u.includes("cheaperinference")
        ? chatStream(J[coba.langkah])
        : analystOk(J[coba.langkah]);
    });
    const box = mailbox();
    const d: RunnerDeps = {
      db: w.db,
      environment: "production",
      mode: "live",
      siteOrigin: "https://v2.nuave.test",
      now: w.now,
      execute: async () => {
        throw new Error("a clinic order never calls the one-source path");
      },
      generateReport: generateSyntheticLocalReport,
      checks: {
        send: async () => {
          throw new Error("no data call in the report half");
        },
      },
      // The live clients, as `cron.ts` passes them: unwrapped.
      clinic: {
        providers: () => liveClinicProviders({ firecrawlKey: "" }),
        emasBuild: BUILD_A,
      },
      sender: box.sender,
      sleep: async () => {},
    };
    const perRun: number[] = [];
    for (let i = 0; i < 40; i++) {
      const before = fetchMock.mock.calls.length;
      await runOrders(d);
      perRun.push(fetchMock.mock.calls.length - before);
      w.majukan(61_000);
      if ((await getOrder(w.db, ORDER_SINTETIS))?.release_status) break;
    }
    const o = (await getOrder(w.db, ORDER_SINTETIS))!;
    expect(o.state).toBe("reporting");
    expect(o.release_status).toBe("awaiting");
    expect(o.release_reason).toBe("report_done");

    const coba = w
      .rows<{ item: string; body: string }>(
        "SELECT item, body FROM clinic_records WHERE kind = ? ORDER BY rowid",
        JENIS_EMAS.coba,
      )
      .map((r) => ({ item: r.item, body: JSON.parse(r.body) as BodyCoba }));
    const rows = w.rows<{ id: string; status: string; provider: string }>(
      "SELECT id, status, provider FROM provider_spend WHERE kind = 'order_call' AND order_id = ? ORDER BY created_at, id",
      ORDER_SINTETIS,
    );
    expect(coba).toHaveLength(15);
    // One request a cron run, at most; one request an attempt.
    expect(perRun.every((n) => n <= 1)).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(coba.length);
    // Exactly one ledger row an attempt: the row the attempt reserved. The
    // clients booked none of their own.
    expect(rows.map((r) => r.id).sort()).toEqual(
      coba.map((c) => idReservasi(ORDER_SINTETIS, c.item)).sort(),
    );
    for (const [i, c] of coba.entries()) {
      // When its request left, its row was there, reserved, and no row
      // had been added for the request itself.
      expect(requests[i]).toMatchObject({ rows: i + 1, reserved: true });
      expect(requests[i].host).toContain(
        c.body.setelan.klien === "analyst" ? "anthropic" : "cheaperinference",
      );
      expect(rows.find((r) => r.id === c.body.reservasi)?.provider).toBe(
        c.body.setelan.klien === "analyst" ? "anthropic" : "cheaper-inference",
      );
    }
    // Each row was claimed once, by the client, before its request.
    expect(
      w
        .rows<{ item: string }>(
          "SELECT item FROM clinic_records WHERE kind = ? ORDER BY rowid",
          CLAIM_KIND,
        )
        .map((r) => r.item),
    ).toEqual(coba.map((c) => idReservasi(ORDER_SINTETIS, c.item)));
    // Nothing went to the customer.
    expect(box.sent.filter((s) => s.to === "uji@contoh.test")).toEqual([]);
    expect(o.link_hash).toBeNull();
    expect(o.report_json).toBeNull();
  });
});
