import { describe, expect, it } from "vitest";
import {
  MENTION_LABEL,
  competitorRows,
  mentionState,
  shownObservations,
  sourceSentence,
  twoSourceView,
} from "@/app/audit/report/report-v2-data";
import { appendixNotes } from "@/lib/report-pdf/appendix";
import { answerWords } from "../audit/answer-text";
import { DATAFORSEO_CHATGPT_SYSTEM } from "../audit/approved-live-providers";
import { normalizeReportEvidence } from "../audit/contracts";
import type { DirectTenAuditContext } from "../audit/direct-ten-context-v2";
import { HEDGE_PHRASES, hedgedMention } from "../audit/hedge";
import { lockedQuestionPackForMethod } from "../audit/locked-question-pack";
import {
  groupBusinesses,
  sameBusiness,
  withoutListingTail,
} from "../audit/other-names";
import { reportConsistencyErrors } from "../audit/report-consistency";
import { ReportPipelineError } from "../audit/report-pipeline";
import { finishTwoSourceWriting } from "../audit/two-source-writing";
import type {
  AuditObservation,
  AuditReport,
  ReportContent,
} from "../audit/types";
import type { ChatGptFacts } from "../checks/chatgpt";
import { googleBusinesses, type GoogleCheck } from "../checks/google";
import type { BusinessListing } from "../checks/listings";
import { namedOutcome, type NamedOutcome } from "../checks/named";
import { withTwoSourceBlock } from "./runner";
import type { OrderQuestionRow } from "./store";
import {
  buildTwoSourceReport,
  TWO_SOURCE_CHECKS,
  twoSourceObservations,
  twoSourceReportFacts,
  twoSourceSetup,
  twoSourceWriterFacts,
} from "./two-source";
import { TWO_SOURCE_CONTEXT, TWO_SOURCE_ORIGINS } from "./orders.test-helper";

// Spec 027 Part A (AC-A1 to AC-A6): counts and labels the owner can trust.
// Every name, site and answer here is invented ("Klinik Aruna" and its
// neighbours); nothing comes from an order. No network, no provider call.

const OWN = "Klinik Aruna";
const OWN_SITE = "https://klinikaruna.co.id/";

const CONTEXT: DirectTenAuditContext = {
  ...TWO_SOURCE_CONTEXT,
  identity: {
    name: OWN,
    source: OWN_SITE,
    sourceOrigin: "owner",
    aliases: [],
    origin: "website",
  },
  category: { value: "Klinik gigi", origin: "website" },
  offerings: { value: ["Cabut gigi bungsu"], origin: "website" },
};
const WIRE_PROMPTS = Array.from({ length: 10 }, (_, index) => ({
  prompt_id: `NUAVE-DT-${String(index + 1).padStart(2, "0")}`,
  question: `Klinik gigi di Depok untuk kebutuhan ${index + 1}?`,
  review_status: "needs_human_review" as const,
}));
const PROMPTS = lockedQuestionPackForMethod({
  prompts: WIRE_PROMPTS,
  brief: CONTEXT,
  questionMethod: "direct-ten",
}).prompts;
const id = (ordinal: number) => PROMPTS[ordinal - 1]!.prompt_id;
const SETUP = twoSourceSetup({
  context: CONTEXT,
  prompts: PROMPTS,
  question_origins: TWO_SOURCE_ORIGINS,
  checks: TWO_SOURCE_CHECKS,
})!;
const AT = "2026-11-10T03:00:00.000Z";

type Source = { url: string; title: string };
type ChatGptAnswer = {
  text: string;
  sources?: Source[];
  businesses?: string[];
  listings?: BusinessListing[];
  /** What a check saved before Part A recorded. */
  saved?: NamedOutcome;
};
type GoogleAnswer = {
  text: string;
  references?: Source[];
  businesses?: string[];
  saved?: NamedOutcome;
};

const card = (
  name: string,
  website: string | null = null,
): BusinessListing => ({
  name,
  website,
  rating: { value: 4.6, max: 5 },
  reviews: 80,
  card: true,
});

function row(
  ordinal: number,
  chatgpt: ChatGptAnswer | null,
  google: GoogleAnswer | null,
): OrderQuestionRow {
  const prompt = PROMPTS[ordinal - 1]!;
  const observation: AuditObservation | null = chatgpt && {
    prompt_id: prompt.prompt_id,
    category: prompt.category,
    branded: prompt.branded,
    question: prompt.question,
    instruction_version: "nuave-chatgpt-app-v1",
    system: DATAFORSEO_CHATGPT_SYSTEM,
    requested_model: "chatgpt-app",
    returned_model: "gpt-test",
    response_id: `task-${ordinal}`,
    observed_at: AT,
    raw_answer: chatgpt.text,
    sources: chatgpt.sources ?? [],
    run_status: "completed",
    failure_reason: "",
    telemetry: [],
  };
  const facts: ChatGptFacts | null = chatgpt && {
    named: chatgpt.saved ?? "absent",
    location_code: 2360,
    location_name: "Indonesia",
    item_types: [],
    call_ms: 0,
    businesses: chatgpt.businesses ?? [],
    listings: chatgpt.listings ?? [],
  };
  const check: GoogleCheck = {
    version: "nuave-google-check-v1",
    prompt_id: prompt.prompt_id,
    question: prompt.question,
    location_code: 1007715,
    location_name: "Surabaya",
    observed_at: AT,
    outcome: google ? "summary" : "not_shown",
    text: google?.text ?? "",
    references: google?.references ?? [],
    named: google?.saved ?? "absent",
    businesses: google?.businesses ?? [],
    listings: [],
    task_id: `g-${ordinal}`,
    cost_usd: 0,
    call_ms: 0,
  };
  return {
    order_id: "order-trust",
    prompt_id: prompt.prompt_id,
    position: ordinal - 1,
    status: "done",
    attempts: 1,
    claim_owner: null,
    claim_until: null,
    next_attempt_at: null,
    last_failure: null,
    attempts_json: "[]",
    observation_json: observation ? JSON.stringify(observation) : null,
    g_status: "done",
    g_attempts: 1,
    g_next_attempt_at: null,
    g_last_failure: null,
    g_empty: 0,
    g_result_json: JSON.stringify(check),
    c_facts_json: facts ? JSON.stringify(facts) : null,
  };
}

const plain = (ordinal: number) =>
  row(
    ordinal,
    { text: `Klinik gigi di Depok untuk kebutuhan ${ordinal} cukup banyak.` },
    null,
  );

// The fixture, question by question.
const BSMILE_GOOGLE = "B•Smile Dental";
const BSMILE_MAP =
  "BSMILE Dental Spesialis Ortodontist | Behel Gigi | Scaling Gigi …";
const ROWS: OrderQuestionRow[] = [
  // P1 (AC-A1): the owner's name only in an image caption, under another
  // clinic. A check saved before Part A counted it as named.
  row(
    1,
    {
      text: `Untuk cabut gigi bungsu di Depok, pilihan yang sering disebut:\n\n1. **Bunga Dental Care**: dokter bedah mulut tersedia.\n   ![${OWN}](https://img.example/aruna.jpg)\n2. **Bunga Skin Clinic**: juga melayani konsultasi.`,
      businesses: ["Bunga Dental Care", "Bunga Skin Clinic"],
      saved: "named",
    },
    null,
  ),
  // P2 (AC-A1): the same name in the prose.
  row(
    2,
    {
      text: `${OWN} melayani cabut gigi bungsu dengan bius lokal.`,
      saved: "named",
    },
    null,
  ),
  // P3 (AC-A2): one business, two spellings, one per source.
  row(
    3,
    {
      text: `Untuk behel, ChatGPT menampilkan:\n\nBisnis yang ditampilkan ChatGPT:\n- ${BSMILE_MAP} · rating 4.8`,
      businesses: [BSMILE_MAP],
      listings: [card(BSMILE_MAP, "https://bsmile.example/")],
    },
    {
      text: `${BSMILE_GOOGLE} dikenal untuk perawatan behel di Depok.`,
      businesses: [BSMILE_GOOGLE],
    },
  ),
  // P4 (AC-A3): a business only Google names.
  row(
    4,
    { text: "Beberapa klinik di Depok melayani scaling." },
    {
      text: "Rumah Senyum Kemang melayani scaling dan pembersihan karang gigi.",
      businesses: ["Rumah Senyum Kemang"],
    },
  ),
  // P5 (AC-A4): a hedged mention, recommended by the writer's reading.
  row(
    5,
    {
      text: `- **${OWN}**: dekat stasiun; tanyakan dahulu apakah konsultasi gratis.\n- **Bunga Dental Care**: buka sampai malam.`,
      saved: "named",
    },
    {
      text: `${OWN} bisa jadi pilihan, tetapi pastikan dulu jadwal dokternya.`,
      saved: "named",
    },
  ),
  // P6 (AC-A4): a plain recommendation.
  row(
    6,
    {
      text: `Saya merekomendasikan ${OWN} untuk cabut gigi bungsu.`,
      saved: "named",
    },
    {
      text: `${OWN} direkomendasikan untuk perawatan saluran akar.`,
      saved: "named",
    },
  ),
  // P7 (AC-A5): Google cites two branch map pages; the summary does not
  // name the clinic. Saved before Part A as "situs dikutip".
  row(
    7,
    { text: "Klinik di Depok banyak pilihannya." },
    {
      text: "Beberapa klinik gigi di Depok buka setiap hari.",
      references: [
        {
          url: "https://maps.example/place/klinik-aruna-cabang-margonda",
          title: `${OWN} Cabang Margonda - Peta`,
        },
        {
          url: "https://maps.example/place/klinik-aruna-cabang-cinere",
          title: `${OWN} Cabang Cinere - Peta`,
        },
      ],
      saved: "source_only",
    },
  ),
  // P8 (AC-A5): ChatGPT links the owner's site inside a sentence but cites
  // no source; P9: ChatGPT cites a page on the owner's site.
  row(
    8,
    {
      text: `Harga cabut gigi bungsu mulai Rp1,5 juta ([klinikaruna.co.id](${OWN_SITE}harga)).`,
      saved: "source_only",
    },
    null,
  ),
  row(
    9,
    {
      text: "Harga cabut gigi bungsu di Depok berkisar Rp1 sampai Rp3 juta.",
      sources: [{ url: `${OWN_SITE}harga`, title: "Daftar harga" }],
    },
    null,
  ),
  plain(10),
];

const observations = twoSourceObservations({
  rows: ROWS,
  prompts: PROMPTS,
  synthetic: false,
  now: new Date(AT),
});
const details = PROMPTS.map((prompt) => ({
  prompt_id: prompt.prompt_id,
  recommendation: "recommended" as const,
})) as unknown as AuditReport["details"];
const two = buildTwoSourceReport({
  report: { details },
  rows: ROWS,
  prompts: PROMPTS,
  observations,
  setup: SETUP,
  orderNumber: "NV-TEST01",
});
const q = (ordinal: number) => two.questions[ordinal - 1]!;
const fact = (name: string) =>
  two.competitors!.others.find((item) => item.name === name);

describe("Spec 027 A-01: count the answer's words, not its attachments", () => {
  it("AC-A1: a name only in an image caption is not named; the same name in the prose is", () => {
    expect(q(1).chatgpt.named).toBe("absent");
    expect(q(2).chatgpt.named).toBe("named");
    // P2, P5 and P6 name the clinic; P1's caption does not count.
    expect(two.counts.chatgpt.named).toBe(3);
  });

  it("the writer's counts read the same words", () => {
    const facts = twoSourceReportFacts({
      rows: ROWS,
      prompts: PROMPTS,
      subject: SETUP.subject,
      names: SETUP.names,
    });
    expect(facts.counts.chatgpt.named).toBe(two.counts.chatgpt.named);
    expect(facts.counts.google.named).toBe(two.counts.google.named);
  });

  it("the report shows and the writer reads the cleaned text; the saved answer is unchanged", () => {
    const report = { two_source: two } as AuditReport;
    const shown = shownObservations(report, observations);
    expect(shown[0]!.raw_answer).not.toContain("![");
    expect(shown[0]!.raw_answer).not.toContain(OWN);
    expect(shown[0]!.raw_answer).toContain("Bunga Dental Care");
    expect(observations[0]!.raw_answer).toContain(`![${OWN}]`);
    const writer = twoSourceWriterFacts({
      rows: ROWS,
      prompts: PROMPTS,
      observations,
      setup: SETUP,
    });
    expect(writer.questions[6]!.google_text).not.toContain("http");
  });

  it("removes images with their captions, bare addresses and citation-pill lines, keeps a link's words", () => {
    const raw = [
      "Pilihan di Depok:",
      "",
      "1. **Klinik Melati** buka 24 jam. ![Klinik Aruna](https://img.example/a.jpg)",
      '![Foto](https://img.example/b(1).jpg "judul")',
      "- [Klinik Aruna](https://klinikaruna.co.id/)",
      "[caribisnis.id](https://caribisnis.id/a)[www.halodoc.com](https://www.halodoc.com/b)",
      "Lihat [Klinik Kenanga](https://kenanga.com/) atau https://kenanga.com/promo.",
      "Info: kenanga.co.id/harga dan drg. Linda di Jl.Sudirman.",
      "| Klinik | Situs |",
      "| --- | --- |",
      "| Melati | [melati.id](https://melati.id/) |",
    ].join("\n");
    const words = answerWords(raw);
    expect(words).toBe(
      [
        "Pilihan di Depok:",
        "",
        "1. **Klinik Melati** buka 24 jam.",
        "- Klinik Aruna",
        "Lihat Klinik Kenanga atau.",
        "Info: dan drg. Linda di Jl.Sudirman.",
        "| Klinik | Situs |",
        "| --- | --- |",
        "| Melati | |",
      ].join("\n"),
    );
    expect(answerWords(words)).toBe(words);
  });

  it("A-01: a line that is only a linked business name keeps the name, and it counts as named", () => {
    const named = (text: string) =>
      namedOutcome({ text, sources: [], names: [OWN], ownSite: OWN_SITE });
    for (const text of [
      `1. **[${OWN}](https://maps.google.com/?cid=1)**\n   - Buka setiap hari\n   - Dekat stasiun`,
      `### [${OWN}](https://klinikaruna.co.id/)`,
      `- [${OWN}](https://klinikaruna.co.id/)`,
      `**[${OWN}](https://klinikaruna.co.id/)**`,
      `1. [${OWN}][1]\n\n[1]: https://klinikaruna.co.id/`,
    ]) {
      expect(answerWords(text)).toContain(OWN);
      expect(named(text)).toBe("named");
    }
  });

  it("A-01: keeps a sentence that looks like a reference, business names with dots, and words around removed markup apart", () => {
    expect(answerWords(`[Rekomendasi]: ${OWN} buka setiap hari.`)).toBe(
      `[Rekomendasi]: ${OWN} buka setiap hari.`,
    );
    expect(
      answerWords("klinik dr.ayu skin care dan d.smile dental di Depok."),
    ).toBe("klinik dr.ayu skin care dan d.smile dental di Depok.");
    expect(answerWords(`${OWN}<img src="x">buka.`)).toBe(`${OWN} buka.`);
    expect(answerWords(`${OWN}![foto](https://img.example/a.jpg)buka.`)).toBe(
      `${OWN} buka.`,
    );
  });
});

describe("Spec 027 A-02: one business, one name", () => {
  it("AC-A2: two spellings of one business are one row with one short name; businesses that share a first word stay apart", () => {
    const bsmile = fact(BSMILE_GOOGLE);
    expect(bsmile).toBeDefined();
    expect(bsmile!.spellings).toEqual([BSMILE_MAP, BSMILE_GOOGLE]);
    expect(bsmile!.chatgpt).toEqual([id(3)]);
    expect(bsmile!.google).toEqual([id(3)]);
    expect(bsmile!.website).toBe("https://bsmile.example/");
    expect(
      two.competitors!.others.filter((item) => /smile/i.test(item.name)),
    ).toHaveLength(1);
    expect(fact("Bunga Dental Care")).toBeDefined();
    expect(fact("Bunga Skin Clinic")).toBeDefined();
    expect(two.other_businesses.chatgpt).toContain(BSMILE_GOOGLE);
    expect(two.other_businesses.chatgpt).not.toContain(BSMILE_MAP);
  });

  it("folds case, punctuation, bullets, dots and spaces, drops a listing's tail, and keeps unsure pairs apart", () => {
    expect(withoutListingTail(BSMILE_MAP)).toBe(
      "BSMILE Dental Spesialis Ortodontist",
    );
    expect(sameBusiness("J.Smile Dental", "jsmile dental")).toBe(true);
    expect(sameBusiness("Bunga Dental Care", "Bunga Skin Clinic")).toBe(false);
    // A one-word prefix, or a prefix of generic words only, never merges.
    expect(sameBusiness("Bunga", "Bunga Dental Care")).toBe(false);
    expect(sameBusiness("Klinik Gigi", "Klinik Gigi Melati")).toBe(false);
    expect(sameBusiness("Melati Dental", "Melati Dental Cinere")).toBe(true);
    expect(
      groupBusinesses(["Melati Dental Cinere", "Melati Dental", "Kenanga"]),
    ).toEqual([
      {
        name: "Melati Dental",
        spellings: ["Melati Dental Cinere", "Melati Dental"],
      },
      { name: "Kenanga", spellings: ["Kenanga"] },
    ]);
  });

  it("A-02: the rows never depend on the order the names arrive in; a prefix of two different longer names merges with none", () => {
    const rows = (names: string[]) =>
      groupBusinesses(names)
        .map((group) => ({
          name: group.name,
          spellings: [...group.spellings].sort(),
        }))
        .sort((a, b) => (a.name < b.name ? -1 : 1));
    const branches = [
      "Melati Dental Cinere",
      "Melati Dental Bintaro",
      "Melati Dental",
    ];
    const expected = [
      { name: "Melati Dental", spellings: ["Melati Dental"] },
      { name: "Melati Dental Bintaro", spellings: ["Melati Dental Bintaro"] },
      { name: "Melati Dental Cinere", spellings: ["Melati Dental Cinere"] },
    ];
    expect(rows(branches)).toEqual(expected);
    expect(rows([...branches].reverse())).toEqual(expected);
    expect(
      rows(["Melati Dental", "Melati Dental Bintaro", "Melati Dental Cinere"]),
    ).toEqual(expected);
    // One shorter and one longer name still merge, in either order.
    const pair = [
      {
        name: "Melati Dental",
        spellings: ["Melati Dental", "Melati Dental Cinere"],
      },
    ];
    expect(rows(["Melati Dental", "Melati Dental Cinere"])).toEqual(pair);
    expect(rows(["Melati Dental Cinere", "Melati Dental"])).toEqual(pair);
  });
});

describe("Spec 027 A-02 at the Google check", () => {
  it("records a map listing the summary names, though its title carries a descriptive tail", () => {
    const result = {
      items: [
        {
          type: "local_pack",
          title: "Rumah Senyum Kemang | Scaling Gigi | Behel",
          url: "https://senyum.example/",
        },
      ],
    };
    expect(
      googleBusinesses(
        result,
        "Rumah Senyum Kemang melayani scaling.",
        SETUP.names,
      ),
    ).toEqual(["Rumah Senyum Kemang | Scaling Gigi | Behel"]);
  });
});

describe("Spec 027 A-03: competitors from both sources", () => {
  it("AC-A3: a business only Google names is counted, with a Google count above zero", () => {
    const senyum = fact("Rumah Senyum Kemang");
    expect(senyum).toMatchObject({ chatgpt: [], google: [id(4)] });
    expect(two.other_businesses.google).toContain("Rumah Senyum Kemang");
    const rows = competitorRows(two, observations, [OWN]).counted;
    expect(rows.find((r) => r.name === "Rumah Senyum Kemang")).toMatchObject({
      chatgpt: 0,
      google: 1,
    });
  });
});

describe("Spec 027 A-04: recommended means recommended", () => {
  it("AC-A4: a hedged mention is named and not recommended; a plain recommendation is both", () => {
    expect(q(5).chatgpt).toMatchObject({ named: "named", recommended: false });
    expect(q(6).chatgpt).toMatchObject({ named: "named", recommended: true });
    expect(two.counts.chatgpt.recommended).toBe(2);
    // P2 and P6 recommended; P5 hedged.
    expect(mentionState(q(5), "chatgpt")).toBe("mentioned");
    expect(mentionState(q(6), "chatgpt")).toBe("recommended");
  });

  it("AC-A4: the writer's Google reading cannot override a hedge", () => {
    const facts = {
      ...twoSourceReportFacts({
        rows: ROWS,
        prompts: PROMPTS,
        subject: SETUP.subject,
        names: SETUP.names,
      }),
      writer: twoSourceWriterFacts({
        rows: ROWS,
        prompts: PROMPTS,
        observations,
        setup: SETUP,
      }),
    };
    expect(facts.hedged?.[id(5)]).toEqual({ chatgpt: true, google: true });
    const readings = [
      { prompt_id: id(5), recommended: true },
      { prompt_id: id(6), recommended: true },
    ];
    const content = {
      key_findings: [],
      priorities: [],
      details: [],
      two_source_writing: {
        verdict: "",
        competitor_reasons: [],
        takeaways: [],
        plan: [],
        topic_names: [],
        google_readings: readings,
      },
    } as unknown as ReportContent;
    const finished = finishTwoSourceWriting(content, facts, observations);
    expect(finished.content.two_source_writing!.google_readings).toEqual([
      { prompt_id: id(5), recommended: false },
      { prompt_id: id(6), recommended: true },
    ]);
    // The page shows the reading as saved: the decision made here.
    const view = twoSourceView({
      two_source: two,
      two_source_writing: finished.content.two_source_writing,
    });
    expect(mentionState(view.questions[4]!, "google")).toBe("mentioned");
    expect(mentionState(view.questions[5]!, "google")).toBe("recommended");
  });

  it("AC-A4: the report contracts turn a hedged 'recommended' into not recommended", () => {
    const content = {
      conclusion: "",
      accuracy_status: "no_clear_issues",
      key_findings: [],
      priorities: [],
      observed_competitors: [],
      details: [5, 6].map((ordinal) => ({
        prompt_id: id(ordinal),
        run: "completed",
        appearance: "not_assessed",
        recommendation: "recommended",
        comparison: "not_assessed",
        information: "not_assessed",
        finding: "",
        evidence_note: "",
        answer_excerpt: "",
        source_urls: [],
      })),
    } as unknown as ReportContent;
    const normalized = normalizeReportEvidence(
      content,
      observations,
      CONTEXT,
      undefined,
      "direct-ten",
    );
    expect(normalized.details.map((d) => d.recommendation)).toEqual([
      "not_recommended",
      "recommended",
    ]);
  });

  it("keeps the phrases in one list; a hedge counts only in the name's own sentence, and a sentence that names another business decides nothing", () => {
    const OTHERS = ["Klinik Melati", "Bunga Dental Care"];
    const hedged = (text: string) => hedgedMention(text, [OWN], OTHERS);
    expect(HEDGE_PHRASES).toEqual(
      expect.arrayContaining([
        "tanyakan dahulu",
        "pastikan dulu",
        "belum tentu",
        "perlu dikonfirmasi",
        "cek dulu",
      ]),
    );
    for (const phrase of HEDGE_PHRASES)
      expect(hedged(`${OWN} buka hari Minggu, ${phrase} jamnya.`)).toBe(true);
    expect(hedged(`${OWN}: tanyakan dahulu apakah konsultasinya gratis.`)).toBe(
      true,
    );
    // Another sentence, or a nested line, is not the name's sentence.
    expect(hedged(`${OWN} buka hari Minggu. Cek dulu promo klinik lain.`)).toBe(
      false,
    );
    expect(
      hedged(`1. **${OWN}**\n   - Catatan: perlu dikonfirmasi biayanya.`),
    ).toBe(false);
    // A hedge about another clinic in the same sentence, or a closing tip
    // naming two clinics, decides nothing.
    expect(
      hedged(
        `${OWN} buka sampai malam, sedangkan Klinik Melati belum tentu ada dokter jaga.`,
      ),
    ).toBe(false);
    expect(
      hedged(
        `Tips: sebelum datang ke ${OWN} atau Bunga Dental Care, cek dulu jadwal dokternya.`,
      ),
    ).toBe(false);
    // "pastikan" alone is no hedge.
    expect(hedged(`Pastikan Anda datang ke ${OWN} pagi.`)).toBe(false);
    // "dll." ends a sentence before a capital letter.
    expect(
      hedged(
        `Klinik Melati melayani scaling, behel, dll. ${OWN} buka hari Minggu, cek dulu jadwalnya.`,
      ),
    ).toBe(true);
    expect(hedged(`${OWN} melayani scaling, dll. cek dulu jadwalnya.`)).toBe(
      true,
    );
  });

  it("A-04: the page shows the hedge decision made when the report was made, with every recorded business (an 11th one too)", () => {
    const ELEVENTH = "Klinik Kesebelas";
    const recorded = [
      ...Array.from({ length: 10 }, (_, i) => `Klinik Nomor ${i + 1} Depok`),
      ELEVENTH,
    ];
    const rows = ROWS.map((item, index) =>
      index === 9
        ? row(
            10,
            {
              text: `Pilihan di Depok: ${recorded.join(", ")}.`,
              businesses: recorded,
            },
            {
              text: `${OWN} dan ${ELEVENTH} buka hari Minggu, pastikan dulu jadwal dokternya.`,
              saved: "named",
            },
          )
        : item,
    );
    const obs = twoSourceObservations({
      rows,
      prompts: PROMPTS,
      synthetic: false,
      now: new Date(AT),
    });
    const block = buildTwoSourceReport({
      report: { details },
      rows,
      prompts: PROMPTS,
      observations: obs,
      setup: SETUP,
      orderNumber: "NV-TEST01",
    });
    // The 11th business is past the saved lists' cap of ten.
    expect(block.other_businesses.chatgpt).not.toContain(ELEVENTH);
    const facts = {
      ...twoSourceReportFacts({
        rows,
        prompts: PROMPTS,
        subject: SETUP.subject,
        names: SETUP.names,
      }),
      writer: twoSourceWriterFacts({
        rows,
        prompts: PROMPTS,
        observations: obs,
        setup: SETUP,
      }),
    };
    // The sentence names another business: the hedge decides nothing.
    expect(facts.hedged?.[id(10)]?.google).toBe(false);
    const content = {
      key_findings: [],
      priorities: [],
      details: [],
      two_source_writing: {
        verdict: "",
        competitor_reasons: [],
        takeaways: [],
        plan: [],
        topic_names: [],
        google_readings: [{ prompt_id: id(10), recommended: true }],
      },
    } as unknown as ReportContent;
    const writing = finishTwoSourceWriting(content, facts, obs).content
      .two_source_writing;
    expect(writing!.google_readings).toEqual([
      { prompt_id: id(10), recommended: true },
    ]);
    const view = twoSourceView({
      two_source: block,
      two_source_writing: writing,
    });
    expect(mentionState(view.questions[9]!, "google")).toBe("recommended");
    expect(
      reportConsistencyErrors({
        two: block,
        observations: obs,
        facts,
        writing,
      }),
    ).toEqual([]);
  });

  it("A-04: a hedge about another clinic in the owner's sentence leaves a recommendation standing", () => {
    const rows = ROWS.map((item, index) =>
      index === 5
        ? row(
            6,
            {
              text: `Saya merekomendasikan ${OWN}; untuk Bunga Dental Care, tanyakan dahulu biayanya.`,
              businesses: ["Bunga Dental Care"],
              saved: "named",
            },
            null,
          )
        : item,
    );
    const block = buildTwoSourceReport({
      report: { details },
      rows,
      prompts: PROMPTS,
      observations: twoSourceObservations({
        rows,
        prompts: PROMPTS,
        synthetic: false,
        now: new Date(AT),
      }),
      setup: SETUP,
      orderNumber: "NV-TEST01",
    });
    expect(block.questions[5]!.chatgpt).toMatchObject({
      named: "named",
      recommended: true,
    });
  });
});

describe("Spec 027 A-05: say what was cited", () => {
  it("AC-A5: a cited branch map page with no naming gets its own state and label, never named or 'situs dikutip'", () => {
    expect(q(7).google.named).toBe("source_listed");
    expect(mentionState(q(7), "google")).toBe("listed");
    expect(MENTION_LABEL.listed).toBe("Masuk daftar sumber, tidak disebut");
    expect(two.counts.google.named).toBe(2);
    expect(sourceSentence(two, "google")).not.toContain("dikutip");
    const notes = appendixNotes(two, q(7), observations, two.match_names!);
    expect(notes.some((note) => note.kind === "cited")).toBe(false);
    expect(two.topics_missing.map((row) => row.prompt_id)).toContain(id(7));
  });

  it("AC-A5: 'situs dikutip' only for a cited address on the owner's site, never beside 'no source cited'", () => {
    // P8 links the owner's site in a sentence but its source list is empty.
    expect(q(8).chatgpt.named).toBe("absent");
    const notes8 = appendixNotes(two, q(8), observations, two.match_names!);
    expect(notes8.map((note) => note.kind)).not.toContain("cited");
    expect(notes8.map((note) => note.kind)).toContain("no_sources");
    // P9 cites a page on the owner's site.
    expect(q(9).chatgpt.named).toBe("source_only");
    expect(mentionState(q(9), "chatgpt")).toBe("cited");
    const notes9 = appendixNotes(two, q(9), observations, two.match_names!);
    expect(notes9.map((note) => note.kind)).toContain("cited");
    expect(notes9.map((note) => note.kind)).not.toContain("no_sources");
  });
});

describe("Spec 027 A-06: numbers agree before the report is saved", () => {
  it("passes a report whose counts come from its per-question facts", () => {
    expect(
      reportConsistencyErrors({
        two,
        observations,
        facts: twoSourceReportFacts({
          rows: ROWS,
          prompts: PROMPTS,
          subject: SETUP.subject,
          names: SETUP.names,
        }),
      }),
    ).toEqual([]);
  });

  it("AC-A6: rejects a summary count that differs from the per-question facts", () => {
    const wrong = {
      ...two,
      counts: {
        ...two.counts,
        chatgpt: { ...two.counts.chatgpt, named: two.counts.chatgpt.named + 1 },
      },
    };
    expect(reportConsistencyErrors({ two: wrong, observations })).toEqual([
      "ChatGPT named is 4, but the per-question facts give 3.",
    ]);
    expect(
      reportConsistencyErrors({
        two,
        observations,
        facts: {
          counts: {
            chatgpt: { completed: 10, named: 4 },
            google: { completed: 10, summaries: 5, named: 2 },
          },
        },
      }),
    ).toEqual([
      "The writer's ChatGPT named is 4, but the per-question facts give 3.",
    ]);
  });

  it("AC-A6: rejects a page that would show a hedged answer as recommended", () => {
    const facts = twoSourceReportFacts({
      rows: ROWS,
      prompts: PROMPTS,
      subject: SETUP.subject,
      names: SETUP.names,
    });
    // A reading saved without the hedge decision (P5's Google answer).
    const writing = {
      verdict: "",
      competitor_reasons: [],
      takeaways: [],
      plan: [],
      topic_names: [],
      google_readings: [{ prompt_id: id(5), recommended: true }],
    } as unknown as AuditReport["two_source_writing"];
    expect(
      reportConsistencyErrors({ two, observations, facts, writing }),
    ).toEqual([
      "Question 5: the page shows google as recommended though its mention is hedged.",
    ]);
  });

  it("AC-A6: rejects a page with contradicting notes", () => {
    // "Situs dikutip" beside "Jawaban ChatGPT tidak mengutip sumber".
    const contradicting = {
      ...two,
      questions: two.questions.map((question, index) =>
        index === 7
          ? {
              ...question,
              chatgpt: { ...question.chatgpt, named: "source_only" as const },
            }
          : question,
      ),
    };
    expect(
      reportConsistencyErrors({ two: contradicting, observations }),
    ).toEqual([
      "Question 8: chatgpt says its site was cited and that the answer cites no source.",
    ]);
  });

  it("AC-A6: an order whose block disagrees with the writer's counts fails on the existing integrity path", () => {
    // A ChatGPT check marked done whose answer was never saved: the writer
    // would count it, the block cannot.
    const rows = ROWS.map((item, index) =>
      index === 9 ? { ...item, observation_json: null } : item,
    );
    const report = { details } as unknown as AuditReport;
    let thrown: unknown;
    try {
      withTwoSourceBlock(report, {
        rows,
        prompts: PROMPTS,
        observations: twoSourceObservations({
          rows,
          prompts: PROMPTS,
          synthetic: false,
          now: new Date(AT),
        }),
        setup: SETUP,
        orderNumber: "NV-TEST01",
      });
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(ReportPipelineError);
    expect((thrown as ReportPipelineError).code).toBe(
      "REPORT_INTEGRITY_FAILURE",
    );
  });
});

describe("Spec 027 A-07: old reports stay as delivered", () => {
  it("a report saved before Part A renders its saved outcomes and answers unchanged", () => {
    const old = {
      ...two,
      version: "nuave-two-source-v3" as const,
      questions: two.questions.map((question, index) =>
        index === 6
          ? {
              ...question,
              google: {
                ...question.google,
                named: "source_only" as const,
                text: "![Peta](https://img.example/p.png) Klinik di Depok.",
              },
            }
          : question,
      ),
    };
    const report = { two_source: old } as AuditReport;
    expect(shownObservations(report, observations)).toBe(observations);
    const view = twoSourceView(report);
    expect(view.questions[6]!.google.text).toContain("![Peta]");
    expect(mentionState(view.questions[6]!, "google")).toBe("cited");
    expect(two.version).toBe("nuave-two-source-v4");
  });
});
