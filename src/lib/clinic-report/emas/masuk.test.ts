// @vitest-environment node
/**
 * Gold recipe port, PR 6b-2: admission. A gold recipe ("emas") order can
 * exist only through the founder's test entry with the switch
 * `NUAVE_RESEP_EMAS` exactly "on", the test pass code, an email on the
 * founder's list and a build id, checked in that order and all before any
 * order is made. A refused request leaves no order row and no spending
 * reservation. The real route on a local SQLite D1; no network.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getCloudflareContext: vi.fn() }));
vi.mock("@opennextjs/cloudflare", () => ({
  getCloudflareContext: mocks.getCloudflareContext,
}));

import { BUILD_SINTETIS_LOKAL, buildIdUntuk } from "../../orders/build-id";
import { resepEmasOpen } from "../../orders/config";
import { SPEND_UNITS_PER_USD } from "../../spending/spend-ledger";
import {
  parseClinicIntake,
  readClinicRecipe,
  usesE5Steps,
  usesReleaseQueue,
} from "../intake";
import { RECIPE_TEST_DEADLINE_MS } from "../resume";
import { BUILD_A, bukaMesin, type Mesin } from "./mesin.test-helper";

let m: Mesin;
afterEach(() => m?.tutup());

const KOSONG = { orders: 0, spend: 0, records: 0 };

async function ditolak(
  response: Response,
  code: string,
  status: number,
): Promise<string> {
  expect(response.status).toBe(status);
  const body = (await response.json()) as { error: string; code: string };
  expect(body.code).toBe(code);
  // Nothing was made: no order row, no hold, no record.
  expect(m.jejak()).toEqual(KOSONG);
  return body.error;
}

describe("the switch NUAVE_RESEP_EMAS", () => {
  it("is on only when its value is exactly 'on'", () => {
    m = bukaMesin(mocks);
    for (const value of ["", "true", "1", "ON", "On", "yes", "on on", "off"]) {
      vi.stubEnv("NUAVE_RESEP_EMAS", value);
      expect(resepEmasOpen()).toBe(false);
    }
    vi.stubEnv("NUAVE_RESEP_EMAS", "on");
    expect(resepEmasOpen()).toBe(true);
    // Read the way NUAVE_FAKTA_AC07 is: spaces around the value are cut.
    vi.stubEnv("NUAVE_RESEP_EMAS", " on\n");
    expect(resepEmasOpen()).toBe(true);
  });

  it("is not set by the deploy job, the Worker's config or the offline tests", () => {
    const root = join(__dirname, "../../../..");
    const workflows = readdirSync(join(root, ".github/workflows"));
    expect(workflows).toContain("ci.yml");
    for (const file of [
      ...workflows.map((f) => `.github/workflows/${f}`),
      "wrangler.jsonc",
    ])
      expect(readFileSync(join(root, file), "utf8")).not.toContain(
        "NUAVE_RESEP_EMAS",
      );
    // The offline browser tests name it, blank.
    expect(
      readFileSync(join(root, "tests/e2e/shared-config.ts"), "utf8"),
    ).toMatch(/NUAVE_RESEP_EMAS: "",/);
  });
});

describe.each(["synthetic", "live"] as const)(
  "refusals in %s mode leave nothing behind",
  (mode) => {
    it("the switch off: refused first, whatever else the request holds", async () => {
      m = bukaMesin(mocks, mode);
      for (const value of ["", "true", "ON"]) {
        vi.stubEnv("NUAVE_RESEP_EMAS", value);
        const error = await ditolak(
          await m.pesan({ recipe: "emas" }),
          "EMAS_OFF",
          403,
        );
        expect(error).toBe(
          "Resep emas belum dibuka, jadi pesanan ini tidak dibuat.",
        );
        // Before the code, the list, the build and the inputs.
        await ditolak(
          await m.pesan({
            recipe: "emas",
            test_pass_code: "x".repeat(30),
            email: "lain@example.com",
            from_order: "NV-AAAAAA",
          }),
          "EMAS_OFF",
          403,
        );
      }
    });

    it("no test code, or a wrong one: refused second", async () => {
      m = bukaMesin(mocks, mode);
      for (const code of [undefined, "", "x".repeat(30)]) {
        await ditolak(
          await m.pesan({ recipe: "emas", test_pass_code: code }),
          "EMAS_KODE_UJI",
          403,
        );
        // Before the list: a caller without the code learns nothing of it.
        await ditolak(
          await m.pesan({
            recipe: "emas",
            test_pass_code: code,
            email: "lain@example.com",
          }),
          "EMAS_KODE_UJI",
          403,
        );
      }
    });

    it("an email that is not on the list: refused third", async () => {
      m = bukaMesin(mocks, mode);
      await ditolak(
        await m.pesan({ recipe: "emas", email: "lain@example.com" }),
        "EMAS_EMAIL",
        403,
      );
      // An empty list allows nobody, in either mode.
      vi.stubEnv("NUAVE_ORDER_EMAIL_ALLOWLIST", "");
      await ditolak(await m.pesan({ recipe: "emas" }), "EMAS_EMAIL", 403);
      // Before the build.
      vi.stubEnv("NUAVE_BUILD_ID", "");
      await ditolak(await m.pesan({ recipe: "emas" }), "EMAS_EMAIL", 403);
    });

    it("no build id: refused fourth", async () => {
      m = bukaMesin(mocks, mode);
      for (const value of ["", "main", "0123456"]) {
        vi.stubEnv("NUAVE_BUILD_ID", value);
        await ditolak(await m.pesan({ recipe: "emas" }), "EMAS_BUILD", 503);
      }
    });

    it("from_order or resume_order: refused by name, never ignored", async () => {
      m = bukaMesin(mocks, mode);
      for (const extra of [
        { from_order: "NV-AAAAAA" },
        { resume_order: "NV-AAAAAA" },
        { from_order: "NV-AAAAAA", resume_order: "NV-BBBBBB" },
      ])
        await ditolak(
          await m.pesan({ recipe: "emas", ...extra }),
          "EMAS_INPUT",
          400,
        );
      // A blank field is not an input.
      const ok = await m.pesan({
        recipe: "emas",
        from_order: "  ",
        resume_order: "",
      });
      expect(ok.status).toBe(200);
    });
  },
);

describe("an admitted gold recipe order", () => {
  it("live: the stored recipe, the build saved before it runs, a hold of USD 10, and the recipe test deadline", async () => {
    m = bukaMesin(mocks, "live");
    const id = await m.pesanEmas({ answers: { services: ["Behel"] } });
    const o = (await m.order(id))!;
    expect(o.state).toBe("running");
    expect(o.mode).toBe("live");
    expect(o.payment_kind).toBe("test");
    const intake = parseClinicIntake(o.intake_json)!;
    expect(intake.recipe).toBe("emas");
    expect(intake.answers).toEqual({ services: ["Behel"] });
    // The build: on record, written before the order started.
    expect(m.record(id, "e-build")).toEqual({ build: BUILD_A });
    const [pin] = m.rows<{ created_at: string }>(
      "SELECT created_at FROM clinic_records WHERE order_id = ? AND kind = 'e-build'",
      id,
    );
    expect(pin.created_at <= o.started_at!).toBe(true);
    // The hold: USD 10, and nothing spent yet.
    expect(m.buku(id)).toEqual({ terpakai: 0, hold: 10 });
    expect(
      m.rows(
        "SELECT kind, reserved_units, status FROM provider_spend WHERE order_id = ?",
        id,
      ),
    ).toEqual([
      {
        kind: "order_hold",
        reserved_units: 10 * SPEND_UNITS_PER_USD,
        status: "reserved",
      },
    ]);
    expect(
      new Date(o.deadline_at!).getTime() - new Date(o.started_at!).getTime(),
    ).toBe(RECIPE_TEST_DEADLINE_MS);
  });

  it("a hold never above the day's cap", async () => {
    m = bukaMesin(mocks, "live");
    vi.stubEnv("NUAVE_DAILY_SPEND_LIMIT_USD", "7");
    const id = await m.pesanEmas();
    expect(m.buku(id).hold).toBe(7);
  });

  it("the build could not be saved: the order never starts, and its hold is returned", async () => {
    m = bukaMesin(mocks, "live");
    // The record table refuses the pin.
    m.d1.query(
      `CREATE TRIGGER tolak_build BEFORE INSERT ON clinic_records
       WHEN NEW.kind = 'e-build'
       BEGIN SELECT RAISE(ABORT, 'no pin'); END`,
    );
    const r = await m.pesan({ recipe: "emas" });
    expect(r.status).toBe(503);
    expect(m.rows("SELECT state, started_at FROM orders")).toEqual([
      { state: "expired", started_at: null },
    ]);
    // The hold is settled to nothing spent.
    expect(m.rows("SELECT status, held_units FROM provider_spend")).toEqual([
      { status: "settled", held_units: 0 },
    ]);
    expect(m.rows("SELECT kind FROM clinic_records")).toEqual([]);
  });

  it("a local synthetic order outside production gets the stand-in build; a live order never does", async () => {
    m = bukaMesin(mocks);
    vi.stubEnv("NUAVE_BUILD_ID", "");
    expect(buildIdUntuk({ mode: "synthetic", environment: "preview" })).toBe(
      BUILD_SINTETIS_LOKAL,
    );
    expect(
      buildIdUntuk({ mode: "synthetic", environment: "production" }),
    ).toBeNull();
    expect(buildIdUntuk({ mode: "live", environment: "preview" })).toBeNull();
    expect(
      buildIdUntuk({ mode: "live", environment: "production" }),
    ).toBeNull();
    // The stand-in is never taken for a commit id.
    expect(BUILD_SINTETIS_LOKAL).not.toMatch(/^[0-9a-f]{40}$/);
    // A real build id wins everywhere.
    vi.stubEnv("NUAVE_BUILD_ID", BUILD_A);
    for (const mode of ["live", "synthetic"] as const)
      for (const environment of ["production", "preview"] as const)
        expect(buildIdUntuk({ mode, environment })).toBe(BUILD_A);
    // Through the route: `next dev` (preview, synthetic, no build id).
    vi.stubEnv("NUAVE_BUILD_ID", "");
    vi.stubEnv("NUAVE_ENVIRONMENT", "preview");
    const id = await m.pesanEmas();
    expect(m.record(id, "e-build")).toEqual({ build: BUILD_SINTETIS_LOKAL });
  });
});

describe("other orders are admitted as before", () => {
  it("a new E5 order stays refused, with the switch on or off", async () => {
    m = bukaMesin(mocks);
    for (const value of ["on", ""]) {
      vi.stubEnv("NUAVE_RESEP_EMAS", value);
      const r = await m.pesan({ recipe: "e5" });
      expect(r.status).toBe(400);
      expect(((await r.json()) as { code: string }).code).toBe("RECIPE_CLOSED");
    }
    expect(m.jejak().orders).toBe(0);
  });

  it("a plain order and a fakta order do not need the switch, the list (synthetic) or a build id", async () => {
    m = bukaMesin(mocks);
    vi.stubEnv("NUAVE_RESEP_EMAS", "");
    vi.stubEnv("NUAVE_ORDER_EMAIL_ALLOWLIST", "");
    vi.stubEnv("NUAVE_BUILD_ID", "");
    for (const recipe of [undefined, "fakta"]) {
      const r = await m.pesan({ recipe });
      expect(r.status).toBe(200);
      const { order_id } = (await r.json()) as { order_id: string };
      const o = (await m.order(order_id))!;
      expect(parseClinicIntake(o.intake_json)?.recipe).toBe(recipe);
      expect(m.record(order_id, "e-build")).toBeNull();
    }
    // Their refusals keep the one neutral answer.
    const wrong = await m.pesan({ test_pass_code: "x".repeat(30) });
    expect(wrong.status).toBe(503);
    expect(((await wrong.json()) as { code: string }).code).toBe(
      "ORDER_UNAVAILABLE",
    );
    const fromOrder = await m.pesan({ from_order: "NV-AAAAAA" });
    expect(((await fromOrder.json()) as { code: string }).code).toBe(
      "ORDER_UNAVAILABLE",
    );
  });

  it("a recipe name that is not one is no recipe", () => {
    expect(readClinicRecipe("emas")).toBe("emas");
    expect(readClinicRecipe("Emas")).toBeUndefined();
    expect(readClinicRecipe("gold")).toBeUndefined();
  });
});

describe("what the stored recipe says", () => {
  it("emas runs the E5 data steps and uses the release queue; neither says which report writer", () => {
    expect(usesE5Steps({ recipe: "emas" })).toBe(true);
    expect(usesReleaseQueue({ recipe: "emas" })).toBe(true);
    // Unchanged for the others.
    expect(usesE5Steps({ recipe: "e5" })).toBe(true);
    expect(usesE5Steps({ recipe: "fakta" })).toBe(true);
    expect(usesE5Steps({})).toBe(false);
    expect(usesReleaseQueue({ recipe: "fakta" })).toBe(true);
    expect(usesReleaseQueue({ recipe: "e5" })).toBe(false);
    expect(usesReleaseQueue({})).toBe(false);
    expect(usesReleaseQueue(null)).toBe(false);
  });
});
