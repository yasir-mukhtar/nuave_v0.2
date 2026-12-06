/**
 * Spec 032 R-11, R-10, R-03, R-04: the start of the `fakta` report half, one
 * piece of work per scheduler step, after the data steps:
 *
 * 1. freeze the case: one `case-frozen` record listing the raw data records
 *    (kind and items) with a SHA-256 fingerprint of their bodies; later steps
 *    read the data only through `readFrozen`, which checks the fingerprint;
 * 2. the budget gate (R-10): when the order's room cannot cover the report
 *    half (measured costs plus one retry per call), the order waits for the
 *    founder (`budget_short`) before L1;
 * 3. the name forms (R-03): code harvests, one model call classes, code
 *    builds the patterns (`name-forms.ts`); a classifier that keeps failing
 *    sends the order to the founder (`name_forms_failed`), never to failure;
 * 4. the fact book (R-04), saved as `fact-book`.
 *
 * Until PR E builds the fakta report half, the E5 report half follows.
 */
import { sha256Hex } from "../orders/link-secret";
import { SpendCapError } from "../spending/provider-spend";
import { orderRoomUsd, type SpendDb } from "../spending/spend-ledger";
import { faktaReportNeedUsd } from "./call-table";
import type {
  Ask,
  BrandPattern,
  ChatgptRaw,
  GoogleRaw,
  ReportQuestion,
} from "./count";
import { answerText } from "./answer-text";
import { buildFactBook, type FactBook, type NameForms } from "./fact-book";
import type { ClinicIntake } from "./intake";
import {
  buildNameForms,
  harvestNameForms,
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

/** R-14: a model call is tried at most this often before the order waits. */
export const MAX_NAME_FORM_TRIES = 3;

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

/** The case as it stands now (one kind at a time, so 100 pages are never
 * all held at once with their hashes). */
export async function caseFingerprint(
  db: SpendDb,
  orderId: string,
  now: Date,
): Promise<FrozenCase> {
  const kinds: FrozenCase["kinds"] = {};
  for (const kind of RAW_DATA_KINDS) {
    const rows = await kindRows(db, orderId, kind);
    if (!rows.length) continue;
    kinds[kind] = {
      items: rows.map((r) => r.item),
      sha256: await kindPrint(rows),
    };
  }
  const whole = Object.entries(kinds)
    .map(([kind, k]) => `${kind}\u0000${k.sha256}`)
    .join("\u0001");
  return { kinds, sha256: await sha256Hex(whole), frozenAt: now.toISOString() };
}

export class FrozenCaseError extends Error {
  constructor(kind: string) {
    super(`Spec 032 R-11: the frozen case changed (${kind}).`);
    this.name = "FrozenCaseError";
  }
}

/** One kind of the frozen case, after its fingerprint is checked. A kind
 * the freeze did not list reads as empty. */
export async function readFrozen<T>(
  db: SpendDb,
  orderId: string,
  frozen: FrozenCase,
  kind: (typeof RAW_DATA_KINDS)[number],
): Promise<Array<{ item: string; body: T }>> {
  const listed = frozen.kinds[kind];
  const rows = listed ? await kindRows(db, orderId, kind) : [];
  if (listed && (await kindPrint(rows)) !== listed.sha256)
    throw new FrozenCaseError(kind);
  return rows.map((r) => ({ item: r.item, body: JSON.parse(r.body) as T }));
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
    }).facts;
  const withVariants = book(input.record.own);
  const nameOnly = book({
    brand: input.clinicName,
    forms: [literalPattern(input.clinicName)],
  });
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
  return { main, disputed };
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

/** The fact book of a frozen case. Competitors keep the brand step's
 * patterns; the clinic's own pattern there is left out. */
export function factBookFor(input: {
  questions: ReportQuestion[];
  chatgpt: Ask<ChatgptRaw>[];
  google: Ask<GoogleRaw>[];
  own: NameForms;
  brands: { own: string; brands: BrandPattern[] };
}): FactBook {
  return buildFactBook({
    questions: input.questions,
    chatgpt: input.chatgpt,
    google: input.google,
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
    const needUsd = faktaReportNeedUsd();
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

  // 3. The name forms.
  const forms = await getRecord<NameFormsRecord>(db, orderId, "name-forms");
  if (!forms) {
    const answers = await frozenAnswers(db, orderId, frozen);
    const sitePages =
      (
        await readFrozen<
          Array<{ url?: string; title?: string; text?: string }>
        >(db, orderId, frozen, "site-pages")
      )[0]?.body ?? [];
    const tokens = nameTokens(intake.name);
    const candidates = harvestNameForms(
      nameFormTexts({ ...answers, sitePages }),
      tokens,
    );
    const withReview = (record: NameFormsRecord) => ({
      ...record,
      candidates: candidates.length,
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
    const tries = await triesSinceResume(db, orderId);
    if (tries >= MAX_NAME_FORM_TRIES)
      return { did: "name-forms", failed: "name_forms_failed" };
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
    const brands = await getRecord<{ own: string; brands: BrandPattern[] }>(
      db,
      orderId,
      "brands",
    );
    if (!brands) return { did: "fact-book", failed: "clinic_data_missing" };
    const book = factBookFor({
      ...(await frozenAnswers(db, orderId, frozen)),
      own: forms.own,
      brands,
    });
    // The bodies are rebuilt from the frozen case by the same function;
    // saving them would only repeat the answers.
    await save("fact-book", {
      caseSha256: frozen.sha256,
      facts: book.facts,
      known: book.known,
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
