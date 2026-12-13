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
import { perluJalanBaru } from "./gerbang";
import {
  BATAS_ORDER_EMAS_USD,
  tulisPercobaan,
  type BodyCoba,
} from "./percobaan";
import {
  BUILD_A,
  BUILD_B,
  BUILD_C,
  bukaMesin,
  EMAIL,
  type Mesin,
} from "./mesin.test-helper";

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
/** PR 6b-3: what a full run needs, estimated from the order's own
 * material (the synthetic order's is far smaller than Nirmala's). */
const butuh = async (m: Mesin, orderId: string) => {
  const p = await perluJalanBaru(m.db, orderId);
  expect(p.dariBahan).toBe(true);
  return p.needUsd;
};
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
    // PR 6b-3: that need is estimated from this order's own material,
    // stage by stage, and saved with its stages; the fixed numbers of one
    // clinic are not used.
    const gate2 = m.record<{
      needUsd: number;
      roomUsd: number;
      dariBahan: boolean;
      puncakUsd: number;
      ulangUsd: number;
      tahap: Array<{ langkah: string; plafonUsd: number; tagihanUsd: number }>;
    }>(id, "e-gerbang", BUILD_A)!;
    expect(gate2.needUsd).toBe(await butuh(m, id));
    expect(gate2.dariBahan).toBe(true);
    expect(gate2.needUsd).not.toBe(emasRunNeedUsd());
    expect(gate2.needUsd).toBeCloseTo(gate2.puncakUsd + gate2.ulangUsd, 6);
    expect(gate2.tahap.map((t) => t.langkah)).toEqual(
      expect.arrayContaining(["rencana", "koreksi-lembar", "sunting-2"]),
    );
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
    // Review 292-N8: the card shows the gate's numbers, in words, with two
    // decimals as the card's own amounts have (what is left rounded down,
    // what is needed rounded up).
    const view = (await m.kartu(id))!;
    expect(view.card).toMatchObject({
      recipe: "emas",
      reason: "budget_short",
    });
    expect(view.card.emas!.tunggu).toMatchObject({ code: "budget_short" });
    const sisa = (Math.floor(roomUsd * 100) / 100).toFixed(2);
    expect(view.card.emas!.tunggu!.alasan).toBe(
      `Sisa batas biaya pesanan ini USD ${sisa}. Menyusun laporan butuh USD 7.67, yaitu penggolongan bentuk nama, satu kali jalan normal, dan satu kali ulang. Karena itu, tidak ada langkah berbayar resep yang dijalankan.`,
    );
    // The exact numbers are saved beside the note, once.
    expect(tunggu(m, id).map((t) => JSON.parse(t.body))).toEqual([
      {
        code: "budget_short",
        alasan: view.card.emas!.tunggu!.alasan,
        needUsd,
        roomUsd,
      },
    ]);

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
    expect(m.record(id, "e-gerbang", BUILD_A)).not.toBeNull();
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
      terburukUsd: number;
      terpakaiUsd: number;
    };
    expect(refused.code).toBe("emas_batas");
    expect(refused.alasan).toMatch(
      /^Langkah [a-z0-9-]+ bisa memakan biaya sampai USD \d+\.\d\d, sedangkan pesanan ini sudah memakai USD \d+\.\d\d\. Jumlahnya melewati batas USD 10\.00, jadi langkah itu tidak dijalankan\.$/,
    );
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
    // The exact amounts are saved beside the note, which rounds them.
    const ceiling = refused.terburukUsd;
    expect(refused.terpakaiUsd).toBeCloseTo(total, 6);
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
    expect(
      m.rows(
        "SELECT item FROM clinic_records WHERE order_id = ? AND kind = 'e-gerbang'",
        id,
      ),
    ).toEqual([]);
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
    expect(saved).toMatchObject({
      code: "budget_short",
      needUsd: await butuh(m, id),
      dariBahan: true,
      build: BUILD_A,
    });
    expect(saved.roomUsd).toBeCloseTo(10 - m.buku(id).terpakai, 6);
    expect(saved.roomUsd).toBeLessThan(saved.needUsd);
    // The note: the estimate from the order's own material, labelled so,
    // in plain numbers.
    expect(saved.alasan).toBe(
      `Dihitung dari bahan pesanan ini sendiri, menyusun laporan diperkirakan butuh USD ${(Math.ceil(saved.needUsd * 100) / 100).toFixed(2)}, yaitu satu kali jalan normal dan satu kali ulang. Sisa batas biaya pesanan ini USD ${(Math.floor(saved.roomUsd * 100) / 100).toFixed(2)}. Karena itu, tidak ada langkah berbayar resep yang dijalankan. Angka kebutuhan itu perkiraan. Yang menjaga batas USD 10.00 tetap pencatat biaya.`,
    );
    // No word of raising the cap anywhere in it (review 294-N7).
    expect(saved.alasan).not.toMatch(/naik/);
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
    expect((await m.kartu(id))!.card.emas!.tunggu!.alasan).toMatch(
      /^Penyedia menagih USD 3\.00 untuk langkah rencana \(percobaan 1\), di atas batas atas USD \d\.\d\d yang dicadangkan untuknya\./,
    );
    // Lanjutkan lets the step go on (within the cap, never raising it).
    expect((await m.kartu(id, "lanjutkan"))!.result).toBe("resumed");
    const done = await m.jalan(s.d, id);
    expect(done.release_reason).toBe("report_done");
    expect(m.buku(id).hold).toBe(10);
    expect(m.buku(id).terpakai).toBeLessThanOrEqual(10);
  });
});

// Astra on #292: the budget gate belongs to a build.
describe("the gate before a build's first recipe call", () => {
  const gerbang = (m: Mesin, id: string) =>
    m
      .rows<{ item: string }>(
        "SELECT item FROM clinic_records WHERE order_id = ? AND kind = 'e-gerbang' ORDER BY rowid",
        id,
      )
      .map((r) => r.item);

  /** A live order with `n` recipe calls answered under build A, then a
   * deploy to build B: it waits for the founder's approval. */
  async function sampaiBuildB(
    jawab: (p: string) => { costUsd: number } | undefined,
    n: number,
  ) {
    m = bukaMesin(mocks, "live");
    const id = await m.pesanEmas();
    const a = m.runner({ jawab });
    await m.jalan(
      a.d,
      id,
      () =>
        m.rows(
          "SELECT 1 FROM clinic_records WHERE order_id = ? AND kind = 'e-hasil'",
          id,
        ).length >= n,
    );
    expect(a.resep()).toHaveLength(n);
    expect(gerbang(m, id)).toEqual([BUILD_A]);
    vi.stubEnv("NUAVE_BUILD_ID", BUILD_B);
    const b = m.runner({ jawab, build: BUILD_B });
    const waiting = await m.sekali(b.d, id);
    // The wait is the build's, whatever is left: the gate is not asked
    // for a build that may not run.
    expect(waiting.release_reason).toBe("emas_build_beda");
    expect(b.calls).toEqual([]);
    expect(gerbang(m, id)).toEqual([BUILD_A]);
    expect(tunggu(m, id).map((t) => JSON.parse(t.body).code)).toEqual([
      "emas_build_beda",
    ]);
    const shown = (await m.kartu(id))!.card;
    expect(
      (await m.kartu(id, "setujui_build", {
        build: BUILD_B,
        since: shown.since,
      }))!.result,
    ).toBe("build_approved");
    return { id, b };
  }

  // PR 6b-3 (292b-N1): an approval the order cannot pay for is refused.
  it("approving a new build with too little left for a full new run is refused: the wait stays as it is, both amounts are on the card, and the order still finishes on its own build", async () => {
    m = bukaMesin(mocks, "live");
    const id = await m.pesanEmas();
    // Four dear calls under build A: what is left is under what a full new
    // run needs.
    const dear = [
      "resep-rencana",
      "resep-temuan-1",
      "resep-pembanding",
      "resep-saran",
    ];
    const jawab = (p: string) =>
      dear.includes(p) ? { costUsd: 1.2 } : undefined;
    const a = m.runner({ jawab });
    await m.jalan(
      a.d,
      id,
      () =>
        m.rows(
          "SELECT 1 FROM clinic_records WHERE order_id = ? AND kind = 'e-hasil'",
          id,
        ).length >= 4,
    );
    const need = await butuh(m, id);
    const sisa = 10 - m.buku(id).terpakai;
    expect(sisa).toBeLessThan(need);
    vi.stubEnv("NUAVE_BUILD_ID", BUILD_B);
    const b = m.runner({ jawab, build: BUILD_B });
    const waiting = await m.sekali(b.d, id);
    expect(waiting.release_reason).toBe("emas_build_beda");

    // The card shows both amounts before any click, and says the approval
    // is not possible.
    const shown = (await m.kartu(id))!.card;
    expect(shown.emas!.setujuVersi).toEqual({
      needUsd: need,
      roomUsd: expect.closeTo(sisa, 6),
      cukup: false,
      dariBahan: true,
    });
    const ledger = panggilan(m, id);
    const catatan = m.rows(
      "SELECT kind, item FROM clinic_records WHERE order_id = ? ORDER BY rowid",
      id,
    );
    // The click is refused, twice; nothing is written, and the wait is the
    // same wait.
    for (let i = 0; i < 2; i++) {
      const klik = (await m.kartu(id, "setujui_build", {
        build: BUILD_B,
        since: shown.since,
      }))!;
      expect(klik.result).toBe("build_kurang");
      expect(klik.card).toMatchObject({
        releaseStatus: "awaiting",
        reason: "emas_build_beda",
        since: shown.since,
      });
      expect(klik.card.emas!.setujuVersi).toMatchObject({ cukup: false });
    }
    expect(panggilan(m, id)).toEqual(ledger);
    expect(
      m.rows(
        "SELECT kind, item FROM clinic_records WHERE order_id = ? AND kind NOT IN ('review-opened') ORDER BY rowid",
        id,
      ),
    ).toEqual(catatan.filter((r) => r.kind !== "review-opened"));
    expect(
      m.rows(
        "SELECT item FROM clinic_records WHERE order_id = ? AND kind = 'e-build-setuju'",
        id,
      ),
    ).toEqual([]);
    const o = (await m.order(id))!;
    expect(o.release_since).toBe(waiting.release_since);
    expect(o.release_resumed_at ?? null).toBeNull();
    await runOrders(b.d);
    expect(b.calls).toEqual([]);

    // The old build is put back and Lanjutkan pressed: the order goes on
    // with its saved answers and finishes. The click did not end it.
    vi.stubEnv("NUAVE_BUILD_ID", BUILD_A);
    expect((await m.kartu(id, "lanjutkan"))!.result).toBe("resumed");
    const done = await m.jalan(a.d, id);
    expect(done.release_reason).toBe("report_done");
    expect(gerbang(m, id)).toEqual([BUILD_A]);
    expect(m.buku(id).terpakai).toBeLessThanOrEqual(10);
    await m.tidakTerkirim(id);
  });

  // Review 294b-N1: a failed read at the estimate must not close the card.
  it("while the estimate cannot be read, the card of an order waiting on a new build still opens: no amounts, the approval refused, and Tutup works", async () => {
    m = bukaMesin(mocks, "live");
    const id = await m.pesanEmas();
    const a = m.runner();
    await m.jalan(
      a.d,
      id,
      () =>
        m.rows(
          "SELECT 1 FROM clinic_records WHERE order_id = ? AND kind = 'e-hasil'",
          id,
        ).length >= 1,
    );
    vi.stubEnv("NUAVE_BUILD_ID", BUILD_B);
    const b = m.runner({ build: BUILD_B });
    const waiting = await m.sekali(b.d, id);
    expect(waiting.release_reason).toBe("emas_build_beda");
    const baik = (await m.kartu(id))!.card;
    expect(baik.emas!.setujuVersi).toMatchObject({ cukup: true });
    expect(baik.emas!.setujuVersiTakTerbaca).toBe(false);

    // From here the database fails on reading the case's records, which
    // only the estimate reads on this card.
    const asli = mocks.getCloudflareContext.getMockImplementation()!;
    mocks.getCloudflareContext.mockImplementation(() => {
      const c = asli() as { env: { SPEND_DB: typeof m.db } };
      return {
        ...c,
        env: {
          ...c.env,
          SPEND_DB: new Proxy(c.env.SPEND_DB, {
            get(target, prop, receiver) {
              if (prop !== "prepare")
                return Reflect.get(target, prop, receiver);
              return (sql: string) => {
                if (
                  /SELECT item, body, created_at FROM clinic_records/.test(sql)
                )
                  throw new Error("D1_ERROR: gagal membaca");
                return target.prepare(sql);
              };
            },
          }),
        },
      };
    });

    // The card opens, with the wait and its two builds, and no amounts.
    const view = (await m.kartu(id))!;
    expect(view).not.toBeNull();
    expect(view.card).toMatchObject({
      recipe: "emas",
      releaseStatus: "awaiting",
      reason: "emas_build_beda",
      since: baik.since,
    });
    expect(view.card.emas!.tunggu!.build).toEqual({
      asal: BUILD_A,
      berjalan: BUILD_B,
    });
    expect(view.card.emas!.setujuVersi).toBeNull();
    expect(view.card.emas!.setujuVersiTakTerbaca).toBe(true);
    // The approval itself still fails closed: an error, nothing approved,
    // the same wait.
    expect(
      await m.kartu(id, "setujui_build", { build: BUILD_B, since: baik.since }),
    ).toBeNull();
    expect(
      m.rows(
        "SELECT item FROM clinic_records WHERE order_id = ? AND kind = 'e-build-setuju'",
        id,
      ),
    ).toEqual([]);
    const masih = (await m.order(id))!;
    expect(masih.release_reason).toBe("emas_build_beda");
    expect(masih.release_since).toBe(waiting.release_since);
    // Tutup works.
    const tutup = (await m.kartu(id, "tutup"))!;
    expect(tutup.result).toBe("closed");
    const akhir = (await m.order(id))!;
    expect(akhir.state).toBe("failed");
    expect(akhir.failure_code).toBe("closed_by_founder");
    await m.tidakTerkirim(id);
  }, 30_000);

  it("an approved build whose room shrank before it ran (the server went back to the old build and paid more) waits before its first call, with its reason and numbers on the card", async () => {
    // Two calls under build A, then build B is approved with enough left.
    const dear = (p: string) =>
      [
        "resep-rencana",
        "resep-temuan-1",
        "resep-pembanding",
        "resep-saran",
        "resep-tutup",
      ].includes(p)
        ? { costUsd: 1.2 }
        : undefined;
    const { id, b } = await sampaiBuildB(dear, 2);
    const need = await butuh(m, id);
    expect(10 - m.buku(id).terpakai).toBeGreaterThan(need);
    // The server returns to build A before build B ran a step, and build A
    // pays for more calls.
    vi.stubEnv("NUAVE_BUILD_ID", BUILD_A);
    const a2 = m.runner({ jawab: dear });
    await m.jalan(
      a2.d,
      id,
      () =>
        m.rows(
          "SELECT 1 FROM clinic_records WHERE order_id = ? AND kind = 'e-hasil'",
          id,
        ).length >= 6,
    );
    const sisa = 10 - m.buku(id).terpakai;
    expect(sisa).toBeLessThan(need);
    const ledger = panggilan(m, id);
    // Forward to build B again: approved, but never gated.
    vi.stubEnv("NUAVE_BUILD_ID", BUILD_B);

    const o = await m.jalan(b.d, id);
    expect(o.state).toBe("reporting");
    expect(o.release_status).toBe("awaiting");
    expect(o.release_reason).toBe("budget_short");
    // Before the first call of build B: nothing sent, written or reserved.
    expect(b.calls).toEqual([]);
    expect(panggilan(m, id)).toEqual(ledger);
    expect(
      m.rows(
        `SELECT item FROM clinic_records WHERE order_id = ? AND kind IN ('e-coba', 'e-bahan') AND (json_extract(body, '$.build') = '${BUILD_B}' OR item = '${BUILD_B}')`,
        id,
      ),
    ).toEqual([]);
    // The gate did not pass for build B.
    expect(gerbang(m, id)).toEqual([BUILD_A]);

    // The saved reason, and the card.
    const saved = JSON.parse(tunggu(m, id).at(-1)!.body) as {
      code: string;
      alasan: string;
      needUsd: number;
      roomUsd: number;
      build: string;
    };
    expect(saved).toMatchObject({
      code: "budget_short",
      needUsd: need,
      build: BUILD_B,
    });
    expect(saved.roomUsd).toBeCloseTo(sisa, 6);
    expect(saved.alasan).toMatch(
      /^Di versi mesin yang baru, semua langkah berbayar dijalankan lagi dari awal\. Dihitung dari bahan pesanan ini sendiri, menyusun laporan diperkirakan butuh USD \d+\.\d\d, /,
    );
    expect(saved.alasan).toContain(
      `Sisa batas biaya pesanan ini USD ${(Math.floor(sisa * 100) / 100).toFixed(2)}.`,
    );
    const view = (await m.kartu(id))!;
    expect(view.card).toMatchObject({
      recipe: "emas",
      reason: "budget_short",
      limitUsd: 10,
    });
    expect(view.card.emas!.tunggu).toMatchObject({
      code: "budget_short",
      alasan: saved.alasan,
    });

    // A wait at the cap: Lanjutkan lifts nothing, and no call follows.
    expect((await m.kartu(id, "lanjutkan"))!.result).toBe("emas_cap");
    await runOrders(b.d);
    await runOrders(b.d);
    expect(b.calls).toEqual([]);
    expect(m.buku(id).hold).toBe(10);
    await m.tidakTerkirim(id);
  });

  it("one approved with enough left goes on: the gate passes again for that build, before its first call", async () => {
    const { id, b } = await sampaiBuildB(() => undefined, 2);
    const sisa = 10 - m.buku(id).terpakai;
    const need = await butuh(m, id);
    expect(sisa).toBeGreaterThan(need);

    const done = await m.jalan(b.d, id);
    expect(done.release_reason).toBe("report_done");
    expect(b.resep()).toHaveLength(13);
    expect(gerbang(m, id)).toEqual([BUILD_A, BUILD_B]);
    const lulus = m.record<{ build: string; needUsd: number; roomUsd: number }>(
      id,
      "e-gerbang",
      BUILD_B,
    )!;
    expect(lulus).toMatchObject({ build: BUILD_B, needUsd: need });
    // What it saw: everything build A's calls held is counted.
    expect(lulus.roomUsd).toBeCloseTo(sisa, 6);
    const urut = (sql: string) => m.rows<{ r: number }>(sql, id)[0].r;
    expect(
      urut(
        `SELECT rowid AS r FROM clinic_records WHERE order_id = ? AND kind = 'e-gerbang' AND item = '${BUILD_B}'`,
      ),
    ).toBeLessThan(
      urut(
        `SELECT MIN(rowid) AS r FROM clinic_records WHERE order_id = ? AND kind = 'e-coba' AND json_extract(body, '$.build') = '${BUILD_B}'`,
      ),
    );
    expect(m.buku(id).terpakai).toBeLessThanOrEqual(10);
    expect(m.buku(id).hold).toBe(10);
    await m.tidakTerkirim(id);
  });

  it("back on a build whose gate already passed, nothing is asked again", async () => {
    const dear = (p: string) =>
      p === "resep-rencana" || p === "resep-temuan-1"
        ? { costUsd: 1.3 }
        : undefined;
    const { id, b } = await sampaiBuildB(dear, 2);
    // Build B passes its gate (room about USD 7) and makes two dear calls.
    await m.jalan(
      b.d,
      id,
      () =>
        m.rows(
          `SELECT 1 FROM clinic_records WHERE order_id = ? AND kind = 'e-hasil' AND json_extract(body, '$.build') = '${BUILD_B}'`,
          id,
        ).length >= 2,
    );
    expect(gerbang(m, id)).toEqual([BUILD_A, BUILD_B]);
    expect(10 - m.buku(id).terpakai).toBeLessThan(await butuh(m, id));
    // The server returns to build A: its gate passed, its answers are
    // used, and the next call of build A is sent.
    vi.stubEnv("NUAVE_BUILD_ID", BUILD_A);
    const a2 = m.runner();
    const o = await m.sekali(a2.d, id);
    expect(o.release_status ?? null).toBeNull();
    expect(a2.resep()).toEqual(["resep-pembanding"]);
    expect(gerbang(m, id)).toEqual([BUILD_A, BUILD_B]);
  });

  it("a finished report is never gated: after Lanjutkan under any build it goes back to review, whatever is left", async () => {
    m = bukaMesin(mocks, "live");
    const id = await m.pesanEmas();
    // Four dear calls: the report is done with less left than a full new
    // run needs.
    const dear = [
      "resep-rencana",
      "resep-temuan-1",
      "resep-pembanding",
      "resep-saran",
    ];
    const jawab = (p: string) =>
      dear.includes(p) ? { costUsd: 1.2 } : undefined;
    const a = m.runner({ jawab });
    await m.jalan(
      a.d,
      id,
      () =>
        m.rows(
          "SELECT 1 FROM clinic_records WHERE order_id = ? AND kind = 'e-hasil'",
          id,
        ).length >= 1,
    );
    // A deploy to build B, which the founder approves; then the server
    // is rolled back to build A before build B ran a step. So build B is
    // approved, and its gate was never asked.
    vi.stubEnv("NUAVE_BUILD_ID", BUILD_B);
    const b = m.runner({ jawab, build: BUILD_B });
    const waiting = await m.sekali(b.d, id);
    expect(waiting.release_reason).toBe("emas_build_beda");
    expect(
      (await m.kartu(id, "setujui_build", {
        build: BUILD_B,
        since: waiting.release_since,
      }))!.result,
    ).toBe("build_approved");
    vi.stubEnv("NUAVE_BUILD_ID", BUILD_A);
    const done = await m.jalan(a.d, id);
    expect(done.release_reason).toBe("report_done");
    expect(10 - m.buku(id).terpakai).toBeLessThan(await butuh(m, id));
    expect(gerbang(m, id)).toEqual([BUILD_A]);
    const sebelum = tunggu(m, id).length;

    // Lanjutkan on the finished report, under its own build, under the
    // approved build whose gate was never asked, and under a build never
    // approved: back to review each time, with no call and no gate.
    for (const build of [BUILD_A, BUILD_B, BUILD_C]) {
      vi.stubEnv("NUAVE_BUILD_ID", build);
      const r = m.runner({ jawab, build });
      expect((await m.kartu(id, "lanjutkan"))!.result).toBe("resumed");
      const o = await m.jalan(r.d, id);
      expect(o.release_reason).toBe("report_done");
      expect(r.calls).toEqual([]);
    }
    expect(gerbang(m, id)).toEqual([BUILD_A]);
    expect(tunggu(m, id)).toHaveLength(sebelum);
    expect(tunggu(m, id).map((t) => JSON.parse(t.body).code)).not.toContain(
      "budget_short",
    );
    await m.tidakTerkirim(id);
  });
});

// Review 292-N5: the runner's own catch of the order limit.
describe("a call whose reservation passes the hold inside a step", () => {
  it("the name classifier's reservation passes the hold: the order waits for the founder, and no email is made", async () => {
    m = bukaMesin(mocks, "live");
    const id = await m.pesanEmas();
    // The freeze gate passes (room about USD 9.6); then the classifier
    // asks the ledger for more than is left, and the ledger refuses.
    const s = m.runner({
      biaya: (apa) => (apa === "name-forms" ? 9.9 : undefined),
    });
    const o = await m.jalan(s.d, id);
    expect(m.record(id, "report-budget")).not.toBeNull();
    expect(s.purposes().filter((p) => p === "name-forms")).toHaveLength(1);
    // It waits: never failed, and nothing is sent to anyone but the
    // founder.
    expect(o.state).toBe("running");
    expect(o.release_status).toBe("awaiting");
    expect(o.release_reason).toBe("order_limit");
    expect(o.failure_code).toBeNull();
    expect(o.ended_at ?? null).toBeNull();
    await m.tidakTerkirim(id);
    expect(m.surat.sent.every((x) => x.to === "founder@nuave.test")).toBe(true);
    expect(
      m.rows("SELECT kind FROM order_emails WHERE order_id = ?", id),
    ).toEqual([]);
    // The refused call left no row, no try and no step error.
    expect(panggilan(m, id).every((r) => r.status === "settled")).toBe(true);
    expect(m.buku(id).terpakai).toBeLessThan(1);
    expect(
      m.rows(
        "SELECT kind FROM clinic_records WHERE order_id = ? AND kind IN ('name-forms', 'name-forms-try', 'step-error')",
        id,
      ),
    ).toEqual([]);
    // More cron runs: nothing is called, and it still waits.
    const calls = s.calls.length;
    for (let i = 0; i < 3; i++) {
      await runOrders(s.d);
      m.majukan(61_000);
    }
    expect(s.calls).toHaveLength(calls);
    // A wait at the cap for a gold recipe order.
    expect((await m.kartu(id, "lanjutkan"))!.result).toBe("emas_cap");
    expect(m.buku(id).hold).toBe(10);
    expect((await m.order(id))!.state).toBe("running");
    expect(m.suratPelanggan()).toEqual([]);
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
