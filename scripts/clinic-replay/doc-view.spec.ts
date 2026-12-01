/**
 * Spec 030 Phase 3: the rules-only report document of each saved order, as
 * Markdown, to read the assembly before any model writes. Offline;
 * CLINIC_REPLAY=1. Writes `<order>/replay/doc.md`.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { assemble } from "../../src/lib/clinic-report/report-doc";
import { factFinder, nominate, RULES } from "../../src/lib/clinic-report/rules";
import {
  acceptanceProblems,
  fillFromRules,
} from "../../src/lib/clinic-report/units";
import { unitsDoc } from "../../src/lib/clinic-report/units-doc";
import { FIXTURES, savedOrderIds } from "./load";
import { replayInputs } from "./replay.spec";

const run = process.env.CLINIC_REPLAY === "1" ? describe : describe.skip;

run("rules-only report document (Spec 030 Phase 3)", () => {
  for (const id of savedOrderIds()) {
    it(`assembles ${id.slice(0, 8)}`, () => {
      const { order, facts } = replayInputs(id);
      const noms = nominate({
        facts,
        find: factFinder(facts),
        clinic: order.clinic,
        ownBrand: order.ownBrand,
        area: order.area,
      });
      const units = fillFromRules(
        {
          findings: [],
          priority: null,
          jobs: [],
          not_now: [],
          attachments: [],
        },
        noms,
        new Set(RULES.map((r) => r.id)),
        { klinik: order.ownBrand, area: order.area },
      );
      expect(acceptanceProblems(units)).toEqual([]);
      const docs = unitsDoc({
        clinic: order.clinic,
        area: order.area,
        date: "1 Desember 2026",
        facts,
        units,
      });
      const md = assemble(docs, new Map(), new Map(), false);
      const out = join(FIXTURES, id, "replay");
      mkdirSync(out, { recursive: true });
      writeFileSync(join(out, "doc.md"), md);
      // No slot is left unfilled.
      expect(md).not.toMatch(/\{(F|E)\d/);
    });
  }
});
