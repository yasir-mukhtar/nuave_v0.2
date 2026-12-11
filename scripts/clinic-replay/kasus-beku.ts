/**
 * An exported order's data records in a fresh local D1, frozen as the
 * engine freezes them (`caseFingerprint`), and the gold recipe's case read
 * back through the fingerprint (`kasusDariBeku`): the case the engine
 * would build for that order. For the replay specs only; nothing is
 * written outside a temporary folder.
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  JENIS_KASUS,
  kasusDariBeku,
  type KasusEmas,
} from "../../src/lib/clinic-report/emas/kasus";
import { caseFingerprint } from "../../src/lib/clinic-report/fakta-case";
import { putRecord } from "../../src/lib/clinic-report/records";
import { openFileD1 } from "../../src/lib/spending/sqlite-d1.test-helper";
import { bacaJenis, muatKasus } from "./kasus-ekspor";

export async function kasusEksporBeku(
  dir: string,
  id: string,
): Promise<KasusEmas> {
  const tmp = mkdtempSync(join(tmpdir(), "nuave-emas-beku-"));
  const d1 = openFileD1(join(tmp, "beku.sqlite"));
  try {
    const order = bacaJenis(dir, "order")[0] as unknown as {
      intake_json: string;
      started_at?: string;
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
    const now = new Date("2026-12-11T00:00:00.000Z");
    await putRecord(d1.db, {
      orderId: id,
      kind: "case-frozen",
      body: await caseFingerprint(d1.db, id, now),
      now,
    });
    return await kasusDariBeku(d1.db, {
      orderId: id,
      intake: muatKasus(dir, id).intake,
      startedAt: order.started_at ?? "",
    });
  } finally {
    d1.close();
    rmSync(tmp, { recursive: true, force: true });
  }
}
