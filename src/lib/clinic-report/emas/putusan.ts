/**
 * The gold recipe ("emas"), PR 7b of its port to the engine: the founder's
 * verdict on a frozen version of a finished report, "layak kirim" or
 * "belum", with an optional note.
 *
 * A verdict belongs to ONE version: its rows are addressed by the version
 * (`e-putusan`), so a new version has none. The first verdict on a version
 * is kept as it was given (item: the version). A later change is recorded
 * beside it (item: the version and its place in the row of changes), never
 * over it. The current verdict is the last one recorded. A verdict can be
 * given or changed only while the order waits with its finished report
 * and nothing of it is released: the write itself checks that.
 *
 * The verdict is one of Kirim's three conditions (`kirim.ts`), and the
 * fact checker's flags are shown only once a verdict on the version exists
 * (`kartu.ts`). It never changes the report.
 */
import type { SpendDb } from "../../spending/spend-ledger";

export const JENIS_PUTUSAN = "e-putusan";

export type Putusan = "layak" | "belum";

/** One verdict as recorded. */
export type CatatanPutusan = {
  versi: string;
  putusan: Putusan;
  /** The founder's own note; null: none. */
  catatan: string | null;
  at: string;
};

/** The longest note kept, in characters. */
export const PANJANG_CATATAN = 1000;

export const putusanDari = (v: unknown): Putusan | null =>
  v === "layak" || v === "belum" ? v : null;

/** The note as it is kept: trimmed, null when empty. `undefined`: not a
 * note (not text, or longer than `PANJANG_CATATAN`). */
export function catatanDari(v: unknown): string | null | undefined {
  if (v === undefined || v === null) return null;
  if (typeof v !== "string") return undefined;
  const s = v.trim();
  if (s.length > PANJANG_CATATAN) return undefined;
  return s || null;
}

/** A version: 64 hex characters. */
const VERSI = /^[0-9a-f]{64}$/;

/**
 * The verdicts on one version, as SQL: the rows whose item is the version
 * (`?n`) or the version, a space and a place. `param` is the bound
 * version.
 *
 * Never with LIKE: D1 refuses a LIKE pattern over 50 bytes ("LIKE or GLOB
 * pattern too complex"), and a version alone is 64. The rows that start
 * with the version and a space are those between that and the version
 * with the next character after a space ("!").
 */
export const sqlBarisPutusan = (param: string) =>
  `kind = '${JENIS_PUTUSAN}' AND (item = ${param} OR (item > ${param} || ' ' AND item < ${param} || '!'))`;

/** Every verdict on a version, in the order given. */
export async function riwayatPutusan(
  db: SpendDb,
  orderId: string,
  versi: string,
): Promise<CatatanPutusan[]> {
  if (!VERSI.test(versi)) return [];
  const { results } = await db
    .prepare(
      `SELECT body FROM clinic_records
       WHERE order_id = ?1 AND ${sqlBarisPutusan("?2")}
       ORDER BY rowid`,
    )
    .bind(orderId, versi)
    .all<{ body: string }>();
  return results.flatMap((r) => {
    const b = JSON.parse(r.body) as Partial<CatatanPutusan> | null;
    const putusan = putusanDari(b?.putusan);
    // A row that is no verdict counts as "belum": it can only close Kirim.
    return [
      {
        versi,
        putusan: putusan ?? "belum",
        catatan: typeof b?.catatan === "string" && b.catatan ? b.catatan : null,
        at: typeof b?.at === "string" ? b.at : "",
      },
    ];
  });
}

/** The founder's verdict on a version: the first given, the current one
 * (the last recorded), and how many were recorded. Null: none. */
export async function putusanVersi(
  db: SpendDb,
  orderId: string,
  versi: string,
): Promise<{
  pertama: CatatanPutusan;
  sekarang: CatatanPutusan;
  jumlah: number;
} | null> {
  const semua = await riwayatPutusan(db, orderId, versi);
  if (!semua.length) return null;
  return {
    pertama: semua[0],
    sekarang: semua[semua.length - 1],
    jumlah: semua.length,
  };
}

/**
 * Records a verdict on a version. One statement: the row is written only
 * while the order is a gold recipe order that waits with its finished
 * report and has nothing released, and only for a version that is frozen.
 * The first verdict takes the version as its item; each later one takes
 * the next place, so none is ever written over another. True when this
 * call recorded it.
 */
export async function catatPutusan(
  db: SpendDb,
  input: {
    orderId: string;
    versi: string;
    putusan: Putusan;
    catatan: string | null;
    now: Date;
  },
): Promise<boolean> {
  if (!VERSI.test(input.versi)) return false;
  const at = input.now.toISOString();
  const body: CatatanPutusan = {
    versi: input.versi,
    putusan: input.putusan,
    catatan: input.catatan,
    at,
  };
  const result = await db
    .prepare(
      `INSERT OR IGNORE INTO clinic_records
         (order_id, kind, item, body, cost_usd, ms, created_at)
       SELECT ?1, '${JENIS_PUTUSAN}',
              CASE WHEN n.n = 0 THEN ?2
                   ELSE ?2 || ' ' || printf('%06d', n.n) END,
              ?3, 0, 0, ?4
       FROM (SELECT COUNT(*) AS n FROM clinic_records
             WHERE order_id = ?1 AND ${sqlBarisPutusan("?2")}) AS n
       WHERE EXISTS (SELECT 1 FROM orders
                     WHERE id = ?1 AND state = 'reporting'
                       AND release_status = 'awaiting'
                       AND release_reason = 'report_done'
                       AND release_version IS NULL
                       AND COALESCE(CASE WHEN json_valid(intake_json)
                             THEN json_extract(intake_json, '$.recipe') END, '')
                           = 'emas')
         AND EXISTS (SELECT 1 FROM clinic_records
                     WHERE order_id = ?1 AND kind = 'e-versi' AND item = ?2)`,
    )
    .bind(input.orderId, input.versi, JSON.stringify(body), at)
    .run();
  return result.meta?.changes === 1;
}
