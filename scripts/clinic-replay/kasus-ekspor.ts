/**
 * One exported order (`.clinic-fixtures/<id>/`, never in Git, from
 * `export.sh`) as a case for the gold recipe runner (`resep-emas.ts`) and
 * the fact checker (`cek-fakta.ts`): the raw data, and everything code
 * computes from it (evidence table, fact book, search index).
 *
 * Only the kinds in `JENIS_BOLEH` are ever read. No report-half record is
 * (no `f-l1-*`, `f-l3-*`, `f-l5-*`, `r-*`, sheet, draft, report), and the
 * stored `fact-book` and `recipe-evidence` are not read either: both are
 * computed again here. Three data-half records that a model helped make
 * are read, because the fact book and the evidence pack are built on
 * them: `brands` (the competitor list), `name-forms` (which spellings are
 * this clinic) and `recipe-parse` (the clinic names per answer, reading
 * material in the pack).
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import type {
  Ask,
  BrandPattern,
  ChatgptRaw,
  GoogleRaw,
  ReportQuestion,
} from "../../src/lib/clinic-report/count";
import {
  buildSearchIndex,
  type SearchIndex,
} from "../../src/lib/clinic-report/evidence-table";
import type {
  FactBook,
  NameForms,
} from "../../src/lib/clinic-report/fact-book";
import { factBookFor } from "../../src/lib/clinic-report/fakta-case";
import {
  parseClinicIntake,
  type ClinicIntake,
} from "../../src/lib/clinic-report/intake";
import type { NameFormsRecord } from "../../src/lib/clinic-report/name-forms";
import type {
  ParsedClinic,
  ProfileRow,
  ReadPage,
} from "../../src/lib/clinic-report/recipe-evidence";
import type { KasusCek } from "../../src/lib/clinic-report/cek-fakta";
import { indonesianDate } from "../../src/lib/clinic-report/report-steps";
import { textFromHtml } from "../../src/lib/clinic-report/site-facts";

/** The case as the fact checker reads it (`cek-fakta.ts`). */
export function kasusUntukCek(k: KasusEkspor): KasusCek {
  const note = k.intake.answers?.decision?.note;
  return {
    clinic: k.intake.name,
    website: k.intake.website,
    questions: k.questions,
    book: k.book,
    index: k.index,
    profiles: k.profiles,
    own: k.own,
    brands: k.brands.brands.filter((b) => b.pattern !== k.brands.own),
    jawaban: { chatgpt: k.chatgpt, google: k.google },
    teksLain: note ? [{ label: "masukan pengelola klinik", text: note }] : [],
    alamatLain: k.siteMap,
  };
}

/** The record kinds a case may be built from. */
export const JENIS_BOLEH = [
  "order",
  "questions",
  "ask-chatgpt",
  "ask-google",
  "page",
  "site-map",
  "site-pages",
  "profiles",
  "brands",
  "name-forms",
  "recipe-pages",
  "recipe-page",
  "recipe-parse",
] as const;
export type JenisBoleh = (typeof JENIS_BOLEH)[number];

type Row = { item: string; body: string; created_at: string };

/** The rows of one kind; a kind outside `JENIS_BOLEH` is refused. */
export function bacaJenis(dir: string, kind: JenisBoleh): Row[] {
  if (!(JENIS_BOLEH as readonly string[]).includes(kind))
    throw new Error(`Jenis catatan ${kind} tidak boleh dibaca untuk kasus.`);
  const file = join(dir, `${kind}.json`);
  if (!existsSync(file)) return [];
  const parsed = JSON.parse(readFileSync(file, "utf8")) as Array<{
    results?: Row[];
  }>;
  return parsed[0]?.results ?? [];
}

export type KasusEkspor = {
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

const first = (rows: Row[]) =>
  rows.reduce<string | null>(
    (min, r) => (!min || r.created_at < min ? r.created_at : min),
    null,
  );

/** The case of one export folder. */
export function muatKasus(dir: string, orderId: string): KasusEkspor {
  const body = <T>(kind: JenisBoleh): T | null => {
    const r = bacaJenis(dir, kind)[0];
    return r ? (JSON.parse(r.body) as T) : null;
  };
  const order = bacaJenis(dir, "order")[0] as unknown as
    { intake_json: string; started_at?: string } | undefined;
  const intake = order ? parseClinicIntake(order.intake_json) : null;
  if (!intake) throw new Error(`Tidak ada intake pesanan di ${dir}.`);
  const questions =
    body<{ questions: ReportQuestion[] }>("questions")?.questions ?? [];
  const brands = body<{ own: string; brands: BrandPattern[] }>("brands");
  if (!questions.length || !brands)
    throw new Error(`Ekspor ${dir} tidak punya pertanyaan atau daftar merek.`);
  const asks = <T>(kind: "ask-chatgpt" | "ask-google"): Ask<T>[] =>
    bacaJenis(dir, kind).map((r) => {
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
  const pageRows = bacaJenis(dir, "recipe-page");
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
  for (const r of bacaJenis(dir, "recipe-parse"))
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
  const crawled = bacaJenis(dir, "page").map(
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
    first(bacaJenis(dir, "ask-chatgpt")) ?? order?.started_at ?? Date.now(),
  );
  const hariTanya = [
    ...new Set(
      [...bacaJenis(dir, "ask-chatgpt"), ...bacaJenis(dir, "ask-google")]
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
