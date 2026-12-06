import type { SpendDb } from "../spending/spend-ledger";
import type { HasilR08 } from "./fakta-report";
import type { ProofRecord } from "./proof-pdf";
import { putRecord } from "./records";
import { reportRecord } from "./release";

/** An R-08 result with no problem. */
export const PASSED_R08: HasilR08 = {
  passed: true,
  problems: [],
  fixes: [],
  notes: [],
  dropped: [],
  undone: [],
  saran: [],
  stages: { L1: 0, L3: 0, L5: 0 },
};

/** The `report-pdf` record of a PDF that opened with both appendices. */
export function openedPdf(now: Date): ProofRecord {
  return {
    opens: true,
    pages: 12,
    outline: ["Lampiran A. Cara kerja", "Lampiran B. Pertanyaan"],
    appendices: { a: true, b: true },
    bytes: 40_000,
    ok: true,
    problems: [],
    printedAt: now.toISOString(),
  };
}

/**
 * Spec 032 R-08 (PR E2), for tests that start from a saved report (or from
 * the E5 report half a `fakta` order still runs): gives the saved report a
 * passing R-08 result when it has none, and records its PDF as printed and
 * opened. Returns the version, which the R-08 result changes.
 */
export async function passChecks(
  db: SpendDb,
  orderId: string,
  now: Date,
  options: { pdf?: ProofRecord | null } = {},
): Promise<string> {
  const row = await db
    .prepare(
      `SELECT body FROM clinic_records
       WHERE order_id = ?1 AND kind = 'report' AND item = ''`,
    )
    .bind(orderId)
    .first<{ body: string }>();
  if (!row) throw new Error("no report record");
  const body = JSON.parse(row.body) as { periksa?: unknown };
  if (!body.periksa) {
    body.periksa = PASSED_R08;
    await db
      .prepare(
        `UPDATE clinic_records SET body = ?2
         WHERE order_id = ?1 AND kind = 'report' AND item = ''`,
      )
      .bind(orderId, JSON.stringify(body))
      .run();
  }
  const version = (await reportRecord(db, orderId))!.version;
  const pdf = options.pdf === undefined ? openedPdf(now) : options.pdf;
  if (pdf)
    await putRecord(db, {
      orderId,
      kind: "report-pdf",
      item: version,
      body: pdf,
      now,
    });
  return version;
}
