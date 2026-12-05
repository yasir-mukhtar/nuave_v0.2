import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { makeOrder, T0 } from "../orders/orders.test-helper";
import { openFileD1 } from "../spending/sqlite-d1.test-helper";
import { getRecord, putRecord } from "./records";
import { copyClinicRecords, resumeLimitUsd, resumeSource } from "./resume";

let dir: string;
let d1: ReturnType<typeof openFileD1>;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "nuave-resume-"));
  d1 = openFileD1(join(dir, "orders.sqlite"));
});
afterEach(() => {
  d1.close();
  rmSync(dir, { recursive: true, force: true });
});

const spend = (orderId: string, usd: number, id: string) =>
  d1.db
    .prepare(
      `INSERT INTO provider_spend (id, day, status, provider, stage,
         reserved_units, held_units, created_at, settled_at, kind, order_id, test)
       VALUES (?1, '2026-12-05', 'settled', 'anthropic', 'report', ?2, ?2,
         '2026-12-05T01:00:00Z', '2026-12-05T01:00:00Z', 'order_call', ?3, 1)`,
    )
    .bind(id, Math.round(usd * 1e8), orderId)
    .run();

describe("carrying on a test order", () => {
  it("drops technical flags and failed runs, and keeps the true flags", async () => {
    const from = await makeOrder(d1.db, { now: T0 });
    const to = await makeOrder(d1.db, { now: T0 });
    const flags = [
      { kutipan: "", jenis: "tidak terbaca", alasan: "x" },
      { kutipan: "hanya ketika", jenis: 3, alasan: "y" },
    ];
    await putRecord(d1.db, {
      orderId: from,
      kind: "r-l2-recheck",
      body: { flags },
      now: T0,
    });
    await putRecord(d1.db, {
      orderId: from,
      kind: "r-l2-recheck-2-run",
      item: "1",
      body: { technical: true },
      now: T0,
    });
    await putRecord(d1.db, {
      orderId: from,
      kind: "r-held",
      body: { stage: "L2" },
      now: T0,
    });
    await copyClinicRecords(d1.db, from, to);
    expect(
      await getRecord<{ flags: unknown[] }>(d1.db, to, "r-l2-recheck"),
    ).toEqual({ flags: [flags[1]] });
    expect(await getRecord(d1.db, to, "r-l2-recheck-2-run", "1")).toBeNull();
    expect(await getRecord(d1.db, to, "r-held")).toBeNull();
  });

  it("counts the spend of the whole chain of carried-on orders", async () => {
    const first = await makeOrder(d1.db, { now: T0 });
    const second = await makeOrder(d1.db, { now: T0 });
    for (const orderId of [first, second])
      await putRecord(d1.db, {
        orderId,
        kind: "r-l1-plan",
        body: { text: "rencana" },
        now: T0,
      });
    await spend(first, 3.71, "a");
    await spend(second, 2, "b");
    await d1.db
      .prepare(
        `UPDATE orders SET state = 'failed', intake_json = ?2 WHERE id = ?1`,
      )
      .bind(
        second,
        JSON.stringify({
          pipeline: "clinic-v1",
          name: "Nirmala Dental",
          website: "https://nirmala.test/",
          area: { key: "depok", name: "Depok", googleLocationCode: 1 },
          recipe: "e5",
        }),
      )
      .run();
    const row = await d1.db
      .prepare(`SELECT order_number, email FROM orders WHERE id = ?1`)
      .bind(second)
      .first<{ order_number: string; email: string }>();
    const source = await resumeSource(d1.db, {
      orderNumber: row!.order_number,
      email: row!.email,
      mode: "synthetic",
    });
    expect(source?.spentUsd).toBeCloseTo(5.71, 6);
    expect(resumeLimitUsd(source!.spentUsd)).toBeCloseTo(4.29, 6);
  });
});
