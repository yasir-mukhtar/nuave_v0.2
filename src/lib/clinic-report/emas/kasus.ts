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
  factBookFor,
  FROZEN_KINDS,
  FrozenCaseError,
  readKindInParts,
  wholePrint,
  type FrozenCase,
} from "../fakta-case";
import type { ClinicIntake } from "../intake";
import type { NameFormsRecord } from "../name-forms";
import type { ParsedClinic, ProfileRow, ReadPage } from "../recipe-evidence";
import { getRecord } from "../records";
import { indonesianDate } from "../report-steps";
import type { SpendDb } from "../../spending/spend-ledger";
import { halamanSitus, type HalamanSitus } from "./halaman";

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

const first = (rows: Array<{ created_at: string }>) =>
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
 * PR 9: what the case takes from one record, taken as soon as the record
 * is read, so its body can be let go: its item and saved time, whether
 * `putRecord` saved it cut, and its value (`URAI`). A value that could not
 * be read keeps its error, thrown where the case first uses the value, so
 * a case is refused for the same reason, and in the same order, as when
 * every body was held until the case was built.
 */
type Bacaan = {
  item: string;
  created_at: string;
  terpotong: boolean;
  nilai: () => unknown;
};

/** An answer (`ask-chatgpt`, `ask-google`): its question code and repeat
 * from the item, its result from the body. */
const tanya = (r: BarisKasus) => {
  const [code, repeat] = r.item.split("-");
  return {
    code,
    repeat: Number(repeat),
    result: (JSON.parse(r.body) as { result: unknown }).result ?? null,
  };
};

/** Each kind's value. A kind the case reads one body of keeps its body
 * as saved (it is small), parsed where it is used. */
const URAI: Record<JenisKasus, (r: BarisKasus) => unknown> = {
  questions: (r) => r.body,
  "ask-chatgpt": tanya,
  "ask-google": tanya,
  page: (r) => halamanSitus(r.body),
  "site-map": (r) => r.body,
  profiles: (r) => r.body,
  brands: (r) => r.body,
  "name-forms": (r) => r.body,
  "recipe-pages": (r) => r.body,
  "recipe-page": (r) =>
    (JSON.parse(r.body) as { markdown: string | null }).markdown,
  "recipe-parse": (r) =>
    (JSON.parse(r.body) as { parsed: ParsedClinic[] | null }).parsed,
};

function bacaBaris(jenis: JenisKasus, r: BarisKasus): Bacaan {
  const { item, created_at } = r;
  const terpotong = bodyTerpotong(r.body);
  return {
    item,
    created_at,
    terpotong,
    // Never used for a cut record: the case is refused before it is built.
    nilai: terpotong
      ? () => {
          throw new BuktiTerpotongError([{ jenis, item }]);
        }
      : simpanNilai(() => URAI[jenis](r)),
  };
}

/**
 * A value read now, or the error reading it threw, to be thrown when the
 * value is used. Its own function, so the closure it returns holds the
 * value and nothing of the record: in V8 a closure keeps every variable
 * its function's closures read, and a record's body must not outlive it.
 */
function simpanNilai(baca: () => unknown): () => unknown {
  try {
    const v = baca();
    return () => v;
  } catch (error) {
    return () => {
      throw error;
    };
  }
}

/**
 * The case from what was read of each kind (`baca`: a kind's records in
 * the order they were saved, `urutSimpan`). The one builder behind both
 * `kasusDariBaris` and `kasusDariBeku`.
 */
function kasusDariBacaan(input: {
  orderId: string;
  intake: ClinicIntake;
  startedAt?: string;
  baca: (jenis: JenisKasus) => Bacaan[];
}): KasusEmas {
  const { orderId, intake, baca } = input;
  const terpotong = JENIS_KASUS.flatMap((jenis) =>
    baca(jenis)
      .filter((r) => r.terpotong)
      .map((r) => ({ jenis, item: r.item })),
  );
  if (terpotong.length) throw new BuktiTerpotongError(terpotong);
  const body = <T>(kind: JenisKasus): T | null => {
    const r = baca(kind)[0];
    return r ? (JSON.parse(r.nilai() as string) as T) : null;
  };
  const questions =
    body<{ questions: ReportQuestion[] }>("questions")?.questions ?? [];
  const brands = body<{ own: string; brands: BrandPattern[] }>("brands");
  if (!questions.length || !brands)
    throw new Error(
      `Pesanan ${orderId} tidak punya pertanyaan atau daftar merek.`,
    );
  const asks = <T>(kind: "ask-chatgpt" | "ask-google"): Ask<T>[] =>
    baca(kind).map((r) => r.nilai() as Ask<T>);
  const chatgpt = asks<ChatgptRaw>("ask-chatgpt");
  const google = asks<GoogleRaw>("ask-google");
  const urls = body<{ urls: string[] }>("recipe-pages")?.urls ?? [];
  const pageRows = baca("recipe-page");
  const read = new Map(
    pageRows.map((r) => [r.item, r.nilai() as string | null]),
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
  for (const r of baca("recipe-parse"))
    parsed[r.item] = r.nilai() as ParsedClinic[] | null;
  const book = factBookFor({
    questions,
    chatgpt,
    google,
    own,
    brands,
    pages,
    profiles,
  });
  const index = buildSearchIndex({
    table: book.evidence,
    chatgpt,
    google,
    profiles,
    pages,
    sitePages: baca("page").map((r) => r.nilai() as HalamanSitus),
  });
  const askedAt = new Date(
    first(baca("ask-chatgpt")) ?? input.startedAt ?? Date.now(),
  );
  const hariTanya = [
    ...new Set(
      [...baca("ask-chatgpt"), ...baca("ask-google")]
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
  const cache = new Map<JenisKasus, Bacaan[]>();
  return kasusDariBacaan({
    orderId: input.orderId,
    intake: input.intake,
    startedAt: input.startedAt,
    baca: (jenis) => {
      if (!cache.has(jenis))
        cache.set(
          jenis,
          urutSimpan(input.baris(jenis)).map((r) => bacaBaris(jenis, r)),
        );
      return cache.get(jenis)!;
    },
  });
}

/**
 * The case of an order from its frozen case in D1 (`case-frozen`, Spec 032
 * R-11). The whole case must still hold (`caseFingerprint`, as
 * `frozenCaseHolds` checks it): a kind the freeze did not list reads as
 * empty, so one first saved after the freeze would otherwise be read as
 * empty without a word (review 121, 287-N1); a change throws
 * `FrozenCaseError`, naming the kinds. The name forms record is made after
 * the freeze and is read as saved, as the fact book step reads it
 * (`fakta-case.ts`); an order without one is refused
 * (`TanpaBentukNamaError`), never counted with the brand step's pattern.
 * `startedAt` (`orders.started_at`) is required: an order with no ChatGPT
 * answer counts its answers as asked then, never at the time of the build
 * (review 121, 287-N8). A case that was never frozen is refused.
 *
 * PR 9 (the first paid gold recipe order outgrew its Worker's 128 MB here):
 * each frozen kind is read once, a few records at a time
 * (`readKindInParts`), its fingerprint taken and each record's value
 * taken (`bacaBaris`) as it is read, so no kind's bodies are ever held
 * together, nor a page's HTML once its row is read. The case is the one
 * `kasusDariBaris` builds from the same records.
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
  const dibaca = new Map<JenisKasus, Bacaan[]>();
  const kinds: FrozenCase["kinds"] = {};
  for (const kind of FROZEN_KINDS) {
    const jenis = (JENIS_KASUS as readonly string[]).includes(kind)
      ? (kind as JenisKasus)
      : null;
    const list: Bacaan[] = [];
    const k = await readKindInParts(
      db,
      input.orderId,
      kind,
      jenis ? (r) => list.push(bacaBaris(jenis, r)) : undefined,
    );
    if (k) kinds[kind] = k;
    if (jenis) dibaca.set(jenis, list);
  }
  // The whole case as it stands; each kind's fingerprint is in it, and a
  // kind the freeze did not list has no record when it holds.
  if ((await wholePrint(kinds)) !== frozen.sha256) {
    const berubah = [
      ...new Set([...Object.keys(frozen.kinds), ...Object.keys(kinds)]),
    ].filter((k) => frozen.kinds[k]?.sha256 !== kinds[k]?.sha256);
    throw new FrozenCaseError(berubah.join(", ") || "case-frozen");
  }
  const { results } = await db
    .prepare(
      `SELECT item, body, created_at FROM clinic_records
       WHERE order_id = ?1 AND kind = ?2 ORDER BY item`,
    )
    .bind(input.orderId, "name-forms")
    .all<BarisKasus>();
  if (!results.length) throw new TanpaBentukNamaError(input.orderId);
  dibaca.set(
    "name-forms",
    results.map((r) => bacaBaris("name-forms", r)),
  );
  // In the order they were saved (`urutSimpan`; an item is unique in D1).
  for (const list of dibaca.values())
    list.sort(
      (a, b) => banding(a.created_at, b.created_at) || banding(a.item, b.item),
    );
  return kasusDariBacaan({
    orderId: input.orderId,
    intake: input.intake,
    startedAt: input.startedAt,
    baca: (jenis) => dibaca.get(jenis) ?? [],
  });
}
