// @vitest-environment node
/**
 * Gold recipe port, PR 6b-2: the USD 10 cap covers the whole order, in the
 * spend ledger. A gold recipe ("emas") order reserves USD 10 at intake; its
 * data steps, the name classifier and the recipe's calls all book their
 * rows against that one hold; Lanjutkan never raises it (the raise is a
 * `fakta` order's only, as before); a wait at the cap stays a wait; and
 * before the first paid call after the data the room left must cover the
 * measured cost of a normal run plus one retry. Live-mode orders through
 * the real route and runner, on a local SQLite D1, with stand-ins that book
 * in the ledger as the live clients do. No model, no provider, no network.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getCloudflareContext: vi.fn() }));
vi.mock("@opennextjs/cloudflare", () => ({
  getCloudflareContext: mocks.getCloudflareContext,
}));

import { runOrders } from "../../orders/runner";
import { approveOrder, createOrder } from "../../orders/store";
import {
  reserveOrderCall,
  SPEND_UNITS_PER_USD,
  SpendLedgerError,
  usdToUnits,
} from "../../spending/spend-ledger";
import { clinicArea } from "../areas";
import {
  EMAS_GATE_ROWS,
  emasReportNeedUsd,
  emasRunNeedUsd,
} from "../call-table";
import { clinicIntakeJson, type ClinicRecipe } from "../intake";
import { moveClinicOrderToReporting } from "../records";
import {
  EMAS_CAP_REASONS,
  queueForFounder,
  RELEASE_MAX_LIMIT_USD,
  resumeFromQueue,
} from "../release";
import { RECIPE_TEST_DEADLINE_MS, recipeTestLimitUsd } from "../resume";
import {
  BATAS_ORDER_EMAS_USD,
  tulisPercobaan,
  type BodyCoba,
} from "./percobaan";
import { BUILD_A, bukaMesin, EMAIL, type Mesin } from "./mesin.test-helper";

vi.setConfig({ testTimeout: 30_000 });

let m: Mesin;
afterEach(() => m?.tutup());

type Baris = {
  id: string;
  stage: string;
  provider: string;
  status: string;
  held_units: number;
};
const panggilan = (m: Mesin, orderId: string) =>
  m.rows<Baris>(
    "SELECT id, stage, provider, status, held_units FROM provider_spend WHERE kind = 'order_call' AND order_id = ? ORDER BY created_at, id",
    orderId,
  );
const usd = (rows: Baris[]) =>
  rows.reduce((s, r) => s + r.held_units, 0) / SPEND_UNITS_PER_USD;
const tunggu = (m: Mesin, orderId: string) =>
  m.rows<{ body: string }>(
    "SELECT body FROM clinic_records WHERE order_id = ? AND kind = 'e-tunggu' ORDER BY item",
    orderId,
  );
const resume = (m: Mesin, orderId: string) =>
  resumeFromQueue(m.db, {
    orderId,
    now: m.now(),
    dailyLimitUnits: 50 * SPEND_UNITS_PER_USD,
    deadlineMs: RECIPE_TEST_DEADLINE_MS,
  });

describe("the gate's numbers", () => {
  it("a normal run's peak, one retry at the largest measured bill, and the name classifier twice", () => {
    expect(EMAS_GATE_ROWS).toEqual([
      { step: "name-forms", usd: 0.064, times: 2 },
      { step: "emas-jalan-normal-puncak", usd: 6.3, times: 1 },
      { step: "emas-satu-ulang", usd: 1.24, times: 1 },
    ]);
    expect(emasReportNeedUsd()).toBe(7.668);
    // Right before the first recipe call, without the classifier's row.
    expect(emasRunNeedUsd()).toBe(7.54);
    // It fits the cap with room for the data steps (about USD 1.2).
    expect(emasReportNeedUsd() + 1.2).toBeLessThan(BATAS_ORDER_EMAS_USD);
    // The hold at intake is the cap.
    expect(recipeTestLimitUsd({ dailyLimitUsd: 50 })).toBe(
      BATAS_ORDER_EMAS_USD,
    );
  });
});

describe("a live gold recipe order: every call charges the one order", () => {
  it("data steps, the name classifier and the recipe's calls are all rows of the order, inside its USD 10 hold; the gate passed before the first of them", async () => {
    m = bukaMesin(mocks, "live");
    const id = await m.pesanEmas();
    const s = m.runner();
    const o = await m.jalan(s.d, id);
    expect(o.release_reason).toBe("report_done");

    const rows = panggilan(m, id);
    const data = rows.filter((r) => r.stage === "observation");
    const resep = rows.filter((r) => r.stage === "report");
    // Every outside call of the data steps booked a row: the asks, the
    // pages, the volume and profiles, the brands and the parses, and the
    // name classifier.
    expect(data).toHaveLength(
      s.data().length +
        s.purposes().filter((p) => !p.startsWith("resep-")).length,
    );
    expect(new Set(data.map((r) => r.provider))).toEqual(
      new Set(["dataforseo", "firecrawl", "cheaper-inference", "anthropic"]),
    );
    expect(s.purposes()).toContain("name-forms");
    // The recipe's calls: one row per attempt, named after it.
    expect(resep.map((r) => r.id).sort()).toEqual(
      m
        .rows<{ item: string }>(
          "SELECT item FROM clinic_records WHERE order_id = ? AND kind = 'e-coba'",
          id,
        )
        .map((r) => `e:${id}:${r.item}`)
        .sort(),
    );
    expect(resep).toHaveLength(13);
    expect(rows.every((r) => r.status === "settled")).toBe(true);
    // One hold, of USD 10, never raised; everything inside it.
    const buku = m.buku(id);
    expect(buku.hold).toBe(10);
    expect(buku.terpakai).toBeCloseTo(usd(rows), 6);
    expect(buku.terpakai).toBeLessThanOrEqual(BATAS_ORDER_EMAS_USD);
    expect((await m.order(id))!.release_extra_usd ?? 0).toBe(0);

    // The gate: what was left covered the measured report cost plus one
    // retry, checked before the classifier and before the first recipe call.
    const gate = m.record<{ needUsd: number; roomUsd: number }>(
      id,
      "report-budget",
    )!;
    expect(gate.needUsd).toBe(7.668);
    expect(gate.roomUsd).toBeGreaterThanOrEqual(gate.needUsd);
    const rowid = (kind: string) =>
      m.rows<{ r: number }>(
        "SELECT MIN(rowid) AS r FROM clinic_records WHERE order_id = ? AND kind = ?",
        id,
        kind,
      )[0].r;
    expect(rowid("report-budget")).toBeLessThan(rowid("name-forms"));
    expect(rowid("name-forms")).toBeLessThan(rowid("e-coba"));
    // The room it saw is the hold less the data steps' spend so far.
    const classifier = 0.001;
    expect(gate.roomUsd).toBeCloseTo(10 - (usd(data) - classifier), 6);
    // And once more right before the first recipe call, with the classifier
    // paid: what is left covers a normal run plus one retry.
    const gate2 = m.record<{ needUsd: number; roomUsd: number }>(
      id,
      "e-gerbang",
    )!;
    expect(gate2.needUsd).toBe(emasRunNeedUsd());
    expect(gate2.needUsd).toBe(7.54);
    expect(gate2.roomUsd).toBeCloseTo(10 - usd(data), 6);
    expect(gate2.roomUsd).toBeGreaterThanOrEqual(gate2.needUsd);
    expect(rowid("name-forms")).toBeLessThan(rowid("e-gerbang"));
    expect(rowid("e-gerbang")).toBeLessThan(rowid("e-coba"));
    await m.tidakTerkirim(id);
  });

  it("the gate refuses to start when the room does not cover a normal run plus one retry; Lanjutkan keeps it waiting", async () => {
    m = bukaMesin(mocks, "live");
    const id = await m.pesanEmas();
    // Dear data: one source's 92 asks at USD 0.03 each.
    const s = m.runner({
      biaya: (apa) => (apa === "ask-chatgpt" ? 0.03 : undefined),
    });
    const o = await m.jalan(s.d, id);
    expect(o.state).toBe("running");
    expect(o.release_reason).toBe("budget_short");
    const short = m.rows<{ body: string }>(
      "SELECT body FROM clinic_records WHERE order_id = ? AND kind = 'report-budget-short'",
      id,
    );
    expect(short).toHaveLength(1);
    const { needUsd, roomUsd } = JSON.parse(short[0].body) as {
      needUsd: number;
      roomUsd: number;
    };
    expect(needUsd).toBe(7.668);
    expect(roomUsd).toBeLessThan(needUsd);
    expect(roomUsd).toBeCloseTo(10 - m.buku(id).terpakai, 6);
    // Nothing paid after the data: no classifier, no recipe call.
    expect(s.purposes()).not.toContain("name-forms");
    expect(s.resep()).toEqual([]);
    expect(m.record(id, "report-budget")).toBeNull();

    // Lanjutkan: no raise, no restart; the wait stays the same wait.
    const before = (await m.order(id))!;
    for (let i = 0; i < 2; i++) {
      const lanjut = (await m.kartu(id, "lanjutkan"))!;
      expect(lanjut.result).toBe("emas_cap");
      expect(lanjut.card).toMatchObject({
        releaseStatus: "awaiting",
        reason: "budget_short",
        limitUsd: 10,
      });
    }
    const after = (await m.order(id))!;
    expect(after.release_since).toBe(before.release_since);
    expect(after.release_extra_usd ?? 0).toBe(0);
    expect(after.release_resumed_at ?? null).toBeNull();
    expect(m.buku(id).hold).toBe(10);
    const calls = s.calls.length;
    await runOrders(s.d);
    await runOrders(s.d);
    expect(s.calls).toHaveLength(calls);
    await m.tidakTerkirim(id);
  });

  it("a recipe call that would take the order past USD 10 is not sent, counting what the data steps and the classifier spent; Lanjutkan keeps it waiting", async () => {
    m = bukaMesin(mocks, "live");
    const id = await m.pesanEmas();
    const s = m.runner({
      // Data steps of about USD 2 (both gates pass); then every recipe call
      // comes back with no bill, so each keeps its ceiling.
      biaya: (apa) => (apa === "ask-chatgpt" ? 0.018 : undefined),
      jawab: (p) =>
        p.startsWith("resep-") ? { tanpaTagihan: true } : undefined,
    });
    const o = await m.jalan(s.d, id);
    expect(o.state).toBe("reporting");
    expect(o.release_reason).toBe("emas_batas");
    const rows = panggilan(m, id);
    const dataUsd = usd(rows.filter((r) => r.stage === "observation"));
    const resep = rows.filter((r) => r.stage === "report");
    expect(dataUsd).toBeGreaterThan(1.5);
    expect(m.record(id, "e-gerbang")).not.toBeNull();
    // The calls sent before the cap, each held at its ceiling.
    const sent = s.resep();
    expect(sent.length).toBeGreaterThan(0);
    expect(sent.length).toBeLessThan(13);
    expect(resep).toHaveLength(sent.length);
    expect(resep.every((r) => r.status === "reserved")).toBe(true);
    // The call refused was never written, reserved or sent.
    const refused = JSON.parse(tunggu(m, id).at(-1)!.body) as {
      code: string;
      alasan: string;
      langkah: string;
    };
    expect(refused.code).toBe("emas_batas");
    expect(refused.alasan).toContain("batas pesanan USD 10.00");
    expect(sent).not.toContain(`resep-${refused.langkah}`);
    expect(
      m.rows(
        "SELECT item FROM clinic_records WHERE order_id = ? AND kind = 'e-coba' AND item LIKE ?",
        id,
        `${refused.langkah}#%`,
      ),
    ).toEqual([]);
    // Inside the cap; and it was the data steps and the classifier that
    // left no room: the recipe's own calls alone would have fitted.
    const total = m.buku(id).terpakai;
    expect(total).toBeLessThanOrEqual(BATAS_ORDER_EMAS_USD);
    const ceiling = Number(
      /biaya terburuk USD ([\d.]+)/.exec(refused.alasan)![1],
    );
    expect(total + ceiling).toBeGreaterThan(BATAS_ORDER_EMAS_USD);
    expect(usd(resep) + ceiling).toBeLessThan(BATAS_ORDER_EMAS_USD);

    // Lanjutkan: the cap is not raised, and nothing is sent.
    const since = o.release_since;
    for (let i = 0; i < 2; i++)
      expect((await m.kartu(id, "lanjutkan"))!.result).toBe("emas_cap");
    const after = (await m.order(id))!;
    expect(after.release_status).toBe("awaiting");
    expect(after.release_reason).toBe("emas_batas");
    expect(after.release_since).toBe(since);
    expect(after.release_extra_usd ?? 0).toBe(0);
    expect(m.buku(id)).toEqual({ terpakai: total, hold: 10 });
    await runOrders(s.d);
    expect(s.resep()).toEqual(sent);
    await m.tidakTerkirim(id);
  });

  it("a dear step between the freeze and the report: the gate right before the first recipe call refuses, and no recipe call is sent", async () => {
    m = bukaMesin(mocks, "live");
    const id = await m.pesanEmas();
    // The first gate passes; then the name classifier costs USD 5.
    const s = m.runner({
      biaya: (apa) => (apa === "name-forms" ? 5 : undefined),
    });
    const o = await m.jalan(s.d, id);
    expect(o.state).toBe("reporting");
    expect(o.release_reason).toBe("budget_short");
    expect(m.record(id, "report-budget")).not.toBeNull();
    expect(m.record(id, "e-gerbang")).toBeNull();
    expect(s.purposes()).toContain("name-forms");
    expect(s.resep()).toEqual([]);
    expect(
      m.rows(
        "SELECT 1 FROM clinic_records WHERE order_id = ? AND kind IN ('e-coba', 'e-bahan')",
        id,
      ),
    ).toEqual([]);
    // The saved reason holds the numbers.
    const saved = JSON.parse(tunggu(m, id).at(-1)!.body) as {
      code: string;
      alasan: string;
      needUsd: number;
      roomUsd: number;
    };
    expect(saved).toMatchObject({ code: "budget_short", needUsd: 7.54 });
    expect(saved.roomUsd).toBeCloseTo(10 - m.buku(id).terpakai, 6);
    expect(saved.roomUsd).toBeLessThan(saved.needUsd);
    expect(saved.alasan).toContain("butuh USD 7.54");
    const view = (await m.kartu(id))!;
    expect(view.card.emas!.tunggu!.alasan).toBe(saved.alasan);
    // A wait at the cap: Lanjutkan keeps it waiting.
    expect((await m.kartu(id, "lanjutkan"))!.result).toBe("emas_cap");
    expect(m.buku(id).hold).toBe(10);
    await runOrders(s.d);
    expect(s.resep()).toEqual([]);
    await m.tidakTerkirim(id);
  });

  it("the ledger refuses a data call that would pass the hold; Lanjutkan does not raise it", async () => {
    m = bukaMesin(mocks, "live");
    const id = await m.pesanEmas();
    const s = m.runner({
      biaya: (apa) => (apa === "ask-chatgpt" ? 0.5 : undefined),
    });
    const o = await m.jalan(s.d, id);
    expect(o.state).toBe("running");
    expect(o.release_reason).toBe("order_limit");
    const total = m.buku(id).terpakai;
    expect(total).toBeLessThanOrEqual(10);
    expect(total).toBeGreaterThan(9);
    expect((await m.kartu(id, "lanjutkan"))!.result).toBe("emas_cap");
    expect(m.buku(id)).toEqual({ terpakai: total, hold: 10 });
    const after = (await m.order(id))!;
    expect(after.release_reason).toBe("order_limit");
    expect(after.release_extra_usd ?? 0).toBe(0);
    await m.tidakTerkirim(id);
  });

  it("a bill above its ceiling is booked whole and the order waits; that wait is not a cap wait", async () => {
    m = bukaMesin(mocks, "live");
    const id = await m.pesanEmas();
    const s = m.runner({
      jawab: (p, ke) =>
        p === "resep-rencana" && ke === 1 ? { costUsd: 3 } : undefined,
    });
    const o = await m.jalan(s.d, id);
    expect(o.release_reason).toBe("emas_lewat_plafon");
    const row = panggilan(m, id).find((r) => r.id.endsWith(":rencana#1"))!;
    expect(row).toMatchObject({
      status: "settled",
      held_units: 3 * SPEND_UNITS_PER_USD,
    });
    expect((await m.kartu(id))!.card.emas!.tunggu!.alasan).toContain(
      "di atas plafon",
    );
    // Lanjutkan lets the step go on (within the cap, never raising it).
    expect((await m.kartu(id, "lanjutkan"))!.result).toBe("resumed");
    const done = await m.jalan(s.d, id);
    expect(done.release_reason).toBe("report_done");
    expect(m.buku(id).hold).toBe(10);
    expect(m.buku(id).terpakai).toBeLessThanOrEqual(10);
  });
});

/** A live test order of one recipe, started, as the test entry makes it. */
async function pesanan(
  m: Mesin,
  recipe: ClinicRecipe,
  state: "running" | "reporting" = "running",
): Promise<string> {
  const now = m.now();
  const { result, orderId } = await createOrder(m.db, {
    email: EMAIL,
    businessName: "Nirmala Dental",
    website: `https://nirmala-${recipe}-${Math.random().toString(36).slice(2)}.test/`,
    mode: "live",
    environment: "production",
    paymentKind: "test",
    limitUsd: recipeTestLimitUsd({ dailyLimitUsd: 50 }),
    dailyLimitUsd: 50,
    now,
  });
  expect(result).toBe("created");
  expect(
    await approveOrder(m.db, {
      orderId,
      environment: "production",
      mode: "live",
      intakeJson: clinicIntakeJson({
        name: "Nirmala Dental",
        website: "https://nirmala.test/",
        area: clinicArea("depok")!,
        recipe,
      }),
      businessName: "Nirmala Dental",
      promptIds: [],
      now,
      deadlineMs: RECIPE_TEST_DEADLINE_MS,
    }),
  ).toBe(true);
  if (state === "reporting")
    expect(await moveClinicOrderToReporting(m.db, orderId)).toBe(true);
  return orderId;
}

describe("Lanjutkan and the order's limit, by the stored recipe", () => {
  it.each(["order_limit", "budget_short"])(
    "fakta, waiting on %s: the limit goes up once by USD 10, as before",
    async (reason) => {
      m = bukaMesin(mocks, "live");
      const id = await pesanan(m, "fakta");
      expect(m.buku(id).hold).toBe(10);
      await queueForFounder(m.db, { orderId: id, reason, now: m.now() });
      m.majukan(60_000);
      expect(await resume(m, id)).toBe("resumed");
      expect(m.buku(id).hold).toBe(RELEASE_MAX_LIMIT_USD);
      const o = (await m.order(id))!;
      expect(o.release_status ?? null).toBeNull();
      expect(o.release_extra_usd).toBe(10);
      // Once only.
      await queueForFounder(m.db, { orderId: id, reason, now: m.now() });
      m.majukan(60_000);
      expect(await resume(m, id)).toBe("limit_used");
      expect(m.buku(id).hold).toBe(RELEASE_MAX_LIMIT_USD);
    },
  );

  it.each(EMAS_CAP_REASONS)(
    "emas, waiting on %s: no raise, and the wait stays a wait",
    async (reason) => {
      m = bukaMesin(mocks, "live");
      const id = await pesanan(m, "emas");
      await queueForFounder(m.db, { orderId: id, reason, now: m.now() });
      const since = (await m.order(id))!.release_since;
      for (let i = 0; i < 3; i++) {
        m.majukan(60_000);
        expect(await resume(m, id)).toBe("emas_cap");
      }
      const o = (await m.order(id))!;
      expect(o.release_status).toBe("awaiting");
      expect(o.release_reason).toBe(reason);
      expect(o.release_since).toBe(since);
      expect(o.release_extra_usd ?? 0).toBe(0);
      expect(o.release_resumed_at ?? null).toBeNull();
      expect(m.buku(id).hold).toBe(10);
    },
  );

  it.each([
    "emas_gagal_teknis",
    "emas_tak_pasti",
    "emas_build_beda",
    "emas_lewat_plafon",
    "clinic_step_failed",
    "deadline",
    "report_done",
  ])(
    "emas, waiting on %s: it runs again, and its hold is still USD 10",
    async (reason) => {
      m = bukaMesin(mocks, "live");
      const id = await pesanan(m, "emas");
      await queueForFounder(m.db, { orderId: id, reason, now: m.now() });
      m.majukan(60_000);
      expect(await resume(m, id)).toBe("resumed");
      const o = (await m.order(id))!;
      expect(o.release_status ?? null).toBeNull();
      expect(o.release_extra_usd ?? 0).toBe(0);
      expect(m.buku(id).hold).toBe(10);
    },
  );

  it("the card of a waiting fakta order still offers the raise; a gold recipe order's never does", async () => {
    m = bukaMesin(mocks, "live");
    const fakta = await pesanan(m, "fakta");
    const emas = await pesanan(m, "emas");
    for (const id of [fakta, emas])
      await queueForFounder(m.db, {
        orderId: id,
        reason: "order_limit",
        now: m.now(),
      });
    expect((await m.kartu(fakta, "lanjutkan"))!.result).toBe("resumed");
    expect((await m.kartu(emas, "lanjutkan"))!.result).toBe("emas_cap");
    expect(m.buku(fakta).hold).toBe(20);
    expect(m.buku(emas).hold).toBe(10);
  });
});

describe("two reservations at once near USD 10: the ledger lets one through", () => {
  /** An order with USD 9.20 already spent. */
  async function hampirPenuh(state: "running" | "reporting") {
    m = bukaMesin(mocks, "live");
    const id = await pesanan(m, "emas", state);
    const first = await reserveOrderCall(m.db, {
      orderId: id,
      provider: "dataforseo",
      stage: state === "running" ? "observation" : "report",
      usd: 9.2,
      now: m.now,
    });
    await first.settle(9.2);
    expect(m.buku(id)).toEqual({ terpakai: 9.2, hold: 10 });
    return id;
  }
  const coba = (langkah: string): BodyCoba => ({
    langkah,
    peran: "penyelidik",
    nomor: 1,
    build: BUILD_A,
    kunci: "k",
    sidik: "s",
    sidikTeks: { system: null, cached: null, user: "u" },
    masuk: 1,
    tembolok: false,
    setelan: {
      model: "m",
      klien: "analyst",
      stream: null,
      effort: null,
      maxTokens: 1,
      timeoutMs: 1,
      cacheWarm: false,
    },
    terburukUsd: 0.5,
    reservasi: null,
  });

  it("two data calls (the shared statement, against the hold)", async () => {
    const id = await hampirPenuh("running");
    const both = await Promise.allSettled(
      [1, 2].map(() =>
        reserveOrderCall(m.db, {
          orderId: id,
          provider: "dataforseo",
          stage: "observation",
          usd: 0.5,
          now: m.now,
        }),
      ),
    );
    expect(both.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
    const refused = both.find((r) => r.status === "rejected") as {
      reason: unknown;
    };
    expect(refused.reason).toBeInstanceOf(SpendLedgerError);
    expect((refused.reason as SpendLedgerError).code).toBe("order_limit");
    expect(m.buku(id).terpakai).toBeCloseTo(9.7, 6);
  });

  it("two recipe attempts (the capped statement)", async () => {
    const id = await hampirPenuh("reporting");
    const both = await Promise.all(
      ["rencana", "temuan-1"].map((langkah) =>
        tulisPercobaan(m.db, {
          orderId: id,
          live: true,
          provider: "anthropic",
          coba: coba(langkah),
          now: m.now(),
        }),
      ),
    );
    expect(both.filter((r) => r.ok)).toHaveLength(1);
    expect(both.find((r) => !r.ok)).toMatchObject({ ok: false, sebab: "uang" });
    // The one attempt and its one row; nothing of the other.
    expect(
      m.rows(
        "SELECT COUNT(*) AS n FROM clinic_records WHERE order_id = ? AND kind = 'e-coba'",
        id,
      ),
    ).toEqual([{ n: 1 }]);
    expect(m.buku(id).terpakai).toBeCloseTo(9.7, 6);
  });

  it("a recipe attempt and a call of the shared statement", async () => {
    const id = await hampirPenuh("reporting");
    const [a, b] = await Promise.allSettled([
      tulisPercobaan(m.db, {
        orderId: id,
        live: true,
        provider: "anthropic",
        coba: coba("rencana"),
        now: m.now(),
      }),
      reserveOrderCall(m.db, {
        orderId: id,
        provider: "cheaper-inference",
        stage: "report",
        usd: 0.5,
        now: m.now,
      }),
    ]);
    const won =
      Number(a.status === "fulfilled" && a.value.ok) +
      Number(b.status === "fulfilled");
    expect(won).toBe(1);
    expect(m.buku(id).terpakai).toBeCloseTo(9.7, 6);
    // And once it is full, neither statement lets anything more in.
    await expect(
      reserveOrderCall(m.db, {
        orderId: id,
        provider: "dataforseo",
        stage: "report",
        usd: 0.31,
        now: m.now,
      }),
    ).rejects.toMatchObject({ code: "order_limit" });
    expect(m.buku(id).terpakai).toBeLessThanOrEqual(10);
    expect(usdToUnits(m.buku(id).terpakai)).toBeLessThanOrEqual(
      usdToUnits(BATAS_ORDER_EMAS_USD),
    );
  });
});
