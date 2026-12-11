// @vitest-environment node
/**
 * PR 5 of the gold recipe port (11 December 2026): what an E5 order sends to
 * the models, replayed on every saved E5 order in `.clinic-fixtures/` (never
 * in Git). New E5 orders are refused, but an order already running, or a
 * stopped one carried on, must keep sending the texts it started with. Run
 * this on `main` and on the branch and compare the files byte for byte.
 *
 * The saved order's data records go into a fresh local database, and the
 * engine's own step (`clinicReportStep`, which routes an E5 order to its
 * report steps) runs to the end. No provider and no model is called; every
 * call is recorded and answered by a double:
 *
 * - `dari-awal`: the order's own saved answers (plan, sheet, fixes, merged
 *   checker flags), so the run follows the saved order's path;
 * - `lulus`: the saved plan and sheet, a checker that never flags and a fixed
 *   writer and editor answer, so the writer and editor prompts run too;
 * - `lanjut`: the saved order carried on into a new order (`resume.ts`).
 *
 * Outputs, per order: `replay/e5-prompts/<pass>/NN-<call>.json` (each call
 * as sent), `records.txt` (each record the steps saved) and `akhir.json`.
 *
 *   CLINIC_REPLAY=1 npx vitest run --config vitest.live-provider.config.ts \
 *     scripts/clinic-replay/e5-prompts.spec.ts
 */
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import {
  parseClinicIntake,
  type ClinicIntake,
} from "../../src/lib/clinic-report/intake";
import type { ClinicProviders } from "../../src/lib/clinic-report/providers";
import { clinicReportStep } from "../../src/lib/clinic-report/report-steps";
import { copyClinicRecords } from "../../src/lib/clinic-report/resume";
import { openFileD1 } from "../../src/lib/spending/sqlite-d1.test-helper";
import { FIXTURES, savedOrderIds } from "./load";

type Row = {
  kind: string;
  item: string;
  body: string;
  cost_usd: number;
  ms: number;
  created_at: string;
};

const run = process.env.CLINIC_REPLAY === "1" ? describe : describe.skip;

function saved(id: string, file: string): Row[] {
  const path = join(FIXTURES, id, `${file}.json`);
  return existsSync(path)
    ? (JSON.parse(readFileSync(path, "utf8"))[0].results as Row[])
    : [];
}

function savedOrder(id: string) {
  const o = saved(id, "order")[0] as unknown as {
    intake_json: string;
    started_at: string;
  };
  return { intake: parseClinicIntake(o.intake_json), startedAt: o.started_at };
}

/** The saved E5 orders. */
function e5Orders(): string[] {
  return savedOrderIds().filter((id) => savedOrder(id).intake?.recipe === "e5");
}

/** Every record kind the export holds for an order. */
function savedKinds(id: string): string[] {
  return readdirSync(join(FIXTURES, id))
    .filter((f) => f.endsWith(".json") && f !== "order.json")
    .map((f) => f.slice(0, -".json".length))
    .sort();
}

const isReportKind = (kind: string) =>
  kind.startsWith("r-") || kind === "report";

async function insert(
  db: ReturnType<typeof openFileD1>["db"],
  orderId: string,
  rows: Row[],
) {
  for (const r of rows)
    await db
      .prepare(
        `INSERT OR IGNORE INTO clinic_records
           (order_id, kind, item, body, cost_usd, ms, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`,
      )
      .bind(orderId, r.kind, r.item, r.body, r.cost_usd, r.ms, r.created_at)
      .run();
}

const WRITER: Record<string, string> = {
  "r-l3-write-1":
    "# Judul laporan uji putar ulang\n\nLaporan ini menjawab posisi klinik di mata AI.\n\n## Jawaban singkat\n\nRingkasan AI Google adalah kotak jawaban di atas hasil pencarian.\n\n## Posisi klinik Anda\n\nKlinik yang kami periksa adalah klinik ini.\n\n| Pertanyaan | Disebut di ChatGPT |\n|---|---|\n| pertanyaan | ya |\n",
  "r-l3-write-2":
    "## Bagaimana meningkatkan posisi klinik Anda di mata AI\n\nPerbarui halaman layanan.\n\n## Lampiran A. Cara kerja audit ini dan batasannya\n\nKami bertanya kepada ChatGPT.\n\n## Lampiran B. Pertanyaan dan jawaban lengkap\n\nPengantar dari penulis.\n",
};

type Pass = "dari-awal" | "lulus" | "lanjut";

/** Runs one pass and returns the calls, the saved records and the end. */
async function replay(id: string, pass: Pass) {
  const dir = mkdtempSync(join(tmpdir(), "nuave-e5-replay-"));
  const d1 = openFileD1(join(dir, "e5.sqlite"));
  try {
    const { intake, startedAt } = savedOrder(id);
    const kinds = savedKinds(id);
    const data = kinds.filter((k) => !isReportKind(k));
    const orderId = "e5-replay";
    if (pass === "lanjut") {
      await insert(
        d1.db,
        "e5-saved",
        kinds.flatMap((k) => saved(id, k)),
      );
      await copyClinicRecords(d1.db, "e5-saved", orderId);
    } else
      await insert(
        d1.db,
        orderId,
        data.flatMap((k) => saved(id, k)),
      );
    const savedText = (kind: string) => {
      const r = saved(id, kind)[0];
      return r ? (JSON.parse(r.body) as { text?: string }).text : undefined;
    };
    const savedFlags = (kind: string) => {
      const r = saved(id, kind)[0];
      return r
        ? ((JSON.parse(r.body) as { flags?: unknown[] }).flags ?? [])
        : [];
    };
    const calls: string[] = [];
    const providers = new Proxy({} as ClinicProviders, {
      get(_t, key) {
        if (key === "analyst")
          return async (call: { purpose: string }) => {
            calls.push(JSON.stringify(call));
            const text =
              call.purpose === "r-l5-edit"
                ? '{"ganti":[]}'
                : (savedText(call.purpose) ?? '{"ganti":[],"abaikan":[]}');
            return { text, costUsd: 0, cut: false };
          };
        if (key === "chat")
          return async (call: { purpose: string }) => {
            calls.push(JSON.stringify(call));
            const text =
              WRITER[call.purpose] ??
              JSON.stringify({
                masalah: pass === "lulus" ? [] : savedFlags(call.purpose),
              });
            return { text, costUsd: 0, cut: false };
          };
        return () => {
          throw new Error(`no ${String(key)} call in the replay`);
        };
      },
    });
    let clock = new Date(startedAt);
    let end: unknown = null;
    for (let step = 0; step < 60; step++) {
      clock = new Date(clock.getTime() + 61_000);
      const r = await clinicReportStep(
        { db: d1.db, now: () => clock, providers },
        orderId,
        intake as ClinicIntake,
        new Date(startedAt),
      );
      if (r.kind !== "progress") {
        end = r;
        break;
      }
    }
    const { results } = await d1.db
      .prepare(
        `SELECT kind, item, body FROM clinic_records WHERE order_id = ?1
         ORDER BY kind, item`,
      )
      .bind(orderId)
      .all<{ kind: string; item: string; body: string }>();
    const records = results
      .filter((r) => isReportKind(r.kind))
      .map((r) => `${r.kind}\t${r.item}\t${r.body}`);
    return { calls, records, end };
  } finally {
    d1.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

run("E5 prompts on the saved E5 orders (PR 5)", () => {
  const ids = e5Orders();
  it("finds a saved E5 order", () => {
    expect(ids.length).toBeGreaterThan(0);
  });
  for (const id of ids)
    for (const pass of ["dari-awal", "lulus", "lanjut"] as const)
      it(`${id.slice(0, 8)} ${pass}`, async () => {
        const { calls, records, end } = await replay(id, pass);
        const out = join(FIXTURES, id, "replay", "e5-prompts", pass);
        rmSync(out, { recursive: true, force: true });
        mkdirSync(out, { recursive: true });
        calls.forEach((c, i) => {
          const purpose = (JSON.parse(c) as { purpose: string }).purpose;
          writeFileSync(
            join(out, `${String(i + 1).padStart(2, "0")}-${purpose}.json`),
            c,
          );
        });
        writeFileSync(join(out, "records.txt"), records.join("\n") + "\n");
        writeFileSync(join(out, "akhir.json"), JSON.stringify(end) + "\n");
        console.log(
          `${id.slice(0, 8)} ${pass}: ${calls.length} calls, ${records.length} records, end ${JSON.stringify(end)}`,
        );
        if (pass !== "lanjut") expect(calls.length).toBeGreaterThan(0);
        if (pass === "lulus") expect(end).toEqual({ kind: "report_done" });
      });
});
