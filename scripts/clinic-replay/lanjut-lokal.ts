/**
 * Local resume of one stored `fakta` order (`npm run clinic:lanjut-lokal`).
 *
 * Every exported record of the order (`.clinic-fixtures/<id>/`, never in
 * Git, from `export.sh`) goes into a fresh database in memory, except what
 * the report half writes last (`report`, `f-l1-sheet`, `f-naskah-akhir`).
 * Then `faktaReportStep`, the engine's own function, runs step by step.
 *
 * A model step whose request is unchanged is served from its stored
 * answer by the engine itself (`savedCall`: `langkah#sha256(system+user)`).
 * Only a request with no stored answer reaches the models given here:
 *
 * - dry mode (`kering`, the default): no model is called. The step is
 *   listed with its input size and an estimated cost, and answered with
 *   the stored answer of the same step name as a stand-in (a return with
 *   none answers "no change"), so the steps after it can be listed too.
 *   A run that needed any stand-in has NO valid report: its outputs say so.
 * - paid mode (`bayar`): the real adapter is called, only for the synthesis
 *   and its return, the writer (L3) and its rewrite, and the reader (L5).
 *   Any other step stops the run. Before every call the tool checks the
 *   call count (at most `MAX_CALLS`) and that what was already spent plus
 *   this call's worst case (`batasTerburuk`) stays within the cap (at most
 *   USD 1.00). After a call the cost the provider reported is added. A
 *   failed try stops the run: nothing is retried by itself (an L3 answer
 *   cut at its allowance goes on to the next step of the ladder, as in the
 *   engine, within the same brake).
 *
 * The cap holds for the ORDER, across runs (Fable, PR #276 W2): every paid
 * call is written to the order's spend book (`lanjut-lokal/belanja.jsonl`
 * in the export folder) BEFORE it is sent, at its worst case, and settled to
 * the reported cost after. A later run counts all of it against the cap; a
 * call that was sent but never settled (a stopped process) counts at its
 * worst case. The answers earlier paid runs saved
 * (`*-bayar/catatan-baru.json`) are loaded too, from the folder of the
 * spend book in use, so the engine reads them instead of paying again:
 * answers go with the book that paid for them. For the real run that is
 * `lanjut-lokal/` in the export folder; a caller (a test) that gives its
 * own book reads none of the export's paid runs.
 */
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  rmSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";

import {
  callBoundUsd,
  L5_TOKENS,
  MODEL_PRICES,
} from "../../src/lib/clinic-report/call-table";
import {
  faktaReportStep,
  type FaktaModels,
  type FaktaSavedReport,
  type FaktaStepResult,
  type ModelAnswer,
  type ModelCall,
} from "../../src/lib/clinic-report/fakta-report";
import {
  parseClinicIntake,
  type ClinicIntake,
} from "../../src/lib/clinic-report/intake";
import { getRecord } from "../../src/lib/clinic-report/records";
import { sha256Hex } from "../../src/lib/orders/link-secret";
import { withOrderSpend } from "../../src/lib/spending/provider-spend";
import type { SpendDb } from "../../src/lib/spending/spend-ledger";
import { openFileD1 } from "../../src/lib/spending/sqlite-d1.test-helper";
import { FIXTURES } from "./load";

/** What the report half writes last: left out, so it is made again. */
export const LEFT_OUT = new Set(["report", "f-l1-sheet", "f-naskah-akhir"]);

/** The only steps paid mode may send to a real model. */
export const PAID_STEPS = new Set([
  "sintesis",
  "koreksi-sintesis",
  "naskah",
  "naskah-ulang",
  "pembaca",
]);

/** The most model calls one paid run may make. */
export const MAX_CALLS = 5;

/** The most one order may spend in this tool, over all its runs. */
export const MAX_USD = 1;

/**
 * The worst case of one call for the brake: every output token allowed,
 * and the input at 1.5 characters a token. The call table's bound
 * (`callBoundUsd`) reads 2 characters a token, but AC-07 measured 1.68 to
 * 1.94 for the analyst (the reader: 84,952 characters, 47,518 tokens), so
 * its "worst case" could be passed (Fable, PR #276 W1). 1.5 is below every
 * measured ratio, for every model here. The call table itself is left for
 * its own change (its gate numbers move with it).
 */
export function batasTerburuk(
  model: string,
  masuk: number,
  maxTokens: number,
): number {
  return callBoundUsd({
    model,
    inputChars: Math.ceil((masuk * 4) / 3),
    maxTokens,
  });
}

/** One line of an order's spend book: a call before it is sent (`kirim`,
 * at its worst case) or after (`selesai`, at the reported cost). */
type Belanja =
  | { id: string; status: "kirim"; langkah: string; usd: number; at: string }
  | { id: string; status: "selesai"; usd: number; at: string };

/** What an order already spent in this tool: settled calls at their
 * cost, calls never settled at their worst case. */
export function belanjaSebelumnya(file: string): number {
  if (!existsSync(file)) return 0;
  const sent = new Map<string, number>();
  const done = new Map<string, number>();
  for (const line of readFileSync(file, "utf8").split("\n")) {
    if (!line.trim()) continue;
    const b = JSON.parse(line) as Belanja;
    (b.status === "kirim" ? sent : done).set(b.id, b.usd);
  }
  let total = 0;
  for (const [id, usd] of sent) total += done.get(id) ?? usd;
  return total;
}

/** The records earlier paid runs of this order saved (answers, tries,
 * call results), so a later run reads them instead of paying again. `root`
 * is the folder that holds the runs and their spend book
 * (`<export>/lanjut-lokal/` for the real run). */
export function catatanBayarSebelumnya(root: string): RecordRow[] {
  if (!existsSync(root)) return [];
  const out: RecordRow[] = [];
  for (const run of readdirSync(root)
    .filter((d) => d.endsWith("-bayar"))
    .sort()) {
    const rows = resultsOf<RecordRow>(join(root, run, "catatan-baru.json"));
    for (const r of rows ?? [])
      if (/^f-l[135]-(call|try|gagal)$|^call(-result)?$/.test(r.kind))
        out.push(r);
  }
  return out;
}

export type RecordRow = {
  kind: string;
  item: string;
  body: string;
  cost_usd: number;
  ms: number;
  created_at: string;
};

type Peran = "penyelidik" | "naskah" | "pembaca";
const TAHAP: Record<Peran, "l1" | "l3" | "l5"> = {
  penyelidik: "l1",
  naskah: "l3",
  pembaca: "l5",
};

/** One row of the cost and time table. */
export type Baris = {
  tahap: "l1" | "l3" | "l5";
  langkah: string;
  /** `tersimpan`: served by the engine from storage; `dipanggil`: sent to
   * the real model; `pengganti`: dry mode, answered with a stand-in;
   * `ditolak`: refused by the brake (nothing was sent); `perkiraan`: dry
   * mode, a step the stand-ins kept from running (a stand-in draft held
   * by code skips the reader) that a real run would call. */
  sumber: "tersimpan" | "dipanggil" | "pengganti" | "ditolak" | "perkiraan";
  masuk: number;
  maxTokens?: number;
  model?: string;
  /** Dry mode: the estimated cost; paid mode: the reported cost. */
  usd: number;
  /** The worst case the brake checked (`callBoundUsd`). */
  batasUsd?: number;
  ms?: number;
  catatan?: string;
};

export type Mode =
  | { jenis: "kering" }
  | { jenis: "bayar"; batasUsd: number; models: FaktaModels };

export type HasilLanjut = {
  orderId: string;
  mode: Mode["jenis"];
  langkah: string[];
  akhir: FaktaStepResult | null;
  berhenti: string | null;
  baris: Baris[];
  /** Answered with a stand-in at least once: the report is not valid. */
  adaPengganti: boolean;
  report: FaktaSavedReport | null;
  finalText: string | null;
  /** sha256(report markdown), first 16: the key of `f-naskah-akhir`. */
  sidik: string | null;
  /** The stored report's key, for comparison. */
  sidikTersimpan: string | null;
  sama: boolean;
  dipakaiUsd: number;
  /** Paid mode: what earlier runs of this order spent (the spend book). */
  priorUsd: number;
  /** The cap this run held to (at most `MAX_USD`). */
  capUsd: number;
  baru: RecordRow[];
};

/** The wrangler `--json` shape `export.sh` writes: `[{ results: [...] }]`. */
function resultsOf<T>(file: string): T[] | null {
  if (!existsSync(file)) return null;
  const parsed = JSON.parse(readFileSync(file, "utf8")) as Array<{
    results?: T[];
  }>;
  const results = Array.isArray(parsed) ? parsed[0]?.results : undefined;
  return Array.isArray(results) ? results : null;
}

/** Every record of the export, oldest first. */
export function exportRows(dir: string): RecordRow[] {
  const out: RecordRow[] = [];
  for (const file of readdirSync(dir)) {
    if (
      !file.endsWith(".json") ||
      file === "order.json" ||
      file === "provider_spend.json"
    )
      continue;
    const results = resultsOf<RecordRow>(join(dir, file));
    if (!results || !results.every((r) => r && r.kind)) continue;
    out.push(...results);
  }
  return out.sort((a, b) => a.created_at.localeCompare(b.created_at));
}

export function exportIntake(dir: string): ClinicIntake {
  const order = resultsOf<{ intake_json: string }>(join(dir, "order.json"));
  const intake = order?.[0] ? parseClinicIntake(order[0].intake_json) : null;
  if (!intake) throw new Error(`Tidak ada intake pesanan di ${dir}.`);
  return intake;
}

/** Every record of an export in a fresh database in memory (none left
 * behind on disk), except those `lewati` names. */
export async function muatEkspor(
  dir: string,
  orderId: string,
  lewati: (r: RecordRow) => boolean = () => false,
) {
  const rows = exportRows(dir);
  const intake = exportIntake(dir);
  const d1 = openFileD1(":memory:");
  const db = d1.db;
  for (const r of rows)
    if (!lewati(r))
      await db
        .prepare(
          `INSERT OR IGNORE INTO clinic_records (order_id, kind, item, body, cost_usd, ms, created_at)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`,
        )
        .bind(
          orderId,
          r.kind,
          r.item ?? "",
          r.body,
          r.cost_usd ?? 0,
          r.ms ?? 0,
          r.created_at,
        )
        .run();
  return { rows, intake, d1, db };
}

/** The stored answer of a step NAME (any input version), newest first. */
function storedByName(rows: RecordRow[]) {
  const map = new Map<string, RecordRow>();
  for (const r of rows)
    if (/^f-l[135]-call$/.test(r.kind))
      map.set(`${r.kind}:${r.item.split("#")[0]}`, r);
  return map;
}

/** Estimated cost of a call with no stored answer: input tokens at the
 * stored call's characters per token for the same step, output tokens as
 * the stored call wrote, at the model's price row. Without a stored call of
 * that name: the worst case. */
function estimate(
  model: string,
  masuk: number,
  maxTokens: number,
  stored: RecordRow | undefined,
): number {
  const price = MODEL_PRICES[model];
  const b = stored
    ? (JSON.parse(stored.body) as {
        masuk?: number;
        tokenMasuk?: number;
        tokenKeluar?: number;
      })
    : null;
  if (!price || !b?.masuk || !b.tokenMasuk || !b.tokenKeluar)
    return callBoundUsd({ model, inputChars: masuk, maxTokens });
  const tokensIn = (masuk * b.tokenMasuk) / b.masuk;
  return (
    (tokensIn * price.inputPerM +
      Math.min(b.tokenKeluar, maxTokens) * price.outputPerM) /
    1_000_000
  );
}

export async function lanjutLokal(input: {
  dir: string;
  orderId: string;
  mode: Mode;
  /** The model id each step would send (dry mode prices it). */
  modelOf: Record<Peran, string>;
  maxSteps?: number;
  /** The most paid calls (tests set fewer); never above `MAX_CALLS`. */
  maxCalls?: number;
  /** Tests only: stored records not loaded (stand-ins still read them). */
  lewati?: (r: RecordRow) => boolean;
  /** The order's spend book; default `bukuBelanjaPesanan(orderId)`, keyed
   * by the order under the canonical export folder whatever `dir` is, so
   * a copied export never starts with an empty book (tests give their own). */
  bukuBelanja?: string;
}): Promise<HasilLanjut> {
  const { dir, orderId, mode } = input;
  // A cap that is not a number would switch the brake off
  // (`Math.min(NaN, 1)`): refused before anything else.
  if (
    mode.jenis === "bayar" &&
    !(Number.isFinite(mode.batasUsd) && mode.batasUsd > 0)
  )
    throw new Error(
      `Batas USD tidak sah: ${String(mode.batasUsd)}. Tidak ada yang dijalankan.`,
    );
  const buku = input.bukuBelanja ?? bukuBelanjaPesanan(orderId);
  const priorUsd = mode.jenis === "bayar" ? belanjaSebelumnya(buku) : 0;
  const capUsd =
    mode.jenis === "bayar" ? Math.min(mode.batasUsd, MAX_USD) : MAX_USD;
  // One paid process per order at a time: a lock next to the spend book.
  const kunci = `${buku}.lock`;
  if (mode.jenis === "bayar") {
    mkdirSync(dirname(kunci), { recursive: true });
    try {
      writeFileSync(kunci, `${process.pid} ${new Date().toISOString()}\n`, {
        flag: "wx",
      });
    } catch {
      throw new Error(
        `Jalan bayar lain untuk pesanan ini sedang berjalan atau berhenti tanpa membuka kunci (${kunci}). Periksa, lalu hapus berkas kunci itu dengan tangan.`,
      );
    }
  }
  try {
    return await lanjutLokalDalam(input, buku, priorUsd, capUsd);
  } finally {
    if (mode.jenis === "bayar") rmSync(kunci, { force: true });
  }
}

/** The canonical spend book of an order: under the export folder the
 * tool reads by default (`CLINIC_FIXTURES_DIR`), by order id. */
export function bukuBelanjaPesanan(orderId: string): string {
  return resolve(join(FIXTURES, orderId, "lanjut-lokal", "belanja.jsonl"));
}

async function lanjutLokalDalam(
  input: Parameters<typeof lanjutLokal>[0],
  buku: string,
  priorUsd: number,
  capUsd: number,
): Promise<HasilLanjut> {
  const { dir, orderId, mode } = input;
  // Earlier paid answers come from the folder of the spend book in use,
  // never from the export folder as such (#276 B1): for the real run the
  // two are the same; a test with its own book is not changed by the
  // order's real paid runs.
  const earlier = catatanBayarSebelumnya(dirname(buku));
  const earlierKeys = new Set(earlier.map((r) => `${r.kind}:${r.item}`));
  const rows = [...exportRows(dir), ...earlier].sort((a, b) =>
    a.created_at.localeCompare(b.created_at),
  );
  const intake = exportIntake(dir);
  const d1 = openFileD1(":memory:");
  // What the engine actually read from storage: every stored answer it
  // looked up and found (`getRecord` on an `f-l…-call`).
  const read = new Set<string>();
  const db = watchReads(d1.db, read);
  const insert = (r: RecordRow) =>
    db
      .prepare(
        `INSERT OR IGNORE INTO clinic_records (order_id, kind, item, body, cost_usd, ms, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`,
      )
      .bind(
        orderId,
        r.kind,
        r.item ?? "",
        r.body,
        r.cost_usd ?? 0,
        r.ms ?? 0,
        r.created_at,
      )
      .run();
  for (const r of rows)
    if (!LEFT_OUT.has(r.kind) && !input.lewati?.(r)) await insert(r);
  const loadedAt = await db
    .prepare("SELECT MAX(rowid) AS n FROM clinic_records")
    .bind()
    .first<{ n: number }>();

  const storedReport = rows.find((r) => r.kind === "report");
  const sidikTersimpan = storedReport
    ? (
        await sha256Hex(
          (JSON.parse(storedReport.body) as FaktaSavedReport).markdown,
        )
      ).slice(0, 16)
    : null;

  // A clock after every stored record, one minute a step.
  const last = rows.at(-1)?.created_at ?? new Date().toISOString();
  let clock = new Date(Date.parse(last) + 60_000);
  const now = () => clock;

  const byName = storedByName(rows);
  const baris: Baris[] = [];
  let dipakaiUsd = 0;
  let calls = 0;
  let berhenti: string | null = null;
  let adaPengganti = false;

  const ask =
    (peran: Peran) =>
    async (call: ModelCall): Promise<ModelAnswer> => {
      const tahap = TAHAP[peran];
      const masuk = call.system.length + call.user.length;
      const model = input.modelOf[peran];
      const stored = byName.get(`f-${tahap}-call:${call.langkah}`);
      if (mode.jenis === "kering") {
        adaPengganti = true;
        const text = stored
          ? (JSON.parse(stored.body) as { text: string }).text
          : call.langkah.startsWith("koreksi-")
            ? '{"kalimat": {}, "saran": {}}'
            : null;
        baris.push({
          tahap,
          langkah: call.langkah,
          sumber: "pengganti",
          masuk,
          maxTokens: call.maxTokens,
          model,
          usd: estimate(model, masuk, call.maxTokens, stored),
          batasUsd: batasTerburuk(model, masuk, call.maxTokens),
          catatan: stored
            ? "jawaban tersimpan langkah bernama sama dipakai sebagai pengganti"
            : text
              ? "pengganti: tidak ada koreksi"
              : "tidak ada pengganti",
        });
        if (!text) {
          berhenti ??= `kering: tidak ada pengganti untuk ${call.langkah}`;
          throw new Error(berhenti);
        }
        return { text, costUsd: 0 };
      }
      // Paid mode: the brake, before anything is sent.
      const batasUsd = batasTerburuk(model, masuk, call.maxTokens);
      const refuse = (why: string): never => {
        baris.push({
          tahap,
          langkah: call.langkah,
          sumber: "ditolak",
          masuk,
          maxTokens: call.maxTokens,
          model,
          usd: 0,
          batasUsd,
          catatan: why,
        });
        berhenti ??= why;
        throw new Error(why);
      };
      if (!PAID_STEPS.has(call.langkah))
        refuse(
          `langkah ${call.langkah} tidak tersimpan dan tidak boleh dipanggil di alat ini`,
        );
      const cap = Math.min(input.maxCalls ?? MAX_CALLS, MAX_CALLS);
      if (calls >= cap) refuse(`sudah ${calls} panggilan, batasnya ${cap}`);
      if (priorUsd + dipakaiUsd + batasUsd > capUsd)
        refuse(
          `biaya terburuk ${call.langkah} USD ${batasUsd.toFixed(4)} + terpakai USD ${(priorUsd + dipakaiUsd).toFixed(4)}${priorUsd ? ` (USD ${priorUsd.toFixed(4)} di jalan sebelumnya)` : ""} melewati batas USD ${capUsd.toFixed(2)}`,
        );
      calls += 1;
      // On the order's spend book BEFORE it is sent, at its worst case.
      const belanjaId = `${new Date().toISOString()}#${calls}#${call.langkah}`;
      const tulisBuku = (b: Belanja) => {
        mkdirSync(dirname(buku), { recursive: true });
        appendFileSync(buku, `${JSON.stringify(b)}\n`);
      };
      tulisBuku({
        id: belanjaId,
        status: "kirim",
        langkah: call.langkah,
        usd: batasUsd,
        at: new Date().toISOString(),
      });
      const started = Date.now();
      let answer: ModelAnswer;
      try {
        answer = await mode.models[peran](call);
      } catch (error) {
        // Unknown cost: the worst case counts as spent (the book keeps the
        // call unsettled, so later runs count it the same way).
        dipakaiUsd += batasUsd;
        baris.push({
          tahap,
          langkah: call.langkah,
          sumber: "dipanggil",
          masuk,
          maxTokens: call.maxTokens,
          model,
          usd: batasUsd,
          batasUsd,
          ms: Date.now() - started,
          catatan: `gagal (biaya dianggap batas terburuk): ${error instanceof Error ? error.message.slice(0, 200) : "?"}`,
        });
        berhenti ??= `panggilan ${call.langkah} gagal`;
        throw error;
      }
      dipakaiUsd += answer.costUsd;
      tulisBuku({
        id: belanjaId,
        status: "selesai",
        usd: answer.costUsd,
        at: new Date().toISOString(),
      });
      baris.push({
        tahap,
        langkah: call.langkah,
        sumber: "dipanggil",
        masuk,
        maxTokens: call.maxTokens,
        model,
        usd: answer.costUsd,
        batasUsd,
        ms: answer.ms ?? Date.now() - started,
        ...(answer.cut ? { catatan: "terpotong pada batas keluaran" } : {}),
      });
      return answer;
    };

  const models: FaktaModels = {
    penyelidik: ask("penyelidik"),
    naskah: ask("naskah"),
    pembaca: ask("pembaca"),
  };
  const deps = { db, now, models };
  const langkah: string[] = [];
  let akhir: FaktaStepResult | null = null;
  const run = async () => {
    for (let i = 0; i < (input.maxSteps ?? 40); i++) {
      const r = await faktaReportStep(deps, orderId, intake);
      clock = new Date(clock.getTime() + 60_000);
      akhir = r;
      if (r.kind !== "progress") break;
      langkah.push(r.did);
      if (berhenti) break;
      // Nothing is retried by itself: a failed try stops the run.
      if (/-try$/.test(r.did) || /-wait$/.test(r.did)) {
        berhenti = `percobaan gagal: ${r.did}`;
        break;
      }
    }
  };
  // Paid calls record their call and result rows against this order, in
  // the local database only.
  await withOrderSpend({ db, orderId, now }, run);

  // The stored answers the engine read: one row each, in order.
  const served = await db
    .prepare(
      `SELECT kind, item, body, cost_usd, ms FROM clinic_records
       WHERE order_id = ?1 AND kind IN ('f-l1-call','f-l3-call','f-l5-call')
         AND rowid <= ?2
       ORDER BY created_at, rowid`,
    )
    .bind(orderId, loadedAt?.n ?? 0)
    .all<RecordRow>();
  const report = await getRecord<FaktaSavedReport>(db, orderId, "report");
  const sidik = report ? (await sha256Hex(report.markdown)).slice(0, 16) : null;
  const final = sidik
    ? await getRecord<{ text: string }>(db, orderId, "f-naskah-akhir", sidik)
    : null;
  // Only what the engine actually read from storage (Fable, PR #276).
  const storedRows: Baris[] = served.results
    .filter((r) => read.has(`${r.kind}:${r.item}`))
    .map((r) => {
      const b = JSON.parse(r.body) as { langkah: string; masuk: number };
      return {
        tahap: r.kind.slice(2, 4) as Baris["tahap"],
        langkah: b.langkah,
        sumber: "tersimpan",
        masuk: b.masuk,
        usd: 0,
        ms: 0,
        catatan: `dipakai ulang${earlierKeys.has(`${r.kind}:${r.item}`) ? " dari jalan bayar sebelumnya" : ""} (aslinya USD ${Number(r.cost_usd).toFixed(4)}, ${(Number(r.ms) / 1000).toFixed(1)} dtk)`,
      };
    });
  // Dry mode: the reader runs only on a draft that passes; a stand-in
  // draft (the old one) is held, so its call is projected: the stored
  // reader input, grown by as much as the new writer input grew.
  if (
    mode.jenis === "kering" &&
    adaPengganti &&
    !baris.some((b) => b.tahap === "l5")
  ) {
    const l5 = byName.get("f-l5-call:pembaca");
    const l3 = byName.get("f-l3-call:naskah");
    const nowL3 = baris.find((b) => b.tahap === "l3" && b.langkah === "naskah");
    if (l5) {
      const b5 = JSON.parse(l5.body) as { masuk: number };
      const b3 = l3 ? (JSON.parse(l3.body) as { masuk: number }) : null;
      const masuk =
        b5.masuk + (nowL3 && b3 ? Math.max(0, nowL3.masuk - b3.masuk) : 0);
      const model = input.modelOf.pembaca;
      baris.push({
        tahap: "l5",
        langkah: "pembaca",
        sumber: "perkiraan",
        masuk,
        maxTokens: L5_TOKENS,
        model,
        usd: estimate(model, masuk, L5_TOKENS, l5),
        batasUsd: batasTerburuk(model, masuk, L5_TOKENS),
        catatan:
          "tidak berjalan di mode kering (naskah pengganti ditahan kode); dengan naskah baru pembaca dipanggil",
      });
    }
  }
  const baru = (
    await db
      .prepare(
        `SELECT kind, item, body, cost_usd, ms, created_at FROM clinic_records
         WHERE order_id = ?1 AND rowid > ?2 ORDER BY rowid`,
      )
      .bind(orderId, loadedAt?.n ?? 0)
      .all<RecordRow>()
  ).results;
  d1.close();
  return {
    orderId,
    mode: mode.jenis,
    langkah,
    akhir,
    berhenti,
    baris: [...storedRows, ...baris],
    adaPengganti,
    report,
    finalText: final?.text ?? null,
    sidik,
    sidikTersimpan,
    sama: !!sidik && sidik === sidikTersimpan,
    dipakaiUsd,
    priorUsd,
    capUsd,
    baru,
  };
}

/** The database, with every stored answer the engine finds recorded in
 * `read` (`kind:item`). */
function watchReads(db: SpendDb, read: Set<string>): SpendDb {
  return new Proxy(db, {
    get(target, key, receiver) {
      if (key !== "prepare") return Reflect.get(target, key, receiver);
      return (sql: string) => {
        const stmt = target.prepare(sql);
        if (!/SELECT body FROM clinic_records/.test(sql)) return stmt;
        return new Proxy(stmt, {
          get(s, k, r) {
            if (k !== "bind") return Reflect.get(s, k, r);
            return (...args: unknown[]) => {
              const bound = s.bind(...(args as never[]));
              const [, kind, item] = args as string[];
              if (!/^f-l[135]-call$/.test(kind ?? "")) return bound;
              return new Proxy(bound, {
                get(b, kk, rr) {
                  if (kk !== "first") return Reflect.get(b, kk, rr);
                  return async <T>() => {
                    const row = await b.first<T>();
                    if (row) read.add(`${kind}:${item}`);
                    return row;
                  };
                },
              });
            };
          },
        });
      };
    },
  });
}

const usd = (n: number) => n.toFixed(4);

/** The cost and time table, in Markdown. */
export function ringkasan(h: HasilLanjut): string {
  const dipanggil = h.baris.filter((b) => b.sumber !== "tersimpan");
  const lines = [
    `# Lanjut lokal: pesanan ${h.orderId}`,
    "",
    `- Mode: ${h.mode === "kering" ? "kering (tanpa model)" : "bayar"}`,
    `- Langkah mesin: ${h.langkah.join(", ") || "-"}`,
    `- Hasil akhir mesin: ${h.akhir ? JSON.stringify(h.akhir) : "-"}`,
    `- Berhenti: ${h.berhenti ?? "tidak"}`,
    `- Sidik laporan (sha256 markdown, 16 pertama): ${h.sidik ?? "-"}; tersimpan: ${h.sidikTersimpan ?? "-"}; ${h.sama ? "SAMA PERSIS" : "berbeda"}`,
    "",
  ];
  if (h.adaPengganti)
    lines.push(
      "**Laporan di folder ini TIDAK SAH.** Mode kering menjawab langkah yang belum tersimpan dengan jawaban lama bernama sama, supaya langkah sesudahnya bisa didaftar. Pakai hanya untuk daftar langkah dan perkiraan biaya.",
      "",
    );
  lines.push(
    "| Tahap | Langkah | Sumber | Masuk (karakter) | Batas keluaran | USD | Batas terburuk USD | Detik | Catatan |",
    "|---|---|---|---:|---:|---:|---:|---:|---|",
    ...h.baris.map(
      (b) =>
        `| ${b.tahap.toUpperCase()} | ${b.langkah} | ${b.sumber} | ${b.masuk} | ${b.maxTokens ?? "-"} | ${usd(b.usd)} | ${b.batasUsd === undefined ? "-" : usd(b.batasUsd)} | ${b.ms === undefined ? "-" : (b.ms / 1000).toFixed(1)} | ${b.catatan ?? ""} |`,
    ),
    "",
  );
  if (h.mode === "kering") {
    const est = dipanggil.reduce((s, b) => s + b.usd, 0);
    const bound = dipanggil.reduce((s, b) => s + (b.batasUsd ?? 0), 0);
    lines.push(
      `Langkah yang akan dipanggil: ${dipanggil.map((b) => `${b.tahap.toUpperCase()} ${b.langkah}`).join(", ") || "tidak ada"}.`,
      "",
      `Perkiraan biaya: USD ${usd(est)} (ukuran masuk nyata dari permintaan baru; token keluar sama dengan panggilan tersimpan bernama sama). Batas terburuk semua langkah: USD ${usd(bound)}.`,
      "",
      "Langkah sesudah yang pertama diukur dari jawaban pengganti, jadi ukurannya kira-kira. Tulis ulang L3 (`naskah-ulang`) dan koreksi sintesis hanya terjadi bila pemeriksa kode menemukan masalah.",
    );
  } else {
    lines.push(
      `Terpakai: USD ${usd(h.dipakaiUsd)} dari ${dipanggil.filter((b) => b.sumber === "dipanggil").length} panggilan. Jalan bayar sebelumnya untuk pesanan ini: USD ${usd(h.priorUsd)}. Batas pesanan: USD ${h.capUsd.toFixed(2)}.`,
    );
  }
  return `${lines.join("\n")}\n`;
}

export function reportHtml(report: FaktaSavedReport): string {
  const body = renderToStaticMarkup(
    createElement(Markdown, { remarkPlugins: [remarkGfm] }, report.markdown),
  );
  return `<!doctype html>
<html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${report.title.replace(/</g, "&lt;")}</title>
<style>body{font-family:system-ui,sans-serif;max-width:46rem;margin:2rem auto;padding:0 1rem;line-height:1.55;color:#1a1a1a;background:#fff}table{border-collapse:collapse;font-size:.85rem}td,th{border:1px solid #ccc;padding:.25rem .4rem;vertical-align:top}blockquote{border-left:3px solid #ccc;margin-left:0;padding-left:1rem;color:#444}</style>
</head><body>${body}</body></html>
`;
}

/** Writes the outputs to `<dir>/lanjut-lokal/<time>/`; returns the folder. */
export function tulisKeluaran(
  dir: string,
  h: HasilLanjut,
  at = new Date(),
): string {
  const out = join(
    dir,
    "lanjut-lokal",
    `${at.toISOString().replace(/[:.]/g, "-")}-${h.mode}`,
  );
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, "ringkasan.md"), ringkasan(h));
  writeFileSync(
    join(out, "biaya.json"),
    `${JSON.stringify({ dipakaiUsd: h.dipakaiUsd, baris: h.baris }, null, 2)}\n`,
  );
  // The records this run made, in the export's shape.
  writeFileSync(
    join(
      out,
      h.adaPengganti ? "catatan-baru-PENGGANTI.json" : "catatan-baru.json",
    ),
    `${JSON.stringify([{ results: h.baru }], null, 2)}\n`,
  );
  if (h.finalText) writeFileSync(join(out, "naskah-akhir.md"), h.finalText);
  if (h.report) {
    writeFileSync(join(out, "laporan.md"), h.report.markdown);
    writeFileSync(join(out, "laporan.html"), reportHtml(h.report));
    writeFileSync(
      join(out, "periksa.json"),
      `${JSON.stringify(h.report.periksa, null, 2)}\n`,
    );
  }
  return out;
}
