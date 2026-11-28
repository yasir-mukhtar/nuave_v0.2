/**
 * Spec 029 Part A: the data steps of a new-pipeline order, one piece of work
 * per scheduler step. What comes next is read from the order's saved records
 * (`clinic_records`), so a step that dies midway is simply done again on the
 * next run, and nothing saved is ever changed.
 *
 * Order of work:
 * 1. the site map, and the pages to read (up to 100, the area's pages first);
 * 2. the pages, ten per step, each with and without JavaScript;
 * 3. the site facts (code);
 * 4. the 18 questions (GLM 5.3 FlashX, checked by code, one rewrite);
 * 5. the asks: one question per step, 5 times on ChatGPT and 5 on Google;
 * 6. the brands (the analyst), then the counts (code);
 * 7. search volume, business profiles, and the partner logos (Qwen 4 Max);
 * then the order moves on to the report steps (Part B).
 */
import type { CheckSend, CheckSource } from "../checks/send";
import { chatgptCheckBody } from "../checks/chatgpt";
import { googleCheckBody } from "../checks/google";
import { SpendCapError } from "../spending/provider-spend";
import type { SpendDb } from "../spending/spend-ledger";
import { namesInAnswers, parseBrandAnswer, brandPrompt } from "./brands";
import {
  countFacts,
  type Ask,
  type BrandPattern,
  type ChatgptRaw,
  type ClinicIdentity,
  type CountedFacts,
  type GoogleRaw,
  type ReportQuestion,
} from "./count";
import type { ClinicIntake } from "./intake";
import { CHECKER_MODEL, WRITER_MODEL, type ClinicProviders } from "./providers";
import { checkQuestions, jsonFromAnswer, questionPrompt } from "./questions";
import { getRecord, listRecords, putRecord, recordItems } from "./records";
import { siteFacts, textFromHtml, type SiteFacts } from "./site-facts";

export const MAX_SITE_PAGES = 100;
export const PAGES_PER_STEP = 10;
export const ASKS_PER_QUESTION = 5;
/** Tries per ask: the first and two retries (R-06). */
export const MAX_ASK_TRIES = 3;
/** R-06: more than one in ten asks missing stops the order. */
export const MAX_MISSING_SHARE = 0.1;
const MAX_MODEL_TRIES = 2;
/** Firecrawl's limit on pages read at once on this plan. */
const RENDER_CONCURRENCY = 2;
/** Competitors looked up for search volume and business profiles. */
const TOP_COMPETITORS = 5;
/** Words whose presence on the site the report states. */
export const WORDS_TO_CHECK = [
  "harga",
  "biaya",
  "asuransi",
  "BPJS",
  "cicilan",
  "promo",
  "reservasi",
  "booking",
  "jadwal dokter",
];

export type ClinicStepDeps = {
  db: SpendDb;
  now: () => Date;
  providers: ClinicProviders;
  /** The runner's check sender (live: DataForSEO; synthetic: labelled). */
  send: (input: {
    source: CheckSource;
    body: Record<string, unknown>;
    ordinal: number;
    attempt: number;
    names: readonly string[];
  }) => Promise<CheckSend>;
  /** Keeps the order's lease while a long piece runs; false: stop. */
  renew: () => Promise<boolean>;
};

export type ClinicStepResult =
  | { kind: "progress"; did: string }
  | { kind: "data_done" }
  | { kind: "failed"; code: string };

type PageRecord = {
  url: string;
  plain: string | null;
  rendered: string | null;
};

const ARTICLE =
  /\/(blog|blogs|artikel|article|articles|news|berita|post|posts|tips|edukasi)(\/|$)|\/\d{4}\/\d{2}\//i;
const SKIP =
  /\/(tag|tags|category|categories|kategori|author|feed|wp-json|wp-content|wp-admin|cart|checkout|login|search|cari)(\/|$)|\/page\/\d+|\?|\.(xml|pdf|jpe?g|png|gif|webp|svg|zip|docx?|xlsx?|mp4|css|js)$/i;
const KEY_PAGE =
  /harga|biaya|tarif|price|asuransi|insurance|rekanan|partner|kontak|contact|hubungi|jadwal|dokter|doctor|layanan|service|treatment|perawatan|cabang|lokasi|location|branch|tentang|about|profil|promo|faq|booking|reservasi/i;

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
}

function normalizeUrl(url: string): string | null {
  try {
    const u = new URL(url);
    u.hash = "";
    if (!/^https?:$/.test(u.protocol)) return null;
    return u.toString();
  } catch {
    return null;
  }
}

/** R-03, R-02b: the pages to read, at most 100: the start page, the area's
 * pages, the pages that say what the clinic offers and costs, other pages,
 * then articles. */
export function pickPages(
  links: string[],
  website: string,
  areaName: string,
): string[] {
  const host = hostOf(website);
  const areaSlug = areaName.toLowerCase().replace(/\s+/g, "-");
  const areaWord = areaName.toLowerCase().split(/\s+/).pop() ?? areaSlug;
  const seen = new Set<string>();
  const tiers: string[][] = [[], [], [], [], []];
  const start = normalizeUrl(website);
  if (start) {
    seen.add(start.replace(/\/$/, ""));
    tiers[0].push(start);
  }
  for (const raw of links) {
    const url = normalizeUrl(raw);
    if (!url || hostOf(url) !== host || SKIP.test(url)) continue;
    const key = url.replace(/\/$/, "");
    if (seen.has(key)) continue;
    seen.add(key);
    const path = decodeURIComponent(new URL(url).pathname).toLowerCase();
    if (ARTICLE.test(url)) tiers[4].push(url);
    else if (path.includes(areaSlug) || path.includes(areaWord))
      tiers[1].push(url);
    else if (KEY_PAGE.test(path)) tiers[2].push(url);
    else tiers[3].push(url);
  }
  return tiers.flat().slice(0, MAX_SITE_PAGES);
}

/** Runs `work` on each item, at most `limit` at once. */
async function pool<T, R>(
  items: T[],
  limit: number,
  work: (item: T) => Promise<R>,
): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await work(items[i]);
      }
    }),
  );
  return out;
}

const pad = (n: number) => String(n).padStart(3, "0");

function titleOf(html: string | null): string {
  return (html?.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "")
    .replace(/\s+/g, " ")
    .trim();
}

export function clinicIdentity(
  intake: ClinicIntake,
  ownPattern: string,
): ClinicIdentity {
  return {
    name: intake.name,
    brandPattern: ownPattern,
    domain: hostOf(intake.website),
  };
}

/** One scheduler step of the data phase. */
export async function clinicDataStep(
  deps: ClinicStepDeps,
  orderId: string,
  intake: ClinicIntake,
): Promise<ClinicStepResult> {
  const { db } = deps;
  const save = (
    kind: string,
    body: unknown,
    extra: { item?: string; costUsd?: number; ms?: number } = {},
  ) => putRecord(db, { orderId, kind, body, now: deps.now(), ...extra });

  // 1. The site map and the pages to read.
  const map = await getRecord<{ pages: string[] }>(db, orderId, "site-map");
  if (!map) {
    const started = Date.now();
    const links = await deps.providers.siteMap(intake.website).catch(() => []);
    const pages = pickPages(links, intake.website, intake.area.name);
    await save(
      "site-map",
      { links: links.length, pages },
      { ms: Date.now() - started },
    );
    return { kind: "progress", did: "site-map" };
  }

  // 2. The pages, ten per step.
  const saved = new Set(await recordItems(db, orderId, "page"));
  const todo = map.pages
    .map((url, i) => ({ url, item: pad(i) }))
    .filter((p) => !saved.has(p.item));
  if (todo.length) {
    const batch = todo.slice(0, PAGES_PER_STEP);
    const started = Date.now();
    const plain = Promise.all(batch.map((p) => deps.providers.plain(p.url)));
    const rendered = pool(batch, RENDER_CONCURRENCY, (p) =>
      deps.providers.rendered(p.url).catch(() => null),
    );
    const [plains, renders] = await Promise.all([plain, rendered]);
    if (!(await deps.renew())) return { kind: "progress", did: "lease-lost" };
    for (const [i, p] of batch.entries()) {
      const record: PageRecord = {
        url: p.url,
        plain: plains[i],
        rendered: renders[i] === null ? null : textFromHtml(renders[i]!),
      };
      await save("page", record, { item: p.item, ms: Date.now() - started });
    }
    return { kind: "progress", did: `pages ${batch.length}` };
  }

  // 3. The site facts.
  let facts = await getRecord<SiteFacts>(db, orderId, "site-facts");
  const pages = async () =>
    (await listRecords<PageRecord>(db, orderId, "page")).map((r) => r.body);
  if (!facts) {
    const all = await pages();
    const keyOf = (url: string) =>
      url.replace(/^https?:\/\//, "").replace(/[^a-z0-9]+/gi, "_");
    facts = siteFacts(
      all
        .filter((p) => p.plain)
        .map((p) => ({ key: keyOf(p.url), html: p.plain! })),
      all
        .filter((p) => p.rendered)
        .map((p) => ({ key: keyOf(p.url), text: p.rendered! })),
      WORDS_TO_CHECK,
    );
    const unread = all.filter((p) => !p.plain && !p.rendered).map((p) => p.url);
    await save("site-facts", { ...facts, unread });
  }

  // 4. The 18 questions.
  const questionRecord = await getRecord<{ questions: ReportQuestion[] }>(
    db,
    orderId,
    "questions",
  );
  if (!questionRecord) {
    const tries = await recordItems(db, orderId, "questions-try");
    if (tries.length >= MAX_MODEL_TRIES)
      return { kind: "failed", code: "questions_invalid" };
    const all = await pages();
    const home = all[0];
    const prompt = questionPrompt({
      name: intake.name,
      area: intake.area,
      pages: all.map((p) => ({ url: p.url, title: titleOf(p.plain) })),
      homeText: home?.rendered ?? (home?.plain ? textFromHtml(home.plain) : ""),
    });
    const started = Date.now();
    const answer = await deps.providers.chat({
      model: WRITER_MODEL,
      system: prompt.system,
      user: prompt.user,
      maxTokens: 4_000,
      stage: "observation",
      purpose: "questions",
    });
    const check = checkQuestions(jsonFromAnswer(answer.text), intake);
    await save(
      "questions-try",
      { answer: answer.text, problems: check.ok ? [] : check.problems },
      {
        item: String(tries.length + 1),
        costUsd: answer.costUsd,
        ms: Date.now() - started,
      },
    );
    if (check.ok) await save("questions", { questions: check.questions });
    return { kind: "progress", did: "questions" };
  }
  const questions = questionRecord.questions;

  // 5. The asks: one question per step, 5 times on each source.
  const done = {
    chatgpt: new Set(await recordItems(db, orderId, "ask-chatgpt")),
    google: new Set(await recordItems(db, orderId, "ask-google")),
  };
  const failures = await recordItems(db, orderId, "ask-fail");
  const triesOf = (source: CheckSource, item: string) =>
    failures.filter((f) => f.startsWith(`${source}:${item}:`)).length;
  for (const [index, q] of questions.entries()) {
    const due: Array<{ source: CheckSource; item: string; attempt: number }> =
      [];
    for (let r = 1; r <= ASKS_PER_QUESTION; r++)
      for (const source of ["chatgpt", "google"] as const) {
        const item = `${q.code}-${r}`;
        if (!done[source].has(item))
          due.push({ source, item, attempt: triesOf(source, item) + 1 });
      }
    if (!due.length) continue;
    const results = await Promise.allSettled(
      due.map((d) =>
        deps.send({
          source: d.source,
          body:
            d.source === "chatgpt"
              ? chatgptCheckBody(q.text)
              : googleCheckBody(q.text, intake.area.googleLocationCode),
          // Synthetic answers vary by ordinal; asks of one question differ.
          ordinal: index * ASKS_PER_QUESTION + Number(d.item.split("-")[1]),
          attempt: d.attempt,
          names: [intake.name],
        }),
      ),
    );
    if (!(await deps.renew())) return { kind: "progress", did: "lease-lost" };
    for (const [i, settled] of results.entries()) {
      const d = due[i];
      if (settled.status === "rejected") {
        const error = settled.reason;
        if (error instanceof SpendCapError && error.reason === "order_limit")
          return { kind: "failed", code: "order_limit" };
        // Refused before sending: nothing spent, the same try comes again.
        if (error instanceof SpendCapError) continue;
      }
      const send = settled.status === "fulfilled" ? settled.value : null;
      if (send?.outcome === "ok" && send.result) {
        await save(
          `ask-${d.source}`,
          { result: send.result },
          {
            item: d.item,
            costUsd: send.costUsd,
            ms: send.completedAt.getTime() - send.startedAt.getTime(),
          },
        );
        continue;
      }
      await save(
        "ask-fail",
        {
          outcome: send?.outcome ?? "error",
          status: send?.statusCode ?? null,
          error:
            send?.transportError ??
            (settled.status === "rejected" ? String(settled.reason) : null),
        },
        {
          item: `${d.source}:${d.item}:${d.attempt}`,
          costUsd: send?.costUsd ?? 0,
        },
      );
      if (d.attempt >= MAX_ASK_TRIES)
        await save(`ask-${d.source}`, { result: null }, { item: d.item });
    }
    return { kind: "progress", did: `asks ${q.code}` };
  }

  const chatgptAsks = await asksOf<ChatgptRaw>(db, orderId, "chatgpt");
  const googleAsks = await asksOf<GoogleRaw>(db, orderId, "google");
  const all = [...chatgptAsks, ...googleAsks];
  const missing = all.filter((a) => a.result === null).length;
  if (missing > all.length * MAX_MISSING_SHARE)
    return { kind: "failed", code: "clinic_data_missing" };

  // 6. The brands, then the counts.
  let brands = await getRecord<{ own: string; brands: BrandPattern[] }>(
    db,
    orderId,
    "brands",
  );
  if (!brands) {
    const tries = await recordItems(db, orderId, "brands-try");
    if (tries.length >= MAX_MODEL_TRIES)
      return { kind: "failed", code: "brands_invalid" };
    const names = namesInAnswers(
      chatgptAsks.map((a) => a.result),
      googleAsks.map((a) => a.result),
    );
    const prompt = brandPrompt({
      clinicName: intake.name,
      areaName: intake.area.name,
      names,
    });
    const started = Date.now();
    const answer = await deps.providers.analyst({
      system: prompt.system,
      user: prompt.user,
      maxTokens: 16_000,
      stage: "observation",
      purpose: "brands",
    });
    const check = parseBrandAnswer(answer.text, intake.name);
    await save(
      "brands-try",
      {
        names: names.length,
        answer: answer.text,
        problems: check.ok ? [] : check.problems,
      },
      {
        item: String(tries.length + 1),
        costUsd: answer.costUsd,
        ms: Date.now() - started,
      },
    );
    if (!check.ok) return { kind: "progress", did: "brands-retry" };
    brands = { own: check.own, brands: check.brands };
    await save("brands", { ...brands, dropped: check.dropped });
  }

  let counted = await getRecord<{ facts: CountedFacts }>(db, orderId, "counts");
  if (!counted) {
    const result = countFacts(
      clinicIdentity(intake, brands.own),
      brands.brands,
      questions,
      chatgptAsks,
      googleAsks,
    );
    counted = { facts: result.facts };
    await save("counts", result);
  }

  // 7. Search volume, business profiles, partner logos.
  const competitors = topCompetitors(counted.facts, brands);
  if (!(await getRecord(db, orderId, "search-volume"))) {
    const keywords = [intake.name, ...competitors].map((k) => k.toLowerCase());
    const started = Date.now();
    const read = await deps.providers.searchVolume(
      keywords,
      intake.area.googleLocationCode,
    );
    await save("search-volume", read.rows, {
      costUsd: read.costUsd,
      ms: Date.now() - started,
    });
    return { kind: "progress", did: "search-volume" };
  }
  if (!(await getRecord(db, orderId, "profiles"))) {
    const started = Date.now();
    const names = [intake.name, ...competitors];
    const read = await Promise.all(
      names.map((n) =>
        deps.providers
          .businessInfo(
            `${n} ${intake.area.name}`,
            intake.area.googleLocationCode,
          )
          .catch(() => ({ result: null, costUsd: 0 })),
      ),
    );
    await save(
      "profiles",
      names.map((n, i) => ({ name: n, own: i === 0, profile: read[i].result })),
      {
        costUsd: read.reduce((s, r) => s + r.costUsd, 0),
        ms: Date.now() - started,
      },
    );
    return { kind: "progress", did: "profiles" };
  }
  if (!(await getRecord(db, orderId, "logos"))) {
    const series = Object.entries(facts.partnerLogos)[0];
    if (!series) {
      await save("logos", { none: true });
    } else {
      const [pageKey, logos] = series;
      const base =
        map.pages.find(
          (u) =>
            u.replace(/^https?:\/\//, "").replace(/[^a-z0-9]+/gi, "_") ===
            pageKey,
        ) ?? intake.website;
      const urls = logos.images
        .map((src) => {
          try {
            return new URL(src, base).toString();
          } catch {
            return null;
          }
        })
        .filter((u): u is string => !!u)
        .slice(0, 30);
      const started = Date.now();
      const answer = await deps.providers.chat({
        model: CHECKER_MODEL,
        user: [
          {
            type: "text",
            text:
              "Gambar-gambar ini diambil dari bagian mitra atau asuransi di situs sebuah klinik gigi. " +
              "Untuk setiap gambar, sebutkan nama perusahaan pada logonya dan jenisnya (asuransi, pembayaran, cicilan, lainnya). " +
              'Kalau tidak terbaca dengan yakin, tulis "tidak terbaca". ' +
              'Jawab hanya JSON: {"logo":[{"urutan":1,"nama":"...","jenis":"...","yakin":true}]}',
          },
          ...urls.map((url) => ({
            type: "image_url" as const,
            image_url: { url },
          })),
        ],
        maxTokens: 3_000,
        stage: "observation",
        purpose: "logos",
      });
      await save(
        "logos",
        {
          page: pageKey,
          images: urls,
          answer: answer.text,
          read: jsonFromAnswer(answer.text),
        },
        { costUsd: answer.costUsd, ms: Date.now() - started },
      );
    }
    return { kind: "progress", did: "logos" };
  }

  return { kind: "data_done" };
}

async function asksOf<T>(
  db: SpendDb,
  orderId: string,
  source: CheckSource,
): Promise<Ask<T>[]> {
  return (
    await listRecords<{ result: T | null }>(db, orderId, `ask-${source}`)
  ).map((r) => {
    const [code, repeat] = r.item.split("-");
    return { code, repeat: Number(repeat), result: r.body.result };
  });
}

/** The most-named competitors without the clinic's name, in ChatGPT and the
 * Google map pack together. */
export function topCompetitors(
  facts: CountedFacts,
  brands: { own: string; brands: BrandPattern[] },
): string[] {
  const own = brands.brands.find((b) => b.pattern === brands.own)?.brand;
  const score = new Map<string, number>();
  for (const [b, n] of [
    ...facts.chatgpt.brandsUnnamed,
    ...facts.google.brandsMap,
  ])
    if (b !== own) score.set(b, (score.get(b) ?? 0) + n);
  return [...score.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, TOP_COMPETITORS)
    .map(([b]) => b);
}
