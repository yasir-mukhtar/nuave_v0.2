// @vitest-environment node
/**
 * PR 6b-1 of the gold recipe port (review 121, 287-N8 (d)): every prompt
 * of the synthetic order's whole run is the same in workerd, the Workers
 * runtime the engine runs on, as under Node, where the byte proofs ran.
 * The prompts hold `Intl` output ("Rp12.000.000", "1 Desember 2026"),
 * which another runtime could format otherwise.
 *
 * The worker (`prompt-workerd.test-helper.ts`) is bundled with esbuild and
 * run with `workerd test`, the runtime's own test runner, from the
 * `workerd` package wrangler installs (no network, no Cloudflare account).
 */
import { spawnSync } from "node:child_process";
import { builtinModules, createRequire } from "node:module";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { build } from "esbuild";
import { describe, expect, it } from "vitest";

import { shaPromptSintetis } from "./prompt-workerd.test-helper";
import { teksPrompt } from "./prompt";
import { jawabanTiruan } from "./jawaban-tiruan.test-helper";
import { kasusDariBaris } from "./kasus";
import {
  barisSintetis,
  INTAKE_SINTETIS,
  ORDER_SINTETIS,
} from "./kasus-sintetis.test-helper";
import { urutanEmas } from "./urutan";

/** The workerd binary wrangler installed, or null. */
function workerdBin(): string | null {
  try {
    const bin = (
      createRequire(import.meta.url)("workerd") as { default: string }
    ).default;
    return existsSync(bin) ? bin : null;
  } catch {
    return null;
  }
}

const bin = workerdBin();
/** In CI the check must run: a missing binary fails it, never skips it. */
const diCi = !!process.env.CI;
/** The Worker's own compatibility settings (`wrangler.jsonc`). */
const COMPAT = { date: "2026-08-01", flags: ["nodejs_compat"] };

describe("the prompts in workerd", () => {
  it("the run's prompts hold Intl output: amounts in rupiah and an Indonesian date", () => {
    const kasus = kasusDariBaris({
      orderId: ORDER_SINTETIS,
      intake: INTAKE_SINTETIS,
      baris: barisSintetis,
    });
    const j = jawabanTiruan(kasus);
    const all = urutanEmas({ kasus, jawab: (l) => j[l.panggilan.langkah] })
      .panggilan.map((l) => teksPrompt(l.panggilan))
      .join("\n");
    expect(all).toContain("Rp12.000.000");
    expect(all).toContain("1 Desember 2026");
  });

  it.skipIf(!bin && !diCi)(
    "every prompt's SHA-256 in workerd equals Node's",
    async () => {
      if (!bin)
        throw new Error(
          "Biner workerd tidak ada: pemeriksaan prompt di workerd tidak bisa jalan di CI.",
        );
      const node = await shaPromptSintetis();
      expect(node).toHaveLength(15);
      const dir = mkdtempSync(join(tmpdir(), "nuave-emas-workerd-"));
      try {
        await build({
          entryPoints: [
            resolve(
              process.cwd(),
              "src/lib/clinic-report/emas/prompt-workerd.test-helper.ts",
            ),
          ],
          bundle: true,
          format: "esm",
          platform: "browser",
          target: "es2022",
          conditions: ["workerd", "worker", "browser"],
          external: [
            ...builtinModules,
            ...builtinModules.map((m) => `node:${m}`),
          ],
          // A module of the web framework, reached through the audit
          // settings, reads these at load; the real build sets them too.
          define: { __dirname: '"/"', __filename: '"/worker.js"' },
          outfile: join(dir, "worker.js"),
          logLevel: "silent",
        });
        writeFileSync(join(dir, "expected.json"), JSON.stringify(node));
        writeFileSync(
          join(dir, "config.capnp"),
          `using Workerd = import "/workerd/workerd.capnp";
const config :Workerd.Config = (
  services = [ (name = "main", worker = .worker) ],
);
const worker :Workerd.Worker = (
  modules = [ (name = "worker.js", esModule = embed "worker.js") ],
  bindings = [ (name = "EXPECTED", text = embed "expected.json") ],
  compatibilityDate = "${COMPAT.date}",
  compatibilityFlags = [${COMPAT.flags.map((f) => `"${f}"`).join(", ")}],
);
`,
        );
        const run = spawnSync(bin!, ["test", "config.capnp", "--verbose"], {
          cwd: dir,
          encoding: "utf8",
          timeout: 60_000,
        });
        const out = `${run.stdout}\n${run.stderr}`;
        const printed = /SHA-PROMPT (\[.*\])/.exec(out)?.[1];
        expect(printed, out.slice(-2_000)).toBeDefined();
        expect(JSON.parse(printed!)).toEqual(node);
        expect(run.status, out.slice(-2_000)).toBe(0);
        expect(out).toMatch(/\[ PASS \] main/);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    },
    90_000,
  );
});
