// @vitest-environment node
/**
 * Gold recipe port, PR 6b-1, Astra on #290 (fourth look), point 4:
 * `cheaperBilledUsd`, which is shared with the fakta path. A blank bill no
 * longer counts as 0 (it erased a real charge in `usage.cost`), and every
 * other input gives what main gave.
 */
import { describe, expect, it } from "vitest";

import { cheaperBilledUsd } from "./providers";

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
