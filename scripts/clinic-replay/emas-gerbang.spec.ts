// @vitest-environment node
/**
 * PR 6b-3 of the gold recipe port: the USD 10 cap on exported orders in
 * `.clinic-fixtures/` (never in Git), in fresh local D1s, with fake
 * clients. Nothing calls a model and nothing is paid.
 *
 * 1. The gate's estimate from the order's own material (`perkiraanJalan`)
 *    against the paid run of 8 December on Nirmala 70bd8f53 (billed USD
 *    4.56, peak USD 6.2965), replayed here step by step: the estimate is
 *    not below what that run needed, and not far above it.
 * 2. The same material made 1.8 times larger: the gate refuses it. Reckoned
 *    from the real ceilings of that size and Nirmala's own bills, a clean
 *    run of that size is at the edge of the cap and has no room for one
 *    retry.
 * 3. A second size: the Orange export 849d94f1 (and a third, b59e0901).
 * 4. The remaining risk in numbers (review 292-N1): one failed try with no
 *    bill, at each of the sixteen call positions of the Nirmala run, with
 *    data costs of USD 1.2 already spent. Which positions end the order
 *    at the cap, how much real money was spent, and which end in a report.
 *
 *   CLINIC_REPLAY=1 npx vitest run --config vitest.live-provider.config.ts \
 *     scripts/clinic-replay/emas-gerbang.spec.ts
 */
import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { MODEL_PRICES } from "../../src/lib/clinic-report/call-table";
import {
  panggilanGladi,
  perkiraanDariPanggilan,
  perkiraanJalan,
} from "../../src/lib/clinic-report/emas/gerbang";
import {
  gerbangEmas,
  langkahEmas,
  type HasilLangkahEmas,
} from "../../src/lib/clinic-report/emas/langkah";
import { MODEL_PERAN } from "../../src/lib/clinic-report/emas/panggilan";
import {
  BATAS_ORDER_EMAS_USD,
  type BodyCoba,
  type BodyHasil,
} from "../../src/lib/clinic-report/emas/percobaan";
import {
  claimCallerReserved,
  type ClinicProviders,
} from "../../src/lib/clinic-report/providers";
import {
  SPEND_UNITS_PER_USD,
  usdToUnits,
} from "../../src/lib/spending/spend-ledger";
import {
  BUILD_REPLAY,
  JAWABAN_8_DES,
  NIRMALA,
  ORANGE,
  jawaban8Des,
  pesananEkspor,
} from "./emas-ekspor";
import { muatKasus } from "./kasus-ekspor";
import { FIXTURES } from "./load";

const KETIGA = "b59e09014e51537f7f2fdc930838d247";
/** What a recipe order's data steps cost (Spec 032, A10; review 292-N1). */
const DATA_USD = 1.2;

const run = process.env.CLINIC_REPLAY === "1" ? describe : describe.skip;
const usd = (n: number) => n.toFixed(4);

type Pesanan = Awaited<ReturnType<typeof pesananEkspor>>;

/** The order's data steps, as one settled ledger row. */
const bayarData = (p: Pesanan, orderId: string, usd: number) =>
  p.d1.db
    .prepare(
      `INSERT INTO provider_spend (id, day, status, provider, stage, reserved_units,
         held_units, created_at, kind, order_id, test)
       VALUES ('data', '2026-12-11', 'settled', 'dataforseo', 'observation', ?1, ?1, ?2,
               'order_call', ?3, 1)`,
    )
    .bind(usdToUnits(usd), p.startedAt, orderId)
    .run();

/**
 * The engine's step, one cron run at a time, fed the saved answers of 8
 * December. `gagal`: the first try of that step fails with no bill (the
 * provider refuses, or the stream breaks, before any usage is read), so
 * its whole ceiling stays held.
 */
async function jalankan(
  p: Pesanan,
  dir: string,
  orderId: string,
  gagal: string | null,
) {
  const saved = jawaban8Des(dir);
  let jam = new Date("2026-12-11T01:00:00.000Z");
  const dikirim: string[] = [];
  const jalan = async (
    klien: "analyst" | "chat",
    call: { purpose: string; reserved?: { id: string; boundUsd: number } },
  ) => {
    await claimCallerReserved(
      call.reserved!,
      klien === "analyst" ? "anthropic" : "cheaper-inference",
      0,
    );
    const langkah = call.purpose.replace(/^resep-/, "");
    dikirim.push(langkah);
    if (langkah === gagal && dikirim.filter((l) => l === gagal).length === 1) {
      jam = new Date(jam.getTime() + 5_000);
      throw new Error("529 overloaded (tanpa tagihan)");
    }
    const s = saved[langkah];
    jam = new Date(jam.getTime() + s.ms);
    return klien === "analyst"
      ? {
          text: s.text,
          costUsd: s.costUsd,
          costBilled: true,
          cut: s.cut,
          meta: s.meta as never,
        }
      : {
          text: s.text,
          costUsd: call.reserved!.boundUsd,
          costBilled: false,
          cut: s.cut,
          meta: s.meta as never,
        };
  };
  const klien = {
    analyst: (c) => jalan("analyst", c),
    chat: (c) => jalan("chat", c),
  } as Pick<ClinicProviders, "analyst" | "chat">;
  let akhir: HasilLangkahEmas = { kind: "progress", did: "" };
  for (let i = 0; i < 60; i++) {
    akhir = await langkahEmas(
      { db: p.d1.db, now: () => jam, klien, build: BUILD_REPLAY },
      { orderId, intake: p.intake },
    );
    jam = new Date(jam.getTime() + 61_000);
    if (akhir.kind !== "progress") break;
  }
  const buku = p.d1.query<{ id: string; status: string; held_units: number }>(
    "SELECT id, status, held_units FROM provider_spend WHERE kind = 'order_call'",
  );
  const jumlah = (rows: typeof buku) =>
    rows.reduce((s, r) => s + r.held_units, 0) / SPEND_UNITS_PER_USD;
  const coba = p.d1
    .query<{ item: string; body: string }>(
      "SELECT item, body FROM clinic_records WHERE order_id = ? AND kind = 'e-coba' ORDER BY rowid",
      orderId,
    )
    .map((r) => {
      const c = JSON.parse(r.body) as BodyCoba;
      const h = JSON.parse(
        p.d1.query<{ body: string }>(
          "SELECT body FROM clinic_records WHERE order_id = ? AND kind = 'e-hasil' AND item = ?",
          orderId,
          r.item,
        )[0].body,
      ) as BodyHasil;
      return {
        item: r.item,
        langkah: c.langkah,
        peran: c.peran,
        plafonUsd: c.terburukUsd,
        biayaUsd: h.biayaUsd,
        dariTagihan: h.dariTagihan,
      };
    });
  const one = <T>(kind: string): T | null => {
    const r = p.d1.query<{ body: string }>(
      "SELECT body FROM clinic_records WHERE order_id = ? AND kind = ? ORDER BY rowid DESC LIMIT 1",
      orderId,
      kind,
    )[0];
    return r ? (JSON.parse(r.body) as T) : null;
  };
  return {
    akhir,
    dikirim,
    coba,
    /** Settled to a bill: real money (the data steps' included). */
    ditagihUsd: jumlah(buku.filter((b) => b.status === "settled")),
    /** Everything the order's calls hold, kept ceilings included. */
    ditahanUsd: jumlah(buku),
    lewati: p.d1
      .query<{ body: string }>(
        "SELECT body FROM clinic_records WHERE order_id = ? AND kind = 'e-lewati' ORDER BY rowid",
        orderId,
      )
      .map((r) => (JSON.parse(r.body) as { langkah: string }).langkah),
    tunggu: one<{ code: string; langkah?: string }>("e-tunggu"),
    laporan: one<{ status: string }>("e-laporan"),
  };
}

run("PR 6b-3: the USD 10 cap on exported orders", () => {
  const dirN = join(FIXTURES, NIRMALA);
  const adaN =
    existsSync(join(dirN, "resep-emas", "jawaban", JAWABAN_8_DES)) &&
    existsSync(join(dirN, "order.json"));

  describe.runIf(adaN)("Nirmala, the paid run of 8 December", () => {
    it("the estimate from the order's own material is not below what the measured run needed, and not far above it; the gate lets it in with data costs of USD 1.2", async () => {
      const p = await pesananEkspor(dirN, NIRMALA);
      try {
        await bayarData(p, NIRMALA, DATA_USD);
        // The gate, as the runner asks it before the first recipe call.
        const gerbang = await gerbangEmas(
          {
            db: p.d1.db,
            now: () => new Date("2026-12-11T00:59:00.000Z"),
            build: BUILD_REPLAY,
          },
          { orderId: NIRMALA },
        );
        expect(gerbang).toBeNull();
        const tercatat = JSON.parse(
          p.d1.query<{ body: string }>(
            "SELECT body FROM clinic_records WHERE order_id = ? AND kind = 'e-gerbang' AND item = ?",
            NIRMALA,
            BUILD_REPLAY,
          )[0].body,
        ) as { needUsd: number; roomUsd: number; dariBahan: boolean };
        const e = perkiraanJalan(muatKasus(dirN, NIRMALA));
        // The engine's case in D1 and the export give the same estimate.
        expect(tercatat).toMatchObject({
          needUsd: e.needUsd,
          dariBahan: true,
        });
        expect(tercatat.roomUsd).toBeCloseTo(10 - DATA_USD, 6);
        expect(tercatat.roomUsd).toBeGreaterThanOrEqual(e.needUsd);

        // The measured run, replayed: its real ceilings and its bills.
        const r = await jalankan(p, dirN, NIRMALA, null);
        expect(r.akhir.kind).toBe("report_done");
        expect(r.coba).toHaveLength(16);
        let spent = 0;
        let puncak = 0;
        const sebelum = new Map<string, number>();
        for (const t of r.coba) {
          sebelum.set(t.langkah, spent);
          puncak = Math.max(puncak, spent + t.plafonUsd);
          spent += t.biayaUsd;
        }
        const ditagih = r.coba
          .filter((t) => t.dariTagihan)
          .reduce((s, t) => s + t.biayaUsd, 0);
        const terbesar = Math.max(...r.coba.map((t) => t.biayaUsd));
        // The numbers the brief names.
        expect(puncak).toBeCloseTo(6.2965, 3);
        expect(ditagih).toBeCloseTo(4.56, 2);
        expect(terbesar).toBeCloseTo(1.239, 3);

        // The estimate against it: never below, and close.
        expect(e.puncakUsd).toBeGreaterThanOrEqual(puncak);
        expect(e.puncakUsd).toBeLessThan(puncak + 0.35);
        expect(e.ulangUsd).toBeGreaterThanOrEqual(terbesar);
        expect(e.ulangUsd).toBeLessThan(terbesar + 0.2);
        expect(e.needUsd).toBeGreaterThanOrEqual(puncak + terbesar);
        expect(e.needUsd).toBeLessThan(puncak + terbesar + 0.5);
        // Stage by stage: before every investigator and editor call, the
        // bills the estimate expects are not below what was billed.
        let kira = 0;
        for (const t of e.tahap) {
          if (t.peran !== "penulis")
            expect(
              kira,
              `sebelum ${t.langkah}: perkiraan di bawah tagihan nyata`,
            ).toBeGreaterThanOrEqual(sebelum.get(t.langkah)! - 1e-9);
          kira += t.tagihanUsd;
        }
        // The same sixteen calls, in the same order.
        expect(e.tahap.map((t) => t.langkah)).toEqual(
          r.coba.map((t) => t.langkah),
        );
        console.log(
          `Nirmala, bahan ${e.bahanBait} bait. Perkiraan dan jalan nyata 8 Desember:\n${e.tahap
            .map((t, i) => {
              const n = r.coba[i];
              return `  ${t.langkah.padEnd(15)} plafon kira ${usd(t.plafonUsd)} nyata ${usd(n.plafonUsd)} | tagihan kira ${usd(t.tagihanUsd)} nyata ${usd(n.biayaUsd)}${n.dariTagihan ? "" : " (ditahan)"} | puncak kira ${usd(t.puncakUsd)} nyata ${usd(sebelum.get(t.langkah)! + n.plafonUsd)}`;
            })
            .join(
              "\n",
            )}\n  puncak: kira ${usd(e.puncakUsd)} di ${e.puncakDi}, nyata ${usd(puncak)}\n  satu kali ulang: kira ${usd(e.ulangUsd)} di ${e.ulangDi}, tagihan nyata terbesar ${usd(terbesar)}\n  kebutuhan gerbang: ${usd(e.needUsd)} (angka tetap sebelumnya 7.5400); ditagih nyata ${usd(ditagih)}; sisa batas dengan data USD ${DATA_USD}: ${usd(10 - DATA_USD)}`,
        );
      } finally {
        p.tutup();
      }
    }, 600_000);

    it("the same material 1.8 times larger: the gate refuses it; reckoned from the real ceilings, a clean run is at the edge of the cap with no room for one retry", async () => {
      const kasus = muatKasus(dirN, NIRMALA);
      const calls = panggilanGladi(kasus);
      const asal = perkiraanDariPanggilan(calls);
      const utf8 = new TextEncoder();
      const tambah = Math.round(asal.bahanBait * 0.8);
      const besar = perkiraanDariPanggilan(
        calls.map((l) =>
          l.panggilan.cached === undefined
            ? l
            : {
                ...l,
                panggilan: {
                  ...l.panggilan,
                  // More of the same kind of text: the material's own
                  // start, repeated.
                  cached:
                    l.panggilan.cached + l.panggilan.cached.slice(0, tambah),
                },
              },
        ),
      );
      const room = 10 - DATA_USD;
      expect(besar.bahanBait / asal.bahanBait).toBeGreaterThan(1.75);
      expect(besar.bahanBait / asal.bahanBait).toBeLessThan(1.85);
      // The gate: Nirmala passes, the larger one is refused.
      expect(asal.needUsd).toBeLessThanOrEqual(room);
      expect(besar.needUsd).toBeGreaterThan(room);
      // Not one ratio: the need grows by less than the material does.
      expect(besar.needUsd / asal.needUsd).toBeLessThan(
        besar.bahanBait / asal.bahanBait,
      );
      // Would a clean run have fitted? Reckoned, not measured: each
      // investigator ceiling of the larger material is Nirmala's real one
      // plus the added bytes written to the cache at twice the input price
      // (`plafonUsd`); each bill is Nirmala's real one plus what the
      // estimate expects that call to pay more on the larger material
      // (writing the added material to the cache once, reading it after).
      const p = await pesananEkspor(dirN, NIRMALA);
      try {
        const r = await jalankan(p, dirN, NIRMALA, null);
        const naik =
          (utf8.encode(calls[0].panggilan.cached!.slice(0, tambah)).length *
            2 *
            MODEL_PRICES[MODEL_PERAN.penyelidik].inputPerM) /
          1e6;
        const lebih = (langkah: string) =>
          besar.tahap.find((t) => t.langkah === langkah)!.tagihanUsd -
          asal.tahap.find((t) => t.langkah === langkah)!.tagihanUsd;
        expect(lebih("rencana")).toBeGreaterThan(0.5);
        let spent = DATA_USD;
        let puncak = 0;
        let puncakDi = "";
        let terbesar = 0;
        for (const t of r.coba) {
          const plafon = t.plafonUsd + (t.peran === "penyelidik" ? naik : 0);
          if (spent + plafon > puncak) {
            puncak = spent + plafon;
            puncakDi = t.langkah;
          }
          const tagihan = t.biayaUsd + lebih(t.langkah);
          terbesar = Math.max(terbesar, tagihan);
          spent += tagihan;
        }
        // A clean run of that size is at the edge of the cap, and has no
        // room at all for one retry: the gate's rule (a normal run plus
        // one retry) refuses it.
        expect(puncak).toBeGreaterThan(9.5);
        expect(puncak + terbesar).toBeGreaterThan(BATAS_ORDER_EMAS_USD + 1);
        // The estimate's peak for that size, with the data, is not below
        // this reckoning from the real run.
        expect(besar.puncakUsd + DATA_USD).toBeGreaterThanOrEqual(puncak);
        console.log(
          `Nirmala x 1.8 (bahan ${besar.bahanBait} bait): kebutuhan gerbang ${usd(besar.needUsd)} (puncak ${usd(besar.puncakUsd)} di ${besar.puncakDi}, ulang ${usd(besar.ulangUsd)}), sisa ${usd(room)}: DITOLAK.\n  Hitungan dari jalan nyata (bukan ukuran): plafon nyata Nirmala + USD ${usd(naik)} per langkah penyelidik, tagihan nyata Nirmala + selisih perkiraan (rencana + USD ${usd(lebih("rencana"))}). Dengan data USD ${DATA_USD}, jalan bersih memuncak di USD ${usd(puncak)} (${puncakDi}) dari batas 10; dengan satu kali ulang USD ${usd(puncak + terbesar)}.\n  Nirmala sendiri: kebutuhan ${usd(asal.needUsd)}, sisa ${usd(room)}: LOLOS.`,
        );
      } finally {
        p.tutup();
      }
    }, 600_000);

    it("the remaining risk: one failed try with no bill, at each of the sixteen call positions, with data costs of USD 1.2", async () => {
      const langkah = perkiraanJalan(muatKasus(dirN, NIRMALA)).tahap.map(
        (t) => t.langkah,
      );
      expect(langkah).toHaveLength(16);
      const baris: Array<{
        posisi: number;
        gagal: string;
        akhir: string;
        di: string;
        nyataUsd: number;
        ditahanUsd: number;
        lewati: string[];
        status: string;
      }> = [];
      for (const [i, gagal] of langkah.entries()) {
        const p = await pesananEkspor(dirN, NIRMALA);
        try {
          await bayarData(p, NIRMALA, DATA_USD);
          const r = await jalankan(p, dirN, NIRMALA, gagal);
          // The failed try was sent once and holds its whole ceiling.
          const pertama = r.coba.find((c) => c.item === `${gagal}#1`)!;
          expect(pertama.dariTagihan).toBe(false);
          expect(pertama.biayaUsd).toBe(pertama.plafonUsd);
          // Never past the cap.
          expect(r.ditahanUsd).toBeLessThanOrEqual(BATAS_ORDER_EMAS_USD);
          baris.push({
            posisi: i + 1,
            gagal,
            akhir: r.akhir.kind === "failed" ? r.akhir.code : r.akhir.kind,
            di: r.akhir.kind === "failed" ? (r.tunggu?.langkah ?? "-") : "-",
            nyataUsd: r.ditagihUsd,
            ditahanUsd: r.ditahanUsd,
            lewati: r.lewati,
            status: r.laporan?.status ?? "-",
          });
        } finally {
          p.tutup();
        }
      }
      console.log(
        `Nirmala, satu percobaan gagal tanpa tagihan di tiap posisi (data USD ${DATA_USD} sudah terpakai):\n${baris
          .map(
            (b) =>
              `  ${String(b.posisi).padStart(2)} ${b.gagal.padEnd(15)} -> ${b.akhir}${b.di !== "-" ? ` di ${b.di}` : ""} | uang nyata USD ${usd(b.nyataUsd)} | ditahan USD ${usd(b.ditahanUsd)}${b.lewati.length ? ` | dilewati: ${b.lewati.join(", ")}` : ""}${b.status !== "-" ? ` | ${b.status}` : ""}`,
          )
          .join("\n")}`,
      );
      const by = (g: string) => baris.find((b) => b.gagal === g)!;
      // The eight required investigator calls: the order ends at the cap,
      // with no report. Lanjutkan cannot lift it, and nothing raises it.
      for (const g of langkah.slice(0, 8)) {
        expect(by(g).akhir, g).toBe("emas_batas");
        expect(by(g).status, g).toBe("-");
        expect(by(g).lewati, g).toEqual([]);
      }
      // The sheet's correction (an extra step): before PR 6b-3 its retry
      // was refused at the cap and the order ended there. Now it is
      // skipped, and the order ends in a report that says so.
      expect(by("koreksi-lembar")).toMatchObject({
        akhir: "report_done",
        lewati: ["koreksi-lembar"],
      });
      // The writer's and the editor's calls: the retry fits.
      for (const g of langkah.slice(9)) {
        expect(by(g).akhir, g).toBe("report_done");
        expect(by(g).lewati, g).toEqual([]);
      }
    }, 1_800_000);
  });

  for (const [nama, id] of [
    ["Orange", ORANGE],
    ["the third export", KETIGA],
  ] as const) {
    const dir = join(FIXTURES, id);
    describe.runIf(existsSync(join(dir, "order.json")))(nama, () => {
      it("a second size: the estimate follows the order's own material", () => {
        const e = perkiraanJalan(muatKasus(dir, id));
        expect(e.tahap).toHaveLength(16);
        expect(e.needUsd).toBeCloseTo(e.puncakUsd + e.ulangUsd, 6);
        expect(e.needUsd).toBeLessThanOrEqual(10 - DATA_USD);
        if (adaN) {
          const n = perkiraanJalan(muatKasus(dirN, NIRMALA));
          // Less material than Nirmala: a lower need, and by less than
          // the material's ratio (the fixed parts do not shrink).
          expect(e.bahanBait).toBeLessThan(n.bahanBait);
          expect(e.needUsd).toBeLessThan(n.needUsd);
          expect(e.needUsd / n.needUsd).toBeGreaterThan(
            e.bahanBait / n.bahanBait,
          );
        }
        console.log(
          `${nama} (${id.slice(0, 8)}), bahan ${e.bahanBait} bait: puncak ${usd(e.puncakUsd)} di ${e.puncakDi}, satu kali ulang ${usd(e.ulangUsd)} di ${e.ulangDi}, kebutuhan gerbang ${usd(e.needUsd)}; dengan data USD ${DATA_USD} sisa ${usd(10 - DATA_USD)}: LOLOS.`,
        );
      }, 120_000);
    });
  }
});
