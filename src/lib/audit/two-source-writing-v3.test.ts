import { zodTextFormat } from "openai/helpers/zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { describe, expect, it } from "vitest";
import { validateReportLanguageRevision } from "./report-language";
import type {
  TwoSourceReportFacts,
  TwoSourceWriterFacts,
} from "./two-source-report";
import {
  TWO_SOURCE_WRITING_LIMITS,
  decisionProblems,
  dashViolations,
  finishV3Writing,
  momentCaptionProblems,
  introProblems,
  repairDashes,
  saveableTwoSourceWriting,
  v3WritingViolations,
} from "./two-source-writing";
import {
  TWO_SOURCE_WRITING_VERSION,
  TWO_SOURCE_WRITING_VERSION_V1,
  reportContentSchema,
  twoSourceWritingSynthesisClaudeSchema,
  twoSourceWritingSynthesisSchema,
  type AuditObservation,
  type ReportContent,
} from "./types";

/* q1: ChatGPT and Google name the business.
 * q2: ChatGPT names Klinik Satu and Klinik Dua, not the business (the
 *     moment). Google's summary names Klinik Dua. */
const observations = [
  {
    prompt_id: "q1",
    question: "Pertanyaan q1?",
    raw_answer: "Klinik Fiksi buka di Depok.",
    run_status: "completed",
    sources: [],
  },
  {
    prompt_id: "q2",
    question: "Pertanyaan q2?",
    raw_answer: "Klinik Satu dan Klinik Dua cocok untuk jerawat.",
    run_status: "completed",
    sources: [],
  },
] as unknown as AuditObservation[];

const facts: TwoSourceReportFacts & { writer: TwoSourceWriterFacts } = {
  subject: "klinik",
  names: ["Klinik Fiksi"],
  counts: {
    chatgpt: { completed: 2, named: 1 },
    google: { completed: 2, summaries: 2, named: 1 },
  },
  google: [
    {
      prompt_id: "q1",
      outcome: "summary",
      business_named: true,
      cited_domains: [],
    },
    {
      prompt_id: "q2",
      outcome: "summary",
      business_named: false,
      cited_domains: [],
    },
  ],
  writer: {
    questions: [
      {
        prompt_id: "q1",
        ordinal: 1,
        topic: "jerawat",
        volume: null,
        named: { chatgpt: "named", google: "named" },
        google_text: "Klinik Fiksi.",
        businesses: { chatgpt: [], google: [] },
      },
      {
        prompt_id: "q2",
        ordinal: 2,
        topic: "jerawat",
        volume: null,
        named: { chatgpt: "absent", google: "absent" },
        google_text: "Klinik Dua menangani jerawat.",
        businesses: {
          chatgpt: ["Klinik Satu", "Klinik Dua"],
          google: ["Klinik Dua"],
        },
      },
    ],
    businesses: ["Klinik Satu", "Klinik Dua"],
    moment: { prompt_id: "q2", source: "chatgpt" },
  },
};

function detail(id: string, appearance: string) {
  return {
    prompt_id: id,
    run: "completed",
    appearance,
    recommendation: "not_assessed",
    comparison: "not_observed",
    information: "not_assessed",
    finding: "",
    answer_excerpt: "",
    evidence_note: "",
    source_urls: [],
  };
}

function report(
  writing: Partial<NonNullable<ReportContent["two_source_writing"]>> = {},
  items: (number | undefined)[] = [1, 6],
): ReportContent {
  return {
    conclusion: "Di ChatGPT, klinik Anda disebut di 1 dari 2 jawaban.",
    accuracy_status: "could_not_assess",
    observed_competitors: [],
    key_findings: [
      {
        title: "ChatGPT menyebut klinik lain",
        explanation: "Di ChatGPT, satu jawaban menyebut dua klinik lain.",
        evidence_prompt_ids: ["q2"],
      },
    ],
    priorities: items.map((item, i) => ({
      order: i + 1,
      action: `Langkah ${i + 1}`,
      why: "Satu halaman per layanan.",
      evidence_prompt_ids: ["q2"],
      ...(item === undefined ? {} : { playbook_item: item }),
    })),
    details: [
      detail("q1", "mentioned"),
      detail("q2", "absent"),
      ...Array.from({ length: 8 }, (_, i) => detail(`x${i}`, "absent")),
    ],
    two_source_writing: {
      version: TWO_SOURCE_WRITING_VERSION,
      verdict: "Di ChatGPT, klinik Anda disebut di 1 dari 2 jawaban.",
      competitor_reasons: [],
      takeaways: [],
      plan: [
        { weeks: "Minggu 1–2", title: "Tulis", text: "Tulis halaman." },
        { weeks: "Minggu 3–4", title: "Cek", text: "Cek halaman." },
        { weeks: "Minggu 5–8", title: "Ulang", text: "Audit ulang." },
      ],
      topic_names: [],
      google_readings: [],
      ...writing,
    } as NonNullable<ReportContent["two_source_writing"]>,
  } as ReportContent;
}

const caption = (text: string) =>
  momentCaptionProblems(text, facts, observations);

describe("Spec 025 A-04: the moment's caption (AC-A3)", () => {
  it("passes the true caption even when another answer names the business", () => {
    expect(
      caption(
        "Jawaban ini menyebut lima bisnis lain, tetapi tidak menyebut Klinik Anda.",
      ),
    ).toEqual([]);
  });

  it("catches a whole-sample claim another answer contradicts", () => {
    expect(
      caption("Klinik Anda tidak disebut di jawaban mana pun."),
    ).not.toEqual([]);
    expect(caption("Klinik Anda tidak disebut sama sekali.")).not.toEqual([]);
    expect(caption("Klinik Anda belum pernah disebut ChatGPT.")).not.toEqual(
      [],
    );
  });

  it("catches a claim the one answer does not support", () => {
    expect(caption("Jawaban ini menyebut Klinik Anda.")).not.toEqual([]);
  });

  it("sends back a digit, an amount word, a cause marker, a patient line, too many words, a contact", () => {
    for (const text of [
      "Jawaban ini menyebut 2 bisnis lain.",
      "Jawaban ini menyebut harga Rp250.000 di klinik lain.",
      "Bisnis lain dipilih karena ulasannya.",
      "Di sini pasien memilih bisnis lain.",
      `Jawaban ini ${Array.from({ length: 30 }, () => "kata").join(" ")}.`,
      `Hubungi ${["info", "contoh.example"].join("@")} untuk bisnis lain.`,
    ])
      expect(caption(text), text).not.toEqual([]);
  });

  it("allows a quotation from its answer only", () => {
    expect(
      caption(
        "Jawaban ini menyebut “Klinik Satu dan Klinik Dua cocok untuk jerawat”.",
      ),
    ).toEqual([]);
    // Google's words are another answer.
    expect(
      caption("Jawaban ini menyebut “Klinik Dua menangani jerawat”."),
    ).not.toEqual([]);
  });

  it("past the revision, a failing caption is dropped and its ids stay, so the page shows the fallback", () => {
    const bad = report({
      moment: { prompt_id: "q2", source: "chatgpt", caption: "Ada 2 klinik." },
    });
    expect(v3WritingViolations(bad, facts, observations)).not.toEqual([]);
    const { content, diagnostics } = finishV3Writing(bad, facts, observations);
    expect(content.two_source_writing!.moment).toEqual({
      prompt_id: "q2",
      source: "chatgpt",
    });
    expect(diagnostics).toContain("v3_field_dropped");
  });
});

describe("Spec 025 A-07: the owner's decisions (AC-A6)", () => {
  it("sends back a decision over 10 words, with a digit, an amount word or a quotation mark", () => {
    for (const text of [
      "Setujui satu dua tiga empat lima enam tujuh delapan sembilan sepuluh.",
      "Setujui 3 dokter tampil di situs",
      "Setujui harga juta di situs",
      "Setujui “harga mulai dari” di situs",
    ])
      expect(decisionProblems("D", text), text).not.toEqual([]);
    expect(
      decisionProblems(
        "D",
        "Setujui harga mulai dari yang boleh tampil di situs",
      ),
    ).toEqual([]);
  });

  it("drops a failing decision after the one revision; its step stays", () => {
    const bad = report({
      plan: [
        {
          weeks: "Minggu 1–2",
          title: "Tulis",
          text: "Tulis halaman.",
          decision: "Setujui 3 dokter tampil di situs",
        },
        {
          weeks: "Minggu 3–4",
          title: "Cek",
          text: "Cek halaman.",
          decision: "Pilih dokter yang tampil di situs",
        },
        { weeks: "Minggu 5–8", title: "Ulang", text: "Audit ulang." },
      ],
    });
    const { content } = finishV3Writing(bad, facts, observations);
    const plan = content.two_source_writing!.plan;
    expect(plan).toHaveLength(3);
    expect(plan[0]).not.toHaveProperty("decision");
    expect(plan[0]!.title).toBe("Tulis");
    expect(plan[1]!.decision).toBe("Pilih dokter yang tampil di situs");
  });
});

describe("Spec 025 A-08: the page intros (AC-A7)", () => {
  it("reads an intro like the verdict and drops a failing one for the code headline", () => {
    expect(
      introProblems(
        "I",
        "Klinik lain lebih sering muncul di jawaban AI daripada Klinik Anda.",
        facts,
        observations,
      ),
    ).toEqual([]);
    expect(
      introProblems(
        "I",
        "ChatGPT tidak pernah menyebut Klinik Anda di jawaban mana pun.",
        facts,
        observations,
      ),
    ).not.toEqual([]);
    const { content } = finishV3Writing(
      report({
        intros: {
          competitors: "Klinik Satu dipilih karena harganya.",
          topics: "Bisnis lain lebih sering muncul untuk topik jerawat.",
        },
      }),
      facts,
      observations,
    );
    expect(content.two_source_writing!.intros).toEqual({
      topics: "Bisnis lain lebih sering muncul untuk topik jerawat.",
    });
  });

  it("drops the intros object when both fail", () => {
    const { content } = finishV3Writing(
      report({ intros: { competitors: "Ada 3 klinik.", topics: "Rp1 juta." } }),
      facts,
      observations,
    );
    expect(content.two_source_writing).not.toHaveProperty("intros");
  });
});

describe("Spec 025 A-09: the playbook item (AC-A8 as amended 2026-11-08)", () => {
  type Node = {
    $ref?: string;
    $defs?: Record<string, Node>;
    properties?: Record<string, Node>;
    items?: Node;
    [key: string]: unknown;
  };
  /** A priority's `playbook_item`, following a `$ref` into `$defs`. */
  const item = (schema: unknown) => {
    const root = schema as Node;
    const resolve = (node: Node): Node =>
      node.$ref ? resolve(root.$defs![node.$ref.split("/").at(-1)!]!) : node;
    const items = resolve(resolve(root.properties!.priorities!).items!);
    return items.properties!.playbook_item;
  };

  it("is an enum of 1 to 9 in OpenAI's format", () => {
    const format = zodTextFormat(twoSourceWritingSynthesisSchema, "x") as {
      schema: unknown;
    };
    expect(item(format.schema)).toEqual({
      type: "number",
      enum: [1, 2, 3, 4, 5, 6, 7, 8, 9],
    });
  });

  it("reaches Claude's format only as a description, so Claude's answer is parsed with any number", () => {
    const claude = zodOutputFormat(twoSourceWritingSynthesisSchema) as {
      schema: unknown;
    };
    const field = item(claude.schema) as Record<string, unknown>;
    expect(field).not.toHaveProperty("enum");
    expect(String(field.description)).toContain("1,2,3,4,5,6,7,8,9");
    const answer =
      twoSourceWritingSynthesisClaudeSchema.shape.priorities.element;
    expect(
      answer.safeParse({
        order: 1,
        action: "A",
        why: "B",
        evidence_prompt_ids: ["q1"],
        playbook_item: 12,
      }).success,
    ).toBe(true);
    expect(
      twoSourceWritingSynthesisSchema.shape.priorities.element.safeParse({
        order: 1,
        action: "A",
        why: "B",
        evidence_prompt_ids: ["q1"],
        playbook_item: 12,
      }).success,
    ).toBe(false);
  });

  it("treats a value outside 1 to 9 as no item, with a diagnostic; the report is saved", () => {
    const { content, diagnostics } = finishV3Writing(
      report({}, [12, 6, 0]),
      facts,
      observations,
    );
    expect(content.priorities.map((p) => p.playbook_item)).toEqual([
      undefined,
      6,
      undefined,
    ]);
    expect(diagnostics).toEqual(["playbook_item_dropped"]);
    expect(saveableTwoSourceWriting(content).dropped).toBe(false);
  });

  it("keeps a report saved before Part A valid without it", () => {
    const old = report({ version: TWO_SOURCE_WRITING_VERSION_V1 }, [
      undefined,
      undefined,
    ]);
    expect(reportContentSchema.safeParse(old).success).toBe(true);
  });

  it("discards a language-only revision that changes the item", () => {
    const before = report({}, [1, 6]);
    expect(validateReportLanguageRevision(before, report({}, [1, 6]))).toEqual(
      [],
    );
    expect(
      validateReportLanguageRevision(before, report({}, [1, 5])),
    ).not.toEqual([]);
  });
});

describe("Spec 025 Part A: dashes and limits", () => {
  it("covers the new fields with the dash rule", () => {
    const dashed = report({
      moment: {
        prompt_id: "q2",
        source: "chatgpt",
        caption: "Jawaban ini — menyebut bisnis lain.",
      },
      intros: { competitors: "Bisnis lain — sering muncul." },
    });
    expect(dashViolations(dashed, facts)).toHaveLength(2);
    const fixed = repairDashes(dashed, facts).content.two_source_writing!;
    expect(fixed.moment!.caption).toBe("Jawaban ini, menyebut bisnis lain.");
    expect(fixed.intros!.competitors).toBe("Bisnis lain, sering muncul.");
  });

  it("names the limits as the PDF reads them", () => {
    expect(TWO_SOURCE_WRITING_LIMITS).toMatchObject({
      momentCaption: 25,
      decision: 10,
      intro: 25,
    });
  });
});
