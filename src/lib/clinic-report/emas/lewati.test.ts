// @vitest-environment node
/**
 * Gold recipe port, PR 6b-3 (the founder's decision of 12 December 2026:
 * the cap stays USD 10, nothing raises it, nothing may cost more): an
 * extra step (the sheet's correction, an editor half) whose next try does
 * not fit under the cap is skipped, never a dead end. The skip is recorded
 * once (`e-lewati`), the tries already made keep their charges, the call
 * is never opened again, and the report says so on the founder's card. A
 * required call still waits at the cap.
 *
 * The synthetic order ("Melati Dental", no real clinic) in a local SQLite
 * D1, with fake clients. No model is called and nothing is paid.
 */
import { afterEach, describe, expect, it } from "vitest";

import { SPEND_UNITS_PER_USD, usdToUnits } from "../../spending/spend-ledger";
import { queueForFounder, resumeFromQueue } from "../release";
import { jawabanTiruan } from "./jawaban-tiruan.test-helper";
import { kartuEmas } from "./kartu";
import {
  INTAKE_SINTETIS,
  MULAI_SINTETIS,
  ORDER_SINTETIS,
} from "./kasus-sintetis.test-helper";
import { BUILD_A, BUILD_B, dunia, type Dunia } from "./langkah.test-helper";
import {
  itemLewati,
  JENIS_EMAS,
  setujuiBuild,
  type BodyCoba,
  type BodyLewati,
} from "./percobaan";

const J = jawabanTiruan({ intake: INTAKE_SINTETIS });

let w: Dunia;
afterEach(() => w?.tutup());

/** What the order's data steps cost, as one settled ledger row. */
const dataUsd = (w: Dunia, usd: number) =>
  w.db
    .prepare(
      `INSERT INTO provider_spend (id, day, status, provider, stage, reserved_units,
         held_units, created_at, kind, order_id, test)
       VALUES ('data', '2026-12-01', 'settled', 'dataforseo', 'observation', ?1, ?1, ?2,
               'order_call', ?3, 1)`,
    )
    .bind(usdToUnits(usd), MULAI_SINTETIS, ORDER_SINTETIS)
    .run();

const ledger = (w: Dunia) =>
  w.rows<{ id: string; status: string; held_units: number }>(
    "SELECT id, status, held_units FROM provider_spend WHERE kind = 'order_call' ORDER BY created_at, id",
  );
const terpakai = (w: Dunia) =>
  ledger(w).reduce((s, r) => s + r.held_units, 0) / SPEND_UNITS_PER_USD;
const lewati = (w: Dunia) =>
  w
    .rows<{ item: string; body: string }>(
      "SELECT item, body FROM clinic_records WHERE kind = 'e-lewati' ORDER BY rowid",
    )
    .map((r) => ({ item: r.item, ...(JSON.parse(r.body) as BodyLewati) }));
const dikirim = (w: Dunia, langkah: string) =>
  w.dikirim.filter((d) => d.langkah === langkah).length;
const tungguKode = (w: Dunia) =>
  w
    .rows<{ body: string }>(
      "SELECT body FROM clinic_records WHERE kind = 'e-tunggu' ORDER BY item",
    )
    .map((r) => (JSON.parse(r.body) as { code: string }).code);

type Ringkasan = {
  status: string;
  koreksiJalan: boolean | null;
  penyunting: string;
  peringatan: string[];
  tandaLembar: number | null;
  dilewatiBiaya: Array<{
    langkah: string;
    nomor: number;
    terburukUsd: number;
    terpakaiUsd: number;
  }>;
};
const ringkasan = (w: Dunia) => w.record<Ringkasan>(JENIS_EMAS.laporan)!;

/**
 * A clean run of the same order, to read what the engine reserves: each
 * call's ceiling, and what the calls before a step were billed (the fake
 * clients bill USD 0.05 for the investigator and the editor, 0.01 for the
 * writer).
 */
async function ukur() {
  const u = dunia();
  try {
    await u.siapkan();
    u.jawab = (l) => ({ text: J[l] });
    expect((await u.jalankan()).at(-1)?.kind).toBe("report_done");
    const coba = u
      .rows<{ body: string }>(
        "SELECT body FROM clinic_records WHERE kind = 'e-coba' ORDER BY rowid",
      )
      .map((r) => JSON.parse(r.body) as BodyCoba);
    const urut = coba.map((c) => c.langkah);
    const tagihan = (l: string) => (l.startsWith("naskah-") ? 0.01 : 0.05);
    return {
      urut,
      plafon: (l: string) => coba.find((c) => c.langkah === l)!.terburukUsd,
      /** What the calls before `l` were billed in a clean run. */
      sebelum: (l: string) =>
        urut.slice(0, urut.indexOf(l)).reduce((s, x) => s + tagihan(x), 0),
    };
  } finally {
    u.tutup();
  }
}

describe("an extra step whose next try does not fit under the cap", () => {
  it("the sheet's correction: its first try failed with no bill and its retry does not fit, so it is skipped and the run goes on; the editor then does not fit either and is skipped unsent; the report is assembled and says so", async () => {
    const u = await ukur();
    expect(u.urut).toContain("koreksi-lembar");
    const ck = u.plafon("koreksi-lembar");
    w = dunia();
    await w.siapkan();
    // The data steps cost so much that the correction's first try just
    // fits (USD 9.50 held with its ceiling), and a second one cannot.
    const d = 9.5 - ck - u.sebelum("koreksi-lembar");
    expect(d).toBeGreaterThan(0);
    await dataUsd(w, d);
    w.jawab = (l, ke) =>
      l === "koreksi-lembar" && ke === 1
        ? { lempar: new Error("529 overloaded") }
        : { text: J[l] };
    const steps = await w.jalankan();
    expect(steps.at(-1)?.kind).toBe("report_done");
    // Never a wait: no step of the run made the order wait.
    expect(steps.filter((s) => s.kind === "failed")).toEqual([]);
    expect(tungguKode(w)).toEqual([]);

    // The correction was sent once; its retry was never written, reserved
    // or sent. The editor was never sent at all.
    expect(dikirim(w, "koreksi-lembar")).toBe(1);
    expect(dikirim(w, "sunting-1")).toBe(0);
    expect(dikirim(w, "sunting-2")).toBe(0);
    expect(
      w.rows(
        "SELECT item FROM clinic_records WHERE kind = 'e-coba' AND (item LIKE 'koreksi-lembar#%' OR item LIKE 'sunting-%')",
      ),
    ).toEqual([{ item: "koreksi-lembar#1" }]);
    // The first try keeps its charge: its whole ceiling, still held.
    const baris = ledger(w).find(
      (r) => r.id === `e:${ORDER_SINTETIS}:koreksi-lembar#1`,
    )!;
    expect(baris.status).toBe("reserved");
    expect(baris.held_units).toBe(usdToUnits(ck));
    expect(
      ledger(w).filter((r) => /koreksi-lembar#2|sunting/.test(r.id)),
    ).toEqual([]);
    // Everything stays inside USD 10, and nothing was added to the bill:
    // the data, the first try's ceiling, and the calls that ran.
    expect(terpakai(w)).toBeLessThanOrEqual(10);
    expect(terpakai(w)).toBeCloseTo(9.5 + 5 * 0.01, 6);

    // The durable record: one per skipped step, with the try not made and
    // the amounts that did not fit.
    const catatan = lewati(w);
    expect(catatan.map((c) => [c.item, c.langkah, c.nomor, c.build])).toEqual([
      [itemLewati("koreksi-lembar", BUILD_A), "koreksi-lembar", 2, BUILD_A],
      [itemLewati("sunting-1", BUILD_A), "sunting-1", 1, BUILD_A],
    ]);
    expect(catatan[0].terburukUsd).toBe(ck);
    expect(catatan[0].terpakaiUsd).toBeCloseTo(9.5, 6);
    expect(catatan[0].terpakaiUsd + catatan[0].terburukUsd).toBeGreaterThan(10);
    expect(catatan[1].terpakaiUsd + catatan[1].terburukUsd).toBeGreaterThan(10);
    expect(catatan.every((c) => c.batasUsd === 10)).toBe(true);

    // The summary says so, as it does for a step out of tries.
    const r = ringkasan(w);
    expect(r.koreksiJalan).toBe(false);
    expect(r.penyunting).toBe("tidak jalan");
    expect(r.status).toBe("SIAP DIBACA (TANPA PENYUNTING)");
    expect(r.tandaLembar).toBeGreaterThan(0);
    expect(r.dilewatiBiaya.map((x) => [x.langkah, x.nomor])).toEqual([
      ["koreksi-lembar", 2],
      ["sunting-1", 1],
    ]);
    expect(r.peringatan.join("\n")).toMatch(
      /^KOREKSI LEMBAR TIDAK JALAN: koreksi-lembar: dilewati karena tidak muat lagi di batas USD 10\.00 \(bisa memakan sampai USD \d+\.\d\d, sedangkan pesanan sudah memakai USD 9\.50\)\./m,
    );
    expect(r.peringatan.join("\n")).toMatch(
      /^PENYUNTING TIDAK JALAN: sunting-1: dilewati karena tidak muat lagi di batas USD 10\.00 /m,
    );

    // The founder's card: the skipped steps are part of the status; the
    // correction's sentence names the counts nobody corrected; and the
    // report is not a result of the clinic test.
    const kartu = (await kartuEmas(w.db, ORDER_SINTETIS)).baca!;
    expect(kartu.siap).toBe(true);
    expect(kartu.status).toBe(
      "Siap dibaca, tanpa penyunting dan tanpa koreksi lembar temuan",
    );
    expect(kartu.lewatBiaya).toEqual([
      `Koreksi lembar temuan dilewati karena pengulangannya tidak muat lagi di batas USD 10. Mesin sudah menandai ${r.tandaLembar} hitungan di lembar temuan, dan hitungan itu tidak dikoreksi.`,
      "Penyunting dilewati karena biayanya tidak muat lagi di batas USD 10. Yang Anda baca adalah naskah penulis apa adanya.",
    ]);
    expect(kartu.bukanHasilUji).toBe(true);
    // The general sentences for a step that failed are not said as well.
    expect(kartu.peringatan.join("\n")).not.toMatch(
      /gagal dijalankan|Penyunting tidak berjalan|Tidak ada suntingan/,
    );
  });

  it("the editor's second half: its retry does not fit, so the report is assembled with the first half's edits only", async () => {
    const u = await ukur();
    const cs = u.plafon("sunting-2");
    w = dunia();
    await w.siapkan();
    await dataUsd(w, 9.5 - cs - u.sebelum("sunting-2"));
    w.jawab = (l, ke) =>
      l === "sunting-2" && ke === 1
        ? { lempar: new Error("stream terputus") }
        : { text: J[l] };
    const steps = await w.jalankan();
    expect(steps.at(-1)?.kind).toBe("report_done");
    expect(tungguKode(w)).toEqual([]);
    expect(dikirim(w, "sunting-1")).toBe(1);
    expect(dikirim(w, "sunting-2")).toBe(1);
    expect(lewati(w).map((c) => [c.langkah, c.nomor])).toEqual([
      ["sunting-2", 2],
    ]);
    expect(terpakai(w)).toBeCloseTo(9.5, 6);
    const r = ringkasan(w);
    expect(r.penyunting).toBe("separuh");
    expect(r.koreksiJalan).toBe(true);
    expect(r.dilewatiBiaya.map((x) => x.langkah)).toEqual(["sunting-2"]);
    const kartu = (await kartuEmas(w.db, ORDER_SINTETIS)).baca!;
    expect(kartu.status).toMatch(/penyunting hanya separuh jalan$/);
    expect(kartu.lewatBiaya).toEqual([
      "Paruh kedua penyuntingan dilewati karena pengulangannya tidak muat lagi di batas USD 10. Paruh kedua laporan adalah naskah penulis apa adanya.",
    ]);
    expect(kartu.bukanHasilUji).toBe(true);
    expect(kartu.peringatan.join("\n")).not.toMatch(/Penyunting hanya/);
  });

  it("the ledger's own refusal (a hold below the cap) skips an extra step the same way", async () => {
    const u = await ukur();
    const cs = u.plafon("sunting-1");
    // The hold is USD 8: the check against USD 10 passes, the ledger's
    // against the hold does not.
    w = dunia({ holdUsd: 8 });
    await w.siapkan();
    w.jawab = (l) => ({ text: J[l] });
    // Up to the last writer call; then the order's other costs arrive (a
    // late settlement), and USD 7.90 is held.
    for (let i = 0; i < 40 && w.dikirim.at(-1)?.langkah !== "naskah-5"; i++)
      expect((await w.langkah()).kind).toBe("progress");
    await dataUsd(w, 7.9 - u.sebelum("sunting-1"));
    expect(terpakai(w)).toBeCloseTo(7.9, 6);
    const steps = await w.jalankan();
    expect(steps.at(-1)?.kind).toBe("report_done");
    expect(7.9 + cs).toBeLessThan(10);
    expect(dikirim(w, "sunting-1")).toBe(0);
    expect(lewati(w).map((c) => [c.langkah, c.nomor])).toEqual([
      ["sunting-1", 1],
    ]);
    expect(terpakai(w)).toBeLessThanOrEqual(8);
    expect(tungguKode(w)).toEqual([]);
  });

  it("a skipped step is never opened again: not by a restart, not by Lanjutkan for another call, not by Lanjutkan for a hold the runner placed itself", async () => {
    const u = await ukur();
    const ck = u.plafon("koreksi-lembar");
    w = dunia();
    await w.siapkan();
    await dataUsd(w, 9.5 - ck - u.sebelum("koreksi-lembar"));
    w.jawab = (l, ke) =>
      l === "koreksi-lembar" && ke === 1
        ? { lempar: new Error("timeout") }
        : l === "naskah-2" && ke <= 2
          ? { text: J[l], cut: true }
          : { text: J[l] };
    // The correction is skipped; then a required writer call fails twice
    // (each billed USD 0.01) and the order waits.
    const steps = await w.jalankan();
    expect(steps.at(-1)).toMatchObject({
      kind: "failed",
      code: "emas_gagal_teknis",
    });
    expect(lewati(w).map((c) => c.langkah)).toEqual(["koreksi-lembar"]);
    const antre = async (code: string) =>
      expect(
        await queueForFounder(w.db, {
          orderId: ORDER_SINTETIS,
          reason: code,
          now: w.now(),
        }),
      ).toBe(true);
    const lanjutkan = async () => {
      w.majukan(60_000);
      expect(
        await resumeFromQueue(w.db, {
          orderId: ORDER_SINTETIS,
          now: w.now(),
          dailyLimitUnits: 50 * SPEND_UNITS_PER_USD,
          deadlineMs: 4 * 60 * 60 * 1000,
        }),
      ).toBe("resumed");
      w.majukan(1_000);
    };
    await antre("emas_gagal_teknis");
    await lanjutkan();
    // Lanjutkan gives the writer call one more try, and no other call.
    expect(await w.langkah()).toMatchObject({ kind: "progress", calls: 1 });
    expect(w.dikirim.at(-1)).toMatchObject({ langkah: "naskah-2", ke: 3 });
    expect(await w.langkah()).toMatchObject({ kind: "progress", calls: 1 });
    expect(w.dikirim.at(-1)?.langkah).toBe("naskah-3");
    // The runner holds the order itself, and the founder presses Lanjutkan.
    await antre("clinic_step_failed");
    await lanjutkan();
    const akhir = await w.jalankan();
    expect(akhir.at(-1)?.kind).toBe("report_done");
    // After the report, a Lanjutkan only sends it back to review.
    await antre("report_done");
    await lanjutkan();
    expect(await w.langkah()).toMatchObject({ kind: "report_done", calls: 0 });
    expect(dikirim(w, "koreksi-lembar")).toBe(1);
    // One record, written once.
    expect(lewati(w).map((c) => c.langkah)).toEqual([
      "koreksi-lembar",
      "sunting-1",
    ]);
    expect(ringkasan(w).dilewatiBiaya.map((x) => x.langkah)).toEqual([
      "koreksi-lembar",
      "sunting-1",
    ]);
    expect(terpakai(w)).toBeLessThanOrEqual(10);
  });

  it("a required call that does not fit still waits at the cap, and nothing is skipped", async () => {
    const u = await ukur();
    w = dunia();
    await w.siapkan();
    // The summary of the sheet ("cerita") is required: its ceiling does
    // not fit.
    await dataUsd(w, 9.99 - u.sebelum("cerita"));
    w.jawab = (l) => ({ text: J[l] });
    const steps = await w.jalankan();
    expect(steps.at(-1)).toMatchObject({
      kind: "failed",
      code: "emas_batas",
      calls: 0,
    });
    expect(dikirim(w, "cerita")).toBe(0);
    expect(lewati(w)).toEqual([]);
    expect(w.record(JENIS_EMAS.laporan)).toBeNull();
  });

  // Review 294-N6.
  it("a required call the ledger itself refuses (a hold below the cap) waits, and is not skipped", async () => {
    const u = await ukur();
    // The hold is USD 8: the check against USD 10 passes, the ledger's
    // against the hold does not.
    w = dunia({ holdUsd: 8 });
    await w.siapkan();
    w.jawab = (l) => ({ text: J[l] });
    for (let i = 0; i < 40 && w.dikirim.at(-1)?.langkah !== "tutup"; i++)
      expect((await w.langkah()).kind).toBe("progress");
    await dataUsd(w, 7.9 - u.sebelum("cerita"));
    expect(7.9 + u.plafon("cerita")).toBeLessThan(10);
    const r = await w.langkah();
    expect(r).toMatchObject({ kind: "failed", code: "emas_batas", calls: 0 });
    expect(r.kind === "failed" && r.alasan).toMatch(
      /^Pencatat biaya menolak cadangan USD \d+\.\d\d untuk langkah cerita\./,
    );
    expect(dikirim(w, "cerita")).toBe(0);
    expect(lewati(w)).toEqual([]);
    expect(tungguKode(w)).toEqual(["emas_batas"]);
    expect(terpakai(w)).toBeCloseTo(7.9, 6);
  });

  // Review 294-N6. In a live order this cannot be reached: once a step did
  // not fit, what is left is below any full run, so the approval of a new
  // build is refused (`approveBuildFromQueue`). Here the step is called
  // directly, and the order's other costs are taken out of the ledger by
  // hand, to show that the record belongs to its build.
  it("a skip under one build does not carry to another: under an approved build the step is made again", async () => {
    const u = await ukur();
    w = dunia();
    await w.siapkan();
    w.jawab = (l) => ({ text: J[l] });
    for (let i = 0; i < 40 && w.dikirim.at(-1)?.langkah !== "naskah-5"; i++)
      expect((await w.langkah()).kind).toBe("progress");
    await dataUsd(w, 9.9 - u.sebelum("sunting-1"));
    expect(await w.langkah()).toMatchObject({
      kind: "progress",
      did: "e-lewati sunting-1",
      calls: 0,
    });
    expect(lewati(w).map((c) => c.item)).toEqual([
      itemLewati("sunting-1", BUILD_A),
    ]);
    // Another build, approved, with room again.
    await w.db
      .prepare("DELETE FROM provider_spend WHERE id = ?1")
      .bind("data")
      .run();
    await setujuiBuild(w.db, {
      orderId: ORDER_SINTETIS,
      build: BUILD_B,
      now: w.now(),
    });
    w.build = BUILD_B;
    const steps = await w.jalankan();
    expect(steps.at(-1)?.kind).toBe("report_done");
    // Under build B both editor halves were sent, and nothing was skipped.
    expect(dikirim(w, "sunting-1")).toBe(1);
    expect(dikirim(w, "sunting-2")).toBe(1);
    expect(w.record<BodyCoba>(JENIS_EMAS.coba, "sunting-1#1")?.build).toBe(
      BUILD_B,
    );
    expect(lewati(w).map((c) => c.item)).toEqual([
      itemLewati("sunting-1", BUILD_A),
    ]);
    const r = ringkasan(w);
    expect(r.penyunting).toBe("selesai");
    expect(r.dilewatiBiaya).toEqual([]);
    const kartu = (await kartuEmas(w.db, ORDER_SINTETIS)).baca!;
    expect(kartu.lewatBiaya).toEqual([]);
    expect(kartu.bukanHasilUji).toBe(false);
  });

  it("an extra step that fits is made as before, and a report with nothing skipped says nothing of it", async () => {
    w = dunia();
    await w.siapkan();
    w.jawab = (l) => ({ text: J[l] });
    expect((await w.jalankan()).at(-1)?.kind).toBe("report_done");
    expect(lewati(w)).toEqual([]);
    const r = ringkasan(w);
    expect(r.dilewatiBiaya).toEqual([]);
    expect(r.tandaLembar).toBeGreaterThan(0);
    const kartu = (await kartuEmas(w.db, ORDER_SINTETIS)).baca!;
    expect(kartu.lewatBiaya).toEqual([]);
    expect(kartu.bukanHasilUji).toBe(false);
  });

  it("a synthetic order has no cap to pass: nothing is ever skipped", async () => {
    w = dunia({ mode: "synthetic" });
    await w.siapkan();
    w.jawab = (l) => ({ text: J[l] });
    expect((await w.jalankan()).at(-1)?.kind).toBe("report_done");
    expect(lewati(w)).toEqual([]);
  });
});
