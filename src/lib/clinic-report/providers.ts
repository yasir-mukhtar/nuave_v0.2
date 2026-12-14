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
  currentOrderSpend,
  releaseIfRejectedUnrun,
  reserveProviderSpend,
  type SpendReservation,
} from "../spending/provider-spend";
import { usdToUnits } from "../spending/spend-ledger";
import { callBoundUsd } from "./call-table";
import { putRecord } from "./records";

/** Spec 030 R-16: every model call is recorded before it is sent (`call`)
 * and again when it returns (`call-result`, same item), so an attempt is
 * never lost on a restart and a call with no result is a timed-out one.
 * Outside an order nothing is recorded; a failed write never stops the
 * call. */
async function recordCall(
  kind: "call" | "call-result",
  item: string,
  body: Record<string, unknown>,
  costUsd = 0,
  ms = 0,
): Promise<void> {
  const scope = currentOrderSpend();
  if (!scope) return;
  await putRecord(scope.db, {
    orderId: scope.orderId,
    kind,
    item,
    body,
    costUsd,
    ms,
    now: (scope.now ?? (() => new Date()))(),
  }).catch(() => {});
}

function contentChars(content: ChatContent): { chars: number; images: number } {
  if (typeof content === "string") return { chars: content.length, images: 0 };
  let chars = 0;
  let images = 0;
  for (const part of content)
    if (part.type === "text") chars += part.text.length;
    else images += 1;
  return { chars, images };
}

/** What Cheaper Inference billed for a call: `billing.billed_cost_usd`, or
 * `usage.cost`. Null when the answer names no cost. A blank or
 * whitespace-only string names none (gold recipe port, Astra on #290,
 * fourth look, point 4: `Number("")` is 0, which erased a real charge
 * given in `usage.cost`); an explicit 0, or "0", is a bill of 0. */
export function cheaperBilledUsd(body: unknown): number | null {
  const b = body as {
    billing?: { billed_cost_usd?: unknown };
    usage?: { cost?: unknown };
  } | null;
  for (const v of [b?.billing?.billed_cost_usd, b?.usage?.cost]) {
    if (typeof v === "string" && !v.trim()) continue;
    const n = typeof v === "string" ? Number(v) : v;
    if (typeof n === "number" && Number.isFinite(n) && n >= 0) return n;
  }
  return null;
}

export const CHEAPER_CHAT_URL =
  "https://api.cheaperinference.com/v1/chat/completions";
/** Spec 029 R-05, R-12: the writer. */
export const WRITER_MODEL = "glm-5.3-flashx";
/** Spec 031 L3: the E5 recipe's writer (the model of the gold example). */
export const RECIPE_WRITER_MODEL = "glm-5.3-flash";
/** Spec 029 R-10, R-13: the checker, which also reads logo images. */
export const CHECKER_MODEL = "qwen4-max";
/** Spec 029 R-09, R-11: the analyst, to start with. */
export const ANALYST_MODEL = "claude-opus-5-5";

/** Most a single data call may cost before it is settled (USD). Model calls
 * reserve their own bound from the call table (Spec 030 R-16). */
const RESERVE_USD = {
  firecrawlPage: 0,
  // One call cost USD 0.09 for three keywords (2026-11-28).
  searchVolume: 0.2,
  businessInfo: 0.01,
} as const;

/** A reservation the caller holds (`CallerReserved`): the client neither
 * settles nor releases it. */
const HELD_BY_CALLER: SpendReservation = { settle: async () => {} };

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

/**
 * Gold recipe port, PR 6b-1: the caller already reserved this call's spend
 * in the order's ledger, once, with the attempt it made before sending
 * (`emas/percobaan.ts`, at the recipe's own ceiling). `id` is that ledger
 * row; `boundUsd` the amount it holds, recorded with the call. The client
 * reserves nothing and settles nothing, but sends only after it has
 * claimed that very row (`claimCallerReserved`): the caller settles it.
 */
export type CallerReserved = { id: string; boundUsd: number };

/** A call refused before any request left the Worker: nothing was sent,
 * so nothing can have been billed. */
export class CallNotSentError extends Error {
  constructor(reason: string) {
    super(`Panggilan tidak dikirim: ${reason}`);
    this.name = "CallNotSentError";
  }
}

/** A call refused because its reservation was already claimed by an
 * earlier request. Nothing is sent for this call, but the earlier one may
 * have been: the reservation must stay held, so this is not a
 * `CallNotSentError` (review 290b-N2). */
export class ReservationClaimedError extends Error {
  constructor(id: string) {
    super(`Cadangan ${id} sudah dipakai oleh permintaan lain; tidak dikirim.`);
    this.name = "ReservationClaimedError";
  }
}

/** Astra on #290 (third look), point 5: for a caller holding its
 * reservation, an unusable response whose cost the client already knows
 * (an unsuccessful status, or an empty answer that was not cut). The cost
 * travels with the error, so the caller books what was billed
 * (`costBilled`), or else keeps its bound, and never loses a known bill.
 * Every other caller gets the plain error, as before. */
export class BilledResponseError extends Error {
  constructor(
    message: string,
    readonly costUsd: number,
    readonly costBilled: boolean,
    /** What ended the call, when it was not the response itself (a stream
     * that broke after its bill was read). */
    cause?: unknown,
  ) {
    super(message, cause === undefined ? undefined : { cause });
    this.name = "BilledResponseError";
  }
}

/** The record that claims a caller's reservation for one request
 * (`claimCallerReserved`), named after the ledger row. */
export const CLAIM_KIND = "call-claim";

/**
 * PR 6b-1 (Astra on #290, point 2; reviews 290-N4 and 290b-N2): a caller's
 * reservation is claimed before anything is sent, so one reservation
 * covers exactly one request. In one statement, a write-once record named
 * after the reservation is inserted, only while the ledger row of that
 * very attempt exists for the order the call runs for (`withOrderSpend`)
 * and for this client's provider, is still a reservation, and holds at
 * least the larger of the caller's bound and the client's own bound for
 * this call (`ownBoundUsd`).
 *
 * - The row is claimed: the call may be sent.
 * - Already claimed: nothing is sent (`ReservationClaimedError`); the
 *   reservation stays held for the request that claimed it.
 * - No such row, a mismatch, no order scope, or a ledger that cannot be
 *   read or written: nothing is sent (`CallNotSentError`).
 *
 * A claim written and then a crash before the send leaves the caller's
 * attempt with no outcome, as before: the caller treats it as uncertain.
 */
export async function claimCallerReserved(
  reserved: CallerReserved,
  provider: string,
  ownBoundUsd: number,
): Promise<SpendReservation> {
  const scope = currentOrderSpend();
  if (!scope) throw new CallNotSentError("tidak ada pesanan untuk cadangan");
  const boundUsd = Math.max(reserved.boundUsd, ownBoundUsd);
  const now = (scope.now ?? (() => new Date()))().toISOString();
  let claimed: number;
  let taken: unknown;
  try {
    const r = await scope.db
      .prepare(
        `INSERT OR IGNORE INTO clinic_records
           (order_id, kind, item, body, cost_usd, ms, created_at)
         SELECT ?1, ?2, ?3, ?4, 0, 0, ?5
         WHERE EXISTS (
           SELECT 1 FROM provider_spend
           WHERE id = ?3 AND kind = 'order_call' AND order_id = ?1
             AND provider = ?6 AND status = 'reserved' AND held_units >= ?7)`,
      )
      .bind(
        scope.orderId,
        CLAIM_KIND,
        reserved.id,
        JSON.stringify({ provider, boundUsd }),
        now,
        provider,
        usdToUnits(boundUsd),
      )
      .run();
    claimed = Number(r.meta?.changes ?? 0);
    taken = claimed
      ? null
      : await scope.db
          .prepare(
            `SELECT 1 AS ada FROM clinic_records
             WHERE order_id = ?1 AND kind = ?2 AND item = ?3`,
          )
          .bind(scope.orderId, CLAIM_KIND, reserved.id)
          .first();
  } catch {
    throw new CallNotSentError("buku pengeluaran tidak bisa dibaca");
  }
  if (taken) throw new ReservationClaimedError(reserved.id);
  if (!claimed)
    throw new CallNotSentError(
      `cadangan ${reserved.id} tidak ada, sudah selesai, atau kurang dari batasnya`,
    );
  return HELD_BY_CALLER;
}

/**
 * The chat client's own bound for a call (Spec 030 R-16): its texts at two
 * characters a token, each image at its fixed count, and every output
 * token allowed. A caller's reservation must cover it
 * (`claimCallerReserved`). PR 8 of the gold recipe port: exported, so the
 * recipe reserves the larger of this and its own ceiling, and the client
 * never refuses a reservation the engine made.
 */
export function chatBoundUsd(
  call: Pick<ChatCall, "model" | "system" | "user" | "maxTokens">,
): number {
  const size = contentChars(call.user);
  return callBoundUsd({
    model: call.model,
    inputChars: size.chars + (call.system?.length ?? 0),
    images: size.images,
    maxTokens: call.maxTokens,
  });
}

/**
 * The analyst client's own bound for a call: its input at two characters a
 * token, a cached text written at twice the input price (one-hour cache)
 * or, while warm, read at a tenth of it, and every output token allowed.
 * A caller's reservation must cover it (`claimCallerReserved`). Exported
 * for the gold recipe for the same reason as `chatBoundUsd` (PR 8).
 */
export function analystBoundUsd(call: {
  system: string;
  user: string;
  cached?: string;
  cacheWarm?: boolean;
  maxTokens: number;
}): number {
  return callBoundUsd({
    model: ANALYST_MODEL,
    inputChars:
      call.system.length +
      call.user.length +
      Math.ceil((call.cacheWarm ? 0.1 : 2) * (call.cached?.length ?? 0)),
    maxTokens: call.maxTokens,
  });
}

export type ChatCall = {
  model:
    typeof WRITER_MODEL | typeof CHECKER_MODEL | typeof RECIPE_WRITER_MODEL;
  system?: string;
  user: ChatContent;
  maxTokens: number;
  stage: SpendStage;
  /** What the call is for, kept with its record. */
  purpose: string;
  /** Reasoning effort, when the model takes one (the checker: medium). */
  effort?: "low" | "medium" | "high";
  /** Spec 031: stream the answer, for a long writer call that would pass
   * the ordinary wait; the call may then take up to `ANALYST_CALL_MS`. */
  stream?: boolean;
  /** Spec 032 (PR E5a): the call's own time limit, shorter than the
   * default when the caller must end well inside the runner's step. */
  timeoutMs?: number;
  /** PR 6b-1 of the gold recipe port: the caller holds the reservation. */
  reserved?: CallerReserved;
};

/** Spec 032 (PR E5a): what the provider reported about a call that
 * answered: the model id sent, the token counts it billed (null when the
 * answer named none) and why it stopped. */
export type CallMeta = {
  model: string;
  inputTokens: number | null;
  outputTokens: number | null;
  stop: string | null;
};

/** Spec 032 PR E5b: a chat answer with no text because it stopped at the
 * output allowance (the model's thinking used it all). The call was billed:
 * `costUsd` is what it cost. */
export class EmptyCutAnswerError extends Error {
  constructor(
    readonly costUsd: number,
    readonly meta: CallMeta,
    /** PR 6b-1: for a caller holding its reservation, whether `costUsd` is
     * what the provider billed (else it is the bound). */
    readonly costBilled?: boolean,
  ) {
    super("Cheaper Inference gave an empty answer.");
    this.name = "EmptyCutAnswerError";
  }
}

export type ClinicProviders = {
  /** Every link Firecrawl's site map finds for the site. */
  siteMap(url: string): Promise<string[]>;
  /** The page after JavaScript ran, as HTML. Null when it could not be read. */
  rendered(url: string): Promise<string | null>;
  /** The page as fetched without JavaScript. Null when it could not be read. */
  plain(url: string): Promise<string | null>;
  /** Spec 031 D3: the page as Markdown after JavaScript ran. Null when it
   * could not be read. */
  markdown(url: string): Promise<string | null>;
  /** One Cheaper Inference chat call. Throws when it fails. `cut` is true
   * when the answer stopped at the token limit. */
  chat(call: ChatCall): Promise<{
    text: string;
    costUsd: number;
    cut?: boolean;
    meta?: CallMeta;
    /** PR 6b-1, with `reserved` only: `costUsd` is what the provider billed
     * (false: no bill came back, and it is the caller's bound). */
    costBilled?: boolean;
  }>;
  /** One analyst call (Claude). Throws when it fails. */
  analyst(call: {
    system: string;
    user: string;
    maxTokens: number;
    stage: SpendStage;
    purpose: string;
    /** Thinking effort; the re-ask uses "low" (Spec 030 R-10.1). */
    effort?: "low" | "medium";
    /** Spec 031: a long shared text (the evidence pack) sent after the
     * system text and kept in Claude's cache for an hour, so the recipe's
     * later calls read it at the cache price. */
    cached?: string;
    /** The cached text was used less than an hour ago, so this call reads
     * it at the cache price instead of writing it again. */
    cacheWarm?: boolean;
    /** Spec 032 (PR E5a): the call's own time limit (default
     * `ANALYST_CALL_MS`). */
    timeoutMs?: number;
    /** PR 6b-1 of the gold recipe port: the caller holds the reservation. */
    reserved?: CallerReserved;
  }): Promise<{
    text: string;
    costUsd: number;
    cut: boolean;
    meta?: CallMeta;
    /** PR 6b-1, with `reserved` only: always true, the cost being reckoned
     * from the usage the provider billed. */
    costBilled?: boolean;
    /** PR 8 of the gold recipe port, with `reserved` only: the tokens of
     * the cached text (the system text and `cached`, up to the cache
     * mark) as the provider billed them, read from the cache and written
     * to it; null when the usage named none. */
    tembolok?: { baca: number | null; tulis: number | null };
  }>;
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

/** The bills a stream reader has parsed so far, one for each event that
 * named one (`cheaperBilledUsd` of that event), for a caller that must keep
 * a bill read before the stream broke (gold recipe port, Astra on #290,
 * fourth look, point 5). */
export type StreamBills = { bills: number[] };

/** Spec 031: a streamed Cheaper Inference answer, read into the shape of an
 * ordinary one (text, finish reason, usage and billed cost). With `seen`,
 * each event's bill is kept there as soon as the event is parsed; without
 * it, nothing else changes. */
export async function readChatStream(
  response: Response,
  seen?: StreamBills,
): Promise<unknown> {
  const reader = response.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder();
  let buffer = "";
  let text = "";
  let finish: unknown = null;
  let usage: Record<string, unknown> | null = null;
  let billing: unknown = null;
  const take = (line: string) => {
    const data = line.trim().replace(/^data:\s*/, "");
    if (!line.trim().startsWith("data:") || data === "[DONE]") return;
    try {
      const chunk = JSON.parse(data) as {
        choices?: Array<{
          delta?: { content?: unknown };
          finish_reason?: unknown;
        }>;
        usage?: Record<string, unknown>;
        billing?: unknown;
      };
      for (const c of chunk.choices ?? []) {
        if (typeof c.delta?.content === "string") text += c.delta.content;
        if (c.finish_reason) finish = c.finish_reason;
      }
      if (chunk.usage) usage = chunk.usage;
      if (chunk.billing) billing = chunk.billing;
      if (seen) {
        const bill = cheaperBilledUsd(chunk);
        if (bill !== null) seen.bills.push(bill);
      }
    } catch {
      // A partial or keep-alive line.
    }
  };
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    lines.forEach(take);
  }
  take(buffer);
  return {
    choices: [{ message: { content: text }, finish_reason: finish }],
    usage,
    billing,
  };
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
    async markdown(url) {
      const json = await firecrawlPost(input.firecrawlKey, "scrape", {
        url,
        formats: ["markdown"],
        onlyMainContent: false,
        timeout: 60_000,
        location: { country: "ID", languages: ["id-ID"] },
        proxy: "basic",
        blockAds: true,
        removeBase64Images: true,
      });
      const data = json?.success
        ? (json.data as {
            markdown?: unknown;
            metadata?: { statusCode?: number };
          })
        : null;
      if (
        typeof data?.markdown !== "string" ||
        (data.metadata?.statusCode ?? 200) >= 400
      )
        return null;
      return data.markdown;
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
      const ownBoundUsd = chatBoundUsd(call);
      // A caller's reservation must cover the client's own bound too.
      const boundUsd = call.reserved
        ? Math.max(call.reserved.boundUsd, ownBoundUsd)
        : ownBoundUsd;
      const spend = call.reserved
        ? await claimCallerReserved(
            call.reserved,
            "cheaper-inference",
            ownBoundUsd,
          )
        : await reserveProviderSpend({
            provider: "cheaper-inference",
            stage: call.stage,
            usd: boundUsd,
          });
      // A caller holding its reservation learns for certain when nothing
      // was sent, so it can release it: no key, no request.
      if (call.reserved && !process.env.CHEAPERINFERENCE_API_KEY?.trim())
        throw new CallNotSentError("CHEAPERINFERENCE_API_KEY tidak ada");
      const item = crypto.randomUUID();
      const started = Date.now();
      await recordCall("call", item, {
        purpose: call.purpose,
        model: call.model,
        maxTokens: call.maxTokens,
        boundUsd,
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
            ...(call.stream
              ? { stream: true, stream_options: { include_usage: true } }
              : {}),
          }),
          signal: AbortSignal.timeout(
            call.timeoutMs ?? (call.stream ? ANALYST_CALL_MS : CHAT_TIMEOUT_MS),
          ),
          redirect: "manual",
        });
      } catch (error) {
        // Unknown cost: the reservation stays held at its bound, and the
        // call has no result record (Spec 030 R-16).
        throw error;
      }
      // For a caller holding its reservation, every bill a stream names is
      // kept as it is read: a stream that breaks after one still books it,
      // and of two that differ the larger is booked (Astra on #290, fourth
      // look, point 5).
      const seen: StreamBills = { bills: [] };
      let read: unknown;
      try {
        read =
          call.stream && response.ok
            ? await readChatStream(response, call.reserved ? seen : undefined)
            : await response.json().catch(() => null);
      } catch (error) {
        if (call.reserved && seen.bills.length)
          throw new BilledResponseError(
            `The stream broke after its bill was read (${error instanceof Error ? `${error.name}: ${error.message}` : String(error)}).`,
            Math.max(...seen.bills),
            true,
            error,
          );
        throw error;
      }
      const body = read as {
        choices?: Array<{
          message?: { content?: unknown };
          finish_reason?: unknown;
        }>;
        usage?: {
          prompt_tokens?: unknown;
          completion_tokens?: unknown;
          completion_tokens_details?: { reasoning_tokens?: unknown };
        };
      } | null;
      const named = cheaperBilledUsd(body);
      const billed =
        call.reserved && seen.bills.length
          ? Math.max(named ?? 0, ...seen.bills)
          : named;
      const settled = response.ok
        ? (billed ?? boundUsd)
        : (billed ?? (response.status < 500 ? 0 : boundUsd));
      await spend.settle(settled);
      await recordCall(
        "call-result",
        item,
        {
          purpose: call.purpose,
          model: call.model,
          status: response.status,
          inputTokens: body?.usage?.prompt_tokens ?? null,
          outputTokens: body?.usage?.completion_tokens ?? null,
          reasoningTokens:
            body?.usage?.completion_tokens_details?.reasoning_tokens ?? null,
          stop: body?.choices?.[0]?.finish_reason ?? null,
          boundUsd,
        },
        settled,
        Date.now() - started,
      );
      if (!response.ok) {
        const message = `Cheaper Inference answered ${response.status}.`;
        throw call.reserved
          ? new BilledResponseError(message, settled, billed !== null)
          : new Error(message);
      }
      const costUsd = settled;
      const text = body?.choices?.[0]?.message?.content;
      const tokens = (v: unknown) => (typeof v === "number" ? v : null);
      const stop = body?.choices?.[0]?.finish_reason;
      if (typeof text !== "string" || !text.trim()) {
        // Spec 032 PR E5b (Fable, PR #268 4a): thinking that used the whole
        // allowance leaves no text. That is a cut answer, billed: the fakta
        // writer catches it as one; every other caller still gets an error.
        if (stop === "length")
          throw new EmptyCutAnswerError(
            costUsd,
            {
              model: call.model,
              inputTokens: tokens(body?.usage?.prompt_tokens),
              outputTokens: tokens(body?.usage?.completion_tokens),
              stop,
            },
            call.reserved ? billed !== null : undefined,
          );
        const message = "Cheaper Inference gave an empty answer.";
        throw call.reserved
          ? new BilledResponseError(message, costUsd, billed !== null)
          : new Error(message);
      }
      return {
        text,
        costUsd,
        cut: stop === "length",
        meta: {
          model: call.model,
          inputTokens: tokens(body?.usage?.prompt_tokens),
          outputTokens: tokens(body?.usage?.completion_tokens),
          stop: typeof stop === "string" ? stop : null,
        },
        ...(call.reserved ? { costBilled: billed !== null } : {}),
      };
    },
    async analyst(call) {
      // The most the call can cost: its input (about 3 characters a token)
      // and every output token allowed.
      // A cached text is written at twice the input price (one-hour cache);
      // while it is warm it is read at a tenth of the input price.
      const ownBoundUsd = analystBoundUsd(call);
      // A caller's reservation must cover the client's own bound too.
      const boundUsd = call.reserved
        ? Math.max(call.reserved.boundUsd, ownBoundUsd)
        : ownBoundUsd;
      const spend = call.reserved
        ? await claimCallerReserved(call.reserved, "anthropic", ownBoundUsd)
        : await reserveProviderSpend({
            provider: "anthropic",
            stage: call.stage,
            usd: boundUsd,
          });
      // A caller holding its reservation learns for certain when nothing
      // was sent: a client that cannot be made (no key) sends nothing.
      let client: ReturnType<typeof claudeClient> | null = null;
      if (call.reserved)
        try {
          client = claudeClient();
        } catch (error) {
          throw new CallNotSentError(
            error instanceof Error ? error.message : "klien tidak bisa dibuat",
          );
        }
      const item = crypto.randomUUID();
      const started = Date.now();
      await recordCall("call", item, {
        purpose: call.purpose,
        model: ANALYST_MODEL,
        maxTokens: call.maxTokens,
        boundUsd,
      });
      try {
        // Streamed, as the report writer is, so a long answer is not cut by
        // the request's own wait; medium effort keeps it inside the step.
        const stream = (client ?? claudeClient()).messages.stream(
          {
            model: ANALYST_MODEL,
            max_tokens: call.maxTokens,
            thinking: { type: "adaptive" },
            output_config: { effort: call.effort ?? "medium" },
            system: call.cached
              ? [
                  { type: "text", text: call.system },
                  {
                    type: "text",
                    text: call.cached,
                    cache_control: { type: "ephemeral", ttl: "1h" },
                  },
                ]
              : call.system,
            messages: [{ role: "user", content: call.user }],
          },
          { signal: AbortSignal.timeout(call.timeoutMs ?? ANALYST_CALL_MS) },
        );
        const message = await stream.finalMessage();
        // The pack is written to the one-hour cache, billed at twice the
        // input price.
        const costUsd = claudeCostUsd(ANALYST_MODEL, message.usage, "1h");
        await spend.settle(costUsd);
        await recordCall(
          "call-result",
          item,
          {
            purpose: call.purpose,
            model: ANALYST_MODEL,
            inputTokens: message.usage.input_tokens,
            outputTokens: message.usage.output_tokens,
            cacheReadTokens: message.usage.cache_read_input_tokens ?? null,
            cacheWriteTokens: message.usage.cache_creation_input_tokens ?? null,
            stop: message.stop_reason,
            boundUsd,
          },
          costUsd,
          Date.now() - started,
        );
        const text = message.content
          .map((b) => (b.type === "text" ? b.text : ""))
          .join("");
        const cut = message.stop_reason === "max_tokens";
        // Thinking that used the whole limit leaves no answer: a cut answer
        // (a try with a problem), not a step error.
        if (!text.trim() && !cut) {
          const message = "The analyst gave an empty answer.";
          throw call.reserved
            ? new BilledResponseError(message, costUsd, true)
            : new Error(message);
        }
        return {
          text,
          costUsd,
          cut,
          meta: {
            model: ANALYST_MODEL,
            inputTokens: message.usage.input_tokens,
            outputTokens: message.usage.output_tokens,
            stop: message.stop_reason ?? null,
          },
          ...(call.reserved
            ? {
                costBilled: true,
                tembolok: {
                  baca: message.usage.cache_read_input_tokens ?? null,
                  tulis: message.usage.cache_creation_input_tokens ?? null,
                },
              }
            : {}),
        };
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
