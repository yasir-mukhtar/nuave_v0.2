import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getCloudflareContext: vi.fn() }));
vi.mock("@opennextjs/cloudflare", () => ({
  getCloudflareContext: mocks.getCloudflareContext,
}));

import {
  assembleReportContent,
  normalizeReportEvidence,
  validateReportContent,
} from "../audit/contracts";
import type { DirectTenAuditContext } from "../audit/direct-ten-context-v2";
import { generateSyntheticLocalReport } from "../audit/local-direct-ten-audit";
import { lockedQuestionPackForMethod } from "../audit/locked-question-pack";
import { businessNames } from "../audit/own-names";
import type { AuditReport, ReportContent } from "../audit/types";
import { readChatGptAttempt, type ChatGptFacts } from "../checks/chatgpt";
import { readGoogleAttempt, type GoogleCheck } from "../checks/google";
import { namedOutcome } from "../checks/named";
import type { CheckSend } from "../checks/send";
import { openFileD1 } from "../spending/sqlite-d1.test-helper";
import { runOrders, type RunnerDeps } from "./runner";
import { approveOrder, type OrderQuestionRow } from "./store";
import {
  buildTwoSourceReport,
  TWO_SOURCE_CHECKS,
  twoSourceObservations,
  twoSourceReportFacts,
  twoSourceSetup,
} from "./two-source";
import {
  makeOrder,
  mailbox,
  T0,
  TWO_SOURCE_CONTEXT,
  TWO_SOURCE_ORIGINS,
} from "./orders.test-helper";

// Spec 026 Part B (AC-B1, AC-B2b, AC-B4): a synthetic fixture of NV-8XAPUF's
// P7 shape, built only from the spec's own example names and sites. No real
// order's data, no network, no provider call.

const PHRASE = "Klinik Dokter Gigi Terdekat";
const DENTES = "Klinik Gigi Dentes Depok | Klinik Dokter Gigi Terdekat Depok";
/** Spec 027 A-02: the name a report shows for it. */
const DENTES_SHOWN = "Klinik Gigi Dentes Depok";
const OWN_SITE = "https://mhdc.co.id/";
const DENTES_SITE = "https://klinikgigidentes.com/";
const SENYUM = "Klinik Senyum Depok";
const SENYUM_SITE = "https://senyum-depok.example/";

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
  rating: { rating_type: "Max5", value: 4.7, votes_count: 120, rating_max: 5 },
});

function chatgptResult(
  markdown: string,
  cards: ReturnType<typeof card>[] = [],
  entities: string[] = [],
) {
  return {
    model: "gpt-test",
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

/** The scripted ChatGPT answer for each question. */
function chatgptFor(ordinal: number) {
  switch (ordinal) {
    // The owner's own card, titled with the phrase, on its site.
    case 1:
      return chatgptResult(
        `Pilihan di Depok: **${PHRASE}** dan **${SENYUM}**.`,
        [card(PHRASE, OWN_SITE), card(SENYUM, SENYUM_SITE)],
        [SENYUM],
      );
    // The same title on another site, then with no website.
    case 2:
      return chatgptResult(`Ada **${PHRASE}** di Margonda.`, [
        card(PHRASE, DENTES_SITE),
      ]);
    case 3:
      return chatgptResult(`Coba **${PHRASE}**.`, [card(PHRASE)]);
    // AC-B2b: a branch card on the owner's site, and a brand entity titled
    // with the phrase alone.
    case 4:
      return chatgptResult(
        `**${PHRASE} Depok** buka sampai malam.`,
        [card(`${PHRASE} Depok`, "https://www.mhdc.co.id/cabang/depok")],
        [PHRASE],
      );
    // A matching name in the text.
    case 5:
      return chatgptResult("**MHDC Clinic** punya cabang di Depok.");
    case 6:
      return chatgptResult(`**${SENYUM}** sering direkomendasikan.`, [
        card(SENYUM, SENYUM_SITE),
      ]);
    // P7's shape: another clinic whose title holds the phrase.
    case 7:
      return chatgptResult(
        `Untuk anak, **${DENTES}** sering disebut.`,
        [card(DENTES, DENTES_SITE)],
        [DENTES],
      );
    default:
      return chatgptResult("Beberapa klinik gigi di Depok buka setiap hari.");
  }
}

/** The scripted Google page for each question. */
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
  const pack = (title: string, url: string, value: number, votes: number) => ({
    type: "local_pack",
    title,
    url,
    rating: { value, votes_count: votes, rating_max: 5 },
  });
  if (ordinal === 2)
    return {
      items: [
        overview("MHDC Group melayani perawatan gigi anak."),
        pack(PHRASE, OWN_SITE, 4.9, 210),
      ],
    };
  if (ordinal % 2 === 1)
    return {
      items: [
        overview(`${PHRASE} di Depok antara lain ${SENYUM}.`),
        pack(PHRASE, DENTES_SITE, 3.2, 999),
        pack(SENYUM, SENYUM_SITE, 4.5, 40),
      ],
    };
  return {
    items: [overview("Perawatan gigi anak sebaiknya dimulai sejak dini.")],
  };
}

const AT = new Date("2026-11-08T03:00:00.000Z");
const sent = (result: Record<string, unknown>, at = AT): CheckSend => ({
  outcome: "ok",
  statusCode: 20000,
  result,
  costUsd: 0,
  taskId: "task-test",
  startedAt: at,
  completedAt: at,
  transportError: null,
});

const SETUP = twoSourceSetup(INTAKE)!;

/** The saved question rows, read by the same readers the runner uses. */
function savedRows(): OrderQuestionRow[] {
  return PROMPTS.map((prompt, index) => {
    const chatgpt = readChatGptAttempt({
      send: sent(chatgptFor(index + 1)),
      prompt,
      attempt: 1,
      names: SETUP.names,
    });
    const google = readGoogleAttempt({
      send: sent(googleFor(index + 1)),
      promptId: prompt.prompt_id,
      question: prompt.question,
      locationCode: SETUP.google.code,
      locationName: SETUP.google.name,
      names: SETUP.names,
    });
    if (chatgpt.kind !== "answered" || google.kind !== "done")
      throw new Error("expected answers");
    return {
      order_id: "order-test",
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

const factsOf = (row: OrderQuestionRow) =>
  JSON.parse(row.c_facts_json!) as ChatGptFacts;
const googleOf = (row: OrderQuestionRow) =>
  JSON.parse(row.g_result_json!) as GoogleCheck;

describe("Spec 026 B-01 at the checks: search-phrase names do not decide 'named'", () => {
  const rows = savedRows();

  it("AC-B1: P7's answer is not named, though the whole list matches the phrase inside the Dentes title", () => {
    expect(SETUP.names.matching).toEqual(["MHDC Clinic", "MHDC Group"]);
    expect(factsOf(rows[6]!).named).toBe("absent");
    // The false match the spec removes: R-16 over every confirmed name.
    const observation = JSON.parse(rows[6]!.observation_json!) as {
      raw_answer: string;
      sources: { url: string; title: string }[];
    };
    expect(
      namedOutcome({
        text: observation.raw_answer,
        sources: observation.sources,
        names: SETUP.names.confirmed,
        ownSite: SETUP.names.source,
      }),
    ).toBe("named");
  });

  it("AC-B1: a card titled exactly with the phrase names the business on the owner's site only", () => {
    expect(factsOf(rows[0]!).named).toBe("named");
    expect(factsOf(rows[1]!).named).toBe("absent");
    expect(factsOf(rows[2]!).named).toBe("absent");
    // A matching name in the text names the business, as before.
    expect(factsOf(rows[4]!).named).toBe("named");
  });

  it("AC-B2b: a branch card on the owner's site and a brand entity with the phrase do not name the business", () => {
    expect(factsOf(rows[3]!).named).toBe("absent");
  });

  it("Google: the phrase alone does not name the business; a matching name does; the phrase's listing off the owner's site is not kept", () => {
    expect(googleOf(rows[0]!).named).toBe("absent");
    expect(googleOf(rows[0]!).businesses).toEqual([SENYUM]);
    expect(googleOf(rows[0]!).listings!.map((l) => l.name)).toEqual([SENYUM]);
    expect(googleOf(rows[1]!).named).toBe("named");
    // The owner's own listing under the phrase, on its site, is kept for its
    // row.
    expect(googleOf(rows[1]!).listings).toEqual([
      {
        name: PHRASE,
        website: OWN_SITE,
        rating: { value: 4.9, max: 5 },
        reviews: 210,
        card: false,
      },
    ]);
  });

  it("AC-B4: Bandung Skin Centre still decides 'named' on both sources", () => {
    const bsc = businessNames({
      ...CONTEXT,
      identity: {
        ...CONTEXT.identity,
        name: "Bandung Skin Centre",
        source: "https://bandungskincentre.example/",
        aliases: [],
      },
    });
    const chatgpt = readChatGptAttempt({
      send: sent(
        chatgptResult("Coba **Bandung Skin Centre** di Dago untuk jerawat."),
      ),
      prompt: PROMPTS[0]!,
      attempt: 1,
      names: bsc,
    });
    expect(chatgpt).toMatchObject({
      kind: "answered",
      facts: { named: "named" },
    });
    const google = readGoogleAttempt({
      send: sent({
        items: [
          {
            type: "ai_overview",
            markdown: "Bandung Skin Centre sering disebut untuk jerawat.",
          },
        ],
      }),
      promptId: PROMPTS[0]!.prompt_id,
      question: PROMPTS[0]!.question,
      locationCode: 1,
      locationName: "Bandung",
      names: bsc,
    });
    expect(google).toMatchObject({
      kind: "done",
      check: { outcome: "summary", named: "named" },
    });
  });
});

describe("Spec 026 B-01 in the report: the details and their checks agree with the checks", () => {
  const rows = savedRows();
  const observations = twoSourceObservations({
    rows,
    prompts: PROMPTS,
    synthetic: false,
    now: AT,
  });
  const facts = twoSourceReportFacts({
    rows,
    prompts: PROMPTS,
    subject: SETUP.subject,
    names: SETUP.names,
  });
  const content = assembleReportContent(
    {
      conclusion: "Ringkasan uji.",
      accuracy_status: "could_not_assess",
      key_findings: [
        {
          title: "Temuan uji",
          explanation: "Penjelasan uji.",
          evidence_prompt_ids: [id(7)],
        },
      ],
      priorities: [],
      assessments: PROMPTS.map((prompt) => ({
        prompt_id: prompt.prompt_id,
        recommendation: "not_assessed" as const,
        comparison: "not_observed" as const,
        information: "not_assessed" as const,
      })),
    },
    observations,
    CONTEXT,
    undefined,
    "direct-ten",
    "id",
    facts.answer_names,
  );
  const appearanceErrors = (errors: string[]) =>
    errors.filter((error) => /brand|recommendation/.test(error));

  it("the writer keeps the confirmed names; each answer is read with its matching names", () => {
    expect(facts.names).toEqual([PHRASE, "MHDC Clinic", "MHDC Group"]);
    expect(facts.answer_names![id(7)]).toEqual(["MHDC Clinic", "MHDC Group"]);
    expect(facts.answer_names![id(1)]).toEqual([
      "MHDC Clinic",
      "MHDC Group",
      PHRASE,
    ]);
    expect(facts.counts.chatgpt.named).toBe(2);
    expect(facts.counts.google.named).toBe(1);
  });

  it("AC-B1: P7 is absent in normalizeReportEvidence, and validateReportContent agrees", () => {
    const appearance = content.details.map((detail) => detail.appearance);
    expect(appearance).toEqual([
      "mentioned",
      "absent",
      "absent",
      "absent",
      "mentioned",
      "absent",
      "absent",
      "absent",
      "absent",
      "absent",
    ]);
    // The detail copy names the business by its confirmed name.
    expect(content.details[6]!.finding).toBe(
      `${PHRASE} tidak muncul dalam jawaban ini.`,
    );
    expect(
      appearanceErrors(
        validateReportContent(
          content,
          observations,
          CONTEXT,
          undefined,
          "direct-ten",
          facts.answer_names,
        ),
      ),
    ).toEqual([]);
    // A draft that claims P7 named the business is corrected by the one and
    // refused by the other, with the same names.
    const claimed: ReportContent = {
      ...content,
      details: content.details.map((detail, index) =>
        index === 6 ? { ...detail, appearance: "mentioned" } : detail,
      ),
    };
    expect(
      validateReportContent(
        claimed,
        observations,
        CONTEXT,
        undefined,
        "direct-ten",
        facts.answer_names,
      ),
    ).toContain(
      `${id(7)} claims the brand appeared, but the raw response does not name it.`,
    );
    expect(
      normalizeReportEvidence(
        claimed,
        observations,
        CONTEXT,
        undefined,
        "direct-ten",
        facts.answer_names,
      ).details[6]!.appearance,
    ).toBe("absent");
    // Without the per-answer names (every other path), the whole list is
    // used, as before Part B.
    expect(
      normalizeReportEvidence(
        claimed,
        observations,
        CONTEXT,
        undefined,
        "direct-ten",
      ).details[6]!.appearance,
    ).toBe("mentioned");
  });

  it("AC-B1, AC-B2b: the Dentes title is another business; the phrase alone and the owner's branch are not recorded", () => {
    const two = buildTwoSourceReport({
      report: content,
      rows,
      prompts: PROMPTS,
      observations,
      setup: SETUP,
      orderNumber: null,
    });
    // Spec 027 A-07: Part A's rules are the block's version step to v4,
    // and A-02 shows the Dentes listing without its descriptive tail.
    expect(two.version).toBe("nuave-two-source-v4");
    expect(two.match_names).toEqual(["MHDC Clinic", "MHDC Group"]);
    expect(two.other_businesses).toEqual({
      chatgpt: [SENYUM, DENTES_SHOWN],
      google: [SENYUM],
    });
    const recorded = JSON.stringify(two.competitors!.others);
    expect(recorded).not.toContain(`"${PHRASE}"`);
    expect(recorded).not.toContain(`"${PHRASE} Depok"`);
    expect(
      two.competitors!.others.find((fact) => fact.name === DENTES_SHOWN),
    ).toEqual({
      name: DENTES_SHOWN,
      spellings: [DENTES],
      chatgpt: [id(7)],
      google: [],
      cards: [id(7)],
      website: DENTES_SITE,
      rating: { value: 4.7, max: 5 },
      reviews: 120,
    });
    // The owner's row: its own card (P1) and its own map listing (P2), never
    // the same title's listing on another site.
    expect(two.competitors!.own).toEqual({
      cards: [id(1)],
      website: OWN_SITE,
      rating: { value: 4.9, max: 5 },
      reviews: 210,
    });
    expect(two.counts.chatgpt.named).toBe(2);
    expect(two.questions[6]!.chatgpt.named).toBe("absent");
  });
});

/* ------------------------------ the whole path ----------------------------- */

let dir: string;
let d1: ReturnType<typeof openFileD1>;
let clock: Date;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "nuave-names-"));
  d1 = openFileD1(join(dir, "orders.sqlite"));
  clock = T0;
});
afterEach(() => {
  d1.close();
  rmSync(dir, { recursive: true, force: true });
});

describe("Spec 026 Part B through the runner (AC-B1)", () => {
  it("delivers the report: P7 is not named in the saved counts, the details and the block", async () => {
    const orderId = await makeOrder(d1.db, { now: clock });
    const approved = await approveOrder(d1.db, {
      orderId,
      environment: "production",
      mode: "synthetic",
      intakeJson: JSON.stringify(INTAKE),
      businessName: PHRASE,
      promptIds: PROMPTS.map((prompt) => prompt.prompt_id),
      now: clock,
      twoSource: true,
    });
    expect(approved).toBe(true);
    const deps: RunnerDeps = {
      db: d1.db,
      environment: "production",
      mode: "synthetic",
      siteOrigin: "https://v2.nuave.test",
      now: () => clock,
      execute: async () => {
        throw new Error("a two-source order never calls the one-source path");
      },
      generateReport: generateSyntheticLocalReport,
      checks: {
        send: async (input) =>
          sent(
            input.source === "chatgpt"
              ? chatgptFor(input.ordinal)
              : googleFor(input.ordinal),
            clock,
          ),
      },
      sender: mailbox().sender,
      sleep: async () => {},
    };
    const state = () =>
      d1.query<{ state: string; report_json: string | null }>(
        `SELECT state, report_json FROM orders WHERE id = '${orderId}'`,
      )[0]!;
    for (
      let i = 0;
      i < 40 && !["delivered", "failed"].includes(state().state);
      i += 1
    ) {
      await runOrders(deps);
      clock = new Date(clock.getTime() + 60_000);
    }
    expect(state().state).toBe("delivered");
    const report = JSON.parse(state().report_json!) as AuditReport;
    const two = report.two_source!;
    expect(two.counts.chatgpt.named).toBe(2);
    expect(two.questions[6]!.chatgpt.named).toBe("absent");
    expect(report.details[6]!.appearance).toBe("absent");
    expect(report.details[0]!.appearance).toBe("mentioned");
    expect(report.measures.overall.appeared).toBe(2);
    expect(two.match_names).toEqual(["MHDC Clinic", "MHDC Group"]);
    expect(two.other_businesses.chatgpt).toEqual([SENYUM, DENTES_SHOWN]);
    // G-04: no phone number or email address in the new field.
    expect(JSON.stringify(two.match_names)).not.toMatch(/@|\d{6,}/);
  });
});
