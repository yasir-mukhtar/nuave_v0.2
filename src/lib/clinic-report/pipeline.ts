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
 * 8. Spec 031 recipes: the parses, pages and evidence pack;
 * 9. Spec 032 `fakta`: the case freeze, budget gate, name forms and fact
 *    book (`fakta-case.ts`);
 * then the order moves on to the report steps (Part B).
 */
import type { CheckSend, CheckSource } from "../checks/send";
import { chatgptCheckBody } from "../checks/chatgpt";
import { googleCheckBody } from "../checks/google";
import { SpendCapError } from "../spending/provider-spend";
import type { SpendDb } from "../spending/spend-ledger";
import {
  brandPrompt,
  namesInAnswers,
  parseBrandAnswer,
  withNameVariants,
} from "./brands";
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
import { orderRoomUsd } from "../spending/spend-ledger";
import { faktaStoredOrderNeedUsd } from "./call-table";
import { faktaCaseStep } from "./fakta-case";
import { intakeAnswersText, usesE5Steps, type ClinicIntake } from "./intake";
import type { NameFormClassifier } from "./name-forms";
import {
  CHECKER_MODEL,
  TransientReadError,
  WRITER_MODEL,
  type ClinicProviders,
} from "./providers";
import {
  checkQuestions,
  frozenQuestions,
  jsonFromAnswer,
  questionPrompt,
} from "./questions";
import { recipeDataStep } from "./recipe-data";
import { regionHolds } from "./region";
import {
  firstRecordAt,
  getRecord,
  listRecords,
  putRecord,
  recordItems,
} from "./records";
import { pageKey, siteFacts, textFromHtml, type SiteFacts } from "./site-facts";

export const MAX_SITE_PAGES = 100;
/** Two at a time, each with one retry: about three rounds a step. */
export const PAGES_PER_STEP = 6;
export const ASKS_PER_QUESTION = 5;
/** The pause between two Google asks in one step. */
export const GOOGLE_ASK_GAP_MS = 3_000;
/** Google asks per step, each of a different question. */
export const GOOGLE_ASKS_PER_STEP = 5;
/** Google gets one more try: its refusals pass after a minute or so. */
export const MAX_GOOGLE_TRIES = 4;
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
  /** Pause between Google asks (tests pass a no-op). */
  sleep?: (ms: number) => Promise<void>;
  /** Spec 032 R-03: the name form classifier (default: the model). */
  classifyNames?: NameFormClassifier;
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
    let path = new URL(url).pathname.toLowerCase();
    try {
      path = decodeURIComponent(path);
    } catch {
      // A malformed escape ("/promo-50%-off") is read as written.
    }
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

/** Most of a saved page's HTML that the site facts can use. */
const MAX_PAGE_HTML_CHARS = 400_000;
const MAX_PAGE_TEXT_CHARS = 100_000;

/**
 * A page's HTML without what the site facts never read: scripts (except
 * structured data), styles, inline SVG drawings and comments. WordPress
 * pages shrink several times over, so 100 pages stay well inside the
 * Worker's memory when the site facts read them together.
 */
export function compactHtml(html: string): string {
  return html
    .replace(/<script\b(?![^>]*ld\+json)[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<(style|svg)\b[^>]*>[\s\S]*?<\/\1>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .slice(0, MAX_PAGE_HTML_CHARS);
}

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
  // Spec 032 R-13: an order run from a stored one never reads the site or
  // asks again. A missing piece sends it to the founder, before any call.
  const stored = (await getRecord(db, orderId, "source-order")) !== null;
  const map = await getRecord<{ pages: string[] }>(db, orderId, "site-map");
  if (!map) {
    if (stored) return STORED_INCOMPLETE;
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

  // 2. The pages, a few per step, two at a time (Firecrawl's limit). Each
  // page is saved as soon as it is read and the lease renewed, so a slow
  // site loses nothing to a lease that ran out.
  const saved = new Set(await recordItems(db, orderId, "page"));
  const todo = map.pages
    .map((url, i) => ({ url, item: pad(i) }))
    .filter((p) => !saved.has(p.item));
  if (todo.length) {
    if (stored) return STORED_INCOMPLETE;
    const batch = todo.slice(0, PAGES_PER_STEP);
    let lost = false;
    await pool(batch, RENDER_CONCURRENCY, async (p) => {
      if (lost) return;
      const started = Date.now();
      // A busy or failing Firecrawl (429, 5xx, network) is tried once
      // more; a page it answered as missing is not (it would cost again).
      const RETRY = Symbol("retry");
      const render = () =>
        deps.providers
          .rendered(p.url)
          .catch((e: unknown) =>
            e instanceof TransientReadError ? RETRY : null,
          );
      const [plain, first] = await Promise.all([
        deps.providers.plain(p.url),
        render(),
      ]);
      const second = first === RETRY ? await render() : first;
      const rendered = second === RETRY ? null : second;
      if (!(await deps.renew())) {
        lost = true;
        return;
      }
      const record: PageRecord = {
        url: p.url,
        plain: plain === null ? null : compactHtml(plain),
        rendered:
          rendered === null
            ? null
            : textFromHtml(rendered).slice(0, MAX_PAGE_TEXT_CHARS),
      };
      await save("page", record, { item: p.item, ms: Date.now() - started });
    });
    return {
      kind: "progress",
      did: lost ? "lease-lost" : `pages ${batch.length}`,
    };
  }

  // 3. The site facts.
  let facts = await getRecord<SiteFacts>(db, orderId, "site-facts");
  const pages = async () =>
    (await listRecords<PageRecord>(db, orderId, "page")).map((r) => r.body);
  if (!facts) {
    const all = await pages();
    const keyOf = pageKey;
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
    const noJavaScriptView = all
      .filter((p) => p.plain && !p.rendered)
      .map((p) => p.url);
    // The compact page list every later step reads instead of the pages.
    await save(
      "site-pages",
      all.map((p) => ({
        url: p.url,
        title: titleOf(p.plain),
        text: (p.rendered ?? (p.plain ? textFromHtml(p.plain) : ""))
          .replace(/\s+/g, " ")
          .slice(0, 1_200),
      })),
    );
    await save("site-facts", {
      ...facts,
      unread,
      unrendered: noJavaScriptView,
    });
    return { kind: "progress", did: "site-facts" };
  }

  // 4. The 18 questions.
  const questionRecord = await getRecord<{ questions: ReportQuestion[] }>(
    db,
    orderId,
    "questions",
  );
  if (!questionRecord && stored) return STORED_INCOMPLETE;
  if (!questionRecord && usesE5Steps(intake)) {
    // Spec 031: the region guard, then the frozen panel (no model call).
    const guard = regionHolds({
      area: intake.area,
      siteMap: map.pages,
      pages:
        (await getRecord<Array<{ url: string; title?: string; text?: string }>>(
          db,
          orderId,
          "site-pages",
        )) ?? [],
    });
    if (guard.hold) {
      await save("region-hold", guard);
      return { kind: "failed", code: "region_mismatch" };
    }
    await save("questions", {
      questions: frozenQuestions({
        name: intake.name,
        area: intake.area.name,
        services: intake.answers?.services,
      }),
      frozen: true,
    });
    return { kind: "progress", did: "questions" };
  }
  if (!questionRecord) {
    const tries = await listRecords<{ problems: string[] }>(
      db,
      orderId,
      "questions-try",
    );
    if (tries.length >= MAX_MODEL_TRIES)
      return { kind: "failed", code: "questions_invalid" };
    const summary =
      (await getRecord<Array<{ url: string; title: string; text: string }>>(
        db,
        orderId,
        "site-pages",
      )) ?? [];
    const home = summary[0]
      ? await getRecord<PageRecord>(db, orderId, "page", pad(0))
      : null;
    const prompt = questionPrompt({
      name: intake.name,
      area: intake.area,
      pages: summary.map((p) => ({ url: p.url, title: p.title })),
      homeText:
        home?.rendered ??
        (home?.plain ? textFromHtml(home.plain) : (summary[0]?.text ?? "")),
      problems: tries.at(-1)?.body.problems,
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

  // 5. The asks: 5 times on each source.
  // ChatGPT: one question per step, its 5 asks at once.
  // Google: DataForSEO's live Google search refuses the same search repeated
  // within about a minute ("Internal SE Server Error", 40101; seen on the
  // first live orders, 2026-11-29, in order and a few seconds apart too). So
  // each step sends one ask of up to 5 different questions, one after
  // another: every question's first ask, then every question's second, and
  // so on. An ask that failed goes behind the ones not yet tried, so the
  // same search comes back only minutes later.
  const done = {
    chatgpt: new Set(await recordItems(db, orderId, "ask-chatgpt")),
    google: new Set(await recordItems(db, orderId, "ask-google")),
  };
  const failures = await recordItems(db, orderId, "ask-fail");
  const triesOf = (source: CheckSource, item: string) =>
    failures.filter((f) => f.startsWith(`${source}:${item}:`)).length;
  type Due = {
    source: CheckSource;
    item: string;
    attempt: number;
    index: number;
  };
  const chatgptIndex = questions.findIndex((q) =>
    Array.from(
      { length: ASKS_PER_QUESTION },
      (_, r) => `${q.code}-${r + 1}`,
    ).some((item) => !done.chatgpt.has(item)),
  );
  const due: Due[] = [];
  if (chatgptIndex >= 0) {
    const q = questions[chatgptIndex];
    for (let r = 1; r <= ASKS_PER_QUESTION; r++) {
      const item = `${q.code}-${r}`;
      if (!done.chatgpt.has(item))
        due.push({
          source: "chatgpt",
          item,
          attempt: triesOf("chatgpt", item) + 1,
          index: chatgptIndex,
        });
    }
  }
  const googleDue: Due[] = [];
  for (let r = 1; r <= ASKS_PER_QUESTION; r++)
    for (const [index, q] of questions.entries()) {
      const item = `${q.code}-${r}`;
      if (!done.google.has(item))
        googleDue.push({
          source: "google",
          item,
          attempt: triesOf("google", item) + 1,
          index,
        });
    }
  // Not yet tried first, then by round and question; one ask per question.
  googleDue.sort((a, b) => a.attempt - b.attempt);
  const picked = new Set<number>();
  for (const d of googleDue) {
    if (picked.size >= GOOGLE_ASKS_PER_STEP) break;
    if (picked.has(d.index)) continue;
    picked.add(d.index);
    due.push(d);
  }
  if (due.length) {
    if (stored) return STORED_INCOMPLETE;
    const ask = (d: Due) => {
      const q = questions[d.index];
      return deps.send({
        source: d.source,
        body:
          d.source === "chatgpt"
            ? chatgptCheckBody(q.text)
            : googleCheckBody(q.text, intake.area.googleLocationCode),
        // Synthetic answers vary by ordinal; asks of one question differ.
        ordinal: d.index * ASKS_PER_QUESTION + Number(d.item.split("-")[1]),
        attempt: d.attempt,
        names: [intake.name],
      });
    };
    const sleep =
      deps.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
    const googleChain: Array<Promise<CheckSend>> = [];
    let previous: Promise<unknown> = Promise.resolve();
    for (const d of due) {
      if (d.source !== "google") continue;
      const first = googleChain.length === 0;
      const next = previous
        .catch(() => undefined)
        .then(async () => {
          if (!first) await sleep(GOOGLE_ASK_GAP_MS);
          return ask(d);
        });
      googleChain.push(next);
      previous = next;
    }
    let g = 0;
    const results = await Promise.allSettled(
      due.map((d) => (d.source === "google" ? googleChain[g++] : ask(d))),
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
      if (
        d.attempt >= (d.source === "google" ? MAX_GOOGLE_TRIES : MAX_ASK_TRIES)
      )
        await save(`ask-${d.source}`, { result: null }, { item: d.item });
    }
    return { kind: "progress", did: `asks ${due.length}` };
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
    // Spec 032 R-10: a fakta order checks its room before its first model
    // call after the data (the brands), so an order from stored data with
    // too little room waits before it spends anything. By the stored
    // recipe: this is the fakta report half's need, never another recipe's
    // (a gold recipe order has its own gate at the case freeze).
    if (intake.recipe === "fakta") {
      const short = await roomShort(db, orderId);
      if (short) {
        await save("report-budget-short", short, {
          item: deps.now().toISOString(),
        });
        return { kind: "failed", code: "budget_short" };
      }
    }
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
    // Spec 031: a recipe order also counts "Klinik Gigi <name>".
    if (usesE5Steps(intake)) brands = withNameVariants(brands, intake.name);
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
  // These three are extra data: a provider error is saved as missing data
  // (the report says "tidak ada data"), never a reason to fail the order.
  if (!(await getRecord(db, orderId, "search-volume"))) {
    if (stored) return STORED_INCOMPLETE;
    const keywords = [
      ...new Set(
        [intake.name, ...competitors].map(searchKeyword).filter(Boolean),
      ),
    ];
    const started = Date.now();
    try {
      const read = await deps.providers.searchVolume(
        keywords,
        intake.area.googleLocationCode,
      );
      await save("search-volume", read.rows, {
        costUsd: read.costUsd,
        ms: Date.now() - started,
      });
    } catch (error) {
      await save(
        "search-volume",
        { error: errorText(error), keywords },
        { ms: Date.now() - started },
      );
    }
    return { kind: "progress", did: "search-volume" };
  }
  if (!(await getRecord(db, orderId, "profiles"))) {
    if (stored) return STORED_INCOMPLETE;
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
    if (stored) return STORED_INCOMPLETE;
    const series = Object.entries(facts.partnerLogos)[0];
    const urls = series
      ? logoUrls(series[0], series[1].images, map.pages, intake.website)
      : [];
    if (!urls.length) {
      await save("logos", { none: true, found: series ? series[1].count : 0 });
    } else {
      const started = Date.now();
      try {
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
            page: series![0],
            images: urls,
            answer: answer.text,
            read: jsonFromAnswer(answer.text),
          },
          { costUsd: answer.costUsd, ms: Date.now() - started },
        );
      } catch (error) {
        await save(
          "logos",
          { page: series![0], images: urls, error: errorText(error) },
          { ms: Date.now() - started },
        );
      }
    }
    return { kind: "progress", did: "logos" };
  }

  // 8. Spec 031: the E5 recipe's parses, pages and evidence pack.
  if (usesE5Steps(intake)) {
    const step = await recipeDataStep(deps, {
      orderId,
      intake,
      questions,
      chatgpt: chatgptAsks,
      google: googleAsks,
      brands,
      sitePages:
        (await getRecord<Array<{ url: string; text?: string }>>(
          db,
          orderId,
          "site-pages",
        )) ?? [],
      siteMap: map.pages,
      stored,
      profiles:
        (await getRecord<
          Array<{
            name: string;
            own: boolean;
            profile: Record<string, unknown> | null;
          }>
        >(db, orderId, "profiles")) ?? [],
      intakeText: intakeAnswersText(intake.answers, intake.area.name),
      // The day the answers were asked, not the day the pack is built.
      askedOn: ((await firstRecordAt(db, orderId, "ask-chatgpt")) ?? deps.now())
        .toISOString()
        .slice(0, 10),
    });
    if (step?.failed) return { kind: "failed", code: step.failed };
    if (step) return { kind: "progress", did: step.did };
  }

  // 9. Spec 032: the fakta case freeze, budget gate, name forms and fact
  // book. The fakta report half follows (`faktaReportStep`, PR E5b). A
  // gold recipe ("emas") order runs the same four steps before its own
  // report half (`langkahEmas`, routed by the runner), with its own need
  // at the budget gate.
  if (intake.recipe === "fakta" || intake.recipe === "emas") {
    const step = await faktaCaseStep(
      {
        db,
        now: deps.now,
        providers: deps.providers,
        classify: deps.classifyNames,
      },
      { orderId, intake },
    );
    if (step?.failed) return { kind: "failed", code: step.failed };
    if (step) return { kind: "progress", did: step.did };
  }

  return { kind: "data_done" };
}

/** Spec 032 R-13: a stored order lacks a record the data steps need. */
const STORED_INCOMPLETE: ClinicStepResult = {
  kind: "failed",
  code: "stored_data_incomplete",
};

/** Spec 032 R-10: the order's room against the brand grouping (with one
 * retry) and the report half (`faktaStoredOrderNeedUsd`, PR E5c); null when
 * it is enough (or the order has no hold). */
async function roomShort(
  db: SpendDb,
  orderId: string,
): Promise<{ needUsd: number; roomUsd: number } | null> {
  const needUsd = faktaStoredOrderNeedUsd();
  const roomUsd = await orderRoomUsd(db, orderId);
  return roomUsd !== null && roomUsd < needUsd ? { needUsd, roomUsd } : null;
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

const errorText = (error: unknown) =>
  error instanceof Error
    ? `${error.name}: ${error.message}`.slice(0, 300)
    : "unknown error";

/** A name as Google Ads accepts it: letters, digits and spaces only, at
 * most 10 words and 80 characters. */
export function searchKeyword(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .slice(0, 10)
    .join(" ")
    .slice(0, 80)
    .trim();
}

/** Logo images Qwen can open: web addresses of raster images on the page
 * (an SVG or an inline placeholder is left out). */
export function logoUrls(
  pageKey: string,
  images: string[],
  pages: string[],
  website: string,
): string[] {
  const base =
    pages.find(
      (u) =>
        u.replace(/^https?:\/\//, "").replace(/[^a-z0-9]+/gi, "_") === pageKey,
    ) ?? website;
  const out: string[] = [];
  for (const src of images) {
    if (!src || src.startsWith("data:")) continue;
    let url: URL;
    try {
      url = new URL(src, base);
    } catch {
      continue;
    }
    if (!/^https?:$/.test(url.protocol) || /\.svg(\?|$)/i.test(url.pathname))
      continue;
    if (url.toString() === new URL(base).toString()) continue;
    if (!out.includes(url.toString())) out.push(url.toString());
  }
  return out.slice(0, 30);
}
