import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AnswerMarkdown } from "@/app/audit/report/AnswerMarkdown";
import { competitorView } from "@/app/audit/report/report-v2-data";
import {
  CARD_BLOCK_HEADING,
  answerDensity,
  answerPlainText,
  answerSentences,
  countsLines,
  cutAtWords,
  momentCaption,
  pickMoment,
  roundHalfUpOneDecimal,
  SHARED_ROW_ORDER,
  type ReportFactsInput,
} from "./report-moment";
import { quoteFound } from "./quote-check";
import type {
  CompetitorFact,
  NamedFact,
  TwoSourceQuestion,
  TwoSourceReport,
} from "./two-source-report";
import { words } from "./two-source-writing";
import type { AuditObservation } from "./types";
import { PDF_ROW_ORDER } from "@/lib/report-pdf/row-order";

const OWN = "Klinik Fiksi";

/** One source's answer to one question: its text and whether it names the
 * business, or a check that failed or showed no AI Overview. */
type Answer = { text: string; named?: NamedFact } | "failed" | "not_shown";

type Q = {
  chatgpt?: Answer;
  google?: Answer;
  volume?: number | null;
};

function question(q: Q, index: number): TwoSourceQuestion {
  const id = `q${index + 1}`;
  const c = q.chatgpt ?? "failed";
  const g = q.google ?? "not_shown";
  return {
    prompt_id: id,
    ordinal: index + 1,
    question: `Pertanyaan ${index + 1}?`,
    label: "disusun_dari_profil",
    label_text: "Disusun dari profil",
    topic_line: "Tidak ada data jumlah pencarian",
    topic: null,
    volume: q.volume ?? null,
    data_month: null,
    chatgpt:
      typeof c === "string"
        ? { outcome: "failed", named: null, recommended: null }
        : {
            outcome: "answered",
            named: c.named ?? "absent",
            recommended: false,
          },
    google:
      typeof g === "string"
        ? {
            outcome: g,
            text: "",
            references: [],
            named: null,
            observed_at: null,
          }
        : {
            outcome: "summary",
            text: g.text,
            references: [],
            named: g.named ?? "absent",
            observed_at: null,
          },
  };
}

function facts(
  qs: Q[],
  lists: { chatgpt: string[]; google: string[] },
  competitors?: CompetitorFact[],
): ReportFactsInput {
  const questions = qs.map(question);
  const answered = questions.filter((q) => q.chatgpt.outcome === "answered");
  const summaries = questions.filter((q) => q.google.outcome === "summary");
  const two: TwoSourceReport = {
    version: "nuave-two-source-v3",
    subject: "klinik",
    order_number: null,
    places: {
      google: { code: 1, name: "Depok" },
      chatgpt: { code: 2, name: "Indonesia" },
    },
    checked_from: "2026-11-01T00:00:00.000Z",
    checked_to: "2026-11-01T01:00:00.000Z",
    search_data_available: false,
    questions,
    counts: {
      chatgpt: {
        completed: answered.length,
        named: answered.filter((q) => q.chatgpt.named === "named").length,
        recommended: 0,
        failed: qs.length - answered.length,
      },
      google: {
        completed: questions.filter((q) => q.google.outcome !== "failed")
          .length,
        summaries: summaries.length,
        named: summaries.filter((q) => q.google.named === "named").length,
        failed: questions.filter((q) => q.google.outcome === "failed").length,
      },
      failed: 0,
    },
    google_finding: null,
    topics_missing: [],
    other_businesses: lists,
    ...(competitors
      ? {
          competitors: {
            others: competitors,
            own: { cards: [], website: null, rating: null, reviews: null },
          },
        }
      : {}),
    match_names: [OWN],
  };
  const observations = qs.flatMap((q, i): AuditObservation[] =>
    q.chatgpt && typeof q.chatgpt !== "string"
      ? [
          {
            prompt_id: `q${i + 1}`,
            question: `Pertanyaan ${i + 1}?`,
            run_status: "completed",
            raw_answer: q.chatgpt.text,
            sources: [],
          } as unknown as AuditObservation,
        ]
      : [],
  );
  return { two, observations, ownNames: [OWN] };
}

const fact = (
  name: string,
  chatgpt: string[],
  google: string[] = [],
): CompetitorFact => ({
  name,
  chatgpt,
  google,
  cards: [],
  website: null,
  rating: null,
  reviews: null,
});

describe("Spec 025 A-02: the moment's answer (AC-A1)", () => {
  it("picks the answer, not naming the business, with the most recorded businesses", () => {
    const input = facts(
      [
        { chatgpt: { text: "Klinik A saja." } },
        { chatgpt: { text: "Klinik A, Klinik B dan Klinik C." } },
        {
          chatgpt: {
            text: `${OWN}, Klinik A, Klinik B, Klinik C, Klinik D.`,
            named: "named",
          },
        },
      ],
      { chatgpt: ["Klinik A", "Klinik B", "Klinik C", "Klinik D"], google: [] },
    );
    const moment = pickMoment(input)!;
    expect(moment).toMatchObject({
      prompt_id: "q2",
      source: "chatgpt",
      ordinal: 2,
      question: "Pertanyaan 2?",
      others: ["Klinik A", "Klinik B", "Klinik C"],
      more: 0,
      clinic: { kind: "not_named", siteCited: false },
    });
  });

  it("breaks ties by monthly searches (none counts as 0), then question order, then ChatGPT", () => {
    const lists = { chatgpt: ["Klinik A"], google: ["Klinik A"] };
    // Searches decide: question 2 has more.
    expect(
      pickMoment(
        facts(
          [
            { chatgpt: { text: "Klinik A." }, volume: null },
            { chatgpt: { text: "Klinik A." }, volume: 10 },
          ],
          lists,
        ),
      )!.prompt_id,
    ).toBe("q2");
    // A question without searches counts as 0: question order decides.
    expect(
      pickMoment(
        facts(
          [
            { chatgpt: { text: "Klinik A." }, volume: null },
            { chatgpt: { text: "Klinik A." }, volume: 0 },
          ],
          lists,
        ),
      )!.prompt_id,
    ).toBe("q1");
    // Same question: ChatGPT before Google.
    expect(
      pickMoment(
        facts(
          [{ chatgpt: { text: "Klinik A." }, google: { text: "Klinik A." } }],
          lists,
        ),
      )!.source,
    ).toBe("chatgpt");
    // A Google answer with more businesses wins over ChatGPT.
    const google = pickMoment(
      facts(
        [
          {
            chatgpt: { text: "Klinik A." },
            google: { text: "Klinik A dan Klinik B." },
          },
        ],
        { chatgpt: ["Klinik A"], google: ["Klinik A", "Klinik B"] },
      ),
    )!;
    expect(google).toMatchObject({ source: "google", prompt_id: "q1" });
  });

  it("counts a site cited without the name as not named", () => {
    const moment = pickMoment(
      facts(
        [
          { chatgpt: { text: `${OWN} dan Klinik A.`, named: "named" } },
          { chatgpt: { text: "Klinik A.", named: "source_only" } },
        ],
        { chatgpt: ["Klinik A"], google: [] },
      ),
    )!;
    expect(moment).toMatchObject({
      prompt_id: "q2",
      clinic: { kind: "not_named", siteCited: true },
    });
  });

  it("never picks a failed check or an AI Overview not shown", () => {
    const moment = pickMoment(
      facts(
        [
          { chatgpt: "failed", google: "not_shown" },
          { chatgpt: { text: "Klinik A." }, google: "failed" },
        ],
        { chatgpt: ["Klinik A"], google: [] },
      ),
    )!;
    expect(moment).toMatchObject({ prompt_id: "q2", source: "chatgpt" });
    expect(
      pickMoment(
        facts([{ chatgpt: "failed", google: "not_shown" }], {
          chatgpt: [],
          google: [],
        }),
      ),
    ).toBeNull();
  });

  it("gives no page when no answer that skips the business names another", () => {
    expect(
      pickMoment(
        facts(
          [
            { chatgpt: { text: "Tidak ada nama di sini." } },
            { chatgpt: { text: `${OWN} dan Klinik A.`, named: "named" } },
          ],
          { chatgpt: ["Klinik A"], google: [] },
        ),
      ),
    ).toBeNull();
  });

  it("picks the first answer when the business is named everywhere, with or without another business", () => {
    const lists = { chatgpt: ["Klinik A"], google: [] };
    expect(
      pickMoment(
        facts(
          [
            { chatgpt: { text: `${OWN}.`, named: "named" } },
            { chatgpt: { text: `${OWN} dan Klinik A.`, named: "named" } },
          ],
          lists,
        ),
      ),
    ).toMatchObject({
      prompt_id: "q1",
      others: [],
      clinic: { kind: "sentence", text: `${OWN}.` },
    });
  });

  it("reads Part C's saved counts, so an answer's businesses equal Pesaing's", () => {
    const input = facts(
      [{ chatgpt: { text: "Klinik A dan Klinik B." } }],
      { chatgpt: ["Klinik A", "Klinik B"], google: [] },
      // Saved counts give this answer Klinik A only.
      [fact("Klinik A", ["q1"]), fact("Klinik B", [])],
    );
    expect(pickMoment(input)!.others).toEqual(["Klinik A"]);
  });
});

describe("Spec 025 A-03: the moment's content (AC-A2)", () => {
  const seven = [
    "Klinik A",
    "Klinik B",
    "Klinik C",
    "Klinik D",
    "Klinik E",
    "Klinik F",
    "Klinik G",
  ];

  it("lists the first five in order of appearance, then 'dan 2 bisnis lain'", () => {
    const text = `Pilihan: ${[...seven].reverse().join(", ")}.`;
    const moment = pickMoment(
      facts([{ chatgpt: { text } }], { chatgpt: seven, google: [] }),
    )!;
    expect(moment.others).toEqual([...seven].reverse().slice(0, 5));
    expect(moment.more).toBe(2);
  });

  it("says 'dan bisnis lain' without a number when the source's list holds ten names", () => {
    const ten = [...seven, "Klinik H", "Klinik I", "Klinik J"];
    const moment = pickMoment(
      facts([{ chatgpt: { text: `Pilihan: ${seven.join(", ")}.` } }], {
        chatgpt: ten,
        google: [],
      }),
    )!;
    expect(moment.more).toBe("cap");
  });

  it("has no such phrase with five or fewer", () => {
    const moment = pickMoment(
      facts(
        [{ chatgpt: { text: `Pilihan: ${seven.slice(0, 5).join(", ")}.` } }],
        {
          chatgpt: seven,
          google: [],
        },
      ),
    )!;
    expect(moment.more).toBe(0);
  });

  it("cuts the business's sentence over 40 words once, matching the answer up to the cut", () => {
    const long = `${OWN} ${Array.from({ length: 50 }, (_, i) => `kata${i}`).join(" ")}.`;
    const moment = pickMoment(
      facts(
        [{ chatgpt: { text: `Pembuka. ${long} Penutup.`, named: "named" } }],
        {
          chatgpt: [],
          google: [],
        },
      ),
    )!;
    expect(moment.clinic.kind).toBe("sentence");
    const text = (moment.clinic as { text: string }).text;
    expect(text.endsWith("…")).toBe(true);
    expect(words(text)).toBe(40);
    expect(long.startsWith(text.slice(0, -1))).toBe(true);
    expect(text.split("…")).toHaveLength(2);
  });

  it("shows the card line when the first mention is in ChatGPT's cards", () => {
    const text = `Beberapa klinik dikenal.\n\n${CARD_BLOCK_HEADING}\n- ${OWN} · 4,8 · Depok`;
    const moment = pickMoment(
      facts([{ chatgpt: { text, named: "named" } }], {
        chatgpt: [],
        google: [],
      }),
    )!;
    expect(moment.clinic).toEqual({ kind: "card" });
  });

  it("falls back to the 'named' line when no sentence holds the names it reads", () => {
    // Named as saved through a name the PDF does not read (Spec 026 B-01).
    const moment = pickMoment(
      facts([{ chatgpt: { text: "Klinik kulit di Depok.", named: "named" } }], {
        chatgpt: [],
        google: [],
      }),
    )!;
    expect(moment.clinic).toEqual({ kind: "named" });
  });

  it("removes Markdown marks and citation brackets from the sentence", () => {
    const text = `**${OWN}** menawarkan *facial* ([fiksi.example](https://fiksi.example/x)). Lainnya.`;
    const moment = pickMoment(
      facts([{ chatgpt: { text, named: "named" } }], {
        chatgpt: [],
        google: [],
      }),
    )!;
    expect(moment.clinic).toEqual({
      kind: "sentence",
      text: `${OWN} menawarkan facial.`,
    });
  });
});

describe("Spec 025 A-03: plain answer text, as the appendix shows the answer", () => {
  const answers = [
    `## Pilihan di Depok\n\n1. **${OWN}**: menawarkan *facial* dan peeling ([fiksi.example](https://fiksi.example/a)).\n2. Klinik A, dengan [situs resmi](https://a.example/) yang lengkap.\n\n> Harga dapat berubah.`,
    `- ${OWN} buka setiap hari.\n- Klinik B terkenal untuk jerawat ([b.example](https://b.example/?utm_source=chatgpt.com)).\n\nSelain itu, ada \`kode\` dan __tebal__.`,
  ];
  for (const [i, raw] of answers.entries())
    it(`keeps every sentence findable in the appendix's text (answer ${i + 1})`, () => {
      const appendix = renderToStaticMarkup(
        <AnswerMarkdown raw={raw} names={[OWN]} bare />,
      )
        .replace(/<\/(p|li|h\d|blockquote)>/g, "\n\n")
        .replace(/<[^>]+>/g, "")
        .replace(/&amp;/g, "&")
        .replace(/&quot;/g, '"')
        .replace(/&#x27;/g, "'");
      const sentences = answerSentences(raw);
      expect(sentences.length).toBeGreaterThan(2);
      for (const sentence of sentences) {
        expect(sentence).not.toMatch(/\*|__|`|\]\(|https?:/);
        expect(quoteFound(sentence, [appendix])).toBe(true);
      }
    });

  it("drops ChatGPT's citation brackets and keeps a link's words", () => {
    expect(
      answerPlainText(
        "Lihat [situs resmi](https://a.example/) ([a.example](https://a.example/x)).",
      ),
    ).toBe("Lihat situs resmi.");
    expect(cutAtWords("satu dua tiga", 2)).toBe("satu dua…");
  });
});

describe("Spec 025 A-04: the caption shown", () => {
  const input = facts([{ chatgpt: { text: "Klinik A." } }], {
    chatgpt: ["Klinik A"],
    google: [],
  });
  const moment = pickMoment(input)!;

  it("shows the writer's caption for the same answer", () => {
    expect(
      momentCaption(
        { moment: { prompt_id: "q1", source: "chatgpt", caption: "Arti." } },
        moment,
      ),
    ).toEqual({ kind: "writer", text: "Arti." });
  });

  it("shows the fallback when the saved ids differ, the caption is gone, or the block is v1 (AC-A3, AC-A11)", () => {
    const fallback = { kind: "fallback", named: false };
    expect(
      momentCaption(
        { moment: { prompt_id: "q1", source: "google", caption: "Arti." } },
        moment,
      ),
    ).toEqual(fallback);
    expect(
      momentCaption({ moment: { prompt_id: "q1", source: "chatgpt" } }, moment),
    ).toEqual(fallback);
    expect(momentCaption({}, moment)).toEqual(fallback);
    expect(momentCaption(undefined, moment)).toEqual(fallback);
  });
});

describe("Spec 025 A-05: counts side by side (AC-A4)", () => {
  it("names the business in the most answers, with the source's denominator and the business's count, equal to Pesaing", () => {
    const input = facts(
      [
        { chatgpt: { text: "Klinik A." }, google: { text: "Klinik B." } },
        { chatgpt: { text: `Klinik A dan ${OWN}.`, named: "named" } },
        { chatgpt: { text: "Klinik B." } },
        { chatgpt: "failed", google: "not_shown" },
      ],
      { chatgpt: ["Klinik A", "Klinik B"], google: ["Klinik B"] },
      [fact("Klinik A", ["q1", "q2"]), fact("Klinik B", ["q3"], ["q1"])],
    );
    const lines = countsLines(input);
    expect(lines.chatgpt).toEqual({
      source: "chatgpt",
      leaders: { names: ["Klinik A"] },
      leaderAnswers: 2,
      denominator: 3,
      clinicAnswers: 1,
      capped: false,
    });
    expect(lines.google).toEqual({
      source: "google",
      leaders: { names: ["Klinik B"] },
      leaderAnswers: 1,
      denominator: 1,
      clinicAnswers: 0,
      capped: false,
    });
    const pesaing = competitorView(
      input.two,
      input.observations,
      [OWN],
      PDF_ROW_ORDER,
    ).shown;
    expect(pesaing.find((row) => row.name === "Klinik A")?.chatgpt).toBe(2);
    expect(pesaing.find((row) => row.own)?.chatgpt).toBe(1);
  });

  it("names two tied businesses in the shared order, and gives only the number of three or more", () => {
    const two = facts(
      [{ chatgpt: { text: "Zeta Klinik dan Alfa Klinik." } }],
      { chatgpt: ["Zeta Klinik", "Alfa Klinik"], google: [] },
      [fact("Zeta Klinik", ["q1"]), fact("Alfa Klinik", ["q1"])],
    );
    expect(countsLines(two).chatgpt!.leaders).toEqual({
      names: ["Alfa Klinik", "Zeta Klinik"],
    });
    const ten = Array.from({ length: 10 }, (_, i) => `Klinik ${i}`);
    const three = facts(
      [{ chatgpt: { text: ten.slice(0, 3).join(", ") } }],
      { chatgpt: ten, google: [] },
      ten.map((name, i) => fact(name, i < 3 ? ["q1"] : [])),
    );
    expect(countsLines(three).chatgpt).toMatchObject({
      leaders: { count: 3 },
      capped: true,
    });
  });

  it("sorts with the 'id' locale on any runtime", () => {
    const rows = [
      { name: "Ölklinik", chatgpt: 1, google: 0 },
      { name: "Oklinik", chatgpt: 1, google: 0 },
    ];
    expect(SHARED_ROW_ORDER(rows).map((row) => row.name)).toEqual(
      [...rows]
        .sort((a, b) => a.name.localeCompare(b.name, "id"))
        .map((row) => row.name),
    );
    expect(PDF_ROW_ORDER).toBe(SHARED_ROW_ORDER);
  });

  it("has no line for a source with no other business, or with Z = 0", () => {
    const lines = countsLines(
      facts([{ chatgpt: { text: `${OWN}.`, named: "named" } }], {
        chatgpt: [],
        google: [],
      }),
    );
    expect(lines).toEqual({ chatgpt: null, google: null });
  });

  it("derives counts for a report saved before Spec 021 Part C", () => {
    const lines = countsLines(
      facts(
        [
          { chatgpt: { text: "Klinik A." } },
          { chatgpt: { text: "Klinik A." } },
        ],
        { chatgpt: ["Klinik A"], google: [] },
      ),
    );
    expect(lines.chatgpt).toMatchObject({ leaderAnswers: 2, denominator: 2 });
  });
});

describe("Spec 025 A-06: the average-names sentence (AC-A5)", () => {
  it("matches a hand count, the business included when named", () => {
    const density = answerDensity(
      facts(
        [
          { chatgpt: { text: "Klinik A dan Klinik B." } },
          {
            chatgpt: {
              text: `${OWN}, Klinik A, Klinik B, Klinik C.`,
              named: "named",
            },
          },
          { chatgpt: { text: "Tidak ada nama." } },
        ],
        { chatgpt: ["Klinik A", "Klinik B", "Klinik C"], google: [] },
      ),
    ).chatgpt!;
    expect(density).toMatchObject({
      answersWithBusiness: 2,
      denominator: 3,
      mean: 3,
      rounded: 3,
      capped: false,
    });
  });

  it("rounds half up to one decimal", () => {
    expect(roundHalfUpOneDecimal(3.25)).toBe(3.3);
    expect(roundHalfUpOneDecimal(4)).toBe(4);
    expect(roundHalfUpOneDecimal(2.35)).toBe(2.4);
  });

  it("is left out with fewer than two answers that name a business", () => {
    expect(
      answerDensity(
        facts([{ chatgpt: { text: "Klinik A." } }], {
          chatgpt: ["Klinik A"],
          google: [],
        }),
      ).chatgpt,
    ).toBeNull();
  });
});
