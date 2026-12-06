// @vitest-environment node
/**
 * Spec 032 AC-07 (PR E5c): the two offline AC-07 tools on one order's
 * saved records, run by `scripts/clinic-replay/ac07.mjs`:
 *
 *   npm run clinic:ac07-sample -- <order id> --seed <n> [--dir <folder>] [--out <file>]
 *   npm run clinic:ac07-measure -- <order id> [--dir <folder>] [--out <file>]
 *
 * The records are the export of `export.sh` (`.clinic-fixtures/<id>/`, never
 * in Git), or any folder in that shape (`--dir`; the replay writes one to
 * `<out>/rekaman/<id>/`). They are put into a fresh local database so the
 * fact book is rebuilt by the same function the engine runs. No model and
 * no data provider is called. The output is written outside Git (by
 * default next to the export, `.clinic-fixtures/<id>/ac07/`).
 */
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

import {
  ac07Measure,
  ac07Sample,
  type RecordRow,
} from "../../src/lib/clinic-report/ac07";
import type { FrozenCase } from "../../src/lib/clinic-report/fakta-case";
import {
  faktaBook,
  type FaktaSavedReport,
} from "../../src/lib/clinic-report/fakta-report";
import { getRecord } from "../../src/lib/clinic-report/records";
import { sha256Hex } from "../../src/lib/orders/link-secret";
import { openFileD1 } from "../../src/lib/spending/sqlite-d1.test-helper";
import { FIXTURES } from "./load";

const tool = process.env.CLINIC_AC07;
const orderId = process.env.CLINIC_AC07_ORDER ?? "";
const dir = resolve(process.env.CLINIC_AC07_DIR || join(FIXTURES, orderId));

function readRows(): RecordRow[] {
  const out: RecordRow[] = [];
  for (const file of readdirSync(dir)) {
    if (!file.endsWith(".json") || file === "order.json") continue;
    const parsed = JSON.parse(readFileSync(join(dir, file), "utf8")) as Array<{
      results?: RecordRow[];
    }>;
    const results = Array.isArray(parsed) ? parsed[0]?.results : undefined;
    if (!Array.isArray(results) || !results.every((r) => r && r.kind)) continue;
    out.push(...results);
  }
  return out.sort((a, b) => a.created_at.localeCompare(b.created_at));
}

async function loaded(rows: RecordRow[]) {
  const d1 = openFileD1(
    join(tmpdir(), `nuave-ac07-${Date.now()}-${Math.random()}.sqlite`),
  );
  for (const r of rows)
    await d1.db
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
  const frozen = await getRecord<FrozenCase>(d1.db, orderId, "case-frozen");
  const book = frozen ? await faktaBook(d1.db, orderId, frozen) : null;
  return { d1, book };
}

function write(defaultName: string, text: string): string {
  const out = resolve(
    process.env.CLINIC_AC07_OUT || join(dir, "ac07", defaultName),
  );
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, text);
  return out;
}

describe.runIf(tool === "sample")("npm run clinic:ac07-sample", () => {
  it("draws 20 facts of the final report with the stored seed, as a checklist", async () => {
    expect(existsSync(dir), `no records at ${dir}`).toBe(true);
    const seed = Number(process.env.CLINIC_AC07_SEED);
    expect(Number.isInteger(seed), "--seed <whole number>").toBe(true);
    const rows = readRows();
    const { d1, book } = await loaded(rows);
    const report = await getRecord<FaktaSavedReport>(d1.db, orderId, "report");
    expect(report, "no report record").toBeTruthy();
    expect(book, "no fact book for the frozen case").toBeTruthy();
    // The final text that became this report (`f-naskah-akhir`).
    const key = (await sha256Hex(report!.markdown)).slice(0, 16);
    const final = await getRecord<{ text: string }>(
      d1.db,
      orderId,
      "f-naskah-akhir",
      key,
    );
    d1.close();
    expect(
      final,
      "no f-naskah-akhir record for this report (made by PR E5c and later)",
    ).toBeTruthy();
    const r = ac07Sample({
      orderId,
      seed,
      report: report!,
      finalText: final!.text,
      book: book!,
    });
    const out = write(`sampel-seed-${seed}.md`, r.markdown);
    console.info(
      `${r.picked.length} dari ${r.total} fakta diundi (seed ${seed}).\nKeluaran: ${out}`,
    );
    expect(r.picked).toHaveLength(20);
  });
});

describe.runIf(tool === "measure")("npm run clinic:ac07-measure", () => {
  it("prints every call's sizes, time and cost, the known references of the first L1 answers, and the totals against the gate", async () => {
    expect(existsSync(dir), `no records at ${dir}`).toBe(true);
    const rows = readRows();
    const { d1, book } = await loaded(rows);
    d1.close();
    const m = ac07Measure({
      orderId,
      rows,
      book,
      stored: rows.some((r) => r.kind === "brands-try"),
    });
    const out = write("ukuran.md", m.markdown);
    console.info(`${m.markdown}\nKeluaran: ${out}`);
    expect(m.calls.length).toBeGreaterThan(0);
  });
});

describe.runIf(!!tool && tool !== "sample" && tool !== "measure")(
  "npm run clinic:ac07 with an unknown tool",
  () => {
    it("names it", () => {
      throw new Error(`Alat AC-07 tidak dikenal: ${tool}`);
    });
  },
);
