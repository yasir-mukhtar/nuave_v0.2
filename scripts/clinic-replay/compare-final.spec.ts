/**
 * Spec 030 Phase 5, AC-06, second half (within the USD 4 ceiling
 * authorized 2026-12-01): the reports written by `compare.spec.ts` go
 * through the rest of the report steps. Their interpretation sections are
 * checked with the checker input as it now is (cited facts and quoted
 * excerpts included), one fix round runs as in `report-steps.ts` (writer
 * text that drew a flag goes back to plain text; a materially flagged unit
 * is replaced by its rule version or dropped, or the report would stop),
 * and the changed sections are checked once more. The result is what a
 * clinic would receive, or the reason the order would stop. Paid; runs
 * only with CLINIC_COMPARE_FINAL=1; stops before USD 3.80 in all
 * (including the first half's spending).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { readAnalystAnswer } from "../../src/lib/clinic-report/analyst";
import { callBoundUsd } from "../../src/lib/clinic-report/call-table";
import {
  checkSection,
  flaggedUnits,
  splitUnits,
  type Finding,
} from "../../src/lib/clinic-report/checker";
import { buildEvidencePack } from "../../src/lib/clinic-report/evidence";
import { liveClinicProviders } from "../../src/lib/clinic-report/providers";
import { assemble } from "../../src/lib/clinic-report/report-doc";
import {
  applyTarget,
  checkerSources,
  targetsOf,
} from "../../src/lib/clinic-report/report-steps";
import { reportTables } from "../../src/lib/clinic-report/report-tables";
import { factFinder, nominate, RULES } from "../../src/lib/clinic-report/rules";
import { fillSlots } from "../../src/lib/clinic-report/slots";
import {
  AC01_PASSED,
  acceptanceProblems,
  fillFromRules,
  fromAnalyst,
  packNominations,
  type Units,
} from "../../src/lib/clinic-report/units";
import { unitsDoc } from "../../src/lib/clinic-report/units-doc";
import { FIXTURES, loadSavedOrder } from "./load";
import { replayInputs } from "./replay.spec";

const run = process.env.CLINIC_COMPARE_FINAL === "1" ? describe : describe.skip;
const STOP_USD = 3.8;
const FACT_SECTIONS = new Set([
  "pembuka",
  "klinik",
  "contoh",
  "chatgpt",
  "google",
  "pencarian",
  "pesaing",
  "bernama",
  "batas",
]);

type Report = {
  id: string;
  clinic: string;
  path: string;
  markdown: string;
  note: { raw?: string; cut?: boolean } | null;
};

run("analyst comparison, final reports (Spec 030 AC-06)", () => {
  const providers = liveClinicProviders({ firecrawlKey: "unused" });
  it("checks, fixes and rechecks each report", async () => {
    const first = JSON.parse(
      readFileSync(join(FIXTURES, "compare.json"), "utf8"),
    ) as { spent: number; reports: Report[]; blind: unknown };
    let spent = first.spent;
    const room = (usd: number) => spent + usd <= STOP_USD;
    // Analyst reports first, then the rules-only ones.
    const todo = [
      ...first.reports.filter((r) => r.path !== "rules" && r.note?.raw),
      ...first.reports.filter((r) => r.path === "rules"),
    ];
    const results: Array<Record<string, unknown>> = [];
    for (const r of todo) {
      const { order, facts } = replayInputs(r.id);
      const o = loadSavedOrder(r.id);
      const nominations = nominate({
        facts,
        find: factFinder(facts),
        clinic: order.clinic,
        ownBrand: order.ownBrand,
        area: order.area,
      });
      const about = (rule: string) =>
        RULES.find((x) => x.id === rule)?.about ?? "";
      const pack = buildEvidencePack({
        clinic: o.clinic,
        ownPattern: o.ownPattern,
        area: o.area,
        questions: o.questions,
        facts,
        site: o.site,
        pages: o.pages,
        ownProfile: o.ownProfile,
        chatgpt: o.chatgpt,
        google: o.google,
        nominations: packNominations(nominations, about),
      });
      const base = { klinik: order.ownBrand, area: order.area };
      const empty: Units = {
        findings: [],
        priority: null,
        jobs: [],
        not_now: [],
        attachments: [],
      };
      const rules = fillFromRules(empty, nominations, AC01_PASSED, base);
      const units =
        r.path === "rules"
          ? rules
          : fillFromRules(
              fromAnalyst(
                readAnalystAnswer(r.note!.raw!, {
                  facts,
                  excerpts: pack.excerpts,
                }).answer,
                !!r.note!.cut,
              ),
              nominations,
              AC01_PASSED,
              base,
            );
      const tables = reportTables({
        clinic: o.clinic,
        ownBrand: o.ownBrand,
        facts: o.facts,
        questions: o.questions,
        searchVolume: o.searchVolume,
        profiles: o.profiles,
      });
      const tableMap = new Map(tables.map((t) => [t.id, t]));
      const docFor = (u: Units) =>
        unitsDoc({
          clinic: o.clinic,
          area: o.area,
          date: "29 November 2026",
          facts,
          units: u,
        });
      const docs = docFor(units);
      // The written text of each section, read back from the first half.
      const blocks = r.markdown.split(/\n\n(?=## )/);
      const texts = new Map<string, string>();
      docs.forEach((d, i) => {
        if (FACT_SECTIONS.has(d.key) || !blocks[i]) return;
        texts.set(d.key, blocks[i].replace(/^## [^\n]*\n\n/, ""));
      });
      const check = async (
        list: typeof docs,
        textOf: (key: string) => string,
        keys: string[],
      ) => {
        const doc = assemble(
          list,
          new Map(list.map((d) => [d.key, textOf(d.key) ?? d.plain])),
          tableMap,
          true,
        );
        const sections = splitUnits(doc);
        const flags: Array<{
          key: string;
          text: string;
          findings: Finding[];
          material: boolean;
        }> = [];
        const unread: string[] = [];
        await Promise.all(
          list.map(async (d, index) => {
            if (!keys.includes(d.key)) return;
            const bound =
              2 *
              callBoundUsd({
                model: "qwen4-max",
                inputChars: 20_000,
                maxTokens: 8_000,
              });
            if (!room(bound)) {
              unread.push(`${d.key} (ceiling)`);
              return;
            }
            spent += bound;
            const c = await checkSection(providers, {
              sections,
              index,
              ...checkerSources(
                facts,
                o.ownBrand,
                d,
                textOf(d.key) ?? d.plain,
                tableMap,
                pack.excerpts,
              ),
              stage: "report",
              maxTokens: 8_000,
            });
            spent += c.costUsd - bound;
            if (c.unreadable >= 2) unread.push(d.key);
            for (const [unit, f] of flaggedUnits([c]))
              flags.push({
                key: d.key,
                text:
                  sections[index].units.find((u) => u.id === unit)?.text ?? "",
                findings: f,
                material:
                  f.some((x) => x.level === "fatal") ||
                  new Set(f.map((x) => x.run)).size >= 2,
              });
          }),
        );
        return { flags, unread };
      };
      const interp = docs
        .filter((d) => !FACT_SECTIONS.has(d.key))
        .map((d) => d.key);
      const plainOf = new Map(docs.map((d) => [d.key, d.plain]));
      const first1 = await check(
        docs,
        (k) => texts.get(k) ?? plainOf.get(k)!,
        interp,
      );
      // The fix round.
      const map = new Map(facts.map((f) => [f.id, f]));
      const filled = (t: string) => fillSlots(t, map);
      let next = units;
      const blocked: string[] = [];
      const recheck = new Set<string>();
      const finalTexts = new Map(texts);
      for (const key of first1.unread) {
        finalTexts.delete(key);
        recheck.add(key);
      }
      for (const f of first1.flags) {
        if (
          finalTexts.has(f.key) &&
          finalTexts.get(f.key) !== plainOf.get(f.key)
        ) {
          finalTexts.delete(f.key);
          recheck.add(f.key);
          continue;
        }
        if (!f.material) continue;
        recheck.add(f.key);
        const targets = targetsOf(units, f.key, f.text, filled);
        if (!targets.length) blocked.push(`${f.key}: ${f.text.slice(0, 140)}`);
        for (const t of targets) {
          const n = applyTarget(next, t, rules);
          if (n) next = n;
          else blocked.push(`${f.key}: ${f.text.slice(0, 140)}`);
        }
      }
      blocked.push(...acceptanceProblems(next).map((p) => `acceptance: ${p}`));
      const finalDocs = docFor(next);
      const textOf = (k: string) =>
        finalTexts.get(k) ?? finalDocs.find((d) => d.key === k)?.plain ?? "";
      const changed = finalDocs
        .filter(
          (d) =>
            !FACT_SECTIONS.has(d.key) &&
            (recheck.has(d.key) || plainOf.get(d.key) !== d.plain),
        )
        .map((d) => d.key);
      for (const d of finalDocs)
        if (plainOf.get(d.key) !== d.plain) finalTexts.delete(d.key);
      const second = changed.length
        ? await check(finalDocs, textOf, changed)
        : { flags: [], unread: [] };
      for (const k of second.unread) blocked.push(`${k}: unreadable`);
      for (const f of second.flags)
        if (f.material)
          blocked.push(`${f.key} (recheck): ${f.text.slice(0, 140)}`);
      results.push({
        id: r.id,
        clinic: r.clinic,
        path: r.path,
        firstFlags: first1.flags.map((f) => ({
          key: f.key,
          material: f.material,
          text: f.text.slice(0, 200),
          reason: f.findings[0]?.reason?.slice(0, 300),
        })),
        recheckFlags: second.flags.map((f) => ({
          key: f.key,
          material: f.material,
          text: f.text.slice(0, 200),
          reason: f.findings[0]?.reason?.slice(0, 300),
        })),
        blocked,
        routes: [...next.findings, ...next.jobs].map((u) => u.route),
        markdown: assemble(
          finalDocs,
          new Map(finalDocs.map((d) => [d.key, textOf(d.key)])),
          tableMap,
          false,
        ),
      });
      console.log(
        `${r.clinic} ${r.path}: first ${first1.flags.filter((f) => f.material).length} material, blocked ${blocked.length}, spent ${spent.toFixed(3)}`,
      );
    }
    writeFileSync(
      join(FIXTURES, "compare-final.json"),
      JSON.stringify({ spent, results, blind: first.blind }, null, 1),
    );
    expect(results.length).toBeGreaterThan(0);
  }, 3_000_000);
});
