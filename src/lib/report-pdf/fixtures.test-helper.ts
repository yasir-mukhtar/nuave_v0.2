/**
 * Spec 024 Part 0 "Fixtures" (plan §8.1): synthetic saved reports for the
 * designed PDF. Every name, site, answer and number here is invented; no
 * real order's data is used. A fixture longer than the saved maxima is
 * allowed and expected (the maximum fixture is over every budget).
 *
 * Never imported by product code: tests, the e2e print check and the local
 * print script read it.
 */
import { presentationFixture } from "@/lib/audit/report-presentation.fixture";
import {
  DIRECT_TEN_CONTEXT_VERSION,
  type DirectTenAuditContext,
} from "@/lib/audit/direct-ten-context-v2";
import type { SavedReportData } from "@/lib/audit/customer-evidence-export";
import { words } from "@/lib/audit/two-source-writing";
import { pickMoment } from "@/lib/audit/report-moment";
import {
  TWO_SOURCE_REPORT_VERSION,
  googleCoverageFinding,
  type ReportSubject,
  type TwoSourceQuestion,
  type TwoSourceReport,
} from "@/lib/audit/two-source-report";
import {
  TWO_SOURCE_WRITING_VERSION,
  TWO_SOURCE_WRITING_VERSION_V1,
  TWO_SOURCE_WRITING_VERSION_V2,
  type AuditObservation,
  type AuditReport,
} from "@/lib/audit/types";

/** Spec 027 B-04: `n` words in `count` paragraphs as even as words allow,
 * separated by a blank line. */
export function paragraphsOfWords(n: number, count = 1, seed = 0): string {
  if (count <= 1) return textOfWords(n, seed);
  const base = Math.floor(n / count);
  return Array.from({ length: count }, (_, i) =>
    textOfWords(base + (i < n % count ? 1 : 0), seed + i),
  ).join("\n\n");
}

const FILLER = [
  "Jawaban contoh ini dibuat untuk menguji tata letak laporan",
  "setiap kalimat berisi kata biasa tanpa data nyata",
  "panjang teks diatur oleh pengujian dan bukan oleh pesanan",
  "halaman harus memuat semua kata tanpa memotongnya",
  "angka di sini tidak berasal dari bisnis mana pun",
];

/** Exactly `n` words (by the writer's `words()`), in sentences of about
 * nine words, each ending with a full stop. */
export function textOfWords(n: number, seed = 0): string {
  const out: string[] = [];
  let sentence: string[] = [];
  let count = 0;
  let i = seed;
  while (count < n) {
    const pool = FILLER[i % FILLER.length]!.split(" ");
    for (const word of pool) {
      if (count >= n) break;
      sentence.push(word);
      count += 1;
    }
    i += 1;
    out.push(sentence.join(" ").replace(/^./, (c) => c.toUpperCase()) + ".");
    sentence = [];
  }
  const text = out.join(" ");
  if (words(text) !== n) throw new Error(`textOfWords(${n}) is ${words(text)}`);
  return text;
}

export type FixtureOptions = {
  name?: string;
  aliases?: string[];
  subject?: ReportSubject;
  place?: string;
  /** Ordinals (1 to 10) per state. */
  chatgptNamed?: number[];
  chatgptRecommended?: number[];
  chatgptCited?: number[];
  /** Spec 027 A-05: a cited listing of the business, not named. */
  chatgptListed?: number[];
  chatgptFailed?: number[];
  googleNamed?: number[];
  googleCited?: number[];
  googleNotShown?: number[];
  googleFailed?: number[];
  searchData?: boolean;
  /** Words of every ChatGPT and Google answer. */
  chatgptWords?: number;
  googleWords?: number;
  /** ChatGPT sources cited by question 1's answer. */
  sources?: number;
  /** Question 2's ChatGPT answer holds a markdown table. */
  table?: boolean;
  /** Rows of that table (2 by default); enough rows split it across pages. */
  tableRows?: number;
  /** Other businesses named in the answers. */
  otherBusinesses?: number;
  /** Other businesses with names of about 80 characters (the moment
   * page's and Pesaing's longest case). */
  longOtherNames?: boolean;
  /** Question 3's answers name no business at all. */
  answerWithoutBusiness?: boolean;
  findings?: number;
  recommendations?: number;
  findingWords?: number;
  /** Spec 027 B-04: each finding's words in this many paragraphs. */
  findingParagraphs?: number;
  /** Spec 027 B-04: finding 1's explanation, as given. */
  firstFinding?: string;
  /** Spec 027 Part B: the block is written under Part B (v3). */
  partB?: boolean;
  findingTitleWords?: number;
  recommendationWords?: number;
  recommendationTitleWords?: number;
  conclusionWords?: number;
  planWords?: number;
  /** Part 2: the writer's verdict, reasons, takeaways, topic names, the
   * first plan step and finding 1's headline number (B-05). */
  verdict?: string;
  reasonWords?: number;
  takeaways?: number;
  takeawayTitleWords?: number;
  takeawayWords?: number;
  topicWords?: number;
  firstPlanWords?: number;
  headline?: boolean;
  /** False: a report written before Spec 021 Part B (no writer block). */
  writing?: boolean;
  synthetic?: boolean;
  checkedTo?: string;
  /** Spec 025 Part A: the v2 block's writer fields (the moment's caption
   * on the answer A-02 picks, a decision on each plan step, both intros)
   * and a playbook item per recommendation. Word counts default to the
   * prototype's measures; set them to 1.5 times the budgets for AC-A14. */
  phase0?:
    | boolean
    | {
        captionWords?: number;
        decisionWords?: number;
        introWords?: number;
        /** Per recommendation; undefined leaves one without an item. */
        items?: (number | undefined)[];
      };
};

const has = (list: number[] | undefined, ordinal: number) =>
  Boolean(list?.includes(ordinal));

function businessNames(n: number, long = false): string[] {
  return Array.from({ length: n }, (_, i) =>
    long
      ? `Klinik Kecantikan dan Perawatan Kulit Contoh ${String.fromCharCode(65 + i)} Cabang Kebayoran Baru Jakarta`
      : `Klinik Contoh ${String.fromCharCode(65 + i)}`,
  );
}

function answerText(
  words: number,
  seed: number,
  names: readonly string[],
  table: boolean,
  tableRows = 2,
): string {
  const lead = names.length
    ? `Beberapa pilihan yang sering disebut: ${names.join(", ")}.`
    : "";
  const tableText = table
    ? [
        "",
        "| Klinik | Perawatan | Kisaran |",
        "| --- | --- | --- |",
        ...(tableRows === 2
          ? [
              "| Klinik Contoh A | Perawatan satu | Rp1 juta |",
              "| Klinik Contoh B | Perawatan dua | Rp2 juta |",
            ]
          : Array.from(
              { length: tableRows },
              (_, r) =>
                `| Klinik Contoh ${r + 1} | Perawatan ${r + 1} | Rp${r + 1} juta |`,
            )),
        "",
      ].join("\n")
    : "";
  const body = textOfWords(
    Math.max(1, words - (lead ? lead.split(" ").length : 0)),
    seed,
  );
  return [lead, tableText, body].filter(Boolean).join("\n\n");
}

/** One synthetic saved report (the data `/api/report` returns). */
export function reportFixture(options: FixtureOptions = {}): SavedReportData {
  const name = options.name ?? "Klinik Fiksi Sehat";
  const subject = options.subject ?? "klinik";
  const place = options.place ?? "Jakarta";
  const searchData = options.searchData ?? true;
  const base = presentationFixture();
  const others = businessNames(
    options.otherBusinesses ?? 3,
    options.longOtherNames,
  );
  const checkedTo = options.checkedTo ?? "2026-11-06T09:16:00.000Z";

  const observations: AuditObservation[] = base.observations.map((o, i) => {
    const ordinal = i + 1;
    const failed = has(options.chatgptFailed, ordinal);
    const named =
      has(options.chatgptNamed, ordinal) ||
      has(options.chatgptRecommended, ordinal);
    // Up to three others in every answer; with more, a few more by turns,
    // so Pesaing has five counted rows and a rarer line.
    const mentioned = [
      ...(named ? [name] : []),
      ...(options.answerWithoutBusiness && ordinal === 3
        ? []
        : others.filter((_, j) => j < 3 || (j + ordinal) % 3 === 0)),
    ];
    return {
      ...o,
      question: `Pertanyaan contoh ${ordinal} tentang perawatan kulit di ${place}?`,
      raw_answer: failed
        ? ""
        : answerText(
            options.chatgptWords ?? 120,
            ordinal,
            mentioned,
            Boolean(options.table) && ordinal === 2,
            options.tableRows,
          ),
      sources: failed
        ? []
        : Array.from(
            { length: ordinal === 1 ? (options.sources ?? 3) : 2 },
            (_, s) => ({
              title: `Sumber contoh ${s + 1}`,
              url: `https://sumber-${s + 1}.example/artikel-${ordinal}`,
            }),
          ),
      run_status: failed ? ("failed" as const) : ("completed" as const),
      failure_reason: failed ? "Pemeriksaan contoh gagal." : "",
      observed_at: checkedTo,
    };
  });

  const questions: TwoSourceQuestion[] = observations.map((o, i) => {
    const ordinal = i + 1;
    const cFailed = has(options.chatgptFailed, ordinal);
    const gFailed = has(options.googleFailed, ordinal);
    const gNotShown = has(options.googleNotShown, ordinal);
    const volume = searchData ? 1000 + ordinal * 100 : null;
    return {
      prompt_id: o.prompt_id,
      ordinal,
      question: o.question,
      label: searchData ? "dicari_di_google" : "disusun_dari_profil",
      label_text: searchData ? "Dicari di Google" : "Disusun dari profil",
      topic_line: searchData
        ? `Topik: topik ${ordinal} · ±${volume} pencarian/bulan di Google, seluruh Indonesia (data Oktober 2026)`
        : "Tidak ada data jumlah pencarian",
      topic: `topik contoh ${ordinal}`,
      volume,
      data_month: searchData ? "2026-10" : null,
      chatgpt: cFailed
        ? { outcome: "failed", named: null, recommended: null }
        : {
            outcome: "answered",
            named:
              has(options.chatgptNamed, ordinal) ||
              has(options.chatgptRecommended, ordinal)
                ? "named"
                : has(options.chatgptCited, ordinal)
                  ? "source_only"
                  : has(options.chatgptListed, ordinal)
                    ? "source_listed"
                    : "absent",
            recommended: has(options.chatgptRecommended, ordinal),
          },
      google: gFailed
        ? {
            outcome: "failed",
            text: "",
            references: [],
            named: null,
            observed_at: null,
          }
        : gNotShown
          ? {
              outcome: "not_shown",
              text: "",
              references: [],
              named: null,
              observed_at: checkedTo,
            }
          : {
              outcome: "summary",
              text: answerText(
                options.googleWords ?? 80,
                ordinal + 3,
                [
                  ...(has(options.googleNamed, ordinal) ? [name] : []),
                  ...(others.length > 3 ? [others[ordinal % 5]!] : []),
                ],
                false,
              ),
              references: [
                {
                  url: `https://ulasan-${ordinal}.example/`,
                  title: `Ulasan contoh ${ordinal}`,
                },
              ],
              named: has(options.googleNamed, ordinal)
                ? "named"
                : has(options.googleCited, ordinal)
                  ? "source_only"
                  : "absent",
              observed_at: checkedTo,
            },
    };
  });

  const answered = questions.filter((q) => q.chatgpt.outcome === "answered");
  const completedGoogle = questions.filter(
    (q) => q.google.outcome !== "failed",
  );
  const summaries = questions.filter((q) => q.google.outcome === "summary");
  const counts: TwoSourceReport["counts"] = {
    chatgpt: {
      completed: answered.length,
      named: answered.filter((q) => q.chatgpt.named === "named").length,
      recommended: answered.filter((q) => q.chatgpt.recommended).length,
      failed: 10 - answered.length,
    },
    google: {
      completed: completedGoogle.length,
      summaries: summaries.length,
      named: summaries.filter((q) => q.google.named === "named").length,
      failed: 10 - completedGoogle.length,
    },
    failed: 10 - answered.length + (10 - completedGoogle.length),
  };

  const two: TwoSourceReport = {
    version: TWO_SOURCE_REPORT_VERSION,
    subject,
    order_number: "NV-FIKSI1",
    places: {
      google: { code: 1, name: place },
      chatgpt: { code: 2, name: "Indonesia" },
    },
    checked_from: "2026-11-06T08:02:00.000Z",
    checked_to: checkedTo,
    search_data_available: searchData,
    questions,
    counts,
    // Spec 027 B-07: a report written under Part B has no code finding.
    google_finding: options.partB
      ? null
      : googleCoverageFinding(summaries.length, completedGoogle.length),
    topics_missing: questions
      .filter((q) => q.chatgpt.named !== "named" && q.google.named !== "named")
      .slice(0, 5)
      .map((q) => ({
        prompt_id: q.prompt_id,
        ordinal: q.ordinal,
        topic: options.topicWords
          ? textOfWords(options.topicWords, q.ordinal).replace(/\.$/, "")
          : `Topik contoh ${q.ordinal}`,
        volume: q.volume,
        data_month: q.data_month,
        domains: ["sumber-1.example"],
      })),
    other_businesses: {
      chatgpt:
        options.answerWithoutBusiness && others.length === 0 ? [] : others,
      google: [],
    },
  };

  const ids = observations.map((o) => o.prompt_id);
  const nFindings = options.findings ?? 4;
  const nRecs = options.recommendations ?? 4;
  const writing = options.writing ?? true;
  const report: AuditReport = {
    ...base.report,
    // A failed ChatGPT check keeps an honest failed detail (Spec 018 R-20),
    // as buildReportPresentation requires.
    details: base.report.details.map((detail, i) =>
      has(options.chatgptFailed, i + 1)
        ? {
            ...detail,
            run: "failed" as const,
            appearance: "absent" as const,
            recommendation: "not_assessed" as const,
            answer_excerpt: "",
            source_urls: [],
          }
        : detail,
    ),
    conclusion: textOfWords(options.conclusionWords ?? 50, 2),
    key_findings: Array.from({ length: nFindings }, (_, i) => ({
      title: textOfWords(options.findingTitleWords ?? 9, i).replace(/\.$/, ""),
      explanation:
        i === 0 && options.firstFinding
          ? options.firstFinding
          : paragraphsOfWords(
              options.findingWords ?? 55,
              options.findingParagraphs ?? 1,
              i + 1,
            ),
      evidence_prompt_ids: ids.slice(i % 8, (i % 8) + 2),
      // B-05: finding 1 keeps a code-confirmed headline; the others have
      // none (dropped or never written).
      ...(options.headline && i === 0
        ? {
            headline: {
              number: "0 dari 2",
              caption:
                "pertanyaan yang dikutip temuan ini menyebut klinik di ChatGPT",
              basis: "chatgpt_named" as const,
            },
          }
        : {}),
    })),
    priorities: Array.from({ length: nRecs }, (_, i) => ({
      order: i + 1,
      action: textOfWords(
        options.recommendationTitleWords ?? 10,
        i + 2,
      ).replace(/\.$/, ""),
      why: textOfWords(options.recommendationWords ?? 50, i + 3),
      evidence_prompt_ids: ids.slice(0, 2),
    })),
    two_source: two,
    ...(writing
      ? {
          two_source_writing: {
            version: options.partB
              ? TWO_SOURCE_WRITING_VERSION
              : options.phase0
                ? TWO_SOURCE_WRITING_VERSION_V2
                : TWO_SOURCE_WRITING_VERSION_V1,
            verdict:
              options.verdict ??
              "Ringkasan contoh untuk menguji halaman laporan.",
            competitor_reasons: others.slice(0, 5).map((business) => ({
              name: business,
              reason: textOfWords(options.reasonWords ?? 15, 1),
            })),
            takeaways: Array.from(
              { length: options.takeaways ?? 2 },
              (_, i) => ({
                title: options.takeawayTitleWords
                  ? textOfWords(options.takeawayTitleWords, i).replace(
                      /\.$/,
                      "",
                    )
                  : `Catatan contoh ${["satu", "dua", "tiga"][i]}`,
                text: textOfWords(options.takeawayWords ?? 20, i + 1),
              }),
            ),
            plan: [
              {
                weeks: "Minggu 1–2",
                title: "Rapikan fakta dasar",
                text: textOfWords(
                  options.firstPlanWords ?? options.planWords ?? 22,
                  1,
                ),
              },
              {
                weeks: "Minggu 3–6",
                title: "Tampilkan keahlian",
                text: textOfWords(options.planWords ?? 22, 2),
              },
              {
                weeks: "Minggu 5–8",
                title: "Jaga arus ulasan",
                text: textOfWords(options.planWords ?? 22, 3),
              },
            ],
            topic_names: [],
            google_readings: [],
          },
        }
      : {}),
  } as AuditReport;
  if (!writing) delete (report as Partial<AuditReport>).two_source_writing;
  if (writing && options.phase0) addPhase0(report, observations, name, options);

  const context = {
    version: DIRECT_TEN_CONTEXT_VERSION,
    identity: {
      name,
      source: "https://klinik-fiksi.example/",
      sourceOrigin: "owner",
      aliases: options.aliases ?? [],
      origin: "owner",
    },
    focus: { value: { kind: "brand" }, origin: "owner" },
    category: {
      value: subject === "klinik" ? "klinik kecantikan" : "kedai kopi",
      origin: "website",
    },
    offerings: { value: ["perawatan contoh"], origin: "website" },
    serviceChannels: { value: ["on_premise"], origin: "website" },
    market: { value: { reach: "seluruh", areas: [] }, origin: "owner" },
    comparators: { value: { mode: "unknown" }, origin: "nuave" },
  } as DirectTenAuditContext;

  return {
    report,
    context,
    prompts: [],
    originals: [],
    observations,
    synthetic: options.synthetic ?? false,
  };
}

/** Spec 025 Part A's saved fields on a fixture (see `phase0`). */
function addPhase0(
  report: AuditReport,
  observations: AuditObservation[],
  name: string,
  options: FixtureOptions,
) {
  const phase0 = typeof options.phase0 === "object" ? options.phase0 : {};
  const two = report.two_source!;
  const moment = pickMoment({
    two,
    observations,
    ownNames: two.match_names ?? [name, ...(options.aliases ?? [])],
  });
  const writing = report.two_source_writing!;
  const sentence = (n: number, seed: number) =>
    textOfWords(n, seed).replace(/\.$/, "") + ".";
  report.two_source_writing = {
    ...writing,
    plan: writing.plan.map((step, i) => ({
      ...step,
      decision: sentence(phase0.decisionWords ?? 9, i + 4).replace(/\.$/, ""),
    })),
    ...(moment
      ? {
          moment: {
            prompt_id: moment.prompt_id,
            source: moment.source,
            caption: sentence(phase0.captionWords ?? 19, 7),
          },
        }
      : {}),
    intros: {
      competitors: sentence(phase0.introWords ?? 23, 8),
      topics: sentence(phase0.introWords ?? 15, 9),
    },
  };
  report.priorities = report.priorities.map((priority, i) => {
    const item = phase0.items ? phase0.items[i] : (i % 9) + 1;
    return item === undefined ? priority : { ...priority, playbook_item: item };
  });
}

const all = Array.from({ length: 10 }, (_, i) => i + 1);

/** The typical fixture's states. */
const TYPICAL: FixtureOptions = {
  chatgptNamed: [1, 4, 7],
  chatgptRecommended: [8],
  chatgptCited: [6],
  googleNamed: [4],
  googleCited: [3, 9],
  googleNotShown: [5, 7, 8],
};

/** The longest realistic business name the fixtures use. */
const LONG_NAME =
  "Klinik Kecantikan dan Perawatan Kulit Fiksi Sehat Sejahtera Cabang Kebayoran Baru";

/** Spec 026 C-03: an invented correction explanation at its limits, 40
 * words and 279 of the 280 characters. */
export const CORRECTION_EXPLANATION_AT_LIMIT =
  "Versi pertama menghitung klinik Anda disebut di satu jawaban ChatGPT, padahal nama yang cocok adalah bagian dari nama klinik lain. Hitungan kini nol dari sepuluh, dan temuan, kesimpulan, serta rekomendasi yang bergantung pada hitungan itu sudah diperbarui dari jawaban tersimpan.";

/** Spec 027 B-05: an invented verdict of three sentences at 287 of its
 * 290 characters, in long words (about nine characters a word), the
 * hardest text measured for Ringkasan. */
export const PART_B_VERDICT_AT_LIMIT =
  "Penyebutan Klinik Kecantikan Fiksi Sehat tidak konsisten, direkomendasikan ChatGPT untuk pertanyaan umum dan ditinggalkan untuk pertanyaan perawatan. Ringkasan Google mengutamakan klinik pesaing. Polanya, klinik Anda terlihat pada pertanyaan umum, tetapi tidak pada pertanyaan perawatan.";

/** Spec 027 B-04: an invented finding of four paragraphs and exactly 130
 * words, its limit, in ordinary report Indonesian (about seven characters
 * a word) with a long business name. */
export const PART_B_FINDING_AT_LIMIT = [
  "ChatGPT menyebut Klinik Kecantikan dan Perawatan Kulit Contoh A di keempat jawaban tentang perawatan bekas jerawat, sedangkan klinik Anda tidak disebut di satu pun dari keempat jawaban itu. Google AI Overview tampil untuk dua dari empat pertanyaan yang sama dan juga tidak menyebut klinik Anda.",
  "Artinya, calon pasien yang menanyakan perawatan bekas jerawat kepada ChatGPT atau Google tidak melihat nama klinik Anda di jawaban itu. Kemungkinan besar halaman yang dikutip kedua sumber memuat kisaran harga dan nama dokter, sedangkan halaman perawatan klinik Anda belum mencantumkan keduanya.",
  "Halaman perawatan bekas jerawat klinik Anda sudah tersedia dan menjelaskan jenis tindakannya dengan jelas, tetapi belum menyebut kisaran biaya, lama perawatan, dan dokter yang menangani.",
  "Rekomendasi pertama membahas cara melengkapi halaman itu dengan data klinik yang berlaku, lalu menguji lagi dengan pertanyaan yang sama.",
].join("\n\n");

/** Part 0 and Part 1's fixtures (plan §8.1 and Part 0 "Fixtures"). */
export const FIXTURES = {
  /** An ordinary delivered report (stands in for NV-3WDSAY and NV-8XAPUF,
   * whose real data is not used). */
  typical: () => reportFixture(TYPICAL),
  /** The clinic is named in no answer. */
  named_nowhere: () => reportFixture({}),
  /** The clinic is named in all twenty answers. */
  named_everywhere: () =>
    reportFixture({
      chatgptNamed: all,
      chatgptRecommended: [1, 2],
      googleNamed: all,
    }),
  /** Three AI Overviews not shown. */
  three_no_overview: () =>
    reportFixture({ chatgptNamed: [2], googleNotShown: [3, 5, 9] }),
  /** A failed check on each source. */
  failed_each_source: () =>
    reportFixture({ chatgptNamed: [1], chatgptFailed: [7], googleFailed: [2] }),
  /** No search volume: questions written from the business facts. */
  no_search_volume: () =>
    reportFixture({ searchData: false, chatgptNamed: [3] }),
  /** The longest answers: about 700 words (ChatGPT) and 450 (Google). */
  longest_answer: () => reportFixture({ chatgptWords: 700, googleWords: 450 }),
  /** An answer with a table. */
  answer_with_table: () => reportFixture({ table: true }),
  /** AC-L2: a table long enough to split across pages, its head repeated. */
  long_table: () => reportFixture({ table: true, tableRows: 70 }),
  /** Ten other businesses named. */
  ten_other_businesses: () =>
    reportFixture({ otherBusinesses: 10, chatgptNamed: [1] }),
  /** A long business name. */
  long_business_name: () =>
    reportFixture({
      name: "Klinik Kecantikan dan Perawatan Kulit Fiksi Sehat Sejahtera Cabang Kebayoran Baru",
    }),
  /** Spec 026 C-03: a typical report with the longest realistic name, as a
   * correction's latest version, so the cover carries the correction line
   * at its limits (a 40-word explanation). */
  corrected: (): SavedReportData => ({
    ...reportFixture({ ...TYPICAL, name: LONG_NAME }),
    correction: {
      version: 2,
      correctedAt: "2026-11-08T09:30:00.000Z",
      explanation: CORRECTION_EXPLANATION_AT_LIMIT,
    },
  }),
  /** An answer naming no business. */
  answer_without_business: () => reportFixture({ answerWithoutBusiness: true }),
  /** Written before Spec 021 Part B: no writer block, so no plan. */
  before_part_b: () => reportFixture({ writing: false }),
  /** The longest texts saved on Nuave's orders (spike README): finding 64
   * words, recommendation 60, conclusion 58, plan step 23. */
  longest_texts: () =>
    reportFixture({
      findingWords: 64,
      recommendationWords: 60,
      conclusionWords: 58,
      planWords: 23,
    }),
  /** Ten findings and ten recommendations. */
  ten_and_ten: () =>
    reportFixture({ findings: 10, recommendations: 10, googleNotShown: [2] }),
  /** An answer citing 44 sources (saved maximum: 44). */
  sources_44: () => reportFixture({ sources: 44 }),
  /** A business that is not a clinic ("Bisnis Anda", AC-20). */
  non_clinic: () =>
    reportFixture({
      name: "Kedai Kopi Fiksi",
      subject: "bisnis",
      place: "Bandung",
    }),
  /** Every texts at its budget exactly (one page each). */
  at_budget: () =>
    reportFixture({
      findingWords: 80,
      findingTitleWords: 12,
      recommendationWords: 100,
      recommendationTitleWords: 14,
      conclusionWords: 70,
      planWords: 35,
    }),
  /** AC-S4: finding 1 keeps its headline number; the others have none. */
  headline_kept: () => reportFixture({ headline: true, chatgptNamed: [3, 4] }),
  /** AC-S6: Pesaing at its budget (five 20-word reasons, three takeaways
   * at 10 + 30 words, ten other businesses) with a long business name. */
  pesaing_at_budget: () =>
    reportFixture({
      name: "Klinik Kecantikan dan Perawatan Kulit Fiksi Sehat Sejahtera Cabang Kebayoran Baru",
      otherBusinesses: 10,
      chatgptNamed: [1, 2],
      reasonWords: 20,
      takeaways: 3,
      takeawayTitleWords: 10,
      takeawayWords: 30,
    }),
  /** AC-S6, Q-3 (a): Pesaing at 1.5 times its budget. */
  pesaing_over_budget: () =>
    reportFixture({
      otherBusinesses: 10,
      chatgptNamed: [1, 2],
      reasonWords: 30,
      takeaways: 3,
      takeawayTitleWords: 15,
      takeawayWords: 45,
    }),
  /** AC-S6b: Ringkasan (a 220-character verdict, a 53-word first plan
   * step) and Celah topik (five 9-word topic names) at 1.5 times. */
  summary_topics_over_budget: () =>
    reportFixture({
      verdict:
        "Ringkasan contoh ini sengaja dibuat panjang untuk menguji halaman laporan pada batas tertinggi yang diizinkan penulis. Kalimat kedua menambah kata sampai batas dua ratus dua puluh karakter terpenuhi pada hari yang sama.",
      firstPlanWords: 53,
      topicWords: 9,
    }),
  /** AC-S8: ten recommendations with titles at 1.5 times their budget. */
  plan_over_budget: () =>
    reportFixture({ recommendations: 10, recommendationTitleWords: 21 }),
  /** Spec 025 Part A (AC-T1): a typical report written with Part A, its
   * writer fields at the prototype's measures and an item on every
   * recommendation. */
  phase0: () => reportFixture({ ...TYPICAL, phase0: true }),
  /** AC-A14: Part A's writer fields at their budgets (caption 25, decision
   * 10, intros 25 words) beside every Part 2 text at its budget and ten
   * recommendations with tags, a long name and ten other businesses. */
  phase0_at_budget: () =>
    reportFixture({
      ...TYPICAL,
      name: "Klinik Kecantikan dan Perawatan Kulit Fiksi Sehat Sejahtera Cabang Kebayoran Baru",
      recommendations: 10,
      findingWords: 80,
      findingTitleWords: 12,
      recommendationWords: 100,
      recommendationTitleWords: 14,
      conclusionWords: 70,
      planWords: 35,
      otherBusinesses: 10,
      reasonWords: 20,
      takeaways: 3,
      takeawayTitleWords: 10,
      takeawayWords: 30,
      phase0: { captionWords: 25, decisionWords: 10, introWords: 25 },
    }),
  /** AC-A14, Spec 024 Q-3: Part A's writer fields at 1.5 times their
   * budgets (caption 38, decision 15, intros 38 words), the rest as in
   * `phase0_at_budget`. */
  phase0_over_budget: () =>
    reportFixture({
      ...TYPICAL,
      name: "Klinik Kecantikan dan Perawatan Kulit Fiksi Sehat Sejahtera Cabang Kebayoran Baru",
      recommendations: 10,
      findingWords: 80,
      findingTitleWords: 12,
      recommendationWords: 100,
      recommendationTitleWords: 14,
      conclusionWords: 70,
      planWords: 35,
      otherBusinesses: 10,
      reasonWords: 20,
      takeaways: 3,
      takeawayTitleWords: 10,
      takeawayWords: 30,
      topicWords: 9,
      longOtherNames: true,
      phase0: { captionWords: 38, decisionWords: 15, introWords: 38 },
    }),
  /** The moment page's longest named case: the business named in every
   * answer (so the page quotes its sentence, cut at 40 words), five long
   * other names past the first, and a 38-word caption. */
  phase0_named_long: () =>
    reportFixture({
      chatgptNamed: all,
      googleNamed: all,
      otherBusinesses: 10,
      longOtherNames: true,
      phase0: { captionWords: 38, decisionWords: 15, introWords: 38 },
    }),
  /** A business that is not a clinic, written with Part A ("Bisnis Anda"). */
  phase0_non_clinic: () =>
    reportFixture({
      name: "Kedai Kopi Fiksi",
      subject: "bisnis",
      place: "Bandung",
      ...TYPICAL,
      phase0: true,
    }),
  /** Spec 027 Part B (AC-B2): a report written under Part B with every
   * finding at its limit (130 words in four paragraphs and a 12-word title;
   * finding 1 the realistic text with its headline beside it, the narrowest
   * text column) and the verdict at 287 of 290 characters, beside Part A's
   * fields and the other texts at their budgets. */
  part_b_at_limit: () =>
    reportFixture({
      ...TYPICAL,
      name: LONG_NAME,
      partB: true,
      // A listed answer (Spec 027 A-05): its legend entry shows; Q-2's
      // "Masuk daftar sumber" guide line is not printed (it overflows).
      chatgptListed: [2],
      findings: 5,
      findingWords: 130,
      findingParagraphs: 4,
      findingTitleWords: 12,
      firstFinding: PART_B_FINDING_AT_LIMIT,
      headline: true,
      verdict: PART_B_VERDICT_AT_LIMIT,
      recommendationWords: 100,
      recommendationTitleWords: 14,
      conclusionWords: 70,
      planWords: 35,
      phase0: { captionWords: 25, decisionWords: 10, introWords: 25 },
    }),
  /** The maximum: ten findings and ten recommendations, every text at 1.5
   * to 3 times its budget, the longest answers, 44 sources, ten other
   * businesses, a long name, failed checks and AI Overviews not shown. */
  maximum: () =>
    reportFixture({
      name: "Klinik Kecantikan dan Perawatan Kulit Fiksi Sehat Sejahtera Cabang Kebayoran Baru",
      findings: 10,
      recommendations: 10,
      findingWords: 240,
      findingTitleWords: 18,
      recommendationWords: 300,
      recommendationTitleWords: 21,
      conclusionWords: 210,
      planWords: 105,
      chatgptWords: 1200,
      googleWords: 450,
      sources: 44,
      table: true,
      otherBusinesses: 10,
      reasonWords: 30,
      takeaways: 3,
      takeawayTitleWords: 15,
      takeawayWords: 45,
      topicWords: 9,
      firstPlanWords: 53,
      headline: true,
      chatgptNamed: [1, 2, 3],
      chatgptRecommended: [4],
      chatgptCited: [5],
      chatgptFailed: [10],
      googleNamed: [1],
      googleCited: [2],
      googleNotShown: [3, 6, 7],
      googleFailed: [9],
      // Spec 025 Part A's writer fields at 1.5 times their budgets.
      phase0: { captionWords: 38, decisionWords: 15, introWords: 38 },
    }),
} as const;

export type FixtureName = keyof typeof FIXTURES;

/** A report saved before Spec 018 (no `two_source`): keeps today's print. */
export function beforeSpec018Fixture(): SavedReportData {
  const base = presentationFixture();
  return {
    report: base.report,
    context: base.brief as unknown as DirectTenAuditContext,
    prompts: [],
    originals: [],
    observations: base.observations,
    synthetic: false,
  };
}
