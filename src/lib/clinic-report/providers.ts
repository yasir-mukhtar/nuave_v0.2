/**
 * Spec 029 Part A: the outside calls the clinic pipeline makes, behind one
 * interface so tests and synthetic mode use fakes. Every paid call reserves
 * money through the order's spend ledger before it is sent (it must run
 * inside `withOrderSpend`), and settles to what the provider billed.
 *
 * ChatGPT and Google asks use the runner's existing check sender
 * (`RunnerDeps.checks`), not this file.
 */
import { safeFetchPublicResource } from "../audit/safe-source-fetch";
import { claudeClient, claudeCostUsd } from "../audit/anthropic-report";
import {
  DATAFORSEO_PROVIDER,
  liveDataForSeoTransport,
  type DataForSeoTransport,
} from "../discovery/dataforseo";
import {
  releaseIfRejectedUnrun,
  reserveProviderSpend,
} from "../spending/provider-spend";

/** What Cheaper Inference billed for a call: `billing.billed_cost_usd`, or
 * `usage.cost`. Null when the answer names no cost. */
export function cheaperBilledUsd(body: unknown): number | null {
  const b = body as {
    billing?: { billed_cost_usd?: unknown };
    usage?: { cost?: unknown };
  } | null;
  for (const v of [b?.billing?.billed_cost_usd, b?.usage?.cost]) {
    const n = typeof v === "string" ? Number(v) : v;
    if (typeof n === "number" && Number.isFinite(n) && n >= 0) return n;
  }
  return null;
}

export const CHEAPER_CHAT_URL =
  "https://api.cheaperinference.com/v1/chat/completions";
/** Spec 029 R-05, R-12: the writer. */
export const WRITER_MODEL = "glm-5.3-flashx";
/** Spec 029 R-10, R-13: the checker, which also reads logo images. */
export const CHECKER_MODEL = "qwen4-max";
/** Spec 029 R-09, R-11: the analyst, to start with. */
export const ANALYST_MODEL = "claude-opus-5-5";

/** Most a single call may cost before it is settled (USD). */
const RESERVE_USD = {
  [WRITER_MODEL]: 0.05,
  [CHECKER_MODEL]: 0.15,
  firecrawlPage: 0,
  // One call cost USD 0.09 for three keywords (2026-11-28).
  searchVolume: 0.2,
  businessInfo: 0.01,
} as const;

/** A page is read whole for its site facts; most clinic pages are far
 * smaller (Damessa's start page is about 500 KB). */
const PLAIN_PAGE_MAX_BYTES = 3 * 1024 * 1024;
const CHAT_TIMEOUT_MS = 180_000;
/** The analyst's whole call, inside the runner's 300-second step. */
export const ANALYST_CALL_MS = 270_000;
const FIRECRAWL = "https://api.firecrawl.dev/v2";

export type ChatContent =
  | string
  | Array<
      | { type: "text"; text: string }
      | { type: "image_url"; image_url: { url: string } }
    >;

/** The ledger stage a call is booked under: the data steps run while the
 * order is `running` ("observation"), the report steps while it is
 * `reporting` ("report"). */
export type SpendStage = "observation" | "report";

export type ChatCall = {
  model: typeof WRITER_MODEL | typeof CHECKER_MODEL;
  system?: string;
  user: ChatContent;
  maxTokens: number;
  stage: SpendStage;
  /** What the call is for, kept with its record. */
  purpose: string;
  /** Reasoning effort, when the model takes one (the checker: medium). */
  effort?: "low" | "medium" | "high";
};

export type ClinicProviders = {
  /** Every link Firecrawl's site map finds for the site. */
  siteMap(url: string): Promise<string[]>;
  /** The page after JavaScript ran, as HTML. Null when it could not be read. */
  rendered(url: string): Promise<string | null>;
  /** The page as fetched without JavaScript. Null when it could not be read. */
  plain(url: string): Promise<string | null>;
  /** One Cheaper Inference chat call. Throws when it fails. */
  chat(call: ChatCall): Promise<{ text: string; costUsd: number }>;
  /** One analyst call (Claude). Throws when it fails. */
  analyst(call: {
    system: string;
    user: string;
    maxTokens: number;
    stage: SpendStage;
    purpose: string;
  }): Promise<{ text: string; costUsd: number; cut: boolean }>;
  /** Monthly Google search volume for each keyword, in the area. */
  searchVolume(
    keywords: string[],
    locationCode: number,
  ): Promise<{
    rows: Array<{ keyword: string; volume: number | null }>;
    costUsd: number;
  }>;
  /** The Google business profile that best matches the keyword. */
  businessInfo(
    keyword: string,
    locationCode: number,
  ): Promise<{ result: Record<string, unknown> | null; costUsd: number }>;
};

/** Firecrawl was busy or failing (429, 5xx, network): worth one retry. A
 * 4xx answer (a missing page, no credits) is not. */
export class TransientReadError extends Error {
  constructor(detail: string) {
    super(`Firecrawl: ${detail}`);
    this.name = "TransientReadError";
  }
}

function firecrawlPost(apiKey: string, path: string, body: unknown) {
  return fetch(`${FIRECRAWL}/${path}`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${apiKey}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(90_000),
  })
    .then(async (r) => {
      if (r.status === 429 || r.status >= 500)
        throw new TransientReadError(String(r.status));
      return r.ok
        ? ((await r.json().catch(() => null)) as Record<string, unknown> | null)
        : null;
    })
    .catch((error) => {
      if (error instanceof TransientReadError) throw error;
      throw new TransientReadError("network");
    });
}

function dataForSeoTasks(json: unknown): {
  status: number | null;
  cost: number;
  result: unknown[];
} {
  const top = json as { tasks?: Array<Record<string, unknown>> } | null;
  const task = top?.tasks?.[0];
  return {
    status: typeof task?.status_code === "number" ? task.status_code : null,
    cost: typeof task?.cost === "number" ? task.cost : 0,
    result: Array.isArray(task?.result) ? (task.result as unknown[]) : [],
  };
}

async function dataForSeoCall(
  transport: DataForSeoTransport,
  path: string,
  body: Record<string, unknown>,
  reserveUsd: number,
) {
  const spend = await reserveProviderSpend({
    provider: DATAFORSEO_PROVIDER,
    // Search volume and profiles are data steps, made while `running`.
    stage: "observation",
    usd: reserveUsd,
  });
  const envelope = await transport.send({ path, body, timeoutMs: 60_000 });
  const read = dataForSeoTasks(envelope.json);
  await spend.settle(read.cost);
  if (read.status !== 20000)
    throw new Error(
      `DataForSEO ${path} answered ${read.status ?? "no status"}.`,
    );
  return read;
}

export function liveClinicProviders(input: {
  firecrawlKey: string;
  transport?: DataForSeoTransport;
}): ClinicProviders {
  const transport = input.transport ?? liveDataForSeoTransport;
  return {
    async siteMap(url) {
      const json = await firecrawlPost(input.firecrawlKey, "map", {
        url,
        limit: 5_000,
      });
      const links = Array.isArray(json?.links) ? json.links : [];
      return links
        .map((l) => (typeof l === "string" ? l : (l as { url?: unknown })?.url))
        .filter((u): u is string => typeof u === "string");
    },
    async rendered(url) {
      const json = await firecrawlPost(input.firecrawlKey, "scrape", {
        url,
        formats: ["rawHtml"],
        onlyMainContent: false,
        timeout: 60_000,
        location: { country: "ID", languages: ["id-ID"] },
        proxy: "basic",
        blockAds: true,
        removeBase64Images: true,
      });
      const data = json?.success
        ? (json.data as {
            rawHtml?: unknown;
            metadata?: { statusCode?: number };
          })
        : null;
      if (
        typeof data?.rawHtml !== "string" ||
        (data.metadata?.statusCode ?? 200) >= 400
      )
        return null;
      return data.rawHtml;
    },
    async plain(url) {
      try {
        const page = await safeFetchPublicResource(url, {
          kind: "html",
          htmlScope: "document",
          maxBytes: PLAIN_PAGE_MAX_BYTES,
          // One clinic's own pages, read a few at a time by the runner.
          destinationRateLimiter: { limit: async () => ({ success: true }) },
        });
        return new TextDecoder().decode(page.bytes);
      } catch {
        return null;
      }
    },
    async chat(call) {
      const spend = await reserveProviderSpend({
        provider: "cheaper-inference",
        stage: call.stage,
        usd: RESERVE_USD[call.model],
      });
      const messages = [
        ...(call.system ? [{ role: "system", content: call.system }] : []),
        { role: "user", content: call.user },
      ];
      let response: Response;
      try {
        response = await fetch(CHEAPER_CHAT_URL, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: `Bearer ${process.env.CHEAPERINFERENCE_API_KEY}`,
          },
          body: JSON.stringify({
            model: call.model,
            max_tokens: call.maxTokens,
            messages,
            ...(call.effort ? { reasoning_effort: call.effort } : {}),
          }),
          signal: AbortSignal.timeout(CHAT_TIMEOUT_MS),
          redirect: "manual",
        });
      } catch (error) {
        // Unknown cost: the reservation stays held.
        throw error;
      }
      const body = (await response.json().catch(() => null)) as {
        choices?: Array<{ message?: { content?: unknown } }>;
      } | null;
      const billed = cheaperBilledUsd(body);
      if (!response.ok) {
        await spend.settle(
          billed ?? (response.status < 500 ? 0 : RESERVE_USD[call.model]),
        );
        throw new Error(`Cheaper Inference answered ${response.status}.`);
      }
      const costUsd = billed ?? RESERVE_USD[call.model];
      await spend.settle(costUsd);
      const text = body?.choices?.[0]?.message?.content;
      if (typeof text !== "string" || !text.trim())
        throw new Error("Cheaper Inference gave an empty answer.");
      return { text, costUsd };
    },
    async analyst(call) {
      // The most the call can cost: its input (about 3 characters a token)
      // and every output token allowed.
      const spend = await reserveProviderSpend({
        provider: "anthropic",
        stage: call.stage,
        usd: claudeCostUsd(ANALYST_MODEL, {
          input_tokens: Math.ceil((call.system.length + call.user.length) / 3),
          output_tokens: call.maxTokens,
        }),
      });
      try {
        // Streamed, as the report writer is, so a long answer is not cut by
        // the request's own wait; medium effort keeps it inside the step.
        const stream = claudeClient().messages.stream(
          {
            model: ANALYST_MODEL,
            max_tokens: call.maxTokens,
            thinking: { type: "adaptive" },
            output_config: { effort: "medium" },
            system: call.system,
            messages: [{ role: "user", content: call.user }],
          },
          { signal: AbortSignal.timeout(ANALYST_CALL_MS) },
        );
        const message = await stream.finalMessage();
        const costUsd = claudeCostUsd(ANALYST_MODEL, message.usage);
        await spend.settle(costUsd);
        const text = message.content
          .map((b) => (b.type === "text" ? b.text : ""))
          .join("");
        const cut = message.stop_reason === "max_tokens";
        // Thinking that used the whole limit leaves no answer: a cut answer
        // (a try with a problem), not a step error.
        if (!text.trim() && !cut)
          throw new Error("The analyst gave an empty answer.");
        return { text, costUsd, cut };
      } catch (error) {
        await releaseIfRejectedUnrun(spend, error);
        throw error;
      }
    },
    async searchVolume(keywords, locationCode) {
      const read = await dataForSeoCall(
        transport,
        "/keywords_data/google_ads/search_volume/live",
        { keywords, location_code: locationCode, language_code: "id" },
        RESERVE_USD.searchVolume,
      );
      const rows = read.result.map((r) => {
        const row = r as { keyword?: unknown; search_volume?: unknown };
        return {
          keyword: String(row.keyword ?? ""),
          volume:
            typeof row.search_volume === "number" ? row.search_volume : null,
        };
      });
      return { rows, costUsd: read.cost };
    },
    async businessInfo(keyword, locationCode) {
      const read = await dataForSeoCall(
        transport,
        "/business_data/google/my_business_info/live",
        { keyword, location_code: locationCode, language_code: "id" },
        RESERVE_USD.businessInfo,
      );
      const first = read.result[0] as { items?: unknown[] } | undefined;
      const item = Array.isArray(first?.items) ? first.items[0] : null;
      return {
        result:
          item && typeof item === "object"
            ? (item as Record<string, unknown>)
            : null,
        costUsd: read.cost,
      };
    },
  };
}
