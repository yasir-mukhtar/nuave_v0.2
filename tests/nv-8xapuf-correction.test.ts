import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DirectTenAuditContext } from "../src/lib/audit/direct-ten-context-v2";
import { generateSyntheticLocalReport } from "../src/lib/audit/local-direct-ten-audit";
import { lockedQuestionPackForMethod } from "../src/lib/audit/locked-question-pack";
import { businessNames } from "../src/lib/audit/own-names";
import { createValidatedAuditReport } from "../src/lib/audit/report-pipeline";
import type { AuditReport } from "../src/lib/audit/types";
import { readChatGptAttempt } from "../src/lib/checks/chatgpt";
import { readGoogleAttempt } from "../src/lib/checks/google";
import type { CheckSend } from "../src/lib/checks/send";
import {
  EXPLANATION_MAX_CHARACTERS,
  correctionTextProblems,
} from "../src/lib/orders/report-corrections";
import { purgeOrder } from "../src/lib/orders/retention";
import { orderReportInput, withTwoSourceBlock } from "../src/lib/orders/runner";
import { reportForLink, type OrderQuestionRow } from "../src/lib/orders/store";
import {
  TWO_SOURCE_CHECKS,
  twoSourceReportFacts,
  twoSourceSetup,
  twoSourceWriterFacts,
} from "../src/lib/orders/two-source";
import {
  TWO_SOURCE_CONTEXT,
  TWO_SOURCE_ORIGINS,
} from "../src/lib/orders/orders.test-helper";
import { openFileD1 } from "../src/lib/spending/sqlite-d1.test-helper";
import {
  CORRECTION_VERSION,
  NV_8XAPUF,
  correctionInsertSql,
  deliveredNames,
  exportQueries,
  formatPlan,
  planCorrection,
  runCorrection,
  type CorrectionDeps,
  type CorrectionPlan,
  type OrderExport,
  type ReplacementFile,
} from "../scripts/nv-8xapuf-correction/correction";

// Spec 026 C-04 and AC-C3/AC-C4 on a synthetic order of NV-8XAPUF's shape,
// built only from the spec's own example names and sites and invented ones.
// No real order's data, no network, no provider or model call.

const PHRASE = "Klinik Dokter Gigi Terdekat";
const DENTES = "Klinik Gigi Dentes Depok | Klinik Dokter Gigi Terdekat Depok";
const BRANCH = `${PHRASE} Depok`;
const OWN_SITE = "https://mhdc.co.id/";
const DENTES_SITE = "https://klinikgigidentes.com/";
const SENYUM = "Klinik Senyum Depok";
const SENYUM_SITE = "https://senyum-depok.example/";
/** A title on the owner's site that holds no confirmed name: another
 * business when the report was delivered, and it stays one (Q-5). */
const SUBBRAND = "Rumah Gigi Anak Ceria";
const ORDER_ID = "8".repeat(32);
const COMPLETED = "2026-10-29T11:09:09.338Z";
const NOW = new Date("2026-11-08T09:00:00.000Z");

const CONTEXT: DirectTenAuditContext = {
  ...TWO_SOURCE_CONTEXT,
  identity: {
    name: PHRASE,
    source: OWN_SITE,
    sourceOrigin: "owner",
    aliases: ["MHDC Clinic", "MHDC Group"],
    origin: "website",
  },
  category: { value: "Klinik gigi", origin: "website" },
  offerings: { value: ["Perawatan gigi anak"], origin: "website" },
};

const WIRE_PROMPTS = Array.from({ length: 10 }, (_, index) => ({
  prompt_id: `NUAVE-DT-${String(index + 1).padStart(2, "0")}`,
  question: `Klinik gigi anak yang ramah di Depok untuk kebutuhan ${index + 1}?`,
  review_status: "needs_human_review" as const,
}));
const PROMPTS = lockedQuestionPackForMethod({
  prompts: WIRE_PROMPTS,
  brief: CONTEXT,
  questionMethod: "direct-ten",
}).prompts;
const id = (ordinal: number) => PROMPTS[ordinal - 1]!.prompt_id;
const INTAKE = {
  context: CONTEXT,
  prompts: PROMPTS,
  originals: WIRE_PROMPTS.map((prompt) => prompt.question),
  question_origins: TWO_SOURCE_ORIGINS,
  checks: TWO_SOURCE_CHECKS,
};

const card = (title: string, url?: string) => ({
  type: "chat_gpt_local_businesses_element",
  title,
  ...(url ? { url } : {}),
  rating: { rating_type: "Max5", value: 4.6, votes_count: 80, rating_max: 5 },
});

function chatgptResult(
  markdown: string,
  cards: ReturnType<typeof card>[] = [],
  entities: string[] = [],
) {
  return {
    model: "test-model",
    markdown,
    sources: [
      {
        type: "chat_gpt_source",
        title: "Direktori klinik",
        url: "https://direktori.example/depok",
        domain: "direktori.example",
      },
    ],
    brand_entities: entities.map((title) => ({
      type: "chat_gpt_brand_entity",
      title,
    })),
    items: [
      { type: "chat_gpt_text", markdown },
      ...(cards.length
        ? [{ type: "chat_gpt_local_businesses", items: cards }]
        : []),
    ],
  };
}

/** Ten invented businesses that fill ChatGPT's list to its cap. */
const FILLERS = Array.from(
  { length: 10 },
  (_, i) => `Klinik Contoh ${String.fromCharCode(65 + i)}`,
);

type Options = { fullList?: boolean };

function chatgptFor(ordinal: number, options: Options) {
  switch (ordinal) {
    // The owner's own card, titled with the phrase, on its site.
    case 1:
      return chatgptResult(
        `Pilihan di Depok: **${PHRASE}** dan **${SENYUM}**.`,
        [card(PHRASE, OWN_SITE), card(SENYUM, SENYUM_SITE)],
        [SENYUM],
      );
    // A branch title holding the phrase, on the owner's site.
    case 2:
      return chatgptResult(`**${BRANCH}** buka sampai malam.`, [
        card(BRANCH, "https://www.mhdc.co.id/cabang/depok"),
      ]);
    case 3:
      return chatgptResult(`Coba **${SENYUM}** di Margonda.`);
    // A matching name in the text.
    case 4:
      return chatgptResult("**MHDC Clinic** punya cabang di Depok.");
    // Another business's title on the owner's site, delivered as such.
    case 5:
      return chatgptResult(
        `**${SUBBRAND}** ramah untuk anak.`,
        [card(SUBBRAND, "https://mhdc.co.id/rumah-gigi-anak-ceria")],
        [SUBBRAND],
      );
    // P7's shape: another clinic whose title holds the phrase.
    case 7:
      return chatgptResult(
        `Untuk anak, **${DENTES}** sering disebut.`,
        [card(DENTES, DENTES_SITE)],
        [DENTES],
      );
    case 8:
    case 9:
      return options.fullList
        ? chatgptResult(
            `Pilihan lain: ${FILLERS.slice(ordinal === 8 ? 0 : 5, ordinal === 8 ? 5 : 10).join(", ")}.`,
            [],
            FILLERS.slice(ordinal === 8 ? 0 : 5, ordinal === 8 ? 5 : 10),
          )
        : chatgptResult("Beberapa klinik gigi di Depok buka setiap hari.");
    default:
      return chatgptResult("Beberapa klinik gigi di Depok buka setiap hari.");
  }
}

function googleFor(ordinal: number) {
  const overview = (markdown: string) => ({
    type: "ai_overview",
    markdown,
    items: [
      {
        type: "ai_overview_element",
        references: [
          {
            type: "ai_overview_reference",
            url: "https://ulasan.example/klinik-gigi",
            title: "Ulasan klinik gigi",
          },
        ],
      },
    ],
  });
  const pack = (title: string, url: string) => ({
    type: "local_pack",
    title,
    url,
    rating: { value: 4.8, votes_count: 150, rating_max: 5 },
  });
  // A summary whose text holds the phrase: Google's own business list of
  // that page was screened with it when the check ran.
  if (ordinal === 1)
    return {
      items: [
        overview(`${PHRASE} di Depok antara lain ${SENYUM}.`),
        pack(PHRASE, OWN_SITE),
        pack(SENYUM, SENYUM_SITE),
      ],
    };
  if (ordinal === 3) return { items: [] };
  if (ordinal === 4)
    return { items: [overview("MHDC Group melayani perawatan gigi anak.")] };
  return {
    items: [overview("Perawatan gigi anak sebaiknya dimulai sejak dini.")],
  };
}

const AT = new Date("2026-10-29T10:00:00.000Z");
const sent = (result: Record<string, unknown>, taskId: string): CheckSend => ({
  outcome: "ok",
  statusCode: 20000,
  result,
  costUsd: 0,
  taskId,
  startedAt: AT,
  completedAt: AT,
  transportError: null,
});

/** The setup the report was delivered with: before Part B every confirmed
 * name matched, and no website decided whose a listing was. */
const DELIVERED_SETUP = (() => {
  const setup = twoSourceSetup(INTAKE)!;
  return { ...setup, names: deliveredNames(businessNames(CONTEXT)) };
})();

/** The question rows as the checks saved them when the order ran. */
function savedRows(options: Options): OrderQuestionRow[] {
  return PROMPTS.map((prompt, index) => {
    const chatgpt = readChatGptAttempt({
      send: sent(chatgptFor(index + 1, options), `chatgpt-${index + 1}`),
      prompt,
      attempt: 1,
      names: DELIVERED_SETUP.names,
    });
    const google = readGoogleAttempt({
      send: sent(googleFor(index + 1), `google-${index + 1}`),
      promptId: prompt.prompt_id,
      question: prompt.question,
      locationCode: DELIVERED_SETUP.google.code,
      locationName: DELIVERED_SETUP.google.name,
      names: DELIVERED_SETUP.names,
    });
    if (chatgpt.kind !== "answered" || google.kind !== "done")
      throw new Error("expected answers");
    return {
      order_id: ORDER_ID,
      prompt_id: prompt.prompt_id,
      position: index,
      status: "done",
      attempts: 1,
      claim_owner: null,
      claim_until: null,
      next_attempt_at: null,
      last_failure: null,
      attempts_json: "[]",
      observation_json: JSON.stringify(chatgpt.observation),
      g_status: "done",
      g_attempts: 1,
      g_next_attempt_at: null,
      g_last_failure: null,
      g_empty: 0,
      g_result_json: JSON.stringify(google.check),
      c_facts_json: JSON.stringify(chatgpt.facts),
    };
  });
}

/** A delivered order, its report written by the pipeline as before Part B
 * (block version 2, no saved matching names). */
async function delivered(options: Options = {}) {
  const rows = savedRows(options);
  const { observations, input } = await orderReportInput({
    orderId: ORDER_ID,
    intake: INTAKE,
    rows,
    mode: "live",
    now: AT,
  });
  const written = await createValidatedAuditReport(
    {
      ...input,
      two_source_facts: {
        ...twoSourceReportFacts({
          rows,
          prompts: PROMPTS,
          subject: DELIVERED_SETUP.subject,
          names: DELIVERED_SETUP.names,
        }),
        writer: twoSourceWriterFacts({
          rows,
          prompts: PROMPTS,
          observations,
          setup: DELIVERED_SETUP,
        }),
      },
    },
    generateSyntheticLocalReport,
  );
  // Spec 027 Part B: the order was written before Part B's writing rules.
  written.two_source_writing!.version = "nuave-two-source-writing-v2";
  const report = withTwoSourceBlock(written, {
    rows,
    prompts: PROMPTS,
    observations,
    setup: DELIVERED_SETUP,
    orderNumber: NV_8XAPUF,
  });
  const two = report.two_source!;
  delete two.match_names;
  two.version = "nuave-two-source-v2";
  const order: OrderExport = {
    id: ORDER_ID,
    order_number: NV_8XAPUF,
    mode: "live",
    environment: "production",
    state: "delivered",
    completed_at: COMPLETED,
    intake_json: JSON.stringify(INTAKE),
    report_json: JSON.stringify(report),
    link_expires_at: "2027-10-29T11:09:09.338Z",
    link_off: 0,
  };
  return { order, rows, report };
}

type Ready = Extract<CorrectionPlan, { blocked: string[] }>;

function plan(
  input: Awaited<ReturnType<typeof delivered>>,
  extra: Partial<Parameters<typeof planCorrection>[0]> = {},
) {
  return planCorrection({
    order: input.order,
    rows: input.rows,
    now: NOW,
    expectedOrderNumber: NV_8XAPUF,
    ...extra,
  });
}

function ready(result: CorrectionPlan): Ready {
  if (result.status !== "ready" && result.status !== "blocked")
    throw new Error(`expected a plan, got ${result.status}`);
  return result;
}

/** Replacement texts that agree with the corrected counts, for every item
 * the plan lists. */
function replacementsFor(result: Ready, base: AuditReport): ReplacementFile {
  const chatgpt = result.report.two_source!.counts.chatgpt;
  const sentence = `Di ChatGPT, klinik Anda disebut di ${chatgpt.named} dari ${chatgpt.completed} jawaban.`;
  const replacements: Record<string, unknown> = {};
  for (const item of result.listed) {
    const [root, index] = item.path.split(".");
    if (root === "conclusion" || item.path === "two_source_writing.verdict")
      replacements[item.path] = sentence;
    else if (root === "key_findings")
      replacements[item.path] = {
        title: "Jawaban ChatGPT dibaca ulang",
        explanation: `${sentence} Nama yang dikenal pelanggan menentukan hitungannya.`,
        evidence_prompt_ids: [id(4)],
      };
    else if (root === "priorities")
      replacements[`${item.path}.evidence_prompt_ids`] = [id(3)];
    else if (item.path.startsWith("two_source_writing.google_readings"))
      replacements["two_source_writing.google_readings"] =
        base.two_source_writing!.google_readings.filter(
          (reading) => reading.prompt_id === id(4),
        );
    else throw new Error(`no replacement written for ${item.path} (${index})`);
  }
  return { order_number: NV_8XAPUF, replacements };
}

let fetchSpy: ReturnType<typeof vi.fn>;
beforeEach(() => {
  // AC-C3: no provider or model call; any network use fails the test.
  fetchSpy = vi.fn(() => {
    throw new Error("network use is not allowed in the correction");
  });
  vi.stubGlobal("fetch", fetchSpy);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Spec 026 C-04: no provider or model call (AC-C3)", () => {
  it("plans, checks the replacements and prints with every network call failing, and needs no provider key", async () => {
    for (const key of [
      "OPENAI_API_KEY",
      "NUAVE_ANTHROPIC_API_KEY",
      "DATAFORSEO_LOGIN",
      "DATAFORSEO_PASSWORD",
      "FIRECRAWL_API_KEY",
    ])
      expect(process.env[key]).toBeUndefined();
    const order = await delivered();
    const first = ready(plan(order));
    const result = ready(
      plan(order, { replacements: replacementsFor(first, order.report) }),
    );
    expect(result.status).toBe("ready");
    expect(formatPlan(result)).toContain(
      "No provider is asked, no page is read, no model is called.",
    );
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe("Spec 026 C-04, step 1: what the script refuses (AC-C3)", () => {
  it("refuses an order that is not delivered", async () => {
    const order = await delivered();
    for (const changed of [
      { state: "reporting" },
      { report_json: null },
      { completed_at: null },
    ]) {
      const result = plan({ ...order, order: { ...order.order, ...changed } });
      expect(result.status).toBe("refused");
      expect(JSON.stringify(result)).toContain("not delivered");
    }
  });

  it("refuses an order past its link period, and one whose link is off", async () => {
    const order = await delivered();
    const ended = plan({
      ...order,
      order: { ...order.order, link_expires_at: "2026-11-01T00:00:00.000Z" },
    });
    expect(ended).toMatchObject({ status: "refused" });
    expect(formatPlan(ended)).toContain("The link period ended");
    const off = plan({ ...order, order: { ...order.order, link_off: 1 } });
    expect(off).toMatchObject({ status: "refused" });
    expect(formatPlan(off)).toContain("switched off");
  });

  it("needs the link columns; a dry run may derive the period from the completion time, and says so", async () => {
    const order = await delivered();
    const bare = { ...order.order };
    delete bare.link_expires_at;
    delete bare.link_off;
    expect(plan({ ...order, order: bare }).status).toBe("refused");
    const derived = ready(
      plan({ ...order, order: bare }, { deriveLinkPeriod: true }),
    );
    expect(derived.linkEnds).toBe("2027-10-29T11:09:09.338Z");
    expect(derived.notes.join(" ")).toContain("completed_at plus 12 months");
    // Past twelve months from delivery, the derived period refuses too.
    expect(
      plan(
        { ...order, order: bare },
        { deriveLinkPeriod: true, now: new Date("2027-10-30T00:00:00.000Z") },
      ).status,
    ).toBe("refused");
  });

  it("is written for NV-8XAPUF only", async () => {
    const order = await delivered();
    const other = plan({
      ...order,
      order: { ...order.order, order_number: "NV-3WDSAY" },
    });
    expect(other.status).toBe("refused");
    expect(formatPlan(other)).toContain("reviewed change");
  });

  it("the founder's export queries read no email, payment or link-secret column, and include the link columns", () => {
    const queries = exportQueries(NV_8XAPUF);
    for (const query of Object.values(queries)) {
      expect(query).toMatch(/^SELECT /);
      expect(query).not.toMatch(/\b(?:email|link_hash|paid_|meta_)\w*/);
    }
    expect(queries.order).toContain("link_expires_at, link_off");
    expect(() => exportQueries("NV-8XAPUF'; DROP")).toThrow();
  });
});

describe("Spec 026 C-04, step 2: the reproduction guard (AC-C3)", () => {
  it("passes on a report delivered with the search-phrase name as a matching name", async () => {
    expect(ready(plan(await delivered())).status).not.toBe("guard_failed");
  });

  it("stops and prints the difference when the recomputation does not give the delivered values", async () => {
    const order = await delivered();
    const report = JSON.parse(order.order.report_json!) as AuditReport;
    report.two_source!.counts.chatgpt.named += 1;
    report.details[6]!.appearance = "absent";
    const result = plan({
      ...order,
      order: { ...order.order, report_json: JSON.stringify(report) },
    });
    expect(result.status).toBe("guard_failed");
    const text = formatPlan(result);
    expect(text).toContain("Reproduction guard FAILED");
    expect(text).toContain("two_source.counts.chatgpt.named");
    expect(text).toContain("details.6.appearance");
    expect(text).toContain("reviewed fix to this script");
  });

  it("stops when a saved answer's outcome no longer reproduces", async () => {
    const order = await delivered();
    const rows = order.rows.map((row, index) =>
      index === 2
        ? {
            ...row,
            c_facts_json: JSON.stringify({
              ...JSON.parse(row.c_facts_json!),
              named: "named",
            }),
          }
        : row,
    );
    const result = plan({ ...order, rows });
    expect(result).toMatchObject({ status: "guard_failed" });
    expect(formatPlan(result)).toContain(
      "order_questions.3.c_facts_json.named",
    );
  });
});

describe("Spec 026 C-04, step 2: only what depends on the names changes (AC-C3, AC-C4)", () => {
  it("P7's shape: the answer is not named, its title becomes another business, and the owner's branch on its site stays the owner's", async () => {
    const order = await delivered();
    const result = ready(plan(order));
    const two = result.report.two_source!;
    // At delivery the phrase counted: questions 1, 2, 4 and 7 named.
    expect(order.report.two_source!.counts.chatgpt.named).toBe(4);
    expect(two.questions[6]!.chatgpt.named).toBe("absent");
    expect(two.questions[1]!.chatgpt.named).toBe("absent");
    // The owner's own card on its site and a matching name still count.
    expect(two.questions[0]!.chatgpt.named).toBe("named");
    expect(two.questions[3]!.chatgpt.named).toBe("named");
    expect(two.counts.chatgpt.named).toBe(2);
    expect(result.report.details[6]!.appearance).toBe("absent");
    expect(result.changedAnswers).toEqual([
      {
        ordinal: 1,
        prompt_id: id(1),
        source: "Google",
        old: "named",
        new: "absent",
      },
      {
        ordinal: 2,
        prompt_id: id(2),
        source: "ChatGPT",
        old: "named",
        new: "absent",
      },
      {
        ordinal: 7,
        prompt_id: id(7),
        source: "ChatGPT",
        old: "named",
        new: "absent",
      },
    ]);
    // B-01 rules 1 to 4, website first.
    const sideOf = (title: string, where: string) =>
      result.sides.find((s) => s.title === title && s.where === where);
    expect(sideOf(BRANCH, "chatgpt_card")).toMatchObject({
      delivered: "own",
      now: "own",
    });
    expect(sideOf(PHRASE, "chatgpt_card")).toMatchObject({ now: "own" });
    expect(sideOf(DENTES, "chatgpt_name")).toMatchObject({
      delivered: "own",
      now: "other",
    });
    // The Dentes title joins the end of ChatGPT's list, with its row.
    const deliveredList = order.report.two_source!.other_businesses.chatgpt;
    expect(two.other_businesses.chatgpt).toEqual([...deliveredList, DENTES]);
    expect(result.joined.chatgpt).toEqual([DENTES]);
    const row = two.competitors!.others.at(-1)!;
    expect(row).toMatchObject({
      name: DENTES,
      chatgpt: [id(7)],
      cards: [id(7)],
      website: DENTES_SITE,
    });
    expect(two.competitors!.others.slice(0, -1)).toEqual(
      order.report.two_source!.competitors!.others,
    );
    // A title with no search-phrase name keeps its delivered side (Q-5),
    // though its listing is on the owner's site.
    expect(deliveredList).toContain(SUBBRAND);
    expect(two.other_businesses.chatgpt).toContain(SUBBRAND);
    // Q7 now names the business nowhere: it is a topic gap when it ranks.
    expect(two.topics_missing.map((row) => row.prompt_id)).toContain(id(7));
    expect(two.match_names).toEqual(["MHDC Clinic", "MHDC Group"]);
    expect(two.version).toBe("nuave-two-source-v3");
  });

  it("leaves a title out of a full list (10 names) instead of dropping a delivered name, and reports it", async () => {
    const order = await delivered({ fullList: true });
    const deliveredList = order.report.two_source!.other_businesses.chatgpt;
    expect(deliveredList).toHaveLength(10);
    const result = ready(plan(order));
    expect(result.report.two_source!.other_businesses.chatgpt).toEqual(
      deliveredList,
    );
    expect(result.leftOut.chatgpt).toEqual([DENTES]);
    expect(result.joined.chatgpt).toEqual([]);
    expect(
      result.report.two_source!.competitors!.others.map((fact) => fact.name),
    ).not.toContain(DENTES);
    expect(formatPlan(result)).toContain(
      `left out because the list holds 10 names: ["${DENTES}"]`,
    );
  });

  it("copies every other code-built field byte for byte", async () => {
    const order = await delivered();
    const result = ready(plan(order));
    const allowed = [
      /^details\.\d+\.(?:appearance|recommendation|comparison|information|finding|evidence_note)$/,
      /^(?:facts|counts|measures)\./,
      /^observed_competitors\./,
      /^two_source\.version$/,
      /^two_source\.match_names(?:\.\d+)?$/,
      /^two_source\.questions\.\d+\.chatgpt\.(?:named|recommended)$/,
      /^two_source\.questions\.\d+\.google\.named$/,
      /^two_source\.counts\./,
      /^two_source\.topics_missing\./,
      /^two_source\.other_businesses\.(?:chatgpt|google)\.\d+$/,
      /^two_source\.competitors\.others\.\d+$/,
      /^two_source\.competitors\.own\./,
    ];
    for (const change of result.changes)
      expect(
        allowed.some((pattern) => pattern.test(change.path)),
        change.path,
      ).toBe(true);
    // Appended only: no delivered name or row moves.
    const deliveredTwo = order.report.two_source!;
    for (const change of result.changes.filter((c) =>
      /^two_source\.(?:other_businesses|competitors\.others)/.test(c.path),
    ))
      expect(change.old).toBeUndefined();
    // Every untouched part is the delivered JSON, byte for byte.
    const corrected = result.report as unknown as Record<string, unknown>;
    const original = order.report as unknown as Record<string, unknown>;
    for (const key of Object.keys(original))
      if (
        ![
          "details",
          "facts",
          "counts",
          "measures",
          "observed_competitors",
          "two_source",
        ].includes(key)
      )
        expect(JSON.stringify(corrected[key]), key).toBe(
          JSON.stringify(original[key]),
        );
    for (const key of [
      "subject",
      "order_number",
      "places",
      "checked_from",
      "checked_to",
      "search_data_available",
      "google_finding",
    ] as const)
      expect(JSON.stringify(result.report.two_source![key]), key).toBe(
        JSON.stringify(deliveredTwo[key]),
      );
    // The corrected JSON keeps the delivered key order.
    expect(Object.keys(result.report)).toEqual(Object.keys(order.report));
  });

  it("flags each Google summary whose text holds a search-phrase name", async () => {
    const result = ready(plan(await delivered()));
    expect(result.googleFlags).toEqual([{ ordinal: 1, prompt_id: id(1) }]);
  });
});

describe("Spec 026 C-04, steps 3 to 5: the writer's fields (AC-C3, AC-C4)", () => {
  it("lists every field the checks now reject or that cites a changed answer, and keeps every other one byte for byte", async () => {
    const order = await delivered();
    const result = ready(plan(order));
    const listed = result.listed.map((item) => item.path);
    // The synthetic writer's verdict and conclusion state the delivered
    // count; its findings cite every question.
    expect(listed).toEqual(
      expect.arrayContaining([
        "conclusion",
        "two_source_writing.verdict",
        "key_findings.0",
        "priorities.0",
        "priorities.1",
      ]),
    );
    expect(listed).not.toContain("priorities.2");
    expect(
      result.listed.find((item) => item.path === "priorities.1")!.reasons,
    ).toEqual(["It cites a changed answer: P2."]);
    // Without replacements nothing can be written.
    expect(result.status).toBe("blocked");
    expect(result.blocked.join(" ")).toContain("No replacements file");
    // Every writer field not listed is the delivered one.
    const original = order.report;
    expect(result.report.two_source_writing!.plan).toEqual(
      original.two_source_writing!.plan,
    );
    expect(result.report.priorities[2]).toEqual(original.priorities[2]);
  });

  it("takes each replacement from the founder's file and prints old and new side by side", async () => {
    const order = await delivered();
    const first = ready(plan(order));
    const file = replacementsFor(first, order.report);
    const result = ready(plan(order, { replacements: file }));
    expect(result.blocked).toEqual([]);
    expect(result.status).toBe("ready");
    const text = formatPlan(result);
    expect(text).toContain("Step 5. Every changed field, old and new");
    expect(text).toContain("  conclusion\n    old: ");
    expect(text).toContain(
      `    new: "Di ChatGPT, klinik Anda disebut di 2 dari 10 jawaban."`,
    );
    // The page and the PDF can show the corrected report.
    expect(text).toContain("Step 6. Ready");
  });

  it("writes nothing when a replacement fails a check", async () => {
    const order = await delivered();
    const first = ready(plan(order));
    const good = replacementsFor(first, order.report);
    const cases: Record<string, unknown>[] = [
      // Still the delivered count.
      { conclusion: "Di ChatGPT, klinik Anda disebut di 4 dari 10 jawaban." },
      // A count the facts contradict.
      { conclusion: "Di ChatGPT, klinik Anda disebut di 3 dari 10 jawaban." },
      // A quotation that is in no saved answer.
      {
        "two_source_writing.verdict":
          'Di ChatGPT, satu jawaban menyebut "klinik terbaik di seluruh Depok".',
      },
      // Contact data.
      {
        conclusion:
          "Di ChatGPT, klinik Anda disebut di 2 dari 10 jawaban. Hubungi 0812-3456-7890.",
      },
      // A finding left with no question.
      { "key_findings.0.evidence_prompt_ids": [] },
      // Not a writer field.
      { "two_source.counts.chatgpt.named": 4 },
    ];
    for (const bad of cases) {
      const result = ready(
        plan(order, {
          replacements: {
            ...good,
            replacements: { ...good.replacements, ...bad },
          },
        }),
      );
      expect(result.status, JSON.stringify(bad)).toBe("blocked");
    }
  });
});

describe("Spec 026 C-04, step 6: the write (AC-C1, AC-C3)", () => {
  let dir: string;
  let d1: ReturnType<typeof openFileD1>;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "nuave-correction-"));
    d1 = openFileD1(join(dir, "correction.sqlite"));
  });
  afterEach(() => {
    d1.close();
    rmSync(dir, { recursive: true, force: true });
  });

  /** The delivered order in the in-memory database, as production holds it. */
  async function stored(order: OrderExport, rows: OrderQuestionRow[]) {
    await d1.db
      .prepare(
        `INSERT INTO orders (id, email, business_name, website, mode,
           environment, state, created_at, expires_at, intake_json,
           report_json, completed_at, link_hash, link_expires_at, link_off,
           order_number)
         VALUES (?1, 'owner@example.com', ?2, ?3, 'live', 'production',
           'delivered', ?4, ?4, ?5, ?6, ?4, ?7, ?8, 0, ?9)`,
      )
      .bind(
        order.id,
        PHRASE,
        OWN_SITE,
        order.completed_at,
        order.intake_json,
        order.report_json,
        "h".repeat(64),
        order.link_expires_at,
        order.order_number,
      )
      .run();
    for (const row of rows)
      await d1.db
        .prepare(
          `INSERT INTO order_questions (order_id, prompt_id, position, status,
             observation_json, g_status, g_result_json, c_facts_json)
           VALUES (?1, ?2, ?3, 'done', ?4, 'done', ?5, ?6)`,
        )
        .bind(
          row.order_id,
          row.prompt_id,
          row.position,
          row.observation_json,
          row.g_result_json,
          row.c_facts_json,
        )
        .run();
  }

  function files(
    order: OrderExport,
    rows: OrderQuestionRow[],
    replacements: ReplacementFile | null,
  ) {
    const texts: Record<string, string> = {
      "order.json": JSON.stringify([{ results: [order] }]),
      "questions.json": JSON.stringify([{ results: rows }]),
      ...(replacements
        ? { "replacements.json": JSON.stringify(replacements) }
        : {}),
    };
    return (path: string) => {
      if (!(path in texts)) throw new Error(`no file ${path}`);
      return texts[path]!;
    };
  }

  function deps(readText: CorrectionDeps["readText"]) {
    const output: string[] = [];
    const execute = vi.fn(async (sql: string, target: "remote" | "local") => {
      void target;
      const row = await d1.db.prepare(sql).bind().first();
      return [{ results: row ? [row] : [] }];
    });
    return {
      output,
      execute,
      deps: {
        readText,
        out: (text: string) => output.push(text),
        now: () => NOW,
        execute,
      } satisfies CorrectionDeps,
    };
  }

  const base = ["--order", "order.json", "--questions", "questions.json"];
  const writeArgs = [
    "--write",
    "--local",
    "--author",
    "Founder",
    "--reason",
    "Spec 026 Part C: a search-phrase name was counted as the clinic.",
    "--explanation",
    "Versi pertama menghitung nama klinik lain sebagai nama klinik Anda di jawaban ChatGPT. Hitungan dan kalimat yang bergantung padanya sudah diperbaiki.",
  ];

  it("a dry run writes nothing, even when the correction is ready", async () => {
    const order = await delivered();
    const file = replacementsFor(ready(plan(order)), order.report);
    const run = deps(files(order.order, order.rows, file));
    expect(
      await runCorrection(
        [...base, "--replacements", "replacements.json"],
        run.deps,
      ),
    ).toBe(0);
    expect(run.execute).not.toHaveBeenCalled();
    expect(run.output.join("\n")).toContain("Dry run: nothing was written.");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("refuses a write without its author, reason and explanation, or with --derive-link-period", async () => {
    const order = await delivered();
    const file = replacementsFor(ready(plan(order)), order.report);
    const run = deps(files(order.order, order.rows, file));
    const withFile = [...base, "--replacements", "replacements.json"];
    expect(
      await runCorrection([...withFile, "--write", "--local"], run.deps),
    ).toBe(2);
    expect(
      await runCorrection(
        [...withFile, ...writeArgs, "--derive-link-period"],
        run.deps,
      ),
    ).toBe(2);
    expect(await runCorrection([...base, ...writeArgs], run.deps)).toBe(2);
    // A write names its database: --write alone never falls through to
    // production.
    const noTarget = writeArgs.filter((arg) => arg !== "--local");
    expect(noTarget).not.toContain("--remote");
    expect(await runCorrection([...withFile, ...noTarget], run.deps)).toBe(2);
    expect(run.execute).not.toHaveBeenCalled();
  });

  it("writes nothing when the saved report changed since the export (the same-report condition)", async () => {
    const order = await delivered();
    const file = replacementsFor(ready(plan(order)), order.report);
    await stored(order.order, order.rows);
    // The stored first version is no longer the exported one.
    d1.query(
      "UPDATE orders SET report_json = report_json || ' ' WHERE id = ?",
      ORDER_ID,
    );
    const run = deps(files(order.order, order.rows, file));
    expect(
      await runCorrection(
        [...base, "--replacements", "replacements.json", ...writeArgs],
        run.deps,
      ),
    ).toBe(1);
    expect(run.execute).toHaveBeenCalledTimes(1);
    expect(run.output.join("\n")).toContain("Nothing was written");
    expect(d1.query("SELECT * FROM report_corrections")).toEqual([]);
  });

  it("writes nothing when a replacement fails a check", async () => {
    const order = await delivered();
    const good = replacementsFor(ready(plan(order)), order.report);
    const bad = {
      ...good,
      replacements: {
        ...good.replacements,
        conclusion: "Di ChatGPT, klinik Anda disebut di 4 dari 10 jawaban.",
      },
    };
    await stored(order.order, order.rows);
    const run = deps(files(order.order, order.rows, bad));
    expect(
      await runCorrection(
        [...base, "--replacements", "replacements.json", ...writeArgs],
        run.deps,
      ),
    ).toBe(1);
    expect(run.execute).not.toHaveBeenCalled();
    expect(d1.query("SELECT * FROM report_corrections")).toEqual([]);
  });

  it("with its flag, adds version 2 and leaves orders.report_json byte for byte; readers serve it; the purge deletes it (AC-C1)", async () => {
    const order = await delivered();
    const file = replacementsFor(ready(plan(order)), order.report);
    await stored(order.order, order.rows);
    const before = d1.query<{ report_json: string; link_hash: string }>(
      "SELECT report_json, link_hash FROM orders WHERE id = ?",
      ORDER_ID,
    )[0]!;
    const run = deps(files(order.order, order.rows, file));
    const args = [...base, "--replacements", "replacements.json", ...writeArgs];
    expect(await runCorrection(args, run.deps)).toBe(0);
    expect(run.execute).toHaveBeenCalledTimes(1);
    expect(run.execute.mock.calls[0]![1]).toBe("local");
    const saved = d1.query<{
      version: number;
      report_json: string;
      author: string;
      explanation: string;
      created_at: string;
    }>("SELECT * FROM report_corrections WHERE order_id = ?", ORDER_ID);
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({
      version: CORRECTION_VERSION,
      author: "Founder",
      created_at: NOW.toISOString(),
    });
    const corrected = JSON.parse(saved[0]!.report_json) as AuditReport;
    expect(corrected.two_source!.counts.chatgpt.named).toBe(2);
    // C-01: the first version, and the link's secret, are unchanged.
    const after = d1.query<{ report_json: string; link_hash: string }>(
      "SELECT report_json, link_hash FROM orders WHERE id = ?",
      ORDER_ID,
    )[0]!;
    expect(after.report_json).toBe(before.report_json);
    expect(after.report_json).toBe(order.order.report_json);
    expect(after.link_hash).toBe(before.link_hash);
    // C-02: the link serves the corrected version, with its notice.
    const read = await reportForLink(d1.db, {
      linkHash: "h".repeat(64),
      environment: "production",
      now: NOW,
    });
    expect(read!.report_json).toBe(saved[0]!.report_json);
    expect(read!.correction).toEqual({
      version: 2,
      correctedAt: NOW.toISOString(),
      explanation: saved[0]!.explanation,
    });
    // Once only: a second write adds nothing.
    const again = deps(files(order.order, order.rows, file));
    expect(await runCorrection(args, again.deps)).toBe(1);
    expect(again.output.join("\n")).toContain("Nothing was written");
    expect(d1.query("SELECT * FROM report_corrections")).toHaveLength(1);
    // The 12-month purge deletes the order's corrections with it.
    expect(
      await purgeOrder(d1.db, {
        orderId: ORDER_ID,
        now: new Date("2027-11-01T00:00:00.000Z"),
      }),
    ).toBe(true);
    expect(
      d1.query("SELECT * FROM report_corrections WHERE order_id = ?", ORDER_ID),
    ).toEqual([]);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("the INSERT refuses an order that changed since the export", async () => {
    const order = await delivered();
    const file = replacementsFor(ready(plan(order)), order.report);
    await stored(order.order, order.rows);
    await d1.db
      .prepare("UPDATE orders SET link_off = 1 WHERE id = ?1")
      .bind(ORDER_ID)
      .run();
    const run = deps(files(order.order, order.rows, file));
    expect(
      await runCorrection(
        [...base, "--replacements", "replacements.json", ...writeArgs],
        run.deps,
      ),
    ).toBe(1);
    expect(d1.query("SELECT * FROM report_corrections")).toEqual([]);
  });
});

describe("Spec 026 C-03: the explanation's limits where a correction is saved", () => {
  const author = "Founder";
  const reason = "Spec 026 Part C.";
  const words = (n: number) =>
    `${Array.from({ length: n }, () => "kata").join(" ")}.`;

  it("at most 40 words and 280 characters, one sentence line, no contact data", () => {
    expect(
      correctionTextProblems({ explanation: words(40), reason, author }),
    ).toEqual([]);
    expect(
      correctionTextProblems({ explanation: words(41), reason, author }).join(
        " ",
      ),
    ).toContain("41 words; the limit is 40");
    const long = `${"a".repeat(EXPLANATION_MAX_CHARACTERS)}.`;
    expect(
      correctionTextProblems({ explanation: long, reason, author }).join(" "),
    ).toContain("281 characters; the limit is 280");
    expect(
      correctionTextProblems({
        explanation: `${"a".repeat(EXPLANATION_MAX_CHARACTERS - 1)}.`,
        reason,
        author,
      }),
    ).toEqual([]);
    for (const explanation of [
      "Tanpa titik di akhir",
      "Dua baris.\nIni baris kedua.",
      "Hubungi kami di admin@contoh.example.",
      "Telepon 0812-3456-7890.",
      "Versi pertama — salah.",
    ])
      expect(
        correctionTextProblems({ explanation, reason, author }).length,
        explanation,
      ).toBeGreaterThan(0);
  });

  it("the INSERT is never built past either limit, and the database refuses 281 characters", async () => {
    const order = await delivered();
    const input = {
      orderId: ORDER_ID,
      completedAt: COMPLETED,
      deliveredReportJson: order.order.report_json!,
      reportJson: order.order.report_json!,
      reason,
      author,
      now: NOW,
    };
    expect(() =>
      correctionInsertSql({ ...input, explanation: words(41) }),
    ).toThrow(/41 words/);
    expect(() =>
      correctionInsertSql({
        ...input,
        explanation: `${"a".repeat(EXPLANATION_MAX_CHARACTERS)}.`,
      }),
    ).toThrow(/281 characters/);
    const dir = mkdtempSync(join(tmpdir(), "nuave-correction-limit-"));
    const d1 = openFileD1(join(dir, "limit.sqlite"));
    try {
      await d1.db
        .prepare(
          `INSERT INTO orders (id, email, business_name, website, mode,
             environment, state, created_at, expires_at)
           VALUES (?1, '', '', '', 'live', 'production', 'delivered', ?2, ?2)`,
        )
        .bind(ORDER_ID, COMPLETED)
        .run();
      const insert = (explanation: string) =>
        d1.db
          .prepare(
            `INSERT INTO report_corrections (order_id, version, report_json,
               reason, author, explanation, created_at)
             VALUES (?1, 2, '{}', 'r', 'a', ?2, ?3)`,
          )
          .bind(ORDER_ID, explanation, COMPLETED)
          .run();
      await expect(insert("a".repeat(281))).rejects.toThrow(/CHECK/);
      await expect(insert("a".repeat(280))).resolves.toBeDefined();
    } finally {
      d1.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
