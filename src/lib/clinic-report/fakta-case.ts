/**
 * Spec 032 R-11, R-10, R-03, R-04: the start of the `fakta` report half, one
 * piece of work per scheduler step, after the data steps:
 *
 * 1. freeze the case: one `case-frozen` record listing the raw data records
 *    (kind and items) with a SHA-256 fingerprint of their bodies; later steps
 *    read the data only through `readFrozen`, which checks the fingerprint;
 * 2. the budget gate (R-10): when the order's room cannot cover the report
 *    half (measured costs plus one retry per call), the order waits for the
 *    founder (`budget_short`) before L1. A gold recipe ("emas") order runs
 *    these same four steps before its own report half, with its own need at
 *    this gate (`emasReportNeedUsd`);
 * 3. the name forms (R-03): code harvests, one model call classes, code
 *    builds the patterns (`name-forms.ts`); a classifier that keeps failing
 *    sends the order to the founder (`name_forms_failed`), never to failure
 *    (after three tries; a gold recipe order after two, then one more per
 *    Lanjutkan);
 * 4. the fact book (R-04), saved as `fact-book`.
 *
 * The whole case, brands included, is checked against its fingerprint when
 * the report half starts (before the name form call) and again after every
 * Lanjutkan (`caseStillFrozen`); a changed case stops the order with
 * `case_changed` before any model call.
 *
 * Since PR E5b the fakta report half (`fakta-report.ts`) follows; the E5
 * report half never runs for a fakta order.
 */
import { sha256Hex } from "../orders/link-secret";
import { SpendCapError } from "../spending/provider-spend";
import { orderRoomUsd, type SpendDb } from "../spending/spend-ledger";
import { emasReportNeedUsd, faktaReportNeedUsd } from "./call-table";
import type {
  Ask,
  BrandPattern,
  ChatgptRaw,
  GoogleRaw,
  ReportQuestion,
} from "./count";
import { answerText } from "./answer-text";
import {
  buildEvidenceTable,
  buildSearchIndex,
  type SearchIndex,
} from "./evidence-table";
import type { ProfileRow, ReadPage } from "./recipe-evidence";
import { textFromHtml } from "./site-facts";
import { buildFactBook, type FactBook, type NameForms } from "./fact-book";
import type { ClinicIntake } from "./intake";
import {
  buildNameForms,
  harvestNameFormsCounted,
  literalPattern,
  nameFormPrompt,
  nameTokens,
  readNameFormAnswer,
  type NameFormClass,
  type NameFormClassifier,
  type NameFormsRecord,
} from "./name-forms";
import { CHECKER_MODEL, type ClinicProviders } from "./providers";
import { getRecord, putRecord } from "./records";

/**
 * The raw data records of an order: what the provider and the site gave,
 * and the frozen questions. Spec 032 R-13 copies exactly these to an order
 * run from a stored one; everything made from them (brands, counts, the
 * evidence pack, name forms, the fact book, report steps) is made again.
 * `recipe-parse` is GLM's reading of the answers, kept as reading material,
 * never a source of numbers (R-13).
 */
export const RAW_DATA_KINDS = [
  "questions",
  "ask-chatgpt",
  "ask-google",
  "ask-fail",
  "page",
  "site-map",
  "site-pages",
  "site-facts",
  "profiles",
  "search-volume",
  "logos",
  "recipe-pages",
  "recipe-page",
  "recipe-parse",
] as const;

/** What the freeze fingerprints: the raw data, and the brand list the
 * fact book counts competitors with (made before the freeze, never copied
 * by R-13; a changed brand list would change the numbers). */
export const FROZEN_KINDS = [...RAW_DATA_KINDS, "brands"] as const;
export type FrozenKind = (typeof FROZEN_KINDS)[number];

/** Why an order stops when its frozen case changed (R-11). */
export const CASE_CHANGED = "case_changed";

/** R-14: a model call is tried at most this often before the order waits. */
export const MAX_NAME_FORM_TRIES = 3;

/**
 * The gold recipe ("emas"), by the founder's rule for it (decision 3 of 11
 * December 2026: one automatic technical retry, then Lanjutkan): the name
 * classifier is tried at most twice on its own, which is what the gold
 * recipe's budget gate counts (`EMAS_GATE_ROWS`: name forms, twice). Then
 * the order waits, and each Lanjutkan allows one more try, as `langkahEmas`
 * does for its own calls (Astra on #292). Fakta keeps `MAX_NAME_FORM_TRIES`.
 */
export const MAX_NAME_FORM_TRIES_EMAS = 2;
/** Gold recipe: the tries one Lanjutkan allows once the two are used. */
export const NAME_FORM_TRIES_PER_RESUME_EMAS = 1;

export type FrozenCase = {
  /** Per kind: its items in order and the fingerprint of their bodies. */
  kinds: Record<string, { items: string[]; sha256: string }>;
  /** The fingerprint of the whole case (the kinds' fingerprints). */
  sha256: string;
  frozenAt: string;
};

async function kindRows(db: SpendDb, orderId: string, kind: string) {
  const { results } = await db
    .prepare(
      `SELECT item, body, created_at FROM clinic_records
       WHERE order_id = ?1 AND kind = ?2 ORDER BY item`,
    )
    .bind(orderId, kind)
    .all<{ item: string; body: string; created_at: string }>();
  return results;
}

/** A kind's fingerprint: each record's item, saved time and body. The time
 * is in it because the report prints it (the day the answers were asked
 * and the pages read, Spec 032 R-13). */
async function kindPrint(
  rows: Array<{ item: string; body: string; created_at: string }>,
) {
  const parts: string[] = [];
  for (const r of rows)
    parts.push(
      `${r.item}\u0000${r.created_at}\u0000${await sha256Hex(r.body)}`,
    );
  return sha256Hex(parts.join("\u0001"));
}

/**
 * Gold recipe port, PR 9: the most body characters one read of a kind
 * brings in. A Worker has 128 MB for everything; one order's 100 crawled
 * pages were 22.5 million characters, which one read held at once (with
 * the copies made from it) and which the first paid order's isolate did
 * not survive. A record longer than this is read on its own.
 */
export const BACA_SEKALIGUS = 1_000_000;

/**
 * One kind's records read in item order, a few at a time (at most
 * `BACA_SEKALIGUS` body characters a read, or one record), each handed to
 * `perBaris` and then let go; and the kind's fingerprint, the same as
 * `kindPrint` gives for all its rows read at once. Null: no record. The
 * reads follow each other without a gap (each starts after the last item
 * of the one before; the last has no end). A record saved meanwhile is
 * read and changes the fingerprint when its item comes after the part
 * already read; otherwise it is missed, as one read would miss a record
 * saved just after it.
 */
export async function readKindInParts(
  db: SpendDb,
  orderId: string,
  kind: string,
  perBaris?: (row: { item: string; body: string; created_at: string }) => void,
): Promise<{ items: string[]; sha256: string } | null> {
  const { results: daftar } = await db
    .prepare(
      `SELECT item, LENGTH(body) AS n FROM clinic_records
       WHERE order_id = ?1 AND kind = ?2 ORDER BY item`,
    )
    .bind(orderId, kind)
    .all<{ item: string; n: number }>();
  if (!daftar.length) return null;
  const items: string[] = [];
  const parts: string[] = [];
  let sesudah: string | null = null;
  for (let i = 0; i < daftar.length;) {
    let j = i + 1;
    for (let n = daftar[i].n; j < daftar.length; j++) {
      n += daftar[j].n;
      if (n > BACA_SEKALIGUS) break;
    }
    const sampai = j < daftar.length ? daftar[j - 1].item : null;
    const batas = [
      ...(sesudah === null ? [] : [{ sql: "item > ?", v: sesudah }]),
      ...(sampai === null ? [] : [{ sql: "item <= ?", v: sampai }]),
    ];
    const { results } = await db
      .prepare(
        `SELECT item, body, created_at FROM clinic_records
         WHERE order_id = ?1 AND kind = ?2${batas
           .map((b, k) => ` AND ${b.sql}${k + 3}`)
           .join("")}
         ORDER BY item`,
      )
      .bind(orderId, kind, ...batas.map((b) => b.v))
      .all<{ item: string; body: string; created_at: string }>();
    for (const r of results) {
      items.push(r.item);
      parts.push(
        `${r.item}\u0000${r.created_at}\u0000${await sha256Hex(r.body)}`,
      );
      perBaris?.(r);
    }
    sesudah = sampai;
    i = j;
  }
  return { items, sha256: await sha256Hex(parts.join("\u0001")) };
}

/** The whole case's fingerprint from its kinds' (`caseFingerprint`). */
export async function wholePrint(kinds: FrozenCase["kinds"]): Promise<string> {
  return sha256Hex(
    Object.entries(kinds)
      .map(([kind, k]) => `${kind}\u0000${k.sha256}`)
      .join("\u0001"),
  );
}

/** The case as it stands now (one kind at a time, and each kind a few
 * records at a time, `readKindInParts`: 100 pages are never all held at
 * once). */
export async function caseFingerprint(
  db: SpendDb,
  orderId: string,
  now: Date,
): Promise<FrozenCase> {
  const kinds: FrozenCase["kinds"] = {};
  for (const kind of FROZEN_KINDS) {
    const k = await readKindInParts(db, orderId, kind);
    if (k) kinds[kind] = k;
  }
  return {
    kinds,
    sha256: await wholePrint(kinds),
    frozenAt: now.toISOString(),
  };
}

export class FrozenCaseError extends Error {
  /** `kind`: the record kinds that changed, as the message names them. */
  constructor(readonly kind: string) {
    super(`Spec 032 R-11: the frozen case changed (${kind}).`);
    this.name = "FrozenCaseError";
  }
}

/** One kind of the frozen case as saved (item, raw body, saved time, in
 * item order), after its fingerprint is checked. A kind the freeze did not
 * list reads as empty. The gold recipe's case reads these (`emas/kasus.ts`):
 * it needs the saved times, and the raw body to see a record that
 * `putRecord` cut. */
export async function readFrozenRows(
  db: SpendDb,
  orderId: string,
  frozen: FrozenCase,
  kind: FrozenKind,
): Promise<Array<{ item: string; body: string; created_at: string }>> {
  const listed = frozen.kinds[kind];
  const rows = listed ? await kindRows(db, orderId, kind) : [];
  if (listed && (await kindPrint(rows)) !== listed.sha256)
    throw new FrozenCaseError(kind);
  return rows;
}

/** One kind of the frozen case, after its fingerprint is checked. A kind
 * the freeze did not list reads as empty. */
export async function readFrozen<T>(
  db: SpendDb,
  orderId: string,
  frozen: FrozenCase,
  kind: FrozenKind,
): Promise<Array<{ item: string; body: T }>> {
  return (await readFrozenRows(db, orderId, frozen, kind)).map((r) => ({
    item: r.item,
    body: JSON.parse(r.body) as T,
  }));
}

function asks<T>(rows: Array<{ item: string; body: { result: T | null } }>) {
  return rows.map((r): Ask<T> => {
    const [code, repeat] = r.item.split("-");
    return { code, repeat: Number(repeat), result: r.body.result };
  });
}

/** The frozen inputs of the name forms and the fact book. */
export async function frozenAnswers(
  db: SpendDb,
  orderId: string,
  frozen: FrozenCase,
) {
  const questions =
    (
      await readFrozen<{ questions: ReportQuestion[] }>(
        db,
        orderId,
        frozen,
        "questions",
      )
    )[0]?.body.questions ?? [];
  return {
    questions,
    chatgpt: asks(
      await readFrozen<{ result: ChatgptRaw | null }>(
        db,
        orderId,
        frozen,
        "ask-chatgpt",
      ),
    ),
    google: asks(
      await readFrozen<{ result: GoogleRaw | null }>(
        db,
        orderId,
        frozen,
        "ask-google",
      ),
    ),
  };
}

/** The frozen pages (`H-n`, in the order of `recipe-pages`) and business
 * profiles (`P-n`) of the evidence table. A listed page with no saved read
 * is a failed read. */
export async function frozenSources(
  db: SpendDb,
  orderId: string,
  frozen: FrozenCase,
): Promise<{ pages: ReadPage[]; profiles: ProfileRow[] }> {
  const urls =
    (
      await readFrozen<{ urls: string[] }>(db, orderId, frozen, "recipe-pages")
    )[0]?.body.urls ?? [];
  const read = new Map(
    (
      await readFrozen<{ markdown: string | null }>(
        db,
        orderId,
        frozen,
        "recipe-page",
      )
    ).map((r) => [r.item, r.body.markdown]),
  );
  const profiles =
    (await readFrozen<ProfileRow[]>(db, orderId, frozen, "profiles"))[0]
      ?.body ?? [];
  return {
    pages: urls.map((url) => ({ url, markdown: read.get(url) ?? null })),
    profiles,
  };
}

/** The site pages of the frozen case, as the name forms read them. */
async function frozenSitePages(
  db: SpendDb,
  orderId: string,
  frozen: FrozenCase,
): Promise<Array<{ url?: string; title?: string; text?: string }>> {
  return (
    (
      await readFrozen<Array<{ url?: string; title?: string; text?: string }>>(
        db,
        orderId,
        frozen,
        "site-pages",
      )
    )[0]?.body ?? []
  );
}

/** The text of a crawled page record: the rendered text, or the plain
 * HTML's text when it has none (as `site-pages` is made). */
function crawledText(page: {
  rendered?: string | null;
  plain?: string | null;
}): string {
  return page.rendered ?? (page.plain ? textFromHtml(page.plain) : "");
}

/**
 * Spec 032 R-05: the search index of a frozen case (`buildSearchIndex`):
 * answers with their links and map titles, the recipe pages, every profile
 * field, and every crawled page of the clinic's site, all read through
 * `readFrozen`.
 */
export async function frozenSearchIndex(
  db: SpendDb,
  orderId: string,
  frozen: FrozenCase,
): Promise<SearchIndex> {
  const answers = await frozenAnswers(db, orderId, frozen);
  const sources = await frozenSources(db, orderId, frozen);
  const crawled = await readFrozen<{
    url: string;
    plain?: string | null;
    rendered?: string | null;
  }>(db, orderId, frozen, "page");
  return buildSearchIndex({
    table: buildEvidenceTable({ ...answers, ...sources }),
    ...answers,
    profiles: sources.profiles,
    pages: sources.pages,
    sitePages: crawled.map((r) => ({
      url: r.body.url,
      text: crawledText(r.body),
      html: r.body.plain ?? null,
    })),
  });
}

/** The texts the name forms are harvested from: answer bodies, ChatGPT's
 * cards, Google's map titles and AI Overviews, and the clinic's pages. */
export function nameFormTexts(input: {
  chatgpt: Ask<ChatgptRaw>[];
  google: Ask<GoogleRaw>[];
  sitePages: Array<{ title?: string; text?: string }>;
}): string[] {
  const texts: string[] = [];
  for (const a of input.chatgpt) {
    if (!a.result) continue;
    texts.push(a.result.markdown ?? "");
    for (const group of a.result.items ?? [])
      if (group.type === "chat_gpt_local_businesses")
        for (const e of group.items ?? []) texts.push(e.title ?? "");
  }
  for (const a of input.google)
    for (const i of a.result?.items ?? []) {
      if (i.type === "ai_overview") texts.push(i.markdown ?? "");
      if (i.type === "local_pack") texts.push(i.title ?? "");
    }
  for (const p of input.sitePages)
    texts.push(`${p.title ?? ""}\n${p.text ?? ""}`);
  return texts.filter((t) => t.trim());
}

/** The live classifier: one cheap model call (the logo reader's model). */
export function modelNameClassifier(
  providers: ClinicProviders,
): NameFormClassifier {
  return async (input) => {
    const prompt = nameFormPrompt(input);
    const answer = await providers.chat({
      model: CHECKER_MODEL,
      system: prompt.system,
      user: prompt.user,
      maxTokens: 12_000,
      stage: "observation",
      purpose: "name-forms",
    });
    const classes = readNameFormAnswer(
      answer.text,
      input.candidates,
      nameTokens(input.clinicName),
    );
    if (!classes) throw new UnreadableAnswerError(answer.costUsd);
    return { classes, costUsd: answer.costUsd, answer: answer.text };
  };
}

class UnreadableAnswerError extends Error {
  constructor(readonly costUsd: number) {
    super("The name form answer could not be read.");
    this.name = "UnreadableAnswerError";
  }
}

/** What the review card shows about the name forms (Spec 032 R-03): the
 * main numbers with the variants and with the clinic's name as entered
 * only, and every phrase the patterns class otherwise than the classifier,
 * with the answers it appears in. */
export type NameFormsReview = {
  main: Array<{
    key: string;
    withVariants: [number, number];
    nameOnly: [number, number];
  }>;
  disputed: Array<{
    form: string;
    class: NameFormClass;
    /** The patterns count it as this clinic. */
    counted: boolean;
    /** Evidence ids (C-.., G-..) or site pages (situs:..) holding it. */
    sources: string[];
    /** Of those, the answers counted as naming the clinic. */
    countedIn: string[];
  }>;
  /** The counting rule the numbers were counted with (`COUNTING_RULE`);
   * none means rule 1 (`countingRuleOf`). */
  countingRule?: number;
};

/** The keys of the main numbers: "disebut" per engine and cohort. */
export const MAIN_KEYS = [
  "chatgpt.tanpa_nama.sendiri",
  "google.tanpa_nama.sendiri",
  "chatgpt.bernama.sendiri",
  "google.bernama.sendiri",
] as const;

const squash = (s: string) => s.replace(/\s+/g, " ").trim().toLowerCase();

/** The texts a phrase can come from, per evidence id or site page, the way
 * `nameFormTexts` gives them to the harvest. */
function textsById(input: {
  chatgpt: Ask<ChatgptRaw>[];
  google: Ask<GoogleRaw>[];
  sitePages: Array<{ url?: string; title?: string; text?: string }>;
}): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  const body = (t: string) => squash(answerText(t).body);
  for (const a of input.chatgpt) {
    if (!a.result) continue;
    const parts = [a.result.markdown ?? ""];
    for (const group of a.result.items ?? [])
      if (group.type === "chat_gpt_local_businesses")
        for (const e of group.items ?? []) parts.push(e.title ?? "");
    out.push([`C-${a.code}-${a.repeat}`, parts.map(body).join("\n")]);
  }
  for (const a of input.google) {
    const parts: string[] = [];
    for (const i of a.result?.items ?? []) {
      if (i.type === "ai_overview") parts.push(i.markdown ?? "");
      if (i.type === "local_pack") parts.push(i.title ?? "");
    }
    if (parts.length)
      out.push([`G-${a.code}-${a.repeat}`, parts.map(body).join("\n")]);
  }
  input.sitePages.forEach((p, i) =>
    out.push([
      `situs:${p.url ?? i + 1}`,
      body(`${p.title ?? ""}\n${p.text ?? ""}`),
    ]),
  );
  return out;
}

export function nameFormsReview(input: {
  clinicName: string;
  record: NameFormsRecord;
  questions: ReportQuestion[];
  chatgpt: Ask<ChatgptRaw>[];
  google: Ask<GoogleRaw>[];
  sitePages: Array<{ url?: string; title?: string; text?: string }>;
}): NameFormsReview {
  const book = (own: NameForms) =>
    buildFactBook({
      questions: input.questions,
      chatgpt: input.chatgpt,
      google: input.google,
      own,
      competitors: [],
    });
  const variants = book(input.record.own);
  const withVariants = variants.facts;
  const nameOnly = book({
    brand: input.clinicName,
    forms: [literalPattern(input.clinicName)],
  }).facts;
  const pair = (f: Record<string, { x: number; y: number }>, key: string) =>
    [f[key]?.x ?? 0, f[key]?.y ?? 0] as [number, number];
  const main = MAIN_KEYS.filter((k) => withVariants[k]).map((key) => ({
    key,
    withVariants: pair(withVariants, key),
    nameOnly: pair(nameOnly, key),
  }));
  const counted = new Set(
    Object.entries(withVariants)
      .filter(([k]) => /^(chatgpt|google)\.[^.]+\.sendiri$/.test(k))
      .flatMap(([, f]) => f.ids),
  );
  const texts = textsById(input);
  const disputed = input.record.conflicts.map((c) => {
    const phrase = squash(c.form);
    const sources = texts
      .filter(([, t]) => t.includes(phrase))
      .map(([id]) => id);
    return {
      form: c.form,
      class: c.class,
      counted: c.matched,
      sources,
      countedIn: sources.filter((id) => counted.has(id)),
    };
  });
  return { main, disputed, countingRule: variants.countingRule };
}

/** Name form tries since the founder last pressed Lanjutkan (R-14): a
 * Lanjutkan after `name_forms_failed` gives the classifier three new tries. */
async function triesSinceResume(db: SpendDb, orderId: string) {
  const row = await db
    .prepare(
      `SELECT COUNT(*) AS n FROM clinic_records
       WHERE order_id = ?1 AND kind = 'name-forms-try'
         AND created_at > COALESCE(
           (SELECT release_resumed_at FROM orders WHERE id = ?1), '')`,
    )
    .bind(orderId)
    .first<{ n: number }>();
  return row?.n ?? 0;
}

/**
 * Gold recipe: the classifier's failed tries of this order, and whether
 * another try is allowed now. Two tries on the order's own; after them, one
 * per Lanjutkan. A Lanjutkan before the two are used (the order waited for
 * something else) adds nothing: the count of all tries decides until it
 * reaches two.
 */
async function emasNameFormTries(
  db: SpendDb,
  orderId: string,
): Promise<{ total: number; mayTry: boolean }> {
  const row = await db
    .prepare(
      `SELECT
         (SELECT COUNT(*) FROM clinic_records
           WHERE order_id = ?1 AND kind = 'name-forms-try') AS total,
         (SELECT COUNT(*) FROM clinic_records
           WHERE order_id = ?1 AND kind = 'name-forms-try'
             AND created_at >
                 (SELECT release_resumed_at FROM orders WHERE id = ?1)) AS since,
         (SELECT release_resumed_at FROM orders WHERE id = ?1) AS resumed`,
    )
    .bind(orderId)
    .first<{ total: number; since: number; resumed: string | null }>();
  const total = row?.total ?? 0;
  return {
    total,
    mayTry:
      total < MAX_NAME_FORM_TRIES_EMAS ||
      (!!row?.resumed && (row.since ?? 0) < NAME_FORM_TRIES_PER_RESUME_EMAS),
  };
}

/** The fact book of a frozen case. Competitors keep the brand step's
 * patterns; the clinic's own pattern there is left out. */
export function factBookFor(input: {
  questions: ReportQuestion[];
  chatgpt: Ask<ChatgptRaw>[];
  google: Ask<GoogleRaw>[];
  own: NameForms;
  brands: { own: string; brands: BrandPattern[] };
  pages?: ReadPage[];
  profiles?: ProfileRow[];
}): FactBook {
  return buildFactBook({
    questions: input.questions,
    chatgpt: input.chatgpt,
    google: input.google,
    pages: input.pages,
    profiles: input.profiles,
    own: input.own,
    competitors: input.brands.brands
      .filter((b) => b.pattern !== input.brands.own)
      .map((b) => ({ brand: b.brand, forms: [b.pattern] })),
  });
}

export type FaktaCaseDeps = {
  db: SpendDb;
  now: () => Date;
  providers: ClinicProviders;
  /** Tests and the replay pass a stored list instead of the model. */
  classify?: NameFormClassifier;
};

/** One step of the fakta case work, or null when the fact book is saved. */
export async function faktaCaseStep(
  deps: FaktaCaseDeps,
  input: { orderId: string; intake: ClinicIntake },
): Promise<{ did: string; failed?: string } | null> {
  try {
    return await caseStep(deps, input);
  } catch (error) {
    // R-11: a kind read through `readFrozen` changed since the freeze.
    if (error instanceof FrozenCaseError)
      return { did: "case-check", failed: CASE_CHANGED };
    throw error;
  }
}

async function caseStep(
  deps: FaktaCaseDeps,
  input: { orderId: string; intake: ClinicIntake },
): Promise<{ did: string; failed?: string } | null> {
  const { db } = deps;
  const { orderId, intake } = input;
  const save = (
    kind: string,
    body: unknown,
    extra: { item?: string; costUsd?: number; ms?: number } = {},
  ) => putRecord(db, { orderId, kind, body, now: deps.now(), ...extra });

  // 1. Freeze the case.
  const frozen = await getRecord<FrozenCase>(db, orderId, "case-frozen");
  if (!frozen) {
    await save("case-frozen", await caseFingerprint(db, orderId, deps.now()));
    return { did: "case-frozen" };
  }

  // 2. The budget gate, until it passes once. A Lanjutkan after
  // `budget_short` checks again with the raised limit.
  if (!(await getRecord(db, orderId, "report-budget"))) {
    // By the stored recipe: the gold recipe has its own measured need
    // (`EMAS_GATE_ROWS`); every other order here is a fakta order.
    const needUsd =
      intake.recipe === "emas" ? emasReportNeedUsd() : faktaReportNeedUsd();
    const roomUsd = await orderRoomUsd(db, orderId);
    if (roomUsd !== null && roomUsd < needUsd) {
      await save(
        "report-budget-short",
        { needUsd, roomUsd },
        { item: deps.now().toISOString() },
      );
      return { did: "report-budget", failed: "budget_short" };
    }
    await save("report-budget", { needUsd, roomUsd });
    return { did: "report-budget" };
  }

  // The report half starts here (R-11: name forms onward). The whole case,
  // brands and saved times included, is checked before the first model
  // call, and again after every Lanjutkan.
  if (!(await caseStillFrozen(db, orderId, deps.now(), "name-forms")))
    return { did: "case-check", failed: CASE_CHANGED };

  // 3. The name forms.
  const forms = await getRecord<NameFormsRecord>(db, orderId, "name-forms");
  if (!forms) {
    const answers = await frozenAnswers(db, orderId, frozen);
    const sitePages = await frozenSitePages(db, orderId, frozen);
    const tokens = nameTokens(intake.name);
    // A harvest past the cap is classed in part; the record and the review
    // card say how many phrases were left out (never a silent cut).
    const { candidates, dropped } = harvestNameFormsCounted(
      nameFormTexts({ ...answers, sitePages }),
      tokens,
    );
    const withReview = (record: NameFormsRecord) => ({
      ...record,
      candidates: candidates.length,
      dropped,
      review: nameFormsReview({
        clinicName: intake.name,
        record,
        ...answers,
        sitePages,
      }),
    });
    if (!candidates.length) {
      await save(
        "name-forms",
        withReview(
          buildNameForms({ clinicName: intake.name, tokens, classes: [] }),
        ),
      );
      return { did: "name-forms" };
    }
    // By the stored recipe: a gold recipe order has two tries of its own,
    // then one per Lanjutkan; every other order here is a fakta order, with
    // three tries since its last Lanjutkan.
    let tries: number;
    if (intake.recipe === "emas") {
      const emas = await emasNameFormTries(db, orderId);
      if (!emas.mayTry)
        return { did: "name-forms", failed: "name_forms_failed" };
      tries = emas.total;
    } else {
      tries = await triesSinceResume(db, orderId);
      if (tries >= MAX_NAME_FORM_TRIES)
        return { did: "name-forms", failed: "name_forms_failed" };
    }
    const classify = deps.classify ?? modelNameClassifier(deps.providers);
    const started = Date.now();
    try {
      const read = await classify({
        clinicName: intake.name,
        areaName: intake.area.name,
        candidates,
      });
      const record = buildNameForms({
        clinicName: intake.name,
        tokens,
        classes: read.classes,
      });
      await save("name-forms", withReview(record), {
        costUsd: read.costUsd,
        ms: Date.now() - started,
      });
    } catch (error) {
      // A spending limit refused the call before it was sent, so nothing
      // was spent. The order limit goes to the runner (the order waits for
      // the founder); the daily cap is tried again at a later step, as in
      // recipe-data.ts, and is not counted as a try or a step error.
      if (error instanceof SpendCapError) {
        if (error.reason === "order_limit") throw error;
        return { did: "name-forms-wait" };
      }
      await save(
        "name-forms-try",
        {
          error:
            error instanceof Error
              ? `${error.name}: ${error.message}`.slice(0, 300)
              : "unknown",
        },
        {
          item: `${deps.now().toISOString()}#${tries + 1}`,
          costUsd: error instanceof UnreadableAnswerError ? error.costUsd : 0,
          ms: Date.now() - started,
        },
      );
    }
    return { did: "name-forms" };
  }

  // 4. The fact book.
  if (!(await getRecord(db, orderId, "fact-book"))) {
    // The brand list is part of the frozen case: a changed one stops here.
    const brands = (
      await readFrozen<{ own: string; brands: BrandPattern[] }>(
        db,
        orderId,
        frozen,
        "brands",
      )
    )[0]?.body;
    if (!brands) return { did: "fact-book", failed: "clinic_data_missing" };
    const answers = await frozenAnswers(db, orderId, frozen);
    const book = factBookFor({
      ...answers,
      ...(await frozenSources(db, orderId, frozen)),
      own: forms.own,
      brands,
    });
    // The texts (the evidence table) are rebuilt from the frozen case by
    // the same function; saving them would only repeat the data. The
    // counting rule is saved with the facts it counted (`COUNTING_RULE`),
    // and so are the review card's numbers, counted again now: name forms
    // saved by an older deploy keep that deploy's rule
    // (`cardNameFormsReview` in release.ts).
    await save("fact-book", {
      caseSha256: frozen.sha256,
      facts: book.facts,
      known: book.known,
      countingRule: book.countingRule,
      review: nameFormsReview({
        clinicName: intake.name,
        record: forms,
        ...answers,
        sitePages: await frozenSitePages(db, orderId, frozen),
      }),
    });
    return { did: "fact-book" };
  }
  return null;
}

/** Spec 032 R-11: the frozen case has not changed since the freeze. */
export async function frozenCaseHolds(
  db: SpendDb,
  orderId: string,
): Promise<boolean> {
  const frozen = await getRecord<FrozenCase>(db, orderId, "case-frozen");
  if (!frozen) return false;
  const now = await caseFingerprint(db, orderId, new Date(frozen.frozenAt));
  return now.sha256 === frozen.sha256;
}

/** Where `caseStillFrozen` runs: the name forms (the first model call
 * after the freeze) and the report steps (the order's reporting state). */
export type CaseCheckAt = "name-forms" | "report";

/**
 * Spec 032 R-11: `frozenCaseHolds`, run when each part of the report half
 * starts (the name forms; the report steps) and again after every
 * Lanjutkan; in between, a saved `case-check` for that part stands. False
 * when the case changed (or was never frozen): the caller stops the order
 * with `case_changed` before any model call.
 */
export async function caseStillFrozen(
  db: SpendDb,
  orderId: string,
  now: Date,
  at: CaseCheckAt,
): Promise<boolean> {
  const row = await db
    .prepare(
      `SELECT
         (SELECT MAX(created_at) FROM clinic_records
           WHERE order_id = ?1 AND kind = 'case-check' AND item LIKE ?2) AS checked,
         (SELECT release_resumed_at FROM orders WHERE id = ?1) AS resumed`,
    )
    .bind(orderId, `${at} %`)
    .first<{ checked: string | null; resumed: string | null }>();
  if (row?.checked && (!row.resumed || row.checked > row.resumed)) return true;
  if (!(await frozenCaseHolds(db, orderId))) return false;
  await putRecord(db, {
    orderId,
    kind: "case-check",
    item: `${at} ${now.toISOString()}`,
    body: { holds: true },
    now,
  });
  return true;
}
