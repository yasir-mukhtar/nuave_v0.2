/**
 * Spec 032 R-08, R-15 (PR E2): before Kirim is available, the PDF of the
 * version on the review card is printed by the real print path and opened.
 * A PDF that does not open, or that lacks either appendix, holds the report.
 *
 * - In production the printer is Browser Run on `/r/print`, with a print
 *   code made for that version (`proof-print` record): the report route
 *   serves the saved `report` record of exactly that version, before any
 *   release (`proofReport`).
 * - The replay (`npm run clinic:replay`) prints the same report component
 *   with a local Chromium.
 *
 * The PDF is opened by reading its structure: the header, the end marker,
 * the pages, and the outline (bookmarks) Chromium writes from the headings
 * (`outline: true` in `clinicPdfRequest`). Both appendices must be outline
 * entries. Nothing of the PDF is stored, only the result per version
 * (`report-pdf` record).
 */
import type { SpendDb } from "../spending/spend-ledger";
import { parseClinicIntake } from "./intake";
import { getRecord, putRecord } from "./records";
import { reportRecord } from "./release";

export type PdfInspection = {
  opens: boolean;
  pages: number;
  outline: string[];
  appendices: { a: boolean; b: boolean };
  bytes: number;
};

/** The `report-pdf` record of one version. */
export type ProofRecord = PdfInspection & {
  ok: boolean;
  problems: string[];
  printedAt: string;
};

/** A PDF string: `(literal)` with escapes, or `<hex>`; UTF-16BE when it
 * starts with the byte order mark. */
function pdfString(raw: string, hex: boolean): string {
  let bytes: number[] = [];
  if (hex) {
    const h = raw.replace(/\s+/g, "");
    for (let i = 0; i < h.length; i += 2)
      bytes.push(parseInt(h.slice(i, i + 2).padEnd(2, "0"), 16));
  } else {
    for (let i = 0; i < raw.length; i++) {
      const c = raw[i];
      if (c !== "\\") {
        bytes.push(raw.charCodeAt(i) & 0xff);
        continue;
      }
      const n = raw[++i];
      const map: Record<string, number> = {
        n: 10,
        r: 13,
        t: 9,
        b: 8,
        f: 12,
        "(": 40,
        ")": 41,
        "\\": 92,
      };
      if (n in map) bytes.push(map[n]);
      else if (/[0-7]/.test(n)) {
        let oct = n;
        while (oct.length < 3 && /[0-7]/.test(raw[i + 1] ?? ""))
          oct += raw[++i];
        bytes.push(parseInt(oct, 8) & 0xff);
      }
    }
  }
  if (bytes[0] === 0xfe && bytes[1] === 0xff) {
    bytes = bytes.slice(2);
    let s = "";
    for (let i = 0; i + 1 < bytes.length; i += 2)
      s += String.fromCharCode((bytes[i] << 8) | bytes[i + 1]);
    return s;
  }
  return String.fromCharCode(...bytes);
}

/** Opens a PDF by its structure (see the module note). */
export function inspectPdf(data: Uint8Array): PdfInspection {
  // Latin-1, one character per byte, so offsets and markers stay exact.
  let text = "";
  for (let i = 0; i < data.length; i += 0x8000)
    text += String.fromCharCode(...data.subarray(i, i + 0x8000));
  const tail = text.slice(-2048);
  const opens =
    text.startsWith("%PDF-") &&
    /startxref\s+\d+\s+%%EOF\s*$/.test(tail) &&
    /\/Type\s*\/Catalog\b/.test(text);
  const pages = opens
    ? (text.match(/\/Type\s*\/Page(?![a-zA-Z])/g) ?? []).length
    : 0;
  const outline: string[] = [];
  if (opens)
    for (const m of text.matchAll(
      /\/Title\s*(?:\(((?:\\.|[^\\)])*)\)|<([0-9A-Fa-f\s]*)>)/g,
    ))
      outline.push(pdfString(m[1] ?? m[2] ?? "", m[2] !== undefined).trim());
  const has = (letter: string) =>
    outline.some((t) => new RegExp(`^Lampiran\\s+${letter}\\b`).test(t));
  return {
    opens: opens && pages > 0,
    pages,
    outline,
    appendices: { a: has("A"), b: has("B") },
    bytes: data.length,
  };
}

/** The problems of an inspected PDF, in plain words (R-08: each holds). */
export function pdfProblems(p: PdfInspection): string[] {
  if (!p.opens) return ["PDF tidak bisa dibuka."];
  const out: string[] = [];
  if (!p.appendices.a) out.push("Lampiran A tidak ada di PDF.");
  if (!p.appendices.b) out.push("Lampiran B tidak ada di PDF.");
  return out;
}

/** Prints one version and answers the PDF's bytes. */
export type ProofPrinter = (input: {
  orderId: string;
  version: string;
}) => Promise<Uint8Array>;

/**
 * The proof of one version: the PDF that opened (saved under the version
 * itself, the only record Kirim's write accepts), or else the latest failed
 * print (saved as `<version> <time>`, so a failure never blocks a retry).
 */
export async function proofRecord(
  db: SpendDb,
  orderId: string,
  version: string,
): Promise<ProofRecord | null> {
  const ok = await getRecord<ProofRecord>(db, orderId, "report-pdf", version);
  if (ok) return ok;
  const row = await db
    .prepare(
      `SELECT body FROM clinic_records
       WHERE order_id = ?1 AND kind = 'report-pdf' AND item LIKE ?2
       ORDER BY created_at DESC, item DESC LIMIT 1`,
    )
    .bind(orderId, `${version} %`)
    .first<{ body: string }>();
  return row ? (JSON.parse(row.body) as ProofRecord) : null;
}

/**
 * Prints and opens the PDF of one version. A PDF that opened is saved under
 * the version and read from then on. A printer that fails (Browser Run
 * down, a timeout, an option it refuses) saves nothing. A PDF that was
 * printed but does not open, or lacks an appendix, is saved as a failed
 * print of that version: it holds Kirim, and `retry` (Cetak ulang PDF on the
 * card) prints the same version again (Fable, PR #264).
 */
export async function proofPrint(
  db: SpendDb,
  printer: ProofPrinter,
  input: { orderId: string; version: string; now: Date; retry?: boolean },
): Promise<ProofRecord | { error: string }> {
  const done = await proofRecord(db, input.orderId, input.version);
  if (done && (done.ok || !input.retry)) return done;
  let bytes: Uint8Array;
  try {
    bytes = await printer({ orderId: input.orderId, version: input.version });
  } catch (error) {
    return {
      error:
        error instanceof Error
          ? `${error.name}: ${error.message}`.slice(0, 200)
          : "unknown",
    };
  }
  const inspection = inspectPdf(bytes);
  const problems = pdfProblems(inspection);
  const record: ProofRecord = {
    ...inspection,
    // The outline can be long; the card needs only its headings' count.
    outline: inspection.outline.slice(0, 40),
    ok: problems.length === 0,
    problems,
    printedAt: input.now.toISOString(),
  };
  await putRecord(db, {
    orderId: input.orderId,
    kind: "report-pdf",
    item: record.ok
      ? input.version
      : `${input.version} ${input.now.toISOString()}`,
    body: record,
    now: input.now,
  });
  return (await proofRecord(db, input.orderId, input.version)) ?? record;
}

/** A print code made for a proof print names the version it may show. */
export const PROOF_PRINT_KIND = "proof-print";

export async function markProofToken(
  db: SpendDb,
  input: { orderId: string; tokenHash: string; version: string; now: Date },
): Promise<void> {
  await putRecord(db, {
    orderId: input.orderId,
    kind: PROOF_PRINT_KIND,
    item: input.tokenHash,
    body: { version: input.version },
    now: input.now,
  });
}

/**
 * The report a proof print code opens: the saved `report` record, only when
 * it is still the version the code was made for, and only on a `fakta`
 * order of this environment. Null for any other print code.
 */
export async function proofReport(
  db: SpendDb,
  input: { orderId: string; tokenHash: string; environment: string },
): Promise<{
  report: {
    kind: "clinic-v1";
    title: string;
    markdown: string;
    overview?: unknown;
  };
  intake_json: string;
  mode: string;
} | null> {
  const mark = await getRecord<{ version: string }>(
    db,
    input.orderId,
    PROOF_PRINT_KIND,
    input.tokenHash,
  );
  if (!mark) return null;
  const order = await db
    .prepare(
      `SELECT intake_json, mode FROM orders WHERE id = ?1 AND environment = ?2`,
    )
    .bind(input.orderId, input.environment)
    .first<{ intake_json: string; mode: string }>();
  if (!order) return null;
  // Gold recipe port, PR 7a: a gold recipe ("emas") order has no report of
  // this shape, whatever records it holds. Its documents open only with
  // their own print codes (`emas/bukti-pdf.ts`).
  if (parseClinicIntake(order.intake_json)?.recipe === "emas") return null;
  const current = await reportRecord(db, input.orderId);
  if (!current || current.version !== mark.version) return null;
  return {
    report: {
      kind: "clinic-v1",
      title: current.report.title,
      markdown: current.report.markdown,
      ...(current.report.overview ? { overview: current.report.overview } : {}),
    },
    intake_json: order.intake_json,
    mode: order.mode,
  };
}
