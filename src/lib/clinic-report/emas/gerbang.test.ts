// @vitest-environment node
/**
 * Gold recipe port, PR 6b-3 (review 292-N2): what a full run needs of the
 * order's USD 10, estimated from the order's own material, stage by stage.
 * The synthetic order ("Melati Dental", no real clinic) in a local SQLite
 * D1. Nothing is sent and nothing is paid. The same reckoning on the
 * exported orders is in `scripts/clinic-replay/emas-gerbang.spec.ts`.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { emasRunNeedUsd, MODEL_PRICES } from "../call-table";
import { usdToUnits } from "../../spending/spend-ledger";
import {
  panggilanGladi,
  perkiraanDariPanggilan,
  perkiraanJalan,
  perluJalanBaru,
} from "./gerbang";
import { kasusDariBeku } from "./kasus";
import {
  INTAKE_SINTETIS,
  MULAI_SINTETIS,
  ORDER_SINTETIS,
} from "./kasus-sintetis.test-helper";
import { gerbangEmas } from "./langkah";
import { BUILD_A, dunia, type Dunia } from "./langkah.test-helper";
import { MODEL_PERAN } from "./panggilan";

// Each full estimate is a few hundred milliseconds of CPU, and several tests
// here make three or more. On a busy CI runner that crosses the default five
// seconds, as in the other files that drive the engine.
vi.setConfig({ testTimeout: 30_000 });

let w: Dunia;
afterEach(() => w?.tutup());

const kasus = (w: Dunia) =>
  kasusDariBeku(w.db, {
    orderId: ORDER_SINTETIS,
    intake: INTAKE_SINTETIS,
    startedAt: MULAI_SINTETIS,
  });

describe("the estimate of a full run, from the order's own material", () => {
  it("walks the whole run once: every call with its real ceiling, the peak stage by stage, and one retry at the largest expected bill", async () => {
    w = dunia();
    await w.siapkan();
    const p = perkiraanJalan(await kasus(w));
    // The whole run, the extra steps included: the correction is always
    // counted, and both editor halves.
    expect(p.tahap.map((t) => t.langkah)).toEqual([
      "rencana",
      "temuan-1",
      "temuan-2",
      "temuan-3",
      "pembanding",
      "saran",
      "tutup",
      "cerita",
      "koreksi-lembar",
      "naskah-1",
      "naskah-2",
      "naskah-3",
      "naskah-4",
      "naskah-5",
      "sunting-1",
      "sunting-2",
    ]);
    // Stage by stage: what the calls before are expected to bill, plus
    // this call's ceiling.
    let terpakai = 0;
    for (const t of p.tahap) {
      expect(t.puncakUsd).toBeCloseTo(terpakai + t.plafonUsd, 6);
      expect(t.tagihanUsd).toBeLessThanOrEqual(t.plafonUsd);
      expect(t.tagihanUsd).toBeGreaterThan(0);
      terpakai += t.tagihanUsd;
    }
    expect(p.puncakUsd).toBe(Math.max(...p.tahap.map((t) => t.puncakUsd)));
    expect(p.tahap.find((t) => t.langkah === p.puncakDi)!.puncakUsd).toBe(
      p.puncakUsd,
    );
    expect(p.ulangUsd).toBe(Math.max(...p.tahap.map((t) => t.tagihanUsd)));
    expect(p.tahap.find((t) => t.langkah === p.ulangDi)!.tagihanUsd).toBe(
      p.ulangUsd,
    );
    expect(p.needUsd).toBeCloseTo(p.puncakUsd + p.ulangUsd, 6);
    // The writer's provider sends no bill: its ceiling stays held.
    for (const t of p.tahap.filter((t) => t.peran === "penulis"))
      expect(t.tagihanUsd).toBe(t.plafonUsd);
    expect(p.bahanBait).toBeGreaterThan(10_000);
  });

  it("more material raises only what the material makes: each investigator ceiling by the same amount, the cache-writing bill the most, and nothing of the writer or the editor", async () => {
    w = dunia();
    await w.siapkan();
    const calls = panggilanGladi(await kasus(w));
    const asal = perkiraanDariPanggilan(calls);
    const TAMBAH = 100_000;
    const besar = perkiraanDariPanggilan(
      calls.map((l) =>
        l.panggilan.cached === undefined
          ? l
          : {
              ...l,
              panggilan: {
                ...l.panggilan,
                cached: l.panggilan.cached + "x".repeat(TAMBAH),
              },
            },
      ),
    );
    expect(besar.bahanBait).toBe(asal.bahanBait + TAMBAH);
    // Every added byte is priced as written to the cache: twice the
    // investigator's input price. Nothing else of a ceiling moves.
    const naik =
      (TAMBAH * 2 * MODEL_PRICES[MODEL_PERAN.penyelidik].inputPerM) / 1e6;
    asal.tahap.forEach((t, i) => {
      const b = besar.tahap[i];
      if (t.peran === "penyelidik") {
        expect(b.plafonUsd - t.plafonUsd).toBeCloseTo(naik, 5);
        expect(b.tagihanUsd).toBeGreaterThan(t.tagihanUsd);
      } else expect(b).toMatchObject({ plafonUsd: t.plafonUsd });
      if (t.peran === "penulis") expect(b.tagihanUsd).toBe(t.tagihanUsd);
    });
    // The first call's expected bill grows far more than a later one's
    // (it writes the cache; they read it).
    const d = (l: string) =>
      besar.tahap.find((t) => t.langkah === l)!.tagihanUsd -
      asal.tahap.find((t) => t.langkah === l)!.tagihanUsd;
    expect(d("rencana")).toBeGreaterThan(10 * d("temuan-1"));
    // So the need does not grow by one ratio: the growth is the sum of
    // its parts, not the old need times the material's growth.
    expect(besar.needUsd).toBeGreaterThan(asal.needUsd);
    expect(besar.needUsd).toBeLessThan(
      asal.needUsd * (besar.bahanBait / asal.bahanBait),
    );
    expect(besar.needUsd - asal.needUsd).toBeLessThan(naik * 2.1);
  });
});

describe("what a full new run needs for an order, and what it has left", () => {
  it("a live order: the need from its material, the room from its hold and its calls", async () => {
    w = dunia();
    await w.siapkan();
    const p = perkiraanJalan(await kasus(w));
    expect(await perluJalanBaru(w.db, ORDER_SINTETIS)).toEqual({
      needUsd: p.needUsd,
      roomUsd: 10,
      dariBahan: true,
      cukup: true,
      perkiraan: p,
    });
    // Its calls so far count against what is left.
    await w.db
      .prepare(
        `INSERT INTO provider_spend (id, day, status, provider, stage, reserved_units,
           held_units, created_at, kind, order_id, test)
         VALUES ('data', '2026-12-01', 'settled', 'dataforseo', 'observation', ?1, ?1, ?2,
                 'order_call', ?3, 1)`,
      )
      .bind(usdToUnits(10 - p.needUsd + 0.01), MULAI_SINTETIS, ORDER_SINTETIS)
      .run();
    expect(await perluJalanBaru(w.db, ORDER_SINTETIS)).toMatchObject({
      needUsd: p.needUsd,
      roomUsd: expect.closeTo(p.needUsd - 0.01, 6),
      cukup: false,
    });
  });

  it("an order whose material cannot be read yet: the fixed number stands in, and says so", async () => {
    w = dunia();
    await w.siapkan();
    await w.db
      .prepare("DELETE FROM clinic_records WHERE kind = ?1")
      .bind("case-frozen")
      .run();
    expect(await perluJalanBaru(w.db, ORDER_SINTETIS)).toEqual({
      needUsd: emasRunNeedUsd(),
      roomUsd: 10,
      dariBahan: false,
      cukup: true,
      perkiraan: null,
    });
  });

  it("a synthetic order has no hold: nothing is refused", async () => {
    w = dunia({ mode: "synthetic" });
    await w.siapkan();
    expect(await perluJalanBaru(w.db, ORDER_SINTETIS)).toMatchObject({
      roomUsd: null,
      cukup: null,
      dariBahan: true,
    });
  });

  // Review 294-N6: the edge itself.
  it("what is left exactly equal to the need is enough; one cent less is not, at the gate too", async () => {
    w = dunia();
    await w.siapkan();
    const need = perkiraanJalan(await kasus(w)).needUsd;
    const data = (id: string, usd: number) =>
      w.db
        .prepare(
          `INSERT INTO provider_spend (id, day, status, provider, stage, reserved_units,
             held_units, created_at, kind, order_id, test)
           VALUES (?4, '2026-12-01', 'settled', 'dataforseo', 'observation', ?1, ?1, ?2,
                   'order_call', ?3, 1)`,
        )
        .bind(usdToUnits(usd), MULAI_SINTETIS, ORDER_SINTETIS, id)
        .run();
    await data("data", 10 - need);
    const pas = await perluJalanBaru(w.db, ORDER_SINTETIS);
    expect(pas.roomUsd).toBe(need);
    expect(pas.cukup).toBe(true);
    const deps = { db: w.db, now: w.now, build: BUILD_A };
    expect(await gerbangEmas(deps, { orderId: ORDER_SINTETIS })).toBeNull();
    expect(w.record("e-gerbang", BUILD_A)).toMatchObject({
      needUsd: need,
      roomUsd: need,
    });
    // One cent less left: refused, here and at the gate of another build.
    await data("data-2", 0.01);
    expect(await perluJalanBaru(w.db, ORDER_SINTETIS)).toMatchObject({
      cukup: false,
    });
    await w.db
      .prepare("DELETE FROM clinic_records WHERE kind = ?1")
      .bind("e-gerbang")
      .run();
    expect(await gerbangEmas(deps, { orderId: ORDER_SINTETIS })).toMatchObject({
      kind: "failed",
      code: "budget_short",
    });
    expect(w.record("e-gerbang", BUILD_A)).toBeNull();
    // Five full estimates in one test: more than the default five seconds.
  }, 30_000);

  // Review 294-N4: only a named "no material" refusal falls back.
  it("a case refused by name (no name forms) falls back to the fixed number", async () => {
    w = dunia();
    await w.siapkan();
    // The name forms are not part of the frozen fingerprint's kinds read
    // here: without them the case is refused by name.
    await w.db
      .prepare("DELETE FROM clinic_records WHERE kind = ?1")
      .bind("name-forms")
      .run();
    expect(await perluJalanBaru(w.db, ORDER_SINTETIS)).toMatchObject({
      needUsd: emasRunNeedUsd(),
      dariBahan: false,
      perkiraan: null,
    });
  });

  it("a read that fails is never taken for 'no material': the estimate throws, the gate passes nothing and records nothing", async () => {
    w = dunia();
    await w.siapkan();
    // The database fails on reading the case's records (after the frozen
    // record itself was found).
    let gagal = false;
    const db = new Proxy(w.db, {
      get(target, prop, receiver) {
        if (prop !== "prepare") return Reflect.get(target, prop, receiver);
        return (sql: string) => {
          if (
            gagal &&
            /FROM clinic_records/.test(sql) &&
            /item, body/.test(sql)
          )
            throw new Error("D1_ERROR: gagal membaca");
          return target.prepare(sql);
        };
      },
    });
    expect((await perluJalanBaru(db, ORDER_SINTETIS)).dariBahan).toBe(true);
    gagal = true;
    await expect(perluJalanBaru(db, ORDER_SINTETIS)).rejects.toThrow(
      "D1_ERROR",
    );
    await expect(
      gerbangEmas(
        { db, now: w.now, build: BUILD_A },
        { orderId: ORDER_SINTETIS },
      ),
    ).rejects.toThrow("D1_ERROR");
    expect(w.record("e-gerbang", BUILD_A)).toBeNull();
    expect(
      w.rows("SELECT 1 FROM clinic_records WHERE kind = 'e-tunggu'"),
    ).toEqual([]);
  });
});
