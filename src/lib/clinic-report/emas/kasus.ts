/**
 * The gold recipe ("emas"), PR 6a-1 of its port to the engine: one case,
 * built from the raw data records of one order by one function
 * (`kasusDariBaris`), whether the records come from an export folder
 * (`scripts/clinic-replay/kasus-ekspor.ts`, the local runner's source) or
 * from the engine's frozen case in D1 (`kasusDariBeku`). Both give the same
 * case for the same records, so the prompts built from it are the same.
 *
 * Only the kinds in `JENIS_KASUS` are ever read. No report-half record is
 * (no sheet, draft or report), and the stored `fact-book` and
 * `recipe-evidence` are not read either: both are computed again here.
 * Three data-half records that a model helped make are read, because the
 * fact book and the evidence pack are built on them: `brands` (the
 * competitor list), `name-forms` (which spellings are this clinic) and
 * `recipe-parse` (the clinic names per answer, reading material in the
 * pack).
 *
 * A record that `putRecord` cut because it was too long for D1
 * (`records.ts`: `{"cut":true,"start":…}` in place of the body) is never
 * read as if it were whole: a cut answer would read as a failed one, a cut
 * page as a page that failed to open, and the numbers would change without
 * a trace. The case is refused (`BuktiTerpotongError`), naming each cut
 * record.
 */
import type {
  Ask,
  BrandPattern,
  ChatgptRaw,
  GoogleRaw,
  ReportQuestion,
} from "../count";
import { buildSearchIndex, type SearchIndex } from "../evidence-table";
import type { FactBook, NameForms } from "../fact-book";
import {
  caseFingerprint,
  factBookFor,
  FrozenCaseError,
  readFrozenRows,
  type FrozenCase,
  type FrozenKind,
} from "../fakta-case";
import type { ClinicIntake } from "../intake";
import type { NameFormsRecord } from "../name-forms";
import type { ParsedClinic, ProfileRow, ReadPage } from "../recipe-evidence";
import { getRecord } from "../records";
import { indonesianDate } from "../report-steps";
import { textFromHtml } from "../site-facts";
import type { SpendDb } from "../../spending/spend-ledger";

/** The record kinds a case is built from (every one is checked for a cut
 * record before anything is read). */
export const JENIS_KASUS = [
  "questions",
  "ask-chatgpt",
  "ask-google",
  "page",
  "site-map",
  "profiles",
  "brands",
  "name-forms",
  "recipe-pages",
  "recipe-page",
  "recipe-parse",
] as const;
export type JenisKasus = (typeof JENIS_KASUS)[number];

/** One saved record, as D1 and the export folder both hold it. */
export type BarisKasus = { item: string; body: string; created_at: string };

export type KasusEmas = {
  orderId: string;
  intake: ClinicIntake;
  questions: ReportQuestion[];
  chatgpt: Ask<ChatgptRaw>[];
  google: Ask<GoogleRaw>[];
  /** The pages read for the recipe (`H-n`). */
  pages: ReadPage[];
  profiles: ProfileRow[];
  brands: { own: string; brands: BrandPattern[] };
  /** The stored name forms record; null for an order made before it. */
  nameForms: (NameFormsRecord & { dropped?: number }) | null;
  /** The clinic's name forms the fact book counts with. */
  own: NameForms;
  /** Where `own` comes from: the name forms record, or (an older order)
   * the brand step's own pattern. */
  bentukNamaDari: "catatan bentuk nama" | "pola merek";
  parsed: Record<string, ParsedClinic[] | null>;
  siteMap: string[];
  book: FactBook;
  index: SearchIndex;
  /** When the first answer was asked and the first page read. */
  askedAt: Date;
  readAt: Date;
  /** The days the answers were asked ("5 Desember 2026", Jakarta time),
   * in order and each once: the box says one day only when it was. */
  hariTanya: string[];
};

/** A record `putRecord` saved cut: its body is only a stand-in that
 * holds the start of the text. */
export function bodyTerpotong(body: string): boolean {
  if (!body.startsWith('{"cut":true,"start":')) return false;
  try {
    const v = JSON.parse(body) as Record<string, unknown>;
    return (
      v.cut === true &&
      typeof v.start === "string" &&
      Object.keys(v).length === 2
    );
  } catch {
    return false;
  }
}

/** A case with records that were saved cut: refused, never built. */
export class BuktiTerpotongError extends Error {
  constructor(readonly terpotong: Array<{ jenis: JenisKasus; item: string }>) {
    super(
      `Kasus memuat ${terpotong.length} catatan yang tersimpan terpotong (terlalu panjang untuk D1): ${terpotong
        .slice(0, 5)
        .map((t) => `${t.jenis}${t.item ? ` ${t.item}` : ""}`)
        .join(
          ", ",
        )}${terpotong.length > 5 ? ", …" : ""}. Kasus tidak dibangun.`,
    );
    this.name = "BuktiTerpotongError";
  }
}

/** An order of the engine with no name forms record: refused, never
 * counted with the brand step's pattern in its place (review 121,
 * 287-N8). */
export class TanpaBentukNamaError extends Error {
  constructor(orderId: string) {
    super(
      `Pesanan ${orderId} belum punya catatan bentuk nama (name-forms). Kasus tidak dibangun.`,
    );
    this.name = "TanpaBentukNamaError";
  }
}

const first = (rows: BarisKasus[]) =>
  rows.reduce<string | null>(
    (min, r) => (!min || r.created_at < min ? r.created_at : min),
    null,
  );

const banding = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * The one order of a kind's rows, wherever they come from: by saved time,
 * then item, then body. D1 gives a frozen kind in item order; the export
 * lists it by saved time only (`export.sh`), and two rows saved in the
 * same millisecond may come either way round. Without one rule the same
 * records could give a different competitor quote in the material (Astra
 * on #287, point 1). Item is unique within a kind (the table's key), so
 * the body decides only for rows handed in twice.
 */
export function urutSimpan(rows: BarisKasus[]): BarisKasus[] {
  return [...rows].sort(
    (a, b) =>
      banding(a.created_at, b.created_at) ||
      banding(a.item, b.item) ||
      banding(a.body, b.body),
  );
}

/**
 * The case of one order from its records. `baris` gives the rows of one
 * kind in any order: they are put in the order they were saved
 * (`urutSimpan`) before anything is read. `startedAt`: when the order
 * started, the asked time of an order with no ChatGPT answer saved.
 */
export function kasusDariBaris(input: {
  orderId: string;
  intake: ClinicIntake;
  startedAt?: string;
  baris: (jenis: JenisKasus) => BarisKasus[];
}): KasusEmas {
  const { orderId, intake } = input;
  const cache = new Map<JenisKasus, BarisKasus[]>();
  const bacaJenis = (kind: JenisKasus) => {
    if (!cache.has(kind)) cache.set(kind, urutSimpan(input.baris(kind)));
    return cache.get(kind)!;
  };
  const terpotong = JENIS_KASUS.flatMap((jenis) =>
    bacaJenis(jenis)
      .filter((r) => bodyTerpotong(r.body))
      .map((r) => ({ jenis, item: r.item })),
  );
  if (terpotong.length) throw new BuktiTerpotongError(terpotong);
  const body = <T>(kind: JenisKasus): T | null => {
    const r = bacaJenis(kind)[0];
    return r ? (JSON.parse(r.body) as T) : null;
  };
  const questions =
    body<{ questions: ReportQuestion[] }>("questions")?.questions ?? [];
  const brands = body<{ own: string; brands: BrandPattern[] }>("brands");
  if (!questions.length || !brands)
    throw new Error(
      `Pesanan ${orderId} tidak punya pertanyaan atau daftar merek.`,
    );
  const asks = <T>(kind: "ask-chatgpt" | "ask-google"): Ask<T>[] =>
    bacaJenis(kind).map((r) => {
      const [code, repeat] = r.item.split("-");
      return {
        code,
        repeat: Number(repeat),
        result: (JSON.parse(r.body) as { result: T | null }).result ?? null,
      };
    });
  const chatgpt = asks<ChatgptRaw>("ask-chatgpt");
  const google = asks<GoogleRaw>("ask-google");
  const urls = body<{ urls: string[] }>("recipe-pages")?.urls ?? [];
  const pageRows = bacaJenis("recipe-page");
  const read = new Map(
    pageRows.map((r) => [
      r.item,
      (JSON.parse(r.body) as { markdown: string | null }).markdown,
    ]),
  );
  const pages: ReadPage[] = urls.map((url) => ({
    url,
    markdown: read.get(url) ?? null,
  }));
  const profiles = body<ProfileRow[]>("profiles") ?? [];
  const nameForms = body<NameFormsRecord & { dropped?: number }>("name-forms");
  const own: NameForms = nameForms?.own ?? {
    brand: intake.name,
    forms: [brands.own],
  };
  const parsed: Record<string, ParsedClinic[] | null> = {};
  for (const r of bacaJenis("recipe-parse"))
    parsed[r.item] = (
      JSON.parse(r.body) as { parsed: ParsedClinic[] | null }
    ).parsed;
  const book = factBookFor({
    questions,
    chatgpt,
    google,
    own,
    brands,
    pages,
    profiles,
  });
  const crawled = bacaJenis("page").map(
    (r) =>
      JSON.parse(r.body) as {
        url: string;
        plain?: string | null;
        rendered?: string | null;
      },
  );
  const index = buildSearchIndex({
    table: book.evidence,
    chatgpt,
    google,
    profiles,
    pages,
    sitePages: crawled.map((p) => ({
      url: p.url,
      text: p.rendered ?? (p.plain ? textFromHtml(p.plain) : ""),
      html: p.plain ?? null,
    })),
  });
  const askedAt = new Date(
    first(bacaJenis("ask-chatgpt")) ?? input.startedAt ?? Date.now(),
  );
  const hariTanya = [
    ...new Set(
      [...bacaJenis("ask-chatgpt"), ...bacaJenis("ask-google")]
        .map((r) => r.created_at)
        .sort()
        .map((t) => indonesianDate(new Date(t))),
    ),
  ];
  return {
    orderId,
    intake,
    questions,
    chatgpt,
    google,
    pages,
    profiles,
    brands,
    nameForms,
    own,
    bentukNamaDari: nameForms ? "catatan bentuk nama" : "pola merek",
    parsed,
    siteMap: body<{ pages?: string[] }>("site-map")?.pages ?? [],
    book,
    index,
    askedAt,
    readAt: new Date(first(pageRows) ?? askedAt),
    hariTanya,
  };
}

/**
 * The case of an order from its frozen case in D1 (`case-frozen`, Spec 032
 * R-11). The whole case must still hold (`caseFingerprint`, as
 * `frozenCaseHolds` checks it): a kind the freeze did not list reads as
 * empty, so one first saved after the freeze would otherwise be read as
 * empty without a word (review 121, 287-N1). Then every kind but the name
 * forms is read through its own fingerprint (`readFrozenRows`). Either
 * change throws `FrozenCaseError`, naming the kinds. The name forms record
 * is made after the freeze and is read as saved, as the fact book step
 * reads it (`fakta-case.ts`); an order without one is refused
 * (`TanpaBentukNamaError`), never counted with the brand step's pattern.
 * `startedAt` (`orders.started_at`) is required: an order with no ChatGPT
 * answer counts its answers as asked then, never at the time of the build
 * (review 121, 287-N8). A case that was never frozen is refused.
 */
export async function kasusDariBeku(
  db: SpendDb,
  input: { orderId: string; intake: ClinicIntake; startedAt: string },
): Promise<KasusEmas> {
  if (!input.startedAt || Number.isNaN(Date.parse(input.startedAt)))
    throw new Error(
      `Pesanan ${input.orderId} tidak punya waktu mulai (started_at). Kasus tidak dibangun.`,
    );
  const frozen = await getRecord<FrozenCase>(db, input.orderId, "case-frozen");
  if (!frozen)
    throw new Error(
      `Pesanan ${input.orderId} belum punya kasus beku (case-frozen).`,
    );
  const kini = await caseFingerprint(
    db,
    input.orderId,
    new Date(frozen.frozenAt),
  );
  if (kini.sha256 !== frozen.sha256) {
    const berubah = [
      ...new Set([...Object.keys(frozen.kinds), ...Object.keys(kini.kinds)]),
    ].filter((k) => frozen.kinds[k]?.sha256 !== kini.kinds[k]?.sha256);
    throw new FrozenCaseError(berubah.join(", ") || "case-frozen");
  }
  const rows = new Map<JenisKasus, BarisKasus[]>();
  for (const jenis of JENIS_KASUS) {
    if (jenis === "name-forms") {
      const { results } = await db
        .prepare(
          `SELECT item, body, created_at FROM clinic_records
           WHERE order_id = ?1 AND kind = ?2 ORDER BY item`,
        )
        .bind(input.orderId, jenis)
        .all<BarisKasus>();
      if (!results.length) throw new TanpaBentukNamaError(input.orderId);
      rows.set(jenis, results);
      continue;
    }
    rows.set(
      jenis,
      await readFrozenRows(
        db,
        input.orderId,
        frozen,
        jenis satisfies FrozenKind,
      ),
    );
  }
  return kasusDariBaris({
    orderId: input.orderId,
    intake: input.intake,
    startedAt: input.startedAt,
    baris: (jenis) => rows.get(jenis) ?? [],
  });
}
