// @vitest-environment node
/**
 * PR 6b-1 of the gold recipe port: the assembly's two refusals, which the
 * sequence throws before its first call (288-N2), make the order wait for
 * Yasir, with nothing sent or reserved. Neither can happen on a case the
 * recipe builds today (its fact book is always counted under the rule the
 * box describes, and the assembly always ends with code's appendix), so
 * the check before the first call is made to throw here.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { dunia, type Dunia } from "./langkah.test-helper";
import { AturanHitungError, TanpaLampiranError } from "./rakit";

const lempar = vi.hoisted(() => ({ galat: null as Error | null }));

vi.mock("./rakit", async (asli) => {
  const m = await asli<typeof import("./rakit")>();
  return {
    ...m,
    pastikanBisaDirakit: (k: Parameters<typeof m.pastikanBisaDirakit>[0]) => {
      if (lempar.galat) throw lempar.galat;
      return m.pastikanBisaDirakit(k);
    },
  };
});

let w: Dunia;
afterEach(() => {
  lempar.galat = null;
  w?.tutup();
});

describe("the assembly's refusals make the order wait, before any call", () => {
  it.each([
    ["emas_aturan_hitung", new AturanHitungError(1), /aturan hitung 1/],
    [
      "emas_tanpa_lampiran",
      new TanpaLampiranError(),
      /tidak berakhir dengan lampiran/,
    ],
  ] as const)("%s", async (code, galat, alasan) => {
    w = dunia();
    await w.siapkan();
    lempar.galat = galat;
    const [r] = await w.jalankan();
    expect(r).toMatchObject({ kind: "failed", code, calls: 0 });
    expect(r.kind === "failed" && r.alasan).toMatch(alasan);
    expect(w.dikirim).toEqual([]);
    expect(
      w.rows("SELECT item FROM clinic_records WHERE kind = 'e-coba'"),
    ).toEqual([]);
    expect(
      w.rows("SELECT id FROM provider_spend WHERE kind = 'order_call'"),
    ).toEqual([]);
    // The reason is on record for the review card.
    expect(
      w
        .rows<{ body: string }>(
          "SELECT body FROM clinic_records WHERE kind = 'e-tunggu'",
        )
        .map((x) => JSON.parse(x.body).code),
    ).toEqual([code]);
  });

  it("the same refusal after calls were made: the order waits, and the calls already made stay saved", async () => {
    w = dunia();
    await w.siapkan();
    expect((await w.jalankan(2)).map((s) => s.calls)).toEqual([0, 1]);
    lempar.galat = new TanpaLampiranError();
    expect(await w.langkah()).toMatchObject({
      code: "emas_tanpa_lampiran",
      calls: 0,
    });
    expect(
      w.rows("SELECT item FROM clinic_records WHERE kind = 'e-hasil'"),
    ).toEqual([{ item: "rencana#1" }]);
  });
});
