// @vitest-environment node
/**
 * PR 8 of the gold recipe port (294-N1, and Astra's critique of the first
 * fix, gaps 1 to 3): a call's ceiling counts the cached prefix (the system
 * text and the material) at the token count an earlier bill of THIS order
 * reported for those very bytes, under the same model and build; and the
 * engine reserves the larger of its ceiling and the client's own bound, so
 * the client never refuses the reservation. The count is saved with the
 * outcome of the call that measured it.
 *
 * The fake clients here claim each attempt's ledger row with the client's
 * REAL own bound (`analystBoundUsd`, `chatBoundUsd`), as the live ones do.
 * No model is called and nothing is paid.
 */
import { afterEach, describe, expect, it } from "vitest";

import { MODEL_PRICES } from "../call-table";
import {
  analystBoundUsd,
  chatBoundUsd,
  claimCallerReserved,
  type ChatCall,
  type ClinicProviders,
} from "../providers";
import { CACHE, plafonUsd, TOKEN_BINGKAI } from "./biaya";
import { jawabanTiruan } from "./jawaban-tiruan.test-helper";
import { INTAKE_SINTETIS } from "./kasus-sintetis.test-helper";
import { tokenBahanTerukur } from "./langkah";
import { dunia, type Dunia } from "./langkah.test-helper";
import { MODEL_PERAN } from "./panggilan";
import type { BodyCoba, BodyHasil, CatatanEmas, Percobaan } from "./percobaan";

const J = jawabanTiruan({ intake: INTAKE_SINTETIS });

let w: Dunia;
afterEach(() => w?.tutup());

describe("plafonUsd with a measured token count", () => {
  const call = {
    peran: "penyelidik" as const,
    system: "s".repeat(2_000),
    cached: "é".repeat(100_000),
    user: "u".repeat(5_000),
    maxTokens: 20_000,
  };
  const price = MODEL_PRICES[MODEL_PERAN.penyelidik];

  it("the prefix at the measured count, at the cache-write price; the rest as before", () => {
    const T = 40_000;
    expect(plafonUsd(call, { tokenPrefiks: T })).toBe(
      Math.ceil(
        (((5_000 + (T + TOKEN_BINGKAI) * CACHE.tulis) * price.inputPerM +
          20_000 * price.outputPerM) /
          1e6) *
          1e6,
      ) / 1e6,
    );
    // By bytes: the system text's 2,000 and the material's 200,000.
    expect(plafonUsd(call)).toBe(
      Math.ceil(
        (((5_000 + (202_000 + TOKEN_BINGKAI) * CACHE.tulis) * price.inputPerM +
          20_000 * price.outputPerM) /
          1e6) *
          1e6,
      ) / 1e6,
    );
    // A count above the bytes is used too: it is what the provider billed.
    expect(plafonUsd(call, { tokenPrefiks: 300_000 })).toBeGreaterThan(
      plafonUsd(call),
    );
  });

  it("a count that is missing, zero, negative or not whole is not used; a call with no material has no prefix to count", () => {
    for (const t of [0, -5, 1.5, Number.NaN, Number.POSITIVE_INFINITY])
      expect(plafonUsd(call, { tokenPrefiks: t })).toBe(plafonUsd(call));
    expect(plafonUsd(call, null)).toBe(plafonUsd(call));
    const tanpa = { ...call, cached: undefined };
    expect(plafonUsd(tanpa, { tokenPrefiks: 10 })).toBe(plafonUsd(tanpa));
  });
});

describe("tokenBahanTerukur: only from a bill of the same build, model, system text and material", () => {
  const sidik = { system: "a".repeat(64), cached: "b".repeat(64) };
  const percobaan = (
    over: Partial<BodyCoba>,
    tembolok: BodyHasil["tembolok"],
  ): Percobaan => ({
    item: "x#1",
    coba: {
      langkah: "rencana",
      peran: "penyelidik",
      nomor: 1,
      build: "B1",
      kunci: "k",
      sidik: "s",
      sidikTeks: { ...sidik, user: "u" },
      masuk: 1,
      tembolok: true,
      setelan: {
        model: "M",
        klien: "analyst",
        stream: null,
        effort: null,
        maxTokens: 1,
        timeoutMs: 1,
        cacheWarm: false,
      },
      terburukUsd: 1,
      reservasi: null,
      ...over,
    },
    cobaAt: "",
    hasil: { tembolok } as BodyHasil,
    hasilAt: "",
    hasilUrut: 1,
    raguAt: null,
  });
  const c = (...p: Percobaan[]): Pick<CatatanEmas, "percobaan"> => ({
    percobaan: new Map([["rencana", p]]),
  });
  const tanya = { build: "B1", model: "M", sidik };

  it("read plus written, the largest of several", () => {
    expect(
      tokenBahanTerukur(c(percobaan({}, { baca: 0, tulis: 148_569 })), tanya),
    ).toBe(148_569);
    expect(
      tokenBahanTerukur(
        c(
          percobaan({}, { baca: 100, tulis: 900 }),
          percobaan({}, { baca: 1_200, tulis: null }),
        ),
        tanya,
      ),
    ).toBe(1_200);
  });

  it("anything that differs, or a count that is missing or zero: none", () => {
    const ada = (p: Percobaan) => tokenBahanTerukur(c(p), tanya);
    const T = { baca: 0, tulis: 5_000 };
    expect(ada(percobaan({ build: "B2" }, T))).toBeNull();
    expect(
      ada(
        percobaan(
          {
            setelan: {
              ...percobaan({}, T).coba.setelan,
              model: "lain",
            },
          },
          T,
        ),
      ),
    ).toBeNull();
    expect(
      ada(
        percobaan(
          { sidikTeks: { ...sidik, system: "c".repeat(64), user: "u" } },
          T,
        ),
      ),
    ).toBeNull();
    expect(
      ada(
        percobaan(
          { sidikTeks: { ...sidik, cached: "d".repeat(64), user: "u" } },
          T,
        ),
      ),
    ).toBeNull();
    expect(ada(percobaan({}, null))).toBeNull();
    expect(ada(percobaan({}, undefined))).toBeNull();
    expect(ada(percobaan({}, { baca: 0, tulis: 0 }))).toBeNull();
    expect(ada(percobaan({}, { baca: null, tulis: null }))).toBeNull();
    expect(ada(percobaan({}, { baca: -1, tulis: 2.5 }))).toBeNull();
    // A call with no material asks for none, even beside an attempt with
    // no material that reported cache tokens.
    expect(
      tokenBahanTerukur(c(percobaan({}, T)), {
        ...tanya,
        sidik: { system: sidik.system, cached: null },
      }),
    ).toBeNull();
    expect(
      tokenBahanTerukur(
        c(percobaan({ sidikTeks: { ...sidik, cached: null, user: "u" } }, T)),
        { ...tanya, sidik: { system: sidik.system, cached: null } },
      ),
    ).toBeNull();
  });
});

/** Fake clients that claim with the client's real bound, and an analyst
 * that reports the cached prefix's tokens: written by the first call that
 * reads the material, read after. */
function klienNyata(
  w: Dunia,
  tokenPrefiks: number,
): {
  klien: Pick<ClinicProviders, "analyst" | "chat">;
  ditolak: string[];
} {
  const ditolak: string[] = [];
  let ditulis = false;
  const jalan = async (
    klien: "analyst" | "chat",
    call: Record<string, unknown> & {
      purpose: string;
      cached?: string;
      reserved?: { id: string; boundUsd: number };
    },
  ) => {
    const langkah = call.purpose.replace(/^resep-/, "");
    try {
      await claimCallerReserved(
        call.reserved!,
        klien === "analyst" ? "anthropic" : "cheaper-inference",
        klien === "analyst"
          ? analystBoundUsd(
              call as unknown as Parameters<typeof analystBoundUsd>[0],
            )
          : chatBoundUsd(call as unknown as ChatCall),
      );
    } catch (error) {
      ditolak.push(langkah);
      throw error;
    }
    w.majukan(30_000);
    const tembolok = call.cached
      ? ditulis
        ? { baca: tokenPrefiks, tulis: 0 }
        : ((ditulis = true), { baca: 0, tulis: tokenPrefiks })
      : { baca: 0, tulis: 0 };
    return {
      text: J[langkah],
      costUsd: klien === "chat" ? 0.01 : 0.05,
      costBilled: true,
      cut: false,
      meta: {
        model: "palsu",
        inputTokens: 1_000,
        outputTokens: 500,
        stop: klien === "analyst" ? "end_turn" : "stop",
      },
      ...(klien === "analyst" ? { tembolok } : {}),
    };
  };
  return {
    ditolak,
    klien: {
      analyst: (c) => jalan("analyst", c as never),
      chat: (c) => jalan("chat", c as never),
    },
  };
}

const coba = (w: Dunia) =>
  w
    .rows<{ item: string; body: string }>(
      "SELECT item, body FROM clinic_records WHERE kind = 'e-coba' ORDER BY rowid",
    )
    .map((r) => JSON.parse(r.body) as BodyCoba);
const hasil = (w: Dunia, item: string) => w.record<BodyHasil>("e-hasil", item)!;

describe("the engine: the measured count in the ceiling, the client's bound beneath it", () => {
  it("the plan's bill measures the prefix; every later call of the same material reserves its ceiling at that count, never below the client's bound; the run ends in a report", async () => {
    w = dunia();
    await w.siapkan();
    const T = 20_000;
    const k = klienNyata(w, T);
    const deps = () => ({ ...w.deps(), klien: k.klien });
    let akhir = await w.langkah(deps());
    for (let i = 0; i < 60 && akhir.kind === "progress"; i++)
      akhir = await w.langkah(deps());
    expect(akhir.kind).toBe("report_done");
    expect(k.ditolak).toEqual([]);
    // Saved with the plan's own outcome.
    expect(hasil(w, "rencana#1").tembolok).toEqual({ baca: 0, tulis: T });
    const semua = coba(w);
    for (const c of semua) {
      expect(c.dasarPlafon, c.langkah).toBeDefined();
      const d = c.dasarPlafon!;
      // The larger of the two.
      expect(c.terburukUsd).toBe(Math.max(d.plafonUsd, d.klienUsd));
      if (c.peran === "penyelidik" && c.langkah !== "rencana") {
        expect(d.tokenPrefiks, c.langkah).toBe(T);
        expect(d.plafonUsd).toBeLessThan(d.plafonBaitUsd);
      } else {
        expect(d.tokenPrefiks, c.langkah).toBeNull();
        expect(d.plafonUsd).toBe(d.plafonBaitUsd);
      }
    }
    // With nothing measured the bytes are at least the client's bound, so
    // the reservation is as it was before PR 8.
    for (const c of semua.filter((x) => x.dasarPlafon!.tokenPrefiks === null))
      expect(c.dasarPlafon!.plafonBaitUsd).toBeGreaterThanOrEqual(
        c.dasarPlafon!.klienUsd,
      );
  });

  it("a measured count so small that the client's bound is larger: the engine reserves the client's bound, and the client accepts it", async () => {
    w = dunia();
    await w.siapkan();
    const k = klienNyata(w, 10);
    const deps = () => ({ ...w.deps(), klien: k.klien });
    // The plan, then the first findings call.
    for (let i = 0; i < 3; i++) await w.langkah(deps());
    const temuan = coba(w).find((c) => c.langkah === "temuan-1")!;
    const d = temuan.dasarPlafon!;
    expect(d.tokenPrefiks).toBe(10);
    expect(d.klienUsd).toBeGreaterThan(d.plafonUsd);
    expect(temuan.terburukUsd).toBe(d.klienUsd);
    expect(k.ditolak).toEqual([]);
    expect(hasil(w, "temuan-1#1")).toMatchObject({
      belumTerkirim: false,
      dariTagihan: true,
    });
  });

  it("an error before any answer keeps the whole ceiling (never booked as zero)", async () => {
    w = dunia();
    await w.siapkan();
    const k = klienNyata(w, 20_000);
    let pertama = true;
    const klien: Pick<ClinicProviders, "analyst" | "chat"> = {
      analyst: async (c) => {
        if (c.purpose === "resep-temuan-1" && pertama) {
          pertama = false;
          await claimCallerReserved(
            c.reserved!,
            "anthropic",
            analystBoundUsd(c),
          );
          throw new Error("529 overloaded");
        }
        return k.klien.analyst(c);
      },
      chat: k.klien.chat,
    };
    for (let i = 0; i < 4; i++) await w.langkah({ ...w.deps(), klien });
    const c = coba(w).find((x) => x.langkah === "temuan-1")!;
    const h = hasil(w, "temuan-1#1");
    expect(h).toMatchObject({ dariTagihan: false, belumTerkirim: false });
    expect(h.biayaUsd).toBe(c.terburukUsd);
    expect(h.tembolok).toBeNull();
    const [baris] = w.rows<{ status: string; held_units: number }>(
      "SELECT status, held_units FROM provider_spend WHERE id LIKE '%temuan-1#1'",
    );
    expect(baris.status).toBe("reserved");
  });
});
