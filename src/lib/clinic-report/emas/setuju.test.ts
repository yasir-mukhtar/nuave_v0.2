// @vitest-environment node
/**
 * Gold recipe port, PR 6b-2, fix round 1 (review 292-N5): the guards of a
 * build approval that sit behind another check, each tested alone by
 * getting past the check in front of it.
 *
 * `approveBuildFromQueue` reads the wait, then writes the approval and
 * lets the order go on in one batch whose two statements guard themselves
 * again. Here the wait changes between the read and the write (another
 * entry into the queue), the approval is not written, or the order is not
 * a gold recipe order at all. The real route, runner and review route on
 * a local SQLite D1; no model, no provider, no network.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getCloudflareContext: vi.fn(),
  /** Calls of `approveBuildFromQueue` the review route made. */
  setuju: vi.fn(),
}));
vi.mock("@opennextjs/cloudflare", () => ({
  getCloudflareContext: mocks.getCloudflareContext,
}));
vi.mock("../release", async (original) => {
  const real = await original<typeof import("../release")>();
  return {
    ...real,
    approveBuildFromQueue: (
      ...args: Parameters<typeof real.approveBuildFromQueue>
    ) => {
      mocks.setuju(args[1]);
      return real.approveBuildFromQueue(...args);
    },
  };
});

import type { SpendDb } from "../../spending/spend-ledger";
import { queueForFounder } from "../release";
import { RECIPE_TEST_DEADLINE_MS } from "../resume";
import { BUILD_A, BUILD_B, bukaMesin, type Mesin } from "./mesin.test-helper";

// The function itself, never the recording wrapper above.
const { approveBuildFromQueue } =
  await vi.importActual<typeof import("../release")>("../release");

vi.setConfig({ testTimeout: 30_000 });

let m: Mesin;
afterEach(() => {
  m?.tutup();
  mocks.setuju.mockReset();
});

const LAIN = "2026-12-12T09:09:09.000Z";

const persetujuan = (id: string) =>
  m.rows<{ item: string }>(
    "SELECT item FROM clinic_records WHERE order_id = ? AND kind = 'e-build-setuju'",
    id,
  );

/** A gold recipe order that waits for the approval of build B. */
async function menungguBuildB() {
  m = bukaMesin(mocks);
  const id = await m.pesanEmas();
  vi.stubEnv("NUAVE_BUILD_ID", BUILD_B);
  const b = m.runner({ build: BUILD_B });
  const o = await m.sekali(b.d, id);
  expect(o.release_reason).toBe("emas_build_beda");
  return { id, since: o.release_since!, b };
}

/** The approval as the route asks for it, on `db`. */
const setujui = (db: SpendDb, id: string, since: string) =>
  approveBuildFromQueue(db, {
    orderId: id,
    build: BUILD_B,
    since,
    running: BUILD_B,
    now: m.now(),
    deadlineMs: RECIPE_TEST_DEADLINE_MS,
  });

/** The database as it is, except that `sebelum` runs right before the
 * approval's batch: after the function read the wait, before it writes. */
function sela(sebelum: () => void): SpendDb {
  return new Proxy(m.db, {
    get(target, key, receiver) {
      if (key === "batch")
        return (statements: Parameters<SpendDb["batch"]>[0]) => {
          sebelum();
          return target.batch(statements);
        };
      const value = Reflect.get(target, key, receiver);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}

async function masihMenunggu(id: string, since: string) {
  const o = (await m.order(id))!;
  expect(o.release_status).toBe("awaiting");
  expect(o.release_reason).toBe("emas_build_beda");
  expect(o.release_since).toBe(since);
  expect(o.release_resumed_at ?? null).toBeNull();
}

describe("the approval's own statements, past the check that reads the wait", () => {
  it("control: with nothing in between, the same call approves and the order goes on", async () => {
    const { id, since } = await menungguBuildB();
    expect(
      await setujui(
        sela(() => {}),
        id,
        since,
      ),
    ).toBe("build_approved");
    expect(persetujuan(id)).toEqual([{ item: BUILD_B }]);
    expect((await m.order(id))!.release_status ?? null).toBeNull();
  });

  it("the wait became another entry into the queue after it was read: the approval is not written (the first statement's guard on the entry)", async () => {
    const { id, since } = await menungguBuildB();
    const result = await setujui(
      sela(() =>
        m.rows("UPDATE orders SET release_since = ? WHERE id = ?", LAIN, id),
      ),
      id,
      since,
    );
    expect(result).toBe("not_waiting");
    // Nothing on record: the next step would still ask for an approval.
    expect(persetujuan(id)).toEqual([]);
    await masihMenunggu(id, LAIN);
  });

  it("the same, with an approval of that build already on record: the order does not go on (the second statement's guard on the entry)", async () => {
    const { id, since } = await menungguBuildB();
    m.rows(
      `INSERT INTO clinic_records (order_id, kind, item, body, cost_usd, ms, created_at)
       VALUES (?, 'e-build-setuju', ?, '{}', 0, 0, ?)`,
      id,
      BUILD_B,
      m.now().toISOString(),
    );
    const result = await setujui(
      sela(() =>
        m.rows("UPDATE orders SET release_since = ? WHERE id = ?", LAIN, id),
      ),
      id,
      since,
    );
    expect(result).toBe("not_waiting");
    await masihMenunggu(id, LAIN);
  });

  it("the approval could not be written: the order does not go on (the second statement's guard on the approval on record)", async () => {
    const { id, since, b } = await menungguBuildB();
    // The record table drops the approval, silently.
    m.d1.query(
      `CREATE TRIGGER tanpa_setuju BEFORE INSERT ON clinic_records
       WHEN NEW.kind = 'e-build-setuju'
       BEGIN SELECT RAISE(IGNORE); END`,
    );
    expect(await setujui(m.db, id, since)).toBe("not_waiting");
    expect(persetujuan(id)).toEqual([]);
    await masihMenunggu(id, since);
    // And through the route: the same, and no call follows.
    expect(
      (await m.kartu(id, "setujui_build", { build: BUILD_B, since }))!.result,
    ).toBe("not_waiting");
    await m.sekali(b.d, id);
    expect(b.calls).toEqual([]);
  });
});

describe("the saved wait must be a build wait, past the check of the build it names", () => {
  it("a newer saved wait of another kind that carries the same builds approves nothing", async () => {
    const { id, since } = await menungguBuildB();
    // The order's row still says it waits for a build approval, but the
    // newest wait its step saved is another one, with the builds copied in.
    m.majukan(1_000);
    m.rows(
      `INSERT INTO clinic_records (order_id, kind, item, body, cost_usd, ms, created_at)
       VALUES (?, 'e-tunggu', ?, ?, 0, 0, ?)`,
      id,
      m.now().toISOString(),
      JSON.stringify({
        code: "emas_gagal_teknis",
        alasan: "x",
        build: { asal: BUILD_A, berjalan: BUILD_B },
      }),
      m.now().toISOString(),
    );
    expect(await setujui(m.db, id, since)).toBe("build_changed");
    expect(persetujuan(id)).toEqual([]);
    await masihMenunggu(id, since);
  });
});

describe("the approval's recipe checks, past the check of the reason", () => {
  /** A fakta order made to look like one that waits for a build approval:
   * the reason, and the saved wait naming build B as running. */
  async function faktaMenyamar() {
    m = bukaMesin(mocks);
    vi.stubEnv("NUAVE_RESEP_EMAS", "");
    const r = await m.pesan({ recipe: "fakta" });
    const id = ((await r.json()) as { order_id: string }).order_id;
    vi.stubEnv("NUAVE_BUILD_ID", BUILD_B);
    await queueForFounder(m.db, {
      orderId: id,
      reason: "emas_build_beda",
      now: m.now(),
    });
    m.rows(
      `INSERT INTO clinic_records (order_id, kind, item, body, cost_usd, ms, created_at)
       VALUES (?, 'e-tunggu', ?, ?, 0, 0, ?)`,
      id,
      m.now().toISOString(),
      JSON.stringify({
        code: "emas_build_beda",
        alasan: "x",
        build: { asal: BUILD_A, berjalan: BUILD_B },
      }),
      m.now().toISOString(),
    );
    const o = (await m.order(id))!;
    expect(o.release_reason).toBe("emas_build_beda");
    return { id, since: o.release_since! };
  }

  it("the function refuses an order whose stored recipe is not emas, by itself", async () => {
    const { id, since } = await faktaMenyamar();
    expect(await setujui(m.db, id, since)).toBe("not_waiting");
    expect(persetujuan(id)).toEqual([]);
    await masihMenunggu(id, since);
    // The disguise is otherwise complete: the same row, read as a gold
    // recipe order, is approved by the same call. So it was the recipe
    // check that refused.
    m.rows(
      "UPDATE orders SET intake_json = replace(intake_json, '\"fakta\"', '\"emas\"') WHERE id = ?",
      id,
    );
    expect(await setujui(m.db, id, since)).toBe("build_approved");
  });

  it("the route refuses it before the function is asked at all", async () => {
    const { id, since } = await faktaMenyamar();
    const view = (await m.kartu(id))!;
    expect(view.card).toMatchObject({ recipe: "fakta", emas: null });
    for (let i = 0; i < 2; i++)
      expect(
        (await m.kartu(id, "setujui_build", { build: BUILD_B, since }))!.result,
      ).toBe("not_waiting");
    expect(mocks.setuju).not.toHaveBeenCalled();
    expect(persetujuan(id)).toEqual([]);
    await masihMenunggu(id, since);
  });

  it("control: for a gold recipe order the route does ask the function, with the build and the wait named", async () => {
    const { id, since } = await menungguBuildB();
    expect(
      (await m.kartu(id, "setujui_build", { build: BUILD_B, since }))!.result,
    ).toBe("build_approved");
    expect(mocks.setuju).toHaveBeenCalledTimes(1);
    expect(mocks.setuju.mock.calls[0][0]).toMatchObject({
      orderId: id,
      build: BUILD_B,
      since,
      running: BUILD_B,
    });
  });
});
