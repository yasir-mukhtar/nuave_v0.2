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
 * 2. L3, the draft written from the assembled sheet (`f-l3-draft`);
 *    `keepSheet` reads it once more as a safety net;
 * 3. L5, the reader's replacement pairs (`f-l5-pairs`);
 * 4. assembly and check (R-08): the pairs are applied one by one, and a pair
 *    that adds a problem is undone and listed (R-07); then `periksa` at
 *    `rakit` assembles the report. The `report` record is ALWAYS saved, with
 *    its R-08 result inside the body, so the result belongs to that version
 *    (the version is the hash of the body) and a held report can be read on
 *    the review card.
 *
 * The model answers come from `FaktaModels`. Until PR E5 the only models
 * are the sample answers stored with the tests (`npm run clinic:replay`);
 * the engine still routes `fakta` orders to the E5 report steps.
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
import type { KasusRakit } from "./fakta-rakit";
import type { SearchIndex } from "./evidence-table";
import { sha256Hex } from "../orders/link-secret";
import { SpendCapError } from "../spending/provider-spend";
import type { ClinicIntake } from "./intake";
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
};

/** One L1 call as saved: sizes in characters, time and cost. */
export type PanggilanL1 = {
  langkah: string;
  percobaan: number;
  masuk: number;
  keluar: number;
  ms: number;
  costUsd: number;
};

export type FaktaSavedReport = SavedReport & { periksa: HasilR08 };

export type ReaderPair = { lama: string; baru: string };

/** One investigator call (L1): the plan, a finding part, the one return
 * of a part or of the synthesis, or the synthesis (PR E3). */
export type PenyelidikCall = {
  orderId: string;
  /** "rencana", "bagian-1" … "bagian-4", "koreksi-bagian-2", "sintesis",
   * "koreksi-sintesis". */
  langkah: string;
  system: string;
  user: string;
  maxTokens: number;
};

/** The model steps. Each answer is saved before it is used. */
export type FaktaModels = {
  /** `cut`: the answer stopped at the output allowance (Fable, PR #265). */
  penyelidik(
    call: PenyelidikCall,
  ): Promise<{ text: string; costUsd: number; cut?: boolean }>;
  naskah(input: {
    orderId: string;
    lembar: string;
  }): Promise<{ text: string; costUsd: number }>;
  pembaca(input: {
    orderId: string;
    lembar: string;
    naskah: string;
  }): Promise<{ pairs: ReaderPair[]; costUsd: number }>;
};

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
): {
  text: string;
  undone: HasilR08["undone"];
  accepted: NonNullable<HasilR08["accepted"]>;
} {
  const undone: HasilR08["undone"] = [];
  const accepted: NonNullable<HasilR08["accepted"]> = [];
  let text = draft;
  let current = periksa({ tahap: "L5", text, book }).problems;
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
    const added = found.map(uraiMasalah).filter((p) => !before.has(p));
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
};

/** Spec 032 failure table: a call that fails for technical reasons is
 * tried three times, then the order waits for the founder (R-14). */
export const MAX_L1_TRIES = 3;

/** Tries of one L1 call (same step, same input) since the founder last
 * pressed Lanjutkan. A try is written BEFORE the call (Fable, PR #265), so
 * a process that dies mid-call still counts; a call the spending limit
 * refused before it was sent does not. `cuts`: answers that stopped at the
 * output allowance. */
async function l1Tries(db: SpendDb, orderId: string, item: string) {
  const row = await db
    .prepare(
      `SELECT
         (SELECT COUNT(*) FROM clinic_records
           WHERE order_id = ?1 AND kind = 'f-l1-try' AND item LIKE ?2
             AND created_at > COALESCE(
               (SELECT release_resumed_at FROM orders WHERE id = ?1), '')) AS n,
         (SELECT COUNT(*) FROM clinic_records
           WHERE order_id = ?1 AND kind = 'f-l1-gagal' AND item LIKE ?2
             AND json_extract(body, '$.belumTerkirim') = 1
             AND created_at > COALESCE(
               (SELECT release_resumed_at FROM orders WHERE id = ?1), '')) AS unsent,
         (SELECT COUNT(*) FROM clinic_records
           WHERE order_id = ?1 AND kind = 'f-l1-gagal' AND item LIKE ?2
             AND json_extract(body, '$.cut') = 1
             AND created_at > COALESCE(
               (SELECT release_resumed_at FROM orders WHERE id = ?1), '')) AS cuts`,
    )
    .bind(orderId, `${item}#%`)
    .first<{ n: number; unsent: number; cuts: number }>();
  return {
    tries: (row?.n ?? 0) - (row?.unsent ?? 0),
    all: row?.n ?? 0,
    cuts: row?.cuts ?? 0,
  };
}

/** Every saved L1 call with its sizes, time and cost, in order. */
async function l1Calls(db: SpendDb, orderId: string): Promise<PanggilanL1[]> {
  const { results } = await db
    .prepare(
      `SELECT body, cost_usd, ms FROM clinic_records
       WHERE order_id = ?1 AND kind = 'f-l1-call' ORDER BY created_at, rowid`,
    )
    .bind(orderId)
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
    };
  });
}

type L1Result = { kind: "done"; hasil: HasilLembar } | FaktaStepResult;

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
): Promise<L1Result> {
  const { db, models } = deps;
  const call = async <T>(
    langkah: string,
    user: string,
    maxTokens: number,
    parse: (text: string) => T,
  ): Promise<{ value: T; text: string } | { step: FaktaStepResult }> => {
    const system = L1_SYSTEM;
    const versi = (await sha256Hex(`${system}\n\n${user}`)).slice(0, 16);
    const item = `${langkah}#${versi}`;
    const saved = await getRecord<L1Record>(db, orderId, "f-l1-call", item);
    if (saved) return { value: parse(saved.text), text: saved.text };
    const count = await l1Tries(db, orderId, item);
    // A cut answer is its own case: one retry with twice the allowance,
    // then the founder (never three identical paid retries).
    if (count.cuts >= 2 || count.tries >= MAX_L1_TRIES)
      return { step: { kind: "failed", code: "clinic_step_failed" } };
    const allowance = count.cuts ? maxTokens * 2 : maxTokens;
    // Unique even after Lanjutkan restarts the count.
    const tryItem = `${item}#${count.all + 1}#${deps.now().toISOString()}`;
    await putRecord(db, {
      orderId,
      kind: "f-l1-try",
      item: tryItem,
      body: {
        langkah,
        versi,
        percobaan: count.tries + 1,
        maxTokens: allowance,
        mulai: deps.now().toISOString(),
      },
      now: deps.now(),
    });
    const started = Date.now();
    const fail = (body: Record<string, unknown>, costUsd = 0) =>
      putRecord(db, {
        orderId,
        kind: "f-l1-gagal",
        item: tryItem,
        body: { langkah, versi, ...body },
        costUsd,
        ms: Date.now() - started,
        now: deps.now(),
      });
    let answer: { text: string; costUsd: number; cut?: boolean };
    try {
      answer = await models.penyelidik({
        orderId,
        langkah,
        system,
        user,
        maxTokens: allowance,
      });
    } catch (error) {
      // As for the name forms: the order limit goes to the runner (the
      // order waits for the founder); the daily cap waits for a later step.
      // Either refused the call before it was sent: not a try.
      if (error instanceof SpendCapError) {
        await fail({ error: error.reason, belumTerkirim: 1 });
        if (error.reason === "order_limit") throw error;
        return { step: { kind: "progress", did: `f-l1-${langkah}-wait` } };
      }
      await fail({
        error: (error instanceof Error
          ? `${error.name}: ${error.message}`
          : "unknown"
        ).slice(0, 300),
      });
      return { step: { kind: "progress", did: `f-l1-${langkah}-try` } };
    }
    if (answer.cut) {
      await fail(
        {
          error: "terpotong pada batas keluaran",
          cut: 1,
          maxTokens: allowance,
        },
        answer.costUsd,
      );
      return { step: { kind: "progress", did: `f-l1-${langkah}-cut` } };
    }
    try {
      parse(answer.text);
    } catch (error) {
      if (!(error instanceof UnreadableSheetError)) throw error;
      await fail({ error: error.message.slice(0, 300) }, answer.costUsd);
      return { step: { kind: "progress", did: `f-l1-${langkah}-try` } };
    }
    await putRecord(db, {
      orderId,
      kind: "f-l1-call",
      item,
      body: {
        langkah,
        versi,
        percobaan: count.tries + 1,
        text: answer.text,
        masuk: system.length + user.length,
        keluar: answer.text.length,
      } satisfies L1Record,
      costUsd: answer.costUsd,
      ms: Date.now() - started,
      now: deps.now(),
    });
    return { step: { kind: "progress", did: `f-l1-${langkah}` } };
  };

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
  );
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
    const part = await call(
      `bagian-${ke}`,
      bagianPrompt({
        book,
        rencana: plan.value,
        rencanaText: plan.text,
        ke,
        temuanMulai: Math.max(0, ...before) + 1,
        saranMulai: Math.max(0, ...saranBefore) + 1,
      }),
      L1_TOKENS.bagian,
      parseBagian,
    );
    if ("step" in part) return part.step;
    const asli = part.value;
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
      const back = await call(
        `koreksi-bagian-${ke}`,
        koreksiPrompt({ asli: part.text, masalah: problems }),
        L1_TOKENS.koreksi,
        parseKoreksi,
      );
      if ("step" in back) return back.step;
      koreksi = back.value;
    }
    noteBack(problems, koreksi);
    const fin = finalBagian(asli, applyKoreksi(asli, koreksi), ctx, koreksi);
    finals.push(fin);
    dropped.push(...fin.dropped);
  }

  // The synthesis reads only what passed.
  const preliminary = rakitLembar({
    book,
    parts: finals,
    sintesis: { cerita: [], jawaban: [], prioritas: [], belumPrioritas: [] },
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
    }),
    L1_TOKENS.sintesis,
    parseSintesis,
  );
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
    const back = await call(
      "koreksi-sintesis",
      koreksiPrompt({ asli: synth.text, masalah: problems }),
      L1_TOKENS.koreksi,
      parseKoreksi,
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
      },
      dropped: [...dropped, ...fs.dropped],
      dikembalikan,
      kembali,
      rujukan,
    }),
  };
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
    const l1 = await lembarStep(deps, orderId, intake, book, index);
    if (l1.kind !== "done") return l1;
    await save("f-l1-sheet", {
      text: l1.hasil.text,
      hasil: l1.hasil,
      panggilan: await l1Calls(db, orderId),
    } satisfies FaktaSheet);
    return { kind: "progress", did: "f-l1-sheet" };
  }
  // The assembled sheet holds only sentences that passed; `keepSheet` reads
  // it once more as a safety net (and reads an E2 sheet the old way).
  const kept = keepSheet(sheet.text, book);
  kept.dropped.unshift(...(sheet.hasil?.dropped ?? []));
  kept.problems += sheet.hasil?.dropped.length ?? 0;

  // L3: the draft, from the kept sentences only.
  const draft = await getRecord<{ text: string }>(db, orderId, "f-l3-draft");
  if (!draft) {
    const started = Date.now();
    const r = await models.naskah({ orderId, lembar: kept.kept });
    await save(
      "f-l3-draft",
      { text: r.text },
      { costUsd: r.costUsd, ms: Date.now() - started },
    );
    return { kind: "progress", did: "f-l3-draft" };
  }

  // L5: the reader's pairs.
  const pairs = await getRecord<{ pairs: ReaderPair[] }>(
    db,
    orderId,
    "f-l5-pairs",
  );
  if (!pairs) {
    const started = Date.now();
    const r = await models.pembaca({
      orderId,
      lembar: kept.kept,
      naskah: draft.text,
    });
    await save(
      "f-l5-pairs",
      { pairs: r.pairs },
      { costUsd: r.costUsd, ms: Date.now() - started },
    );
    return { kind: "progress", did: "f-l5-pairs" };
  }

  // R-08: apply the pairs one by one, assemble, check; save in any case.
  const draftProblems = periksa({ tahap: "L3", text: draft.text, book })
    .problems.length;
  const edited = applyReaderPairs(draft.text, pairs.pairs, book);
  const editedProblems = periksa({ tahap: "L5", text: edited.text, book })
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
  const result = periksa({ tahap: "rakit", text: edited.text, book, kasus });
  const hasil: HasilR08 = {
    passed: result.problems.length === 0,
    problems: result.problems,
    fixes: result.fixes,
    notes: result.notes,
    dropped: kept.dropped,
    undone: edited.undone,
    accepted: edited.accepted,
    saran: suggestionsOf(edited.text, book, kept.kept, kept.dropped),
    stages: { L1: kept.problems, L3: draftProblems, L5: editedProblems },
    ...(sheet.hasil
      ? {
          lembar: {
            saran: sheet.hasil.saran,
            dugaan: sheet.hasil.dugaan,
            dikembalikan: sheet.hasil.dikembalikan,
            kembali: sheet.hasil.kembali ?? [],
            rujukan: sheet.hasil.rujukan,
            panggilan: sheet.panggilan ?? [],
          },
        }
      : {}),
  };
  const report: FaktaSavedReport = {
    title: result.report.title,
    markdown: result.report.markdown,
    fallback: [],
    overview: result.report.overview,
    periksa: hasil,
  };
  await save("report", report);
  return hasil.passed
    ? { kind: "report_done" }
    : { kind: "failed", code: "report_held" };
}
