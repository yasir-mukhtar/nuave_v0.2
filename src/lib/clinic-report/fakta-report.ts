/**
 * Spec 032 R-05 to R-09, R-11 (PR E2): the report half of a `fakta` order
 * after the fact book, one piece of work per scheduler step, each result
 * saved before the next step reads it:
 *
 * 1. L1, the sheet with references (`f-l1-sheet`);
 * 2. L3, the draft written from the sheet's kept sentences (`f-l3-draft`):
 *    `periksa` reads the sheet first, and a sentence with a problem is
 *    dropped and listed for the founder (R-05; the one return to the
 *    investigator comes with PR E3);
 * 3. L5, the reader's replacement pairs (`f-l5-pairs`);
 * 4. assembly and check (R-08): the pairs are applied one by one, and a pair
 *    that adds a problem is undone and listed (R-07); then `periksa` at
 *    `rakit` assembles the report. The `report` record is ALWAYS saved, with
 *    its R-08 result inside the body, so the result belongs to that version
 *    (the version is the hash of the body) and a held report can be read on
 *    the review card.
 *
 * The model answers come from `FaktaModels`. In PR E2 the only models are
 * the sample answers stored with the tests (`npm run clinic:replay`); the
 * engine still routes `fakta` orders to the E5 report steps until PR E5.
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
  frozenSources,
  FrozenCaseError,
  type FrozenCase,
} from "./fakta-case";
import type { KasusRakit } from "./fakta-rakit";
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
};

export type FaktaSavedReport = SavedReport & { periksa: HasilR08 };

export type ReaderPair = { lama: string; baru: string };

/** The three model steps. Each answer is saved before it is used. */
export type FaktaModels = {
  lembar(input: {
    orderId: string;
    book: FactBook;
  }): Promise<{ text: string; costUsd: number }>;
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

  // L1: the sheet.
  const sheet = await getRecord<{ text: string }>(db, orderId, "f-l1-sheet");
  if (!sheet) {
    const started = Date.now();
    const r = await models.lembar({ orderId, book });
    await save(
      "f-l1-sheet",
      { text: r.text },
      { costUsd: r.costUsd, ms: Date.now() - started },
    );
    return { kind: "progress", did: "f-l1-sheet" };
  }
  const kept = keepSheet(sheet.text, book);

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
