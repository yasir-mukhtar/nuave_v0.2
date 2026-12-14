// @vitest-environment node
/**
 * Gold recipe port, PR 9: the first paid gold recipe order (NV-ZQB3UF)
 * outgrew its Worker's 128 MB in its first investigator step. Every step
 * built the case from the frozen records, and read each kind's bodies in
 * one D1 read: 100 crawled pages, 22.5 million characters, held at once
 * with a parsed copy of every page's HTML, and twice in the step (the
 * fingerprint, then the case). These guards hold the fix:
 *
 * - no D1 read of a gold recipe step (the gate, every call step, the
 *   assembly) brings in more than one million characters of record bodies
 *   (`BACA_SEKALIGUS`), whatever the size of the clinic's site;
 * - the case of a site of 25.6 million characters is built in a V8 heap
 *   of 48 MB, less than its pages alone take: no kind's bodies, and no
 *   page's HTML, are ever held together.
 *
 * On the code before PR 9 both fail. Synthetic order, nothing paid.
 */
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { build } from "esbuild";
import { afterEach, describe, expect, it } from "vitest";

import { openFileD1 } from "../../spending/sqlite-d1.test-helper";
import type { SpendDb, SpendStatement } from "../../spending/spend-ledger";
import { situsBesar } from "./hemat-memori.test-helper";
import { jawabanTiruan } from "./jawaban-tiruan.test-helper";
import { INTAKE_SINTETIS, simpanBeku } from "./kasus-sintetis.test-helper";
import { gerbangEmas, langkahEmas } from "./langkah";
import { dunia, type Dunia } from "./langkah.test-helper";

/** The most body characters one D1 read of a step may bring in (the
 * fix's `BACA_SEKALIGUS`, written out so the guard stands on its own). */
const SATU_BACA = 1_000_000;

/** The database as a step sees it, counting the record body characters
 * each read brings in. */
function diukur(db: SpendDb) {
  const baca: Array<{ sql: string; kind: unknown; chars: number }> = [];
  const asli = new WeakMap<object, SpendStatement>();
  const body = (rows: Array<Record<string, unknown>>) =>
    rows.reduce(
      (n, r) => n + (typeof r.body === "string" ? r.body.length : 0),
      0,
    );
  const ukur: SpendDb = {
    prepare(sql) {
      const s = db.prepare(sql);
      return {
        bind(...v: unknown[]) {
          const b = s.bind(...v);
          const w: SpendStatement = {
            run: () => b.run(),
            async first<T>() {
              const r = await b.first<T>();
              baca.push({
                sql,
                kind: v[1],
                chars: r ? body([r as Record<string, unknown>]) : 0,
              });
              return r;
            },
            async all<T>() {
              const r = await b.all<T>();
              baca.push({
                sql,
                kind: v[1],
                chars: body(r.results as Array<Record<string, unknown>>),
              });
              return r;
            },
          };
          asli.set(w, b);
          return w;
        },
      };
    },
    batch: (statements) => db.batch(statements.map((s) => asli.get(s) ?? s)),
  };
  return { db: ukur, baca };
}

describe("a gold recipe step never holds a kind's bodies at once", () => {
  let w: Dunia | null = null;
  afterEach(() => {
    w?.tutup();
    w = null;
  });

  it("reads at most one million body characters at a time, from the gate to the assembly", async () => {
    // 12 pages of 300,000 characters: 3.6 million in the `page` kind.
    w = dunia({ ubah: situsBesar(12, 300_000) });
    await w.siapkan();
    const J = jawabanTiruan({ intake: INTAKE_SINTETIS });
    w.jawab = (l) => ({ text: J[l] });
    const { db, baca } = diukur(w.db);
    const hasil: string[] = [];
    for (let i = 0; i < 40; i++) {
      const deps = { ...w.deps(), db };
      const sempit = await gerbangEmas(deps, { orderId: w.orderId });
      expect(sempit).toBeNull();
      const r = await langkahEmas(deps, {
        orderId: w.orderId,
        intake: INTAKE_SINTETIS,
      });
      w.majukan(61_000);
      hasil.push(r.kind);
      if (r.kind !== "progress") break;
    }
    expect(hasil.at(-1)).toBe("report_done");
    expect(hasil.length).toBeGreaterThan(15);
    const terbesar = baca.reduce((a, b) => (b.chars > a.chars ? b : a));
    expect(
      terbesar.chars,
      `${terbesar.kind}: ${terbesar.sql.replace(/\s+/g, " ")}`,
    ).toBeLessThanOrEqual(SATU_BACA);
    // The pages were still read, every step, a few at a time: the
    // fingerprint checks every body, as before.
    const halaman = baca.filter((b) => b.kind === "page" && b.chars > 0);
    expect(halaman.length).toBeGreaterThan(hasil.length * 3);
  }, 120_000);
});

describe("the case of a large site fits a small heap", () => {
  it("is built in a 48 MB V8 heap from 64 pages of 400,000 characters", async () => {
    const dir = mkdtempSync(join(tmpdir(), "nuave-emas-hemat-"));
    try {
      const path = join(dir, "kasus.sqlite");
      const d1 = openFileD1(path);
      // 25.6 million characters of HTML, 51 MB as V8 holds them.
      await simpanBeku(d1.db, situsBesar(64, 400_000));
      d1.close();
      await build({
        stdin: {
          contents: `import { bangunKasusAnak } from ${JSON.stringify(
            resolve(
              process.cwd(),
              "src/lib/clinic-report/emas/hemat-memori.test-helper.ts",
            ),
          )};
console.log(await bangunKasusAnak(process.argv[2]));`,
          resolveDir: process.cwd(),
          loader: "ts",
        },
        bundle: true,
        format: "esm",
        platform: "node",
        target: "node22",
        // Modules of the web framework, reached through imports the case
        // does not run, read these at load.
        banner: {
          js: 'import { createRequire as __nuaveRequire } from "node:module"; const require = __nuaveRequire(import.meta.url);',
        },
        define: { __dirname: '"/"', __filename: '"/anak.mjs"' },
        outfile: join(dir, "anak.mjs"),
        logLevel: "silent",
      });
      const run = spawnSync(
        process.execPath,
        [
          "--max-old-space-size=48",
          "--max-semi-space-size=1",
          "--no-warnings",
          join(dir, "anak.mjs"),
          path,
        ],
        { encoding: "utf8", timeout: 90_000 },
      );
      const out = `${run.stdout}\n${run.stderr}`;
      expect(run.status, out.slice(-1_500)).toBe(0);
      // The synthetic site's own pages and the 64 large ones.
      expect(out).toMatch(/KASUS 6[4-9]/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 120_000);
});
