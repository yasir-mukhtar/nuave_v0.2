// @vitest-environment node
/**
 * PR 6b-1 of the gold recipe port: the engine's steps (`langkahEmas`) on
 * exported orders in `.clinic-fixtures/` (never in Git), in a fresh local
 * D1, with fake clients. Nothing calls a model and nothing is paid.
 *
 * - Nirmala 70bd8f53: the export's data records frozen as the engine
 *   freezes them, a live test order reporting with a USD 10 hold, and the
 *   saved answers of the paid run of 8 December given back by step, each
 *   with what the provider reported then (finish reason, tokens, cost,
 *   time). The run takes one call a step, sends the runner's 16 prompts at
 *   31c9d99 byte for byte (`rakit-31c9d99/jawaban-8-des/prompt/`), and
 *   saves the runner's report body and appendix byte for byte, as two
 *   records, apart from the box's one sentence in the founder's words of
 *   11 December (#289), which the runner's reference predates. Its
 *   reservations, at the ceiling of what each call can bill
 *   (`plafonUsd`), never pass the USD 10 cap.
 * - Orange 849d94f1: its export has no name forms record, so the order
 *   waits for Yasir before any call (`emas_tanpa_bentuk_nama`).
 *
 *   CLINIC_REPLAY=1 npx vitest run --config vitest.live-provider.config.ts \
 *     scripts/clinic-replay/emas-langkah.spec.ts
 */
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { denganLabel11Des } from "../../src/lib/clinic-report/emas/jalur.test-helper";
import { JENIS_KASUS } from "../../src/lib/clinic-report/emas/kasus";
import { langkahEmas } from "../../src/lib/clinic-report/emas/langkah";
import {
  BATAS_ORDER_EMAS_USD,
  JENIS_EMAS,
  type BodyCoba,
  type BodyHasil,
} from "../../src/lib/clinic-report/emas/percobaan";
import { teksPrompt } from "../../src/lib/clinic-report/emas/prompt";
import { caseFingerprint } from "../../src/lib/clinic-report/fakta-case";
import {
  claimCallerReserved,
  type ClinicProviders,
} from "../../src/lib/clinic-report/providers";
import { putRecord } from "../../src/lib/clinic-report/records";
import { openFileD1 } from "../../src/lib/spending/sqlite-d1.test-helper";
import { usdToUnits } from "../../src/lib/spending/spend-ledger";
import { bacaJenis, muatKasus } from "./kasus-ekspor";
import { FIXTURES } from "./load";

const NIRMALA = "70bd8f53feca367a204fbf4fa5c35ef9";
const ORANGE = "849d94f1f2c5860f402aeaaf3abad841";
const JAWABAN_8_DES = "05cd90a8179df71afb6c50709563098c5af844b7";
const BUILD = "c".repeat(40);

const run = process.env.CLINIC_REPLAY === "1" ? describe : describe.skip;

type Tersimpan = {
  langkah: string;
  text: string;
  cut: boolean;
  costUsd: number;
  ms: number;
  meta?: Record<string, unknown>;
};

/** The paid run's saved answers, by step, as the provider gave them. */
function jawaban8Des(dir: string): Record<string, Tersimpan> {
  const at = join(dir, "resep-emas", "jawaban", JAWABAN_8_DES);
  const out: Record<string, Tersimpan> = {};
  for (const f of readdirSync(at).filter((x) => x.endsWith("-coba-1.json"))) {
    const s = JSON.parse(readFileSync(join(at, f), "utf8")) as Tersimpan;
    out[s.langkah] = s;
  }
  return out;
}

/** The export's records frozen in a fresh D1, and a live test order,
 * reporting, with a USD 10 hold. */
async function pesananEkspor(dir: string, id: string) {
  const tmp = mkdtempSync(join(tmpdir(), "nuave-emas-langkah-"));
  const d1 = openFileD1(join(tmp, "emas.sqlite"));
  const order = bacaJenis(dir, "order")[0] as unknown as {
    intake_json: string;
    started_at: string;
  };
  for (const kind of JENIS_KASUS)
    for (const r of bacaJenis(dir, kind))
      await d1.db
        .prepare(
          `INSERT INTO clinic_records
             (order_id, kind, item, body, cost_usd, ms, created_at)
           VALUES (?1, ?2, ?3, ?4, 0, 0, ?5)`,
        )
        .bind(id, kind, r.item, r.body, r.created_at)
        .run();
  const frozenAt = new Date("2026-12-11T00:00:00.000Z");
  await putRecord(d1.db, {
    orderId: id,
    kind: "case-frozen",
    body: await caseFingerprint(d1.db, id, frozenAt),
    now: frozenAt,
  });
  await d1.db
    .prepare(
      `INSERT INTO orders
         (id, order_number, payment_kind, email, business_name, website, mode,
          environment, state, created_at, expires_at, started_at, deadline_at,
          intake_json)
       VALUES (?1, 'NV-REPLAY', 'test', 'uji@contoh.test', 'replay', 'https://replay.test/',
               'live', 'production', 'reporting', ?2, ?3, ?2, ?3, ?4)`,
    )
    .bind(id, order.started_at, "2026-12-31T00:00:00.000Z", order.intake_json)
    .run();
  await d1.db
    .prepare(
      `INSERT INTO provider_spend (id, day, status, provider, stage, reserved_units,
         held_units, created_at, kind, order_id, test)
       VALUES ('hold', '2026-12-11', 'reserved', 'nuave', 'order_hold', ?1, ?1, ?2,
               'order_hold', ?3, 1)`,
    )
    .bind(usdToUnits(10), order.started_at, id)
    .run();
  return {
    d1,
    intake: muatKasus(dir, id).intake,
    tutup() {
      d1.close();
      rmSync(tmp, { recursive: true, force: true });
    },
  };
}

run("PR 6b-1: the engine's steps on exported orders", () => {
  const dirN = join(FIXTURES, NIRMALA);
  describe.runIf(
    existsSync(join(dirN, "resep-emas", "jawaban", JAWABAN_8_DES)) &&
      existsSync(join(dirN, "resep-emas", "rakit-31c9d99", "jawaban-8-des")),
  )("Nirmala, the answers of 8 December", () => {
    it("one call a step, the runner's 16 prompts, its body and appendix, and reservations under the cap", async () => {
      const p = await pesananEkspor(dirN, NIRMALA);
      try {
        const saved = jawaban8Des(dirN);
        let jam = new Date("2026-12-11T01:00:00.000Z");
        const sent: Array<{ langkah: string; teks: string }> = [];
        const jalan = async (
          klien: "analyst" | "chat",
          call: {
            purpose: string;
            system?: string;
            cached?: string;
            user: string;
            reserved?: { id: string; boundUsd: number };
          },
        ) => {
          // As the live clients do: the attempt's row, claimed first.
          await claimCallerReserved(
            call.reserved!,
            klien === "analyst" ? "anthropic" : "cheaper-inference",
            0,
          );
          const langkah = call.purpose.replace(/^resep-/, "");
          const s = saved[langkah];
          sent.push({
            langkah,
            teks: teksPrompt({
              system: call.system || undefined,
              cached: call.cached,
              user: call.user,
            }),
          });
          jam = new Date(jam.getTime() + s.ms);
          // The analyst's cost is reckoned from the usage it billed. The
          // writer's provider sent no bill for its streamed answers: the
          // live client then returns the caller's bound, not a bill.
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
          // The writer's text is always a string (`panggilanPenulis`).
          chat: (c) => jalan("chat", { ...c, user: String(c.user) }),
        } as Pick<ClinicProviders, "analyst" | "chat">;
        const steps: Array<{ kind: string; calls: number; ms: number }> = [];
        for (let i = 0; i < 40; i++) {
          const before = sent.length;
          const t0 = performance.now();
          const r = await langkahEmas(
            { db: p.d1.db, now: () => jam, klien, build: BUILD },
            { orderId: NIRMALA, intake: p.intake },
          );
          steps.push({
            kind: r.kind,
            calls: sent.length - before,
            ms: Math.round(performance.now() - t0),
          });
          jam = new Date(jam.getTime() + 61_000);
          if (r.kind !== "progress") break;
        }
        expect(steps.at(-1)?.kind).toBe("report_done");
        expect(steps.map((s) => s.calls)).toEqual([0, ...Array(16).fill(1), 0]);

        const acuan = join(
          dirN,
          "resep-emas",
          "rakit-31c9d99",
          "jawaban-8-des",
        );
        const ref = readdirSync(join(acuan, "prompt")).sort();
        expect(ref).toHaveLength(16);
        sent.forEach((s, i) => {
          expect(ref[i]).toBe(
            `${String(i + 1).padStart(2, "0")}-${s.langkah}.txt`,
          );
          expect(
            s.teks === readFileSync(join(acuan, "prompt", ref[i]), "utf8"),
            `${ref[i]} berbeda dari acuan`,
          ).toBe(true);
        });
        const body = (kind: string, item = "") =>
          JSON.parse(
            p.d1.query<{ body: string }>(
              "SELECT body FROM clinic_records WHERE order_id = ? AND kind = ? AND item = ?",
              NIRMALA,
              kind,
              item,
            )[0].body,
          );
        // The body holds the box, whose label sentence has the founder's
        // words of 11 December (#289); the runner's reference still has
        // the old ones, so they are put in before comparing (the file is
        // not edited). The appendix does not hold the box.
        const isiAcuan = readFileSync(join(acuan, "laporan-isi.md"), "utf8");
        expect(denganLabel11Des(isiAcuan)).not.toBe(isiAcuan);
        expect(
          body(JENIS_EMAS.isi).teks === denganLabel11Des(isiAcuan),
          "isi laporan berbeda dari acuan",
        ).toBe(true);
        const lampiranAcuan = readFileSync(join(acuan, "lampiran.md"), "utf8");
        expect(denganLabel11Des(lampiranAcuan)).toBe(lampiranAcuan);
        expect(
          body(JENIS_EMAS.lampiran).teks === lampiranAcuan,
          "lampiran berbeda dari acuan",
        ).toBe(true);

        // The money: each attempt reserved the ceiling of what it could
        // bill (`plafonUsd`), settled to what was billed, or kept it when
        // no bill came back; before each call, what was held plus that
        // ceiling stayed under the cap.
        const tabel = p.d1
          .query<{ item: string; body: string; created_at: string }>(
            "SELECT item, body, created_at FROM clinic_records WHERE order_id = ? AND kind = 'e-coba' ORDER BY created_at",
            NIRMALA,
          )
          .map((r) => {
            const c = JSON.parse(r.body) as BodyCoba;
            const h = body(JENIS_EMAS.hasil, r.item) as BodyHasil;
            return {
              item: r.item,
              terburukUsd: c.terburukUsd,
              biayaUsd: h.biayaUsd,
              dariTagihan: h.dariTagihan,
              maxTokens: c.setelan.maxTokens,
              cacheWarm: c.setelan.cacheWarm,
              lewatTarget: h.lewatTarget,
            };
          });
        let spent = 0;
        let puncak = 0;
        for (const t of tabel) {
          puncak = Math.max(puncak, spent + t.terburukUsd);
          spent += t.biayaUsd;
        }
        console.log(
          `Nirmala, langkah emas:\n${tabel
            .map(
              (t) =>
                `  ${t.item.padEnd(18)} plafon USD ${t.terburukUsd.toFixed(4)}  ${t.dariTagihan ? "ditagih" : "ditahan"} USD ${t.biayaUsd.toFixed(4)}  maxTokens ${t.maxTokens}${t.cacheWarm ? "  tembolok hangat" : ""}${t.lewatTarget ? "  >192 dtk" : ""}`,
            )
            .join("\n")}\n  total ditagih USD ${tabel
            .filter((t) => t.dariTagihan)
            .reduce((a, t) => a + t.biayaUsd, 0)
            .toFixed(
              4,
            )}; total ditahan USD ${spent.toFixed(4)}; puncak terpakai + plafon USD ${puncak.toFixed(4)}\n  waktu langkah (ms): ${steps.map((s) => s.ms).join(", ")}`,
        );
        expect(puncak).toBeLessThanOrEqual(BATAS_ORDER_EMAS_USD);
        const ledger = p.d1.query<{ status: string; held_units: number }>(
          "SELECT status, held_units FROM provider_spend WHERE kind = 'order_call'",
        );
        expect(ledger).toHaveLength(16);
        // The 11 analyst calls settled to their bills; the 5 writer calls,
        // with no bill, kept their ceilings.
        expect(ledger.filter((r) => r.status === "settled")).toHaveLength(11);
        expect(tabel.filter((t) => t.dariTagihan)).toHaveLength(11);
        expect(ledger.reduce((s, r) => s + r.held_units, 0)).toBe(
          tabel.reduce((s, t) => s + usdToUnits(t.biayaUsd), 0),
        );
      } finally {
        p.tutup();
      }
    }, 300_000);
  });

  const dirO = join(FIXTURES, ORANGE);
  describe.runIf(existsSync(join(dirO, "order.json")))("Orange", () => {
    it("no name forms record: the order waits for Yasir before any call", async () => {
      const p = await pesananEkspor(dirO, ORANGE);
      try {
        const calls: string[] = [];
        const klien = {
          analyst: async (c: { purpose: string }) => {
            calls.push(c.purpose);
            throw new Error("tidak boleh dipanggil");
          },
          chat: async (c: { purpose: string }) => {
            calls.push(c.purpose);
            throw new Error("tidak boleh dipanggil");
          },
        } as unknown as Pick<ClinicProviders, "analyst" | "chat">;
        const r = await langkahEmas(
          {
            db: p.d1.db,
            now: () => new Date("2026-12-11T01:00:00.000Z"),
            klien,
            build: BUILD,
          },
          { orderId: ORANGE, intake: p.intake },
        );
        expect(r).toMatchObject({
          kind: "failed",
          code: "emas_tanpa_bentuk_nama",
        });
        expect(calls).toEqual([]);
      } finally {
        p.tutup();
      }
    }, 120_000);
  });
});
