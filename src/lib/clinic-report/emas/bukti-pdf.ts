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
 * - every proof print ("Cetak dan periksa kedua PDF") has its own proof
 *   record (`e-bukti-pdf`), by version and document, and the proof of a
 *   document is its LATEST proof print (PR 7b).
 *
 * PR 8 (the founder, 14 December 2026):
 *
 * - the proof is printed with the customer's own print settings
 *   (`emasPdfRequest`), and it passes when a real PDF reader opens the
 *   whole file with at least one page (`bukaPdf`). That is the one
 *   condition of Kirim on a PDF. What the old check required, the seven
 *   sections and every question in the outline, is now a note on the card
 *   (`catatanIsiPdf`), and when the PDF has no outline the note says that
 *   the content was not checked;
 * - a printer that fails (Browser Run down, a timeout) is recorded as a
 *   proof that did not open, so the card can say so and offer "Kirim tanpa
 *   PDF" for the version (`pilihTanpaPdf`);
 * - the founder's download ("Unduh PDF") has a record of its own
 *   (`e-unduh-pdf`) and never withdraws a proof; the card shows the latest
 *   download that failed;
 * - the founder's daily print limit is counted per document print.
 *
 * Nothing of a PDF is stored, only its result.
 */
import type { SpendDb } from "../../spending/spend-ledger";
import { JUDUL_LAMPIRAN } from "../fakta-rakit";
import { parseClinicIntake } from "../intake";
import { getRecord, putRecord } from "../records";
import { bukaPdf, type PdfTerbuka } from "./buka-pdf";
import type { DokumenEmas, LampiranV2, LaporanV2 } from "./dokumen";
import { dokumenRilis, dokumenVersi, type VersiEmas } from "./versi";

export const JENIS_BUKTI = {
  /** A print code's mark, by the code's hash. */
  cetak: "e-cetak",
  /** A proof print's result, by version and document. */
  bukti: "e-bukti-pdf",
  /** PR 8: a download's result, by version and document. Never a proof. */
  unduh: "e-unduh-pdf",
  /** PR 8: the founder chose to send this version without PDFs, by
   * version. Written once. */
  tanpaPdf: "e-tanpa-pdf",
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
 * appendix is some 200 pages), and nothing may add cost unseen. Counted
 * per document print (PR 8): the limit is checked again before each of
 * the two prints of one click, so a click at 19 prints one document and
 * stops. The customer's own limit (`PDF_DAILY_CAP`, counted per released
 * report) is not touched by the founder's prints. */
export const BATAS_CETAK_BUKTI_SEHARI = 20;

/** How many proof print codes were made for this order today (each
 * document print of the founder, proof or download, makes exactly one,
 * before the printer is asked). */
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
 * Notes on the content of one printed document, in plain words; empty
 * when nothing was found missing. Never a condition (the founder, 14
 * December 2026): the PDF passes when it opens. Read from the outline
 * (bookmarks), when the PDF has one: the report's sections 1 to 7 are
 * headings and no heading is an appendix; the appendix's heading and every
 * question of the order are headings. A PDF with no outline (the
 * customer's print settings write none) gets one note: its content was
 * not checked.
 */
export function catatanIsiPdf(
  dokumen: DokumenEmas,
  outline: string[] | null,
  pertanyaan: string[],
): string[] {
  if (!outline)
    return [
      "Isi PDF ini tidak diperiksa karena PDF-nya tidak punya daftar isi. Bagian dan pertanyaannya tidak bisa dicocokkan.",
    ];
  const out: string[] = [];
  if (dokumen === "laporan") {
    for (let n = 1; n <= 7; n++)
      if (!outline.some((t) => new RegExp(`^${n}\\.\\s+\\S`).test(t)))
        out.push(`Bagian ${n} tidak ada di daftar isi PDF laporan.`);
    if (outline.some((t) => /^Lampiran\b/i.test(t)))
      out.push("Daftar isi PDF laporan memuat lampiran.");
    return out;
  }
  if (!outline.some((t) => polos(t) === polos(JUDUL_LAMPIRAN_PDF)))
    out.push("Judul lampiran tidak ada di daftar isi PDF lampiran.");
  const ada = new Set(outline.map(polos));
  const hilang = pertanyaan.filter((q) => !ada.has(polos(judulPertanyaan(q))));
  if (!pertanyaan.length)
    out.push("Daftar pertanyaan pesanan ini tidak ditemukan.");
  if (hilang.length)
    out.push(
      `Daftar isi PDF lampiran tidak memuat ${hilang.length} dari ${pertanyaan.length} pertanyaan, misalnya "${hilang[0]}".`,
    );
  return out;
}

/** The proof record of one document of one version. */
export type BuktiPdf = {
  versi: string;
  dokumen: DokumenEmas;
  /** PR 8: the PDF opened in a real PDF reader, whole, with at least one
   * page (`bukaPdf`). The one condition of Kirim on a PDF. */
  ok: boolean;
  /** Why it did not pass, in plain words; empty when it passed. */
  problems: string[];
  /** PR 8: notes on its content (`catatanIsiPdf`), never a condition. A
   * record from before PR 8 has none. */
  catatan?: string[];
  opens: boolean;
  /** PR 8: the printer failed (Browser Run down, a timeout): no PDF came
   * back. A record from before PR 8 never says so. */
  gagalCetak?: boolean;
  /** What the printer or the reader said, in short; null when it passed. */
  galat?: string | null;
  pages: number;
  bytes: number;
  /** How many headings the outline holds; 0 when it has none. */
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
  sqlBarisVersi(JENIS_BUKTI.bukti, item);

/** The same key range for rows of another kind that start with an item
 * (PR 8: the downloads, `e-unduh-pdf`). */
const sqlBarisVersi = (kind: string, item: string) =>
  `kind = '${kind}' AND (item = ${item} OR (item > ${item} || ' ' AND item < ${item} || '!'))`;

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

export type HasilCetak = {
  /** The proof on record now (the latest proof print). */
  bukti: BuktiPdf;
  /** When this call printed and the PDF opened: its bytes. */
  pdf: Uint8Array | null;
  /** What this very print gave; null when nothing was printed. */
  cetakan: BuktiPdf | null;
};

/** The galat line of a printer that failed. */
const galatCetak = (error: unknown) =>
  error instanceof Error
    ? `${error.name}: ${error.message}`.slice(0, 200)
    : "unknown";

/** One print, as its record says it: opened by a real reader (`bukaPdf`),
 * or not, or no PDF at all (the printer failed). */
function hasilPrint(
  input: { versi: string; dokumen: DokumenEmas; now: Date },
  print:
    | { bytes: Uint8Array; buka: PdfTerbuka; catatan: string[] }
    | { galat: string },
): BuktiPdf {
  const dasar = {
    versi: input.versi,
    dokumen: input.dokumen,
    printedAt: input.now.toISOString(),
  };
  if ("galat" in print)
    return {
      ...dasar,
      ok: false,
      problems: ["PDF tidak bisa dicetak."],
      catatan: [],
      opens: false,
      gagalCetak: true,
      galat: print.galat,
      pages: 0,
      bytes: 0,
      judul: 0,
    };
  const { buka } = print;
  return {
    ...dasar,
    ok: buka.terbuka,
    problems: buka.terbuka ? [] : ["PDF tidak bisa dibuka."],
    catatan: buka.terbuka ? print.catatan : [],
    opens: buka.terbuka,
    gagalCetak: false,
    galat: buka.galat,
    pages: buka.halaman,
    bytes: print.bytes.length,
    judul: buka.judul?.length ?? 0,
  };
}

/** Prints one document and opens what came back; never throws for the
 * printer. */
async function cetakDanBuka(
  printer: PencetakEmas,
  input: { orderId: string; versi: VersiEmas; dokumen: DokumenEmas; now: Date },
): Promise<{ hasil: BuktiPdf; pdf: Uint8Array | null }> {
  const versi = input.versi.versi;
  let bytes: Uint8Array;
  try {
    bytes = await printer({
      orderId: input.orderId,
      versi,
      dokumen: input.dokumen,
    });
  } catch (error) {
    return {
      hasil: hasilPrint(
        { versi, dokumen: input.dokumen, now: input.now },
        { galat: galatCetak(error) },
      ),
      pdf: null,
    };
  }
  const buka = await bukaPdf(bytes);
  const hasil = hasilPrint(
    { versi, dokumen: input.dokumen, now: input.now },
    {
      bytes,
      buka,
      catatan: catatanIsiPdf(input.dokumen, buka.judul, input.versi.pertanyaan),
    },
  );
  return { hasil, pdf: hasil.ok ? bytes : null };
}

/** A row of its own per print (its time and a random mark), so two prints
 * never share a row and none is ever dropped. */
const itemCetakan = (versi: string, dokumen: DokumenEmas, now: Date) =>
  `${itemBukti(versi, dokumen)} ${now.toISOString()} ${crypto.randomUUID().slice(0, 8)}`;

/**
 * Prints and opens one document of a frozen version, as the proof print
 * ("Cetak dan periksa kedua PDF"). A proof already on record is answered
 * as it is, unless `ulang` and it did not pass (then it is printed again).
 * EVERY proof print is recorded, in a row of its own, also when the
 * printer failed (PR 8), so the proof on record is always the latest proof
 * print. A proof that passed is never printed again by this, so a printer
 * that fails never withdraws it.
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
  },
): Promise<HasilCetak> {
  const { orderId, dokumen } = input;
  const versi = input.versi.versi;
  const sudah = await buktiPdf(db, orderId, versi, dokumen);
  if (sudah && (sudah.ok || !input.ulang))
    return { bukti: sudah, pdf: null, cetakan: null };
  const { hasil, pdf } = await cetakDanBuka(printer, input);
  await putRecord(db, {
    orderId,
    kind: JENIS_BUKTI.bukti,
    item: itemCetakan(versi, dokumen, input.now),
    body: hasil,
    now: input.now,
  });
  return {
    bukti: (await buktiPdf(db, orderId, versi, dokumen)) ?? hasil,
    pdf,
    cetakan: hasil,
  };
}

/** A download's record (`e-unduh-pdf`): the same fields as a proof's. */
export type UnduhanPdf = BuktiPdf;

/**
 * PR 8: the founder's download ("Unduh PDF") of one document of a frozen
 * version: printed and opened like a proof, and recorded on its own
 * (`e-unduh-pdf`), whatever it gave. It never changes the proof: a
 * download that failed is shown on the card, and Kirim does not look at
 * it. The bytes are answered only when the PDF opened.
 */
export async function unduhPdf(
  db: SpendDb,
  printer: PencetakEmas,
  input: {
    orderId: string;
    versi: VersiEmas;
    dokumen: DokumenEmas;
    now: Date;
  },
): Promise<{ unduhan: UnduhanPdf; pdf: Uint8Array | null }> {
  const { hasil, pdf } = await cetakDanBuka(printer, input);
  await putRecord(db, {
    orderId: input.orderId,
    kind: JENIS_BUKTI.unduh,
    item: itemCetakan(input.versi.versi, input.dokumen, input.now),
    body: hasil,
    now: input.now,
  });
  return { unduhan: hasil, pdf };
}

/** The latest download of one document of one version; null: none. */
export async function unduhanTerakhir(
  db: SpendDb,
  orderId: string,
  versi: string,
  dokumen: DokumenEmas,
): Promise<UnduhanPdf | null> {
  const row = await db
    .prepare(
      `SELECT body FROM clinic_records
       WHERE order_id = ?1 AND ${sqlBarisVersi(JENIS_BUKTI.unduh, "?2")}
       ORDER BY rowid DESC LIMIT 1`,
    )
    .bind(orderId, itemBukti(versi, dokumen))
    .first<{ body: string }>();
  return row ? (JSON.parse(row.body) as UnduhanPdf) : null;
}

/** A version, as every gold recipe query takes it. */
const VERSI = /^[0-9a-f]{64}$/;

/** The proof rows of a version, both documents, as SQL (`?2` is the
 * version): every proof item of it starts with the version and a space. */
const SQL_BUKTI_VERSI = `kind = '${JENIS_BUKTI.bukti}' AND item > ?2 || ' ' AND item < ?2 || '!'`;

/** The founder's choice to send a version without PDFs, as recorded. */
export type TanpaPdf = {
  versi: string;
  at: string;
};

/**
 * PR 8: "Kirim tanpa PDF" may be chosen for this version: a proof print of
 * it failed at the printer or gave a PDF that did not open. A failed
 * download does not count (it is no proof).
 */
export async function bolehTanpaPdf(
  db: SpendDb,
  orderId: string,
  versi: string,
): Promise<boolean> {
  if (!VERSI.test(versi)) return false;
  const row = await db
    .prepare(
      `SELECT 1 AS ada FROM clinic_records
       WHERE order_id = ?1 AND ${SQL_BUKTI_VERSI}
         AND json_extract(body, '$.opens') = 0
       LIMIT 1`,
    )
    .bind(orderId, versi)
    .first<{ ada: number }>();
  return !!row;
}

/** The founder's choice to send this version without PDFs; null: none. */
export async function tanpaPdf(
  db: SpendDb,
  orderId: string,
  versi: string,
): Promise<TanpaPdf | null> {
  return getRecord<TanpaPdf>(db, orderId, JENIS_BUKTI.tanpaPdf, versi);
}

/**
 * PR 8 (the founder, 14 December 2026): the founder chooses to send this
 * version without PDFs, after its proof print failed at the printer or did
 * not open. Written once per version, in ONE statement that checks all of
 * it: the order is a gold recipe order in `reporting` that waits with its
 * finished report and has released nothing; the version is frozen; and a
 * proof print of it failed (`bolehTanpaPdf`). After the release it is
 * refused. True: the choice is on record for this version now (made by
 * this call or before).
 */
export async function pilihTanpaPdf(
  db: SpendDb,
  input: { orderId: string; versi: string; now: Date },
): Promise<boolean> {
  if (!VERSI.test(input.versi)) return false;
  const at = input.now.toISOString();
  const body: TanpaPdf = { versi: input.versi, at };
  await db
    .prepare(
      `INSERT OR IGNORE INTO clinic_records
         (order_id, kind, item, body, cost_usd, ms, created_at)
       SELECT ?1, '${JENIS_BUKTI.tanpaPdf}', ?2, ?3, 0, 0, ?4
       WHERE EXISTS (SELECT 1 FROM orders
                     WHERE id = ?1 AND state = 'reporting'
                       AND release_status = 'awaiting'
                       AND release_reason = 'report_done'
                       AND release_version IS NULL AND report_json IS NULL
                       AND COALESCE(CASE WHEN json_valid(intake_json)
                             THEN json_extract(intake_json, '$.recipe') END, '')
                           = 'emas')
         AND EXISTS (SELECT 1 FROM clinic_records
                     WHERE order_id = ?1 AND kind = 'e-versi' AND item = ?2)
         AND EXISTS (SELECT 1 FROM clinic_records
                     WHERE order_id = ?1 AND ${SQL_BUKTI_VERSI}
                       AND json_extract(body, '$.opens') = 0)`,
    )
    .bind(input.orderId, input.versi, JSON.stringify(body), at)
    .run();
  return (await tanpaPdf(db, input.orderId, input.versi)) !== null;
}
