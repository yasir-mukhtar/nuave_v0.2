/**
 * The rules-only answers of the saved orders with the rewritten rule text
 * (rules-rewrite.json) put in place of the original, for the founder's
 * second look (AC-01). Offline; CLINIC_REPLAY=1.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "vitest";

import { readAnalystAnswer } from "../../src/lib/clinic-report/analyst";
import {
  factFinder,
  nominate,
  ruleAnswer,
  type Nomination,
} from "../../src/lib/clinic-report/rules";
import { fillSlots } from "../../src/lib/clinic-report/slots";
import { FIXTURES, savedOrderIds } from "./load";
import { replayInputs } from "./replay.spec";

const run = process.env.CLINIC_REPLAY === "1" ? describe : describe.skip;

run("rules view with the rewritten text", () => {
  it("writes the rules-only answers", () => {
    const rw = JSON.parse(
      readFileSync(join(FIXTURES, "rules-rewrite.json"), "utf8"),
    ) as {
      rules: Array<{
        original: Record<string, string>;
        final: Record<string, string>;
      }>;
    };
    const swap = new Map<string, string>();
    for (const r of rw.rules)
      for (const k of Object.keys(r.original))
        if (r.final[k]) swap.set(r.original[k], r.final[k]);
    const s = (t: string) => swap.get(t) ?? t;
    const rewrite = (n: Nomination): Nomination => ({
      ...n,
      title: s(n.title),
      meaning: s(n.meaning),
      why: s(n.why),
      jobs: n.jobs.map((j) => ({
        ...j,
        title: s(j.title),
        what: s(j.what),
        where: s(j.where),
        done_when: s(j.done_when),
      })),
    });
    const clinics = savedOrderIds().map((id) => {
      const { order, facts, pack } = replayInputs(id);
      const noms = nominate({
        facts,
        find: factFinder(facts),
        clinic: order.clinic,
        ownBrand: order.ownBrand,
        area: order.area,
      }).map(rewrite);
      const a = ruleAnswer(noms, { klinik: order.ownBrand, area: order.area });
      const rejected = readAnalystAnswer(JSON.stringify(a), {
        facts,
        excerpts: pack.excerpts,
      }).rejected;
      const map = new Map(facts.map((x) => [x.id, x]));
      const fill = (t: string) => fillSlots(t, map);
      return {
        clinic: order.clinic,
        rules: noms.map((x) => x.rule),
        rejected,
        priority: a.priority ? fill(a.priority.why) : null,
        jobs: a.jobs.map((j) => ({
          title: fill(j.title),
          what: fill(j.what),
          where: fill(j.where),
          done: fill(j.done_when),
        })),
        findings: a.findings.map((x) => ({
          title: fill(x.title),
          strength: x.strength,
          meaning: fill(x.meaning),
        })),
      };
    });
    writeFileSync(
      join(FIXTURES, "rules-view-new.json"),
      JSON.stringify(clinics, null, 1),
    );
    console.log(
      clinics
        .map((c) => `${c.clinic}: rejected ${c.rejected.length}`)
        .join("; "),
    );
  });
});
