import { describe, expect, it } from "vitest";
import { withNameVariants } from "./brands";

describe("withNameVariants", () => {
  it("lets the clinic's own pattern match Klinik Gigi <name>, and nothing else changes", () => {
    const out = withNameVariants(
      {
        own: "nirmala\\s*dental",
        brands: [
          { brand: "Nirmala Dental", pattern: "nirmala\\s*dental" },
          { brand: "Teman Dental", pattern: "\\bteman\\s*dental\\b" },
        ],
      },
      "Nirmala Dental",
    );
    const own = new RegExp(out.own, "i");
    expect(own.test("Klinik Gigi Nirmala Depok | Rp700.000")).toBe(true);
    expect(own.test("Nirmala Dental Clinic")).toBe(true);
    expect(own.test("Bu Nirmala sedang praktik")).toBe(false);
    expect(out.brands[0].pattern).toBe(out.own);
    expect(out.brands[1].pattern).toBe("\\bteman\\s*dental\\b");
    // A name with no distinctive word is left as it is.
    expect(
      withNameVariants({ own: "dental\\s*care", brands: [] }, "Dental Care")
        .own,
    ).toBe("dental\\s*care");
  });
});
