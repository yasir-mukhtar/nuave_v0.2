/**
 * Spec 030 replay: builds the fact catalog and the analyst's evidence pack
 * for every saved order in `.clinic-fixtures/`, checks them, and writes them
 * next to the fixtures. No provider is called.
 *
 *   CLINIC_REPLAY=1 npx vitest run --config vitest.live-provider.config.ts \
 *     scripts/clinic-replay/replay.spec.ts
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { indonesianDate } from "../../src/lib/clinic-report/report-steps";
import { buildEvidencePack } from "../../src/lib/clinic-report/evidence";
import { buildFactCatalog } from "../../src/lib/clinic-report/facts";
import { checkSlots } from "../../src/lib/clinic-report/slots";
import { FIXTURES, loadSavedOrder, savedOrderIds } from "./load";

const run = process.env.CLINIC_REPLAY === "1" ? describe : describe.skip;

export function replayInputs(id: string) {
  const o = loadSavedOrder(id);
  const facts = buildFactCatalog({
    clinic: o.clinic,
    ownBrand: o.ownBrand,
    area: o.area,
    date: indonesianDate(new Date(o.startedAt)),
    questions: o.questions,
    facts: o.facts,
    site: o.site,
    profiles: o.profiles,
    searchVolume: o.searchVolume,
    logos: o.logos,
    pageUrls: o.pages.map((p) => p.url),
  });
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
  });
  return { order: o, facts, pack };
}

run("replay of the saved clinic orders (Spec 030 Phase 1)", () => {
  for (const id of savedOrderIds()) {
    it(`builds the facts and the pack for ${id.slice(0, 8)}`, () => {
      const { order, facts, pack } = replayInputs(id);
      const out = join(FIXTURES, id, "replay");
      mkdirSync(out, { recursive: true });
      writeFileSync(
        join(out, "facts.md"),
        facts.map((f) => `- ${f.id} [${f.source}] ${f.text}`).join("\n") + "\n",
      );
      writeFileSync(join(out, "pack.json"), JSON.stringify(pack, null, 1));
      console.log(
        `${order.clinic}: ${facts.length} facts, ${pack.excerpts.length} excerpts, ${pack.chars} chars (~${Math.round(pack.chars / 3.5)} tokens)`,
      );
      // Every fact sentence is rendered by code; ids are unique.
      expect(new Set(facts.map((f) => f.id)).size).toBe(facts.length);
      // A slot text using facts and quotes passes; a bare digit does not.
      const factMap = new Map(facts.map((f) => [f.id, f]));
      const excerptMap = new Map(pack.excerpts.map((e) => [e.id, e]));
      expect(
        checkSlots(`ChatGPT menyebut ${order.ownBrand} di {F03}.`, {
          facts: factMap,
          excerpts: excerptMap,
        }).ok,
      ).toBe(true);
      expect(
        checkSlots("ChatGPT menyebut Anda di 26 jawaban.", {
          facts: factMap,
          excerpts: excerptMap,
        }).ok,
      ).toBe(false);
      // The pack stays compact (R-04: target 15,000 to 25,000 tokens).
      expect(pack.chars).toBeLessThan(110_000);
    });
  }
});
