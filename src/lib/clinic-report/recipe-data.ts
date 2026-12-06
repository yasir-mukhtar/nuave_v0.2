/**
 * Spec 031 M4.1: the data steps the E5 recipe adds after the Spec 029 data
 * steps, one piece of work per scheduler step:
 * 1. parse every saved ChatGPT answer and Google AI Overview (GLM FlashX,
 *    `PARSE_PER_STEP` at a time);
 * 2. choose the pages to read (D3) and read them as Markdown
 *    (`PAGES_PER_STEP` at a time; a busy reader is tried again, up to
 *    `MAX_PAGE_TRIES` times, then the page is saved as unread);
 * 3. build the evidence pack and the numbered full texts (D2, D2b).
 */
import type { Ask, ChatgptRaw, GoogleRaw, ReportQuestion } from "./count";
import type { ClinicIntake } from "./intake";
import {
  TransientReadError,
  WRITER_MODEL,
  type ClinicProviders,
} from "./providers";
import { firstRecordAt, getRecord, listRecords, putRecord } from "./records";
import { SpendCapError } from "../spending/provider-spend";
import {
  buildRecipeEvidence,
  chooseCompetitorPages,
  chooseOwnPages,
  cleanText,
  normalUrl,
  PARSE_SYSTEM,
  type EvidencePack,
  type ParsedClinic,
  type ProfileRow,
} from "./recipe-evidence";
import type { SpendDb } from "../spending/spend-ledger";

export const PARSE_PER_STEP = 15;
export const PAGES_PER_STEP = 6;
export const MAX_PAGE_TRIES = 3;
/** Tries per parse call before the answer is left unparsed. */
export const MAX_PARSE_TRIES = 3;

export type RecipeDataDeps = {
  db: SpendDb;
  now: () => Date;
  providers: ClinicProviders;
};

export type RecipeDataInput = {
  orderId: string;
  intake: ClinicIntake;
  questions: ReportQuestion[];
  chatgpt: Ask<ChatgptRaw>[];
  google: Ask<GoogleRaw>[];
  brands: { own: string; brands: Array<{ brand: string; pattern: string }> };
  sitePages: Array<{ url: string; text?: string | null }>;
  siteMap: string[];
  /** Spec 032 R-13: run from a stored order; no page is read again. */
  stored?: boolean;
  profiles: ProfileRow[];
  /** The customer's intake as plain lines (Spec 031 ISIAN), empty if none. */
  intakeText: string;
  askedOn: string;
};

const ownDomain = (website: string) =>
  website.replace(/^https?:\/\/(www\.)?/, "").replace(/\/.*$/, "");

const norm = (s: string) => s.replace(/[\\*_\s]+/g, " ").trim();

/** One parse answer, read leniently; null when it holds no clinic list. */
export function readParse(
  answer: string,
  source: string,
): ParsedClinic[] | null {
  const m = /\{[\s\S]*\}/.exec(answer);
  if (!m) return null;
  try {
    const value = JSON.parse(m[0]) as { klinik?: ParsedClinic[] };
    if (!Array.isArray(value.klinik)) return null;
    const text = norm(source);
    return value.klinik.map((k) => ({
      ...k,
      kutipan_cocok: !!k.kutipan && text.includes(norm(k.kutipan).slice(0, 50)),
    }));
  } catch {
    return null;
  }
}

/** The answers to parse, keyed "chatgpt-H1-1" or "google-H1-1". */
export function parseJobs(
  input: Pick<RecipeDataInput, "chatgpt" | "google" | "questions">,
) {
  const text = new Map(input.questions.map((q) => [q.code, q.text]));
  const jobs: Array<{ key: string; question: string; answer: string }> = [];
  for (const a of input.chatgpt) {
    const md = cleanText(a.result?.markdown);
    if (md.trim())
      jobs.push({
        key: `chatgpt-${a.code}-${a.repeat}`,
        question: text.get(a.code) ?? "",
        answer: md,
      });
  }
  for (const a of input.google) {
    const ai = (a.result?.items ?? []).find((i) => i.type === "ai_overview");
    const md = ai ? cleanText(ai.markdown) : "";
    if (md.trim())
      jobs.push({
        key: `google-${a.code}-${a.repeat}`,
        question: text.get(a.code) ?? "",
        answer: md,
      });
  }
  return jobs;
}

/** One step of the recipe's data work, or null when the evidence is saved. */
export async function recipeDataStep(
  deps: RecipeDataDeps,
  input: RecipeDataInput,
): Promise<{
  did: string;
  failed?: "order_limit" | "stored_data_incomplete";
} | null> {
  const { db, orderId } = { db: deps.db, orderId: input.orderId };
  const save = (
    kind: string,
    body: unknown,
    extra: { item?: string; costUsd?: number; ms?: number } = {},
  ) => putRecord(db, { orderId, kind, body, now: deps.now(), ...extra });
  if (await getRecord(db, orderId, "recipe-evidence")) return null;

  // 1. Parse the answers.
  const jobs = parseJobs(input);
  const done = new Set(
    (await listRecords(db, orderId, "recipe-parse")).map((r) => r.item),
  );
  const todo = jobs.filter((j) => !done.has(j.key)).slice(0, PARSE_PER_STEP);
  if (todo.length) {
    const parseTries = new Map<string, number>();
    for (const r of await listRecords(db, orderId, "recipe-parse-try")) {
      const key = r.item.replace(/#\d+$/, "");
      parseTries.set(key, (parseTries.get(key) ?? 0) + 1);
    }
    const results = await Promise.allSettled(
      todo.map(async (j) => {
        const started = Date.now();
        try {
          const a = await deps.providers.chat({
            model: WRITER_MODEL,
            system: PARSE_SYSTEM,
            user: `Pertanyaan: ${j.question}\n\nJawaban:\n${j.answer.slice(0, 12_000)}`,
            maxTokens: 7_000,
            stage: "observation",
            purpose: "recipe-parse",
          });
          await save(
            "recipe-parse",
            { parsed: readParse(a.text, j.answer) },
            { item: j.key, costUsd: a.costUsd, ms: Date.now() - started },
          );
        } catch (error) {
          // A spending limit refused the call before it was sent: nothing
          // spent, the same parse comes again (or the order stops).
          if (error instanceof SpendCapError) throw error;
          const n = (parseTries.get(j.key) ?? 0) + 1;
          if (n < MAX_PARSE_TRIES)
            await save(
              "recipe-parse-try",
              { tries: n },
              { item: `${j.key}#${n}` },
            );
          // After the last try the parse is saved empty: the pack says
          // "minta teks utuh".
          else
            await save(
              "recipe-parse",
              { parsed: null, failed: true },
              { item: j.key, ms: Date.now() - started },
            );
        }
      }),
    );
    if (
      results.some(
        (r) =>
          r.status === "rejected" &&
          r.reason instanceof SpendCapError &&
          r.reason.reason === "order_limit",
      )
    )
      return { did: "recipe-parse", failed: "order_limit" };
    return { did: `recipe-parse ${todo.length}` };
  }

  // 2. The pages.
  const domain = ownDomain(input.intake.website);
  let pick = await getRecord<{ urls: string[] }>(db, orderId, "recipe-pages");
  if (!pick) {
    const own = chooseOwnPages(
      input.chatgpt,
      domain,
      input.sitePages,
      input.intake.area.name,
    );
    const competitors = chooseCompetitorPages(input.chatgpt, domain).filter(
      (u) => !own.includes(u),
    );
    pick = { urls: [...own, ...competitors] };
    await save("recipe-pages", pick);
    return { did: "recipe-pages" };
  }
  const read = new Map(
    (
      await listRecords<{ markdown: string | null; tries?: number }>(
        db,
        orderId,
        "recipe-page",
      )
    ).map((r) => [r.item, r.body]),
  );
  const tries = new Map<string, number>();
  for (const r of await listRecords(db, orderId, "recipe-page-try")) {
    const url = r.item.replace(/#\d+$/, "");
    tries.set(url, (tries.get(url) ?? 0) + 1);
  }
  const unread = pick.urls.filter((u) => !read.has(u)).slice(0, PAGES_PER_STEP);
  if (unread.length) {
    if (input.stored)
      return { did: "recipe-page", failed: "stored_data_incomplete" };
    await Promise.all(
      unread.map(async (url) => {
        const started = Date.now();
        try {
          const markdown = await deps.providers.markdown(url);
          await save(
            "recipe-page",
            { url, markdown },
            { item: url, ms: Date.now() - started },
          );
        } catch (error) {
          const n = (tries.get(url) ?? 0) + 1;
          if (!(error instanceof TransientReadError) || n >= MAX_PAGE_TRIES)
            await save(
              "recipe-page",
              { url, markdown: null },
              { item: url, ms: Date.now() - started },
            );
          else
            await save(
              "recipe-page-try",
              { tries: n },
              { item: `${url}#${n}` },
            );
        }
      }),
    );
    return { did: `recipe-page ${unread.length}` };
  }

  // 3. The evidence pack.
  const parsed: Record<string, ParsedClinic[] | null> = {};
  for (const r of await listRecords<{ parsed: ParsedClinic[] | null }>(
    db,
    orderId,
    "recipe-parse",
  ))
    parsed[r.item] = r.body.parsed;
  const pages = pick.urls.map((u) => ({
    url: u,
    markdown: read.get(u)?.markdown ?? null,
  }));
  const pack: EvidencePack = buildRecipeEvidence({
    clinicName: input.intake.name,
    area: input.intake.area.name,
    website: input.intake.website,
    askedOn: input.askedOn,
    // The day the pages were read (the first saved page), not the day the
    // pack is built: an order run from a stored one copies the pages with
    // their times (Spec 032 R-13).
    readOn: ((await firstRecordAt(db, orderId, "recipe-page")) ?? deps.now())
      .toISOString()
      .slice(0, 10),
    ownPattern: input.brands.own,
    brands: input.brands.brands,
    questions: input.questions,
    chatgpt: input.chatgpt,
    google: input.google,
    parsed,
    pages,
    profiles: input.profiles,
    siteMap: input.siteMap.map(normalUrl),
    intake: input.intakeText,
  });
  await save("recipe-evidence", pack);
  return { did: "recipe-evidence" };
}
