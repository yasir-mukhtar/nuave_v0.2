import { describe, expect, it } from "vitest";
import type {
  TwoSourceReportFacts,
  TwoSourceWriterFacts,
} from "./two-source-report";
import {
  causeProblem,
  dashViolations,
  dropHardRuleSentences,
  finishTwoSourceWriting,
  paragraphs,
  partBShapeDiagnostics,
  promises,
  partBWritingViolations,
  repairDashes,
  unrepairedWritingRules,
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
      raw_answer:
        id === "q2"
          ? "Klinik Seruni bisa menjadi pilihan, mulai Rp300.000–500.000 per sesi."
          : "Klinik Seruni bisa menjadi pilihan.",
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
      google_text: i === 2 ? "Paket Klinik Seruni Rp1.500.000." : "",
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

  // Q-1's 160 words and 400 characters did not fit the PDF; 100 and 260
  // leave a line free on CI (TWO_SOURCE_WRITING_LIMITS).
  it("allows 100 words per finding, not 101", () => {
    const words = (n: number) =>
      `ChatGPT ${Array.from({ length: n - 1 }, () => "kata").join(" ")}.`;
    const at = withExplanation(`${words(50)}\n\n${words(50)}`);
    expect(partBWritingViolations(at)).toEqual([]);
    const over = withExplanation(`${words(50)}\n\n${words(51)}`);
    expect(partBWritingViolations(over)).toContain(
      "Finding 1 explanation has 101 words; the limit is 100.",
    );
  });

  it("asks for two or three verdict sentences within 260 characters", () => {
    const verdict = (text: string) => {
      const content = report();
      content.two_source_writing!.verdict = text;
      return partBWritingViolations(content).join("\n");
    };
    expect(verdict("Satu kalimat saja.")).toMatch(/2 or 3 sentences/);
    expect(verdict("Satu. Dua. Tiga. Empat.")).toMatch(/2 or 3 sentences/);
    expect(verdict(`${"a".repeat(250)}. Dua kalimat.`)).toMatch(
      /at most 260 characters/,
    );
    expect(verdict("Satu kalimat. Dua kalimat. Tiga kalimat.")).toBe("");
  });

  // Spec 027 review item 4: the count never goes to the language-only
  // revision; past it, five are kept and fewer than three is recorded.
  it("B-07: the number of findings is not a revision violation; five are kept, fewer than three is recorded", () => {
    const two = report({ key_findings: [finding(), finding()] });
    expect(partBWritingViolations(two)).toEqual([]);
    expect(partBShapeDiagnostics(two)).toEqual(["findings_below_minimum"]);
    const six = report({
      key_findings: Array.from({ length: 6 }, (_, i) => ({
        ...finding(),
        title: `Temuan ${i + 1} dari ChatGPT`,
      })),
    });
    expect(partBWritingViolations(six)).toEqual([]);
    const { content, diagnostics } = finishTwoSourceWriting(
      six,
      facts,
      observations,
    );
    expect(content.key_findings.map((f) => f.title)).toEqual(
      [1, 2, 3, 4, 5].map((n) => `Temuan ${n} dari ChatGPT`),
    );
    expect(diagnostics).toContain("finding_dropped");
    expect(partBShapeDiagnostics(content)).toEqual([]);
    expect(partBShapeDiagnostics(withExplanation(SEEN))).toEqual([
      "finding_shape_unrepaired",
    ]);
  });
});

describe("Spec 027 B-06: headline numbers count the good thing (AC-B3)", () => {
  const negated = {
    number: "4 dari 4",
    caption: "jawaban ChatGPT yang tidak menyebut klinik Anda",
    basis: "chatgpt_not_named" as HeadlineBasis,
  };
  const positive = {
    number: "0 dari 4",
    caption: "jawaban ChatGPT tentang bekas jerawat yang menyebut klinik Anda",
    basis: "chatgpt_named" as HeadlineBasis,
  };
  const withHeadline = (headline: typeof negated) =>
    report({
      key_findings: [finding(undefined, headline), finding(), finding()],
    });

  it("a headline on a 'not' basis is sent back and dropped past the revision", () => {
    expect(partBWritingViolations(withHeadline(negated)).join("\n")).toMatch(
      /Finding 1 headline uses a basis a new report may not use \(chatgpt_not_named\)/,
    );
    const { content, diagnostics } = finishTwoSourceWriting(
      withHeadline(negated),
      facts,
      observations,
    );
    expect(content.key_findings[0]).not.toHaveProperty("headline");
    expect(diagnostics).toContain("headline_dropped");
  });

  it("a headline where a larger number is worse (other businesses, site cited without the name) is sent back and dropped", () => {
    for (const headline of [
      {
        number: "1",
        caption: "klinik lain yang disebut",
        basis: "chatgpt_named_businesses",
      },
      {
        number: "1",
        caption: "klinik lain yang disebut",
        basis: "named_businesses",
      },
      {
        number: "0 dari 4",
        caption: "jawaban yang mengutip situs Anda tanpa nama",
        basis: "chatgpt_cited_only",
      },
    ] as (typeof negated)[]) {
      expect(partBWritingViolations(withHeadline(headline)).join("\n")).toMatch(
        /may not use/,
      );
      const { content } = finishTwoSourceWriting(
        withHeadline(headline),
        facts,
        observations,
      );
      expect(content.key_findings[0], headline.basis).not.toHaveProperty(
        "headline",
      );
    }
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

  it("the writer is offered no retired basis; Claude's answer with one still parses", () => {
    for (const basis of [
      "chatgpt_not_named",
      "chatgpt_not_recommended",
      "google_not_shown",
      "google_not_named",
      "named_by_neither",
      "chatgpt_cited_only",
      "google_cited_only",
      "chatgpt_named_businesses",
      "google_named_businesses",
      "named_businesses",
    ])
      expect(WRITER_HEADLINE_BASES as readonly string[]).not.toContain(basis);
    expect([...WRITER_HEADLINE_BASES].sort()).toEqual(
      [
        "chatgpt_named",
        "chatgpt_recommended",
        "google_shown",
        "google_named",
        "google_recommended",
        "named_by_either",
        "chatgpt_cited_domains",
        "google_cited_domains",
        "cited_domains",
        "verbatim",
      ].sort(),
    );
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

describe("Spec 027 B-01, B-02, B-03, B-08, B-10: the language check (AC-B4)", () => {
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

  it('flags "klinik ini" / "bisnis ini" for any business, outside quotations, never "klinik-klinik ini" or "usaha ini"', () => {
    for (const text of [
      `${SEEN}\n\nKlinik ini perlu halaman bekas jerawat yang lebih lengkap.`,
      `ChatGPT menyebut Klinik Seruni empat kali. Klinik ini juga punya halaman bekas jerawat.\n\n${MEANS}`,
      `${SEEN}\n\nBisnis ini belum disebut.`,
    ])
      expect(rules(withExplanation(text)).join("\n"), text).toMatch(
        /uses "klinik ini" or "bisnis ini"/,
      );
    for (const text of [
      `${SEEN}\n\nJawaban itu menulis, “Klinik ini menawarkan konsultasi gratis.”`,
      `${SEEN}\n\nKlinik-klinik ini mencantumkan harga di halamannya.`,
      `${SEEN}\n\nUsaha ini memerlukan waktu sekitar dua minggu.`,
    ])
      expect(rules(withExplanation(text)), text).toEqual([]);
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

  it("allows a grounded judgement, a reason for a step and a connector", () => {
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
    for (const sentence of [
      "Karena itu, klinik Anda belum disebut di jawaban tentang bekas jerawat.",
      "Oleh karena itu, Seruni disebut lebih dulu dan halaman perlu dilengkapi.",
      "Sebab itu, ChatGPT menyebut Seruni di keempat jawaban.",
      "Itulah sebabnya Seruni muncul di jawaban ini.",
    ])
      expect(causeProblem(sentence), sentence).toBeNull();
  });

  it("flags lost revenue, a money figure that is not in the material, patients and a promise", () => {
    for (const sentence of [
      "Klinik Anda bisa kehilangan Rp50 juta per bulan.",
      "Ini berarti kehilangan pendapatan bagi klinik Anda.",
      "Sekitar 40 pasien per bulan bertanya hal ini.",
      "Di sini pasien memilih klinik lain.",
      "Dengan halaman ini, ChatGPT akan menyebut klinik Anda.",
      "Langkah ini dijamin membuat klinik Anda muncul.",
    ])
      expect(
        rules(withExplanation(`${SEEN}\n\n${sentence}`)),
        sentence,
      ).not.toEqual([]);
    // A disclaimer is not a promise.
    expect(
      rules(
        withExplanation(
          `${SEEN}\n\nAudit ini tidak menjamin bahwa ChatGPT akan menyebut klinik Anda.`,
        ),
      ),
    ).toEqual([]);
  });

  // Spec 027 review item 3: prices are compared as numbers.
  it("never flags a price the material shows, written another way, or a figure it cannot read", () => {
    for (const sentence of [
      // Page: "Rp350.000".
      "Halaman Seruni yang dikutip mencantumkan Rp350.000 per sesi.",
      "Halaman Seruni yang dikutip mencantumkan Rp350 ribu per sesi.",
      // Answer: "Rp300.000–500.000".
      "ChatGPT menulis harga Seruni Rp300.000 sampai Rp500.000 per sesi.",
      "ChatGPT menulis harga Seruni Rp300–500 ribu per sesi.",
      // Google: "Rp1.500.000".
      "Google AI Overview menyebut paket Seruni Rp1,5 juta.",
      "Google AI Overview menyebut paket Seruni Rp1,5jt.",
      // Not money, or not readable with confidence.
      "Topik ini dicari sekitar 12 ribu kali per bulan di Google.",
      "Harga di jawaban itu Rp1.5.0 per sesi.",
    ])
      expect(
        rules(withExplanation(`${SEEN}\n\n${sentence}`)),
        sentence,
      ).toEqual([]);
    expect(
      rules(withExplanation(`${SEEN}\n\nPaket itu Rp2 juta.`)).join("\n"),
    ).toMatch(/money figure/);
  });
});

describe("Spec 027 review items 1 and 2: past the revision", () => {
  it("never rewrites 'klinik ini': each proven case keeps its words", () => {
    for (const explanation of [
      `ChatGPT menyebut Klinik Seruni di keempat jawaban.\n\nKlinik ini juga mencantumkan nama dokter di halamannya.`,
      `ChatGPT menyebut Seruni di keempat jawaban. Klinik ini mencantumkan kisaran biaya.\n\n${MEANS}`,
      `${SEEN}\n\nJawaban itu menulis, “Klinik ini menawarkan konsultasi gratis.”`,
      `${SEEN}\n\nKlinik-klinik ini mencantumkan harga di halamannya.`,
      `${SEEN}\n\nUsaha ini memerlukan waktu sekitar dua minggu.`,
    ]) {
      const draft = withExplanation(explanation);
      const { content, dropped } = dropHardRuleSentences(
        draft,
        facts,
        observations,
      );
      expect(dropped, explanation).toBe(0);
      expect(content.key_findings[0]!.explanation).toBe(explanation);
    }
  });

  it("a soft rule never removes a sentence; it is recorded by name", () => {
    const explanation = `${SEEN}\n\nKlinik ini tidak disebut karena kurang dikenal. ${MEANS}`;
    const draft = withExplanation(explanation);
    const { content, dropped } = dropHardRuleSentences(
      draft,
      facts,
      observations,
    );
    expect(dropped).toBe(0);
    expect(content.key_findings[0]!.explanation).toBe(explanation);
    expect(unrepairedWritingRules(content, facts, observations).sort()).toEqual(
      ["cause_as_fact", "this_business"].sort(),
    );
  });

  it("a hard rule removes its sentence only, paragraph by paragraph, and never empties a field", () => {
    const draft = withExplanation(
      `${SEEN}\n\nKlinik Anda bisa kehilangan Rp50 juta per bulan. ${MEANS}\n\n${IMPROVE}`,
    );
    const { content, dropped } = dropHardRuleSentences(
      draft,
      facts,
      observations,
    );
    expect(dropped).toBe(1);
    expect(content.key_findings[0]!.explanation).toBe(
      `${SEEN}\n\n${MEANS}\n\n${IMPROVE}`,
    );
    const only = report();
    only.two_source_writing!.verdict = "Ini kehilangan pendapatan.";
    const kept = dropHardRuleSentences(only, facts, observations);
    expect(kept.dropped).toBe(0);
    expect(kept.kept).toBe(1);
    expect(kept.content.two_source_writing!.verdict).toBe(
      "Ini kehilangan pendapatan.",
    );
    expect(dropHardRuleSentences(report(), facts, observations).dropped).toBe(
      0,
    );
  });
});

// Spec 027 review item 2c: no repair after the quote check changes a
// quotation.
describe("Spec 027: the dash repair leaves a quotation as quoted", () => {
  it("a dash inside quotation marks is neither flagged nor changed", () => {
    const explanation = `${SEEN}\n\nJawaban itu menulis, “Klinik Seruni — pilihan untuk bekas jerawat.”`;
    const draft = withExplanation(explanation);
    expect(dashViolations(draft, facts)).toEqual([]);
    const { content, changed } = repairDashes(draft, facts);
    expect(changed).toBe(false);
    expect(content.key_findings[0]!.explanation).toBe(explanation);
  });
});

// Spec 027 re-review item 1: a promise is a guarantee, or an AI source
// that will name the business; ordinary advice is never one.
describe("Spec 027 B-03: what counts as a promise", () => {
  it("keeps ordinary advice and a question about the next test", () => {
    for (const sentence of [
      "Dengan begitu, ulasan baru akan muncul tiap bulan di profil Google klinik Anda.",
      "Sesudah diperbarui, nama dokter dan kisaran biaya akan tampil di halaman bekas jerawat.",
      "Profil yang lengkap akan muncul dengan jam buka dan alamat yang benar.",
      "Uji lagi untuk melihat apakah nama klinik Anda akan muncul di jawaban berikutnya.",
      "Google akan menampilkan profil Anda dengan jam buka yang benar.",
      "ChatGPT mungkin akan menyebut klinik Anda sesudah halaman diperbarui.",
    ]) {
      expect(promises(sentence), sentence).toBe(false);
      const draft = withExplanation(`${SEEN}\n\n${sentence}`);
      const { content, dropped } = dropHardRuleSentences(
        draft,
        facts,
        observations,
      );
      expect(dropped, sentence).toBe(0);
      expect(content.key_findings[0]!.explanation).toBe(
        `${SEEN}\n\n${sentence}`,
      );
    }
  });

  it("still removes a promised result, date or guarantee", () => {
    for (const sentence of [
      "ChatGPT akan menyebut klinik Anda dalam empat minggu.",
      "Google pasti akan menampilkan klinik Anda.",
      "Langkah ini dijamin berhasil.",
      "Klinik Anda pasti nomor satu.",
      "Klinik Anda akan disebut di ChatGPT bulan depan.",
    ]) {
      expect(promises(sentence), sentence).toBe(true);
      const { content, dropped } = dropHardRuleSentences(
        withExplanation(`${SEEN}\n\n${MEANS} ${sentence}`),
        facts,
        observations,
      );
      expect(dropped, sentence).toBe(1);
      expect(content.key_findings[0]!.explanation).toBe(`${SEEN}\n\n${MEANS}`);
    }
  });
});

// Spec 027 re-review notes 2 and 3: a removal takes a whole sentence and
// never leaves a dangling ";"; a quotation is read and kept whole.
describe("Spec 027: the unit of a check and of a removal", () => {
  it("removes the whole sentence a ';' clause belongs to, never leaving a dangling ';'", () => {
    const { content, dropped } = dropHardRuleSentences(
      withExplanation(
        `${SEEN}\n\nPerbarui halaman bekas jerawat; klinik Anda bisa kehilangan Rp50 juta per bulan. ${MEANS}`,
      ),
      facts,
      observations,
    );
    expect(dropped).toBe(1);
    expect(content.key_findings[0]!.explanation).toBe(`${SEEN}\n\n${MEANS}`);
  });

  it("never flags or removes text inside a quotation of several sentences", () => {
    const quoted = `${SEEN}\n\nJawaban itu menulis, “Klinik Seruni bisa menjadi pilihan. Biayanya Rp9 juta. Klinik ini pasti nomor satu.” ${MEANS}`;
    expect(rules(withExplanation(quoted))).toEqual([]);
    const { content, dropped } = dropHardRuleSentences(
      withExplanation(quoted),
      facts,
      observations,
    );
    expect(dropped).toBe(0);
    expect(content.key_findings[0]!.explanation).toBe(quoted);
  });

  it("leaves a sentence with an unbalanced quotation mark untouched", () => {
    const open = `${SEEN}\n\nJawaban itu menulis, “Klinik Anda bisa kehilangan Rp50 juta per bulan. ${MEANS}`;
    const { content, dropped } = dropHardRuleSentences(
      withExplanation(open),
      facts,
      observations,
    );
    expect(dropped).toBe(0);
    expect(content.key_findings[0]!.explanation).toBe(open);
  });
});
