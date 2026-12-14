// @vitest-environment node
/**
 * PR 6b-1 of the gold recipe port: a call whose caller already holds its
 * reservation (`CallerReserved`, the recipe's attempt) is reserved once,
 * by the caller. The clients write no ledger row of their own and never
 * settle or release it, and send only after the ledger shows that very
 * row, for the order in scope and the client's provider, still reserved
 * and covering the bound (fix round, Astra on #290 point 2, 290-N4).
 * Every other call is reserved by the client, as before.
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { withOrderSpend } from "../spending/provider-spend";
import { openFileD1 } from "../spending/sqlite-d1.test-helper";
import { orderCallStatement, usdToUnits } from "../spending/spend-ledger";
import {
  ANALYST_MODEL,
  BilledResponseError,
  CallNotSentError,
  CLAIM_KIND,
  liveClinicProviders,
  RECIPE_WRITER_MODEL,
  ReservationClaimedError,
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
  vi.stubEnv("CHEAPERINFERENCE_API_KEY", "ck");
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

const analystAnswer = (
  usage: Record<string, unknown> = { input_tokens: 1_000, output_tokens: 1 },
) =>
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
              usage,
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

/** A reservation row as the gold recipe writes it with its attempt
 * (`orderCallStatement`). */
async function reserve(
  id: string,
  usd: number,
  opts: { provider?: string; orderId?: string } = {},
) {
  const r = await orderCallStatement(d1.db, {
    id,
    orderId: opts.orderId ?? ORDER,
    provider: opts.provider ?? "cheaper-inference",
    stage: "report",
    states: ["reporting"],
    units: usdToUnits(usd),
    at: NOW,
    capUnits: usdToUnits(10),
  }).run();
  expect(r.meta?.changes).toBe(1);
}
const row = (id: string) =>
  d1.query<{ status: string; held_units: number }>(
    "SELECT status, held_units FROM provider_spend WHERE id = ?",
    id,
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

  it("sends after the ledger shows the caller's row, writes no row of its own, settles nothing, and records the caller's bound", async () => {
    await reserve("e:a#1", 0.5);
    fetchMock.mockImplementation(async () => chatAnswer());
    const { chat } = liveClinicProviders({ firecrawlKey: "" });
    const r = await scope(() =>
      chat({ ...call, reserved: { id: "e:a#1", boundUsd: 0.5 } }),
    );
    expect(r).toMatchObject({ text: "tulisan", costUsd: 0.002 });
    expect(rows()).toEqual([{ status: "reserved", held_units: 50_000_000 }]);
    const sent = await listRecords<{ boundUsd: number }>(d1.db, ORDER, "call");
    expect(sent.map((s) => s.body.boundUsd)).toEqual([0.5]);
    // The request carries nothing of the reservation.
    const body = JSON.parse(
      (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1]
        .body as string,
    );
    expect(body).not.toHaveProperty("reserved");
  });

  it.each([
    ["no such row", async () => {}],
    [
      "a row of another order",
      async () => {
        await reserve("e:a#1", 0.5);
        d1.query(
          "UPDATE provider_spend SET order_id = 'lain' WHERE id = 'e:a#1'",
        );
      },
    ],
    [
      "a row of another provider",
      () => reserve("e:a#1", 0.5, { provider: "anthropic" }),
    ],
    ["a row smaller than the bound", () => reserve("e:a#1", 0.4)],
    [
      "a row already settled",
      async () => {
        await reserve("e:a#1", 0.5);
        d1.query(
          "UPDATE provider_spend SET status = 'settled' WHERE id = 'e:a#1'",
        );
      },
    ],
  ])("refuses before sending: %s", async (_name, setup) => {
    await setup();
    fetchMock.mockImplementation(async () => chatAnswer());
    const { chat } = liveClinicProviders({ firecrawlKey: "" });
    await expect(
      scope(() => chat({ ...call, reserved: { id: "e:a#1", boundUsd: 0.5 } })),
    ).rejects.toBeInstanceOf(CallNotSentError);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await listRecords(d1.db, ORDER, "call")).toEqual([]);
  });

  it("refuses before sending outside an order's scope", async () => {
    await reserve("e:a#1", 0.5);
    fetchMock.mockImplementation(async () => chatAnswer());
    const { chat } = liveClinicProviders({ firecrawlKey: "" });
    await expect(
      chat({ ...call, reserved: { id: "e:a#1", boundUsd: 0.5 } }),
    ).rejects.toBeInstanceOf(CallNotSentError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("a refused request: the caller's row is left as it was", async () => {
    await reserve("e:a#1", 0.5);
    fetchMock.mockImplementation(
      async () => new Response("{}", { status: 400 }),
    );
    const { chat } = liveClinicProviders({ firecrawlKey: "" });
    await expect(
      scope(() => chat({ ...call, reserved: { id: "e:a#1", boundUsd: 0.5 } })),
    ).rejects.toThrow("answered 400");
    expect(row("e:a#1")).toEqual([
      { status: "reserved", held_units: 50_000_000 },
    ]);
  });
});

describe("what a caller holding its row learns (290-N6)", () => {
  const call: ChatCall = {
    model: RECIPE_WRITER_MODEL,
    user: "tugas",
    maxTokens: 1_000,
    stage: "report",
    purpose: "resep-naskah-1",
    effort: "low",
    stream: false,
  };
  const noBill = () =>
    Response.json({
      choices: [{ message: { content: "tulisan" }, finish_reason: "stop" }],
      usage: { prompt_tokens: 100, completion_tokens: 50 },
    });

  it("whether the cost is a bill: the chat client says so only for a caller holding its row", async () => {
    await reserve("e:a#1", 0.5);
    await reserve("e:a#2", 0.5);
    const { chat } = liveClinicProviders({ firecrawlKey: "" });
    fetchMock.mockImplementation(async () => chatAnswer());
    expect(
      await scope(() =>
        chat({ ...call, reserved: { id: "e:a#1", boundUsd: 0.5 } }),
      ),
    ).toMatchObject({ costUsd: 0.002, costBilled: true });
    fetchMock.mockImplementation(async () => noBill());
    expect(
      await scope(() =>
        chat({ ...call, reserved: { id: "e:a#2", boundUsd: 0.5 } }),
      ),
    ).toMatchObject({ costUsd: 0.5, costBilled: false });
    // Every other caller gets the answer as before, with no such field.
    expect(await scope(() => chat(call))).not.toHaveProperty("costBilled");
  });

  it("no key: nothing is sent, and the caller is told so", async () => {
    vi.stubEnv("CHEAPERINFERENCE_API_KEY", "");
    vi.stubEnv("NUAVE_ANTHROPIC_API_KEY", "");
    await reserve("e:a#1", 0.5);
    await reserve("e:r#1", 2, { provider: "anthropic" });
    const { chat, analyst } = liveClinicProviders({ firecrawlKey: "" });
    await expect(
      scope(() => chat({ ...call, reserved: { id: "e:a#1", boundUsd: 0.5 } })),
    ).rejects.toBeInstanceOf(CallNotSentError);
    await expect(
      scope(() =>
        analyst({
          system: "s",
          user: "u",
          maxTokens: 1_000,
          stage: "report",
          purpose: "resep-rencana",
          reserved: { id: "e:r#1", boundUsd: 2 },
        }),
      ),
    ).rejects.toBeInstanceOf(CallNotSentError);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await listRecords(d1.db, ORDER, "call")).toEqual([]);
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

  it("sends after the ledger shows the caller's row, and writes no row of its own", async () => {
    await reserve("e:r#1", 2, { provider: "anthropic" });
    fetchMock.mockImplementation(async () => analystAnswer());
    const { analyst } = liveClinicProviders({ firecrawlKey: "" });
    const r = await scope(() =>
      analyst({ ...call, reserved: { id: "e:r#1", boundUsd: 2 } }),
    );
    expect(r).toMatchObject({
      text: "rencana",
      cut: false,
      meta: { stop: "end_turn" },
    });
    expect(rows()).toEqual([{ status: "reserved", held_units: 200_000_000 }]);
  });

  // PR 8 (294-N1): the cached prefix's tokens, as the usage billed them,
  // go back to a caller holding its reservation; every other caller's
  // answer is as before.
  it("tells a caller holding its row the cached prefix's tokens, as billed; the plain caller's answer has no such field", async () => {
    await reserve("e:r#1", 2, { provider: "anthropic" });
    fetchMock.mockImplementation(async () =>
      analystAnswer({
        input_tokens: 485,
        output_tokens: 1,
        cache_creation_input_tokens: 148_569,
        cache_read_input_tokens: 0,
      }),
    );
    const { analyst } = liveClinicProviders({ firecrawlKey: "" });
    const r = await scope(() =>
      analyst({ ...call, reserved: { id: "e:r#1", boundUsd: 2 } }),
    );
    expect(r.tembolok).toEqual({ baca: 0, tulis: 148_569 });
    const plain = await scope(() => analyst(call));
    expect(plain).not.toHaveProperty("tembolok");
    expect(plain).not.toHaveProperty("costBilled");
  });

  it("refuses before sending when the row is not the analyst's", async () => {
    await reserve("e:r#1", 2);
    fetchMock.mockImplementation(async () => analystAnswer());
    const { analyst } = liveClinicProviders({ firecrawlKey: "" });
    await expect(
      scope(() => analyst({ ...call, reserved: { id: "e:r#1", boundUsd: 2 } })),
    ).rejects.toBeInstanceOf(CallNotSentError);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("one reservation, one request (review 290b-N2)", () => {
  const call = {
    system: "sistem",
    user: "tugas",
    maxTokens: 1_000,
    stage: "report" as const,
    purpose: "resep-rencana",
  };

  it("the client claims the row before sending: a second request on the same reservation sends nothing, and the row stays held for the first", async () => {
    await reserve("e:r#1", 1.23, { provider: "anthropic" });
    fetchMock.mockImplementation(async () => analystAnswer());
    const { analyst } = liveClinicProviders({ firecrawlKey: "" });
    const send = () =>
      scope(() =>
        analyst({ ...call, reserved: { id: "e:r#1", boundUsd: 1.23 } }),
      );
    expect((await send()).text).toBe("rencana");
    const second = send();
    await expect(second).rejects.toBeInstanceOf(ReservationClaimedError);
    // Not "never sent": the first request may be billing, so the caller
    // must not release the row.
    await expect(second).rejects.not.toBeInstanceOf(CallNotSentError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(row("e:r#1")).toEqual([
      { status: "reserved", held_units: usdToUnits(1.23) },
    ]);
    const claims = await listRecords<{ provider: string; boundUsd: number }>(
      d1.db,
      ORDER,
      CLAIM_KIND,
    );
    expect(claims.map((c) => [c.item, c.body.provider])).toEqual([
      ["e:r#1", "anthropic"],
    ]);
  });

  it("the caller's bound is not trusted alone: a row smaller than the client's own bound for the call sends nothing (probe P10)", async () => {
    await reserve("e:r#1", 1.23, { provider: "anthropic" });
    fetchMock.mockImplementation(async () => analystAnswer());
    const { analyst } = liveClinicProviders({ firecrawlKey: "" });
    const send = () =>
      scope(() =>
        analyst({
          system: "s",
          user: "u".repeat(4_000_000),
          maxTokens: 64_000,
          stage: "report",
          purpose: "probe",
          reserved: { id: "e:r#1", boundUsd: 0.000001 },
        }),
      );
    await expect(send()).rejects.toBeInstanceOf(CallNotSentError);
    await expect(send()).rejects.toBeInstanceOf(CallNotSentError);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await listRecords(d1.db, ORDER, CLAIM_KIND)).toEqual([]);
    expect(row("e:r#1")).toEqual([
      { status: "reserved", held_units: usdToUnits(1.23) },
    ]);
    // The same for the chat client.
    await reserve("e:n#1", 0.01);
    const { chat } = liveClinicProviders({ firecrawlKey: "" });
    await expect(
      scope(() =>
        chat({
          model: RECIPE_WRITER_MODEL,
          user: "u".repeat(4_000_000),
          maxTokens: 64_000,
          stage: "report",
          purpose: "probe",
          reserved: { id: "e:n#1", boundUsd: 0.000001 },
        }),
      ),
    ).rejects.toBeInstanceOf(CallNotSentError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("a ledger that cannot be read or written sends nothing (290b-N3)", async () => {
    await reserve("e:r#1", 1.23, { provider: "anthropic" });
    fetchMock.mockImplementation(async () => analystAnswer());
    const rusak = {
      ...d1.db,
      prepare(sql: string) {
        if (!sql.includes("provider_spend")) return d1.db.prepare(sql);
        const gagal = () => {
          throw new Error("D1 tidak tersedia");
        };
        return {
          bind: () => ({
            run: async () => gagal(),
            first: async () => gagal(),
            all: async () => gagal(),
            runSync: gagal,
          }),
        };
      },
    };
    const { analyst } = liveClinicProviders({ firecrawlKey: "" });
    await expect(
      withOrderSpend({ db: rusak, orderId: ORDER, now: () => NOW }, () =>
        analyst({ ...call, reserved: { id: "e:r#1", boundUsd: 1.23 } }),
      ),
    ).rejects.toBeInstanceOf(CallNotSentError);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("a known bill travels with an unusable response (Astra on #290, third look, point 5)", () => {
  const chatCall: ChatCall = {
    model: RECIPE_WRITER_MODEL,
    user: "tugas",
    maxTokens: 1_000,
    stage: "report",
    purpose: "resep-naskah-1",
    effort: "low",
    stream: false,
  };
  const billed = (status: number, content: string) =>
    Response.json(
      {
        choices: [{ message: { content }, finish_reason: "stop" }],
        usage: { prompt_tokens: 100, completion_tokens: 50, cost: 0.3 },
      },
      { status },
    );

  it.each([
    [
      "an unsuccessful status with a bill",
      () => billed(500, "x"),
      "Cheaper Inference answered 500.",
      0.3,
      true,
    ],
    [
      "an empty answer, not cut, with a bill",
      () => billed(200, ""),
      "Cheaper Inference gave an empty answer.",
      0.3,
      true,
    ],
    [
      "a 4xx with no bill",
      () => new Response("{}", { status: 400 }),
      "Cheaper Inference answered 400.",
      0,
      false,
    ],
  ] as const)(
    "the chat client: %s",
    async (_name, response, message, costUsd, costBilled) => {
      await reserve("e:a#1", 0.5);
      fetchMock.mockImplementation(async () => response());
      const { chat } = liveClinicProviders({ firecrawlKey: "" });
      const sent = scope(() =>
        chat({ ...chatCall, reserved: { id: "e:a#1", boundUsd: 0.5 } }),
      );
      await expect(sent).rejects.toBeInstanceOf(BilledResponseError);
      await expect(sent).rejects.toMatchObject({
        message,
        costUsd,
        costBilled,
      });
      // Every other caller gets the plain error, as before.
      fetchMock.mockImplementation(async () => response());
      const plain = scope(() => chat(chatCall));
      await expect(plain).rejects.toThrow(message);
      await expect(plain).rejects.not.toBeInstanceOf(BilledResponseError);
      await expect(plain).rejects.toMatchObject({ name: "Error" });
    },
  );

  it("the analyst client: an empty answer, not cut, carries what its usage billed", async () => {
    await reserve("e:r#1", 2, { provider: "anthropic" });
    const leer = () =>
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
    fetchMock.mockImplementation(async () => leer());
    const { analyst } = liveClinicProviders({ firecrawlKey: "" });
    const call = {
      system: "s",
      user: "u",
      maxTokens: 1_000,
      stage: "report" as const,
      purpose: "resep-rencana",
    };
    const sent = scope(() =>
      analyst({ ...call, reserved: { id: "e:r#1", boundUsd: 2 } }),
    );
    await expect(sent).rejects.toBeInstanceOf(BilledResponseError);
    const e = (await sent.catch((x: unknown) => x)) as BilledResponseError;
    expect(e.message).toBe("The analyst gave an empty answer.");
    expect(e.costBilled).toBe(true);
    expect(e.costUsd).toBeGreaterThan(0);
    const plain = scope(() => analyst(call));
    await expect(plain).rejects.toThrow("The analyst gave an empty answer.");
    await expect(plain).rejects.not.toBeInstanceOf(BilledResponseError);
  });
});
