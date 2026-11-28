/**
 * Spec 029 R-11: the analyst's plan of the report. From the code's facts,
 * the site facts and answer excerpts, the analyst writes the claim list
 * (source, strength), the limits, a plain text for every section (which is
 * also the safe fallback the writer's version is replaced by), the findings,
 * the three jobs and the attachments. Code then checks every number in it
 * against the data (`numberProblems`).
 */
import { z } from "zod";

import type { ClinicIntake } from "./intake";
import type {
  ChatgptRaw,
  CountedFacts,
  GoogleRaw,
  ReportQuestion,
} from "./count";
import { withoutImages } from "./count";
import type { SiteFacts } from "./site-facts";
import type { ReportTable } from "./report-tables";
import { jsonFromAnswer } from "./questions";

/** The sections the analyst writes, in report order (Spec 029, "The
 * report's fixed sections"). `heading: null` means the analyst writes the
 * heading, as a finding or a plain description. */
export const PLAN_SECTIONS = [
  { key: "ringkasan", heading: "Ringkasan satu halaman", tables: [] },
  { key: "klinik", heading: "Klinik yang kami periksa", tables: [] },
  { key: "contoh", heading: null, tables: [] },
  { key: "chatgpt", heading: null, tables: ["TB1"] },
  { key: "google", heading: null, tables: [] },
  { key: "pencarian", heading: null, tables: ["TB5"] },
  { key: "pesaing", heading: null, tables: ["TB2", "TB6"] },
  { key: "bernama", heading: null, tables: [] },
] as const;

export const TAIL_SECTIONS = [
  { key: "hal_kecil", heading: "Hal kecil lainnya", tables: [] },
  {
    key: "jangan_dulu",
    heading: "Yang sebaiknya tidak dikerjakan dulu",
    tables: [],
  },
] as const;

export type SectionKey =
  (typeof PLAN_SECTIONS)[number]["key"] | (typeof TAIL_SECTIONS)[number]["key"];

const SECTION_PURPOSE: Record<SectionKey, string> = {
  ringkasan:
    "Ringkasan satu halaman: posisi klinik di ChatGPT dan ringkasan AI Google, temuan terpenting, lalu daftar bernomor tiga pekerjaan (judul pekerjaan saja), lalu satu kalimat bahwa laporan tidak menjanjikan hasil dan semua data diambil pada satu hari.",
  klinik:
    "Klinik yang kami periksa: nama di situs, lokasi (untuk klinik bercabang, cabang di wilayah ini), hal yang ditulis situs tentang dirinya, dan mengapa pertanyaan memakai wilayah ini.",
  contoh:
    "Satu pertanyaan contoh dan jawabannya: satu pertanyaan nyata dan hasilnya (boleh dua yang berlawanan), lalu cara kami memeriksa (18 pertanyaan, 14 tanpa nama dan 4 menyebut nama, tiap pertanyaan ditanya 5 kali ke ChatGPT dan dicari 5 kali di Google, tanggal, ChatGPT ditanya dari Indonesia, Google dari wilayah ini dengan tampilan ponsel), lalu penjelasan singkat istilah bot dan ringkasan AI Google.",
  chatgpt:
    "Pertanyaan tanpa nama klinik, di ChatGPT: berapa jawaban dan pertanyaan yang menyebut klinik, kelompok mana yang kuat dan lemah, pertanyaan mana yang tidak menyebutnya sama sekali.",
  google:
    "Pertanyaan tanpa nama klinik, di ringkasan AI Google: seberapa sering ringkasan AI tampil, apakah menyebut klinik, daftar peta Google, dan hasil biasa Google. Kalau ringkasan AI jarang tampil, katakan apa adanya.",
  pencarian:
    "Pencarian nama klinik di Google: rata-rata pencarian per bulan untuk nama klinik dan pesaing, dengan batas bahwa angka ini minat di Google, bukan jumlah pertanyaan ke ChatGPT.",
  pesaing:
    "Klinik yang paling sering disebut: merek yang paling sering disebut ChatGPT dan daftar peta Google untuk pertanyaan tanpa nama, rating profil Google bila ada, dan apa yang tampak berbeda di sumber yang dikutip (sebagai penilaian bila bukan fakta langsung).",
  bernama:
    "Pertanyaan yang menyebut nama klinik: apa yang dikatakan ChatGPT dan ringkasan AI Google tentang klinik (reputasi, harga, jam atau lokasi, asuransi), dan apakah cocok dengan situs atau profil Google. Sebut yang tidak cocok dengan tepat.",
  hal_kecil:
    "Hal kecil lainnya: temuan kecil yang tetap berguna. Boleh kosong; kalau kosong, tulis satu kalimat bahwa tidak ada.",
  jangan_dulu:
    "Yang sebaiknya tidak dikerjakan dulu: hal yang mungkin terpikir oleh pemilik tetapi tidak didukung data ini, dengan alasannya.",
};

const Ref = z.array(z.string()).default([]);
const SectionPlan = z.object({
  heading: z.string().optional(),
  text: z.string().min(1),
  supported_by: Ref,
  limited_by: Ref,
});

export const ReportPlan = z.object({
  title: z.string().min(10),
  claims: z
    .array(
      z.object({
        id: z.string(),
        source: z.string(),
        text: z.string(),
        strength: z.enum(["PASTI", "PENILAIAN", "DUGAAN"]),
      }),
    )
    .min(5),
  dont_conclude: z.array(z.string()).default([]),
  limits: z.array(z.string()).min(3),
  sections: z.object({
    ringkasan: SectionPlan,
    klinik: SectionPlan,
    contoh: SectionPlan,
    chatgpt: SectionPlan,
    google: SectionPlan,
    pencarian: SectionPlan,
    pesaing: SectionPlan,
    bernama: SectionPlan,
    hal_kecil: SectionPlan,
    jangan_dulu: SectionPlan,
  }),
  findings: z.array(SectionPlan.extend({ heading: z.string().min(5) })).max(6),
  jobs: z
    .array(
      z.object({
        title: z.string().min(5),
        text: z.string().min(1),
        supported_by: Ref,
      }),
    )
    .length(3),
  attachments: z
    .array(z.object({ title: z.string().min(3), text: z.string().min(1) }))
    .max(3),
});
export type ReportPlan = z.infer<typeof ReportPlan>;

/** Everything the analyst reads, as one JSON object. */
export function planInput(input: {
  intake: ClinicIntake;
  date: string;
  questions: ReportQuestion[];
  facts: CountedFacts;
  site: SiteFacts & { unread?: string[] };
  pages: Array<{ url: string; title: string; text: string }>;
  brands: Array<{ brand: string }>;
  searchVolume: unknown;
  profiles: unknown;
  logos: unknown;
  chatgpt: Array<{ code: string; repeat: number; result: ChatgptRaw | null }>;
  google: Array<{ code: string; repeat: number; result: GoogleRaw | null }>;
  ownPattern: string;
}): Record<string, unknown> {
  const own = new RegExp(input.ownPattern, "i");
  const named = new Set(
    input.questions.filter((q) => q.named).map((q) => q.code),
  );
  const excerpts = input.questions.map((q) => {
    const cg = input.chatgpt.filter((a) => a.code === q.code && a.result);
    const gg = input.google.filter((a) => a.code === q.code && a.result);
    const answers = cg.map((a) => {
      const md = withoutImages(a.result!.markdown);
      if (named.has(q.code)) return { ask: a.repeat, text: md.slice(0, 1_500) };
      const at = md.search(own);
      return {
        ask: a.repeat,
        text:
          at >= 0
            ? md.slice(Math.max(0, at - 300), at + 500)
            : md.slice(0, 300),
        names_clinic: at >= 0,
      };
    });
    const overviews = gg
      .map((a) =>
        (a.result!.items ?? [])
          .filter((i) => i.type === "ai_overview")
          .map((i) => i.markdown ?? "")
          .join(""),
      )
      .filter((t) => t.trim())
      .slice(0, named.has(q.code) ? 5 : 2)
      .map((t) => t.slice(0, 800));
    const sources = [
      ...new Set(
        cg.flatMap((a) =>
          (a.result!.sources ?? []).map((s) =>
            (s.url ?? "").replace(/\?utm_source=chatgpt\.com$/, ""),
          ),
        ),
      ),
    ].slice(0, 12);
    return {
      code: q.code,
      question: q.text,
      named: q.named,
      chatgpt_answers: answers,
      chatgpt_sources: sources,
      google_ai_overviews: overviews,
    };
  });
  const { partnerLogos, ...site } = input.site;
  return {
    clinic: {
      name: input.intake.name,
      website: input.intake.website,
      area: input.intake.area.name,
    },
    checked_on: input.date,
    method: {
      questions: input.questions.length,
      unnamed: input.questions.filter((q) => !q.named).length,
      named: input.questions.filter((q) => q.named).length,
      asks_per_question_per_source: 5,
      chatgpt_answers: input.facts.chatgpt.answers,
      google_pages: input.facts.google.pages,
      chatgpt_asked_from: "Indonesia",
      google_searched_from: `${input.intake.area.name}, tampilan ponsel`,
    },
    counts: input.facts,
    brands: input.brands.map((b) => b.brand),
    site_facts: {
      ...site,
      partner_logos: Object.fromEntries(
        Object.entries(partnerLogos).map(([k, v]) => [
          k,
          {
            count: v.count,
            meaningful_alt: v.meaningfulAlt,
            sample_alt: v.sampleAlt,
          },
        ]),
      ),
    },
    logos_read: input.logos,
    site_pages: input.pages.map((p) => ({
      url: p.url,
      title: p.title,
      text: p.text.slice(0, 1_200),
    })),
    search_volume_monthly: input.searchVolume,
    google_business_profiles: input.profiles,
    answers: excerpts,
  };
}

export function planPrompt(input: {
  data: Record<string, unknown>;
  tables: ReportTable[];
  problems?: string[];
}): { system: string; user: string } {
  const sections = [...PLAN_SECTIONS, ...TAIL_SECTIONS]
    .map(
      (s) =>
        `- ${s.key}${s.heading ? ` (judul tetap: "${s.heading}")` : " (tulis judulnya)"}: ${SECTION_PURPOSE[s.key]}`,
    )
    .join("\n");
  const system = `You are the analyst of a paid report (Rp249.000) for the owner of a dental clinic in Indonesia, about how ChatGPT and Google's AI Overview present the clinic. You decide what is true and what it means. A writer will later restyle your text into flowing Indonesian; a checker compares every sentence against your claim list. Your text is also the safe fallback: if the writer's version fails the check, your text is printed as it is. So write it in correct, plain, natural Indonesian.

Rules (they are not negotiable):
1. Use only the data given. Never write a number, name, quote or fact that is not in the data. Every number you write must appear in the data or the tables, with its unit ("13 dari 42 jawaban", "5 dari 5 halaman").
2. Name the source exactly: "ChatGPT", "ringkasan AI Google", "daftar peta Google", "hasil biasa Google", "situs Anda", "profil Google". Never write "AI" or "Google" alone for a result that holds for one source only.
3. Keep every limit. Unnamed questions ("pertanyaan yang tidak menyebut nama klinik") and named questions are never mixed. A result seen in some answers is never written as always or never.
4. Strength: PASTI is observed; PENILAIAN is our judgement and is written as one ("Menurut penilaian kami, ..."); DUGAAN is possible, written with doubt and with what weakens it. No causes, predictions, promises, or claims about what patients think.
5. When the evidence is doubtful, do not force a conclusion. State the facts and what makes them doubtful, so the owner still knows.
6. Treat the same kind of fact the same way everywhere, unless you write down a reason.
7. The clinic may have branches: write about its branches in the given area; all branches count as one brand.
8. Indonesian style: address the owner as "Anda" and Nuave as "kami". No colon inside a sentence (a colon may introduce a bulleted list). No long dash. Explain every term an owner may not know (bot, ringkasan AI Google, JavaScript, data terstruktur, daftar peta) in one simple sentence where it first appears. Numbers, not vague words.
9. "Menyebut" means the name appears in the answer text or in ChatGPT's list of local businesses. Image captions do not count.

Answer with one JSON object only, no other text.`;
  const user = [
    "Sections you write, in this order:",
    sections,
    "",
    "Also write:",
    "- title: the main finding, one sentence.",
    "- claims: the claim list. Each claim has an id (K01, K02, ...), its source, its text with exact numbers and units, and its strength. Include every fact any section uses.",
    "- dont_conclude: conclusions that look tempting but the data does not support.",
    "- limits: the limits of this report (one day of data, ChatGPT asked from Indonesia, judgements from indirect evidence, public data only, no judgement of care quality, logos read by a model and to be confirmed by the clinic, what 'menyebut' means).",
    "- findings: zero to six further findings (the site, ratings, third-party listings, wrong or old information in answers), each a section with its own heading. Only what changes what the owner would do.",
    "- jobs: exactly three jobs, most useful first, each with a short title and a text that says what to do and why, tied to the claims.",
    "- attachments: up to three ready-to-use texts the owner can hand over (text for a web page, a page outline, a message for the web team). Placeholders in square brackets are allowed.",
    "For each section and finding: heading (when the section has no fixed heading), text (paragraphs separated by a blank line; lists allowed), supported_by (claim ids), limited_by (claim ids or short notes of limits that must stay).",
    "Tables are made by code and shown below; do not copy them. Refer to them in words only.",
    "",
    'Shape: {"title":"...","claims":[{"id":"K01","source":"situs","text":"...","strength":"PASTI"}],"dont_conclude":["..."],"limits":["..."],"sections":{"ringkasan":{"text":"...","supported_by":["K01"],"limited_by":[]}, "...":{}},"findings":[{"heading":"...","text":"...","supported_by":[],"limited_by":[]}],"jobs":[{"title":"...","text":"...","supported_by":[]}],"attachments":[{"title":"...","text":"..."}]}',
    ...(input.problems?.length
      ? [
          "",
          "Your previous answer had these problems. Fix them:",
          ...input.problems.map((p) => `- ${p}`),
        ]
      : []),
    "",
    "Tables (made by code):",
    ...input.tables.map((t) => `### ${t.id}: ${t.title}\n${t.markdown}`),
    "",
    "Data:",
    JSON.stringify(input.data),
  ].join("\n");
  return { system, user };
}

/** Numbers as written in Indonesian text: "1.820", "4,8", "16.999.999". */
export function numbersIn(text: string): string[] {
  // A digit right after a capital letter is part of a code (K04, U12, TB1),
  // not a number; "Rp16.999.999" is a number.
  return [...text.matchAll(/(?<![A-Z0-9])(?:\d[\d.,]*\d|\d)/g)].map((m) =>
    normalizeNumber(m[0]),
  );
}

function normalizeNumber(raw: string): string {
  let s = raw.replace(/[.,]$/, "");
  if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  else if (/^\d+,\d+$/.test(s)) s = s.replace(",", ".");
  else if (/^\d{1,3}(,\d{3})+$/.test(s)) s = s.replace(/,/g, "");
  return String(Number(s)) === "NaN" ? s : String(Number(s));
}

/** Every number in the data and tables, normalized, plus the few the text
 * needs on its own (the three jobs). */
export function allowedNumbers(sources: string[]): Set<string> {
  const allowed = new Set(["1", "2", "3"]);
  for (const s of sources) for (const n of numbersIn(s)) allowed.add(n);
  return allowed;
}

/** The plan's sentences whose numbers are not in the data. */
export function numberProblems(
  plan: ReportPlan,
  allowed: Set<string>,
): string[] {
  const problems: string[] = [];
  const texts: Array<[string, string]> = [
    ["title", plan.title],
    ...plan.claims.map((c): [string, string] => [c.id, c.text]),
    ...Object.entries(plan.sections).map(([k, s]): [string, string] => [
      k,
      `${s.heading ?? ""}\n${s.text}`,
    ]),
    ...plan.findings.map((f, i): [string, string] => [
      `finding ${i + 1}`,
      `${f.heading}\n${f.text}`,
    ]),
    ...plan.jobs.map((j, i): [string, string] => [
      `job ${i + 1}`,
      `${j.title}\n${j.text}`,
    ]),
  ];
  for (const [where, text] of texts) {
    const bad = [...new Set(numbersIn(text).filter((n) => !allowed.has(n)))];
    if (bad.length)
      problems.push(
        `${where}: number(s) ${bad.join(", ")} are not in the data`,
      );
  }
  return problems;
}

export type PlanRead =
  { ok: true; plan: ReportPlan } | { ok: false; problems: string[] };

export function readPlan(text: string): PlanRead {
  const parsed = ReportPlan.safeParse(jsonFromAnswer(text));
  if (!parsed.success)
    return {
      ok: false,
      problems: parsed.error.issues
        .slice(0, 8)
        .map((i) => `${i.path.join(".")}: ${i.message}`),
    };
  return { ok: true, plan: parsed.data };
}

/** The claim list as the checker reads it, with the approved conclusions
 * (the plan's section texts) when `withConclusions`. */
export function claimsForChecker(
  plan: ReportPlan,
  withConclusions: boolean,
): string {
  const lines = [
    "Kolom: ID | sumber | isi | kekuatan.",
    "Kekuatan: PASTI = diamati langsung. PENILAIAN = kesimpulan kami, tulis sebagai penilaian. DUGAAN = mungkin, tulis dengan ragu dan sebut yang melemahkannya.",
    "",
    ...plan.claims.map(
      (c) => `- ${c.id} | ${c.source} | ${c.text} | ${c.strength}`,
    ),
    "",
    "## Batas",
    ...plan.limits.map((l, i) => `- B${i + 1} | ${l}`),
    "",
    "## Jangan disimpulkan",
    ...plan.dont_conclude.map((d) => `- ${d}`),
  ];
  if (withConclusions) {
    lines.push(
      "",
      "## Kesimpulan yang sudah disetujui (juga kalimat cadangan)",
      "",
    );
    const add = (
      id: string,
      s: { text: string; supported_by: string[]; limited_by: string[] },
    ) => {
      lines.push(`- ${id} | ${s.text.replace(/\s*\n\s*/g, " ")}`);
      if (s.supported_by.length)
        lines.push(`  - Didukung: ${s.supported_by.join(", ")}.`);
      if (s.limited_by.length)
        lines.push(`  - Dibatasi: ${s.limited_by.join("; ")}.`);
    };
    for (const [k, s] of Object.entries(plan.sections)) add(k, s);
    plan.findings.forEach((f, i) => add(`temuan-${i + 1}`, f));
  }
  return lines.join("\n");
}
