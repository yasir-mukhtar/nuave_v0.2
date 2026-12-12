// @vitest-environment node
/**
 * PR 6b-1, fix round (Astra on #290, point 1): the engine reserves, and
 * checks against the USD 10 cap, the ceiling of what a call can bill
 * (`plafonUsd`), not the runner's estimate at 1.5 characters a token
 * (`terburukUsd`). Token-dense text makes more tokens than that estimate
 * allows; it never makes more tokens than bytes.
 */
import { afterEach, describe, expect, it } from "vitest";

import { usdToUnits } from "../../spending/spend-ledger";
import { MODEL_PRICES } from "../call-table";
import {
  FAKTOR_HARGA_PENGGANTI,
  plafonUsd,
  TOKEN_BINGKAI,
  terburukUsd,
} from "./biaya";
import { jawabanTiruan } from "./jawaban-tiruan.test-helper";
import { kasusDariBeku } from "./kasus";
import {
  INTAKE_SINTETIS,
  MULAI_SINTETIS,
  ORDER_SINTETIS,
} from "./kasus-sintetis.test-helper";
import { dunia, type Dunia } from "./langkah.test-helper";
import { MODEL_PERAN } from "./panggilan";
import { setelanPanggilan, urutanEmas } from "./urutan";

const J = jawabanTiruan({ intake: INTAKE_SINTETIS });
/** Four bytes and two UTF-16 units a character. */
const PADAT = "😀";

let w: Dunia;
afterEach(() => w?.tutup());

describe("plafonUsd", () => {
  it("counts every UTF-8 byte as a token, the framing and the cached prefix at the cache-write price, and every output token", () => {
    const user = PADAT.repeat(50_000);
    expect(user.length).toBe(100_000);
    const price = MODEL_PRICES[MODEL_PERAN.penulis];
    // The penulis's row is a stand-in nobody read: four times it, inside
    // the engine's ceiling only (review 290b-N1).
    expect(FAKTOR_HARGA_PENGGANTI).toEqual({
      penyelidik: 1,
      penulis: 4,
      penyunting: 1,
    });
    expect(plafonUsd({ peran: "penulis", user, maxTokens: 20_000 })).toBe(
      Math.ceil(
        ((((200_000 + 2 * TOKEN_BINGKAI) * price.inputPerM +
          20_000 * price.outputPerM) *
          4) /
          1e6) *
          1e6,
      ) / 1e6,
    );
    const analyst = MODEL_PRICES[MODEL_PERAN.penyelidik];
    expect(
      plafonUsd({
        peran: "penyelidik",
        system: "s".repeat(1_000),
        cached: "é".repeat(10_000),
        user: "u".repeat(3_000),
        maxTokens: 1_000,
      }),
    ).toBe(
      Math.ceil(
        (((3_000 + 2 * (1_000 + 20_000 + TOKEN_BINGKAI)) * analyst.inputPerM +
          1_000 * analyst.outputPerM) /
          1e6) *
          1e6,
      ) / 1e6,
    );
  });

  it("on token-dense text the runner's estimate understates what a call can bill; the ceiling does not", () => {
    const call = {
      langkah: "temuan-1",
      peran: "penyelidik" as const,
      system: "sistem",
      cached: PADAT.repeat(60_000),
      user: PADAT.repeat(30_000),
      maxTokens: 24_000,
      timeoutMs: 240_000,
      cacheWarm: false,
    };
    const price = MODEL_PRICES[MODEL_PERAN.penyelidik];
    // A tokenizer may give each byte a token: what the call could bill.
    const bisa =
      ((120_000 + 2 * (6 + 240_000)) * price.inputPerM +
        24_000 * price.outputPerM) /
      1e6;
    expect(terburukUsd(call)).toBeLessThan(bisa * 0.6);
    expect(plafonUsd(call)).toBeGreaterThanOrEqual(bisa);
  });
});

describe("the step, near the cap, on token-dense input", () => {
  it("refuses before sending a call the runner's estimate would let through", async () => {
    w = dunia();
    await w.siapkan();
    // A plan that carries 120,000 emoji: every later investigator call
    // sends it uncached.
    const padat = `${J.rencana}\n\n${PADAT.repeat(120_000)}`;
    w.jawab = (l) => ({ text: l === "rencana" ? padat : J[l] });
    expect((await w.jalankan(2)).map((s) => s.calls)).toEqual([0, 1]);
    // The call due next, as the step will size it (the cache is warm).
    const k = await kasusDariBeku(w.db, {
      orderId: ORDER_SINTETIS,
      intake: INTAKE_SINTETIS,
      startedAt: MULAI_SINTETIS,
    });
    const h = urutanEmas({
      kasus: k,
      jawab: (l) => (l.panggilan.langkah === "rencana" ? padat : undefined),
    });
    expect(h.menunggu?.panggilan.langkah).toBe("temuan-1");
    const call = setelanPanggilan(h.menunggu!, true);
    const lama = terburukUsd({ ...call, cacheWarm: false });
    const baru = plafonUsd(call);
    expect(baru - lama).toBeGreaterThan(0.5);
    // What is spent leaves room for the estimate, not for the ceiling.
    const spent = 10 - 0.05 - (lama + baru) / 2;
    await w.db
      .prepare(
        `INSERT INTO provider_spend (id, day, status, provider, stage, reserved_units,
           held_units, created_at, kind, order_id, test)
         VALUES ('data', '2026-12-01', 'settled', 'dataforseo', 'observation', ?1, ?1, ?2,
                 'order_call', ?3, 1)`,
      )
      .bind(usdToUnits(spent), MULAI_SINTETIS, ORDER_SINTETIS)
      .run();
    const r = await w.langkah();
    expect(r).toMatchObject({ kind: "failed", code: "emas_batas", calls: 0 });
    expect(r.kind === "failed" && r.alasan).toContain(
      `biaya terburuk USD ${baru.toFixed(4)}`,
    );
    expect(
      w.rows("SELECT item FROM clinic_records WHERE kind = 'e-coba'"),
    ).toEqual([{ item: "rencana#1" }]);
  });
});
