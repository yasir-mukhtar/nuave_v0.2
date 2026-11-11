import { describe, expect, it } from "vitest";
import {
  finishTwoSourceWriting,
  partBWritingViolations,
  writingRuleViolations,
} from "./two-source-writing";
import {
  repairTwoSourceWriting,
  twoSourceWritingViolations,
  type TwoSourceReportFacts,
  type TwoSourceWriterFacts,
} from "./two-source-report";
import { TWO_SOURCE_WRITING_VERSION, type ReportContent } from "./types";

// Spec 023 R-03 and AC-03, AC-08: the count checker reads a key finding's
// counts about a named group of questions against the questions it cites,
// and claims about another business against the answers that name it.
// Nothing that is false today becomes accepted.
//
// The fixture: ChatGPT named SOZO in 3 of 10 answers (q1 to q3); Google
// showed 6 summaries (q1 to q6) and named SOZO in none. q4 to q7 are the
// treatment questions. ERHA is named in 7 ChatGPT answers (q1 to q7) and in
// no Google summary; ZAP in 2 Google summaries (q1, q2) and no ChatGPT answer.
const ids = Array.from({ length: 10 }, (_, i) => `q${i + 1}`);
const facts: TwoSourceReportFacts = {
  subject: "klinik",
  names: ["SOZO Skin Clinic", "SOZO"],
  counts: {
    chatgpt: { completed: 10, named: 3 },
    google: { completed: 10, summaries: 6, named: 0 },
  },
  google: ids.map((prompt_id, i) => ({
    prompt_id,
    outcome: i < 6 ? "summary" : "not_shown",
    business_named: i < 6 ? false : null,
    cited_domains: [],
  })),
  writer: {
    questions: ids.map((prompt_id, i) => ({
      prompt_id,
      ordinal: i + 1,
      topic: null,
      volume: null,
      named: {
        chatgpt: i < 3 ? "named" : "absent",
        google: i < 6 ? "absent" : null,
      },
      google_text: "",
      businesses: {
        chatgpt: i < 7 ? ["ERHA"] : [],
        google: i < 2 ? ["ZAP"] : [],
      },
    })),
    businesses: ["ERHA", "ZAP"],
  },
};
const treatment = ["q4", "q5", "q6", "q7"];
const verdict = "SOZO dikenal ChatGPT sebagai jaringan klinik.";
const conclusion =
  "ChatGPT dan Google belum mengaitkan SOZO dengan treatment. Mulailah dari halaman treatment.";

function withFinding(
  explanation: string,
  evidence = treatment,
  title = "ChatGPT belum mengaitkan treatment dengan SOZO",
) {
  return {
    conclusion,
    key_findings: [
      { title, explanation, evidence_prompt_ids: evidence },
      {
        title: "ChatGPT mengenal SOZO di kota",
        explanation: "ChatGPT menyebut SOZO saat pertanyaan menyebut kota.",
        evidence_prompt_ids: ["q1", "q2", "q3"],
      },
    ],
    two_source_writing: { verdict },
  };
}

const violations = (content: ReturnType<typeof withFinding>) =>
  twoSourceWritingViolations(content, facts);

describe("Spec 023 R-03: counts about a named group of questions", () => {
  it("passes a true count or 'semua' about the finding's own treatment questions, and the repair keeps it", () => {
    for (const sentence of [
      "ChatGPT tidak menyebut SOZO di 4 dari 4 pertanyaan treatment.",
      "ChatGPT tidak menyebut SOZO di semua pertanyaan treatment.",
    ]) {
      const content = withFinding(sentence);
      expect(violations(content)).toEqual([]);
      const repaired = repairTwoSourceWriting(content, facts);
      expect(repaired.content.key_findings[0]!.explanation).toBe(sentence);
      expect(repaired.sentencesDropped).toBe(0);
    }
  });

  it("catches a false count about the group and drops it after the revision", () => {
    const content = withFinding(
      "Pola ini jelas. ChatGPT tidak menyebut SOZO di 3 dari 4 pertanyaan treatment.",
    );
    expect(violations(content).join(" ")).toMatch(
      /is not true for the questions it counts/,
    );
    const repaired = repairTwoSourceWriting(content, facts);
    expect(repaired.content.key_findings[0]!.explanation).toBe(
      "Pola ini jelas.",
    );
    expect(repaired.sentencesDropped).toBe(1);
  });

  it("keeps whole-test claims source-wide, as today", () => {
    for (const sentence of [
      "Tidak satu pun jawaban ChatGPT menyebut SOZO.",
      "ChatGPT tidak menyebut SOZO di 4 dari 4 pertanyaan.",
      "ChatGPT tidak menyebut SOZO di 4 dari 4 pertanyaan yang diuji.",
      "ChatGPT tidak menyebut SOZO di semua pertanyaan yang ditanyakan.",
      "ChatGPT tidak menyebut SOZO di 4 dari 4 pertanyaan audit ini.",
    ]) {
      const content = withFinding(sentence);
      expect(violations(content).join(" "), sentence).toMatch(
        /contradicts the counts: ChatGPT named the business in 3 of 10/,
      );
      // Replaced by the count sentence, never silently accepted.
      const repaired = repairTwoSourceWriting(content, facts);
      expect(repaired.content.key_findings[0]!.explanation).toContain(
        "disebut di 3 dari 10 jawaban",
      );
    }
  });

  it("sets a group's own words aside before reading whether the sentence says named", () => {
    // q1 to q3 name SOZO: 3 of the 4 cited questions.
    const content = withFinding(
      "SOZO muncul di 3 dari 4 jawaban yang tidak menyebut kota.",
      ["q1", "q2", "q3", "q4"],
    );
    expect(violations(content)).toEqual([]);
    // A qualifier that names the owner is the claim itself, read as today.
    const claim = withFinding(
      "ChatGPT menulis 9 dari 10 jawaban yang tidak menyebut SOZO.",
      ids,
    );
    expect(violations(claim).join(" ")).toMatch(/contradicts the counts/);
  });

  it("drops a finding a false sentence empties while another remains, and repairs the last one instead", () => {
    const content = withFinding(
      "Treatment belum mengarah ke SOZO.",
      treatment,
      "ChatGPT menyebut SOZO di 2 dari 4 pertanyaan treatment",
    );
    const repaired = repairTwoSourceWriting(content, facts);
    expect(repaired.findingsDropped).toBe(1);
    expect(repaired.content.key_findings).toHaveLength(1);
    expect(repaired.content.key_findings[0]!.title).toBe(
      "ChatGPT mengenal SOZO di kota",
    );
    const alone = {
      ...content,
      key_findings: [content.key_findings[0]!],
    };
    const last = repairTwoSourceWriting(alone, facts);
    expect(last.findingsDropped).toBe(0);
    expect(last.content.key_findings).toHaveLength(1);
    expect(last.content.key_findings[0]!.title).toContain(
      "disebut di 3 dari 10 jawaban",
    );
  });
});

describe("Spec 023 R-03: claims about another business", () => {
  it("passes ERHA's true count, also in the verdict, and catches a false one", () => {
    const right = "ChatGPT menyebut ERHA di 7 dari 10 jawaban.";
    expect(violations(withFinding(right, ids))).toEqual([]);
    expect(
      violations({
        ...withFinding(
          "ChatGPT tidak menyebut SOZO di semua pertanyaan treatment.",
        ),
        two_source_writing: { verdict: right },
      }),
    ).toEqual([]);
    const wrong = withFinding(
      "ChatGPT menyebut ERHA di 9 dari 10 jawaban. ChatGPT tidak menyebut SOZO di semua pertanyaan treatment.",
      treatment,
    );
    expect(violations(wrong).join(" ")).toMatch(/the business it names/);
    // Dropped, never replaced with SOZO's count sentence.
    const repaired = repairTwoSourceWriting(wrong, facts);
    expect(repaired.content.key_findings[0]!.explanation).toBe(
      "ChatGPT tidak menyebut SOZO di semua pertanyaan treatment.",
    );
    expect(JSON.stringify(repaired.content)).not.toContain(
      "disebut di 3 dari 10",
    );
  });

  it("catches an absolute negative when ERHA was named, and a positive when the source never named it", () => {
    expect(
      violations(withFinding("ChatGPT tidak pernah menyebut ERHA.", ids)).join(
        " ",
      ),
    ).toMatch(/the business it names/);
    expect(
      violations(
        withFinding("Google menyebut ERHA di ringkasannya.", ids),
      ).join(" "),
    ).toMatch(/the business it names/);
    expect(violations(withFinding("Google tidak menyebut ERHA.", ids))).toEqual(
      [],
    );
  });
});

describe("Spec 023 R-03: nothing false today becomes accepted", () => {
  const caught = (sentence: string, evidence: string[] = ids) =>
    expect(
      violations(withFinding(sentence, evidence)).join(" "),
      sentence,
    ).toMatch(/contradicts|is not true/);

  it("never takes a negation, a verb or a business after 'jawaban' as a group", () => {
    for (const sentence of [
      "Jawaban tidak menyebut SOZO.",
      "Jawaban yang diberikan ChatGPT tidak menyebut SOZO.",
      "Jawaban yang muncul tidak menyebut SOZO.",
      "Tidak ada jawaban yang menyebut klinik ini.",
    ])
      caught(sentence);
    caught(
      "Semua jawaban yang diberikan ChatGPT tidak menyebut SOZO.",
      treatment,
    );
    caught(
      "Tidak ada jawaban yang menyebut ZAP di 4 dari 4 pertanyaan yang diajukan.",
      ["q1", "q2", "q3", "q4"],
    );
  });

  it("checks a clause about the owner and another business for the owner (AC-03)", () => {
    for (const sentence of [
      "ChatGPT tidak pernah menyebut klinik ini maupun ZAP.",
      "ChatGPT tidak menyebut Anda atau ZAP.",
      "Google AI Overview menyebut klinik ini dan ZAP.",
      "Google AI Overview menyebut Anda dan ZAP.",
      "ChatGPT tidak menyebut klinik maupun ZAP.",
      "ChatGPT menyebut ERHA dan klinik ini di 7 dari 10 jawaban.",
    ])
      caught(sentence);
    // In a group, each business must hold: ERHA was named in all four.
    caught(
      "ChatGPT belum pernah menyebut ERHA dan klinik ini di 4 dari 4 pertanyaan treatment.",
      treatment,
    );
  });

  it("reads other words for the whole test as the whole test", () => {
    for (const sentence of [
      "ChatGPT tidak menyebut SOZO di 4 dari 4 pertanyaan yang diajukan.",
      "ChatGPT tidak menyebut SOZO di 7 dari 7 pertanyaan yang kami ajukan.",
      "ChatGPT tidak menyebut SOZO di semua pertanyaan pengujian.",
      "ChatGPT tidak menyebut SOZO di semua pertanyaan sampel.",
      "ChatGPT tidak menyebut SOZO di 4 dari 4 pertanyaan pasien.",
      "ChatGPT tidak menyebut SOZO di 4 dari 4 pertanyaan pelanggan.",
      "ChatGPT tidak menyebut SOZO di 4 dari 4 jawaban asli.",
      "ChatGPT tidak menyebut SOZO di 4 dari 4 pertanyaan tentang klinik.",
      "ChatGPT tidak menyebut SOZO dalam 4 pertanyaan tentang klinik.",
      "ChatGPT tidak menyebut SOZO di 4 dari 4 pertanyaan tentang klinik terdekat.",
      "ChatGPT tidak menyebut SOZO di 4 dari 4 pertanyaan tentang klinik di sini.",
      "ChatGPT tidak menyebut SOZO di 4 dari 4 pertanyaan tentang klinik di kota ini.",
    ])
      caught(sentence, treatment);
  });

  it("needs a 'not named' claim with no source to hold for each source", () => {
    caught("Semua jawaban treatment tidak menyebut SOZO.", [
      "q1",
      "q2",
      "q3",
      "q4",
    ]);
  });
});

describe("Spec 023 R-03: groups that mention 'klinik', and the guide's model sentences", () => {
  const city = ["q1", "q2", "q3", "q8", "q9", "q10"];
  const contradiction = (content: ReturnType<typeof withFinding>) =>
    violations(content).filter((v) => /contradicts|is not true/.test(v));

  it("reads 'pertanyaan tentang klinik di [kota]' as a group, and 'tentang klinik ini' as the owner", () => {
    expect(
      contradiction(
        withFinding(
          "ChatGPT menyebut SOZO di 3 dari 6 jawaban tentang klinik di Batam.",
          city,
        ),
      ),
    ).toEqual([]);
    expect(
      contradiction(
        withFinding(
          "ChatGPT menyebut SOZO di 4 dari 6 jawaban tentang klinik di Batam.",
          city,
        ),
      ).join(" "),
    ).toMatch(/is not true for the questions it counts/);
    expect(
      contradiction(
        withFinding(
          "ChatGPT tidak menyebut SOZO di 6 dari 6 jawaban tentang klinik ini.",
          ["q4", "q5", "q6", "q7", "q8", "q9"],
        ),
      ).join(" "),
    ).toMatch(/contradicts the counts/);
  });
});

// Review of PR 2: the guide's ordinal forms ("keempatnya", "dalam keempat
// jawaban tentang …") are checked when the finding cites that many
// questions for the source; false "not named" conclusions in other words
// still need their source.
describe("Spec 023 review: ordinal groups and the conclusion's naming verbs", () => {
  const qualityIds = ["q1", "q2", "q3", "q4"];

  it("catches a false ordinal claim when the finding cites that many questions", () => {
    // ChatGPT named SOZO in q1 to q3: 3 of the 4 cited questions.
    for (const sentence of [
      "ChatGPT menyebut ERHA dalam keempat jawaban tentang harga. SOZO tidak disebut dalam keempatnya.",
      "SOZO tidak disebut dalam keempat jawaban itu.",
      "ChatGPT tidak menyebut SOZO dalam keempat jawaban tentang harga.",
    ]) {
      const content = withFinding(sentence, qualityIds);
      expect(violations(content).join(" "), sentence).toMatch(
        /is not true for the questions it counts/,
      );
      const repaired = repairTwoSourceWriting(content, facts);
      expect(repaired.content.key_findings[0]!.explanation).not.toMatch(
        /SOZO tidak disebut|tidak menyebut SOZO/,
      );
    }
    // ERHA is named only in q7 of q7 to q10.
    expect(
      violations(
        withFinding("ChatGPT menyebut ERHA dalam keempat jawaban itu.", [
          "q7",
          "q8",
          "q9",
          "q10",
        ]),
      ).join(" "),
    ).toMatch(/is not true for the questions it counts/);
  });

  it("passes a true ordinal claim and leaves a two-group finding unchecked, as before", () => {
    for (const sentence of [
      "ChatGPT tidak menyebut SOZO dalam keempat jawaban tentang treatment.",
      "SOZO tidak disebut dalam keempatnya.",
      "ChatGPT menyebut ERHA dalam keempat jawaban itu.",
    ])
      expect(violations(withFinding(sentence)), sentence).toEqual([]);
    // Seven cited questions: "keempat" is one group of two, not checked.
    expect(
      violations(
        withFinding("SOZO tidak disebut dalam keempat jawaban itu.", [
          "q1",
          "q2",
          "q3",
          ...treatment,
        ]),
      ),
    ).toEqual([]);
  });

  it("reads 'belum mengenal', 'tidak memuat' and 'tidak menampilkan' as 'not named', and replaces a false one", () => {
    for (const claim of [
      "Belum ada jawaban AI yang memuat SOZO.",
      "AI belum mengenal SOZO sama sekali.",
      "SOZO belum dikenal mesin pencari AI.",
      "Jawaban AI belum menampilkan SOZO.",
      "ChatGPT belum mengenal SOZO sama sekali.",
      "Belum ada jawaban ChatGPT yang memuat SOZO.",
      "ChatGPT tidak mencantumkan SOZO di jawabannya.",
    ]) {
      const content = { ...withFinding("Pola ini jelas."), conclusion: claim };
      expect(violations(content).join(" "), claim).toMatch(
        /contradicts the counts/,
      );
      const repaired = repairTwoSourceWriting(content, facts);
      expect(repaired.content.conclusion, claim).not.toContain(claim);
      expect(repaired.content.conclusion).toContain(
        "disebut di 3 dari 10 jawaban",
      );
      // The same false sentence in a key finding is caught too.
      expect(
        violations(withFinding(`Pola ini jelas. ${claim}`, ids)).join(" "),
        claim,
      ).toMatch(/contradicts the counts/);
    }
    // True: Google named SOZO in none of its summaries.
    expect(
      violations({
        ...withFinding("Pola ini jelas."),
        conclusion: "Google AI Overview belum memuat SOZO.",
      }),
    ).toEqual([]);
  });

  it("leaves a next step alone: 'memuat' or 'mengenal' without a negation claims nothing", () => {
    for (const step of [
      "Buat halaman yang memuat nama dokter dan alamat klinik.",
      "Tulis artikel yang mencantumkan nama SOZO dan kota Anda.",
      "Mulailah dengan halaman yang menampilkan harga treatment SOZO.",
      "Agar AI mengenal SOZO, mulailah dari halaman treatment.",
    ])
      expect(
        violations({ ...withFinding("Pola ini jelas."), conclusion: step }),
        step,
      ).toEqual([]);
  });

  it("never reads a part of the group as all of it", () => {
    for (const sentence of [
      "ChatGPT menyebut SOZO di tiga dari keempat jawaban tentang harga.",
      "SOZO hanya muncul di satu dari keempat jawaban ChatGPT.",
      "ChatGPT menyebut SOZO di salah satu dari keempat jawaban tentang harga.",
      "Dari keempat jawaban tentang harga, ChatGPT hanya menyebut SOZO sekali.",
      "ChatGPT tidak selalu menyebut SOZO dalam keempat jawaban tentang harga.",
      "ChatGPT menyebut SOZO di sebagian dari keempat jawaban tentang harga.",
      "ChatGPT menyebut empat klinik lain, dan keempatnya muncul berulang kali.",
    ])
      expect(violations(withFinding(sentence, qualityIds)), sentence).toEqual(
        [],
      );
  });

  // Google named SOZO in q4 here: a "not named" claim about both sources is
  // still checked for Google when only ChatGPT's cited questions match.
  const googleNamedQ4: TwoSourceReportFacts = {
    ...facts,
    counts: { ...facts.counts, google: { ...facts.counts.google, named: 1 } },
    google: facts.google.map((g) =>
      g.prompt_id === "q4" ? { ...g, business_named: true } : g,
    ),
    writer: {
      ...facts.writer!,
      questions: facts.writer!.questions.map((q) =>
        q.prompt_id === "q4"
          ? { ...q, named: { ...q.named, google: "named" } }
          : q,
      ),
    },
  };

  it("checks every source a sentence names, even when only one matches the ordinal", () => {
    for (const sentence of [
      "SOZO tidak disebut dalam keempat jawaban ChatGPT maupun di Google AI Overview.",
      "SOZO tidak disebut di ChatGPT maupun Google AI Overview dalam keempat jawaban.",
    ])
      expect(
        twoSourceWritingViolations(withFinding(sentence), googleNamedQ4).join(
          " ",
        ),
        sentence,
      ).toMatch(/Google AI Overview/);
    // With no source in the sentence, Google alone is never read as the
    // group: this follows a sentence about ChatGPT and is true for it.
    expect(
      twoSourceWritingViolations(
        withFinding(
          "ChatGPT menyebut ERHA dalam ketiga jawaban tentang harga. SOZO tidak disebut dalam ketiganya.",
          ["q4", "q5", "q6", "q8", "q9", "q10"],
        ),
        googleNamedQ4,
      ),
    ).toEqual([]);
  });

  it("reads a sentence with no source as about the source its finding names", () => {
    // q1, q2, q3, q7: 4 ChatGPT answers, 3 of them naming SOZO; only 3
    // Google summaries, so Google's count never matches "keempat".
    expect(
      violations(
        withFinding(
          "ChatGPT menyebut ERHA dalam keempat jawaban tentang harga. SOZO tidak disebut dalam keempatnya.",
          ["q1", "q2", "q3", "q7"],
        ),
      ).join(" "),
    ).toMatch(/is not true for the questions it counts/);
  });

  it("reads 'selalu' and 'sama sekali' as all of the group, not a part", () => {
    for (const sentence of [
      "ChatGPT selalu menyebut SOZO dalam keempat jawaban tentang harga.",
      "ChatGPT tidak sekali pun menyebut SOZO dalam keempat jawaban tentang harga.",
    ])
      expect(
        violations(withFinding(sentence, qualityIds)).join(" "),
        sentence,
      ).toMatch(/is not true for the questions it counts/);
    expect(
      violations(
        withFinding("SOZO sama sekali tidak disebut dalam keempatnya."),
      ),
    ).toEqual([]);
  });

  it("never reads a page or a detail that is missing as the business not named", () => {
    for (const sentence of [
      "Halaman klinik Anda tidak mencantumkan harga.",
      "Website SOZO belum mencantumkan harga treatment.",
      "Halaman layanan SOZO tidak memuat jadwal dokter.",
      "Situs SOZO tidak menampilkan alamat cabang.",
      "Beranda SOZO belum menampilkan harga.",
      "Belum ada halaman SOZO yang memuat harga.",
      "Halaman daftar aido.id yang dikutip ChatGPT tidak memuat SOZO.",
      "Artikel yang dikutip ChatGPT tidak mencantumkan SOZO.",
      "ChatGPT tidak memuat harga SOZO dalam jawabannya.",
      "Jawaban ChatGPT tidak mencantumkan alamat SOZO.",
      "ChatGPT menyebut SOZO, tetapi tidak mencantumkan harganya.",
      "ChatGPT menyebut SOZO tetapi tidak menampilkan tautan ke situsnya.",
      "ChatGPT menyebut SOZO tetapi tidak mengenali cabangnya di Depok.",
      "ChatGPT tidak mencantumkan sumber untuk jawabannya.",
      "ChatGPT belum mengenal SOZO untuk treatment jerawat.",
    ]) {
      expect(violations(withFinding(sentence, ids)), sentence).toEqual([]);
      expect(
        violations({ ...withFinding("Pola ini jelas."), conclusion: sentence }),
        sentence,
      ).toEqual([]);
    }
    const advice =
      "Website SOZO belum mencantumkan harga, jadi mulailah dari halaman harga.";
    const repaired = repairTwoSourceWriting(
      { ...withFinding("Pola ini jelas."), conclusion: advice },
      facts,
    );
    expect(repaired.content.conclusion).toBe(advice);
  });

  it("a 'named' claim stays a 'named' claim beside 'tidak memuat [another clinic]'", () => {
    // Google named SOZO in none of its summaries.
    for (const sentence of [
      "Google AI Overview menyebut SOZO dalam ringkasan yang tidak mencantumkan ZAP.",
      "SOZO tampil di ringkasan Google AI Overview yang tidak memuat ZAP.",
      "Klinik Anda muncul di ringkasan Google AI Overview yang tidak mencantumkan ERHA.",
    ]) {
      expect(violations(withFinding(sentence, ids)), sentence).not.toEqual([]);
      expect(
        violations({ ...withFinding("Pola ini jelas."), conclusion: sentence }),
        sentence,
      ).not.toEqual([]);
    }
    // True: ChatGPT names ERHA in q1 to q7, SOZO only in q1 to q3.
    for (const sentence of [
      "ChatGPT menyebut ERHA di jawaban yang tidak memuat SOZO.",
      "ChatGPT menyebut ERHA di jawaban yang belum menampilkan klinik Anda.",
    ])
      expect(violations(withFinding(sentence, ids)), sentence).toEqual([]);
  });

  it("reads 'di antara', 'kecuali', 'tidak semua', 'tiga kali' and 'sekali' as a part of the group", () => {
    for (const sentence of [
      "ChatGPT menyebut SOZO di tiga di antara keempat jawaban tentang harga.",
      "Di antara keempat jawaban tentang harga, tiga menyebut SOZO.",
      "SOZO disebut tiga kali dalam keempat jawaban ChatGPT tentang harga.",
      "ChatGPT menyebut SOZO dalam keempat jawaban kecuali satu.",
      "Keempat jawaban ChatGPT tentang harga tidak semuanya menyebut SOZO.",
    ])
      expect(violations(withFinding(sentence, qualityIds)), sentence).toEqual(
        [],
      );
    for (const sentence of [
      "ChatGPT menyebut SOZO sekali dalam keempat jawaban tentang harga.",
      "SOZO muncul satu kali dalam keempat jawaban ChatGPT tentang harga.",
    ])
      expect(
        violations(withFinding(sentence, ["q3", "q4", "q5", "q6"])),
        sentence,
      ).toEqual([]);
  });

  it("never reads 'di antara klinik' or 'jelas sekali' as a part of the group", () => {
    // ChatGPT named SOZO in 3 of the 4 cited questions.
    for (const sentence of [
      "SOZO tidak muncul di antara klinik yang disarankan ChatGPT dalam keempatnya.",
      "SOZO tidak disebut di antara klinik pilihan ChatGPT dalam keempat jawaban itu.",
      "Polanya jelas sekali: SOZO tidak disebut dalam keempatnya.",
      "Sekali lagi SOZO tidak disebut dalam keempat jawaban itu.",
    ])
      expect(
        violations(withFinding(sentence, qualityIds)).join(" "),
        sentence,
      ).toMatch(/is not true for the questions it counts/);
  });

  it("checks every business an ordinal claim names", () => {
    // ERHA is named in q4 to q7, SOZO in none of them.
    for (const sentence of [
      "SOZO dan ERHA tidak disebut dalam keempatnya.",
      "ChatGPT tidak menyebut SOZO maupun ERHA dalam keempatnya.",
    ])
      expect(violations(withFinding(sentence)).join(" "), sentence).toMatch(
        /is not true for the questions it counts/,
      );
  });

  it("reads a limit after the passive 'belum dikenal' as it does after 'belum mengenal'", () => {
    for (const sentence of [
      "SOZO belum dikenal ChatGPT untuk treatment jerawat.",
      "SOZO belum dikenal luas oleh ChatGPT.",
      "SOZO tidak ditampilkan di urutan teratas jawaban ChatGPT.",
    ])
      expect(violations(withFinding(sentence, ids)), sentence).toEqual([]);
    for (const sentence of [
      "SOZO belum dikenal ChatGPT.",
      "Klinik ini belum dikenal ChatGPT maupun Google AI Overview.",
      "SOZO belum dikenal oleh ChatGPT sama sekali.",
    ])
      expect(
        violations(withFinding(sentence, ids)).join(" "),
        sentence,
      ).toMatch(/contradicts the counts/);
  });
});

describe("Spec 023 AC-08: the brand name", () => {
  it("checks a sentence that names the business by its exact name like 'klinik Anda'", () => {
    const content = withFinding("SOZO tidak disebut ChatGPT sama sekali.", ids);
    expect(violations(content).join(" ")).toMatch(
      /contradicts the counts: ChatGPT named the business in 3 of 10/,
    );
  });

  it("still checks a short form that is not an alias as being about the owner", () => {
    const content = withFinding("Sozo-SC tidak disebut ChatGPT.", ids);
    expect(violations(content).join(" ")).toMatch(/contradicts the counts/);
  });
});

// The founder's fourth guide (2026-10-29) and its practice material: six
// general questions (q1 to q6; ChatGPT names Aruna in q1 to q3) and four
// about bekas jerawat (q7 to q10; ChatGPT names Klinik Seruni in each).
// Google shows a summary for q1 to q6, none naming Aruna.
describe("Spec 023: the founder's guide, read by the checker", () => {
  const gIds = Array.from({ length: 10 }, (_, i) => `q${i + 1}`);
  const bekas = gIds.slice(6);
  const guideFacts = (
    named = 3,
    seruni = 4,
    googleNamed = 0,
  ): TwoSourceReportFacts => ({
    subject: "klinik",
    names: ["Klinik Aruna", "Aruna"],
    counts: {
      chatgpt: { completed: 10, named },
      google: { completed: 10, summaries: 6, named: googleNamed },
    },
    google: gIds.map((prompt_id, i) => ({
      prompt_id,
      outcome: i < 6 ? "summary" : "not_shown",
      business_named: i < 6 ? i < googleNamed : null,
      cited_domains: [],
    })),
    writer: {
      questions: gIds.map((prompt_id, i) => ({
        prompt_id,
        ordinal: i + 1,
        topic: null,
        volume: null,
        named: {
          chatgpt: i < named ? "named" : "absent",
          google: i < 6 ? (i < googleNamed ? "named" : "absent") : null,
        },
        google_text: "",
        businesses: {
          chatgpt: i >= 6 && i - 6 < seruni ? ["Klinik Seruni"] : [],
          google: [],
        },
      })),
      businesses: ["Klinik Seruni"],
    },
  });
  // Spec 027 B-11: the guide's fifth example (§10), word for word.
  const general = gIds.slice(0, 6);
  const report = {
    conclusion:
      "Mulai dari halaman bekas jerawat Klinik Aruna. Sesudah pembaruan selesai, ulangi pengujian dengan pertanyaan dan cara yang sama untuk melihat apakah jawabannya berbeda.",
    key_findings: [
      {
        title:
          "Untuk bekas jerawat, ChatGPT menyebut Klinik Seruni, bukan Klinik Aruna",
        explanation:
          "Pertanyaan “Di mana saya bisa konsultasi bekas jerawat di Depok?” mendapat jawaban, “Untuk konsultasi bekas jerawat di Depok, Klinik Seruni bisa menjadi pilihan.” Tiga jawaban ChatGPT lain tentang topik yang sama juga menyebut Seruni. Klinik Aruna tidak disebut dalam keempat jawaban itu.\n\nArtinya, calon pasien yang menanyakan bekas jerawat kepada ChatGPT tidak melihat nama klinik Anda di jawaban itu. Kemungkinan besar ChatGPT menyebut Seruni karena halaman bekas jerawat Seruni, yang dikutip dalam keempat jawaban itu, mencantumkan nama dokter dan kisaran biaya. Halaman klinik Anda belum mencantumkan keduanya.\n\nHalaman bekas jerawat klinik Anda sudah ada. Rekomendasi pertama membahas cara melengkapinya.",
        evidence_prompt_ids: bekas,
        headline: {
          number: "0 dari 4",
          caption:
            "jawaban ChatGPT tentang bekas jerawat yang menyebut Klinik Aruna",
          basis: "chatgpt_named" as const,
        },
      },
      {
        title: "Enam ringkasan Google AI Overview tidak menyebut Klinik Aruna",
        explanation:
          "Google AI Overview tampil untuk enam dari sepuluh pertanyaan yang diuji. Tidak satu pun dari enam ringkasan itu menyebut Klinik Aruna. Pada empat pertanyaan lainnya, ringkasan tidak tampil.\n\nArtinya, pembaca ringkasan AI di hasil pencarian Google tidak menemukan nama klinik Anda. Bahan audit ini tidak memuat halaman yang dikutip ringkasan itu, jadi sebabnya belum dapat dinilai.",
        evidence_prompt_ids: gIds,
        headline: {
          number: "0 dari 6",
          caption: "ringkasan Google AI Overview yang menyebut Klinik Aruna",
          basis: "google_named" as const,
        },
      },
      {
        title:
          "Untuk pertanyaan umum, ChatGPT menyebut Klinik Aruna dalam tiga jawaban",
        explanation:
          "Di enam pertanyaan umum tentang klinik di Depok, ChatGPT menyebut Klinik Aruna dalam tiga jawaban. Tiga jawaban lainnya di kelompok ini tidak menyebutnya.\n\nArtinya, sebagian orang yang bertanya secara umum melihat nama klinik Anda. Nama itu tidak muncul ketika pertanyaannya menyebut perawatan tertentu, seperti bekas jerawat.",
        evidence_prompt_ids: general,
        headline: {
          number: "3 dari 6",
          caption:
            "jawaban ChatGPT untuk pertanyaan umum yang menyebut Klinik Aruna",
          basis: "chatgpt_named" as const,
        },
      },
    ],
    two_source_writing: {
      verdict:
        "ChatGPT menyebut Klinik Aruna dalam tiga jawaban untuk pertanyaan umum, tidak satu pun tentang bekas jerawat. Enam ringkasan Google AI Overview yang tampil juga tidak menyebutnya. Polanya, klinik Anda muncul pada pertanyaan umum, tetapi tidak pada pertanyaan bekas jerawat.",
    },
  };
  const recommendation = {
    order: 1,
    action: "Lengkapi halaman bekas jerawat yang sudah tersedia",
    why: "Halaman bekas jerawat Klinik Aruna, salah satu topik yang diuji, menjelaskan jenis layanan. Dua informasi tidak tercantum di halaman yang diperiksa, yaitu nama dokter dan kisaran biaya. Tambahkan keduanya berdasarkan data klinik yang berlaku agar pembaca tahu siapa yang menangani dan biaya yang perlu disiapkan. Dahulukan halaman ini sesuai pedoman kerja, karena halamannya tersedia dan informasi yang kurang sudah diketahui. Audit ini tidak menjanjikan bahwa ChatGPT akan menyebut klinik Anda sesudahnya.",
    evidence_prompt_ids: bekas,
  };
  /** The example as a saved Part B report. */
  const saved = (named = 3): ReportContent => ({
    conclusion: report.conclusion,
    accuracy_status: "could_not_assess",
    observed_competitors: [],
    key_findings: report.key_findings,
    priorities: [recommendation],
    details: gIds.map((prompt_id, i) => ({
      prompt_id,
      run: "completed",
      appearance: i < named ? "mentioned" : "absent",
      recommendation: "not_assessed",
      comparison: "not_observed",
      information: "not_assessed",
      finding: "",
      answer_excerpt: "",
      evidence_note: "",
      source_urls: [],
    })),
    two_source_writing: {
      version: TWO_SOURCE_WRITING_VERSION,
      verdict: report.two_source_writing.verdict,
      competitor_reasons: [],
      takeaways: [],
      plan: [],
      topic_names: [],
      google_readings: [],
    },
  });
  const contradictions = (
    content: Parameters<typeof twoSourceWritingViolations>[0],
    facts: TwoSourceReportFacts,
  ) =>
    twoSourceWritingViolations(content, facts).filter((v) =>
      /contradicts|is not true/.test(v),
    );

  it("passes the model report when it is true, and catches it when it is not", () => {
    expect(twoSourceWritingViolations(report, guideFacts())).toEqual([]);
    // Spec 027 B-11: the example passes Part B's shape, its writing rules,
    // and keeps every headline number.
    const facts = guideFacts() as TwoSourceReportFacts & {
      writer: TwoSourceWriterFacts;
    };
    expect(partBWritingViolations(saved())).toEqual([]);
    expect(writingRuleViolations(saved(), facts, [])).toEqual([]);
    const finished = finishTwoSourceWriting(saved(), facts, []);
    expect(finished.diagnostics).toEqual([]);
    expect(
      finished.content.key_findings.map((f) => f.headline?.number),
    ).toEqual(["0 dari 4", "0 dari 6", "3 dari 6"]);
    // The model verdict stays within its own limits with long real names.
    const long = saved();
    long.two_source_writing!.verdict = report.two_source_writing.verdict
      .replaceAll("Aruna", "Aruna Skin Clinic")
      .replace("Depok", "Surabaya");
    expect(
      partBWritingViolations(long).filter((v) => v.startsWith("The verdict")),
    ).toEqual([]);
    expect(contradictions(report, guideFacts(0)).length).toBeGreaterThan(0);
    expect(contradictions(report, guideFacts(5)).length).toBeGreaterThan(0);
  });

  it("reads a limit that opens the sentence like one after the verb", () => {
    const finding = (explanation: string, ids: string[]) => ({
      ...report,
      key_findings: [
        { title: "ChatGPT", explanation, evidence_prompt_ids: ids },
      ],
    });
    const opening =
      "Dalam empat jawaban tentang bekas jerawat, ChatGPT tidak menyebut Aruna.";
    expect(contradictions(finding(opening, bekas), guideFacts())).toEqual([]);
    // Aruna was named in q1 to q3: four cited questions, one not naming it.
    expect(
      contradictions(finding(opening, ["q1", "q2", "q3", "q7"]), guideFacts()),
    ).not.toEqual([]);
    // An opening that does not limit stays a claim about the whole test.
    expect(
      contradictions(
        finding(
          "Saat ditanya soal bekas jerawat, ChatGPT tidak menyebut Aruna.",
          bekas,
        ),
        guideFacts(),
      ),
    ).not.toEqual([]);
  });

  it("reads a short competitor name, and 'ringkasan' as Google only alone", () => {
    const finding = (explanation: string) => ({
      ...report,
      key_findings: [
        {
          title: "ChatGPT menyebut Klinik Seruni",
          explanation,
          evidence_prompt_ids: bekas,
        },
      ],
    });
    expect(
      contradictions(
        finding(
          "ChatGPT menyebut Seruni di 4 dari 4 jawaban tentang bekas jerawat.",
        ),
        guideFacts(),
      ),
    ).toEqual([]);
    expect(
      contradictions(
        finding(
          "ChatGPT menyebut Seruni di 4 dari 4 jawaban tentang bekas jerawat.",
        ),
        guideFacts(3, 2),
      ),
    ).not.toEqual([]);
    // "ringkasan" beside "ChatGPT" does not make the claim about Google.
    expect(
      contradictions(
        finding("ChatGPT menyebut Seruni di 2 dari 6 ringkasan."),
        guideFacts(),
      ),
    ).not.toEqual([]);
  });

  it("asks a source of a conclusion only when it makes a claim about naming", () => {
    expect(twoSourceWritingViolations(report, guideFacts())).toEqual([]);
    expect(
      twoSourceWritingViolations(
        {
          ...report,
          conclusion:
            "Aruna tidak disebut. Mulailah dari halaman bekas jerawat.",
        },
        guideFacts(),
      ).join(" "),
    ).toMatch(/The conclusion must say which source/);
  });

  it("never lets a generic opening, an 'all' ordinal or a loose 'ringkasan' excuse a false claim (review round 7)", () => {
    const asVerdict = (verdict: string, facts = guideFacts()) =>
      contradictions({ ...report, two_source_writing: { verdict } }, facts);
    const asFinding = (explanation: string, facts = guideFacts()) =>
      contradictions(
        {
          ...report,
          key_findings: [
            { title: "Temuan", explanation, evidence_prompt_ids: gIds },
          ],
        },
        facts,
      );
    for (const sentence of [
      "Ketika audit ini dijalankan, ChatGPT tidak menyebut Aruna.",
      "Saat calon pasien bertanya, ChatGPT tidak menyebut Aruna.",
      "Sebagai klinik di Depok, Aruna tidak disebut ChatGPT.",
      "Pada pencarian klinik, ChatGPT tidak menyebut Aruna.",
      "Untuk pertanyaan di Depok, ChatGPT tidak menyebut Aruna.",
      "Keduanya tidak menyebut Aruna.",
      "ChatGPT dan Google AI Overview, keduanya tidak menyebut Aruna.",
      "ChatGPT tidak menyebut Aruna dalam kesepuluh jawaban itu.",
      "Ringkasan hasil: Aruna tidak disebut dalam jawaban yang diuji.",
      "Ringkasan jawabannya tidak menyebut Aruna.",
    ]) {
      expect(asVerdict(sentence), sentence).not.toEqual([]);
      expect(asFinding(sentence), sentence).not.toEqual([]);
    }
    const google2 = guideFacts(3, 4, 2);
    expect(
      asVerdict(
        "Google AI Overview tidak menyebut Aruna dalam keenam ringkasan itu.",
        google2,
      ),
    ).not.toEqual([]);
    // A true group-size opening with its own count stays true.
    expect(
      asFinding(
        "Pada enam pertanyaan umum tentang klinik di Depok, ChatGPT menyebut Aruna dalam tiga jawaban.",
      ),
    ).toEqual([]);
  });

  it("does not read a common word as a competitor's short name", () => {
    const facts = guideFacts(3);
    facts.writer!.businesses.push("Rumah Sakit Umum Daerah Depok");
    const titled = (title: string, f = facts) =>
      contradictions(
        {
          ...report,
          key_findings: [
            {
              title,
              explanation: "ChatGPT menjawab pertanyaan ini.",
              evidence_prompt_ids: gIds,
            },
          ],
        },
        f,
      );
    expect(titled("Tidak muncul di ChatGPT secara umum")).not.toEqual([]);
  });

  it("asks a source of a conclusion for any claim about naming, not for a page detail", () => {
    const needs = (conclusion: string) =>
      twoSourceWritingViolations({ ...report, conclusion }, guideFacts()).some(
        (v) => /The conclusion must say which source/.test(v),
      );
    for (const conclusion of [
      "Aruna direkomendasikan dalam dua jawaban, Seruni dalam empat.",
      "Situs Aruna dikutip, tetapi namanya tidak tercantum dalam jawaban.",
      "Aruna hadir dalam 3 jawaban.",
      "AI menyarankan Seruni, bukan Aruna.",
    ])
      expect(needs(conclusion), conclusion).toBe(true);
    expect(
      needs(
        "Nama dokter tidak ditemukan pada halaman yang diperiksa. Lengkapi halaman itu lebih dulu.",
      ),
    ).toBe(false);
  });

  it("reads a short competitor name only after its full name, never a city alone (review round 8)", () => {
    const facts = guideFacts(0);
    facts.writer!.businesses.push("Klinik Kecantikan Depok");
    facts.writer!.questions[6]!.businesses.chatgpt.push(
      "Klinik Kecantikan Depok",
    );
    const titled = (title: string, explanation: string) =>
      contradictions(
        {
          ...report,
          key_findings: [{ title, explanation, evidence_prompt_ids: gIds }],
          two_source_writing: { verdict: "ChatGPT dan Google diuji." },
        },
        facts,
      );
    // Aruna was never named: a claim with no subject is about Aruna.
    expect(
      titled("Disebut ChatGPT di Depok", "ChatGPT menjawab pertanyaan ini."),
    ).not.toEqual([]);
    // After the full name, the short form is that clinic.
    expect(
      titled(
        "ChatGPT menyebut Seruni",
        "ChatGPT menyebut Klinik Seruni dalam jawaban tentang bekas jerawat.",
      ),
    ).toEqual([]);
  });

  it("names a source only with ChatGPT or Google, not with 'ringkasan' alone", () => {
    expect(
      twoSourceWritingViolations(
        {
          ...report,
          key_findings: [
            {
              title: "Aruna tidak ada di ringkasan",
              explanation: "Dalam semua ringkasan, Aruna tidak disebut.",
              evidence_prompt_ids: gIds,
            },
          ],
        },
        guideFacts(),
      ).join(" "),
    ).toMatch(/Key finding 1 must say which source/);
  });
});
