/**
 * The gold recipe ("emas"), PR 7a of its port to the engine: the proof
 * print of a version. Both documents of a version, the report and the
 * appendix, are printed by the real print path and opened, each on its
 * own:
 *
 * - each PDF has its own single-use print code. The code is marked for the
 *   order (the print code's own row), the version and the document
 *   (`e-cetak`, by the code's hash). The page that prints says which
 *   document it draws, and the code opens only that document of that
 *   version: a code that is stale, used, made for another version or for
 *   the other document opens nothing (`dokumenKodeCetak`), and never the
 *   released report;
 * - every print has its own proof record (`e-bukti-pdf`), by version and
 *   document. The proof of a document is its LATEST print (PR 7b, the
 *   founder's rule of 12 December 2026): a later print that failed its
 *   checks withdraws an earlier pass, so Kirim never rests on a file that
 *   a newer print of the same version showed broken.
 *
 * The checks are the new shape's (`masalahPdf`). The report's PDF must
 * open, hold sections 1 to 7 and no appendix. The appendix's PDF must open
 * and list every question of the order. Both are read from the outline
 * (bookmarks) Chromium writes from the headings (`inspectPdf`); the
 * appendix page draws each question as a heading for this. Lampiran A and
 * B are a `fakta` report's and are not looked for here. Nothing of a PDF
 * is stored, only its result.
 */
import type { SpendDb } from "../../spending/spend-ledger";
import { JUDUL_LAMPIRAN } from "../fakta-rakit";
import { parseClinicIntake } from "../intake";
import { inspectPdf, type PdfInspection } from "../proof-pdf";
import { getRecord, putRecord } from "../records";
import type { DokumenEmas, LampiranV2, LaporanV2 } from "./dokumen";
import { dokumenRilis, dokumenVersi, type VersiEmas } from "./versi";

export const JENIS_BUKTI = {
  /** A print code's mark, by the code's hash. */
  cetak: "e-cetak",
  /** A proof print's result, by version and document. */
  bukti: "e-bukti-pdf",
} as const;

/** What one print code may open. `bukti`: a document of the frozen
 * version, before any release (the founder's proof print). `rilis`: a
 * document of the released pair, for the customer's download. */
export type TandaCetak = {
  versi: string;
  dokumen: DokumenEmas;
  guna: "bukti" | "rilis";
};

export async function tandaiKodeCetak(
  db: SpendDb,
  input: { orderId: string; tokenHash: string; tanda: TandaCetak; now: Date },
): Promise<void> {
  await putRecord(db, {
    orderId: input.orderId,
    kind: JENIS_BUKTI.cetak,
    item: input.tokenHash,
    body: input.tanda,
    now: input.now,
  });
}

/**
 * The document a spent print code opens, or null. The code was spent
 * before this is asked (`spendPrintToken`: unknown, expired and used codes
 * give no order), so it opens at most one read. Then, all of:
 *
 * - the code is marked, for the document the page asks for;
 * - the order is a gold recipe order of this environment;
 * - `bukti`: the marked version is still the frozen version of the order's
 *   records;
 * - `rilis`: the marked version is the released one, and its link still
 *   works (not switched off, not expired).
 *
 * Nothing else is ever answered for a gold recipe print code: there is no
 * falling through to another report.
 */
export async function dokumenKodeCetak(
  db: SpendDb,
  input: {
    orderId: string;
    tokenHash: string;
    dokumen: DokumenEmas;
    environment: string;
    now: Date;
  },
): Promise<{ dokumen: LaporanV2 | LampiranV2; synthetic: boolean } | null> {
  const tanda = await getRecord<TandaCetak>(
    db,
    input.orderId,
    JENIS_BUKTI.cetak,
    input.tokenHash,
  );
  if (!tanda || tanda.dokumen !== input.dokumen) return null;
  const order = await db
    .prepare(
      `SELECT intake_json, mode, report_json, release_version, link_off,
              link_expires_at
       FROM orders WHERE id = ?1 AND environment = ?2`,
    )
    .bind(input.orderId, input.environment)
    .first<{
      intake_json: string | null;
      mode: string;
      report_json: string | null;
      release_version: string | null;
      link_off: number;
      link_expires_at: string | null;
    }>();
  if (!order?.intake_json) return null;
  if (parseClinicIntake(order.intake_json)?.recipe !== "emas") return null;
  const synthetic = order.mode === "synthetic";
  if (tanda.guna === "bukti") {
    const dokumen = await dokumenVersi(db, {
      orderId: input.orderId,
      versi: tanda.versi,
      dokumen: tanda.dokumen,
    });
    return dokumen ? { dokumen, synthetic } : null;
  }
  if (tanda.guna !== "rilis") return null;
  if (
    order.link_off !== 0 ||
    !order.report_json ||
    !order.link_expires_at ||
    order.link_expires_at <= input.now.toISOString() ||
    order.release_version !== tanda.versi
  )
    return null;
  const dokumen = await dokumenRilis(db, {
    orderId: input.orderId,
    row: {
      report_json: order.report_json,
      intake_json: order.intake_json,
      release_version: order.release_version,
    },
    dokumen: tanda.dokumen,
  });
  return dokumen ? { dokumen, synthetic } : null;
}

/** Review 293-N2: at most this many proof prints of one order a UTC day,
 * the founder's downloads included. Each is a Browser Run print (the
 * appendix is some 200 pages), and nothing may add cost unseen. The
 * customer's own limit (`PDF_DAILY_CAP`, counted per released report) is
 * not touched by the founder's prints. */
export const BATAS_CETAK_BUKTI_SEHARI = 20;

/** How many proof print codes were made for this order today (each proof
 * print and each download of the founder makes exactly one, before the
 * printer is asked). */
export async function cetakBuktiHariIni(
  db: SpendDb,
  orderId: string,
  now: Date,
): Promise<number> {
  const row = await db
    .prepare(
      `SELECT COUNT(*) AS n FROM clinic_records
       WHERE order_id = ?1 AND kind = ?2
         AND json_extract(body, '$.guna') = 'bukti' AND created_at >= ?3`,
    )
    .bind(orderId, JENIS_BUKTI.cetak, `${now.toISOString().slice(0, 10)}T`)
    .first<{ n: number }>();
  return row?.n ?? 0;
}

/** A heading and a question compared by their letters and digits only, so
 * a mark the page draws differently (a quotation mark, a space) never
 * hides a question that is there. */
const polos = (s: string) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "");

/** How the appendix page draws one question's heading. */
export const judulPertanyaan = (q: string) => `Pertanyaan: ${q}`;

/** The appendix's own heading, as the outline has it. */
const JUDUL_LAMPIRAN_PDF = JUDUL_LAMPIRAN.replace(/^#+\s*/, "");

/**
 * The problems of one printed document, in plain words; empty when it
 * passed. The report: it opens, sections 1 to 7 are headings, and no
 * heading is an appendix. The appendix: it opens, its heading is there,
 * and every question of the order is a heading.
 */
export function masalahPdf(
  dokumen: DokumenEmas,
  p: PdfInspection,
  pertanyaan: string[],
): string[] {
  if (!p.opens) return ["PDF tidak bisa dibuka."];
  const out: string[] = [];
  if (dokumen === "laporan") {
    for (let n = 1; n <= 7; n++)
      if (!p.outline.some((t) => new RegExp(`^${n}\\.\\s+\\S`).test(t)))
        out.push(`Bagian ${n} tidak ada di PDF laporan.`);
    if (p.outline.some((t) => /^Lampiran\b/i.test(t)))
      out.push("PDF laporan memuat lampiran.");
    return out;
  }
  if (!p.outline.some((t) => polos(t) === polos(JUDUL_LAMPIRAN_PDF)))
    out.push("Judul lampiran tidak ada di PDF lampiran.");
  const ada = new Set(p.outline.map(polos));
  const hilang = pertanyaan.filter((q) => !ada.has(polos(judulPertanyaan(q))));
  if (!pertanyaan.length)
    out.push("Daftar pertanyaan pesanan ini tidak ditemukan.");
  if (hilang.length)
    out.push(
      `PDF lampiran tidak memuat ${hilang.length} dari ${pertanyaan.length} pertanyaan, misalnya "${hilang[0]}".`,
    );
  return out;
}

/** The proof record of one document of one version. */
export type BuktiPdf = {
  versi: string;
  dokumen: DokumenEmas;
  ok: boolean;
  problems: string[];
  opens: boolean;
  pages: number;
  bytes: number;
  /** How many headings the outline holds. */
  judul: number;
  printedAt: string;
};

/** The item every proof row of one document of one version starts with
 * (a row PR 7a saved for a print that passed has exactly this item). */
export const itemBukti = (versi: string, dokumen: DokumenEmas) =>
  `${versi} ${dokumen}`;

/**
 * The proof rows of one document of one version, as SQL. `item` is the
 * bound `itemBukti`. The latest print is the row written last (`ORDER BY
 * rowid DESC LIMIT 1`).
 *
 * Never with LIKE: D1 refuses a LIKE pattern over 50 bytes ("LIKE or GLOB
 * pattern too complex"), and a version alone is 64. (PR 7a read a failed
 * proof with such a pattern; on D1 that query fails as soon as one proof
 * row exists.) The rows that start with the item and a space are those
 * between that and the item with the next character after a space ("!").
 */
export const sqlBarisBukti = (item: string) =>
  `kind = '${JENIS_BUKTI.bukti}' AND (item = ${item} OR (item > ${item} || ' ' AND item < ${item} || '!'))`;

/**
 * The proof of one document of one version: its LATEST print, passed or
 * not. Null: never printed.
 */
export async function buktiPdf(
  db: SpendDb,
  orderId: string,
  versi: string,
  dokumen: DokumenEmas,
): Promise<BuktiPdf | null> {
  const row = await db
    .prepare(
      `SELECT body FROM clinic_records
       WHERE order_id = ?1 AND ${sqlBarisBukti("?2")}
       ORDER BY rowid DESC LIMIT 1`,
    )
    .bind(orderId, itemBukti(versi, dokumen))
    .first<{ body: string }>();
  return row ? (JSON.parse(row.body) as BuktiPdf) : null;
}

/** Prints one document of one version and answers the PDF's bytes. */
export type PencetakEmas = (input: {
  orderId: string;
  versi: string;
  dokumen: DokumenEmas;
}) => Promise<Uint8Array>;

export type HasilCetak =
  /** The proof on record now (the latest print); and, when this call
   * printed, the bytes and what this very print gave (`cetakan`). */
  | { bukti: BuktiPdf; pdf: Uint8Array | null; cetakan: BuktiPdf | null }
  /** The printer failed (Browser Run down, a timeout): nothing recorded. */
  | { error: string };

/**
 * Prints and opens one document of a frozen version. A proof already on
 * record is answered as it is, unless `ulang` (a failed one is printed
 * again) or `selalu` (printed again in any case: the founder's download).
 * EVERY print is recorded, in a row of its own, so the proof on record is
 * always the latest print: one that failed after one that passed is the
 * proof from then on, until a later print passes.
 */
export async function cetakBukti(
  db: SpendDb,
  printer: PencetakEmas,
  input: {
    orderId: string;
    versi: VersiEmas;
    dokumen: DokumenEmas;
    now: Date;
    ulang?: boolean;
    selalu?: boolean;
  },
): Promise<HasilCetak> {
  const { orderId, dokumen } = input;
  const versi = input.versi.versi;
  const sudah = await buktiPdf(db, orderId, versi, dokumen);
  if (sudah && !input.selalu && (sudah.ok || !input.ulang))
    return { bukti: sudah, pdf: null, cetakan: null };
  let bytes: Uint8Array;
  try {
    bytes = await printer({ orderId, versi, dokumen });
  } catch (error) {
    return {
      error:
        error instanceof Error
          ? `${error.name}: ${error.message}`.slice(0, 200)
          : "unknown",
    };
  }
  const p = inspectPdf(bytes);
  const problems = masalahPdf(dokumen, p, input.versi.pertanyaan);
  const bukti: BuktiPdf = {
    versi,
    dokumen,
    ok: problems.length === 0,
    problems,
    opens: p.opens,
    pages: p.pages,
    bytes: p.bytes,
    judul: p.outline.length,
    printedAt: input.now.toISOString(),
  };
  // A row of its own per print (its time and a random mark), so two
  // prints never share a row and none is ever dropped.
  await putRecord(db, {
    orderId,
    kind: JENIS_BUKTI.bukti,
    item: `${itemBukti(versi, dokumen)} ${input.now.toISOString()} ${crypto.randomUUID().slice(0, 8)}`,
    body: bukti,
    now: input.now,
  });
  return {
    bukti: (await buktiPdf(db, orderId, versi, dokumen)) ?? bukti,
    pdf: bytes,
    cetakan: bukti,
  };
}
