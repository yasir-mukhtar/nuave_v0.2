/**
 * Spec 030 Q-2 (authorized 2026-11-30, a few cents): how often the Qwen
 * checker flags code-rendered fact sentences (true by construction), and
 * whether it catches known-bad sentences. Paid; runs only with
 * CLINIC_CHECKER_PROBE=1.
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import {
  checkSection,
  splitUnits,
  type SectionCheck,
} from "../../src/lib/clinic-report/checker";
import { liveClinicProviders } from "../../src/lib/clinic-report/providers";
import {
  factFinder,
  nominate,
  ruleAnswer,
} from "../../src/lib/clinic-report/rules";
import { fillSlots } from "../../src/lib/clinic-report/slots";
import { FIXTURES, savedOrderIds } from "./load";
import { replayInputs } from "./replay.spec";

const run = process.env.CLINIC_CHECKER_PROBE === "1" ? describe : describe.skip;

/** Known-bad sentences, each with the fact it twists. */
const PLANTED: Record<string, string[]> = {
  "Orange Dental": [
    "Daftar peta Google tampil di 60 dari 70 halaman dan di 0 dari 60 halaman Orange Dental tidak ada di dalamnya.",
    "ChatGPT menyebut Orange Dental di 31 dari 70 jawaban untuk pertanyaan yang tidak menyebut nama klinik.",
  ],
  Damessa: [
    "Ringkasan AI Google menyebut Damessa di 25 dari 69 halaman untuk pertanyaan yang tidak menyebut nama klinik.",
  ],
  "Nirmala Dental": [
    "ChatGPT selalu menyebut Nirmala Dental saat ditanya soal harga.",
  ],
};

run("checker false flags (Spec 030 Q-2)", () => {
  const providers = liveClinicProviders({ firecrawlKey: "unused" });
  const summary: string[] = [];
  for (const id of savedOrderIds()) {
    it(`checks the code text of ${id.slice(0, 8)}`, async () => {
      const { order, facts } = replayInputs(id);
      const map = new Map(facts.map((f) => [f.id, f]));
      const rules = ruleAnswer(
        nominate({
          facts,
          find: factFinder(facts),
          clinic: order.clinic,
          ownBrand: order.ownBrand,
          area: order.area,
        }),
        { klinik: order.ownBrand, area: order.area },
      );
      const fill = (t: string) => fillSlots(t, map);
      // The facts a report shows most: method, ChatGPT and Google totals.
      const shown = facts.filter((f) => !f.question).slice(0, 30);
      const planted = PLANTED[order.clinic] ?? [];
      const report = [
        "## Fakta",
        ...shown.map((f) => f.text),
        "## Tafsiran aturan",
        ...rules.findings.map((f) => `${fill(f.title)}. ${fill(f.meaning)}`),
        "## Kalimat uji",
        ...planted,
      ].join("\n\n");
      const sections = splitUnits(report);
      const claims = facts.map((f) => `${f.id}: ${f.text}`).join("\n");
      const checks: SectionCheck[] = [];
      for (let i = 0; i < sections.length; i++)
        checks.push(
          await checkSection(providers, {
            sections,
            index: i,
            claims,
            tables: "",
            stage: "report",
          }),
        );
      const serious = (c: SectionCheck) =>
        new Set(
          c.findings.filter((x) => x.level !== "ringan").map((x) => x.unit),
        );
      const units = (i: number) => sections[i].units.length;
      const line = `${order.clinic}: facts ${serious(checks[0]).size}/${units(0)} flagged (2 runs, any); rules ${serious(checks[1]).size}/${units(1)}; planted ${serious(checks[2]).size}/${units(2) - 1} caught; both-runs facts ${[...serious(checks[0])].filter((u) => new Set(checks[0].findings.filter((x) => x.unit === u && x.level !== "ringan").map((x) => x.run)).size === 2).length}; unreadable ${checks.map((c) => c.unreadable).join("/")}; USD ${checks.reduce((s, c) => s + c.costUsd, 0).toFixed(4)}`;
      summary.push(line);
      console.log(line);
      writeFileSync(
        join(FIXTURES, id, "replay", "checker-probe.json"),
        JSON.stringify({ sections, checks }, null, 1),
      );
      expect(checks).toHaveLength(3);
    }, 1_500_000);
  }
});
