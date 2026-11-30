/**
 * Spec 030 AC-01 (offline): the rules-only interpretation of every saved
 * order, checked by code, written as readable text next to the fixtures.
 * Runs only with CLINIC_REPLAY=1; no provider is called.
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { readAnalystAnswer } from "../../src/lib/clinic-report/analyst";
import {
  factFinder,
  nominate,
  ruleAnswer,
} from "../../src/lib/clinic-report/rules";
import { fillSlots } from "../../src/lib/clinic-report/slots";
import { FIXTURES, savedOrderIds } from "./load";
import { replayInputs } from "./replay.spec";

const run = process.env.CLINIC_REPLAY === "1" ? describe : describe.skip;

run("rules-only interpretation (Spec 030 AC-01)", () => {
  for (const id of savedOrderIds()) {
    it(`rules for ${id.slice(0, 8)}`, () => {
      const { order, facts, pack } = replayInputs(id);
      const nominations = nominate({
        facts,
        find: factFinder(facts),
        clinic: order.clinic,
        ownBrand: order.ownBrand,
        area: order.area,
      });
      const answer = ruleAnswer(nominations, {
        klinik: order.ownBrand,
        area: order.area,
      });
      // The rule text passes the same code checks as the analyst's.
      const read = readAnalystAnswer(JSON.stringify(answer), {
        facts,
        excerpts: pack.excerpts,
      });
      const map = new Map(facts.map((f) => [f.id, f]));
      const fill = (t: string) => fillSlots(t, map);
      const a = read.answer;
      const md = [
        `# ${order.clinic}: rules only`,
        "",
        `Rules fired: ${nominations.map((n) => n.rule).join(", ")}`,
        "",
        "## Prioritas",
        a.priority ? fill(a.priority.why) : "(tidak ada)",
        "",
        "## Tiga tugas",
        ...a.jobs.map(
          (j, i) =>
            `${i + 1}. **${fill(j.title)}**. ${fill(j.what)} Di mana: ${fill(j.where)} Selesai bila: ${fill(j.done_when)}`,
        ),
        "",
        "## Temuan",
        ...a.findings.map(
          (f) =>
            `### ${f.rank}. ${fill(f.title)} (${f.strength})\n${fill(f.meaning)}`,
        ),
        "",
        "## Ditolak",
        ...read.rejected.map((r) => `- ${r.unit}: ${r.problems.join("; ")}`),
      ].join("\n");
      writeFileSync(join(FIXTURES, id, "replay", "rules.md"), md + "\n");
      console.log(
        `${order.clinic}: ${nominations.map((n) => n.rule).join(", ")} | jobs ${a.jobs.length} | rejected ${read.rejected.length}`,
      );
      expect(read.rejected).toEqual([]);
    });
  }
});
