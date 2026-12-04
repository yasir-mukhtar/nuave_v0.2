/**
 * Spec 029 R-05: the 18 questions. GLM 5.3 FlashX writes them from the site
 * (Q-1); code then checks them, and a set that fails is rewritten once.
 *
 * Fourteen without the clinic's name: three for each step of the patient's
 * decision (where, which treatment, how much, can I pay and trust them) and
 * two from the services the site features most. Four with the name:
 * reputation, price, hours or location, insurance.
 */
import type { ClinicArea } from "./areas";
import type { ReportQuestion } from "./count";

export const QUESTION_PLAN: ReadonlyArray<{
  code: string;
  named: boolean;
  purpose: string;
}> = [
  {
    code: "T1",
    named: false,
    purpose: "mencari klinik gigi yang bagus di wilayah itu",
  },
  {
    code: "T2",
    named: false,
    purpose:
      "mencari klinik gigi terdekat atau di bagian wilayah yang lebih kecil",
  },
  {
    code: "T3",
    named: false,
    purpose:
      "mencari klinik gigi dengan jam atau hari buka tertentu (malam, hari Minggu)",
  },
  {
    code: "P1",
    named: false,
    purpose:
      "mencari tempat untuk perawatan yang paling sering dicari (behel, scaling, cabut gigi)",
  },
  {
    code: "P2",
    named: false,
    purpose: "mencari dokter gigi spesialis untuk satu perawatan",
  },
  {
    code: "P3",
    named: false,
    purpose:
      "mencari klinik untuk perawatan lain yang umum (veneer, implan, gigi anak)",
  },
  { code: "H1", named: false, purpose: "bertanya biaya satu perawatan umum" },
  {
    code: "H2",
    named: false,
    purpose: "mencari klinik gigi yang harganya terjangkau",
  },
  {
    code: "H3",
    named: false,
    purpose:
      "membandingkan biaya perawatan yang lebih mahal (behel, implan, veneer)",
  },
  {
    code: "A1",
    named: false,
    purpose: "mencari klinik gigi yang menerima asuransi atau BPJS",
  },
  {
    code: "A2",
    named: false,
    purpose: "mencari klinik gigi yang bisa dicicil",
  },
  {
    code: "A3",
    named: false,
    purpose: "mencari klinik gigi yang terpercaya atau punya ulasan bagus",
  },
  {
    code: "L1",
    named: false,
    purpose: "mencari layanan yang paling ditonjolkan situs klinik ini",
  },
  {
    code: "L2",
    named: false,
    purpose: "mencari layanan kedua yang paling ditonjolkan situs klinik ini",
  },
  {
    code: "N1",
    named: true,
    purpose: "menanyakan apakah klinik ini bagus atau bagaimana ulasannya",
  },
  { code: "N2", named: true, purpose: "menanyakan harga di klinik ini" },
  {
    code: "N3",
    named: true,
    purpose: "menanyakan jam buka atau lokasi klinik ini",
  },
  {
    code: "N4",
    named: true,
    purpose: "menanyakan apakah klinik ini menerima asuransi",
  },
];

/** Words that do not tell one clinic from another. */
const GENERIC = new Set([
  "klinik",
  "gigi",
  "dental",
  "dent",
  "clinic",
  "care",
  "center",
  "centre",
  "house",
  "dokter",
  "drg",
  "the",
  "dan",
  "and",
  "family",
  "keluarga",
  "spesialis",
  "studio",
  "smile",
]);

/** The words of the clinic's name that tell it apart ("Nirmala"). */
export function distinctiveWords(name: string): string[] {
  return name
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3 && !GENERIC.has(w));
}

export function questionPrompt(input: {
  name: string;
  area: ClinicArea;
  pages: Array<{ url: string; title: string }>;
  homeText: string;
  /** The code checks' problems with the first try, for the rewrite. */
  problems?: string[];
}): { system: string; user: string } {
  const plan = QUESTION_PLAN.map(
    (q) =>
      `- ${q.code} (${q.named ? "menyebut nama klinik" : "tanpa nama klinik"}): ${q.purpose}`,
  ).join("\n");
  const system = [
    "Kamu menulis pertanyaan yang diketik calon pasien ke ChatGPT atau Google saat mencari klinik gigi.",
    "Tulis seperti orang biasa mengetik: singkat, huruf kecil boleh, tanpa tanda tanya juga boleh, bahasa Indonesia sehari-hari.",
    "Jawab hanya dengan JSON, tanpa teks lain.",
  ].join("\n");
  const user = [
    `Klinik: ${input.name}`,
    `Wilayah: ${input.area.name}`,
    "",
    "Tulis tepat 18 pertanyaan sesuai daftar ini:",
    plan,
    "",
    "Aturan:",
    `- Setiap pertanyaan menyebut wilayah "${input.area.name}".`,
    `- Pertanyaan tanpa nama klinik tidak boleh menyebut ${input.name} atau bagian namanya.`,
    `- Pertanyaan N1 sampai N4 menyebut nama klinik dan wilayahnya, misalnya "${input.name} ${input.area.name}".`,
    "- L1 dan L2 diambil dari layanan yang paling banyak dibahas di halaman situs di bawah, ditulis sebagai pertanyaan umum tanpa nama klinik.",
    "- Jangan mengulang pertanyaan yang sama dengan kata lain.",
    "",
    'Bentuk jawaban: {"pertanyaan":[{"kode":"T1","teks":"..."}, ...]}',
    ...(input.problems?.length
      ? [
          "",
          "Jawaban sebelumnya ditolak pemeriksa karena hal berikut. Perbaiki:",
          ...input.problems.map((p) => `- ${p}`),
        ]
      : []),
    "",
    "Halaman situs klinik (judul dan alamat):",
    ...input.pages.slice(0, 100).map((p) => `- ${p.title} | ${p.url}`),
    "",
    "Isi halaman utama (dipotong):",
    input.homeText.slice(0, 6_000),
  ].join("\n");
  return { system, user };
}

/** The JSON object in a model answer, tolerating a code fence around it. */
export function jsonFromAnswer(text: string): unknown {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    return null;
  }
}

export type QuestionCheck =
  { ok: true; questions: ReportQuestion[] } | { ok: false; problems: string[] };

/** R-05's code checks. */
export function checkQuestions(
  answer: unknown,
  input: { name: string; area: ClinicArea },
): QuestionCheck {
  const list = (answer as { pertanyaan?: unknown } | null)?.pertanyaan;
  if (!Array.isArray(list)) return { ok: false, problems: ["no list"] };
  const problems: string[] = [];
  const byCode = new Map<string, string>();
  for (const item of list) {
    const code = (item as { kode?: unknown })?.kode;
    const text = (item as { teks?: unknown })?.teks;
    if (typeof code !== "string" || typeof text !== "string") continue;
    byCode.set(code.trim().toUpperCase(), text.replace(/\s+/g, " ").trim());
  }
  const words = distinctiveWords(input.name);
  const area = input.area.name.toLowerCase();
  const questions: ReportQuestion[] = [];
  const seen = new Set<string>();
  for (const plan of QUESTION_PLAN) {
    const text = byCode.get(plan.code);
    if (!text) {
      problems.push(`${plan.code} missing`);
      continue;
    }
    const lower = text.toLowerCase();
    if (text.length < 8 || text.length > 200)
      problems.push(`${plan.code} length`);
    if (!lower.includes(area)) problems.push(`${plan.code} has no area`);
    const namesClinic = words.some((w) => new RegExp(`\\b${w}\\b`).test(lower));
    if (plan.named && !namesClinic)
      problems.push(`${plan.code} has no clinic name`);
    if (!plan.named && namesClinic)
      problems.push(`${plan.code} names the clinic`);
    if (seen.has(lower)) problems.push(`${plan.code} repeats another`);
    seen.add(lower);
    questions.push({ code: plan.code, text, named: plan.named });
  }
  if (!words.length) problems.push("the clinic name has no distinctive word");
  return problems.length ? { ok: false, problems } : { ok: true, questions };
}

/** Spec 031 D1b: the service words used in the two service questions. */
const SERVICE_WORDS: Record<string, string> = {
  Scaling: "scaling",
  Behel: "behel",
  Implan: "implan gigi",
  Veneer: "veneer gigi",
  Bleaching: "bleaching gigi",
  "Gigi anak": "perawatan gigi anak",
  "Cabut gigi bungsu": "cabut gigi bungsu",
};

/**
 * Spec 031 D1b: the frozen panel. Sixteen questions from one template for
 * every dental clinic (the Orange set of 2 December 2026, which made the E5
 * report), with the area and the clinic's name filled in, and two service
 * slots (L1, L2) from the customer's services (ISIAN A1). With no services
 * given, scaling and behel. The same panel is saved and used again on a
 * re-check.
 */
export function frozenQuestions(input: {
  name: string;
  area: string;
  services?: string[];
}): ReportQuestion[] {
  const a = input.area;
  const n = input.name;
  const picked = (input.services ?? [])
    .map((s) => SERVICE_WORDS[s])
    .filter(Boolean);
  const first = picked[0] ?? "scaling";
  const second = picked[1] ?? (first === "behel" ? "scaling" : "behel");
  const q = (code: string, text: string, named = false) => ({
    code,
    text,
    named,
  });
  return [
    q("T1", `klinik gigi bagus di ${a}`),
    q("T2", `klinik gigi terdekat di ${a}`),
    q("T3", `klinik gigi buka malam di ${a}`),
    q("P1", `tempat pasang behel di ${a}`),
    q("P2", `dokter gigi spesialis ortodonti di ${a}`),
    q("P3", `klinik veneer gigi di ${a}`),
    q("H1", `biaya scaling gigi di ${a}`),
    q("H2", `klinik gigi murah di ${a}`),
    q("H3", `perbandingan biaya behel dan implan di ${a}`),
    q("A1", `klinik gigi yang menerima BPJS di ${a}`),
    q("A2", `klinik gigi behel bisa dicicil di ${a}`),
    q("A3", `klinik gigi terpercaya di ${a} ulasan bagus`),
    q("L1", `klinik gigi ${a} yang ada promo ${first}`),
    q("L2", `klinik ${second} yang bagus di ${a}`),
    q("N1", `${n} ${a} bagus nggak ulasannya`, true),
    q("N2", `harga ${first} di ${n} ${a}`, true),
    q("N3", `jam buka ${n} ${a}`, true),
    q("N4", `${n} ${a} menerima asuransi apa saja`, true),
  ];
}
