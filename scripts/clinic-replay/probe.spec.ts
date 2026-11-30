/**
 * Spec 030 Phase 1b (authorized 2026-11-30, ceiling USD 1.50): one compact
 * analyst call per saved clinic order, to test complete JSON and bounded
 * thinking before the ladder is built. Paid; runs only with CLINIC_PROBE=1.
 *
 *   CLINIC_PROBE=1 npx vitest run --config vitest.live-provider.config.ts \
 *     scripts/clinic-replay/probe.spec.ts
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import {
  ANALYST_SYSTEM,
  analystUser,
  readAnalystAnswer,
} from "../../src/lib/clinic-report/analyst";
import { fillSlots } from "../../src/lib/clinic-report/slots";
import { FIXTURES, savedOrderIds } from "./load";
import { replayInputs } from "./replay.spec";

const run = process.env.CLINIC_PROBE === "1" ? describe : describe.skip;
const CEILING_USD = 1.5;
const MODEL = process.env.CLINIC_PROBE_MODEL ?? "claude-opus-5.5";
const MAX_TOKENS = Number(process.env.CLINIC_PROBE_MAX_TOKENS ?? 12_000);
const EFFORT = process.env.CLINIC_PROBE_EFFORT ?? "medium";
// Worst case of one call at Opus list prices: 30k input + every output token.
const CALL_BOUND_USD = (30_000 * 4 + MAX_TOKENS * 20) / 1_000_000;

let spent = 0;

run("analyst probe (Spec 030 Phase 1b)", () => {
  for (const id of savedOrderIds()) {
    it(`one compact analyst call for ${id.slice(0, 8)}`, async () => {
      if (spent + CALL_BOUND_USD > CEILING_USD) {
        console.log(`skipped ${id}: the ceiling would be passed`);
        return;
      }
      const { order, facts, pack } = replayInputs(id);
      const started = Date.now();
      const response = await fetch(
        "https://api.cheaperinference.com/v1/chat/completions",
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: `Bearer ${process.env.CHEAPERINFERENCE_API_KEY}`,
          },
          body: JSON.stringify({
            model: MODEL,
            max_tokens: MAX_TOKENS,
            reasoning_effort: EFFORT,
            messages: [
              { role: "system", content: ANALYST_SYSTEM },
              { role: "user", content: analystUser(pack) },
            ],
          }),
        },
      );
      const body = (await response.json()) as {
        choices?: Array<{
          message?: { content?: string };
          finish_reason?: string;
        }>;
        usage?: Record<string, unknown> & { cost?: number };
      };
      const cost = Number(body.usage?.cost ?? CALL_BOUND_USD);
      spent += cost;
      const text = body.choices?.[0]?.message?.content ?? "";
      const read = readAnalystAnswer(text, {
        facts,
        excerpts: pack.excerpts,
      });
      const factMap = new Map(facts.map((f) => [f.id, f]));
      const fill = (t: string) => fillSlots(t, factMap);
      const a = read.answer;
      const md = [
        `# ${order.clinic}`,
        "",
        `Model ${MODEL}, effort ${EFFORT}, max ${MAX_TOKENS}; stop ${body.choices?.[0]?.finish_reason}; ${Math.round((Date.now() - started) / 1000)} s; USD ${cost.toFixed(4)}; usage ${JSON.stringify(body.usage)}`,
        "",
        `Kept: ${a.findings.length} findings, priority ${a.priority ? "yes" : "no"}, ${a.jobs.length} jobs, ${a.not_now.length} not-now, ${a.attachments.length} attachments. Rejected: ${read.rejected.length}.`,
        "",
        "## Temuan",
        ...a.findings.map(
          (f) =>
            `### ${f.rank}. ${fill(f.title)} (${f.strength})\n${fill(f.meaning)}\n\n_Bukti: ${f.evidence.join(", ")}${f.limits.length ? `; batas: ${f.limits.map(fill).join(" / ")}` : ""}_`,
        ),
        "",
        "## Prioritas",
        a.priority
          ? `${a.priority.finding}: ${fill(a.priority.why)}`
          : "(tidak ada)",
        "",
        "## Tiga tugas",
        ...a.jobs.map(
          (j, i) =>
            `${i + 1}. **${fill(j.title)}**. ${fill(j.what)} Di mana: ${fill(j.where)} Selesai bila: ${fill(j.done_when)} (temuan ${j.findings.join(", ")})`,
        ),
        "",
        "## Yang sebaiknya tidak dikerjakan dulu",
        ...a.not_now.map((n) => `- ${fill(n.text)}`),
        "",
        "## Lampiran",
        ...a.attachments.map((x) => `### ${fill(x.title)}\n${fill(x.text)}`),
        "",
        "## Ditolak oleh pemeriksaan kode",
        ...read.rejected.map((r) => `- ${r.unit}: ${r.problems.join("; ")}`),
      ].join("\n");
      const out = join(FIXTURES, id, "replay");
      mkdirSync(out, { recursive: true });
      writeFileSync(join(out, "probe.md"), md + "\n");
      writeFileSync(
        join(out, "probe.json"),
        JSON.stringify({ usage: body.usage, text, read }, null, 1),
      );
      console.log(
        `${order.clinic}: USD ${cost.toFixed(4)} (total ${spent.toFixed(4)}), stop ${body.choices?.[0]?.finish_reason}, kept ${a.findings.length}/${a.jobs.length} jobs, rejected ${read.rejected.length}`,
      );
      expect(response.ok).toBe(true);
    }, 300_000);
  }
});
