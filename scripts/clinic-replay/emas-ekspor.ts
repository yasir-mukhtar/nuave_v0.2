/**
 * PR 7a of the gold recipe port: an exported order in a fresh local D1, as
 * the engine holds it when its report half starts, and the paid run's saved
 * answers of 8 December given back by step. Shared by the replay of the
 * founder's reading (`emas-baca.spec.ts`); `emas-langkah.spec.ts` (PR
 * 6b-1) keeps its own copy, untouched. Nothing here calls a model, and
 * nothing is paid. The fixtures folder is only read.
 */
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { JENIS_KASUS } from "../../src/lib/clinic-report/emas/kasus";
import {
  langkahEmas,
  type HasilLangkahEmas,
} from "../../src/lib/clinic-report/emas/langkah";
import { caseFingerprint } from "../../src/lib/clinic-report/fakta-case";
import {
  claimCallerReserved,
  type ClinicProviders,
} from "../../src/lib/clinic-report/providers";
import { putRecord } from "../../src/lib/clinic-report/records";
import { usdToUnits } from "../../src/lib/spending/spend-ledger";
import { openFileD1 } from "../../src/lib/spending/sqlite-d1.test-helper";
import { bacaJenis, muatKasus } from "./kasus-ekspor";

export const NIRMALA = "70bd8f53feca367a204fbf4fa5c35ef9";
export const ORANGE = "849d94f1f2c5860f402aeaaf3abad841";
/** The folder of the paid run's saved answers of 8 December. */
export const JAWABAN_8_DES = "05cd90a8179df71afb6c50709563098c5af844b7";
export const BUILD_REPLAY = "c".repeat(40);
export const NOMOR_REPLAY = "NV-REPLAY";

type Tersimpan = {
  langkah: string;
  text: string;
  cut: boolean;
  costUsd: number;
  ms: number;
  meta?: Record<string, unknown>;
};

/** The paid run's saved answers, by step, as the provider gave them. */
export function jawaban8Des(dir: string): Record<string, Tersimpan> {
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
export async function pesananEkspor(dir: string, id: string) {
  const tmp = mkdtempSync(join(tmpdir(), "nuave-emas-baca-"));
  // As D1 does, this database refuses a LIKE pattern over 50 bytes.
  const d1 = openFileD1(join(tmp, "emas.sqlite"), { d1LikeLimit: true });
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
       VALUES (?1, ?5, 'test', 'uji@contoh.test', 'replay', 'https://replay.test/',
               'live', 'production', 'reporting', ?2, ?3, ?2, ?3, ?4)`,
    )
    .bind(
      id,
      order.started_at,
      "2026-12-31T00:00:00.000Z",
      // The order's row names the gold recipe, as the test entry stores it
      // for such an order; the export's own intake is what the step gets.
      JSON.stringify({ ...JSON.parse(order.intake_json), recipe: "emas" }),
      NOMOR_REPLAY,
    )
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
    startedAt: order.started_at,
    tutup() {
      d1.close();
      rmSync(tmp, { recursive: true, force: true });
    },
  };
}

/**
 * The engine's step, one cron run at a time, fed the saved answers of 8
 * December through fake clients that claim each attempt's ledger row as
 * the live ones do. Returns how the run ended and how many calls each step
 * made.
 */
export async function jalankan8Des(
  p: Awaited<ReturnType<typeof pesananEkspor>>,
  dir: string,
  orderId: string,
): Promise<{
  akhir: HasilLangkahEmas;
  panggilan: number[];
  jam: Date;
}> {
  const saved = jawaban8Des(dir);
  let jam = new Date("2026-12-11T01:00:00.000Z");
  let sent = 0;
  const jalan = async (
    klien: "analyst" | "chat",
    call: { purpose: string; reserved?: { id: string; boundUsd: number } },
  ) => {
    await claimCallerReserved(
      call.reserved!,
      klien === "analyst" ? "anthropic" : "cheaper-inference",
      0,
    );
    const s = saved[call.purpose.replace(/^resep-/, "")];
    sent += 1;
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
  const panggilan: number[] = [];
  let akhir: HasilLangkahEmas = { kind: "progress", did: "" };
  for (let i = 0; i < 40; i++) {
    const before = sent;
    akhir = await langkahEmas(
      { db: p.d1.db, now: () => jam, klien, build: BUILD_REPLAY },
      { orderId, intake: p.intake },
    );
    panggilan.push(sent - before);
    jam = new Date(jam.getTime() + 61_000);
    if (akhir.kind !== "progress") break;
  }
  return { akhir, panggilan, jam };
}
