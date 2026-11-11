import { describe, expect, it } from "vitest";
import type {
  TwoSourceReportFacts,
  TwoSourceWriterFacts,
} from "./two-source-report";
import {
  auditedThisBusiness,
  causeProblem,
  finishTwoSourceWriting,
  paragraphs,
  partBWritingViolations,
  repairWritingRules,
  writingRuleViolations,
} from "./two-source-writing";
import {
  TWO_SOURCE_WRITING_VERSION,
  WRITER_HEADLINE_BASES,
  twoSourceWritingSynthesisClaudeSchema,
  twoSourceWritingSynthesisSchema,
  type AuditObservation,
  type HeadlineBasis,
  type ReportContent,
} from "./types";

/* Spec 027 Part B. Invented material: Klinik Aruna is audited; ChatGPT
 * names Klinik Seruni in all four answers (q1 to q4) and Aruna in none; a
 * cited page of Seruni lists "Rp350.000" for a scar treatment. */
const ids = ["q1", "q2", "q3", "q4"];

const observations = ids.map(
  (id) =>
    ({
      prompt_id: id,
      question: `Di mana konsultasi bekas jerawat ${id}?`,
      raw_answer: "Klinik Seruni bisa menjadi pilihan.",
      run_status: "completed",
      sources: [{ url: "https://seruni.example/", title: "Seruni" }],
    }) as unknown as AuditObservation,
);

const facts: TwoSourceReportFacts & { writer: TwoSourceWriterFacts } = {
  subject: "klinik",
  names: ["Klinik Aruna", "Aruna"],
  counts: {
    chatgpt: { completed: 4, named: 0 },
    google: { completed: 4, summaries: 0, named: 0 },
  },
  google: ids.map((prompt_id) => ({
    prompt_id,
    outcome: "not_shown" as const,
    business_named: null,
    cited_domains: [],
  })),
  writer: {
    questions: ids.map((prompt_id, i) => ({
      prompt_id,
      ordinal: i + 1,
      topic: "bekas jerawat",
      volume: null,
      named: { chatgpt: "absent" as const, google: null },
      google_text: "",
      businesses: { chatgpt: ["Klinik Seruni"], google: [] },
    })),
    businesses: ["Klinik Seruni"],
    pages: [
      {
        url: "https://seruni.example/bekas-jerawat",
        domain: "seruni.example",
        title: "Bekas jerawat",
        kind: "cited",
        cited_in: ["q1"],
        text: "Perawatan bekas jerawat mulai Rp350.000 per sesi.",
      },
    ],
  },
};

const detail = (prompt_id: string) => ({
  prompt_id,
  run: "completed" as const,
  appearance: "absent" as const,
  recommendation: "not_assessed" as const,
  comparison: "not_observed" as const,
  information: "not_assessed" as const,
  finding: "",
  answer_excerpt: "",
  evidence_note: "",
  source_urls: [],
});

const SEEN =
  "ChatGPT menyebut Klinik Seruni di keempat jawaban tentang bekas jerawat. Klinik Aruna tidak disebut di keempatnya.";
const MEANS =
  "Calon pasien yang menanyakan bekas jerawat tidak melihat nama klinik Anda di jawaban ini.";
const IMPROVE =
  "Halaman bekas jerawat klinik Anda belum mencantumkan kisaran biaya. Rekomendasi pertama membahas langkah ini.";

function finding(
  explanation = `${SEEN}\n\n${MEANS}\n\n${IMPROVE}`,
  headline?: { number: string; caption: string; basis: HeadlineBasis },
) {
  return {
    title: "Untuk bekas jerawat, ChatGPT menyebut Klinik Seruni",
    explanation,
    evidence_prompt_ids: ids,
    ...(headline ? { headline } : {}),
  };
}

function report(overrides: Partial<ReportContent> = {}): ReportContent {
  return {
    conclusion:
      "Mulai dari halaman bekas jerawat, lalu uji lagi dengan pertanyaan yang sama.",
    accuracy_status: "could_not_assess",
    observed_competitors: [],
    key_findings: [finding(), finding(), finding()],
    priorities: [
      {
        order: 1,
        action: "Lengkapi halaman bekas jerawat",
        why: "Cantumkan kisaran biaya dan nama dokter dari data klinik.",
        evidence_prompt_ids: ["q1"],
        playbook_item: 1,
      },
    ],
    details: ids.map(detail),
    two_source_writing: {
      version: TWO_SOURCE_WRITING_VERSION,
      verdict:
        "ChatGPT menyebut Klinik Seruni di keempat jawaban tentang bekas jerawat. Polanya jelas: klinik Anda tidak disebut untuk topik ini.",
      competitor_reasons: [],
      takeaways: [],
      plan: [],
      topic_names: [],
      google_readings: [],
    },
    ...overrides,
  } as ReportContent;
}

const rules = (content: ReportContent) =>
  writingRuleViolations(content, facts, observations);
const withExplanation = (explanation: string) =>
  report({ key_findings: [finding(explanation), finding(), finding()] });

describe("Spec 027 B-04, B-05, B-07: the shape of findings and the verdict", () => {
  it("AC-B2: a finding with three paragraphs passes the checks", () => {
    const content = report();
    expect(paragraphs(content.key_findings[0]!.explanation)).toEqual([
      SEEN,
      MEANS,
      IMPROVE,
    ]);
    expect(partBWritingViolations(content)).toEqual([]);
    expect(rules(content)).toEqual([]);
  });

  it("sends back a finding of one paragraph or of five", () => {
    const one = partBWritingViolations(withExplanation(SEEN)).join("\n");
    expect(one).toMatch(
      /Finding 1 explanation must be 2 to 4 short paragraphs/,
    );
    const five = partBWritingViolations(
      withExplanation([SEEN, MEANS, IMPROVE, MEANS, IMPROVE].join("\n\n")),
    ).join("\n");
    expect(five).toMatch(/it has 5/);
  });

  // Q-1's 160 words and 400 characters did not fit the PDF; 130 and 290
  // are the measured limits (TWO_SOURCE_WRITING_LIMITS).
  it("allows 130 words per finding, not 131", () => {
    const words = (n: number) =>
      `ChatGPT ${Array.from({ length: n - 1 }, () => "kata").join(" ")}.`;
    const at = withExplanation(`${words(65)}\n\n${words(65)}`);
    expect(partBWritingViolations(at)).toEqual([]);
    const over = withExplanation(`${words(65)}\n\n${words(66)}`);
    expect(partBWritingViolations(over)).toContain(
      "Finding 1 explanation has 131 words; the limit is 130.",
    );
  });

  it("asks for two or three verdict sentences within 290 characters", () => {
    const verdict = (text: string) => {
      const content = report();
      content.two_source_writing!.verdict = text;
      return partBWritingViolations(content).join("\n");
    };
    expect(verdict("Satu kalimat saja.")).toMatch(/2 or 3 sentences/);
    expect(verdict("Satu. Dua. Tiga. Empat.")).toMatch(/2 or 3 sentences/);
    expect(verdict(`${"a".repeat(280)}. Dua kalimat.`)).toMatch(
      /at most 290 characters/,
    );
    expect(verdict("Satu kalimat. Dua kalimat. Tiga kalimat.")).toBe("");
  });

  it("B-07: asks for three to five findings and keeps five past the revision", () => {
    expect(
      partBWritingViolations(report({ key_findings: [finding(), finding()] })),
    ).toContain(
      "Write 3 to 5 key findings, each new information backed by the answers; there are 2.",
    );
    const six = report({
      key_findings: Array.from({ length: 6 }, (_, i) => ({
        ...finding(),
        title: `Temuan ${i + 1} dari ChatGPT`,
      })),
    });
    expect(partBWritingViolations(six).join("\n")).toMatch(/there are 6/);
    const { content, diagnostics } = finishTwoSourceWriting(
      six,
      facts,
      observations,
    );
    expect(content.key_findings.map((f) => f.title)).toEqual(
      [1, 2, 3, 4, 5].map((n) => `Temuan ${n} dari ChatGPT`),
    );
    expect(diagnostics).toContain("finding_dropped");
  });
});

describe("Spec 027 B-06: headline numbers count the good thing (AC-B3)", () => {
  const negated = {
    number: "4 dari 4",
    caption: "jawaban ChatGPT yang tidak menyebut klinik Anda",
    basis: "chatgpt_not_named" as const,
  };
  const positive = {
    number: "0 dari 4",
    caption: "jawaban ChatGPT tentang bekas jerawat yang menyebut klinik Anda",
    basis: "chatgpt_named" as const,
  };
  const withHeadline = (headline: typeof negated | typeof positive) =>
    report({
      key_findings: [finding(undefined, headline), finding(), finding()],
    });

  it("a headline on a 'not' basis is sent back and dropped past the revision", () => {
    expect(partBWritingViolations(withHeadline(negated)).join("\n")).toMatch(
      /Finding 1 headline counts a "not" fact \(chatgpt_not_named\)/,
    );
    const { content, diagnostics } = finishTwoSourceWriting(
      withHeadline(negated),
      facts,
      observations,
    );
    expect(content.key_findings[0]).not.toHaveProperty("headline");
    expect(diagnostics).toContain("headline_dropped");
  });

  it('"0 dari 4" on a positive basis is accepted and kept', () => {
    expect(partBWritingViolations(withHeadline(positive))).toEqual([]);
    const { content } = finishTwoSourceWriting(
      withHeadline(positive),
      facts,
      observations,
    );
    expect(content.key_findings[0]!.headline).toEqual(positive);
  });

  it("the writer is offered no 'not' basis; Claude's answer with one still parses", () => {
    for (const basis of [
      "chatgpt_not_named",
      "chatgpt_not_recommended",
      "google_not_shown",
      "google_not_named",
      "named_by_neither",
    ])
      expect(WRITER_HEADLINE_BASES as readonly string[]).not.toContain(basis);
    const headline =
      twoSourceWritingSynthesisSchema.shape.key_findings.element.shape.headline;
    expect(
      headline.safeParse({
        number: "4",
        caption: "x",
        basis: "named_by_neither",
      }).success,
    ).toBe(false);
    expect(
      headline.safeParse({ number: "4", caption: "x", basis: "chatgpt_named" })
        .success,
    ).toBe(true);
    expect(
      twoSourceWritingSynthesisClaudeSchema.shape.key_findings.element.shape.headline.safeParse(
        { number: "4", caption: "x", basis: "named_by_neither" },
      ).success,
    ).toBe(true);
  });
});

describe("Spec 027 B-01, B-02, B-08, B-10: the language check (AC-B4)", () => {
  it("flags a kitchen word", () => {
    for (const word of [
      "diputuskan kode",
      "dinilai model AI penulis laporan",
      "bisnis yang tercatat",
      "batas audit",
    ])
      expect(
        rules(withExplanation(`${SEEN} Ini ${word} kami.\n\n${MEANS}`)).join(
          "\n",
        ),
        word,
      ).toMatch(/uses an internal term/);
  });

  it('flags "klinik ini" for the audited business, not for another clinic', () => {
    const own = withExplanation(
      `${SEEN}\n\nKlinik ini perlu halaman bekas jerawat yang lebih lengkap.`,
    );
    expect(rules(own).join("\n")).toMatch(
      /calls the audited business "Klinik ini"/,
    );
    const afterOwnName = withExplanation(
      `Klinik Aruna tidak disebut. Klinik Seruni disebut empat kali. Klinik Aruna dan klinik ini perlu halaman.\n\n${MEANS}`,
    );
    expect(rules(afterOwnName).join("\n")).toMatch(/"klinik ini"/);
    const other = withExplanation(
      `ChatGPT menyebut Klinik Seruni empat kali. Klinik ini juga punya halaman bekas jerawat.\n\n${MEANS}`,
    );
    expect(rules(other)).toEqual([]);
    expect(
      auditedThisBusiness("Bisnis ini belum disebut.", { names: ["Kopi"] }),
    ).toHaveLength(1);
  });

  it("flags a certain cause, and a judged cause that names no evidence", () => {
    const certain = withExplanation(
      `${SEEN}\n\nChatGPT tidak menyebut klinik Anda karena situs Anda tidak mencantumkan harga.`,
    );
    expect(rules(certain).join("\n")).toMatch(
      /states why a result happened as a fact/,
    );
    const opening = withExplanation(
      `${SEEN}\n\nKarena ulasannya sedikit, klinik Anda tidak disebut.`,
    );
    expect(rules(opening).join("\n")).toMatch(/as a fact/);
    const bare = withExplanation(
      `${SEEN}\n\nKlinik Anda tampaknya tidak disebut karena kurang dikenal.`,
    );
    expect(rules(bare).join("\n")).toMatch(/without naming the answer/);
  });

  it("allows a grounded judgement and a reason for a step", () => {
    const grounded = withExplanation(
      `${SEEN}\n\nKemungkinan besar Seruni disebut karena halaman Seruni yang dikutip ChatGPT mencantumkan harga perawatan, sedangkan halaman klinik Anda tidak.`,
    );
    expect(rules(grounded)).toEqual([]);
    const judged = withExplanation(
      `${SEEN}\n\nMenurut penilaian kami, klinik Anda tidak muncul karena keempat jawaban hanya mengutip situs Seruni.`,
    );
    expect(rules(judged)).toEqual([]);
    expect(
      causeProblem(
        "Dahulukan halaman ini karena ChatGPT menyebut Seruni di empat jawaban.",
      ),
    ).toBeNull();
  });

  it("flags a money figure that is not in the material, and a patient figure or line", () => {
    for (const sentence of [
      "Klinik Anda bisa kehilangan Rp50 juta per bulan.",
      "Ini berarti kehilangan pendapatan bagi klinik Anda.",
      "Sekitar 40 pasien per bulan bertanya hal ini.",
      "Di sini pasien memilih klinik lain.",
    ])
      expect(
        rules(withExplanation(`${SEEN}\n\n${sentence}`)),
        sentence,
      ).not.toEqual([]);
    // A search figure is not money.
    expect(
      rules(
        withExplanation(
          `${SEEN}\n\nTopik ini dicari sekitar 12 ribu kali per bulan di Google.`,
        ),
      ),
    ).toEqual([]);
    // A price a cited page shows is a fact from the material.
    expect(
      rules(
        withExplanation(
          `${SEEN}\n\nHalaman Seruni yang dikutip mencantumkan Rp350.000 per sesi.`,
        ),
      ),
    ).toEqual([]);
  });

  it("past the revision, 'klinik ini' becomes 'klinik Anda' and a breaking sentence goes, paragraphs kept", () => {
    const draft = withExplanation(
      `${SEEN}\n\nKlinik ini tidak disebut karena kurang dikenal. ${MEANS}\n\n${IMPROVE}`,
    );
    const { content, changed } = repairWritingRules(draft, facts, observations);
    expect(changed).toBe(true);
    expect(content.key_findings[0]!.explanation).toBe(
      `${SEEN}\n\n${MEANS}\n\n${IMPROVE}`,
    );
    const named = repairWritingRules(
      withExplanation(`${SEEN}\n\nKlinik ini perlu halaman yang lengkap.`),
      facts,
      observations,
    );
    expect(named.content.key_findings[0]!.explanation).toBe(
      `${SEEN}\n\nKlinik Anda perlu halaman yang lengkap.`,
    );
    expect(repairWritingRules(report(), facts, observations).changed).toBe(
      false,
    );
  });
});
