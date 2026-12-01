/**
 * Spec 030 Phase 5, AC-06 (authorized 2026-12-01, ceiling USD 4): on the
 * three saved orders, the primary analyst (Claude Opus 5.5) and the backup
 * candidate (Gemini 4 Carbon) each make one call per clinic, both through
 * Cheaper Inference. Each answer, and the rules-only path, becomes a full
 * report the way the report steps build it (missing units filled from the
 * rules that passed AC-01, FlashX restyles); the analyst reports'
 * interpretation sections are checked by Qwen. The reports are written
 * under neutral labels for Yasir's blind read; the key stays in the
 * fixtures. Paid; runs only with CLINIC_COMPARE=1. Stops before any call
 * that could pass USD 3.80 in all.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import {
  ANALYST_SYSTEM,
  analystUser,
  readAnalystAnswer,
} from "../../src/lib/clinic-report/analyst";
import { callBoundUsd } from "../../src/lib/clinic-report/call-table";
import {
  checkSection,
  flaggedUnits,
  splitUnits,
} from "../../src/lib/clinic-report/checker";
import { buildEvidencePack } from "../../src/lib/clinic-report/evidence";
import {
  liveClinicProviders,
  WRITER_MODEL,
} from "../../src/lib/clinic-report/providers";
import {
  assemble,
  cleanWriterText,
  WRITER_SYSTEM,
  writerNumberProblems,
  writerPrompt,
} from "../../src/lib/clinic-report/report-doc";
import { reportTables } from "../../src/lib/clinic-report/report-tables";
import { checkerSources } from "../../src/lib/clinic-report/report-steps";
import { factFinder, nominate, RULES } from "../../src/lib/clinic-report/rules";
import {
  AC01_PASSED,
  acceptanceProblems,
  fillFromRules,
  fromAnalyst,
  packNominations,
  type Units,
} from "../../src/lib/clinic-report/units";
import { unitsDoc } from "../../src/lib/clinic-report/units-doc";
import { FIXTURES, loadSavedOrder, savedOrderIds } from "./load";
import { replayInputs } from "./replay.spec";

const run = process.env.CLINIC_COMPARE === "1" ? describe : describe.skip;
const STOP_USD = 3.8;
const ANALYSTS = [
  { key: "opus", model: "claude-opus-5.5", inPerM: 2.6, outPerM: 13 },
  { key: "carbon", model: "gemini-4-carbon", inPerM: 1.8, outPerM: 9 },
] as const;
const ANALYST_MAX_TOKENS = 12_000;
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

let spent = 0;
const room = (usd: number) => spent + usd <= STOP_USD;

async function analystCall(model: string, user: string) {
  const r = await fetch(
    "https://api.cheaperinference.com/v1/chat/completions",
    {
      method: "POST",
      signal: AbortSignal.timeout(600_000),
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${process.env.CHEAPERINFERENCE_API_KEY}`,
      },
      body: JSON.stringify({
        model,
        max_tokens: ANALYST_MAX_TOKENS,
        reasoning_effort: "medium",
        messages: [
          { role: "system", content: ANALYST_SYSTEM },
          { role: "user", content: user },
        ],
      }),
    },
  );
  const body = (await r.json()) as {
    choices?: Array<{ message?: { content?: string }; finish_reason?: string }>;
    usage?: Record<string, unknown> & { cost?: number };
  };
  return {
    text: body.choices?.[0]?.message?.content ?? "",
    cut: body.choices?.[0]?.finish_reason === "length",
    costUsd: Number(body.usage?.cost ?? 0),
    usage: body.usage,
  };
}

run("analyst comparison (Spec 030 AC-06)", () => {
  const providers = liveClinicProviders({ firecrawlKey: "unused" });
  const ids = savedOrderIds();
  it("writes nine blind reports", async () => {
    const out: Array<Record<string, unknown>> = [];
    // One clinic at a time, so the reservations in flight stay small.
    for (const id of ids)
      await (async () => {
        const { order, facts } = replayInputs(id);
        const o = loadSavedOrder(id);
        const nominations = nominate({
          facts,
          find: factFinder(facts),
          clinic: order.clinic,
          ownBrand: order.ownBrand,
          area: order.area,
        });
        const about = (rule: string) =>
          RULES.find((r) => r.id === rule)?.about ?? "";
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
        const tables = reportTables({
          clinic: o.clinic,
          ownBrand: o.ownBrand,
          facts: o.facts,
          questions: o.questions,
          searchVolume: o.searchVolume,
          profiles: o.profiles,
        });
        const tableMap = new Map(tables.map((t) => [t.id, t]));
        const empty: Units = {
          findings: [],
          priority: null,
          jobs: [],
          not_now: [],
          attachments: [],
        };
        const paths: Array<{ path: string; units: Units; note: unknown }> = [
          {
            path: "rules",
            units: fillFromRules(empty, nominations, AC01_PASSED, base),
            note: null,
          },
        ];
        await Promise.all(
          ANALYSTS.map(async (a) => {
            const user = analystUser(pack);
            const bound =
              (Math.ceil((ANALYST_SYSTEM.length + user.length) / 2) * a.inPerM +
                ANALYST_MAX_TOKENS * a.outPerM) /
              1_000_000;
            if (!room(bound)) {
              paths.push({
                path: a.key,
                units: empty,
                note: "skipped: ceiling",
              });
              return;
            }
            spent += bound;
            const started = Date.now();
            const r = await analystCall(a.model, user).catch((e) => ({
              text: "",
              cut: true,
              costUsd: 0,
              usage: { error: String(e) },
            }));
            spent += r.costUsd - bound;
            const read = readAnalystAnswer(r.text, {
              facts,
              excerpts: pack.excerpts,
            });
            const units = fillFromRules(
              fromAnalyst(read.answer, r.cut),
              nominations,
              AC01_PASSED,
              base,
            );
            paths.push({
              path: a.key,
              units,
              note: {
                seconds: Math.round((Date.now() - started) / 1000),
                usd: r.costUsd,
                cut: r.cut,
                usage: r.usage,
                rejected: read.rejected,
                raw: r.text,
              },
            });
          }),
        );
        for (const p of paths) {
          const docs = unitsDoc({
            clinic: o.clinic,
            area: o.area,
            date: "29 November 2026",
            facts,
            units: p.units,
          });
          const texts = new Map<string, string>();
          await Promise.all(
            docs.map(async (d) => {
              if (!d.restyle) return;
              const t = d.tables
                .map((x) => tableMap.get(x))
                .filter((x): x is NonNullable<typeof x> => !!x);
              const userText = writerPrompt(
                d,
                "(semua fakta sudah ada di teks sumber)",
                t,
              );
              const bound = callBoundUsd({
                model: WRITER_MODEL,
                inputChars: WRITER_SYSTEM.length + userText.length,
                maxTokens: 6_000,
              });
              if (!room(bound)) return;
              spent += bound;
              try {
                const w = await providers.chat({
                  model: WRITER_MODEL,
                  system: WRITER_SYSTEM,
                  user: userText,
                  maxTokens: 6_000,
                  stage: "report",
                  purpose: "write",
                });
                spent += w.costUsd - bound;
                const text = cleanWriterText(w.text, d.heading);
                if (
                  text &&
                  !writerNumberProblems(text, [
                    d.plain,
                    ...t.map((x) => x.markdown),
                  ]).length
                )
                  texts.set(d.key, text);
              } catch {
                spent -= bound;
              }
            }),
          );
          const checkDoc = assemble(docs, texts, tableMap, true);
          const flags: unknown[] = [];
          if (p.path !== "rules") {
            const sections = splitUnits(checkDoc);
            await Promise.all(
              docs.map(async (d, index) => {
                if (FACT_SECTIONS.has(d.key)) return;
                const src = checkerSources(
                  facts,
                  o.ownBrand,
                  d,
                  texts.get(d.key) ?? d.plain,
                  tableMap,
                );
                const bound =
                  2 *
                  callBoundUsd({
                    model: "qwen4-max",
                    inputChars: 20_000,
                    maxTokens: 8_000,
                  });
                if (!room(bound)) return;
                spent += bound;
                const c = await checkSection(providers, {
                  sections,
                  index,
                  ...src,
                  stage: "report",
                  maxTokens: 8_000,
                });
                spent += c.costUsd - bound;
                for (const [unit, f] of flaggedUnits([c]))
                  flags.push({
                    section: d.key,
                    unit,
                    text: sections[index].units.find((u) => u.id === unit)
                      ?.text,
                    both: new Set(f.map((x) => x.run)).size >= 2,
                    fatal: f.some((x) => x.level === "fatal"),
                    reasons: f.map((x) => x.reason),
                  });
              }),
            );
          }
          out.push({
            id,
            clinic: o.clinic,
            path: p.path,
            routes: [...p.units.findings, ...p.units.jobs].map((u) => u.route),
            acceptance: acceptanceProblems(p.units),
            markdown: assemble(docs, texts, tableMap, false),
            flags,
            note: p.note,
          });
        }
      })();
    // Neutral labels, shuffled per clinic; the key stays here.
    const blind = ids.map((id) => {
      const rows = out.filter((r) => r.id === id);
      const order = [...rows].sort(() => Math.random() - 0.5);
      return {
        clinic: rows[0]?.clinic,
        versions: order.map((r, i) => ({
          label: `Versi ${"ABC"[i]}`,
          path: r.path,
        })),
      };
    });
    mkdirSync(FIXTURES, { recursive: true });
    writeFileSync(
      join(FIXTURES, "compare.json"),
      JSON.stringify({ spent, reports: out, blind }, null, 1),
    );
    console.log(`spent USD ${spent.toFixed(4)}`);
    expect(out.length).toBeGreaterThan(0);
  }, 3_000_000);
});
