/**
 * One exported order (`.clinic-fixtures/<id>/`, never in Git, from
 * `export.sh`) as a case for the gold recipe runner (`resep-emas.ts`) and
 * the fact checker (`cek-fakta.ts`): the raw data, and everything code
 * computes from it (evidence table, fact book, search index).
 *
 * The case is built by the engine's own builder (`kasusDariBaris`,
 * `src/lib/clinic-report/emas/kasus.ts`), the one that also reads the
 * frozen case in D1, so an export and the engine give the same case. Only
 * the kinds in `JENIS_BOLEH` are ever read here. No report-half record is
 * (no `f-l1-*`, `f-l3-*`, `f-l5-*`, `r-*`, sheet, draft, report), and the
 * stored `fact-book` and `recipe-evidence` are not read either: both are
 * computed again. Three data-half records that a model helped make are
 * read, because the fact book and the evidence pack are built on them:
 * `brands` (the competitor list), `name-forms` (which spellings are this
 * clinic) and `recipe-parse` (the clinic names per answer, reading
 * material in the pack).
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import {
  kasusDariBaris,
  type JenisKasus,
  type KasusEmas,
} from "../../src/lib/clinic-report/emas/kasus";
import { parseClinicIntake } from "../../src/lib/clinic-report/intake";
import type { KasusCek } from "../../src/lib/clinic-report/cek-fakta";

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

/** The gold recipe's case (`KasusEmas`), as the runner names it. */
export type KasusEkspor = KasusEmas;

/** The case of one export folder. */
export function muatKasus(dir: string, orderId: string): KasusEkspor {
  const order = bacaJenis(dir, "order")[0] as unknown as
    { intake_json: string; started_at?: string } | undefined;
  const intake = order ? parseClinicIntake(order.intake_json) : null;
  if (!intake) throw new Error(`Tidak ada intake pesanan di ${dir}.`);
  return kasusDariBaris({
    orderId,
    intake,
    startedAt: order?.started_at,
    baris: (kind: JenisKasus) => bacaJenis(dir, kind),
  });
}
