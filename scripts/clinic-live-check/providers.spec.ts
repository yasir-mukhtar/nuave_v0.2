/**
 * Spec 029: one small live check of every outside call the clinic pipeline
 * makes, on nirmaladental.com (Depok), outside any order (no ledger: the
 * audit mode is not live here). Founder's go-ahead 2026-11-28. Results go to
 * `.local-evidence/clinic-live-check/providers.json`.
 *
 *   CLINIC_LIVE=1 npx vitest run --config vitest.live-provider.config.ts \
 *     scripts/clinic-live-check/providers.spec.ts
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { clinicArea } from "@/lib/clinic-report/areas";
import { brandPrompt, parseBrandAnswer } from "@/lib/clinic-report/brands";
import {
  chatgptRows,
  googleRows,
  type ChatgptRaw,
  type GoogleRaw,
} from "@/lib/clinic-report/count";
import { pickPages } from "@/lib/clinic-report/pipeline";
import {
  liveClinicProviders,
  WRITER_MODEL,
} from "@/lib/clinic-report/providers";
import {
  checkQuestions,
  jsonFromAnswer,
  questionPrompt,
} from "@/lib/clinic-report/questions";
import { siteFacts, textFromHtml } from "@/lib/clinic-report/site-facts";
import { chatgptCheckBody } from "@/lib/checks/chatgpt";
import { googleCheckBody } from "@/lib/checks/google";
import { sendCheck } from "@/lib/checks/send";
import { liveDataForSeoTransport } from "@/lib/discovery/dataforseo";

const LIVE = process.env.CLINIC_LIVE === "1";
const SITE = "https://nirmaladental.com/";
const NAME = "Nirmala Dental";
const DEPOK = clinicArea("depok")!;

describe.skipIf(!LIVE)("clinic providers, live", () => {
  it(
    "answers every call in the shape the pipeline reads",
    { timeout: 900_000 },
    async () => {
      const p = liveClinicProviders({
        firecrawlKey: process.env.FIRECRAWL_API_KEY!.trim(),
      });
      const out: Record<string, unknown> = {};

      const links = await p.siteMap(SITE);
      const pages = pickPages(links, SITE, DEPOK.name).slice(0, 3);
      out.siteMap = { links: links.length, picked: pages };
      expect(pages[0]).toBe(SITE);

      const read = await Promise.all(
        pages.map(async (url) => ({
          url,
          plain: await p.plain(url),
          rendered: await p.rendered(url),
        })),
      );
      out.pages = read.map((r) => ({
        url: r.url,
        plain: r.plain?.length ?? null,
        rendered: r.rendered?.length ?? null,
      }));
      expect(read[0].plain).toBeTruthy();
      expect(read[0].rendered).toBeTruthy();
      const key = (u: string) =>
        u.replace(/^https?:\/\//, "").replace(/[^a-z0-9]+/gi, "_");
      out.siteFacts = siteFacts(
        read
          .filter((r) => r.plain)
          .map((r) => ({ key: key(r.url), html: r.plain! })),
        read
          .filter((r) => r.rendered)
          .map((r) => ({ key: key(r.url), text: textFromHtml(r.rendered!) })),
      );

      const prompt = questionPrompt({
        name: NAME,
        area: DEPOK,
        pages: read.map((r) => ({
          url: r.url,
          title: r.plain?.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "",
        })),
        homeText: textFromHtml(read[0].rendered ?? read[0].plain ?? ""),
      });
      const q = await p.chat({
        model: WRITER_MODEL,
        system: prompt.system,
        user: prompt.user,
        maxTokens: 4_000,
        stage: "observation",
        purpose: "questions",
      });
      const check = checkQuestions(jsonFromAnswer(q.text), {
        name: NAME,
        area: DEPOK,
      });
      out.questions = { costUsd: q.costUsd, check };

      const question = check.ok
        ? check.questions[0].text
        : "klinik gigi yang bagus di Depok";
      // The pipeline retries a failed ask up to twice; so does this check.
      const ask = async (source: "chatgpt" | "google") => {
        for (let attempt = 1; ; attempt++) {
          const sent = await sendCheck({
            source,
            body:
              source === "chatgpt"
                ? chatgptCheckBody(question)
                : googleCheckBody(question, DEPOK.googleLocationCode),
            transport: liveDataForSeoTransport,
            now: () => new Date(),
          });
          if (sent.outcome === "ok" || attempt === 3)
            return { ...sent, attempt };
        }
      };
      const [cg, gg] = await Promise.all([ask("chatgpt"), ask("google")]);
      const qs = [{ code: "T1", text: question, named: false }];
      const clinic = {
        name: NAME,
        brandPattern: "nirmala",
        domain: "nirmaladental.com",
      };
      const cRows = chatgptRows(clinic, [], qs, [
        { code: "T1", repeat: 1, result: cg.result as ChatgptRaw | null },
      ]);
      const gRows = googleRows(clinic, [], qs, [
        { code: "T1", repeat: 1, result: gg.result as GoogleRaw | null },
      ]);
      out.asks = {
        question,
        chatgpt: {
          outcome: cg.outcome,
          status: cg.statusCode,
          error: cg.transportError,
          cost: cg.costUsd,
          row: cRows[0],
        },
        google: {
          attempts: gg.attempt,
          outcome: gg.outcome,
          status: gg.statusCode,
          error: gg.transportError,
          cost: gg.costUsd,
          row: gRows[0],
        },
      };
      mkdirSync(".local-evidence/clinic-live-check", { recursive: true });
      writeFileSync(
        ".local-evidence/clinic-live-check/providers.json",
        JSON.stringify(out, null, 1),
      );
      expect(cg.outcome).toBe("ok");
      expect(gg.outcome).toBe("ok");

      const names =
        cRows[0]?.localList.map((l) => [l.name ?? "", 1] as [string, number]) ??
        [];
      const bp = brandPrompt({
        clinicName: NAME,
        areaName: DEPOK.name,
        names: [
          ...names,
          ["Nirmala Dental Clinic Margonda", 2],
          ["Orange Dental Margonda Depok", 3],
          ["Orange Dental & Aesthetic", 1],
          ["drg. Andi Wijaya", 1],
        ],
      });
      const b = await p.analyst({
        system: bp.system,
        user: bp.user,
        maxTokens: 8_000,
        stage: "observation",
        purpose: "brands",
      });
      out.brands = {
        costUsd: b.costUsd,
        check: parseBrandAnswer(b.text, NAME),
      };

      const sv = await p.searchVolume(
        ["nirmala dental", "orange dental", "klinik gigi depok"],
        DEPOK.googleLocationCode,
      );
      out.searchVolume = sv;
      const bi = await p.businessInfo(
        `${NAME} ${DEPOK.name}`,
        DEPOK.googleLocationCode,
      );
      out.businessInfo = {
        costUsd: bi.costUsd,
        title: bi.result?.title,
        rating: bi.result?.rating,
        address: bi.result?.address,
      };

      mkdirSync(".local-evidence/clinic-live-check", { recursive: true });
      writeFileSync(
        ".local-evidence/clinic-live-check/providers.json",
        JSON.stringify(out, null, 1),
      );
    },
  );
});
