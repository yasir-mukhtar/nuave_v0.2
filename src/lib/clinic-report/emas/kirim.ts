/**
 * The gold recipe ("emas"), PR 7b of its port to the engine: Kirim. The
 * founder's accepted rule (12 December 2026): a gold recipe report can be
 * sent only when all three hold.
 *
 * 1. READY passed the report (SIAP DIBACA, with or without the editor),
 *    and its version is frozen (`versi.ts`).
 * 2. Both PDFs of that version were printed and opened, and the LATEST
 *    proof print of each passed (`bukti-pdf.ts`): a later proof print
 *    that failed withdraws an earlier pass. Since PR 8 (the founder, 14
 *    December 2026) a proof passes when a real PDF reader opens it whole
 *    with at least one page; its content is only a note. A download never
 *    withdraws a proof. And when a proof print of the version failed at
 *    the printer or did not open, the founder may choose "Kirim tanpa PDF"
 *    for it (`pilihTanpaPdf`): the version is then sent without passing
 *    PDFs, with the same email (the two web links).
 * 3. The founder's current verdict on that version is "layak kirim"
 *    (`putusan.ts`).
 *
 * A skipped extra step is shown on the card before the verdict and is no
 * condition. A report "not counted as a result of the clinic test" may
 * still be sent; the card keeps saying so. The fact checker's flags are no
 * condition either: they never hold a report.
 *
 * `rilisEmas` releases exactly the version the card showed, in ONE write
 * that checks all of it again (the order still waits with its finished
 * report, nothing is released yet, the frozen rows of that version, the
 * verdict, both proofs or the choice to send without PDFs), in the shape
 * `RilisEmas` (versi.ts) writes down:
 * the report on the order's row, the released version, and the link made
 * once. The appendix stays in the row the freeze wrote. Nothing but this
 * write releases a gold recipe report: the automatic delivery never does
 * (`deliverClinicReport` in runner.ts). The email is the release sender's
 * (`sendReleasedClinicReport`), with one key on every try.
 */
import { newLinkSecret, sha256Hex } from "../../orders/link-secret";
import type { SpendDb } from "../../spending/spend-ledger";
import { parseClinicIntake } from "../intake";
import { itemBukti, JENIS_BUKTI, sqlBarisBukti } from "./bukti-pdf";
import { DOKUMEN_EMAS, type DokumenEmas } from "./dokumen";
import { sqlBarisPutusan, type Putusan } from "./putusan";
import { bacaanEmas, JENIS_VERSI, lampiranVersi, STATUS_SIAP } from "./versi";

/** What Kirim's gate looks at, each read where it lives. */
export type BahanSyarat = {
  /** A finished report is on record (READY passed it or held it). */
  ada: boolean;
  /** The order is in `reporting`, waits for the founder, and waits with a
   * finished report (`report_done`). */
  menunggu: boolean;
  /** A version of it is released and its email is not accepted yet: the
   * order still waits, for Kirim again or Tutup. */
  dilepas: boolean;
  /** Its link was switched off. */
  tautanMati: boolean;
  /** READY passed. */
  siap: boolean;
  /** The frozen version; null: none. */
  versi: string | null;
  /** The appendix row of the version holds the version's own text. */
  lampiranUtuh: boolean;
  /** The latest proof print of each document; null: never printed.
   * `gagalCetak`: the printer failed (PR 8). */
  pdf: Record<DokumenEmas, { ok: boolean; gagalCetak?: boolean } | null>;
  /** PR 8: the founder chose to send this version without PDFs. */
  tanpaPdf: boolean;
  /** The founder's current verdict on the version; null: none. */
  putusan: Putusan | null;
};

/**
 * What still stands between this report and Kirim, each as a sentence for
 * the founder; empty when Kirim is open. For a version that is released
 * and waits for its email nothing is listed: the card says so itself.
 */
export function syaratKirim(b: BahanSyarat): string[] {
  if (b.dilepas) return [];
  if (!b.ada) return ["Belum ada laporan yang selesai."];
  if (!b.siap) return ["Laporan ini ditahan mesin."];
  const out: string[] = [];
  if (!b.menunggu) out.push("Pesanan ini tidak sedang menunggu Anda.");
  if (b.tautanMati) out.push("Tautan pesanan ini sudah dimatikan.");
  if (!b.versi) return [...out, "Versi laporan ini belum ada."];
  if (!b.lampiranUtuh)
    out.push("Lampiran versi ini hilang atau berubah sesudah dibekukan.");
  // A document's name is the word the card uses for it. The choice to
  // send without PDFs stands for both (PR 8).
  if (!b.tanpaPdf)
    for (const d of DOKUMEN_EMAS) {
      const p = b.pdf[d];
      if (!p) out.push(`PDF ${d} versi ini belum dicetak.`);
      else if (p.gagalCetak)
        out.push(`PDF ${d} versi ini gagal dicetak pada percobaan terakhir.`);
      else if (!p.ok) out.push(`Cetakan terakhir PDF ${d} tidak bisa dibuka.`);
    }
  if (!b.putusan) out.push("Putusan Anda untuk versi ini belum ada.");
  else if (b.putusan !== "layak")
    out.push('Putusan Anda untuk versi ini masih "belum".');
  return out;
}

/** The gate on the card: whether Kirim is open, and what is missing. */
export type GerbangKirim = { bisa: boolean; kurang: string[] };

export function gerbangKirim(b: BahanSyarat): GerbangKirim {
  const kurang = syaratKirim(b);
  return { bisa: !b.dilepas && kurang.length === 0, kurang };
}

export type HasilRilis =
  /** This call released the version: saved, with its link made. */
  | "released"
  /** The same version was released before: the same link and email. */
  | "already_released"
  /** The version named is not the frozen version of the report now. */
  | "version_changed"
  /** The gate is not passed, or there is nothing to release. */
  | "not_ready";

/** The stored recipe of an order row, in SQL. */
const RESEP_SQL = `COALESCE(CASE WHEN json_valid(intake_json)
  THEN json_extract(intake_json, '$.recipe') END, '')`;

/** The link of a released report works 12 months, as any report's. */
function akhirTautan(now: Date): Date {
  const ends = new Date(now);
  ends.setUTCMonth(ends.getUTCMonth() + 12);
  return ends;
}

/**
 * Kirim for a gold recipe order: releases exactly the version named, once.
 *
 * Read first, in code: the report's records still belong together and
 * READY passed them, their frozen version is the one named, and the
 * appendix row of that version holds the very text it was reckoned with
 * (a pair is whole or not released: review 293-N1).
 *
 * Then ONE write, which checks everything again where it can be checked
 * in the database: the order is a gold recipe order in `reporting` that
 * waits with `report_done`, has no report and no released version on its
 * row and a link that is not switched off; the summary record still has
 * a READY status that passed and the body and appendix hashes the version
 * was made from; both frozen rows of the version are there, the appendix
 * one with the version's appendix hash; the LATEST verdict on the version
 * is "layak"; and the LATEST proof print of each document of the version
 * passed, or the founder chose to send this version without PDFs (PR 8).
 * A verdict or a print recorded in between is therefore never overridden.
 *
 * The write puts the report (never the appendix) on the order's row with
 * the released version, and makes the link secret once: its hash for the
 * pages, and the secret itself until the email is accepted
 * (`release_link_pending`). A second call, a double click or a retry finds
 * the version released and changes nothing.
 */
export async function rilisEmas(
  db: SpendDb,
  input: { orderId: string; version: string; now: Date },
): Promise<HasilRilis> {
  const sudah = async (): Promise<HasilRilis> => {
    const row = await db
      .prepare(
        `SELECT state, release_status, release_version, intake_json
         FROM orders WHERE id = ?1`,
      )
      .bind(input.orderId)
      .first<{
        state: string;
        release_status: string | null;
        release_version: string | null;
        intake_json: string | null;
      }>();
    if (!row?.release_version) return "not_ready";
    if (parseClinicIntake(row.intake_json)?.recipe !== "emas")
      return "not_ready";
    if (row.release_version !== input.version) return "version_changed";
    return row.state === "reporting" && row.release_status === "awaiting"
      ? "already_released"
      : "not_ready";
  };
  if (!/^[0-9a-f]{64}$/.test(input.version)) return sudah();
  const b = await bacaanEmas(db, input.orderId);
  if (b.kind !== "siap" || !b.versi) return "not_ready";
  if (b.versi.versi !== input.version) return "version_changed";
  const laporan = b.versi.laporan;
  if (
    (await lampiranVersi(
      db,
      input.orderId,
      laporan.version,
      laporan.appendix.sha256,
    )) === null
  )
    return "not_ready";
  const secret = newLinkSecret();
  const terakhir = (dokumen: DokumenEmas, param: string) =>
    `(SELECT json_extract(body, '$.ok') FROM clinic_records
       WHERE order_id = ?1 AND ${sqlBarisBukti(param)}
       ORDER BY rowid DESC LIMIT 1) = 1`;
  const result = await db
    .prepare(
      `UPDATE orders
       SET report_json = ?3, completed_at = ?4, link_expires_at = ?5,
           link_hash = ?6, release_link_pending = ?7, release_version = ?2
       WHERE id = ?1 AND state = 'reporting' AND release_status = 'awaiting'
         AND release_reason = 'report_done' AND report_json IS NULL
         AND release_version IS NULL AND link_off = 0
         AND ${RESEP_SQL} = 'emas'
         AND EXISTS (SELECT 1 FROM clinic_records
                     WHERE order_id = ?1 AND kind = 'e-laporan' AND item = ''
                       AND json_extract(body, '$.status') IN (${STATUS_SIAP.map((s) => `'${s}'`).join(", ")})
                       AND json_extract(body, '$.isiSha') = ?8
                       AND json_extract(body, '$.lampiranSha') = ?9)
         AND EXISTS (SELECT 1 FROM clinic_records
                     WHERE order_id = ?1 AND kind = '${JENIS_VERSI.versi}'
                       AND item = ?2)
         AND EXISTS (SELECT 1 FROM clinic_records
                     WHERE order_id = ?1 AND kind = '${JENIS_VERSI.lampiran}'
                       AND item = ?2
                       AND json_extract(body, '$.sha256') = ?9)
         AND (SELECT json_extract(body, '$.putusan') FROM clinic_records
              WHERE order_id = ?1 AND ${sqlBarisPutusan("?2")}
              ORDER BY rowid DESC LIMIT 1) = 'layak'
         AND ((${terakhir("laporan", "?10")}
               AND ${terakhir("lampiran", "?11")})
              OR EXISTS (SELECT 1 FROM clinic_records
                         WHERE order_id = ?1
                           AND kind = '${JENIS_BUKTI.tanpaPdf}'
                           AND item = ?2))`,
    )
    .bind(
      input.orderId,
      input.version,
      // The report only, in the shape the readers take (`laporanRilis`).
      JSON.stringify({
        kind: laporan.kind,
        version: laporan.version,
        title: laporan.title,
        markdown: laporan.markdown,
        overview: laporan.overview,
        appendix: { sha256: laporan.appendix.sha256 },
      }),
      input.now.toISOString(),
      akhirTautan(input.now).toISOString(),
      await sha256Hex(secret),
      secret,
      b.rakitan.isiSha,
      b.rakitan.lampiranSha,
      itemBukti(input.version, "laporan"),
      itemBukti(input.version, "lampiran"),
    )
    .run();
  if (result.meta?.changes === 1) return "released";
  return sudah();
}
