import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import {
  checkSection,
  CHECKER_EXTRA_RULES,
  CHECKER_RULES,
  flaggedUnits,
  splitUnits,
} from "./checker";
import type { ClinicProviders } from "./providers";

const SET = join(
  process.cwd(),
  "experiments/report-format-baru/uji-pemeriksa-model",
);
const read = (p: string) => readFileSync(join(SET, p), "utf8");

// The checker that caught 28 of 28 and 24 of 24 planted errors split the two
// trap reports into these sections and units; the port must split them the
// same way, so the test's answer key still points at the right units.
describe("splitUnits matches the tested checker", () => {
  it.each([
    ["laporan-jebakan.md", "kunci.json", "hasil2/kep-decision-1.1-1.json"],
    [
      "set-lentera/laporan-jebakan.md",
      "set-lentera/kunci.json",
      "hasil3/qwen-gabung-1.json",
    ],
  ])("%s", (report, key, saved) => {
    const sections = splitUnits(read(report));
    const before = JSON.parse(read(saved)) as {
      hasil: Array<{
        bagian: string;
        unit: Array<{ id: string; teks: string }>;
      }>;
    };
    expect(sections.map((s) => s.title)).toEqual(
      before.hasil.map((h) => h.bagian),
    );
    expect(sections.flatMap((s) => s.units.map((u) => [u.id, u.text]))).toEqual(
      before.hasil.flatMap((h) => h.unit.map((u) => [u.id, u.teks])),
    );
    const units = sections.flatMap((s) => s.units);
    for (const k of JSON.parse(read(key)) as Array<{ kutipan: string }>)
      expect(units.some((u) => u.text.includes(k.kutipan))).toBe(true);
  });

  it("keeps the rule texts of the test unchanged", () => {
    expect(CHECKER_RULES).toBe(read("aturan.txt"));
    expect(CHECKER_EXTRA_RULES).toBe(read("aturan-gabung.txt"));
  });
});

describe("checkSection", () => {
  it("runs twice, merges findings, ignores units that are not in the section", async () => {
    const answers = [
      '{"temuan":[{"unit":"U2","tingkat":"serius","kutipan":"x","alasan":"batas hilang"}]}',
      '```json\n{"temuan":[{"unit":"U2","tingkat":"fatal","kutipan":"x","alasan":"angka"},{"unit":"U99","tingkat":"fatal"}]}\n```',
    ];
    let i = 0;
    const providers = {
      chat: async () => ({ text: answers[i++], costUsd: 0.1 }),
    } as unknown as ClinicProviders;
    const sections = splitUnits("## Judul\n\nSatu.\n\nDua.");
    const check = await checkSection(providers, {
      sections,
      index: 0,
      claims: "",
      tables: "",
      stage: "report",
    });
    expect(check.findings.map((f) => [f.unit, f.level, f.run])).toEqual([
      ["U2", "serius", 1],
      ["U2", "fatal", 2],
    ]);
    expect(check.costUsd).toBeCloseTo(0.2);
    expect([...flaggedUnits([check]).keys()]).toEqual(["U2"]);
  });
});
