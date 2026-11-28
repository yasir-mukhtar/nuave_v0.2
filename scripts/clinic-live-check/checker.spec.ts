/**
 * Spec 029 AC-02: the app's checker code (`src/lib/clinic-report/
 * checker.ts`) on the two planted-error sets of the checker test. Caught =
 * a fatal or serious finding in the unit that holds the planted error, as
 * `nilai.mjs` scores it. Founder's go-ahead 2026-11-28. Results go to
 * `.local-evidence/clinic-live-check/checker.json`.
 *
 *   CLINIC_LIVE=1 npx vitest run --config vitest.live-provider.config.ts \
 *     scripts/clinic-live-check/checker.spec.ts
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import {
  checkSection,
  flaggedUnits,
  splitUnits,
  type SectionCheck,
} from "@/lib/clinic-report/checker";
import { liveClinicProviders } from "@/lib/clinic-report/providers";

const LIVE = process.env.CLINIC_LIVE === "1";
const DIR = join(
  process.cwd(),
  "experiments/report-format-baru/uji-pemeriksa-model",
);

async function runSet(set: string) {
  const base = set ? join(DIR, set) : DIR;
  const read = (p: string) => readFileSync(join(base, p), "utf8");
  // As periksa-cara.mjs reads them.
  const claims = read("fakta/klaim.md");
  const tables = read("fakta/tabel.md")
    .replace(/<!--[\s\S]*?-->/, "")
    .replace(/@@(TB\d+)/g, "### Tabel $1");
  const sections = splitUnits(read("laporan-jebakan.md"));
  const key = JSON.parse(read("kunci.json")) as Array<{
    id: string;
    kutipan: string;
    tingkat: string;
  }>;
  const providers = liveClinicProviders({ firecrawlKey: "unused" });
  const checks: SectionCheck[] = new Array(sections.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      while (next < sections.length) {
        const index = next++;
        checks[index] = await checkSection(providers, {
          sections,
          index,
          claims,
          tables,
          stage: "report",
        });
      }
    }),
  );
  const flagged = flaggedUnits(checks);
  const units = sections.flatMap((s) => s.units);
  const trapUnit = new Map(
    key.map((k) => [k.id, units.find((u) => u.text.includes(k.kutipan))!.id]),
  );
  const caught = key.filter((k) => flagged.has(trapUnit.get(k.id)!));
  const trapUnits = new Set(trapUnit.values());
  return {
    set: set || "estetika",
    caught: caught.length,
    total: key.length,
    missed: key.filter((k) => !caught.includes(k)).map((k) => k.id),
    falseAlarmUnits: [...flagged.keys()].filter((u) => !trapUnits.has(u))
      .length,
    unreadable: checks.reduce((s, c) => s + c.unreadable, 0),
    costUsd: checks.reduce((s, c) => s + c.costUsd, 0),
  };
}

describe.skipIf(!LIVE)("the app's checker on the planted-error sets", () => {
  it("catches every planted error", { timeout: 1_800_000 }, async () => {
    const results = await Promise.all([runSet(""), runSet("set-lentera")]);
    mkdirSync(".local-evidence/clinic-live-check", { recursive: true });
    writeFileSync(
      ".local-evidence/clinic-live-check/checker.json",
      JSON.stringify(results, null, 1),
    );
    console.log(JSON.stringify(results));
    for (const r of results) expect(r.caught).toBe(r.total);
  });
});
