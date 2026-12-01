/**
 * Spec 030: turns each saved probe answer into filled, readable text (JSON)
 * for a review page. Offline; runs only with CLINIC_REPLAY=1.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "vitest";

import type {
  AnalystAnswer,
  Rejected,
} from "../../src/lib/clinic-report/analyst";
import { fillSlots } from "../../src/lib/clinic-report/slots";
import { FIXTURES, savedOrderIds } from "./load";
import { replayInputs } from "./replay.spec";

const run = process.env.CLINIC_REPLAY === "1" ? describe : describe.skip;

run("probe view", () => {
  it("writes the filled probe answers", () => {
    const out: unknown[] = [];
    for (const id of savedOrderIds()) {
      const file = join(FIXTURES, id, "replay", "probe.json");
      if (!existsSync(file)) continue;
      const { order, facts } = replayInputs(id);
      const probe = JSON.parse(readFileSync(file, "utf8")) as {
        usage: {
          cost: number;
          prompt_tokens: number;
          completion_tokens_details?: { reasoning_tokens?: number };
        };
        read: { answer: AnalystAnswer; rejected: Rejected[] };
      };
      const map = new Map(facts.map((f) => [f.id, f]));
      const fill = (t: string) => fillSlots(t, map);
      const a = probe.read.answer;
      out.push({
        clinic: order.clinic,
        cost: probe.usage.cost,
        input: probe.usage.prompt_tokens,
        reasoning:
          probe.usage.completion_tokens_details?.reasoning_tokens ?? null,
        findings: a.findings.map((f) => ({
          rank: f.rank,
          id: f.id,
          title: fill(f.title),
          strength: f.strength,
          meaning: fill(f.meaning),
          limits: f.limits.map(fill),
          evidence: f.evidence,
        })),
        priority: a.priority
          ? { finding: a.priority.finding, why: fill(a.priority.why) }
          : null,
        jobs: a.jobs.map((j) => ({
          title: fill(j.title),
          what: fill(j.what),
          where: fill(j.where),
          done: fill(j.done_when),
          findings: j.findings,
        })),
        notNow: a.not_now.map((n) => fill(n.text)),
        attachments: a.attachments.map((x) => ({
          title: fill(x.title),
          text: fill(x.text),
        })),
        rejected: probe.read.rejected,
      });
    }
    writeFileSync(
      process.env.PROBE_VIEW_OUT ?? join(FIXTURES, "probe-view.json"),
      JSON.stringify(out, null, 1),
    );
  });
});
