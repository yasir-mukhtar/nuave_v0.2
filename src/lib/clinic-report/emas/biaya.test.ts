import { describe, expect, it } from "vitest";

import { callBoundUsd, FAKTA_CALL_MS, MODEL_PRICES } from "../call-table";
import { RECIPE_LIMITS } from "../recipe-report";
import {
  bacaMs,
  batasTerburuk,
  GLADI,
  harapKeluar,
  jatahKeluar,
  perkiraanUsd,
  terburukUsd,
  tidakMuat,
  tidakMuatNyata,
  UKUR,
  type Jenis,
} from "./biaya";
import { MODEL_PERAN, type Panggilan, type Peran } from "./panggilan";

// PR 6a-1 of the gold recipe port: the output allowance and the cost of a
// call, as the runner (`resep-emas.ts` at 31c9d99) has them. The constants
// are the runner's; these tests hold them.

const harga = (peran: Peran) => MODEL_PRICES[MODEL_PERAN[peran]];

const call = (p: Partial<Panggilan> & Pick<Panggilan, "peran">): Panggilan => ({
  langkah: "x",
  user: "",
  maxTokens: 0,
  timeoutMs: FAKTA_CALL_MS,
  ...p,
});

describe("the worst case the brake checks", () => {
  it("reads the input at 1.5 characters a token, below every measured ratio", () => {
    for (const peran of ["penyelidik", "penulis", "penyunting"] as const) {
      const model = MODEL_PERAN[peran];
      // 3,000 characters are 2,000 tokens at 1.5 a token.
      expect(batasTerburuk(model, 3_000, 0)).toBeCloseTo(
        (2_000 * harga(peran).inputPerM) / 1_000_000,
        6,
      );
      expect(batasTerburuk(model, 3_000, 0)).toBe(
        callBoundUsd({ model, inputChars: 4_000, maxTokens: 0 }),
      );
      // Every output token allowed is counted.
      expect(batasTerburuk(model, 3_000, 10_000)).toBeCloseTo(
        (2_000 * harga(peran).inputPerM + 10_000 * harga(peran).outputPerM) /
          1_000_000,
        6,
      );
      // Above the estimate at the measured ratio, for every role.
      const p = call({ peran, user: "u".repeat(30_000), maxTokens: 5_000 });
      expect(terburukUsd(p)).toBeGreaterThan(perkiraanUsd(p, 5_000));
    }
  });

  it("writes a cold cache at twice the input price; reads a warm one at a tenth", () => {
    const base = {
      peran: "penyelidik" as const,
      system: "s".repeat(1_500),
      cached: "c".repeat(13_500),
      user: "u".repeat(1_500),
      maxTokens: 0,
    };
    const price = harga("penyelidik").inputPerM;
    // Cold: 1,500 uncached + 15,000 × 2 = 31,500 characters, 21,000 tokens.
    expect(terburukUsd(call(base))).toBeCloseTo((21_000 * price) / 1e6, 6);
    // Warm: 1,500 + 15,000 × 0.1 = 3,000 characters, 2,000 tokens.
    expect(terburukUsd(call({ ...base, cacheWarm: true }))).toBeCloseTo(
      (2_000 * price) / 1e6,
      6,
    );
    // With nothing to cache, the system text is plain input.
    expect(
      terburukUsd(
        call({ ...base, cached: undefined, system: "s".repeat(1_500) }),
      ),
    ).toBeCloseTo((2_000 * price) / 1e6, 6);
  });
});

describe("the estimate", () => {
  it("reads each role at its measured characters a token, the cache written at twice and read at a twentieth", () => {
    const p = harga("penyelidik");
    // 1,850 characters are 1,000 tokens for the investigator.
    expect(
      perkiraanUsd(call({ peran: "penyelidik", user: "u".repeat(1_850) }), 500),
    ).toBeCloseTo((1_000 * p.inputPerM + 500 * p.outputPerM) / 1e6, 9);
    expect(
      perkiraanUsd(call({ peran: "penyunting", user: "u".repeat(1_750) }), 0),
    ).toBeCloseTo((1_000 * harga("penyunting").inputPerM) / 1e6, 9);
    expect(
      perkiraanUsd(call({ peran: "penulis", user: "u".repeat(2_900) }), 0),
    ).toBeCloseTo((1_000 * harga("penulis").inputPerM) / 1e6, 9);
    const cached = {
      peran: "penyelidik" as const,
      system: "s".repeat(1_850),
      cached: "c".repeat(16_650),
      user: "u".repeat(1_850),
    };
    // 10,000 tokens cached: written at 20,000, read at 500.
    expect(perkiraanUsd(call(cached), 0)).toBeCloseTo(
      (21_000 * p.inputPerM) / 1e6,
      9,
    );
    expect(perkiraanUsd(call({ ...cached, cacheWarm: true }), 0)).toBeCloseTo(
      (1_500 * p.inputPerM) / 1e6,
      9,
    );
  });

  it("expects output from the measured rates, never cut down to an allowance", () => {
    expect(harapKeluar("penulis", 8_500)).toBe(5_100);
    expect(harapKeluar("penyelidik", 2_600)).toBe(5_782);
    expect(harapKeluar("penyunting", 0)).toBe(UKUR.pikirTetap);
    expect(harapKeluar("penyelidik", 100_000)).toBe(110_000);
  });
});

describe("the output allowance", () => {
  it("is the E5 engine's for the kind of call, and never more than can be written inside 240 seconds", () => {
    // 1,850 characters: 1,000 tokens read in 125 ms after the 10 s start.
    const kecil = call({ peran: "penyelidik", user: "u".repeat(1_850) });
    expect(bacaMs(kecil)).toBe(10_125);
    // 229.875 s at 128 tokens a second: 29,424 tokens fit.
    const fits = Math.floor(229.875 * 128);
    expect(fits).toBe(29_424);
    expect(jatahKeluar("rencana", kecil)).toBe(24_000);
    expect(jatahKeluar("koreksi", kecil)).toBe(24_000);
    expect(jatahKeluar("lembar", kecil)).toBe(
      Math.min(RECIPE_LIMITS.sheetPartTokens.b1, fits),
    );
    expect(jatahKeluar("lembar", kecil)).toBe(29_424);
    expect(jatahKeluar("penyunting", { ...kecil, peran: "penyunting" })).toBe(
      RECIPE_LIMITS.editorTokens,
    );
    // The writer at 95 a second: 2,900 characters, 1,000 tokens.
    const penulis = call({ peran: "penulis", user: "u".repeat(2_900) });
    expect(jatahKeluar("penulis", penulis)).toBe(Math.floor(229.875 * 95));
  });

  it("shrinks with the input read, grows when the cache is warm, and is at least one token", () => {
    const base = {
      peran: "penyelidik" as const,
      system: "s".repeat(10_000),
      cached: "c".repeat(400_000),
      user: "u".repeat(20_000),
    };
    const dingin = jatahKeluar("lembar", call(base));
    const hangat = jatahKeluar("lembar", call({ ...base, cacheWarm: true }));
    expect(hangat).toBeGreaterThan(dingin);
    expect(dingin).toBeLessThan(29_424);
    expect(
      jatahKeluar(
        "lembar",
        call({ peran: "penyelidik", user: "u".repeat(5e6) }),
      ),
    ).toBe(1);
  });

  it("every allowance, written in full, ends inside the call's limit", () => {
    for (const [jenis, peran] of [
      ["rencana", "penyelidik"],
      ["lembar", "penyelidik"],
      ["koreksi", "penyelidik"],
      ["penulis", "penulis"],
      ["penyunting", "penyunting"],
    ] as Array<[Jenis, Peran]>)
      for (const chars of [0, 50_000, 300_000, 900_000]) {
        const p = call({ peran, user: "u".repeat(chars) });
        const max = jatahKeluar(jenis, p);
        if (max > 1)
          expect(
            bacaMs(p) + (max / UKUR.tokenPerDetik[peran]) * 1000,
            `${jenis} ${chars}`,
          ).toBeLessThanOrEqual(GLADI.batasMs);
      }
  });

  it("holds the runner's constants", () => {
    expect(GLADI).toEqual({
      isi: 0.55,
      harapMs: 150_000,
      batasMs: 240_000,
      tembolokMs: 50 * 60 * 1000,
    });
    expect(UKUR.tokenPerDetik).toEqual({
      penyelidik: 128,
      penulis: 95,
      penyunting: 128,
    });
    expect(UKUR.mulaiMs).toBe(10_000);
    expect(UKUR.bacaTokenPerDetik).toBe(8_000);
  });
});

describe("the rehearsal's verdict on a call", () => {
  it("an expected output above 55% of the allowance, above 150 seconds, or an allowance past 240 seconds", () => {
    const over = tidakMuat({
      langkah: "x",
      peran: "penyelidik",
      harap: 30_000,
      maxTokens: 20_000,
      bacaMs: 10_000,
    });
    expect(over.join(" ")).toContain(
      "x: keluaran yang diharapkan 30000 token melebihi 55% dari batas 20000 token",
    );
    // 30,000 tokens at 128 a second is 234 seconds of writing.
    expect(over.join(" ")).toMatch(/diharapkan 24\d detik, di atas 150 detik/);
    expect(
      tidakMuat({
        langkah: "x",
        peran: "penulis",
        harap: 5_000,
        maxTokens: 24_000,
        bacaMs: 10_000,
      }).join(" "),
    ).toContain(
      "batas 24000 token butuh 263 detik, di atas batas waktu 240 detik",
    );
    expect(
      tidakMuat({
        langkah: "x",
        peran: "penyelidik",
        harap: 5_000,
        maxTokens: 20_000,
        bacaMs: 10_000,
      }),
    ).toEqual([]);
  });

  it("an answer that was cut, or filled more than 55% of its allowance, would not fit", () => {
    const nyata = tidakMuatNyata({
      langkah: "lembar-1",
      maxTokens: 19_927,
      keluar: 19_927,
      cut: true,
    }).join(" ");
    expect(nyata).toContain("terpotong pada batas 19927 token");
    expect(nyata).toContain("melebihi 55%");
    expect(
      tidakMuatNyata({
        langkah: "x",
        maxTokens: 20_000,
        keluar: 10_000,
        cut: false,
      }),
    ).toEqual([]);
  });
});
