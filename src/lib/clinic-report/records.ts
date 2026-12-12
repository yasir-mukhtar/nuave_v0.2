/**
 * Spec 029 R-19: D1 access for `clinic_records` (migration 18). A record is
 * written once: a second write of the same piece is ignored, so a step that
 * runs twice never changes what was saved.
 */
import type { SpendDb, SpendStatement } from "../spending/spend-ledger";

/** D1 keeps a row up to about 2 MB; a body is cut well below that. */
export const MAX_RECORD_CHARS = 1_500_000;

export type ClinicRecord = {
  kind: string;
  item: string;
  body: string;
  cost_usd: number;
  ms: number;
  created_at: string;
};

export async function putRecord(
  db: SpendDb,
  input: Parameters<typeof recordStatement>[1],
): Promise<void> {
  await recordStatement(db, input).run();
}

/** `putRecord`'s write as a statement, to run in a D1 batch with others
 * (gold recipe port, PR 6b-1: an answer and the settling of its bill). */
export function recordStatement(
  db: SpendDb,
  input: {
    orderId: string;
    kind: string;
    item?: string;
    body: unknown;
    costUsd?: number;
    ms?: number;
    now: Date;
  },
): SpendStatement {
  const text = JSON.stringify(input.body);
  return db
    .prepare(
      `INSERT OR IGNORE INTO clinic_records
         (order_id, kind, item, body, cost_usd, ms, created_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`,
    )
    .bind(
      input.orderId,
      input.kind,
      input.item ?? "",
      text.length > MAX_RECORD_CHARS
        ? JSON.stringify({ cut: true, start: text.slice(0, MAX_RECORD_CHARS) })
        : text,
      input.costUsd ?? 0,
      Math.round(input.ms ?? 0),
      input.now.toISOString(),
    );
}

export async function getRecord<T>(
  db: SpendDb,
  orderId: string,
  kind: string,
  item = "",
): Promise<T | null> {
  const row = await db
    .prepare(
      `SELECT body FROM clinic_records
       WHERE order_id = ?1 AND kind = ?2 AND item = ?3`,
    )
    .bind(orderId, kind, item)
    .first<{ body: string }>();
  return row ? (JSON.parse(row.body) as T) : null;
}

/** The items saved for one kind (no bodies). */
export async function recordItems(
  db: SpendDb,
  orderId: string,
  kind: string,
): Promise<string[]> {
  const { results } = await db
    .prepare(
      `SELECT item FROM clinic_records WHERE order_id = ?1 AND kind = ?2
       ORDER BY item`,
    )
    .bind(orderId, kind)
    .all<{ item: string }>();
  return results.map((r) => r.item);
}

export async function listRecords<T>(
  db: SpendDb,
  orderId: string,
  kind: string,
): Promise<Array<{ item: string; body: T }>> {
  const { results } = await db
    .prepare(
      `SELECT item, body FROM clinic_records
       WHERE order_id = ?1 AND kind = ?2 ORDER BY item`,
    )
    .bind(orderId, kind)
    .all<{ item: string; body: string }>();
  return results.map((r) => ({ item: r.item, body: JSON.parse(r.body) as T }));
}

/** When the first record of a kind was saved, or null when there is none. */
export async function firstRecordAt(
  db: SpendDb,
  orderId: string,
  kind: string,
): Promise<Date | null> {
  const row = await db
    .prepare(
      `SELECT MIN(created_at) AS at FROM clinic_records
       WHERE order_id = ?1 AND kind = ?2`,
    )
    .bind(orderId, kind)
    .first<{ at: string | null }>();
  return row?.at ? new Date(row.at) : null;
}

/** When the latest record of any of these kinds was saved, or null. */
export async function lastRecordAt(
  db: SpendDb,
  orderId: string,
  kinds: string[],
): Promise<Date | null> {
  const marks = kinds.map((_, i) => `?${i + 2}`).join(", ");
  const row = await db
    .prepare(
      `SELECT MAX(created_at) AS at FROM clinic_records
       WHERE order_id = ?1 AND kind IN (${marks})`,
    )
    .bind(orderId, ...kinds)
    .first<{ at: string | null }>();
  return row?.at ? new Date(row.at) : null;
}

/** Spec 029: the data steps are done; the report steps (Part B) follow. */
export async function moveClinicOrderToReporting(
  db: SpendDb,
  orderId: string,
): Promise<boolean> {
  const result = await db
    .prepare(
      `UPDATE orders SET state = 'reporting'
       WHERE id = ?1 AND state = 'running'`,
    )
    .bind(orderId)
    .run();
  return result.meta?.changes === 1;
}
