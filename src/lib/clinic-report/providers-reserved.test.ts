// @vitest-environment node
/**
 * PR 6b-1 of the gold recipe port: a call whose caller already holds its
 * reservation (`CallerReserved`, the recipe's attempt) is reserved once,
 * by the caller. The clients then write no ledger row of their own and
 * never settle or release it; every other call is reserved by the client,
 * as before.
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { withOrderSpend } from "../spending/provider-spend";
import { openFileD1 } from "../spending/sqlite-d1.test-helper";
import { usdToUnits } from "../spending/spend-ledger";
import {
  ANALYST_MODEL,
  liveClinicProviders,
  RECIPE_WRITER_MODEL,
  type ChatCall,
} from "./providers";
import { listRecords } from "./records";

const ORDER = "o-reserved";
const NOW = new Date("2026-12-02T03:00:00.000Z");
let dir: string;
let d1: ReturnType<typeof openFileD1>;
let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(async () => {
  vi.stubEnv("NUAVE_AUDIT_MODE", "live");
  vi.stubEnv("NUAVE_ANTHROPIC_API_KEY", "an");
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  dir = mkdtempSync(join(tmpdir(), "nuave-reserved-"));
  d1 = openFileD1(join(dir, "orders.sqlite"));
  // A live test order, reporting, with a USD 10 hold.
  await d1.db
    .prepare(
      `INSERT INTO orders (id, payment_kind, email, business_name, website,
         mode, environment, state, created_at, expires_at, started_at, deadline_at)
       VALUES (?1, 'test', 'uji@contoh.test', 'Klinik', 'https://klinik.test/',
               'live', 'production', 'reporting', ?2, ?3, ?2, ?3)`,
    )
    .bind(ORDER, NOW.toISOString(), "2026-12-31T00:00:00.000Z")
    .run();
  await d1.db
    .prepare(
      `INSERT INTO provider_spend (id, day, status, provider, stage,
         reserved_units, held_units, created_at, kind, order_id, test)
       VALUES ('hold', '2026-12-02', 'reserved', 'nuave', 'order_hold', ?1, ?1,
               ?2, 'order_hold', ?3, 1)`,
    )
    .bind(usdToUnits(10), NOW.toISOString(), ORDER)
    .run();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  d1.close();
  rmSync(dir, { recursive: true, force: true });
});

const rows = () =>
  d1.query<{ status: string; held_units: number }>(
    "SELECT status, held_units FROM provider_spend WHERE kind = 'order_call'",
  );
const scope = <T>(run: () => Promise<T>) =>
  withOrderSpend({ db: d1.db, orderId: ORDER, now: () => NOW }, run);

const chatAnswer = () =>
  Response.json({
    choices: [{ message: { content: "tulisan" }, finish_reason: "stop" }],
    usage: { prompt_tokens: 100, completion_tokens: 50, cost: 0.002 },
  });

const analystAnswer = () =>
  new Response(
    (
      [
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
              usage: { input_tokens: 1_000, output_tokens: 1 },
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
            delta: { type: "text_delta", text: "rencana" },
          },
        ],
        ["content_block_stop", { type: "content_block_stop", index: 0 }],
        [
          "message_delta",
          {
            type: "message_delta",
            delta: { stop_reason: "end_turn", stop_sequence: null },
            usage: { output_tokens: 200 },
          },
        ],
        ["message_stop", { type: "message_stop" }],
      ] as Array<[string, unknown]>
    )
      .map(([e, d]) => `event: ${e}\ndata: ${JSON.stringify(d)}\n\n`)
      .join(""),
    { headers: { "content-type": "text/event-stream" } },
  );

describe("the chat client", () => {
  const call: ChatCall = {
    model: RECIPE_WRITER_MODEL,
    user: "tugas",
    maxTokens: 1_000,
    stage: "report",
    purpose: "resep-naskah-1",
    effort: "low",
    stream: false,
  };

  it("reserves and settles its own row when the caller holds none (unchanged)", async () => {
    fetchMock.mockImplementation(async () => chatAnswer());
    const { chat } = liveClinicProviders({ firecrawlKey: "" });
    expect((await scope(() => chat(call))).text).toBe("tulisan");
    expect(rows()).toEqual([{ status: "settled", held_units: 200_000 }]);
  });

  it("writes no ledger row when the caller holds the reservation, and records the caller's worst case with the call", async () => {
    fetchMock.mockImplementation(async () => chatAnswer());
    const { chat } = liveClinicProviders({ firecrawlKey: "" });
    const r = await scope(() => chat({ ...call, reserved: { boundUsd: 0.5 } }));
    expect(r).toMatchObject({ text: "tulisan", costUsd: 0.002 });
    expect(rows()).toEqual([]);
    const sent = await listRecords<{ boundUsd: number }>(d1.db, ORDER, "call");
    expect(sent.map((s) => s.body.boundUsd)).toEqual([0.5]);
    // The request carries nothing of the reservation.
    const body = JSON.parse(
      (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1]
        .body as string,
    );
    expect(body).not.toHaveProperty("reserved");
  });

  it("a refused request: no ledger row is written or released by the client", async () => {
    fetchMock.mockImplementation(
      async () => new Response("{}", { status: 400 }),
    );
    const { chat } = liveClinicProviders({ firecrawlKey: "" });
    await expect(
      scope(() => chat({ ...call, reserved: { boundUsd: 0.5 } })),
    ).rejects.toThrow("answered 400");
    expect(rows()).toEqual([]);
  });
});

describe("the analyst client", () => {
  const call = {
    system: "sistem",
    user: "tugas",
    maxTokens: 1_000,
    stage: "report" as const,
    purpose: "resep-rencana",
    cached: "bahan",
    cacheWarm: false,
  };

  it("reserves and settles its own row when the caller holds none (unchanged)", async () => {
    fetchMock.mockImplementation(async () => analystAnswer());
    const { analyst } = liveClinicProviders({ firecrawlKey: "" });
    expect((await scope(() => analyst(call))).text).toBe("rencana");
    expect(rows()).toHaveLength(1);
    expect(rows()[0].status).toBe("settled");
  });

  it("writes no ledger row when the caller holds the reservation", async () => {
    fetchMock.mockImplementation(async () => analystAnswer());
    const { analyst } = liveClinicProviders({ firecrawlKey: "" });
    const r = await scope(() =>
      analyst({ ...call, reserved: { boundUsd: 2 } }),
    );
    expect(r).toMatchObject({
      text: "rencana",
      cut: false,
      meta: { stop: "end_turn" },
    });
    expect(rows()).toEqual([]);
  });
});
