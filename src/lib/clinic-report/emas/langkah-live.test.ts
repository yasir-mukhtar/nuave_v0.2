// @vitest-environment node
/**
 * PR 6b-1, second review (290b-N3, the reviewer's probe P7): the step and
 * the live clients together. `langkahEmas` runs through
 * `liveClinicProviders` with the network mocked (no model is called, no
 * key is real), so the attempt the step writes, the claim the client makes
 * of its reservation (290b-N2), the request, and the settling are tested
 * as one path.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SPEND_UNITS_PER_USD } from "../../spending/spend-ledger";
import { ANALYST_MODEL, CLAIM_KIND, liveClinicProviders } from "../providers";
import { queueForFounder, resumeFromQueue } from "../release";
import { jawabanTiruan } from "./jawaban-tiruan.test-helper";
import { INTAKE_SINTETIS, ORDER_SINTETIS } from "./kasus-sintetis.test-helper";
import { dunia, type Dunia } from "./langkah.test-helper";
import {
  JENIS_EMAS,
  idReservasi,
  type BodyCoba,
  type BodyHasil,
} from "./percobaan";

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
/** The writer's stream: finished, with usage, and a bill only when one
 * is given. */
const chatStream = (text: string, cost?: number) =>
  new Response(
    [
      { choices: [{ delta: { content: text } }] },
      { choices: [{ delta: {}, finish_reason: "stop" }] },
      {
        choices: [],
        usage: {
          prompt_tokens: 900,
          completion_tokens: 700,
          ...(cost === undefined ? {} : { cost }),
        },
      },
    ]
      .map((l) => `data: ${JSON.stringify(l)}\n\n`)
      .join("") + "data: [DONE]\n\n",
    { headers: { "content-type": "text/event-stream" } },
  );

const ledger = () =>
  w.rows<{
    id: string;
    status: string;
    provider: string;
    held_units: number;
    reserved_units: number;
  }>(
    "SELECT id, status, provider, held_units, reserved_units FROM provider_spend WHERE kind = 'order_call' AND order_id = ? ORDER BY created_at, id",
    ORDER_SINTETIS,
  );
const records = <T>(kind: string) =>
  w
    .rows<{ item: string; body: string }>(
      "SELECT item, body FROM clinic_records WHERE kind = ? ORDER BY rowid",
      kind,
    )
    .map((r) => ({ item: r.item, body: JSON.parse(r.body) as T }));

/** The order of the calls, from a run with the fake clients. */
async function urutan(): Promise<string[]> {
  const f = dunia();
  await f.siapkan();
  f.jawab = (l) => ({ text: J[l] });
  await f.jalankan();
  const o = f.dikirim.map((d) => d.langkah);
  f.tutup();
  return o;
}

describe("the step through the live clients, the network mocked", () => {
  it("a whole run: one claim, one request and one ledger row per attempt, each row reserved when its request left; billed rows settle, the writer's keep their ceilings (probe P7)", async () => {
    const order = await urutan();
    w = dunia();
    await w.siapkan();
    let i = 0;
    const seen: Array<{ host: string; status: string }> = [];
    fetchMock.mockImplementation(async (url: unknown) => {
      const langkah = order[i++];
      const u = String(url);
      const coba = records<BodyCoba>(JENIS_EMAS.coba).at(-1)!;
      const row = ledger().find((r) => r.id === coba.body.reservasi)!;
      seen.push({ host: new URL(u).host, status: row.status });
      w.majukan(30_000);
      return u.includes("cheaperinference")
        ? chatStream(J[langkah])
        : analystOk(J[langkah]);
    });
    const klien = liveClinicProviders({ firecrawlKey: "" });
    const steps = [];
    for (let n = 0; n < 40; n++) {
      const r = await w.langkah({ ...w.deps(), klien });
      steps.push(r);
      if (r.kind !== "progress") break;
    }
    expect(steps.at(-1)?.kind).toBe("report_done");
    const coba = records<BodyCoba>(JENIS_EMAS.coba);
    const hasil = records<BodyHasil>(JENIS_EMAS.hasil);
    const claims = records<{ provider: string }>(CLAIM_KIND);
    const rows = ledger();
    expect(coba).toHaveLength(order.length);
    expect(fetchMock).toHaveBeenCalledTimes(coba.length);
    expect(rows).toHaveLength(coba.length);
    expect(claims.map((c) => c.item)).toEqual(
      coba.map((c) => idReservasi(ORDER_SINTETIS, c.item)),
    );
    expect(seen.every((s) => s.status === "reserved")).toBe(true);
    for (const h of hasil) {
      const c = coba.find((x) => x.item === h.item)!;
      const r = rows.find((x) => x.id === c.body.reservasi)!;
      expect(h.body).toMatchObject({ sebab: null, lewatPlafon: false });
      if (c.body.setelan.klien === "analyst") {
        // Billed: settled to the bill, under the ceiling.
        expect(h.body.dariTagihan).toBe(true);
        expect(r.status).toBe("settled");
        expect(r.held_units / SPEND_UNITS_PER_USD).toBeCloseTo(
          h.body.biayaUsd,
          6,
        );
        expect(h.body.biayaUsd).toBeLessThan(c.body.terburukUsd);
      } else {
        // No bill on a stream: the ceiling is kept.
        expect(h.body).toMatchObject({
          dariTagihan: false,
          biayaUsd: c.body.terburukUsd,
        });
        expect(r.status).toBe("reserved");
      }
    }
    expect(
      new Set(seen.map((s) => s.host)).size,
      "both providers were called",
    ).toBe(2);
  });

  it("a claim written, then the worker dies before the request: the attempt is uncertain and waits; after Lanjutkan the retry claims its own row and is sent once", async () => {
    w = dunia();
    await w.siapkan();
    fetchMock.mockImplementation(async () => analystOk(J.rencana));
    const klien = liveClinicProviders({ firecrawlKey: "" });
    await w.langkah({ ...w.deps(), klien }); // the material
    // The worker dies right after the claim: its next write never ends.
    let sampai!: () => void;
    const parkir = new Promise<void>((r) => (sampai = r));
    const mati = {
      prepare(sql: string) {
        const st = w.db.prepare(sql);
        return {
          bind(...v: unknown[]) {
            const b = st.bind(...v);
            if (v[1] !== "call") return b;
            return {
              ...b,
              run: () => {
                sampai();
                return new Promise<never>(() => {});
              },
            };
          },
        };
      },
      batch: w.db.batch.bind(w.db),
    };
    void w.langkah({ ...w.deps(), db: mati, klien });
    await parkir;
    const id = idReservasi(ORDER_SINTETIS, "rencana#1");
    expect(records(CLAIM_KIND).map((c) => c.item)).toEqual([id]);
    expect(fetchMock).not.toHaveBeenCalled();
    w.majukan(400_000);
    expect(await w.langkah({ ...w.deps(), klien })).toMatchObject({
      kind: "failed",
      code: "emas_tak_pasti",
      calls: 0,
    });
    expect(ledger()).toEqual([
      expect.objectContaining({ id, status: "reserved" }),
    ]);
    await queueForFounder(w.db, {
      orderId: ORDER_SINTETIS,
      reason: "emas_tak_pasti",
      now: w.now(),
    });
    w.majukan(60_000);
    expect(
      await resumeFromQueue(w.db, {
        orderId: ORDER_SINTETIS,
        now: w.now(),
        dailyLimitUnits: 50 * SPEND_UNITS_PER_USD,
        deadlineMs: 4 * 60 * 60 * 1000,
      }),
    ).toBe("resumed");
    w.majukan(1_000);
    expect(await w.langkah({ ...w.deps(), klien })).toMatchObject({
      kind: "progress",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(records(CLAIM_KIND).map((c) => c.item)).toEqual([
      id,
      idReservasi(ORDER_SINTETIS, "rencana#2"),
    ]);
  });

  it("a billed empty penulis answer above its reservation: the ledger books the whole charge and the order waits (Astra on #290, third look, point 5)", async () => {
    const order = await urutan();
    w = dunia();
    await w.siapkan();
    let i = 0;
    fetchMock.mockImplementation(async (url: unknown) => {
      const langkah = order[i++];
      w.majukan(30_000);
      if (!String(url).includes("cheaperinference"))
        return analystOk(J[langkah]);
      // Empty, not cut, and billed USD 5: far above its ceiling.
      return langkah === "naskah-1"
        ? chatStream("", 5)
        : chatStream(J[langkah]);
    });
    const klien = liveClinicProviders({ firecrawlKey: "" });
    let r;
    for (let n = 0; n < 40; n++) {
      r = await w.langkah({ ...w.deps(), klien });
      if (r.kind !== "progress") break;
    }
    expect(r).toMatchObject({ kind: "failed", code: "emas_lewat_plafon" });
    const fetched = fetchMock.mock.calls.length;
    const c = records<BodyCoba>(JENIS_EMAS.coba).at(-1)!;
    expect(c.item).toBe("naskah-1#1");
    expect(c.body.terburukUsd).toBeLessThan(5);
    const h = records<BodyHasil>(JENIS_EMAS.hasil).find(
      (x) => x.item === "naskah-1#1",
    )!;
    expect(h.body).toMatchObject({
      jawaban: null,
      sebab: "gagal",
      galat: "BilledResponseError: Cheaper Inference gave an empty answer.",
      dariTagihan: true,
      biayaUsd: 5,
      lewatPlafon: true,
    });
    expect(ledger().find((x) => x.id === c.body.reservasi)).toMatchObject({
      status: "settled",
      held_units: 5 * SPEND_UNITS_PER_USD,
    });
    // Until a Lanjutkan after it, nothing more is sent.
    expect(await w.langkah({ ...w.deps(), klien })).toMatchObject({
      code: "emas_lewat_plafon",
    });
    expect(fetchMock).toHaveBeenCalledTimes(fetched);
  });

  it("a penulis stream that sends a USD 5 bill and then breaks: the ledger books USD 5 and the order waits before another send (Astra on #290, fourth look, point 5)", async () => {
    const order = await urutan();
    w = dunia();
    await w.siapkan();
    const enc = new TextEncoder();
    let i = 0;
    fetchMock.mockImplementation(async (url: unknown) => {
      const langkah = order[i++];
      w.majukan(30_000);
      if (!String(url).includes("cheaperinference"))
        return analystOk(J[langkah]);
      if (langkah !== "naskah-1") return chatStream(J[langkah]);
      // Half an answer, then its bill, then the connection breaks.
      let k = 0;
      return new Response(
        new ReadableStream<Uint8Array>({
          pull(c) {
            if (k++ === 0)
              c.enqueue(
                enc.encode(
                  [
                    { choices: [{ delta: { content: "separuh jawaban" } }] },
                    { choices: [], billing: { billed_cost_usd: 5 } },
                  ]
                    .map((x) => `data: ${JSON.stringify(x)}\n\n`)
                    .join(""),
                ),
              );
            else c.error(new TypeError("terminated"));
          },
        }),
        { headers: { "content-type": "text/event-stream" } },
      );
    });
    const klien = liveClinicProviders({ firecrawlKey: "" });
    let r;
    for (let n = 0; n < 40; n++) {
      r = await w.langkah({ ...w.deps(), klien });
      if (r.kind !== "progress") break;
    }
    expect(r).toMatchObject({ kind: "failed", code: "emas_lewat_plafon" });
    const fetched = fetchMock.mock.calls.length;
    const c = records<BodyCoba>(JENIS_EMAS.coba).at(-1)!;
    expect(c.item).toBe("naskah-1#1");
    const h = records<BodyHasil>(JENIS_EMAS.hasil).find(
      (x) => x.item === "naskah-1#1",
    )!;
    expect(h.body).toMatchObject({
      jawaban: null,
      sebab: "gagal",
      dariTagihan: true,
      biayaUsd: 5,
      lewatPlafon: true,
    });
    expect(h.body.galat).toMatch(
      /^BilledResponseError: The stream broke after its bill was read \(TypeError: terminated\)/,
    );
    expect(ledger().find((x) => x.id === c.body.reservasi)).toMatchObject({
      status: "settled",
      held_units: 5 * SPEND_UNITS_PER_USD,
    });
    expect(await w.langkah({ ...w.deps(), klien })).toMatchObject({
      code: "emas_lewat_plafon",
    });
    expect(fetchMock).toHaveBeenCalledTimes(fetched);
  });
});
