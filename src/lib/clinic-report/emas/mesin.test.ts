// @vitest-environment node
/**
 * Gold recipe port, PR 6b-2: routing. A gold recipe ("emas") order from the
 * real test entry, run by the real runner one cron run at a time, with the
 * real review route, on a local SQLite D1. Its data steps are the E5 ones,
 * then the fakta case steps, then `langkahEmas` once per run; it ends
 * waiting for the founder's review, and nothing reaches the customer. The
 * route is chosen by the stored recipe: no report step or model client of
 * another recipe is ever called for it, and fakta and E5 orders make
 * exactly the calls they made before. Synthetic stand-ins; no model, no
 * provider, no network.
 */
import { createHash } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getCloudflareContext: vi.fn() }));
vi.mock("@opennextjs/cloudflare", () => ({
  getCloudflareContext: mocks.getCloudflareContext,
}));

import { BUILD_SINTETIS_LOKAL } from "../../orders/build-id";
import { cronClinic } from "../../orders/cron";
import { runOrders } from "../../orders/runner";
import { emasReportNeedUsd } from "../call-table";
import { existingE5Order } from "../e5-order.test-helper";
import { parseClinicIntake } from "../intake";
import type { ClinicProviders } from "../providers";
import { clinicReportStep, EMAS_SALAH_JALUR } from "../report-steps";
import {
  BUILD_A,
  BUILD_B,
  BUILD_C,
  bukaMesin,
  EMAIL,
  type Mesin,
} from "./mesin.test-helper";

// Whole synthetic orders, about two seconds each on a busy machine.
vi.setConfig({ testTimeout: 30_000 });

let m: Mesin;
afterEach(() => m?.tutup());

const sha = (lines: string[]) =>
  createHash("sha256").update(lines.join("\n")).digest("hex");

/** The recipe's calls of a synthetic order, in order: a plan of three
 * findings (one findings call), no correction (no flag), the writer's five
 * parts and the editor's two halves. */
const PANGGILAN_RESEP = [
  "resep-rencana",
  "resep-temuan-1",
  "resep-pembanding",
  "resep-saran",
  "resep-tutup",
  "resep-cerita",
  "resep-naskah-1",
  "resep-naskah-2",
  "resep-naskah-3",
  "resep-naskah-4",
  "resep-naskah-5",
  "resep-sunting-1",
  "resep-sunting-2",
];

const kinds = (m: Mesin, orderId: string) =>
  m
    .rows<{ kind: string }>(
      "SELECT DISTINCT kind FROM clinic_records WHERE order_id = ? ORDER BY kind",
      orderId,
    )
    .map((r) => r.kind);

const notices = (m: Mesin) =>
  m
    .rows<{ kind: string; detail_json: string }>(
      "SELECT kind, detail_json FROM founder_notices ORDER BY created_at",
    )
    .map((n) => ({
      kind: n.kind,
      ...(JSON.parse(n.detail_json) as { reason: string; card_url: string }),
    }));

describe("a synthetic gold recipe order through cron", () => {
  it("runs from the test entry to review, one recipe call per cron run, and calls no other recipe's report writer", async () => {
    m = bukaMesin(mocks);
    const id = await m.pesanEmas({ answers: { services: ["Behel"] } });
    const s = m.runner();
    const o = await m.jalan(s.d, id);

    // It ends where a fakta order ends: waiting for the founder's review.
    expect(o.state).toBe("reporting");
    expect(o.release_status).toBe("awaiting");
    expect(o.release_reason).toBe("report_done");
    expect(o.failure_code).toBeNull();

    // The recipe's own calls, each once, in order; no other report writer
    // (fakta `f-l…`, E5 `r-l…`, the rules pipeline) was ever called.
    expect(s.resep()).toEqual(PANGGILAN_RESEP);
    expect(s.penulisLain()).toEqual([]);
    // The other model calls are the data steps' and the name classifier's.
    expect([
      ...new Set(s.purposes().filter((p) => !p.startsWith("resep-"))),
    ]).toEqual(["brands", "recipe-parse", "name-forms"]);
    // The investigator and the editor through the analyst client, the
    // writer through the chat client.
    for (const c of s.calls.filter((c) => c.purpose?.startsWith("resep-")))
      expect(c.client).toBe(
        /^resep-naskah-/.test(c.purpose!) ? "chat" : "analyst",
      );

    // One recipe call per cron run, and nothing else in that run.
    const perRun = new Map<number, string[]>();
    for (const c of s.calls)
      if (c.purpose?.startsWith("resep-"))
        perRun.set(c.putaran, [...(perRun.get(c.putaran) ?? []), c.purpose]);
    expect([...perRun.values()].every((p) => p.length === 1)).toBe(true);
    expect(perRun.size).toBe(PANGGILAN_RESEP.length);
    for (const run of perRun.keys())
      expect(s.calls.filter((c) => c.putaran === run)).toHaveLength(1);

    // Before the first recipe step: the fakta case steps, in order.
    const at = (kind: string) =>
      m.rows<{ rowid: number }>(
        "SELECT MIN(rowid) AS rowid FROM clinic_records WHERE order_id = ? AND kind = ?",
        id,
        kind,
      )[0].rowid;
    const urutan = [
      "e-build",
      "recipe-evidence",
      "case-frozen",
      "report-budget",
      "name-forms",
      "fact-book",
      "e-gerbang",
      "e-bahan",
      "e-coba",
      "e-hasil",
      "e-laporan",
    ].map(at);
    expect(urutan.every((x) => typeof x === "number")).toBe(true);
    expect([...urutan].sort((a, b) => a - b)).toEqual(urutan);
    // The budget gate used the gold recipe's own need (no hold: synthetic).
    expect(m.record(id, "report-budget")).toEqual({
      needUsd: emasReportNeedUsd(),
      roomUsd: null,
    });
    expect(emasReportNeedUsd()).toBe(7.668);
    // And once more right before the first recipe call, for this build.
    // PR 6b-3: with the need estimated from the order's own material.
    expect(m.record(id, "e-gerbang", BUILD_A)).toMatchObject({
      build: BUILD_A,
      dariBahan: true,
      roomUsd: null,
    });
    expect(
      m.rows(
        "SELECT item FROM clinic_records WHERE order_id = ? AND kind = 'e-gerbang'",
        id,
      ),
    ).toEqual([{ item: BUILD_A }]);

    // What it saved: its own records, and no other report writer's.
    const k = kinds(m, id);
    expect(k).toEqual(
      expect.arrayContaining([
        "e-build",
        "e-bahan",
        "e-coba",
        "e-hasil",
        "e-isi",
        "e-lampiran",
        "e-cek",
        "e-laporan",
      ]),
    );
    expect(k.filter((x) => /^(f-|r-l|report$|report-pdf$)/.test(x))).toEqual(
      [],
    );
    expect(
      m.rows(
        "SELECT COUNT(*) AS n FROM clinic_records WHERE order_id = ? AND kind = 'e-coba'",
        id,
      ),
    ).toEqual([{ n: PANGGILAN_RESEP.length }]);
    expect(m.record<{ status: string }>(id, "e-laporan")?.status).toBe(
      "SIAP DIBACA",
    );
    expect(m.record(id, "e-build")).toEqual({ build: BUILD_A });

    // Nothing reached the customer; the founder was told once.
    await m.tidakTerkirim(id);
    expect(notices(m)).toEqual([
      {
        kind: "clinic_report_review",
        reason: "report_done",
        order_number: await m.nomor(id),
        card_url: expect.stringContaining("/uji/klinik/tinjau/"),
        route: expect.any(String),
      },
    ]);

    // The card: the gold recipe's, ready for review, and not sendable.
    const view = (await m.kartu(id))!;
    expect(view.card).toMatchObject({
      recipe: "emas",
      reason: "report_done",
      releaseStatus: "awaiting",
      canSend: false,
      released: false,
      version: null,
      emas: {
        tunggu: null,
        laporan: { status: "SIAP DIBACA" },
      },
    });
    expect(view.card.emas!.laporan!.judul).toContain("Nirmala Dental");
    await m.tidakTerkirim(id);
  });

  it("existing fakta and E5 orders follow exactly their old paths", async () => {
    // The model calls each makes, in order, as captured on main 29c86c0
    // (the commit before this PR) with the same stand-ins.
    m = bukaMesin(mocks);
    vi.stubEnv("NUAVE_RESEP_EMAS", "");
    const fakta = await m.pesan({ recipe: "fakta" });
    const faktaId = ((await fakta.json()) as { order_id: string }).order_id;
    const sf = m.runner({ fakta: true });
    const of = await m.jalan(sf.d, faktaId);
    expect(of.release_reason).toBe("report_done");
    expect(sf.urutan()).toHaveLength(187);
    expect(sha(sf.urutan())).toBe(
      "e817ce8c04622dfeec40515ede00b54580c5a857ac56aaa8643ad77cbe0c2383",
    );
    expect(sf.resep()).toEqual([]);
    expect(kinds(m, faktaId).filter((k) => k.startsWith("e-"))).toEqual([]);
    // Its budget gate is the fakta one.
    expect(
      m.record<{ needUsd: number }>(faktaId, "report-budget")?.needUsd,
    ).toBe(9.3);

    // The fakta order waits; the runner now only has the E5 order.
    const e5Id = await existingE5Order(m.db, { email: EMAIL, now: m.now() });
    const se = m.runner({ fakta: true });
    const oe = await m.jalan(se.d, e5Id);
    expect(oe.state).toBe("delivered");
    expect(se.urutan()).toHaveLength(190);
    expect(sha(se.urutan())).toBe(
      "845808b7d67837c26bfe1b9a310ae1e7386223786f80fd468728e91549414f0e",
    );
    expect(se.resep()).toEqual([]);
    expect(kinds(m, e5Id).filter((k) => k.startsWith("e-"))).toEqual([]);
    expect(parseClinicIntake(oe.intake_json)?.recipe).toBe("e5");
  });

  it("the report steps of other recipes refuse a gold recipe order before any call", async () => {
    m = bukaMesin(mocks);
    const id = await m.pesanEmas();
    const o = (await m.order(id))!;
    const never = new Proxy(
      {},
      {
        get: () => () => {
          throw new Error("no client may be called");
        },
      },
    ) as ClinicProviders;
    const before = m.jejak();
    expect(
      await clinicReportStep(
        {
          db: m.db,
          now: m.now,
          providers: never,
          // Even with the fakta model steps offered.
          faktaModels: never as never,
        },
        id,
        parseClinicIntake(o.intake_json)!,
        m.now(),
      ),
    ).toEqual({ kind: "failed", code: EMAS_SALAH_JALUR });
    expect(m.jejak()).toEqual(before);
  });

  it("a runner of another mode never touches the order: its clients are never asked", async () => {
    m = bukaMesin(mocks);
    const id = await m.pesanEmas();
    const live = m.runner({ mode: "live" });
    await runOrders(live.d);
    await runOrders(live.d);
    expect(live.calls).toEqual([]);
    expect(kinds(m, id)).toEqual(["e-build"]);
  });
});

describe("the build pin, before paid data work and before the report steps", () => {
  it("no build id: the order waits before any data call", async () => {
    m = bukaMesin(mocks);
    const id = await m.pesanEmas();
    const s = m.runner({ build: null });
    const o = await m.sekali(s.d, id);
    expect(o.state).toBe("running");
    expect(o.release_reason).toBe("emas_tanpa_build");
    expect(s.calls).toEqual([]);
    const view = (await m.kartu(id))!;
    expect(view.card.emas!.tunggu).toMatchObject({
      code: "emas_tanpa_build",
      build: null,
    });
    // In the founder's words: "versi mesin" and "langkah berbayar".
    expect(view.card.emas!.tunggu!.alasan).toBe(
      "Mesin yang berjalan tidak punya nomor versi. Resep emas tidak menjalankan langkah berbayar tanpa versi mesin yang tercatat.",
    );
    await m.tidakTerkirim(id);
  });

  it("another build: the order waits before any data call, and mid-way before the next one", async () => {
    m = bukaMesin(mocks);
    // From the first step.
    const first = await m.pesanEmas();
    const b = m.runner({ build: BUILD_B });
    const o1 = await m.sekali(b.d, first);
    expect(o1.release_reason).toBe("emas_build_beda");
    expect(b.calls).toEqual([]);
    expect(
      m.rows("SELECT body FROM clinic_records WHERE kind = 'e-tunggu'"),
    ).toHaveLength(1);
    expect((await m.kartu(first))!.card.emas!.tunggu).toMatchObject({
      code: "emas_build_beda",
      // The full ids for the approval; the note names them short.
      build: { asal: BUILD_A, berjalan: BUILD_B },
      alasan:
        "Pesanan ini diterima di versi mesin aaaaaaa, tetapi mesin sekarang berjalan di versi bbbbbbb. Pesanan hanya berlanjut di versi asalnya, atau di versi baru yang Anda setujui.",
    });

    // Mid-way through the data steps of another order.
    const second = await m.pesanEmas({
      email: EMAIL,
      website: "https://nirmala.test/",
    });
    const a = m.runner();
    for (let i = 0; i < 4; i++) await m.sekali(a.d, second);
    expect((await m.order(second))!.release_status ?? null).toBeNull();
    expect(a.calls.length).toBeGreaterThan(0);
    const b2 = m.runner({ build: BUILD_B });
    const o2 = await m.sekali(b2.d, second);
    expect(o2.state).toBe("running");
    expect(o2.release_reason).toBe("emas_build_beda");
    expect(b2.calls).toEqual([]);
    await m.tidakTerkirim(second);
  });

  it("an approval names the waiting order and the build shown; a stale or repeated click approves nothing; under the approved build every call is made again", async () => {
    m = bukaMesin(mocks);
    const id = await m.pesanEmas();
    // Under build A until two recipe calls are answered.
    const a = m.runner();
    await m.jalan(
      a.d,
      id,
      () =>
        m.rows(
          "SELECT 1 FROM clinic_records WHERE order_id = ? AND kind = 'e-hasil'",
          id,
        ).length >= 2,
    );
    expect(a.resep()).toEqual(PANGGILAN_RESEP.slice(0, 2));

    // A deploy: build B runs. The order waits before its next call.
    vi.stubEnv("NUAVE_BUILD_ID", BUILD_B);
    const b = m.runner({ build: BUILD_B });
    const waiting = await m.sekali(b.d, id);
    expect(waiting.release_reason).toBe("emas_build_beda");
    expect(b.calls).toEqual([]);
    const shown = (await m.kartu(id))!.card;
    expect(shown.emas!.tunggu!.build).toEqual({
      asal: BUILD_A,
      berjalan: BUILD_B,
    });
    const approvals = () =>
      m.rows<{ item: string }>(
        "SELECT item FROM clinic_records WHERE order_id = ? AND kind = 'e-build-setuju'",
        id,
      );
    const stillWaiting = async () => {
      const o = (await m.order(id))!;
      expect(o.release_status).toBe("awaiting");
      expect(o.release_reason).toBe("emas_build_beda");
      expect(o.release_since).toBe(shown.since);
      expect(approvals()).toEqual([]);
    };

    // Refused: a build that is not the one shown.
    for (const build of [BUILD_C, BUILD_A, "", undefined, 7])
      expect(
        (await m.kartu(id, "setujui_build", { build, since: shown.since }))!
          .result,
      ).toBe("build_changed");
    await stillWaiting();
    // Refused: another entry into the queue, or none named.
    for (const since of ["2026-12-01T00:00:00.000Z", "", undefined])
      expect(
        (await m.kartu(id, "setujui_build", { build: BUILD_B, since }))!.result,
      ).toBe("not_waiting");
    await stillWaiting();
    // Refused: the build shown is no longer the one that runs.
    vi.stubEnv("NUAVE_BUILD_ID", BUILD_C);
    expect(
      (await m.kartu(id, "setujui_build", {
        build: BUILD_B,
        since: shown.since,
      }))!.result,
    ).toBe("build_changed");
    // Refused: the build that runs now, which this wait never showed.
    expect(
      (await m.kartu(id, "setujui_build", {
        build: BUILD_C,
        since: shown.since,
      }))!.result,
    ).toBe("build_changed");
    vi.stubEnv("NUAVE_BUILD_ID", "");
    expect(
      (await m.kartu(id, "setujui_build", {
        build: BUILD_B,
        since: shown.since,
      }))!.result,
    ).toBe("build_changed");
    await stillWaiting();
    // Lanjutkan without an approval: the order waits again, with no call.
    vi.stubEnv("NUAVE_BUILD_ID", BUILD_B);
    expect((await m.kartu(id, "lanjutkan"))!.result).toBe("resumed");
    const again = await m.sekali(b.d, id);
    expect(again.release_reason).toBe("emas_build_beda");
    expect(b.calls).toEqual([]);
    const shown2 = (await m.kartu(id))!.card;
    expect(shown2.since).not.toBe(shown.since);
    // The click of the first card is stale now.
    expect(
      (await m.kartu(id, "setujui_build", {
        build: BUILD_B,
        since: shown.since,
      }))!.result,
    ).toBe("not_waiting");
    expect(approvals()).toEqual([]);

    // Approved: the order named, in this wait, and the build shown.
    const ok = (await m.kartu(id, "setujui_build", {
      build: BUILD_B,
      since: shown2.since,
    }))!;
    expect(ok.result).toBe("build_approved");
    expect(ok.card.releaseStatus).toBeNull();
    expect(approvals()).toEqual([{ item: BUILD_B }]);
    // A second click: nothing more.
    expect(
      (await m.kartu(id, "setujui_build", {
        build: BUILD_B,
        since: shown2.since,
      }))!.result,
    ).toBe("not_waiting");
    expect(approvals()).toEqual([{ item: BUILD_B }]);

    // Under build B every call is made again, from the plan.
    const done = await m.jalan(b.d, id);
    expect(done.release_reason).toBe("report_done");
    expect(b.resep()).toEqual(PANGGILAN_RESEP);
    // The budget gate was asked again for build B, before its first call
    // (the cap tests show it refusing, `batas.test.ts`).
    expect(
      m
        .rows<{ item: string; rowid: number }>(
          "SELECT item, rowid FROM clinic_records WHERE order_id = ? AND kind = 'e-gerbang' ORDER BY rowid",
          id,
        )
        .map((r) => r.item),
    ).toEqual([BUILD_A, BUILD_B]);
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
    expect(
      m
        .rows<{ item: string; build: string }>(
          "SELECT item, json_extract(body, '$.build') AS build FROM clinic_records WHERE order_id = ? AND kind = 'e-coba' AND item LIKE 'rencana#%' ORDER BY item",
          id,
        )
        .map((r) => `${r.item} ${r.build === BUILD_A ? "A" : "B"}`),
    ).toEqual(["rencana#1 A", "rencana#2 B"]);

    // A later deploy: the approval of B says nothing about C, and the old
    // clicks approve nothing.
    await m.kartu(id, "lanjutkan");
    vi.stubEnv("NUAVE_BUILD_ID", BUILD_C);
    const c = m.runner({ build: BUILD_C });
    const waitC = await m.sekali(c.d, id);
    // The report is assembled: a finished report is never made again, on
    // any build.
    expect(waitC.release_reason).toBe("report_done");
    expect(c.calls).toEqual([]);
    for (const since of [shown.since, shown2.since, waitC.release_since])
      expect(
        (await m.kartu(id, "setujui_build", { build: BUILD_B, since }))!.result,
      ).toBe("not_waiting");
    expect(approvals()).toEqual([{ item: BUILD_B }]);
    await m.tidakTerkirim(id);
  });

  it("a click replayed at a later wait on a third build approves nothing", async () => {
    m = bukaMesin(mocks);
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
    // Build B: wait, approve, one more call under B.
    vi.stubEnv("NUAVE_BUILD_ID", BUILD_B);
    const b = m.runner({ build: BUILD_B });
    await m.sekali(b.d, id);
    const shownB = (await m.kartu(id))!.card;
    expect(
      (await m.kartu(id, "setujui_build", {
        build: BUILD_B,
        since: shownB.since,
      }))!.result,
    ).toBe("build_approved");
    await m.sekali(b.d, id);
    await m.sekali(b.d, id);
    expect(b.resep()).toEqual(["resep-rencana"]);
    // Build C: wait again. The click that approved B is replayed.
    vi.stubEnv("NUAVE_BUILD_ID", BUILD_C);
    const c = m.runner({ build: BUILD_C });
    const waitC = await m.sekali(c.d, id);
    expect(waitC.release_reason).toBe("emas_build_beda");
    const shownC = (await m.kartu(id))!.card;
    expect(shownC.emas!.tunggu!.build).toEqual({
      asal: BUILD_A,
      berjalan: BUILD_C,
    });
    expect(
      (await m.kartu(id, "setujui_build", {
        build: BUILD_B,
        since: shownB.since,
      }))!.result,
    ).toBe("not_waiting");
    // Even with the new wait named, B is not what this wait is about.
    expect(
      (await m.kartu(id, "setujui_build", {
        build: BUILD_B,
        since: shownC.since,
      }))!.result,
    ).toBe("build_changed");
    expect((await m.order(id))!.release_reason).toBe("emas_build_beda");
    expect(c.calls).toEqual([]);
    expect(
      m.rows(
        "SELECT item FROM clinic_records WHERE order_id = ? AND kind = 'e-build-setuju'",
        id,
      ),
    ).toEqual([{ item: BUILD_B }]);
  });

  it("a fakta order has no build to approve", async () => {
    m = bukaMesin(mocks);
    vi.stubEnv("NUAVE_RESEP_EMAS", "");
    const r = await m.pesan({ recipe: "fakta" });
    const id = ((await r.json()) as { order_id: string }).order_id;
    const s = m.runner({ fakta: true });
    const o = await m.jalan(s.d, id);
    expect(o.release_status).toBe("awaiting");
    const view = (await m.kartu(id))!;
    expect(view.card.recipe).toBe("fakta");
    expect(view.card.emas).toBeNull();
    expect(
      (await m.kartu(id, "setujui_build", {
        build: BUILD_A,
        since: view.card.since,
      }))!.result,
    ).toBe("not_waiting");
  });
});

describe("every wait reaches the founder's queue with its code and the saved reason", () => {
  const gagal = new Error("penyedia tidak menjawab");
  const kasus: Array<{
    nama: string;
    code: string;
    /** The saved reason (`e-tunggu`) holds this; null: the runner placed
     * the hold itself, and no reason text is saved. */
    alasan: string | null;
    runner?: Parameters<Mesin["runner"]>[0];
    /** Something done to the order once it is reporting. */
    sesudahData?: (m: Mesin, id: string) => void;
  }> = [
    {
      nama: "a call fails twice (one automatic retry, then the wait)",
      code: "emas_gagal_teknis",
      alasan: "temuan-1: gangguan teknis 2 kali",
      runner: {
        jawab: (p) => (p === "resep-temuan-1" ? { lempar: gagal } : undefined),
      },
    },
    {
      nama: "a cut answer twice",
      code: "emas_gagal_teknis",
      alasan: "rencana: gangguan teknis (jawaban terpotong",
      runner: {
        jawab: (p) => (p === "resep-rencana" ? { cut: true } : undefined),
      },
    },
    {
      nama: "READY holds the report",
      code: "report_held",
      alasan: "bagian 7 tidak ada",
      runner: {
        jawab: (p) =>
          p === "resep-naskah-5"
            ? {
                text: "## 6. Bagaimana meningkatkan posisi klinik Anda di mata AI\n\n### Hal 1. Satu\n\nIsi satu.\n\n### Hal 2. Dua\n\nIsi dua.\n\n### Hal 3. Tiga\n\nIsi tiga.",
              }
            : undefined,
      },
    },
    {
      nama: "the frozen case changed",
      code: "case_changed",
      alasan:
        "Data pesanan berubah sesudah dibekukan (questions), jadi laporan tidak disusun.",
      sesudahData: (m, id) => {
        m.rows(
          "UPDATE clinic_records SET body = replace(body, 'Nirmala', 'Nirmalo') WHERE order_id = ? AND kind = 'questions'",
          id,
        );
      },
    },
    {
      nama: "an attempt on record with no outcome",
      code: "emas_tak_pasti",
      alasan:
        "Langkah rencana (percobaan 1) tercatat tanpa hasil. Prosesnya berhenti, mungkin sesudah permintaannya terkirim. Biayanya dihitung penuh, dan langkah itu tidak dijalankan lagi sampai Anda menekan Lanjutkan.",
      sesudahData: (m, id) => {
        // A worker that died after its attempt was written.
        m.rows(
          `INSERT INTO clinic_records (order_id, kind, item, body, cost_usd, ms, created_at)
           VALUES (?, 'e-coba', 'rencana#1', ?, 0, 0, ?)`,
          id,
          JSON.stringify({
            langkah: "rencana",
            peran: "penyelidik",
            nomor: 1,
            build: BUILD_A,
            kunci: "k",
            sidik: "s",
            sidikTeks: { system: null, cached: null, user: "u" },
            masuk: 1,
            tembolok: true,
            setelan: {},
            terburukUsd: 1,
            reservasi: null,
          }),
          m.now().toISOString(),
        );
      },
    },
    {
      nama: "the name classifier fails twice",
      code: "name_forms_failed",
      alasan: null,
      runner: {
        classifyNames: async () => {
          throw gagal;
        },
      },
    },
    {
      nama: "a data step keeps throwing",
      code: "clinic_step_failed",
      alasan: null,
      runner: {
        jawab: (p) => (p === "brands" ? { lempar: gagal } : undefined),
      },
    },
  ];

  it.each(kasus)("$nama: $code", async (k) => {
    m = bukaMesin(mocks);
    const id = await m.pesanEmas();
    const s = m.runner(k.runner);
    let done = false;
    const o = await m.jalan(s.d, id, async () => {
      if (
        !done &&
        k.sesudahData &&
        (await m.order(id))!.state === "reporting"
      ) {
        k.sesudahData(m, id);
        done = true;
      }
      return false;
    });
    // It waits: never failed, never sent.
    expect(o.release_status).toBe("awaiting");
    expect(o.release_reason).toBe(k.code);
    expect(["running", "reporting"]).toContain(o.state);
    expect(o.failure_code).toBeNull();
    await m.tidakTerkirim(id);
    // The founder's notice names the code.
    expect(notices(m).at(-1)).toMatchObject({
      kind: "clinic_order_awaiting",
      reason: k.code,
    });
    // The card shows the code and the reason the step saved.
    const view = (await m.kartu(id))!;
    expect(view.card).toMatchObject({ recipe: "emas", reason: k.code });
    if (k.alasan === null) expect(view.card.emas!.tunggu).toBeNull();
    else {
      expect(view.card.emas!.tunggu).toMatchObject({ code: k.code });
      expect(view.card.emas!.tunggu!.alasan).toContain(k.alasan);
    }
    // No other report writer was called on the way.
    expect(s.penulisLain()).toEqual([]);
    // The saved note is the founder's to read: it speaks to "Anda", never
    // of "Yasir", and has no "build" and no "panggilan" in it.
    for (const t of m.rows<{ body: string }>(
      "SELECT body FROM clinic_records WHERE order_id = ? AND kind = 'e-tunggu'",
      id,
    )) {
      const { alasan } = JSON.parse(t.body) as { alasan: string };
      expect(alasan).not.toMatch(/Yasir|build|commit|panggilan|plafon|D1/i);
    }
  });
});

// Astra on #292: the founder's rule is one automatic technical retry, then
// Lanjutkan, and the budget gate counts the classifier twice.
describe("the name classifier of a gold recipe order: two tries, then one per Lanjutkan", () => {
  const gagal = { lempar: new Error("penyedia tidak menjawab") };
  const cobaan = (s: ReturnType<Mesin["runner"]>) =>
    s.purposes().filter((p) => p === "name-forms").length;
  const catatan = (m: Mesin, id: string) =>
    m.rows(
      "SELECT 1 FROM clinic_records WHERE order_id = ? AND kind = 'name-forms-try'",
      id,
    ).length;

  it.each(["synthetic", "live"] as const)(
    "%s: two technical failures, then no call on any later cron run until Lanjutkan; then exactly one more",
    async (mode) => {
      m = bukaMesin(mocks, mode);
      const id = await m.pesanEmas();
      let pulih = false;
      const s = m.runner({
        jawab: (p) => (p === "name-forms" && !pulih ? gagal : undefined),
      });
      // Up to the first try.
      await m.jalan(s.d, id, () => cobaan(s) >= 1);
      expect(cobaan(s)).toBe(1);
      expect((await m.order(id))!.release_status ?? null).toBeNull();
      // The one automatic retry.
      await m.sekali(s.d, id);
      expect(cobaan(s)).toBe(2);
      expect(catatan(m, id)).toBe(2);
      // The next cron run makes no call: the order waits.
      const total = s.calls.length;
      const waiting = await m.sekali(s.d, id);
      expect(s.calls).toHaveLength(total);
      expect(waiting.state).toBe("running");
      expect(waiting.release_status).toBe("awaiting");
      expect(waiting.release_reason).toBe("name_forms_failed");
      expect(waiting.failure_code).toBeNull();
      // And none on any later cron run, however many.
      for (let i = 0; i < 6; i++) {
        await runOrders(s.d);
        m.majukan(61_000);
      }
      expect(s.calls).toHaveLength(total);
      expect(cobaan(s)).toBe(2);
      await m.tidakTerkirim(id);

      // Lanjutkan: exactly one more try, then the wait again.
      for (const jumlah of [3, 4]) {
        expect((await m.kartu(id, "lanjutkan"))!.result).toBe("resumed");
        const again = await m.jalan(s.d, id);
        expect(cobaan(s)).toBe(jumlah);
        expect(catatan(m, id)).toBe(jumlah);
        expect(again.release_reason).toBe("name_forms_failed");
        const n = s.calls.length;
        for (let i = 0; i < 3; i++) {
          await runOrders(s.d);
          m.majukan(61_000);
        }
        expect(s.calls).toHaveLength(n);
      }
      // The card says what is true after a Lanjutkan too, and what the
      // next one will do.
      expect((await m.kartu(id))!.card).toMatchObject({
        recipe: "emas",
        reason: "name_forms_failed",
      });

      // A Lanjutkan whose one try answers: the order goes on.
      pulih = true;
      expect((await m.kartu(id, "lanjutkan"))!.result).toBe("resumed");
      const done = await m.jalan(s.d, id);
      expect(cobaan(s)).toBe(5);
      expect(done.release_reason).toBe("report_done");
      await m.tidakTerkirim(id);
    },
  );

  it("a Lanjutkan before the two tries are used adds none", async () => {
    m = bukaMesin(mocks);
    const id = await m.pesanEmas();
    const s = m.runner({
      jawab: (p) => (p === "name-forms" ? gagal : undefined),
    });
    await m.jalan(s.d, id, () => cobaan(s) >= 1);
    expect(cobaan(s)).toBe(1);
    // The order waits for something else (another build), and the founder
    // presses Lanjutkan.
    const b = m.runner({ build: BUILD_B });
    expect((await m.sekali(b.d, id)).release_reason).toBe("emas_build_beda");
    expect((await m.kartu(id, "lanjutkan"))!.result).toBe("resumed");
    // Back on its own build: the second try, and no third.
    const o = await m.jalan(s.d, id);
    expect(cobaan(s)).toBe(2);
    expect(o.release_reason).toBe("name_forms_failed");
  });

  it("a fakta order keeps three tries, and three more after Lanjutkan", async () => {
    m = bukaMesin(mocks);
    vi.stubEnv("NUAVE_RESEP_EMAS", "");
    const r = await m.pesan({ recipe: "fakta" });
    const id = ((await r.json()) as { order_id: string }).order_id;
    const s = m.runner({
      fakta: true,
      jawab: (p) => (p === "name-forms" ? gagal : undefined),
    });
    const o = await m.jalan(s.d, id);
    expect(o.release_reason).toBe("name_forms_failed");
    expect(cobaan(s)).toBe(3);
    expect((await m.kartu(id, "lanjutkan"))!.result).toBe("resumed");
    const again = await m.jalan(s.d, id);
    expect(again.release_reason).toBe("name_forms_failed");
    expect(cobaan(s)).toBe(6);
  });
});

// Review 292-N5.
describe("the build cron gives the runner", () => {
  it("a live runner gets the commit in the bundle or nothing, never the stand-in, in either environment", () => {
    m = bukaMesin(mocks);
    vi.stubEnv("NUAVE_BUILD_ID", "");
    for (const environment of ["production", "preview"] as const)
      expect(cronClinic("live", environment).clinic!.emasBuild).toBeNull();
    // The stand-in: a synthetic runner outside production only. Cron's
    // default environment is production.
    expect(cronClinic("synthetic", "preview").clinic!.emasBuild).toBe(
      BUILD_SINTETIS_LOKAL,
    );
    expect(cronClinic("synthetic", "production").clinic!.emasBuild).toBeNull();
    expect(cronClinic("synthetic").clinic!.emasBuild).toBeNull();
    expect(cronClinic("live").clinic!.emasBuild).toBeNull();
    // A real commit goes to every runner.
    vi.stubEnv("NUAVE_BUILD_ID", BUILD_A);
    for (const mode of ["live", "synthetic"] as const)
      for (const environment of ["production", "preview"] as const)
        expect(cronClinic(mode, environment).clinic!.emasBuild).toBe(BUILD_A);
  });
});

describe("Lanjutkan on a waiting gold recipe order", () => {
  it("gives the call it waited on one more try, and the run goes on to review", async () => {
    m = bukaMesin(mocks);
    const id = await m.pesanEmas();
    const s = m.runner({
      // Fails twice, then answers.
      jawab: (p, ke) =>
        p === "resep-temuan-1" && ke <= 2
          ? { lempar: new Error("gangguan") }
          : undefined,
    });
    const waiting = await m.jalan(s.d, id);
    expect(waiting.release_reason).toBe("emas_gagal_teknis");
    expect(s.resep()).toEqual([
      "resep-rencana",
      "resep-temuan-1",
      "resep-temuan-1",
    ]);
    // While it waits nothing runs.
    await runOrders(s.d);
    await runOrders(s.d);
    expect(s.resep()).toHaveLength(3);

    const lanjut = (await m.kartu(id, "lanjutkan"))!;
    expect(lanjut.result).toBe("resumed");
    const done = await m.jalan(s.d, id);
    expect(done.release_reason).toBe("report_done");
    // One more try of that call, then each later call once.
    expect(s.resep()).toEqual([
      "resep-rencana",
      "resep-temuan-1",
      "resep-temuan-1",
      "resep-temuan-1",
      ...PANGGILAN_RESEP.slice(2),
    ]);
    // Lanjutkan never touched the hold (synthetic: there is none).
    expect((await m.order(id))!.release_extra_usd ?? 0).toBe(0);
    await m.tidakTerkirim(id);
  });

  it("one more failure after Lanjutkan: the order waits again after exactly one send", async () => {
    m = bukaMesin(mocks);
    const id = await m.pesanEmas();
    const s = m.runner({
      jawab: (p) =>
        p === "resep-rencana" ? { lempar: new Error("gangguan") } : undefined,
    });
    await m.jalan(s.d, id);
    expect(s.resep()).toHaveLength(2);
    expect((await m.kartu(id, "lanjutkan"))!.result).toBe("resumed");
    const again = await m.jalan(s.d, id);
    expect(again.release_reason).toBe("emas_gagal_teknis");
    expect(s.resep()).toHaveLength(3);
  });

  it("a finished report stays finished: Lanjutkan brings it back to review with no call", async () => {
    m = bukaMesin(mocks);
    const id = await m.pesanEmas();
    const s = m.runner();
    await m.jalan(s.d, id);
    const calls = s.calls.length;
    expect((await m.kartu(id, "lanjutkan"))!.result).toBe("resumed");
    const o = await m.jalan(s.d, id);
    expect(o.release_reason).toBe("report_done");
    expect(s.calls).toHaveLength(calls);
    await m.tidakTerkirim(id);
  });
});
