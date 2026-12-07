/**
 * Spec 032 R-05 to R-09, R-11 (PR E2): the report half of a `fakta` order
 * after the fact book, one piece of work per scheduler step, each result
 * saved before the next step reads it:
 *
 * 1. L1 (PR E3, `fakta-lembar.ts`): the investigator writes the sheet as
 *    JSON, one call per step (`f-l1-call`: a plan, four bounded finding
 *    parts, the synthesis, and one return of whatever code refused, by
 *    sentence or suggestion number); code checks every sentence and
 *    suggestion, drops what still fails, and assembles the sheet text with
 *    the suggestions' state now (`f-l1-sheet`);
 * 2. L3 (PR E4, `fakta-naskah.ts`): the draft written from the writer's
 *    sheet only (claims by number, the priority suggestions), checked
 *    against it; one rewrite, then the queue (R-06). `keepSheet` still
 *    reads the sheet once more as a safety net;
 * 3. L5 (PR E4): the reader, once: a verdict per suggestion with the
 *    deciding passage (code checks it stands in the target) and the R-07
 *    pairs;
 * 4. assembly and check (R-08): the verdicts move suggestions out of the
 *    priorities (never in), the pairs are applied one by one, and a pair
 *    that adds a problem is undone and listed (R-07); then `periksa` at
 *    `rakit` assembles the report. The `report` record is ALWAYS saved, with
 *    its R-08 result inside the body, so the result belongs to that version
 *    (the version is the hash of the body) and a held report can be read on
 *    the review card.
 *
 * The model answers come from `FaktaModels`: the sample answers stored with
 * the tests (`npm run clinic:replay`), the synthetic answers in synthetic
 * mode (`fakta-synthetic.ts`), or (PR E5a) the real adapters in
 * `fakta-models.ts`. Since PR E5b the engine routes every `fakta` order's
 * report half here (`clinicReportStep` in `report-steps.ts`), never to the
 * E5 report steps.
 */
import type { SpendDb } from "../spending/spend-ledger";
import { buildEvidenceTable } from "./evidence-table";
import {
  lookupFact,
  type Fact,
  type FactBook,
  type KnownNames,
} from "./fact-book";
import {
  CASE_CHANGED,
  caseStillFrozen,
  frozenAnswers,
  frozenSearchIndex,
  frozenSources,
  FrozenCaseError,
  type FrozenCase,
} from "./fakta-case";
import {
  applyKoreksi,
  bagianPrompt,
  bagianTexts,
  BAGIAN,
  finalBagian,
  finalSintesis,
  knownRefs,
  kelayakanPrioritas,
  koreksiPrompt,
  L1_SYSTEM,
  L1_TOKENS,
  masalahBagian,
  masalahSintesis,
  parseBagian,
  parseKoreksi,
  parseRencana,
  parseSintesis,
  rakitLembar,
  rencanaPrompt,
  sintesisPrompt,
  sintesisTexts,
  UnreadableSheetError,
  type BagianL1,
  type DaftarMasalah,
  type DibuangL1,
  type Dikembalikan,
  type KoreksiL1,
  type HasilLembar,
  type KonteksL1,
  type SaranHasil,
} from "./fakta-lembar";
import {
  bagianPeriksa,
  bagianTurun,
  hapusHal,
  saranDiBagianSatu,
  hapusKlaim,
  sisipkanBagianKode,
  L3_SYSTEM,
  L5_SYSTEM,
  naskahInput,
  naskahPrompt,
  naskahUlangPrompt,
  parseNaskah,
  parsePembaca,
  pasanganLengkap,
  pembacaPrompt,
  periksaNaskah,
  terapkanPutusan,
  type HasilNaskah,
  type JawabanL5,
  type PutusanTampil,
} from "./fakta-naskah";
import { bangunBerkas } from "./fakta-berkas";
import type { KasusRakit } from "./fakta-rakit";
import type { ReportQuestion } from "./count";
import type { ProfileRow } from "./recipe-evidence";
import {
  callBoundUsd,
  FAKTA_TARGET_MS,
  faktaMaxTokens,
  L3_JATAH,
  L3_TOKENS,
  L5_TOKENS,
  MODEL_PRICES,
} from "./call-table";
import type { SearchIndex } from "./evidence-table";
import { sha256Hex } from "../orders/link-secret";
import { SpendCapError } from "../spending/provider-spend";
import type { ClinicIntake } from "./intake";
import type { CallMeta } from "./providers";
import type { NameFormsRecord } from "./name-forms";
import { periksa, uraiMasalah, type Masalah } from "./periksa";
import { missingSections } from "./recipe-report";
import { firstRecordAt, getRecord, putRecord } from "./records";
import { indonesianDate, type SavedReport } from "./report-steps";

/** One suggestion of the report ("### Hal N.") and what stands behind it. */
export type Saran = {
  judul: string;
  /** The findings it names ("Temuan 3"). */
  temuan: number[];
  rujukan: Array<{ key: string; nilai: string; ids: string[] }>;
  kutipan: Array<{ id: string; sumber: string; teks: string }>;
  /** Evidence ids the kept sentences of its findings cite ("H-2"). */
  bukti?: Array<{ id: string; sumber: string }>;
  /** Sentences dropped from the findings it names (R-05): never support,
   * only a warning that its base is thinner than the sheet meant. */
  dasarDibuang: string[];
};

/** Spec 032 R-08, saved inside the `report` record's body. */
export type HasilR08 = {
  /** No holding problem: Kirim may follow once the PDF opened. */
  passed: boolean;
  problems: Masalah[];
  fixes: string[];
  notes: string[];
  /** R-05: sheet sentences dropped by code, with the reasons. */
  dropped: Array<{ bagian: string; kalimat: string; alasan: string[] }>;
  /** R-07: reader pairs undone, with the problems they would add. */
  undone: Array<{ lama: string; baru: string; alasan: string[] }>;
  /** R-07: reader pairs that stay; `rujukanBerubah` when the pair changed
   * the references or quotes the sentence stands on. */
  accepted?: Array<{ lama: string; baru: string; rujukanBerubah?: string }>;
  saran: Saran[];
  /** Problems found at each stage before assembly (shown, not held). */
  stages: { L1: number; L3: number; L5: number };
  /** PR E3: the investigator's structured sheet: its suggestions with the
   * state now and its evidence, its guesses, the share of known
   * references on the first answers, and the size of every call. */
  lembar?: {
    saran: SaranHasil[];
    dugaan: HasilLembar["dugaan"];
    dikembalikan: number;
    /** The returned items with their problems and replacements. */
    kembali?: Dikembalikan[];
    rujukan: HasilLembar["rujukan"];
    panggilan: PanggilanL1[];
  };
  /** PR E4, R-06: the writer's drafts and what code held in each; the
   * words of factual paragraphs found nowhere in the sheet (sent to the
   * reader); whether the draft still failed after the one rewrite. */
  naskah?: {
    percobaan: Array<{ langkah: string; masalah: string[] }>;
    kataBaru: HasilNaskah["kataBaru"];
    /** Unreferenced sentences mostly not in the sheet (flagged only). */
    kalimatBaru?: string[];
    ditahan: boolean;
  };
  /** PR E4, R-07: the reader's verdicts as applied or rejected, and the
   * "Hal" blocks code removed after a verdict. */
  pembaca?: {
    putusan: PutusanTampil[];
    halDihapus: string[];
  };
  /** PR E4: the L3 and L5 calls with their sizes, time and cost. */
  panggilanModel?: PanggilanL1[];
  /** PR E5a: the tries of L1, L3 and L5 that gave no saved answer. */
  gagalModel?: PanggilanGagal[];
  /** F2 (Fable, PR #267): the report has no main suggestion; shown on the
   * card above everything else. */
  peringatan?: string;
};

/** One L1 call as saved: sizes in characters, time and cost; with a real
 * model (PR E5a) also the model id and the token counts it reported. */
export type PanggilanL1 = {
  langkah: string;
  percobaan: number;
  masuk: number;
  keluar: number;
  ms: number;
  costUsd: number;
  model?: string;
  tokenMasuk?: number | null;
  tokenKeluar?: number | null;
  /** PR E5b: took more than 192 seconds (80% of the call limit): counts
   * against AC-07 even though its answer was saved. */
  lewatTarget?: boolean;
};

/** PR E5a: one try that gave no saved answer (an error, a cut or an
 * unreadable answer, or the spending limit before it was sent). */
export type PanggilanGagal = {
  tahap: "L1" | "L3" | "L5";
  langkah: string;
  percobaan: number;
  alasan: string;
  terpotong: boolean;
  /** Refused by the spending limit: never sent, not a try. */
  belumTerkirim: boolean;
  /** PR E5b: ended by the call's time limit (never sent again). */
  waktuHabis?: boolean;
  /** PR E5b: the process stopped before the answer was saved. */
  terputus?: boolean;
  /** PR E5b: `costUsd` is the reserved bound, an estimate: the real cost
   * is unknown (a timeout, or a call cut off by a stopped process). */
  taksiran?: boolean;
  /** PR E5b: took more than 192 seconds. */
  lewatTarget?: boolean;
  model?: string;
  ms: number;
  costUsd: number;
};

export type FaktaSavedReport = SavedReport & { periksa: HasilR08 };

export type ReaderPair = { lama: string; baru: string };

/** One model call of the report half: L1 (the plan, a finding part, the
 * one return of a part or of the synthesis, the synthesis), L3 (the draft
 * and its one rewrite) or L5 (the reader). */
export type ModelCall = {
  orderId: string;
  /** L1: "rencana", "bagian-1" … "bagian-4", "koreksi-bagian-2",
   * "sintesis", "koreksi-sintesis"; L3: "naskah", "naskah-ulang"; L5:
   * "pembaca". */
  langkah: string;
  system: string;
  user: string;
  maxTokens: number;
};
export type PenyelidikCall = ModelCall;

/** `cut`: the answer stopped at the output allowance (Fable, PR #265).
 * `meta` (PR E5a): what a real provider reported about the call. */
export type ModelAnswer = {
  text: string;
  costUsd: number;
  cut?: boolean;
  meta?: CallMeta;
  /** PR E5b: how long the call took, from sending to the whole answer
   * (the real adapters measure it; otherwise `savedCall` does). */
  ms?: number;
};

/** The model steps. Each answer is saved before it is used. */
export type FaktaModels = {
  penyelidik(call: ModelCall): Promise<ModelAnswer>;
  /** L3 (PR E4): the draft, as Markdown with `[[klaim:…]]` markers. */
  naskah(call: ModelCall): Promise<ModelAnswer>;
  /** L5 (PR E4): the reader's verdicts and pairs, as JSON. */
  pembaca(call: ModelCall): Promise<ModelAnswer>;
  /** PR E5a: the model id each step sends, written with every try before
   * the call (sample answers have none). */
  model?: { penyelidik: string; naskah: string; pembaca: string };
};

/** PR E5a: the most of a model's raw answer kept with a try that failed
 * (cut or unreadable), in characters. A saved answer is kept whole: code
 * reads it again, and its output allowance bounds it. */
export const MENTAH_MAX_CHARS = 20_000;

export type FaktaReportDeps = {
  db: SpendDb;
  now: () => Date;
  models: FaktaModels;
};

export type FaktaStepResult =
  | { kind: "progress"; did: string }
  | { kind: "report_done" }
  | { kind: "failed"; code: string };

/** The fact book of a frozen case: the saved facts, and the evidence table
 * rebuilt from the frozen records by the same function (never saved). */
export async function faktaBook(
  db: SpendDb,
  orderId: string,
  frozen: FrozenCase,
): Promise<FactBook | null> {
  const saved = await getRecord<{
    caseSha256: string;
    facts: Record<string, Fact>;
    known?: KnownNames;
  }>(db, orderId, "fact-book");
  if (!saved || saved.caseSha256 !== frozen.sha256) return null;
  const answers = await frozenAnswers(db, orderId, frozen);
  const sources = await frozenSources(db, orderId, frozen);
  return {
    facts: saved.facts,
    known: saved.known,
    evidence: buildEvidenceTable({ ...answers, ...sources }),
  };
}

/** Splits a line into sentences without cutting inside `{{…}}`. */
export function sentences(line: string): string[] {
  const mask = line.replace(/\{\{[^]*?\}\}/g, (m) => "x".repeat(m.length));
  const out: string[] = [];
  let start = 0;
  for (const m of mask.matchAll(/[.!?](?=\s+["“(\[{A-Z*])/g)) {
    const end = (m.index ?? 0) + 1;
    out.push(line.slice(start, end));
    start = end;
  }
  out.push(line.slice(start));
  return out.filter((s) => s.trim());
}

/**
 * R-05 (code part): every sentence of the sheet is read by `periksa`; a
 * sentence with a problem is dropped and listed with its section and
 * reasons. Headings and table rows are read whole.
 */
export function keepSheet(
  sheet: string,
  book: FactBook,
): { kept: string; dropped: HasilR08["dropped"]; problems: number } {
  const dropped: HasilR08["dropped"] = [];
  let bagian = "";
  let problems = 0;
  const lines = sheet.split("\n").map((line) => {
    const heading = /^#{1,4}\s+(.*)$/.exec(line);
    if (heading) {
      bagian = heading[1].trim();
      const found = periksa({ tahap: "L1", text: bagian, book }).problems;
      if (!found.length) return line;
      // A heading with a problem keeps only its number ("Temuan 1."), so
      // the sections stay in place.
      problems += found.length;
      dropped.push({ bagian, kalimat: bagian, alasan: found.map(uraiMasalah) });
      const marks = /^(#{1,4}\s+)((?:Temuan|Hal)\s+\d+\.|\d+\.)?/.exec(line)!;
      return `${marks[1]}${marks[2] ?? ""}`.trimEnd();
    }
    if (!line.trim()) return line;
    const lead = /^(\s*(?:[-*]\s+|\d+\.\s+)?)/.exec(line)?.[1] ?? "";
    const parts = /^\s*\|/.test(line)
      ? [line]
      : sentences(line.slice(lead.length));
    const keep = parts.filter((s) => {
      const found = periksa({ tahap: "L1", text: s, book }).problems;
      if (!found.length) return true;
      problems += found.length;
      dropped.push({
        bagian,
        kalimat: s.trim(),
        alasan: found.map(uraiMasalah),
      });
      return false;
    });
    if (/^\s*\|/.test(line)) return keep.length ? line : "";
    const text = keep.join("").trim();
    return text ? `${lead}${text}` : "";
  });
  return {
    kept: lines.join("\n").replace(/\n{3,}/g, "\n\n"),
    dropped,
    problems,
  };
}

/** The references and quotes in a text, as "key" and "kutip:ID" strings. */
function refsIn(text: string): string[] {
  return [
    ...[
      ...text.matchAll(/\{\{(?!kutip:)([^{}|]+?)(?:\s*\|\s*[xy])?\s*\}\}/g),
    ].map((m) => m[1].trim()),
    ...[...text.matchAll(/\{\{kutip:([A-Z]-[A-Z0-9]+(?:-\d+)?):/g)].map(
      (m) => `kutip:${m[1]}`,
    ),
  ];
}

/** "chatgpt.P1.sendiri (1 dari 5)", or the quote's id and source. */
function refLabel(ref: string, book: FactBook): string {
  if (ref.startsWith("kutip:")) {
    const id = ref.slice(6);
    return `kutipan ${id} (${book.evidence[id]?.label ?? "tidak dikenal"})`;
  }
  const f = lookupFact(book, ref);
  return `${ref} (${!f ? "tidak dikenal" : f.y === 0 ? "penyebut nol" : `${f.x} dari ${f.y}`})`;
}

/** The required sections a draft lacks before code assembles it: the
 * appendices are code's, and the question table is its marker. */
function draftSectionsMissing(text: string): string[] {
  const missing = missingSections(text)
    .map((f) =>
      f.alasan.replace(/^Bagian wajib tidak ada: /, "").replace(/\.$/, ""),
    )
    .filter(
      (n) =>
        n !== "Lampiran A" &&
        n !== "Lampiran B" &&
        n !== "tabel hasil per pertanyaan",
    );
  if (!text.includes("[[tabel:pertanyaan]]"))
    missing.push("tabel hasil per pertanyaan");
  return missing;
}

/**
 * R-07: the reader's pairs, applied one at a time. A pair is undone and
 * listed when its old text is not in the draft exactly once, when it adds
 * a problem `periksa` finds, or when it removes a required section (the
 * pair, not the report: Fable, PR #264). A pair that stays is listed too;
 * when it changes which references or quotes the sentence stands on (a
 * valid key swapped for another valid key with another value), the card
 * says so.
 */
export function applyReaderPairs(
  draft: string,
  pairs: ReaderPair[],
  book: FactBook,
  /** PR E4: the draft's own check against the writer's sheet (claim
   * numbers, swapped keys, moved quotes); a pair that adds one of its
   * problems is undone too. */
  extra: (text: string) => string[] = () => [],
): {
  text: string;
  undone: HasilR08["undone"];
  accepted: NonNullable<HasilR08["accepted"]>;
} {
  const undone: HasilR08["undone"] = [];
  const accepted: NonNullable<HasilR08["accepted"]> = [];
  let text = draft;
  let current = periksa({ tahap: "L5", text, book }).problems;
  let currentExtra = new Set(extra(text));
  let sections = new Set(draftSectionsMissing(text));
  for (const pair of pairs) {
    if (!pair.lama || text.split(pair.lama).length !== 2) {
      undone.push({
        ...pair,
        alasan: ["Teks lama tidak ditemukan persis satu kali di naskah."],
      });
      continue;
    }
    const next = text.replace(pair.lama, () => pair.baru);
    const found = periksa({ tahap: "L5", text: next, book }).problems;
    const before = new Set(current.map(uraiMasalah));
    const nextExtra = extra(next);
    const added = [
      ...found.map(uraiMasalah).filter((p) => !before.has(p)),
      ...nextExtra.filter((p) => !currentExtra.has(p)),
    ].filter((p, i, a) => a.indexOf(p) === i);
    const lost = draftSectionsMissing(next).filter((n) => !sections.has(n));
    if (found.length > current.length || added.length || lost.length) {
      undone.push({
        ...pair,
        alasan: [
          ...added,
          ...lost.map((n) => `Menghapus bagian wajib: ${n}.`),
          ...(added.length || lost.length ? [] : ["Menambah masalah."]),
        ],
      });
      continue;
    }
    const was = refsIn(pair.lama);
    const now = refsIn(pair.baru);
    const gone = was.filter((r) => !now.includes(r));
    const came = now.filter((r) => !was.includes(r));
    accepted.push({
      ...pair,
      ...(gone.length || came.length
        ? {
            rujukanBerubah: `Rujukan berubah: ${gone.map((r) => refLabel(r, book)).join(", ") || "tidak ada"} → ${came.map((r) => refLabel(r, book)).join(", ") || "tidak ada"}`,
          }
        : {}),
    });
    text = next;
    current = found;
    currentExtra = new Set(nextExtra);
    sections = new Set(draftSectionsMissing(next));
  }
  return { text, undone, accepted };
}

/** The sections of a sheet by finding number ("Temuan 3"). */
function findingOf(bagian: string): number | null {
  const m = /^Temuan\s+(\d+)\b/i.exec(bagian);
  return m ? Number(m[1]) : null;
}

/** The kept text of each finding of the sheet, by its number. */
function findingsOf(sheet: string): Map<number, string> {
  const out = new Map<number, string>();
  const heads = [...sheet.matchAll(/^#{2,4}\s+Temuan\s+(\d+)\b.*$/gm)];
  heads.forEach((h) => {
    const rest = sheet.slice((h.index ?? 0) + h[0].length);
    const stop = rest.search(/^#{1,4}\s/m);
    out.set(Number(h[1]), stop >= 0 ? rest.slice(0, stop) : rest);
  });
  return out;
}

/** Evidence ids cited in brackets ("[H-2]", "[C-N2-1, C-N2-2; H-17]"). */
function citedIn(text: string): string[] {
  const ids: string[] = [];
  for (const b of text.matchAll(/\[([^\][]*\b[CGHP]-[A-Z0-9]+[^\][]*)\]/g))
    for (const m of b[1].matchAll(/\b([CG]-[A-Z]\d+-\d+|[HP]-\d+)\b/g))
      if (!ids.includes(m[1])) ids.push(m[1]);
  return ids;
}

/**
 * The report's suggestions ("### Hal N.") with the evidence that still
 * stands behind them (Astra and Fable, PR #264): the references and quotes
 * in the suggestion itself, and those in the kept sentences of the
 * findings it names, with the evidence ids those sentences cite (H-2 for
 * the braces page). Dropped sentences are never support: they are listed
 * apart, as a warning.
 */
export function suggestionsOf(
  draft: string,
  book: FactBook,
  keptSheet: string,
  dropped: HasilR08["dropped"],
): Saran[] {
  const out: Saran[] = [];
  const findings = findingsOf(keptSheet);
  for (const h of draft.matchAll(/^###\s+Hal\s+\d+\.\s*(.+)$/gm)) {
    const rest = draft.slice((h.index ?? 0) + h[0].length);
    const stop = rest.search(/^#{1,3}\s/m);
    const body = stop >= 0 ? rest.slice(0, stop) : rest;
    const temuan = [
      ...new Set(
        [...body.matchAll(/Temuan\s+(\d+)/g)].map((m) => Number(m[1])),
      ),
    ].sort((a, b) => a - b);
    const base = [body, ...temuan.map((n) => findings.get(n) ?? "")].join("\n");
    const rujukan: Saran["rujukan"] = [];
    for (const m of base.matchAll(
      /\{\{(?!kutip:)([^{}|]+?)(?:\s*\|\s*[xy])?\s*\}\}/g,
    )) {
      const key = m[1].trim();
      if (rujukan.some((r) => r.key === key)) continue;
      const f = lookupFact(book, key);
      rujukan.push({
        key,
        nilai: !f
          ? "tidak dikenal"
          : f.y === 0
            ? "penyebut nol"
            : `${f.x} dari ${f.y}`,
        ids: f?.ids ?? [],
      });
    }
    const kutipan: Saran["kutipan"] = [];
    for (const m of base.matchAll(
      /\{\{kutip:([A-Z]-[A-Z0-9]+(?:-\d+)?):"([^"{}]*)"\}\}/g,
    ))
      if (!kutipan.some((k) => k.id === m[1] && k.teks === m[2]))
        kutipan.push({
          id: m[1],
          sumber: book.evidence[m[1]]?.label ?? `bukti ${m[1]} tidak dikenal`,
          teks: m[2],
        });
    const bukti = citedIn(base)
      .filter((id) => !kutipan.some((k) => k.id === id))
      .map((id) => ({
        id,
        sumber: book.evidence[id]?.label ?? `bukti ${id} tidak dikenal`,
      }));
    out.push({
      judul: h[1].trim(),
      temuan,
      rujukan,
      kutipan,
      bukti,
      dasarDibuang: dropped
        .filter((d) => {
          const n = findingOf(d.bagian);
          return n !== null && temuan.includes(n);
        })
        .map((d) => `${d.bagian}: ${d.kalimat}`),
    });
  }
  return out.slice(0, 3);
}

/** The `f-l1-sheet` record: the assembled sheet, and (PR E3) the
 * structured result behind it and the calls that made it. */
type FaktaSheet = {
  text: string;
  hasil?: HasilLembar;
  panggilan?: PanggilanL1[];
};

/** One saved L1 answer (`f-l1-call`, item `<langkah>#<versi>`). */
type L1Record = {
  langkah: string;
  /** The first 16 hex digits of the SHA-256 of the system and user text:
   * a changed input is a new call, never a stale answer. */
  versi: string;
  percobaan: number;
  text: string;
  /** Input and output size in characters. */
  masuk: number;
  keluar: number;
  /** PR E5a: the model id sent, the token counts the provider reported
   * (null when it named none) and why it stopped. */
  model?: string;
  tokenMasuk?: number | null;
  tokenKeluar?: number | null;
  berhenti?: string | null;
  /** PR E5b: took more than 192 seconds. */
  lewatTarget?: boolean;
};

/** Spec 032 failure table: a call that fails for technical reasons is
 * tried three times, then the order waits for the founder (R-14). */
export const MAX_L1_TRIES = 3;

/** PR E5b (Fable, PR #268 2a): the daily cap (or an unreadable ledger)
 * refuses a call before it is sent; the order waits a later step, at most
 * this many times per call, then waits for the founder. Each wait writes
 * two records, so they stay bounded. */
export const MAX_SPEND_WAITS = 3;

/** PR E5b: what an answer cut at its output allowance leads to.
 * - "double": one more try with twice the allowance, only when that still
 *   fits the 192-second target (the plan, the returns, the synthesis);
 * - "split": the caller splits the work in two (an L1 finding part);
 * - "founder": the order waits for the founder (L5, the halves);
 * - "ladder": L3 (the draft and its rewrite) measures: the next step of
 *   `L3_JATAH` (20,000, 30,000, 40,000) by itself, never an allowance
 *   already tried; cut at the top, the order waits (`ladderOf`).
 * PR E5c (Fable, PR #269 note 1): after a cut the order waits; Lanjutkan
 * sends the cut request once more, at the largest allowance already allowed
 * for it, except a part, which goes straight to its halves, and L3, which
 * goes on at the next step of its ladder (the review card says so,
 * `model_cut`). */
export type CutPolicy = "double" | "split" | "founder" | "ladder";

/**
 * L3 allowance ladder (Yasir's decision after the paid AC-07 order
 * 70bd8f53feca367a204fbf4fa5c35ef9, cut at 10,000 tokens): the allowance a
 * call of this item is sent at next is the first step of `L3_JATAH` above
 * the largest allowance it was ever sent at (any try that was sent: cut,
 * timed out, failed or cut off; a try the spending limit refused before it
 * was sent does not count), Lanjutkan or not. So an allowance already tried
 * is never sent again, and an order that waits after a 10,000 cut starts
 * at 20,000. `next` is null when the ladder is used up. `topCut`: the try
 * at the largest allowance was cut.
 */
async function ladderOf(
  db: SpendDb,
  orderId: string,
  tahap: TahapModel,
  item: string,
): Promise<{ tried: number; next: number | null; topCut: boolean }> {
  const row = await db
    .prepare(
      `SELECT
         (SELECT MAX(CAST(json_extract(t.body, '$.maxTokens') AS INTEGER))
            FROM clinic_records t
           WHERE t.order_id = ?1 AND t.kind = ?3 AND t.item LIKE ?2
             AND NOT EXISTS (SELECT 1 FROM clinic_records g
               WHERE g.order_id = ?1 AND g.kind = ?4 AND g.item = t.item
                 AND json_extract(g.body, '$.belumTerkirim') = 1)) AS tried,
         (SELECT MAX(CAST(json_extract(g.body, '$.maxTokens') AS INTEGER))
            FROM clinic_records g
           WHERE g.order_id = ?1 AND g.kind = ?4 AND g.item LIKE ?2
             AND json_extract(g.body, '$.cut') = 1) AS cut`,
    )
    .bind(orderId, `${item}#%`, `f-${tahap}-try`, `f-${tahap}-gagal`)
    .first<{ tried: number | null; cut: number | null }>();
  const tried = row?.tried ?? 0;
  return {
    tried,
    next: L3_JATAH.find((j) => j > tried) ?? null,
    topCut: tried > 0 && row?.cut === tried,
  };
}

/**
 * The review card's next L3 allowance: when the last model try that was
 * sent is an L3 try that gave no answer, the allowance Lanjutkan will send
 * it at (`jatah`, null when the ladder is used up); otherwise null.
 */
export async function l3NextOf(
  db: SpendDb,
  orderId: string,
): Promise<{ langkah: string; jatah: number | null } | null> {
  const last = await db
    .prepare(
      `SELECT kind, item FROM clinic_records
       WHERE order_id = ?1 AND kind IN ('f-l1-gagal', 'f-l3-gagal', 'f-l5-gagal')
         AND COALESCE(json_extract(body, '$.belumTerkirim'), 0) != 1
       ORDER BY created_at DESC, rowid DESC LIMIT 1`,
    )
    .bind(orderId)
    .first<{ kind: string; item: string }>();
  if (last?.kind !== "f-l3-gagal") return null;
  const [langkah, versi] = last.item.split("#");
  const item = `${langkah}#${versi}`;
  if (await getRecord(db, orderId, "f-l3-call", item)) return null;
  const { next } = await ladderOf(db, orderId, "l3", item);
  return { langkah, jatah: next };
}

/** PR E5b: a call that hit its time limit. Its cost is unknown and its
 * reservation stays held; the same request is not sent again unless the
 * founder presses Lanjutkan. */
export class ModelTimeoutError extends Error {
  constructor(
    readonly ms: number,
    cause?: unknown,
  ) {
    super(
      `Panggilan berhenti pada batas waktu sesudah ${Math.round(ms / 1000)} detik.`,
    );
    this.name = "ModelTimeoutError";
    if (cause !== undefined) this.cause = cause;
  }
}

/** Tries of one model call (same step, same input) since the founder last
 * pressed Lanjutkan. A try is written BEFORE the call (Fable, PR #265), so
 * a process that dies mid-call still counts; a call the spending limit
 * refused before it was sent does not. `cuts`: answers that stopped at the
 * output allowance; `cutsEver`: the same, Lanjutkan or not (PR E5c, Fable
 * PR #269 note 1: a part known to be cut is never sent whole again);
 * `timeouts`: calls ended by the time limit; `waits`: calls the daily cap
 * or the ledger refused before they were sent. */
async function triesOf(
  db: SpendDb,
  orderId: string,
  tahap: TahapModel,
  item: string,
) {
  const since = `AND created_at > COALESCE(
               (SELECT release_resumed_at FROM orders WHERE id = ?1), '')`;
  const row = await db
    .prepare(
      `SELECT
         (SELECT COUNT(*) FROM clinic_records
           WHERE order_id = ?1 AND kind = ?3 AND item LIKE ?2 ${since}) AS n,
         (SELECT COUNT(*) FROM clinic_records
           WHERE order_id = ?1 AND kind = ?4 AND item LIKE ?2
             AND json_extract(body, '$.belumTerkirim') = 1 ${since}) AS unsent,
         (SELECT COUNT(*) FROM clinic_records
           WHERE order_id = ?1 AND kind = ?4 AND item LIKE ?2
             AND json_extract(body, '$.cut') = 1 ${since}) AS cuts,
         (SELECT COUNT(*) FROM clinic_records
           WHERE order_id = ?1 AND kind = ?4 AND item LIKE ?2
             AND json_extract(body, '$.cut') = 1) AS cutsEver,
         (SELECT COUNT(*) FROM clinic_records
           WHERE order_id = ?1 AND kind = ?4 AND item LIKE ?2
             AND json_extract(body, '$.waktuHabis') = 1 ${since}) AS timeouts,
         (SELECT COUNT(*) FROM clinic_records
           WHERE order_id = ?1 AND kind = ?4 AND item LIKE ?2
             AND json_extract(body, '$.tunggu') = 1 ${since}) AS waits`,
    )
    .bind(orderId, `${item}#%`, `f-${tahap}-try`, `f-${tahap}-gagal`)
    .first<{
      n: number;
      unsent: number;
      cuts: number;
      cutsEver: number;
      timeouts: number;
      waits: number;
    }>();
  return {
    tries: (row?.n ?? 0) - (row?.unsent ?? 0),
    all: row?.n ?? 0,
    cuts: row?.cuts ?? 0,
    cutsEver: row?.cutsEver ?? 0,
    timeouts: row?.timeouts ?? 0,
    waits: row?.waits ?? 0,
  };
}

/** The bound a call reserved before it was sent (its input and every
 * output token allowed): the cost recorded, as an estimate, for a try whose
 * real cost is unknown. Sample answers name no model and cost nothing. */
function reservedUsd(
  model: string | undefined,
  inputChars: number,
  maxTokens: number,
): number {
  if (!model || !MODEL_PRICES[model]) return 0;
  return callBoundUsd({ model, inputChars, maxTokens });
}

/**
 * PR E5b (Astra, point 2): a try on record with no outcome is a call the
 * process did not live to finish (killed between sending and saving). It
 * may have been billed, and its reservation stays held in the ledger; it
 * gets a failure record with the reserved bound as its estimated cost, so
 * the card counts it. Written once per try; the call itself may be tried
 * again (it never answered), within the three tries.
 */
async function recordCutOff(
  db: SpendDb,
  orderId: string,
  tahap: TahapModel,
  item: string,
  now: Date,
): Promise<void> {
  const { results } = await db
    .prepare(
      `SELECT t.item, t.body FROM clinic_records t
       WHERE t.order_id = ?1 AND t.kind = ?3 AND t.item LIKE ?2
         AND NOT EXISTS (SELECT 1 FROM clinic_records g
           WHERE g.order_id = ?1 AND g.kind = ?4 AND g.item = t.item)
       ORDER BY t.created_at, t.rowid`,
    )
    .bind(orderId, `${item}#%`, `f-${tahap}-try`, `f-${tahap}-gagal`)
    .all<{ item: string; body: string }>();
  for (const r of results) {
    const b = JSON.parse(r.body) as {
      langkah: string;
      versi: string;
      percobaan: number;
      maxTokens: number;
      masuk: number;
      model?: string;
    };
    await putRecord(db, {
      orderId,
      kind: `f-${tahap}-gagal`,
      item: r.item,
      body: {
        langkah: b.langkah,
        versi: b.versi,
        percobaan: b.percobaan,
        masuk: b.masuk,
        maxTokens: b.maxTokens,
        ...(b.model ? { model: b.model } : {}),
        error: "proses berhenti sebelum jawaban tersimpan",
        terputus: 1,
        taksiran: 1,
      },
      costUsd: reservedUsd(b.model, b.masuk, b.maxTokens),
      now,
    });
  }
}

/** Every saved call of one model step with its sizes, time and cost, in
 * order. */
async function callsOf(
  db: SpendDb,
  orderId: string,
  tahap: TahapModel,
): Promise<PanggilanL1[]> {
  const { results } = await db
    .prepare(
      `SELECT body, cost_usd, ms FROM clinic_records
       WHERE order_id = ?1 AND kind = ?2 ORDER BY created_at, rowid`,
    )
    .bind(orderId, `f-${tahap}-call`)
    .all<{ body: string; cost_usd: number; ms: number }>();
  return results.map((r) => {
    const b = JSON.parse(r.body) as L1Record;
    return {
      langkah: b.langkah,
      percobaan: b.percobaan,
      masuk: b.masuk,
      keluar: b.keluar,
      ms: r.ms,
      costUsd: r.cost_usd,
      ...(b.model
        ? {
            model: b.model,
            tokenMasuk: b.tokenMasuk ?? null,
            tokenKeluar: b.tokenKeluar ?? null,
          }
        : {}),
      ...(b.lewatTarget ? { lewatTarget: true } : {}),
    };
  });
}

/** PR E5a: every try of L1, L3 and L5 that gave no saved answer, in
 * order. Only the fields below reach the card: never the raw answer
 * (`mentah`), which stays in its record. */
export async function failedCallsOf(
  db: SpendDb,
  orderId: string,
): Promise<PanggilanGagal[]> {
  const { results } = await db
    .prepare(
      `SELECT kind, body, cost_usd, ms FROM clinic_records
       WHERE order_id = ?1 AND kind IN ('f-l1-gagal', 'f-l3-gagal', 'f-l5-gagal')
       ORDER BY created_at, rowid`,
    )
    .bind(orderId)
    .all<{ kind: string; body: string; cost_usd: number; ms: number }>();
  return results.map((r) => {
    const b = JSON.parse(r.body) as {
      langkah: string;
      percobaan?: number;
      error?: string;
      cut?: number;
      belumTerkirim?: number;
      waktuHabis?: number;
      terputus?: number;
      taksiran?: number;
      lewatTarget?: number;
      model?: string;
    };
    return {
      tahap: r.kind.slice(2, 4).toUpperCase() as PanggilanGagal["tahap"],
      langkah: b.langkah,
      percobaan: b.percobaan ?? 0,
      alasan: b.error ?? "",
      terpotong: b.cut === 1,
      belumTerkirim: b.belumTerkirim === 1,
      ...(b.waktuHabis === 1 ? { waktuHabis: true } : {}),
      ...(b.terputus === 1 ? { terputus: true } : {}),
      ...(b.taksiran === 1 ? { taksiran: true } : {}),
      ...(b.lewatTarget === 1 ? { lewatTarget: true } : {}),
      ...(b.model ? { model: b.model } : {}),
      ms: r.ms,
      costUsd: r.cost_usd,
    };
  });
}

/** The model steps of the report half, as their record kinds name them. */
type TahapModel = "l1" | "l3" | "l5";

/** The `FaktaModels` step that answers each model step. */
const PERAN = {
  l1: "penyelidik",
  l3: "naskah",
  l5: "pembaca",
} as const satisfies Record<TahapModel, keyof FaktaModels>;

/** PR E5a: what a real provider reported, as saved with a call or try. */
function metaBody(meta: CallMeta | undefined) {
  return meta
    ? {
        model: meta.model,
        tokenMasuk: meta.inputTokens,
        tokenKeluar: meta.outputTokens,
        berhenti: meta.stop,
      }
    : {};
}

const waitFor = (code: string): { step: FaktaStepResult } => ({
  step: { kind: "failed", code },
});

/**
 * One model call, saved (PR E3 for L1; PR E4 for L3 and L5): per order,
 * step, input version and try. The try is on record before the call, so a
 * process that dies mid-call still counts (and, PR E5b, gets its possible
 * cost recorded on the next step); a call the spending limit refused before
 * it was sent does not. A saved answer is read, never asked again. Each
 * call is one scheduler step: the step that makes it returns progress, and
 * the next one reads it.
 *
 * PR E5b (Fable, PR #268; Astra, 91-astra-batas-waktu.md):
 * - the output allowance must fit the 192-second target for this input
 *   (`faktaMaxTokens`), or the order waits for the founder before anything
 *   is sent; except L3 (cut policy "ladder"), which measures: its
 *   allowance is the next step of its ladder above every allowance already
 *   sent for it (a timeout or a technical failure included), so it is
 *   never sent at an allowance already tried, and it is not held to the
 *   target;
 * - every saved call and failed try records its time, and a flag when it
 *   took more than 192 seconds (it still counts against AC-07);
 * - a cut answer follows `onCut` (see `CutPolicy`);
 * - a timeout is never sent again on its own: the order waits for the
 *   founder, and the try records the reserved bound as its estimated cost,
 *   not USD 0; Lanjutkan sends it once more (PR E5c: the card says so);
 * - a technical failure (an error, an unreadable answer) is tried three
 *   times, then the order waits;
 * - the order limit goes to the runner; `order_refused` waits for the
 *   founder; the daily cap waits a later step, at most `MAX_SPEND_WAITS`
 *   times, then the founder.
 */
export async function savedCall<T>(
  deps: FaktaReportDeps,
  orderId: string,
  tahap: TahapModel,
  ask: (call: ModelCall) => Promise<ModelAnswer>,
  langkah: string,
  system: string,
  user: string,
  maxTokens: number,
  parse: (text: string) => T,
  onCut: CutPolicy = "founder",
): Promise<
  { value: T; text: string } | { step: FaktaStepResult } | { cut: true }
> {
  const { db } = deps;
  const kind = (k: string) => `f-${tahap}-${k}`;
  const versi = (await sha256Hex(`${system}\n\n${user}`)).slice(0, 16);
  const item = `${langkah}#${versi}`;
  const saved = await getRecord<L1Record>(db, orderId, kind("call"), item);
  if (saved) return { value: parse(saved.text), text: saved.text };
  await recordCutOff(db, orderId, tahap, item, deps.now());
  const count = await triesOf(db, orderId, tahap, item);
  const masuk = system.length + user.length;
  // PR E5c (Fable, PR #269 note 1): a finding part that was ever cut goes
  // straight to its halves, Lanjutkan or not; it is never sent whole again.
  if (onCut === "split" && count.cutsEver) return { cut: true };
  // Never the same request again after a timeout (Astra, point 2), unless
  // the founder pressed Lanjutkan since: then it is sent once more.
  if (count.timeouts) return waitFor("model_timeout");
  const fits = faktaMaxTokens(masuk, tahap);
  let allowance = maxTokens;
  if (onCut === "ladder") {
    // The L3 ladder: the next step above every allowance already sent;
    // used up, the order waits for the founder.
    const ladder = await ladderOf(db, orderId, tahap, item);
    if (ladder.next === null)
      return waitFor(ladder.topCut ? "model_cut" : "clinic_step_failed");
    allowance = ladder.next;
  } else if (count.cutsEver) {
    // PR E5c: after a cut the order waits; Lanjutkan (the founder's choice,
    // which the card spells out) sends the request once more, at the
    // largest allowance already allowed for it. A cut since then waits
    // again.
    const cutsBefore = count.cutsEver - count.cuts;
    if (onCut === "founder") {
      if (count.cuts) return waitFor("model_cut");
    } else {
      const doubled = maxTokens * 2;
      if (cutsBefore === 0) {
        // No Lanjutkan since the first cut: one try at twice the allowance,
        // only when that fits the target.
        if (count.cuts >= 2 || doubled > fits) return waitFor("model_cut");
        allowance = doubled;
      } else {
        if (count.cuts) return waitFor("model_cut");
        allowance = doubled <= fits ? doubled : maxTokens;
      }
    }
  }
  // A cut ladder step is not a technical failure: only the other tries
  // count against the three.
  if (count.tries - (onCut === "ladder" ? count.cuts : 0) >= MAX_L1_TRIES)
    return waitFor("clinic_step_failed");
  if (count.waits >= MAX_SPEND_WAITS) return waitFor("daily_limit");
  // The allowance must fit the target for this input, before anything is
  // reserved or sent; L3 measures (the ladder) and is not held to it.
  if (onCut !== "ladder" && allowance > fits)
    return waitFor("model_time_short");
  // Unique even after Lanjutkan restarts the count.
  const tryItem = `${item}#${count.all + 1}#${deps.now().toISOString()}`;
  const percobaan = count.tries + 1;
  // PR E5a: the model id the step sends, on record before the call.
  const model = deps.models.model?.[PERAN[tahap]];
  await putRecord(db, {
    orderId,
    kind: kind("try"),
    item: tryItem,
    body: {
      langkah,
      versi,
      percobaan,
      maxTokens: allowance,
      masuk,
      ...(model ? { model } : {}),
      mulai: deps.now().toISOString(),
    },
    now: deps.now(),
  });
  const started = Date.now();
  const fail = (
    body: Record<string, unknown>,
    costUsd = 0,
    answer?: ModelAnswer,
    ms = answer?.ms ?? Date.now() - started,
  ) =>
    putRecord(db, {
      orderId,
      kind: kind("gagal"),
      item: tryItem,
      body: {
        langkah,
        versi,
        percobaan,
        masuk,
        maxTokens: allowance,
        ...(model ? { model } : {}),
        ...body,
        ...(ms > FAKTA_TARGET_MS ? { lewatTarget: 1 } : {}),
        // PR E5a: what came back, cut to a bound, with what the provider
        // reported about it (kept in the record, never on the card).
        ...(answer
          ? {
              keluar: answer.text.length,
              mentah: answer.text.slice(0, MENTAH_MAX_CHARS),
              ...metaBody(answer.meta),
            }
          : {}),
      },
      costUsd,
      ms,
      now: deps.now(),
    });
  let answer: ModelAnswer;
  try {
    answer = await ask({
      orderId,
      langkah,
      system,
      user,
      maxTokens: allowance,
    });
  } catch (error) {
    // The spending limit refused the call before it was sent: not a try.
    if (error instanceof SpendCapError) {
      const wait =
        error.reason === "limit_reached" || error.reason === "unavailable";
      await fail({
        error: error.reason,
        belumTerkirim: 1,
        ...(wait ? { tunggu: 1 } : {}),
      });
      // The order limit goes to the runner (the order waits for the
      // founder); a refused order is not the daily cap (Fable, PR #268 2a).
      if (error.reason === "order_limit") throw error;
      if (!wait) return waitFor("order_refused");
      return { step: { kind: "progress", did: `${kind(langkah)}-wait` } };
    }
    if (error instanceof ModelTimeoutError) {
      // Unknown cost: the reservation stays held, so the try records it.
      await fail(
        { error: error.message, waktuHabis: 1, taksiran: 1 },
        reservedUsd(model, masuk, allowance),
        undefined,
        error.ms,
      );
      return waitFor("model_timeout");
    }
    await fail({
      error: (error instanceof Error
        ? `${error.name}: ${error.message}`
        : "unknown"
      ).slice(0, 300),
    });
    return { step: { kind: "progress", did: `${kind(langkah)}-try` } };
  }
  if (answer.cut) {
    await fail(
      { error: "terpotong pada batas keluaran", cut: 1 },
      answer.costUsd,
      answer,
    );
    // The ladder goes on to its next step by itself, while there is one.
    const more = onCut === "ladder" && L3_JATAH.some((j) => j > allowance);
    return onCut === "founder" || (onCut === "ladder" && !more)
      ? waitFor("model_cut")
      : { step: { kind: "progress", did: `${kind(langkah)}-cut` } };
  }
  try {
    parse(answer.text);
  } catch (error) {
    if (!(error instanceof UnreadableSheetError)) throw error;
    await fail({ error: error.message.slice(0, 300) }, answer.costUsd, answer);
    return { step: { kind: "progress", did: `${kind(langkah)}-try` } };
  }
  const ms = answer.ms ?? Date.now() - started;
  await putRecord(db, {
    orderId,
    kind: kind("call"),
    item,
    body: {
      langkah,
      versi,
      percobaan,
      text: answer.text,
      masuk,
      keluar: answer.text.length,
      ...metaBody(answer.meta),
      ...(ms > FAKTA_TARGET_MS ? { lewatTarget: true } : {}),
    } satisfies L1Record,
    costUsd: answer.costUsd,
    ms,
    now: deps.now(),
  });
  return { step: { kind: "progress", did: kind(langkah) } };
}

type L1Result = { kind: "done"; hasil: HasilLembar } | FaktaStepResult;

/** PR E5b: a call whose cut policy is not "split" never answers "cut"; if
 * it did, the order would wait for the founder. */
function answered<T>(
  r: { value: T; text: string } | { step: FaktaStepResult } | { cut: true },
): { value: T; text: string } | { step: FaktaStepResult } {
  return "cut" in r ? waitFor("model_cut") : r;
}

/** PR E5b: a cut finding part's evidence list in two halves, in order (the
 * first half takes the odd one). */
export function splitHalves(ids: string[]): [string[], string[]] {
  const half = Math.ceil(ids.length / 2);
  return [ids.slice(0, half), ids.slice(half)];
}

/**
 * Spec 032 R-05 (PR E3): L1 one call per scheduler step. A plan, four
 * bounded finding parts (each with the same plan and compact dictionary,
 * and only the evidence texts the plan named for it), each part checked by
 * code and returned ONCE when something fails, then a short synthesis that
 * reads only the findings that passed, also returned once. Every answer is
 * saved per order, step and input version with its try number before it is
 * read, so a resumed order continues from the last saved part. A technical
 * failure (an error or an unreadable answer) is tried three times; content
 * code returns is never a technical failure.
 */
async function lembarStep(
  deps: FaktaReportDeps,
  orderId: string,
  intake: ClinicIntake,
  book: FactBook,
  index: SearchIndex,
  kasus: { questions: ReportQuestion[]; profiles: ProfileRow[] },
): Promise<L1Result> {
  // PR E5b: the small calls (plan, returns, synthesis) may retry once at
  // twice the allowance when that fits the target; a finding part is split
  // in two when cut, and a half that is cut again waits for the founder.
  const call = <T>(
    langkah: string,
    user: string,
    maxTokens: number,
    parse: (text: string) => T,
    onCut: CutPolicy = "double",
  ) =>
    savedCall(
      deps,
      orderId,
      "l1",
      (c) => deps.models.penyelidik(c),
      langkah,
      L1_SYSTEM,
      user,
      maxTokens,
      parse,
      onCut,
    );

  const base: Omit<KonteksL1, "temuan"> = {
    book,
    index,
    situs: intake.website,
  };
  const plan = await call(
    "rencana",
    rencanaPrompt({
      book,
      clinic: intake.name,
      area: intake.area.name,
      website: intake.website,
      keputusan: [
        intake.answers?.decision?.choice,
        intake.answers?.decision?.note,
      ]
        .filter(Boolean)
        .join(": "),
      layanan: intake.answers?.services ?? [],
    }),
    L1_TOKENS.rencana,
    parseRencana,
  ).then(answered);
  if ("step" in plan) return plan.step;

  const finals: ReturnType<typeof finalBagian>[] = [];
  const raw: BagianL1[] = [];
  const dropped: DibuangL1[] = [];
  const rujukan = { total: 0, dikenal: 0 };
  let dikembalikan = 0;
  /** The returned items with what came back for each (for the card). */
  const kembali: Dikembalikan[] = [];
  const noteBack = (problems: DaftarMasalah, koreksi: KoreksiL1 | null) => {
    for (const p of problems) {
      const k = koreksi?.kalimat ?? {};
      const sr = koreksi?.saran ?? {};
      const got =
        p.id in k
          ? (k[p.id]?.teks ?? null)
          : p.id in sr
            ? sr[p.id]
              ? `${sr[p.id]!.sasaran}: ${sr[p.id]!.keadaan_sekarang.teks}`
              : null
            : undefined;
      kembali.push({
        id: p.id,
        teks: p.teks,
        masalah: p.masalah.map((m) => m.teks),
        ...(got === undefined ? {} : { pengganti: got }),
      });
    }
  };
  for (let ke = 1; ke <= BAGIAN; ke++) {
    const before = raw.flatMap((b) => b.temuan.map((t) => t.nomor));
    const saranBefore = raw.flatMap((b) => b.saran.map((s) => s.nomor));
    const partInput = {
      book,
      rencana: plan.value,
      rencanaText: plan.text,
      ke,
      temuanMulai: Math.max(0, ...before) + 1,
      saranMulai: Math.max(0, ...saranBefore) + 1,
    };
    const part = await call(
      `bagian-${ke}`,
      bagianPrompt(partInput),
      L1_TOKENS.bagian,
      parseBagian,
      "split",
    );
    if ("step" in part) return part.step;
    let asli: BagianL1;
    let partText: string;
    if ("cut" in part) {
      // PR E5b (Fable, PR #268 1.3; Astra, 91): the part's evidence list is
      // split once into two halves with the same focus and the same
      // evidence numbers; each half is its own saved call, and the two are
      // merged before the returns and the synthesis.
      const ids = plan.value.bagian[ke - 1]?.bukti ?? [];
      if (ids.length < 2) return { kind: "failed", code: "model_cut" };
      const halves = splitHalves(ids);
      const a = answered(
        await call(
          `bagian-${ke}a`,
          bagianPrompt({ ...partInput, bukti: halves[0], paruh: 1 }),
          L1_TOKENS.bagian,
          parseBagian,
          "founder",
        ),
      );
      if ("step" in a) return a.step;
      const b = answered(
        await call(
          `bagian-${ke}b`,
          bagianPrompt({
            ...partInput,
            bukti: halves[1],
            paruh: 2,
            temuanMulai:
              Math.max(
                partInput.temuanMulai - 1,
                ...a.value.temuan.map((t) => t.nomor),
              ) + 1,
            saranMulai:
              Math.max(
                partInput.saranMulai - 1,
                ...a.value.saran.map((x) => x.nomor),
              ) + 1,
          }),
          L1_TOKENS.bagian,
          parseBagian,
          "founder",
        ),
      );
      if ("step" in b) return b.step;
      asli = {
        temuan: [...a.value.temuan, ...b.value.temuan],
        saran: [...a.value.saran, ...b.value.saran],
      };
      partText = JSON.stringify(asli, null, 2);
    } else {
      asli = part.value;
      partText = part.text;
    }
    raw.push(asli);
    const first = knownRefs(bagianTexts(asli), book);
    rujukan.total += first.total;
    rujukan.dikenal += first.dikenal;
    const ctx: KonteksL1 = {
      ...base,
      temuan: new Set(raw.flatMap((b) => b.temuan.map((t) => t.nomor))),
    };
    const problems = masalahBagian(asli, ctx);
    let koreksi = null;
    if (problems.length) {
      dikembalikan += problems.length;
      const back = answered(
        await call(
          `koreksi-bagian-${ke}`,
          koreksiPrompt({ asli: partText, masalah: problems }),
          L1_TOKENS.koreksi,
          parseKoreksi,
        ),
      );
      if ("step" in back) return back.step;
      koreksi = back.value;
    }
    noteBack(problems, koreksi);
    const fin = finalBagian(asli, applyKoreksi(asli, koreksi), ctx, koreksi);
    finals.push(fin);
    dropped.push(...fin.dropped);
  }

  // The bundles: every gap code can measure in the frozen case, built
  // before the synthesis, numbered after every suggestion of the parts.
  const berkas = bangunBerkas(
    {
      book,
      index,
      situs: intake.website,
      clinic: intake.name,
      layanan: intake.answers?.services ?? [],
      questions: kasus.questions,
      profiles: kasus.profiles,
    },
    Math.max(0, ...raw.flatMap((b) => b.saran.map((x) => x.nomor))) + 1,
  );

  // The synthesis reads only what passed.
  const preliminary = rakitLembar({
    book,
    parts: finals,
    sintesis: { cerita: [], jawaban: [], prioritas: [], belumPrioritas: [] },
    berkas,
    dropped,
    dikembalikan,
    rujukan,
  });
  const findingsText = preliminary.text.split(/^## 10\. Saran/m)[0];
  const standing = new Set(
    [...findingsText.matchAll(/^### Temuan (\d+)\./gm)].map((m) =>
      Number(m[1]),
    ),
  );
  const synth = await call(
    "sintesis",
    sintesisPrompt({
      rencanaText: plan.text,
      temuan: findingsText.replace(/^## 2\. Cerita utama\s*/m, ""),
      saran: preliminary.saran,
      berkas: { list: berkas, book },
    }),
    L1_TOKENS.sintesis,
    parseSintesis,
  ).then(answered);
  if ("step" in synth) return synth.step;
  const sctx: KonteksL1 = { ...base, temuan: standing };
  const s = synth.value;
  const first = knownRefs(sintesisTexts(s), book);
  rujukan.total += first.total;
  rujukan.dikenal += first.dikenal;
  const problems = masalahSintesis(s, sctx);
  let koreksi = null;
  if (problems.length) {
    dikembalikan += problems.length;
    const back = answered(
      await call(
        "koreksi-sintesis",
        koreksiPrompt({ asli: synth.text, masalah: problems }),
        L1_TOKENS.koreksi,
        parseKoreksi,
      ),
    );
    if ("step" in back) return back.step;
    koreksi = back.value;
  }
  noteBack(problems, koreksi);
  const fs = finalSintesis(s, koreksi, sctx);
  return {
    kind: "done",
    hasil: rakitLembar({
      book,
      parts: finals,
      sintesis: {
        cerita: fs.cerita,
        jawaban: fs.jawaban,
        prioritas: s.prioritas,
        belumPrioritas: s.belum_prioritas ?? [],
        alasanPrioritas: s.alasan_prioritas ?? [],
        pengamatan: s.pengamatan ?? [],
      },
      berkas,
      dropped: [...dropped, ...fs.dropped],
      dikembalikan,
      kembali,
      rujukan,
    }),
  };
}

/** P3 approvals Yasir gave on the card: suggestion number → the report
 * version shown when he approved it. */
async function approvalsOf(
  db: SpendDb,
  orderId: string,
): Promise<Map<number, string>> {
  const { results } = await db
    .prepare(
      `SELECT item, body FROM clinic_records
       WHERE order_id = ?1 AND kind = 'f-setuju' ORDER BY created_at, rowid`,
    )
    .bind(orderId)
    .all<{ item: string; body: string }>();
  return new Map(
    results.map((r) => [
      Number(r.item.replace(/^S/, "")),
      (JSON.parse(r.body) as { versi: string }).versi,
    ]),
  );
}

export type SetujuiResult =
  /** Recorded; the report was assembled again as a new version. */
  | "approved"
  /** The card showed another version than the one saved now. */
  | "stale"
  /** Not a word-evidence candidate in this report. */
  | "not_candidate"
  /** Kirim already released a version. */
  | "released"
  /** The order is not waiting for the founder. */
  | "not_waiting";

/**
 * PR E4 round 2 (P3): Yasir approves a word-evidence candidate on the card.
 * The approval is recorded with the report version he saw; the report is
 * then assembled again from the saved calls (no model is asked), with code
 * writing the candidate's "Hal". That is a new version: R-08 and the PDF
 * proof stay bound per version, and the queue reason follows its R-08.
 */
export async function setujuiCalon(
  deps: { db: SpendDb; now: () => Date },
  input: {
    orderId: string;
    intake: ClinicIntake;
    version: string;
    currentVersion: string | null;
    nomor: number;
  },
): Promise<SetujuiResult> {
  const { db } = deps;
  if (!input.currentVersion || input.currentVersion !== input.version)
    return "stale";
  // Fable, PR #267 round 2: never once Kirim released a version (even
  // while its email is not yet accepted), and only while it waits.
  const order = await db
    .prepare("SELECT release_status, release_version FROM orders WHERE id = ?1")
    .bind(input.orderId)
    .first<{ release_status: string | null; release_version: string | null }>();
  if (order?.release_version) return "released";
  if (order?.release_status !== "awaiting") return "not_waiting";
  const saved = await getRecord<FaktaSavedReport>(db, input.orderId, "report");
  const s = saved?.periksa.lembar?.saran.find((x) => x.nomor === input.nomor);
  if (!s?.kelayakan?.calon || s.prioritas !== null) return "not_candidate";
  await putRecord(db, {
    orderId: input.orderId,
    kind: "f-setuju",
    item: `S${input.nomor}`,
    body: { versi: input.version, at: deps.now().toISOString() },
    now: deps.now(),
  });
  await db
    .prepare(
      "DELETE FROM clinic_records WHERE order_id = ?1 AND kind = 'report' AND item = ''",
    )
    .bind(input.orderId)
    .run();
  const never = async (): Promise<ModelAnswer> => {
    throw new Error("Spec 032: approving a candidate asks no model.");
  };
  const r = await faktaReportStep(
    {
      db,
      now: deps.now,
      models: { penyelidik: never, naskah: never, pembaca: never },
    },
    input.orderId,
    input.intake,
  );
  await db
    .prepare(
      `UPDATE orders SET release_reason = ?2
       WHERE id = ?1 AND release_status = 'awaiting' AND release_version IS NULL`,
    )
    .bind(
      input.orderId,
      r.kind === "report_done" ? "report_done" : "report_held",
    )
    .run();
  return "approved";
}

export async function faktaReportStep(
  deps: FaktaReportDeps,
  orderId: string,
  intake: ClinicIntake,
): Promise<FaktaStepResult> {
  try {
    return await step(deps, orderId, intake);
  } catch (error) {
    if (error instanceof FrozenCaseError)
      return { kind: "failed", code: CASE_CHANGED };
    throw error;
  }
}

async function step(
  deps: FaktaReportDeps,
  orderId: string,
  intake: ClinicIntake,
): Promise<FaktaStepResult> {
  const { db, models } = deps;
  const save = (
    kind: string,
    body: unknown,
    extra: { costUsd?: number; ms?: number } = {},
  ) => putRecord(db, { orderId, kind, body, now: deps.now(), ...extra });
  const saved = await getRecord<FaktaSavedReport>(db, orderId, "report");
  if (saved)
    return saved.periksa?.passed
      ? { kind: "report_done" }
      : { kind: "failed", code: "report_held" };
  if (!(await caseStillFrozen(db, orderId, deps.now(), "report")))
    return { kind: "failed", code: CASE_CHANGED };
  const frozen = await getRecord<FrozenCase>(db, orderId, "case-frozen");
  const book = frozen ? await faktaBook(db, orderId, frozen) : null;
  if (!frozen || !book) return { kind: "failed", code: "clinic_data_missing" };

  // L1: the structured sheet, call by call (PR E3), then assembled by code.
  const sheet = await getRecord<FaktaSheet>(db, orderId, "f-l1-sheet");
  if (!sheet) {
    const index = await frozenSearchIndex(db, orderId, frozen);
    const l1 = await lembarStep(deps, orderId, intake, book, index, {
      questions: (await frozenAnswers(db, orderId, frozen)).questions,
      profiles: (await frozenSources(db, orderId, frozen)).profiles,
    });
    if (l1.kind !== "done") return l1;
    await save("f-l1-sheet", {
      text: l1.hasil.text,
      hasil: l1.hasil,
      panggilan: await callsOf(db, orderId, "l1"),
    } satisfies FaktaSheet);
    return { kind: "progress", did: "f-l1-sheet" };
  }
  // The assembled sheet holds only sentences that passed; `keepSheet` reads
  // it once more as a safety net (and reads an E2 sheet the old way).
  const kept = keepSheet(sheet.text, book);
  kept.dropped.unshift(...(sheet.hasil?.dropped ?? []));
  kept.problems += sheet.hasil?.dropped.length ?? 0;
  if (!sheet.hasil) return { kind: "failed", code: "clinic_data_missing" };

  // L3 (PR E4, R-06): the draft from the writer's sheet only, checked
  // against it; one rewrite, then the queue.
  const masukan = naskahInput(sheet.hasil, book);
  // Claims code proved false against the evidence table were left out of
  // the writer's input: the card lists them with the sheet's dropped ones.
  for (const d of masukan.dibuang ?? [])
    kept.dropped.push({
      bagian: `Klaim ${d.id} (tidak diberikan ke penulis)`,
      kalimat: d.teks,
      alasan: [d.alasan],
    });
  const base = { clinic: intake.name, area: intake.area.name, sheet: masukan };
  const writer = (c: ModelCall) => models.naskah(c);
  const first = await savedCall(
    deps,
    orderId,
    "l3",
    writer,
    "naskah",
    L3_SYSTEM,
    naskahPrompt(base),
    L3_TOKENS,
    parseNaskah,
    "ladder",
  ).then(answered);
  if ("step" in first) return first.step;
  let draft = first.value;
  let cek = periksaNaskah(draft, masukan, book);
  const percobaan = [{ langkah: "naskah", masalah: cek.masalah }];
  if (cek.masalah.length) {
    const again = await savedCall(
      deps,
      orderId,
      "l3",
      writer,
      "naskah-ulang",
      L3_SYSTEM,
      naskahUlangPrompt({ ...base, draft, masalah: cek.masalah }),
      L3_TOKENS,
      parseNaskah,
      "ladder",
    ).then(answered);
    if ("step" in again) return again.step;
    draft = again.value;
    cek = periksaNaskah(draft, masukan, book);
    percobaan.push({ langkah: "naskah-ulang", masalah: cek.masalah });
  }
  const ditahan = cek.masalah.length > 0;

  // L5 (PR E4, R-07): the reader, once, only on a draft that passed L3.
  let jawaban: JawabanL5 = { saran: [], pasangan: [] };
  if (!ditahan) {
    const l5 = await savedCall(
      deps,
      orderId,
      "l5",
      (c) => models.pembaca(c),
      "pembaca",
      L5_SYSTEM,
      pembacaPrompt({
        draft,
        sheet: masukan,
        book,
        saran: sheet.hasil.saran,
        kataBaru: cek.kataBaru,
        kalimatBaru: cek.kalimatBaru,
      }),
      L5_TOKENS,
      parsePembaca,
    ).then(answered);
    if ("step" in l5) return l5.step;
    jawaban = l5.value;
  }

  // R-08: the verdicts (out of the priorities, never in), the pairs one by
  // one, the "Hal" blocks of what left the priorities; assemble, check;
  // save in any case.
  const index = await frozenSearchIndex(db, orderId, frozen);
  const verdicts = terapkanPutusan(sheet.hasil.saran, jawaban.saran, index);
  const draftProblems = percobaan[0].masalah.length;
  const { pairs, rusak } = pasanganLengkap(jawaban);
  const edited = applyReaderPairs(
    draft,
    pairs,
    book,
    (t) => periksaNaskah(t, masukan, book).masalah,
  );
  edited.undone.unshift(...rusak);
  const removed = hapusHal(edited.text, verdicts.turun);
  // P3: a word-evidence candidate is a priority only when Yasir approved
  // it on the card (`setujuiCalon`); code writes its Hal.
  const approvals = await approvalsOf(db, orderId);
  const disetujui: SaranHasil[] = [];
  for (const s of verdicts.saran) {
    const versi = approvals.get(s.nomor);
    if (!versi || !s.kelayakan?.calon || s.prioritas !== null) continue;
    s.disetujui = versi;
    // An observation is approved as it is; a word-evidence candidate is
    // read again with the approval.
    s.kelayakan = s.pengamatan
      ? {
          ...s.kelayakan,
          layak: true,
          alasan: `pengamatan penyelidik, disetujui Yasir pada versi ${versi}.`,
        }
      : kelayakanPrioritas(s);
    if (!s.kelayakan.layak) continue;
    s.prioritas =
      Math.max(0, ...verdicts.saran.map((x) => x.prioritas ?? 0)) + 1;
    s.alasan.push(`Disetujui Yasir sebagai prioritas (versi ${versi}).`);
    disetujui.push(s);
  }
  // F2 (Fable, PR #267): what is not a priority goes to "Hal yang perlu
  // Anda periksa", written by code.
  const periksaBagian = bagianPeriksa(verdicts.saran, book, verdicts.dibuang);
  // Fable, PR #277 B3: a bundle the reader moved out stays in section 7
  // with the reader's reason, and section 1 must no longer name it.
  const turunBagian = bagianTurun(
    verdicts.saran,
    verdicts.turun,
    verdicts.putusan,
  );
  const masihDiSatu = saranDiBagianSatu(removed.text).filter((n) =>
    verdicts.turun.includes(n),
  );
  const finalText = hapusKlaim(
    sisipkanBagianKode(removed.text, {
      disetujui,
      periksa: periksaBagian,
      turun: turunBagian,
    }),
  );
  const adaHal = /^###\s+Hal\s+\d+\./m.test(finalText);
  const peringatan = adaHal
    ? null
    : periksaBagian
      ? 'Laporan ini tidak punya saran utama ("Hal"). Isinya hanya "Hal yang perlu Anda periksa". Baca sebelum Kirim, atau pakai Ke bengkel.'
      : null;
  const editedProblems = periksa({ tahap: "L5", text: finalText, book })
    .problems.length;
  const forms = await getRecord<NameFormsRecord & { dropped?: number }>(
    db,
    orderId,
    "name-forms",
  );
  const answers = await frozenAnswers(db, orderId, frozen);
  const kasus: KasusRakit = {
    clinic: intake.name,
    area: intake.area.name,
    questions: answers.questions,
    jawaban: { chatgpt: answers.chatgpt, google: answers.google },
    nameForms: forms,
    askedOn: indonesianDate(
      (await firstRecordAt(db, orderId, "ask-chatgpt")) ?? deps.now(),
    ),
  };
  const result = periksa({ tahap: "rakit", text: finalText, book, kasus });
  // R-06: a draft that still fails after the one rewrite holds the report
  // (its `periksa` problems are the assembly's own too, listed once).
  const problems: Masalah[] = [
    ...cek.lembar.map((detail): Masalah => ({ kind: "naskah", detail })),
    // B3: the summary and section 6 no longer carry the same selection.
    ...masihDiSatu.map((n): Masalah => ({
      kind: "naskah",
      detail: `Bagian 1 masih menyebut S${n}, yang diturunkan pembaca dari prioritas: ringkasan dan bagian 6 tidak lagi memakai pilihan yang sama.`,
    })),
    // F2: a report with no suggestion and nothing to check is never ready.
    ...(!adaHal && !periksaBagian
      ? [
          {
            kind: "naskah",
            detail:
              'laporan tanpa saran utama ("Hal") dan tanpa "Hal yang perlu Anda periksa".',
          } as Masalah,
        ]
      : []),
    ...result.problems,
  ];
  const hasil: HasilR08 = {
    passed: problems.length === 0,
    problems,
    fixes: result.fixes,
    notes: result.notes,
    dropped: kept.dropped,
    undone: edited.undone,
    accepted: edited.accepted,
    saran: suggestionsOf(finalText, book, kept.kept, kept.dropped),
    stages: { L1: kept.problems, L3: draftProblems, L5: editedProblems },
    lembar: {
      saran: verdicts.saran,
      dugaan: sheet.hasil.dugaan,
      dikembalikan: sheet.hasil.dikembalikan,
      kembali: sheet.hasil.kembali ?? [],
      rujukan: sheet.hasil.rujukan,
      panggilan: sheet.panggilan ?? [],
    },
    naskah: {
      percobaan,
      kataBaru: cek.kataBaru,
      kalimatBaru: cek.kalimatBaru ?? [],
      ditahan,
    },
    pembaca: { putusan: verdicts.putusan, halDihapus: removed.dihapus },
    ...(peringatan ? { peringatan } : {}),
    panggilanModel: [
      ...(await callsOf(db, orderId, "l3")),
      ...(await callsOf(db, orderId, "l5")),
    ],
  };
  const gagal = await failedCallsOf(db, orderId);
  if (gagal.length) hasil.gagalModel = gagal;
  const report: FaktaSavedReport = {
    title: result.report.title,
    markdown: result.report.markdown,
    fallback: [],
    overview: result.report.overview,
    periksa: hasil,
  };
  // PR E5c: the final text with its references not yet filled, keyed by
  // the report text it became, so the AC-07 sample of facts
  // (`npm run clinic:ac07-sample`) can name the sentence each fact stands
  // in. Read by no step.
  await putRecord(db, {
    orderId,
    kind: "f-naskah-akhir",
    item: (await sha256Hex(report.markdown)).slice(0, 16),
    body: { text: finalText },
    now: deps.now(),
  });
  await save("report", report);
  return hasil.passed
    ? { kind: "report_done" }
    : { kind: "failed", code: "report_held" };
}
