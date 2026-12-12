// @vitest-environment node
/**
 * Gold recipe port, PR 6b-1: the one statement that reserves a paid call
 * (`orderCallStatement`), with the cap the gold recipe adds: the order's
 * calls together may not pass it, whatever the order's hold, and a row is
 * named after its attempt, so it is reserved for once. Without a cap the
 * statement is the one every paid call has always used
 * (`reserveOrderCall`, whose own tests are in `spend-ledger.test.ts`).
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { openFileD1 } from "./sqlite-d1.test-helper";
import {
  orderCallStatement,
  settleOrderCall,
  usdToUnits,
} from "./spend-ledger";

const ORDER = "o-cap";
const AT = new Date("2026-12-02T03:00:00.000Z");
let dir: string;
let d1: ReturnType<typeof openFileD1>;

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), "nuave-ledger-cap-"));
  d1 = openFileD1(join(dir, "orders.sqlite"));
  await d1.db
    .prepare(
      `INSERT INTO orders (id, payment_kind, email, business_name, website,
         mode, environment, state, created_at, expires_at, deadline_at)
       VALUES (?1, 'test', 'uji@contoh.test', 'Klinik', 'https://klinik.test/',
               'live', 'production', 'reporting', ?2, ?3, ?3)`,
    )
    .bind(ORDER, AT.toISOString(), "2026-12-31T00:00:00.000Z")
    .run();
  // A hold Lanjutkan raised to USD 20, and USD 9.90 already spent.
  for (const [id, kind, usd] of [
    ["hold", "order_hold", 20],
    ["data", "order_call", 9.9],
  ] as const)
    await d1.db
      .prepare(
        `INSERT INTO provider_spend (id, day, status, provider, stage,
           reserved_units, held_units, created_at, kind, order_id, test)
         VALUES (?1, '2026-12-02', ?2, 'p', ?3, ?4, ?4, ?5, ?3, ?6, 1)`,
      )
      .bind(
        id,
        kind === "order_hold" ? "reserved" : "settled",
        kind,
        usdToUnits(usd),
        AT.toISOString(),
        ORDER,
      )
      .run();
});
afterEach(() => {
  d1.close();
  rmSync(dir, { recursive: true, force: true });
});

const reserve = (id: string, usd: number, capUsd?: number) =>
  orderCallStatement(d1.db, {
    id,
    orderId: ORDER,
    provider: "p",
    stage: "report",
    states: ["reporting"],
    units: usdToUnits(usd),
    at: AT,
    ...(capUsd === undefined ? {} : { capUnits: usdToUnits(capUsd) }),
  }).run();
const ids = () =>
  d1
    .query<{
      id: string;
    }>("SELECT id FROM provider_spend WHERE kind = 'order_call' ORDER BY id")
    .map((r) => r.id);

describe("orderCallStatement", () => {
  it("with a cap: the order's calls together stay under it, whatever the hold", async () => {
    expect((await reserve("a1", 0.2, 10)).meta?.changes).toBe(0);
    expect((await reserve("a1", 0.1, 10)).meta?.changes).toBe(1);
    expect(ids()).toEqual(["a1", "data"]);
  });

  it("with a cap: a row named after an attempt is written once", async () => {
    expect((await reserve("a1", 0.01, 10)).meta?.changes).toBe(1);
    expect((await reserve("a1", 0.01, 10)).meta?.changes).toBe(0);
    expect(ids()).toEqual(["a1", "data"]);
  });

  it("without a cap, only the hold bounds it, as before", async () => {
    expect((await reserve("b1", 0.2)).meta?.changes).toBe(1);
    expect((await reserve("b2", 10)).meta?.changes).toBe(0);
  });

  it("settles a row to what was billed", async () => {
    await reserve("a1", 0.1, 10);
    await settleOrderCall(d1.db, {
      id: "a1",
      orderId: ORDER,
      actualUsd: 0.04,
      now: AT,
    });
    expect(
      d1.query("SELECT status, held_units FROM provider_spend WHERE id = 'a1'"),
    ).toEqual([{ status: "settled", held_units: usdToUnits(0.04) }]);
  });
});
