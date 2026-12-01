import { describe, expect, it } from "vitest";

import type { AnalystAnswer } from "./analyst";
import type { Nomination } from "./rules";
import { RULES } from "./rules";
import {
  AC01_PASSED,
  acceptanceProblems,
  fill,
  fillFromRules,
  fromAnalyst,
  missing,
} from "./units";

const nom = (rule: string, jobKey: string, weight: number): Nomination => ({
  rule,
  version: 3,
  weight,
  direction: "celah",
  strength: "PASTI",
  title: `Judul ${rule}`,
  meaning: `Arti ${rule} {f}.`,
  why: `Alasan ${rule}.`,
  slots: { f: `F0${weight % 9}` },
  names: {},
  jobs: [
    {
      key: jobKey,
      title: `Tugas ${jobKey}`,
      what: "Kerjakan.",
      where: "Website Anda.",
      done_when: "Sudah.",
    },
  ],
});
const noms = [nom("a", "ja", 70), nom("b", "jb", 60), nom("c", "jc", 50)];
const base = { klinik: "Klinik A", area: "Depok" };

const analyst: AnalystAnswer = {
  findings: [
    {
      id: "N1",
      title: "Temuan analis",
      rank: 1,
      strength: "PENILAIAN",
      evidence: ["F01"],
      meaning: "Menurut penilaian kami, ini penting.",
      limits: [],
      contrary: [],
    },
  ],
  priority: { finding: "N1", why: "Paling banyak pencarian.", evidence: [] },
  jobs: [
    {
      title: "Tugas analis",
      what: "Kerjakan ini.",
      where: "Profil bisnis.",
      done_when: "Sudah sama.",
      findings: ["N1"],
      evidence: ["F01"],
    },
  ],
  not_now: [],
  attachments: [],
};

describe("units after the analyst (Spec 030 R-09, R-10, R-11a)", () => {
  it("keeps the analyst's units and says what is missing", () => {
    const u = fromAnalyst(analyst, true);
    expect(u.findings[0].route).toBe("salvaged");
    expect(missing(u)).toEqual({ findings: false, priority: false, jobs: 2 });
  });
  it("fills the missing jobs from rules that passed the gate only", () => {
    const u = fillFromRules(
      fromAnalyst(analyst, false),
      noms,
      new Set(["b"]),
      base,
    );
    // Rule a's job rests on N1, which already has the analyst's job; rule c
    // has not passed the gate.
    expect(u.jobs.map((j) => [j.title, j.route, j.rule])).toEqual([
      ["Tugas analis", "analyst", undefined],
      ["Tugas jb", "rule", "b"],
    ]);
    expect(u.findings.map((f) => [f.id, f.route])).toEqual([
      ["N1", "analyst"],
      ["N2", "rule"],
    ]);
    expect(acceptanceProblems(u)).toEqual(["2 jobs, not 3"]);
  });
  it("builds a whole answer from the rules when the analyst gave nothing", () => {
    const empty = fromAnalyst(
      { findings: [], priority: null, jobs: [], not_now: [], attachments: [] },
      true,
    );
    const u = fillFromRules(empty, noms, new Set(["a", "b", "c"]), base);
    expect(u.priority?.finding).toBe("N1");
    expect(u.jobs).toHaveLength(3);
    expect(acceptanceProblems(u)).toEqual([]);
  });
  it("adds no duplicate job and no priority without its finding", () => {
    const u = fill(
      fromAnalyst(analyst, false),
      {
        ...analyst,
        priority: { finding: "T9", why: "x", evidence: [] },
        jobs: [{ ...analyst.jobs[0], title: "tugas ANALIS" }],
      },
      "reask",
    );
    expect(u.jobs).toHaveLength(1);
    expect(u.priority?.route).toBe("analyst");
  });
  it("finds a judgement without its marker", () => {
    const u = fromAnalyst(analyst, false);
    u.findings[0].meaning = "Ini penting.";
    expect(acceptanceProblems(u)).toContain(
      "finding N1 is a judgement without its marker",
    );
  });
  it("passes only rules that exist (AC-01 list)", () => {
    const ids = new Set(RULES.map((r) => r.id));
    for (const id of AC01_PASSED) expect(ids.has(id)).toBe(true);
  });
});
