// @vitest-environment node
/**
 * Gold recipe port, PR 6b-1, Astra on #290 (fourth look): every way control
 * can leave the live clients between "the request left" and "the cost is
 * booked", on the path of a caller holding its reservation (`reserved`).
 * Each row of the sweep in the PR body names its test here. A known bill
 * is never lost (it travels as the answer's cost, or as
 * `BilledResponseError`), and a non-bill is never booked as billed.
 *
 * Also `cheaperBilledUsd`, which is shared with the fakta path: a blank
 * bill no longer counts as 0, and every other input gives what main gave.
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
  cheaperBilledUsd,
  EmptyCutAnswerError,
  liveClinicProviders,
  RECIPE_WRITER_MODEL,
  type ChatCall,
} from "./providers";

const ORDER = "o-billing";
const NOW = new Date("2026-12-02T03:00:00.000Z");
let dir: string;
let d1: ReturnType<typeof openFileD1>;
let fetchMock: ReturnType<typeof vi.fn>;
let n = 0;
beforeEach(async () => {
  vi.stubEnv("NUAVE_AUDIT_MODE", "live");
  vi.stubEnv("NUAVE_ANTHROPIC_API_KEY", "an");
  vi.stubEnv("CHEAPERINFERENCE_API_KEY", "ck");
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  dir = mkdtempSync(join(tmpdir(), "nuave-billing-"));
  d1 = openFileD1(join(dir, "orders.sqlite"));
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

const scope = <T>(run: () => Promise<T>) =>
  withOrderSpend({ db: d1.db, orderId: ORDER, now: () => NOW }, run);

/** A fresh reservation row, as the recipe writes with its attempt. */
async function reserve(provider = "cheaper-inference", usd = 0.5) {
  const id = `e:${ORDER}:b#${++n}`;
  const r = await orderCallStatement(d1.db, {
    id,
    orderId: ORDER,
    provider,
    stage: "report",
    states: ["reporting"],
    units: usdToUnits(usd),
    at: NOW,
    capUnits: usdToUnits(10),
  }).run();
  expect(r.meta?.changes).toBe(1);
  return { id, boundUsd: usd };
}

const enc = new TextEncoder();
const sse = (chunks: unknown[]) =>
  chunks.map((c) => `data: ${JSON.stringify(c)}\n\n`).join("");
const streamed = (body: string) =>
  new Response(body + "data: [DONE]\n\n", {
    headers: { "content-type": "text/event-stream" },
  });
/** A stream that sends `head`, then breaks with `error` on the next read. */
const broken = (head: string, error: Error) => {
  let k = 0;
  return new Response(
    new ReadableStream<Uint8Array>({
      pull(c) {
        if (k++ === 0) c.enqueue(enc.encode(head));
        else c.error(error);
      },
    }),
    { headers: { "content-type": "text/event-stream" } },
  );
};
const text = (t: string) => ({ choices: [{ delta: { content: t } }] });
const finish = (reason = "stop") => ({
  choices: [{ delta: {}, finish_reason: reason }],
});
const usage = (extra: Record<string, unknown> = {}) => ({
  choices: [],
  usage: { prompt_tokens: 900, completion_tokens: 700, ...extra },
});
const timeout = () =>
  Object.assign(new Error("The operation timed out."), {
    name: "TimeoutError",
  });

const chatCall = (stream: boolean): ChatCall => ({
  model: RECIPE_WRITER_MODEL,
  user: "tugas",
  maxTokens: 1_000,
  stage: "report",
  purpose: "resep-naskah-1",
  effort: "low",
  stream,
});

/** What a call returned, or what it threw. */
type Outcome<T> = { ok?: T; err?: unknown };
type Answer = { costUsd: number; costBilled?: boolean; cut?: boolean };

/** One reserved chat call: what it returned or threw. */
async function chatReserved(
  response: () => Response,
  stream = true,
): Promise<Outcome<Answer>> {
  const reserved = await reserve();
  fetchMock.mockImplementation(async () => response());
  const { chat } = liveClinicProviders({ firecrawlKey: "" });
  return scope(() => chat({ ...chatCall(stream), reserved })).then(
    (r) => ({ ok: r as { costUsd: number; costBilled?: boolean } }),
    (e: unknown) => ({ err: e }),
  );
}
/** One ordinary chat call (no `reserved`): what it returned or threw. */
async function chatOrdinary(
  response: () => Response,
  stream = true,
): Promise<Outcome<Answer>> {
  fetchMock.mockImplementation(async () => response());
  const { chat } = liveClinicProviders({ firecrawlKey: "" });
  return scope(() => chat(chatCall(stream))).then(
    (r) => ({ ok: r as { costUsd: number } }),
    (e: unknown) => ({ err: e }),
  );
}
const billedError = (r: { err?: unknown }) => {
  expect(r.err).toBeInstanceOf(BilledResponseError);
  return r.err as BilledResponseError;
};

describe("the billing sweep: the chat client, for a caller holding its reservation", () => {
  it("C1: the request fails before any response (network, timeout): no bill is known, a plain error, so the caller keeps the ceiling", async () => {
    for (const e of [new TypeError("fetch failed"), timeout()]) {
      const r = await chatReserved(() => {
        throw e;
      });
      expect(r.err).toBe(e);
      expect(r.err).not.toBeInstanceOf(BilledResponseError);
    }
  });

  it("C2: the stream breaks, or times out, before any bill: a plain error, the ceiling kept", async () => {
    for (const e of [new TypeError("terminated"), timeout()]) {
      const r = await chatReserved(() =>
        broken(sse([text("separuh"), usage()]), e),
      );
      expect(r.err).toBe(e);
    }
  });

  it("C3: the stream breaks after its bill was read: the bill travels with the error (Astra, fourth look, point 5)", async () => {
    const e = new TypeError("terminated");
    const r = await chatReserved(() =>
      broken(sse([text("separuh"), usage({ cost: 5 })]), e),
    );
    const err = billedError(r);
    expect(err).toMatchObject({ costUsd: 5, costBilled: true });
    expect(err.cause).toBe(e);
    // An ordinary caller gets the very error the stream threw, as before.
    const o = await chatOrdinary(() =>
      broken(sse([text("separuh"), usage({ cost: 5 })]), e),
    );
    expect(o.err).toBe(e);
  });

  it("C4: a timeout mid-stream after the bill: the bill, and the error's cause still says it timed out", async () => {
    const err = billedError(
      await chatReserved(() =>
        broken(
          sse([text("x"), { choices: [], billing: { billed_cost_usd: 0.3 } }]),
          timeout(),
        ),
      ),
    );
    expect(err).toMatchObject({ costUsd: 0.3, costBilled: true });
    expect((err.cause as Error).name).toBe("TimeoutError");
  });

  it("C5: two billing events that differ: the larger is booked (an ordinary caller keeps the last, as before)", async () => {
    const body = () =>
      streamed(
        sse([
          text("jawaban"),
          usage({ cost: 0.4 }),
          finish(),
          usage({ cost: 0.1 }),
        ]),
      );
    expect((await chatReserved(body)).ok).toMatchObject({
      costUsd: 0.4,
      costBilled: true,
    });
    expect((await chatOrdinary(body)).ok).toMatchObject({ costUsd: 0.1 });
  });

  it("C6: a billing event after the finish chunk is read and booked", async () => {
    expect(
      (
        await chatReserved(() =>
          streamed(
            sse([
              text("jawaban"),
              finish(),
              { choices: [], billing: { billed_cost_usd: 0.25 } },
            ]),
          ),
        )
      ).ok,
    ).toMatchObject({ costUsd: 0.25, costBilled: true });
  });

  it("C7: a bill in usage only, streamed or not, is booked", async () => {
    expect(
      (
        await chatReserved(() =>
          streamed(sse([text("jawaban"), finish(), usage({ cost: 0.2 })])),
        )
      ).ok,
    ).toMatchObject({ costUsd: 0.2, costBilled: true });
    expect(
      (
        await chatReserved(
          () =>
            Response.json({
              choices: [
                { message: { content: "jawaban" }, finish_reason: "stop" },
              ],
              usage: { cost: 0.2 },
            }),
          false,
        )
      ).ok,
    ).toMatchObject({ costUsd: 0.2, costBilled: true });
  });

  it("C8: a bill given as a string is booked as its number", async () => {
    expect(
      (
        await chatReserved(() =>
          streamed(sse([text("jawaban"), finish(), usage({ cost: "0.3" })])),
        )
      ).ok,
    ).toMatchObject({ costUsd: 0.3, costBilled: true });
  });

  it("C9: a negative, NaN or non-numeric bill is no bill: the ceiling is kept", async () => {
    for (const cost of [-1, "-1", "NaN", "abc"]) {
      expect(
        (
          await chatReserved(() =>
            streamed(sse([text("jawaban"), finish(), usage({ cost })])),
          )
        ).ok,
      ).toMatchObject({ costUsd: 0.5, costBilled: false });
    }
  });

  it("C10: a blank billed_cost_usd beside a valid usage.cost: the usage cost is booked (Astra, fourth look, point 4)", async () => {
    expect(
      (
        await chatReserved(
          () =>
            Response.json({
              choices: [
                { message: { content: "jawaban" }, finish_reason: "stop" },
              ],
              billing: { billed_cost_usd: "  " },
              usage: { cost: 0.07 },
            }),
          false,
        )
      ).ok,
    ).toMatchObject({ costUsd: 0.07, costBilled: true });
  });

  it("C11: an explicit bill of 0 is a bill of 0", async () => {
    for (const cost of [0, "0"]) {
      expect(
        (
          await chatReserved(() =>
            streamed(sse([text("jawaban"), finish(), usage({ cost })])),
          )
        ).ok,
      ).toMatchObject({ costUsd: 0, costBilled: true });
    }
  });

  it("C12: a successful response whose body is not JSON: no bill, the ceiling kept", async () => {
    const err = billedError(
      await chatReserved(
        () => new Response("bukan json", { status: 200 }),
        false,
      ),
    );
    expect(err).toMatchObject({ costUsd: 0.5, costBilled: false });
  });

  it("C13: a JSON body with a bill but no choices: an empty answer, its bill booked", async () => {
    const err = billedError(
      await chatReserved(() => Response.json({ usage: { cost: 0.09 } }), false),
    );
    expect(err).toMatchObject({
      message: "Cheaper Inference gave an empty answer.",
      costUsd: 0.09,
      costBilled: true,
    });
  });

  it("C14: an unsuccessful status: its bill when it names one, else the ceiling", async () => {
    const withBill = billedError(
      await chatReserved(
        () => Response.json({ usage: { cost: 0.3 } }, { status: 500 }),
        false,
      ),
    );
    expect(withBill).toMatchObject({ costUsd: 0.3, costBilled: true });
    for (const status of [400, 429, 500, 529]) {
      const err = billedError(
        await chatReserved(() => new Response("{}", { status }), false),
      );
      expect(err.costBilled).toBe(false);
    }
  });

  it("C15: an empty answer that was not cut: its bill when it names one, else the ceiling", async () => {
    expect(
      billedError(
        await chatReserved(() =>
          streamed(sse([finish(), usage({ cost: 0.04 })])),
        ),
      ),
    ).toMatchObject({ costUsd: 0.04, costBilled: true });
    expect(
      billedError(await chatReserved(() => streamed(sse([finish(), usage()])))),
    ).toMatchObject({ costUsd: 0.5, costBilled: false });
  });

  it("C16: an empty answer that was cut: its bill when it names one, else the ceiling", async () => {
    for (const [extra, costUsd, costBilled] of [
      [{ cost: 0.06 }, 0.06, true],
      [{}, 0.5, false],
    ] as const) {
      const r = await chatReserved(() =>
        streamed(sse([finish("length"), usage(extra)])),
      );
      expect(r.err).toBeInstanceOf(EmptyCutAnswerError);
      expect(r.err).toMatchObject({ costUsd, costBilled });
    }
  });

  it("C17: a streamed response with no body: no bill, the ceiling kept", async () => {
    const err = billedError(
      await chatReserved(
        () =>
          new Response(null, {
            status: 200,
            headers: { "content-type": "text/event-stream" },
          }),
      ),
    );
    expect(err).toMatchObject({ costUsd: 0.5, costBilled: false });
  });

  it("C18: a finished answer: its bill when it names one, else the ceiling", async () => {
    expect(
      (
        await chatReserved(() =>
          streamed(sse([text("jawaban"), finish(), usage({ cost: 0.02 })])),
        )
      ).ok,
    ).toMatchObject({ costUsd: 0.02, costBilled: true });
    expect(
      (
        await chatReserved(() =>
          streamed(sse([text("jawaban"), finish(), usage()])),
        )
      ).ok,
    ).toMatchObject({ costUsd: 0.5, costBilled: false });
  });

  it("C19: the result record cannot be written: the answer and its bill are returned all the same", async () => {
    const reserved = await reserve();
    fetchMock.mockImplementation(async () =>
      streamed(sse([text("jawaban"), finish(), usage({ cost: 0.02 })])),
    );
    const rusak = {
      ...d1.db,
      prepare(sql: string) {
        const st = d1.db.prepare(sql);
        return {
          bind(...v: unknown[]) {
            const b = st.bind(...v);
            if (v[1] !== "call-result") return b;
            return {
              ...b,
              run: async () => {
                throw new Error("D1 tidak tersedia");
              },
            };
          },
        };
      },
    };
    const { chat } = liveClinicProviders({ firecrawlKey: "" });
    const r = await withOrderSpend(
      { db: rusak, orderId: ORDER, now: () => NOW },
      () => chat({ ...chatCall(true), reserved }),
    );
    expect(r).toMatchObject({ costUsd: 0.02, costBilled: true });
  });
});

describe("the billing sweep: the analyst client, for a caller holding its reservation", () => {
  const call = {
    system: "s",
    user: "u",
    maxTokens: 1_000,
    stage: "report" as const,
    purpose: "resep-rencana",
  };
  const event = (e: string, d: unknown) =>
    `event: ${e}\ndata: ${JSON.stringify(d)}\n\n`;
  const start = event("message_start", {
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
  });
  const block = (t: string) =>
    event("content_block_start", {
      type: "content_block_start",
      index: 0,
      content_block: { type: "text", text: "" },
    }) +
    event("content_block_delta", {
      type: "content_block_delta",
      index: 0,
      delta: { type: "text_delta", text: t },
    }) +
    event("content_block_stop", { type: "content_block_stop", index: 0 });
  const end = (stop: string) =>
    event("message_delta", {
      type: "message_delta",
      delta: { stop_reason: stop, stop_sequence: null },
      usage: { output_tokens: 200 },
    }) + event("message_stop", { type: "message_stop" });
  const sseResponse = (body: string) =>
    new Response(body, { headers: { "content-type": "text/event-stream" } });

  async function analystReserved(
    response: () => Response,
  ): Promise<Outcome<Answer>> {
    const reserved = await reserve("anthropic", 2);
    fetchMock.mockImplementation(async () => response());
    const { analyst } = liveClinicProviders({ firecrawlKey: "" });
    return scope(() => analyst({ ...call, reserved })).then(
      (r) => ({
        ok: r as { costUsd: number; costBilled?: boolean; cut: boolean },
      }),
      (e: unknown) => ({ err: e }),
    );
  }

  it("A1: the request is refused or fails before any stream (529, 500, 400): no bill is known, a plain error, the ceiling kept", async () => {
    for (const status of [529, 500, 400]) {
      const r = await analystReserved(() =>
        Response.json(
          { type: "error", error: { type: "overloaded_error", message: "x" } },
          { status },
        ),
      );
      expect(r.err).toBeInstanceOf(Error);
      expect(r.err).not.toBeInstanceOf(BilledResponseError);
    }
  });

  it("A2: the stream breaks mid-way, before the final usage: no bill is known, the ceiling kept", async () => {
    const r = await analystReserved(() =>
      broken(start + block("separuh"), new TypeError("terminated")),
    );
    expect(r.err).toBeInstanceOf(Error);
    expect(r.err).not.toBeInstanceOf(BilledResponseError);
  });

  it("A3: an error event mid-stream: no final usage, the ceiling kept", async () => {
    const r = await analystReserved(() =>
      sseResponse(
        start +
          block("separuh") +
          event("error", {
            type: "error",
            error: { type: "overloaded_error", message: "sibuk" },
          }),
      ),
    );
    expect(r.err).toBeInstanceOf(Error);
    expect(r.err).not.toBeInstanceOf(BilledResponseError);
  });

  it("A4: an empty answer that was not cut: the cost its usage billed travels with the error", async () => {
    const err = billedError(
      await analystReserved(() => sseResponse(start + end("end_turn"))),
    );
    expect(err.costBilled).toBe(true);
    expect(err.costUsd).toBeGreaterThan(0);
  });

  it("A5: a cut answer, empty or not, is returned with the cost its usage billed", async () => {
    for (const body of [
      start + end("max_tokens"),
      start + block("separuh") + end("max_tokens"),
    ]) {
      const r = await analystReserved(() => sseResponse(body));
      expect(r.ok).toMatchObject({ cut: true, costBilled: true });
      expect(r.ok!.costUsd).toBeGreaterThan(0);
    }
  });

  it("A6: a finished answer is returned with the cost its usage billed", async () => {
    const r = await analystReserved(() =>
      sseResponse(start + block("rencana") + end("end_turn")),
    );
    expect(r.ok).toMatchObject({ cut: false, costBilled: true });
    expect(r.ok!.costUsd).toBeGreaterThan(0);
  });
});

describe("cheaperBilledUsd (shared with the fakta path)", () => {
  /** The function as it is on main f787002. */
  const lama = (body: unknown): number | null => {
    const b = body as {
      billing?: { billed_cost_usd?: unknown };
      usage?: { cost?: unknown };
    } | null;
    for (const v of [b?.billing?.billed_cost_usd, b?.usage?.cost]) {
      const x = typeof v === "string" ? Number(v) : v;
      if (typeof x === "number" && Number.isFinite(x) && x >= 0) return x;
    }
    return null;
  };
  const kosong = (v: unknown) => typeof v === "string" && !v.trim();
  const nilai: unknown[] = [
    undefined,
    null,
    0,
    "0",
    0.3,
    "0.3",
    " 0.3 ",
    "1e-3",
    -1,
    "-1",
    Number.NaN,
    "NaN",
    Number.POSITIVE_INFINITY,
    "Infinity",
    "abc",
    "",
    "   ",
    "\t\n",
    true,
    {},
    [],
  ];

  it("a blank billed_cost_usd beside a valid usage.cost gives the usage cost; numeric 0 stays 0; a blank alone gives null", () => {
    expect(
      cheaperBilledUsd({
        billing: { billed_cost_usd: "" },
        usage: { cost: 0.07 },
      }),
    ).toBe(0.07);
    expect(
      cheaperBilledUsd({
        billing: { billed_cost_usd: "  " },
        usage: { cost: "0.07" },
      }),
    ).toBe(0.07);
    expect(
      cheaperBilledUsd({
        billing: { billed_cost_usd: 0 },
        usage: { cost: 0.07 },
      }),
    ).toBe(0);
    expect(
      cheaperBilledUsd({
        billing: { billed_cost_usd: "0" },
        usage: { cost: 0.07 },
      }),
    ).toBe(0);
    expect(cheaperBilledUsd({ usage: { cost: 0 } })).toBe(0);
    expect(cheaperBilledUsd({ billing: { billed_cost_usd: "" } })).toBeNull();
    expect(
      cheaperBilledUsd({
        billing: { billed_cost_usd: " " },
        usage: { cost: "" },
      }),
    ).toBeNull();
  });

  it("every other input gives what main gave: only a blank string changes, toward the real charge", () => {
    let sama = 0;
    for (const bill of nilai)
      for (const cost of nilai)
        for (const body of [
          { billing: { billed_cost_usd: bill }, usage: { cost } },
          { billing: { billed_cost_usd: bill } },
          { usage: { cost } },
        ]) {
          const baru = cheaperBilledUsd(body);
          const b = body as {
            billing?: { billed_cost_usd?: unknown };
            usage?: { cost?: unknown };
          };
          const pakaiKosong = [b.billing?.billed_cost_usd, b.usage?.cost];
          // Where main stopped at a blank string (as 0), the new one goes
          // on to the next field; anywhere else both agree.
          const lamaBerhentiDiKosong = (() => {
            for (const v of pakaiKosong) {
              if (kosong(v)) return true;
              if (lama({ usage: { cost: v } }) !== null) return false;
            }
            return false;
          })();
          if (lamaBerhentiDiKosong) {
            const lanjut = pakaiKosong.filter((v) => !kosong(v));
            expect(baru).toBe(
              lama({
                usage: {
                  cost: lanjut.find(
                    (v) => lama({ usage: { cost: v } }) !== null,
                  ),
                },
              }),
            );
          } else {
            expect(baru).toBe(lama(body));
            sama++;
          }
        }
    expect(sama).toBeGreaterThan(1_000);
    for (const body of [null, undefined, {}, "x", 3])
      expect(cheaperBilledUsd(body)).toBe(lama(body));
  });
});
