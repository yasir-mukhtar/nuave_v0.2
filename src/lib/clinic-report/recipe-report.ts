/**
 * Spec 031 M4.2: the report steps of the E5 recipe, one call per scheduler
 * step, each result saved in `clinic_records` before the next step reads it
 * (a step that dies is simply run again). A port of
 * `experiments/laporan-konsultan/m3-nirmala/rantai.py`, with the M3 lessons:
 * the sheet checker reads the full text of every cited evidence number, and a
 * final text the checks still flag is held, never sent.
 *
 * L1 investigator (Opus): plan and ask (A), sheet sections 1–7 (B1), 8–12
 *    (B2). The evidence pack is cached for an hour.
 * L2 sheet check: code and Qwen twice with the full texts; Opus fixes the
 *    true flags once; code and Qwen check again, and a second failure holds.
 * L3 writer (GLM 5.3 Flash, streamed): sections 1–3 (W1), the rest (W2).
 * L4 code check and Qwen twice on the draft.
 * L5 editor (Opus): replacement pairs, applied by code.
 * L6 code check (with the required sections) and Qwen twice on the final
 *    text: any flag holds the report. A cut or unreadable answer anywhere
 *    holds it too.
 * L7 assembly: the AI Overview mock-up data, Lampiran B, the saved report.
 */
import {
  CHECKER_MODEL,
  RECIPE_WRITER_MODEL,
  type ClinicProviders,
} from "./providers";
import { getRecord, lastRecordAt, listRecords, putRecord } from "./records";
import { SpendCapError } from "../spending/provider-spend";
import {
  cleanText,
  QUESTION_ORDER,
  type EvidencePack,
} from "./recipe-evidence";
// PR 5 of the gold recipe port: E5 reads its own frozen texts, never the
// shared `recipe-texts.ts`, so the gold recipe's rules never reach it.
import {
  E5_GOLD_EXAMPLE,
  E5_SHEET_FRAME,
  E5_WRITING_RULES,
} from "./recipe-texts-e5";
import type { ClinicIntake } from "./intake";
import type { Ask, ChatgptRaw, GoogleRaw, ReportQuestion } from "./count";
import type { SpendDb } from "../spending/spend-ledger";

export const RECIPE_LIMITS = {
  planTokens: 10_000,
  sheetPartTokens: { b1: 32_000, b2: 40_000 },
  fixTokens: 16_000,
  writerTokens: 40_000,
  editorTokens: 24_000,
  checkerTokens: 16_000,
  /** Each cited full text given to the sheet checker, at most. */
  citedChars: 8_000,
  /** All cited full texts given to a checker together, at most. */
  citedTotalChars: 200_000,
  /** Tries per checker run before a technical failure holds the report. */
  checkerTries: 3,
  /** Sheet fixes before a sheet that still fails holds the report. */
  sheetFixes: 2,
  /** A cache last used this long ago still counts as warm. */
  cacheWarmMs: 50 * 60 * 1000,
  /** Follow-up texts the investigator may ask for. */
  followUps: 10,
} as const;

/** The calls that send the pack through Claude's cache. A call is saved
 * when it ends, so the cache was used at least that recently. */
export const CACHED_CALLS = [
  "r-l1-plan",
  "r-l1-sheet-1",
  "r-l1-sheet-2",
] as const;

/** The writing rules from the line "Anda menulis laporan" on (the header is
 * for people). E5's frozen copy (`recipe-texts-e5.ts`). */
export const RULES_TEXT = E5_WRITING_RULES.slice(
  E5_WRITING_RULES.indexOf("Anda menulis laporan"),
);

/** The investigator's role (selidik.py), then the rules, the gold example
 * and the sheet frame. */
export const INVESTIGATOR_SYSTEM = `Anda penyelidik Nuave. Tugas Anda menyusun lembar temuan untuk satu laporan AI visibility klinik, dari paket bukti yang disusun kode. Pembaca akhirnya pemilik klinik, dan laporan dibayar Rp249.000, jadi temuan harus tajam, berguna, dan benar.

Cara kerja yang diharapkan, seperti konsultan:
- Cari satu cerita utama yang paling penting bagi pemilik klinik: di pertanyaan mana klinik muncul dan di mana tidak, siapa yang muncul di tempatnya, dan apa yang ditulis AI tentang mereka yang tidak ditulis tentang klinik ini.
- Bandingkan apa yang dikutip AI (situs yang dikutip per jawaban) dengan isi halaman yang dibaca. Cari halaman pesaing yang dikutip untuk pertanyaan tempat klinik ini tidak muncul, dan apa isinya.
- Cocokkan kata AI tentang klinik dengan situs klinik dan masukan pengelola. Cari angka yang tidak konsisten di situs klinik sendiri. Pakai daftar "Harga di jawaban AI yang juga tertulis di halaman yang dibaca" untuk menemukan sumber sebuah angka.
- Jawab keputusan yang sedang ditimbang pengelola dengan bukti, bila ada.
- Pisahkan yang diamati dari dugaan. Pola bukan sebab. Sebut contoh yang melemahkan dugaan.
- Jangan menghitung sendiri angka baru bila hitungan kode sudah ada. Kalau Anda menghitung dari bukti (misalnya berapa jawaban yang mengutip satu halaman), tulis hitungan itu dengan nomor bukti tiap jawaban.
- Ikuti catatan profil Google di paket bukti.
- Halaman yang gagal dibuka jangan diperlakukan seolah dibaca.

Aturan menulis berikut berlaku untuk lembar ini juga, karena penulis akan menyalin kalimatnya.

=== ATURAN MENULIS ===
${RULES_TEXT}

=== CONTOH EMAS (laporan klinik lain, nama rekaan; tiru caranya, jangan faktanya) ===
${goldForWriter(E5_GOLD_EXAMPLE)}

=== KERANGKA LEMBAR TEMUAN ===
${E5_SHEET_FRAME}`;

export const PLAN_PROMPT = `Langkah 1. Baca paket bukti. Tulis singkat (paling banyak 250 kata) cerita utama yang Anda lihat dan temuan yang akan Anda tulis. Lalu, kalau ada jawaban atau halaman yang perlu Anda baca utuh untuk memastikan sebuah temuan, sebut paling banyak ${RECIPE_LIMITS.followUps} nomor bukti di baris terakhir dengan format persis:
MINTA: C-H3-2, G-H1-1, H-4`;

const CHECK_TYPES = `1. Generalisasi: klaim tentang "klinik pesaing", "semua pertanyaan", "AI" secara umum, padahal bukti hanya menunjukkan satu klinik atau sebagian pertanyaan.
2. Klaim tanpa dasar: fakta, angka, atau penilaian "benar", "sesuai", "paling banyak" yang tidak didukung sumber, termasuk hal yang melampaui masukan pengelola klinik.
3. Pola ditulis sebagai sebab yang pasti, atau sumber salah: kalimat situs ditulis sebagai ucapan ChatGPT, kata Ringkasan AI Google ditulis sebagai kata ChatGPT, atau angka dikaitkan ke sumber yang berbeda.
4. Bagian tanpa simpulan, atau jawaban atas keputusan pengelola klinik yang hilang padahal pengelola menanyakannya.
JANGAN menandai: penjelasan, contoh, "artinya", dugaan yang ditulis sebagai dugaan, penilaian yang ada di sumber, atau kalimat yang menyebut batas data.
Keluarkan HANYA JSON: {"masalah":[{"kutipan":"potongan persis dari teks yang diperiksa, maks 200 karakter","jenis":1,"alasan":"satu kalimat"}]}. Kalau tidak ada, {"masalah":[]}.`;

export const SHEET_CHECK_SYSTEM = `Kamu pemeriksa lembar temuan. Kamu menerima RINGKASAN PAKET BUKTI (data laporan, hitungan per pertanyaan, dan profil, disusun kode), TEKS UTUH setiap bukti yang dirujuk lembar, dan LEMBAR TEMUAN. Setiap fakta di lembar diberi nomor bukti dalam kurung siku. Sebuah kutipan benar kalau ada di teks utuh bukti bernomornya.
Cari HANYA empat jenis kesalahan di LEMBAR:
${CHECK_TYPES}`;

export const REPORT_CHECK_SYSTEM = `Kamu pemeriksa laporan. Kamu menerima LEMBAR TEMUAN (satu-satunya sumber fakta) dan LAPORAN yang ditulis dari lembar itu.
Cari HANYA empat jenis kesalahan di LAPORAN:
${CHECK_TYPES}`;

export type Flag = { kutipan: string; jenis: number | string; alasan: string };

/** A checker answer read leniently; null when it holds no flag list. */
export function readFlags(answer: string): Flag[] | null {
  const m = /\{[\s\S]*\}/.exec(answer);
  if (!m) return null;
  try {
    const v = JSON.parse(m[0]) as { masalah?: Flag[] };
    return Array.isArray(v.masalah) ? v.masalah : null;
  } catch {
    return null;
  }
}

/** Two runs' flags, without repeats. An unreadable run counts as a flag. */
export function mergeFlags(runs: Array<Flag[] | null>): Flag[] {
  const seen = new Set<string>();
  const out: Flag[] = [];
  runs.forEach((run, i) => {
    if (run === null) {
      out.push({
        kutipan: "",
        jenis: "tidak terbaca",
        alasan: `Jawaban pemeriksa putaran ${i + 1} tidak terbaca.`,
      });
      return;
    }
    for (const f of run) {
      const k = (f.kutipan ?? "").slice(0, 60);
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(f);
    }
  });
  return out;
}

/** Evidence numbers a sheet cites, in order of first use. */
export function citedIds(sheet: string): string[] {
  const ids: string[] = [];
  const add = (id: string) => {
    if (!ids.includes(id)) ids.push(id);
  };
  for (const m of sheet.matchAll(
    /\b([CG])-([A-Z]\d)-(\d)(?:\s+sampai\s+\1-\2-(\d))?/g,
  )) {
    const from = Number(m[3]);
    const to = m[4] ? Number(m[4]) : from;
    for (let i = from; i <= to; i++) add(`${m[1]}-${m[2]}-${i}`);
  }
  for (const m of sheet.matchAll(/\bH-(\d+)\b/g)) add(`H-${m[1]}`);
  return ids;
}

/** The sheet without evidence numbers, for the writer. */
export function sheetForWriter(sheet: string): string {
  return sheet.replace(/\s*\[(?:hitungan[^\]]*|[CGH]-[^\]]*)\]/g, "");
}

/** Replacement pairs applied exactly once each; the rest are returned. */
export function applyPairs(
  text: string,
  pairs: Array<{ lama: string; baru: string }>,
): { text: string; missed: string[] } {
  const missed: string[] = [];
  let out = text;
  for (const p of pairs) {
    if (!p.lama || out.split(p.lama).length !== 2) {
      missed.push((p.lama ?? "").slice(0, 80));
      continue;
    }
    out = out.replace(p.lama, () => p.baru);
  }
  return { text: out, missed };
}

const BANNED: RegExp[] = [
  /\bmutu\b/,
  /halaman yang tetap/,
  /di tangan Anda/,
  /isian pengelola/,
  /\d+ \/ \d+/,
  /\b0 dari 0\b/,
  /—/,
  /pada hari yang sama/,
  /\bsesi\b/,
];

/** L4 and L6: numbers and quotes in the report must be in the sheet; banned
 * words must not appear. */
export function codeCheck(sheet: string, report: string): Flag[] {
  const norm = (s: string) =>
    s
      .replace(/–/g, "-")
      .replace(/sampai/g, "-")
      .replace(/[\s*_>|"“”,;:·]+/g, " ")
      .trim()
      .toLowerCase();
  const source = norm(sheet);
  const flags: Flag[] = [];
  for (const n of new Set(report.match(/\d[\d.,]*\d|\d/g) ?? []))
    if (!sheet.includes(n))
      flags.push({
        kutipan: n,
        jenis: "angka",
        alasan: "Angka ini tidak ada di lembar temuan.",
      });
  for (const line of report.split("\n"))
    // Quotes are paired in order, so the text between two short quotes is
    // never taken for a quote.
    for (const m of line.matchAll(/"([^"\n]*)"|“([^”\n]*)”/g)) {
      const quote = m[1] ?? m[2] ?? "";
      if (quote.length < 12) continue;
      if (!source.includes(norm(quote).replace(/\.$/, "")))
        flags.push({
          kutipan: quote.slice(0, 160),
          jenis: "kutipan",
          alasan: "Kutipan ini tidak ada di lembar temuan.",
        });
    }
  for (const re of BANNED) {
    const m = re.exec(report);
    if (m)
      flags.push({
        kutipan: report.slice(Math.max(0, m.index - 60), m.index + 40),
        jenis: "kata terlarang",
        alasan: `Melanggar aturan kata: ${re.source}`,
      });
  }
  return flags;
}

/** The gold example as the writer gets it: the few phrases it still has
 * that the word table now forbids are replaced the way the table says, so the
 * writer is not shown what the final check would hold. The approved file
 * itself is left as it is. */
export function goldForWriter(gold: string): string {
  return gold
    .replace(/(\d+ dari \d+) \/ \d+/g, "$1")
    .replace(/\bmutu\b/g, "kualitas")
    .replace(
      /seberapa banyak yang ada di tangan Anda sendiri/g,
      "seberapa besar kendali Anda",
    )
    .replace(/pada hari yang sama/g, "pada hari jawaban AI diambil");
}

/** L2 code part (`cek_lembar.py`). Only lines that cite an evidence number
 * are checked, so a suggested headline in an action is not: every quote on
 * them must be in the evidence, and every number of four digits or more.
 * Every cited evidence number must exist. */
export function sheetCodeCheck(sheet: string, pack: EvidencePack): Flag[] {
  const norm = (s: string) =>
    s
      .replace(/[–—]/g, "-")
      .replace(/[“”]/g, '"')
      .replace(/[‘’]/g, "'")
      .replace(/[\s*_\\`#>|]+/g, " ")
      .trim()
      .toLowerCase();
  const corpus = norm(
    `${pack.markdown}\n${Object.values(pack.full).join("\n")}`,
  );
  const digits = corpus.replace(/(\d)[.,](?=\d)/g, "$1");
  const flags: Flag[] = [];
  for (const line of sheet.split("\n")) {
    if (!/\b(?:[CG]-[A-Z]\d-\d|H-\d+)\b/.test(line)) continue;
    // Quotes are paired in order, so a short quote never makes the text
    // between two quotes look like one.
    for (const m of line.matchAll(/"([^"\n]*)"|“([^”\n]*)”/g)) {
      const quote = m[1] ?? m[2] ?? "";
      if (quote.length < 12) continue;
      const missing = quote
        .split(/\[?(?:\.{3}|…)\]?/)
        .map((part) => norm(part).replace(/^[\s.,;:!?]+|[\s.,;:!?]+$/g, ""))
        .some((part) => part.length >= 12 && !corpus.includes(part));
      if (missing)
        flags.push({
          kutipan: quote.slice(0, 160),
          jenis: "kutipan",
          alasan:
            "Kutipan ini tidak ada di paket bukti maupun di teks utuh bukti.",
        });
    }
    for (const n of new Set(line.match(/\d[\d.,]*\d/g) ?? [])) {
      const d = n.replace(/[.,]/g, "");
      if (d.length >= 4 && !digits.includes(d))
        flags.push({
          kutipan: n,
          jenis: "angka",
          alasan:
            "Angka ini tidak ada di paket bukti maupun di teks utuh bukti.",
        });
    }
  }
  for (const id of citedIds(sheet))
    if (
      !(id in pack.full) &&
      !pack.markdown.includes(`**${id}**`) &&
      !pack.markdown.includes(`### ${id} `)
    )
      flags.push({
        kutipan: id,
        jenis: "nomor bukti",
        alasan: "Nomor bukti ini tidak ada di paket bukti.",
      });
  return flags;
}

/** The pack up to the per-question evidence: the report data, the counts and
 * the profiles. The rest reaches the checker as cited full texts. */
export function packHead(markdown: string): string {
  const end = markdown.indexOf("## Bukti per pertanyaan");
  return end > 0 ? markdown.slice(0, end) : markdown.slice(0, 30_000);
}

/** The flags a fix answer says it set aside, with its reasons. */
export function readIgnored(answer: string): unknown[] {
  try {
    const v = JSON.parse(/\{[\s\S]*\}/.exec(answer)?.[0] ?? "{}") as {
      abaikan?: unknown;
    };
    return Array.isArray(v.abaikan) ? v.abaikan : [];
  } catch {
    return [];
  }
}

/** Replacement pairs from a model answer; null when the answer holds none
 * readable. */
export function readPairs(
  answer: string,
): Array<{ lama: string; baru: string }> | null {
  const m = /\{[\s\S]*\}/.exec(answer);
  if (!m) return null;
  try {
    const v = JSON.parse(m[0]) as { ganti?: unknown };
    if (!Array.isArray(v.ganti)) return null;
    return v.ganti.filter(
      (p): p is { lama: string; baru: string } =>
        !!p &&
        typeof (p as { lama?: unknown }).lama === "string" &&
        typeof (p as { baru?: unknown }).baru === "string",
    );
  } catch {
    return null;
  }
}

/** Spec 031 §5 "Bagian wajib": the parts the final text must have. */
export function missingSections(report: string): Flag[] {
  const needs: Array<[string, RegExp]> = [
    ["judul", /^#\s+\S/m],
    ["paragraf Klinik yang kami periksa", /Klinik yang kami periksa/i],
    ["tabel hasil per pertanyaan", /^\|.*\|\s*$/m],
    ["bagian cara meningkatkan posisi", /^##\s+.*(meningkatkan|dikerjakan)/im],
    // The writer numbers the sections ("## 8. Lampiran A"); both are fine.
    ["Lampiran A", /^#{1,3}\s+(?:\d+\.\s*)?Lampiran A\b/m],
    ["Lampiran B", /^#{1,3}\s+(?:\d+\.\s*)?Lampiran B\b/m],
  ];
  return needs
    .filter(([, re]) => !re.test(report))
    .map(([name]) => ({
      kutipan: "",
      jenis: "bagian wajib",
      alasan: `Bagian wajib tidak ada: ${name}.`,
    }));
}

/** The marker the writer's text gets where the AI Overview mock-up goes. */
export const OVERVIEW_MARKER = "[[ringkasan-ai-google]]";

export type OverviewMock = {
  query: string;
  paragraphs: string[];
  highlight: string;
};

/** L7: the mock-up's content from the evidence number the sheet chose. */
export function overviewMock(
  sheet: string,
  full: Record<string, string>,
  questions: ReportQuestion[],
  ownPattern: string,
): OverviewMock | null {
  const section = sheet.slice(
    Math.max(0, sheet.search(/Ringkasan AI Google dan gambar tiruannya/i)),
  );
  const id =
    /\b(G-[A-Z]\d-\d)\b/.exec(section)?.[1] ??
    Object.keys(full).find(
      (k) => k.startsWith("G-") && new RegExp(ownPattern, "i").test(full[k]),
    );
  if (!id || !full[id]) return null;
  const code = id.split("-")[1];
  const paragraphs = full[id]
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter((p) => p && !/Telepon|Rute|^-{3,}$|\(\d+(\.\d)?K\)/.test(p))
    .slice(0, 3);
  return {
    query: questions.find((q) => q.code === code)?.text ?? "",
    paragraphs,
    highlight: ownPattern,
  };
}

/** Puts the marker after the first paragraph that explains the AI Overview. */
export function placeOverview(report: string): string {
  if (report.includes(OVERVIEW_MARKER)) return report;
  const parts = report.split("\n\n");
  const i = parts.findIndex((p) =>
    /Ringkasan AI Google (adalah|ialah)/.test(p),
  );
  if (i < 0) return report;
  parts.splice(i + 1, 0, OVERVIEW_MARKER);
  return parts.join("\n\n");
}

/** L7: Lampiran B, every question and answer per service and round
 * (lampiran-b.py). */
export function appendixB(
  questions: ReportQuestion[],
  chatgpt: Ask<ChatgptRaw>[],
  google: Ask<GoogleRaw>[],
  askedOn: string,
): string {
  const text = new Map(questions.map((q) => [q.code, q.text]));
  const codes = QUESTION_ORDER.filter((c) => text.has(c));
  const tidy = (md: string) =>
    md
      .split("\n")
      .filter((l) => !/^\s*-{3,}\s*$/.test(l))
      .map((l) => {
        const h = /^\s*#+\s*(.*)$/.exec(l);
        return h && h[1].trim() ? `**${h[1].trim().replace(/\*/g, "")}**` : l;
      })
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  const cg = new Map(
    chatgpt.map((a) => [
      `${a.code}-${a.repeat}`,
      tidy(cleanText(a.result?.markdown)),
    ]),
  );
  const ao = new Map(
    google.map((a) => {
      const i = (a.result?.items ?? []).find((x) => x.type === "ai_overview");
      return [
        `${a.code}-${a.repeat}`,
        i ? tidy(cleanText(i.markdown)) : null,
      ] as const;
    }),
  );
  const rounds = Math.max(1, ...chatgpt.map((a) => a.repeat));
  const o = [
    "## Lampiran B. Pertanyaan dan jawaban lengkap",
    "",
    `Lampiran ini memuat ${codes.length} pertanyaan beserta jawaban ChatGPT dan Ringkasan AI Google di setiap putaran, persis seperti yang kami terima pada ${askedOn}. Satu putaran berarti satu kali setiap pertanyaan diajukan. Tautan dan gambar di dalam jawaban tidak kami tampilkan.`,
    "",
    "### ChatGPT",
    "",
  ];
  for (let p = 1; p <= rounds; p++) {
    o.push(`#### ChatGPT, putaran ${p}`, "");
    for (const c of codes)
      o.push(
        `**Pertanyaan:** ${text.get(c)}`,
        "",
        "**Jawaban:**",
        "",
        cg.get(`${c}-${p}`) || "(tidak ada jawaban)",
        "",
        "---",
        "",
      );
  }
  o.push("### Ringkasan AI Google", "");
  for (let p = 1; p <= rounds; p++) {
    o.push(`#### Ringkasan AI Google, putaran ${p}`, "");
    for (const c of codes) {
      const a = ao.get(`${c}-${p}`);
      o.push(`**Pertanyaan:** ${text.get(c)}`, "");
      if (a) o.push("**Ringkasan AI Google:**", "", a);
      else o.push("Ringkasan AI Google tidak muncul untuk pencarian ini.");
      o.push("", "---", "");
    }
  }
  return o.join("\n");
}

/** The writer's report with its own Lampiran B heading replaced by the code
 * one. */
export function withAppendix(report: string, appendix: string): string {
  const i = report.search(/^#{2,3}\s*(\d+\.\s*)?Lampiran B\b/m);
  return (
    (i >= 0 ? report.slice(0, i).trimEnd() : report.trimEnd()) +
    "\n\n" +
    appendix +
    "\n"
  );
}

export type RecipeReportDeps = {
  db: SpendDb;
  now: () => Date;
  providers: ClinicProviders;
};

export type RecipeStepResult =
  | { kind: "progress"; did: string }
  | { kind: "report_done" }
  | { kind: "failed"; code: string };

export type RecipeInputs = {
  intake: ClinicIntake;
  questions: ReportQuestion[];
  chatgpt: Ask<ChatgptRaw>[];
  google: Ask<GoogleRaw>[];
  ownPattern: string;
  askedOn: string;
  /** The customer asked about a decision (ISIAN A2). */
  hasDecision: boolean;
};

/** One step of the recipe's report, or "report_done" once the report is
 * saved. Every model result is saved under its own kind first. */
export async function recipeReportStep(
  deps: RecipeReportDeps,
  orderId: string,
  inputs: RecipeInputs,
): Promise<RecipeStepResult> {
  const { db, providers } = deps;
  const save = (
    kind: string,
    body: unknown,
    extra: { item?: string; costUsd?: number; ms?: number } = {},
  ) => putRecord(db, { orderId, kind, body, now: deps.now(), ...extra });
  const get = <T>(kind: string) => getRecord<T>(db, orderId, kind);
  if (await get("report")) return { kind: "report_done" };
  const pack = await get<EvidencePack>("recipe-evidence");
  // A record too big to save is kept as {cut, start}: no paid call on it.
  if (!pack || typeof pack.markdown !== "string" || !pack.full)
    return { kind: "failed", code: "clinic_data_missing" };
  /** Stops the report: nothing is sent, the reason is kept for the
   * founder. */
  const hold = async (stage: string, detail: Record<string, unknown>) => {
    if (!(await get("r-held"))) await save("r-held", { stage, ...detail });
    return { kind: "failed" as const, code: "report_held" };
  };

  /** The pack was sent to Claude less than 50 minutes ago (its cache lasts
   * an hour from the last use). */
  const cacheWarm = async () => {
    const last = await lastRecordAt(db, orderId, [...CACHED_CALLS]);
    return (
      !!last &&
      deps.now().getTime() - last.getTime() < RECIPE_LIMITS.cacheWarmMs
    );
  };
  const opus = async (
    kind: string,
    user: string,
    maxTokens: number,
    /** "pack": the investigator with the cached pack; "fix": the
     * investigator without the pack (the prompt carries what it needs);
     * "edit": the editor. */
    mode: "pack" | "fix" | "edit" = "pack",
  ) => {
    const started = Date.now();
    const cached = mode === "pack";
    const r = await providers.analyst({
      system:
        mode === "edit"
          ? `Anda penyunting laporan klinik Nuave. Aturan menulis:\n\n${RULES_TEXT}`
          : INVESTIGATOR_SYSTEM,
      cached: cached ? `=== PAKET BUKTI ===\n${pack.markdown}` : undefined,
      cacheWarm: cached ? await cacheWarm() : false,
      user,
      maxTokens,
      stage: "report",
      purpose: kind,
    });
    await save(
      kind,
      { text: r.text, cut: r.cut },
      { costUsd: r.costUsd, ms: Date.now() - started },
    );
    return { kind: "progress" as const, did: kind };
  };

  // L1: plan, then the sheet in two parts.
  const a = await get<{ text: string }>("r-l1-plan");
  if (!a) return opus("r-l1-plan", PLAN_PROMPT, RECIPE_LIMITS.planTokens);
  const asked = (/MINTA:\s*(.+)/.exec(a.text)?.[1] ?? "")
    .split(",")
    .map((x) => x.trim())
    .filter((x) => pack.full[x])
    .slice(0, RECIPE_LIMITS.followUps);
  const followUp = asked
    .map((id) => `=== ${id} (teks utuh) ===\n${pack.full[id].slice(0, 12_000)}`)
    .join("\n\n");
  const context = `Rencana Anda dari langkah 1:\n${a.text}\n\nTeks utuh yang Anda minta:\n${followUp || "(tidak ada)"}\n\n`;
  const b1 = await get<{ text: string; cut?: boolean }>("r-l1-sheet-1");
  if (!b1)
    return opus(
      "r-l1-sheet-1",
      context +
        "Langkah 2a. Tulis bagian 1 sampai 7 dari kerangka lembar temuan (Data laporan sampai Siapa yang disebut), dalam Markdown. Tulis bagian itu saja.",
      RECIPE_LIMITS.sheetPartTokens.b1,
    );
  if (b1.cut) return hold("L1", { reason: "Lembar bagian 1–7 terpotong." });
  const b2 = await get<{ text: string; cut?: boolean }>("r-l1-sheet-2");
  if (!b2)
    return opus(
      "r-l1-sheet-2",
      context +
        `Bagian 1 sampai 7 yang sudah Anda tulis:\n\n${b1.text}\n\nLangkah 2b. Tulis bagian 8 sampai 12 dari kerangka (Temuan sampai Lampiran A), dalam Markdown, melanjutkan bagian di atas tanpa mengulangnya. Tulis bagian itu saja.`,
      RECIPE_LIMITS.sheetPartTokens.b2,
    );
  if (b2.cut) return hold("L1", { reason: "Lembar bagian 8–12 terpotong." });
  const draftSheet = `${b1.text.trim()}\n\n${b2.text.trim()}\n`;

  // L2: Qwen twice with the cited full texts, then Opus fixes true flags.
  const cited = (sheet: string) => {
    const parts: string[] = [];
    let total = 0;
    for (const id of citedIds(sheet)) {
      if (!pack.full[id]) continue;
      const part = `=== ${id} ===\n${pack.full[id].slice(0, RECIPE_LIMITS.citedChars)}`;
      if (total + part.length > RECIPE_LIMITS.citedTotalChars) {
        parts.push(
          "(teks utuh bukti berikutnya tidak dimuat karena batas panjang)",
        );
        break;
      }
      parts.push(part);
      total += part.length;
    }
    return parts.join("\n\n");
  };
  /** Two checker runs, each saved on its own (`<kind>-run`). A run that
   * fails for a technical reason (a timeout, an error answer) is tried
   * again, up to `checkerTries` times; then the report is held as
   * "pemeriksaan belum lengkap", never passed. Once both runs are saved,
   * their flags are merged under `<kind>`. */
  const qwenTwice = async (
    kind: string,
    stage: string,
    system: string,
    user: string,
  ) => {
    type Run = { flags?: Flag[] | null; technical?: boolean; error?: string };
    const readRuns = async () =>
      new Map(
        (await listRecords<Run>(db, orderId, `${kind}-run`)).map((r) => [
          r.item,
          r.body,
        ]),
      );
    let runs = await readRuns();
    const todo = ["1", "2"].filter((item) => !runs.has(item));
    if (todo.length) {
      const tries = new Map<string, number>();
      for (const r of await listRecords(db, orderId, `${kind}-try`)) {
        const item = r.item.replace(/#\d+$/, "");
        tries.set(item, (tries.get(item) ?? 0) + 1);
      }
      const settled = await Promise.allSettled(
        todo.map(async (item) => {
          const started = Date.now();
          try {
            // Streamed: the answer keeps flowing while Qwen thinks, so a
            // long check is not cut off as an idle request (the 524s).
            const r = await providers.chat({
              model: CHECKER_MODEL,
              system,
              user,
              maxTokens: RECIPE_LIMITS.checkerTokens,
              stage: "report",
              purpose: kind,
              effort: "medium",
              stream: true,
            });
            // An answer cut at the token limit is a technical failure,
            // tried again, not an unreadable verdict.
            if (r.cut) throw new Error("Jawaban pemeriksa terpotong.");
            await save(
              `${kind}-run`,
              { flags: readFlags(r.text) },
              { item, costUsd: r.costUsd, ms: Date.now() - started },
            );
          } catch (error) {
            // A spending limit refused the call before it was sent.
            if (error instanceof SpendCapError) throw error;
            const n = (tries.get(item) ?? 0) + 1;
            if (n >= RECIPE_LIMITS.checkerTries)
              await save(
                `${kind}-run`,
                {
                  technical: true,
                  error: String((error as Error)?.message ?? error).slice(
                    0,
                    200,
                  ),
                },
                { item, ms: Date.now() - started },
              );
            else
              await save(`${kind}-try`, { tries: n }, { item: `${item}#${n}` });
          }
        }),
      );
      const refused = settled.find(
        (r): r is PromiseRejectedResult => r.status === "rejected",
      );
      if (
        refused?.reason instanceof SpendCapError &&
        refused.reason.reason === "order_limit"
      )
        return { kind: "failed" as const, code: "order_limit" };
      runs = await readRuns();
      if (runs.size < 2)
        return { kind: "progress" as const, did: `${kind}-run` };
    }
    const both = ["1", "2"].map((item) => runs.get(item) as Run);
    if (both.some((r) => r.technical))
      return hold(stage, {
        reason: "Pemeriksaan belum lengkap karena gangguan teknis.",
        runs: both,
      });
    await save(kind, { flags: mergeFlags(both.map((r) => r.flags ?? null)) });
    return { kind: "progress" as const, did: kind };
  };
  // The checker gets the pack's head (data, counts, profiles) and the cited
  // full texts, not the whole pack: smaller, cheaper, and no 524 timeouts.
  const sheetInput = (sheet: string, note = "") =>
    `=== RINGKASAN PAKET BUKTI ===\n${packHead(pack.markdown)}\n\n=== TEKS UTUH BUKTI YANG DIRUJUK ===\n${cited(sheet)}\n\n${note}=== LEMBAR TEMUAN ===\n${sheet}`;
  const l2 = await get<{ flags: Flag[] }>("r-l2-check");
  if (!l2)
    return qwenTwice(
      "r-l2-check",
      "L2",
      SHEET_CHECK_SYSTEM,
      sheetInput(draftSheet),
    );
  // Spec 031 §5 (Yasir, 2026-12-05): a failed sheet goes back to the
  // investigator with the flags, at most twice; after each fix the whole
  // sheet is checked again by code and two full checker runs. A sheet that
  // still fails holds the report.
  let sheet = draftSheet;
  let flags: Flag[] = [...sheetCodeCheck(draftSheet, pack), ...l2.flags];
  for (
    let round = 1;
    round <= RECIPE_LIMITS.sheetFixes && flags.length;
    round++
  ) {
    const fixKind = round === 1 ? "r-l2-fix" : `r-l2-fix-${round}`;
    const recheckKind = round === 1 ? "r-l2-recheck" : `r-l2-recheck-${round}`;
    const fix = await get<{ text: string; cut?: boolean }>(fixKind);
    if (!fix)
      return opus(
        fixKind,
        `Ringkasan paket bukti (data, hitungan, profil):\n\n${packHead(pack.markdown)}\n\nLembar temuan Anda:\n\n${sheet}\n\nTeks utuh bukti yang dirujuk lembar:\n\n${cited(sheet)}\n\nPemeriksa menandai masalah berikut:\n${JSON.stringify(flags, null, 1)}\n\nPeriksa setiap tanda terhadap teks utuh buktinya. Perbaiki hanya tanda yang benar; tanda yang keliru (kutipannya ada di teks utuh) diabaikan. Tanda berjenis "kutipan", "angka", "nomor bukti", dan "perbaikan tidak diterapkan" berasal dari pemeriksaan kode dan selalu benar: kutipan atau angka itu tidak ada di bukti, atau teks lama pasangan sebelumnya tidak ditemukan persis, jadi ganti dengan kata yang persis ada di bukti, atau hapus. Setiap "lama" harus disalin persis dari lembar di atas dan muncul tepat sekali. Keluarkan HANYA JSON: {"ganti":[{"lama":"teks persis dari lembar","baru":"teks pengganti"}],"abaikan":[{"kutipan":"...","alasan":"..."}]}`,
        RECIPE_LIMITS.fixTokens,
        "fix",
      );
    const pairs = fix.cut ? null : readPairs(fix.text);
    if (!pairs)
      return hold("L2", {
        reason: "Perbaikan lembar terpotong atau tidak terbaca.",
        flags,
        sheet,
      });
    const applied = applyPairs(sheet, pairs);
    sheet = applied.text;
    const ignored = readIgnored(fix.text);
    const recheck = await get<{ flags: Flag[] }>(recheckKind);
    if (!recheck)
      return qwenTwice(
        recheckKind,
        "L2",
        SHEET_CHECK_SYSTEM,
        sheetInput(
          sheet,
          ignored.length
            ? `=== TANDA YANG SUDAH DIPERIKSA PENYELIDIK DAN DINYATAKAN KELIRU ===\n${JSON.stringify(ignored, null, 1)}\nJangan menandainya lagi, kecuali kutipannya memang tidak ada di teks utuh buktinya.\n\n`
            : "",
        ),
      );
    flags = [
      ...sheetCodeCheck(sheet, pack),
      ...recheck.flags,
      ...applied.missed.map((m) => ({
        kutipan: m,
        jenis: "perbaikan tidak diterapkan",
        alasan:
          "Teks lama pasangan perbaikan ini tidak ditemukan persis sekali di lembar.",
      })),
    ];
  }
  if (flags.length)
    return hold("L2", {
      reason: `Lembar masih gagal sesudah ${RECIPE_LIMITS.sheetFixes} kali diperbaiki.`,
      flags,
      sheet,
    });
  const writerSheet = sheetForWriter(sheet);

  // L3: the writer, in two streamed calls.
  const writerBase = `${RULES_TEXT}\n\n=== lembar-temuan.md ===\n\n${writerSheet}\n\n=== contoh-emas.md ===\n\n${goldForWriter(E5_GOLD_EXAMPLE)}`;
  const write = async (kind: string, task: string) => {
    const started = Date.now();
    const r = await providers.chat({
      model: RECIPE_WRITER_MODEL,
      user: `${writerBase}\n\n=== TUGAS ===\n${task}`,
      maxTokens: RECIPE_LIMITS.writerTokens,
      stage: "report",
      purpose: kind,
      effort: "medium",
      stream: true,
    });
    await save(
      kind,
      { text: r.text, cut: !!r.cut },
      { costUsd: r.costUsd, ms: Date.now() - started },
    );
    return { kind: "progress" as const, did: kind };
  };
  const w1 = await get<{ text: string; cut?: boolean }>("r-l3-write-1");
  if (!w1)
    return write(
      "r-l3-write-1",
      'Tulis bagian pertama laporan saja: judul, paragraf "Laporan ini menjawab ...", baris data, bagian 1 (Jawaban singkat), bagian 2 (Posisi klinik Anda), dan bagian 3 (Mengapa hasilnya seperti ini, semua temuan). Berhenti sesudah temuan terakhir.',
    );
  if (w1.cut) return hold("L3", { reason: "Draf bagian pertama terpotong." });
  const w2 = await get<{ text: string; cut?: boolean }>("r-l3-write-2");
  if (!w2)
    return write(
      "r-l3-write-2",
      `Lanjutkan laporan di bawah tanpa mengulanginya. Tulis bagian 4 (Siapa yang disebut), bagian 5 (Apa kata AI tentang klinik Anda), bagian 6 (Bagaimana meningkatkan posisi klinik Anda di mata AI, dengan cek ulang), bagian 7 (Hal-hal yang belum menjadi prioritas), Lampiran A, dan judul Lampiran B dengan kalimat pengantarnya.\n\n=== BAGIAN YANG SUDAH DITULIS ===\n\n${w1.text}`,
    );
  if (w2.cut) return hold("L3", { reason: "Draf bagian kedua terpotong." });
  const draft = `${w1.text.trim()}\n\n${w2.text.trim()}\n`;

  // L4: code and Qwen on the draft.
  const l4 = await get<{ flags: Flag[] }>("r-l4-check");
  if (!l4)
    return qwenTwice(
      "r-l4-check",
      "L4",
      REPORT_CHECK_SYSTEM,
      `=== LEMBAR TEMUAN ===\n${writerSheet}\n\n=== LAPORAN ===\n${draft}`,
    );
  const draftCode = codeCheck(writerSheet, draft);

  // L5: the editor.
  const l5 = await get<{ text: string; cut?: boolean }>("r-l5-edit");
  if (!l5) {
    const scan = RULES_TEXT.slice(
      RULES_TEXT.indexOf("## 12. Pemindaian akhir"),
    );
    return opus(
      "r-l5-edit",
      `LEMBAR TEMUAN (sumber fakta):\n\n${writerSheet}\n\nLAPORAN:\n\n${draft}\n\nTanda dari pemeriksaan kode:\n${JSON.stringify(draftCode)}\n\nTanda dari pemeriksa model:\n${JSON.stringify(l4.flags)}\n\n${scan}\n\nBaca seluruh laporan dengan pemindaian akhir di atas. Perbaiki setiap tanda yang benar dan setiap pelanggaran aturan yang Anda temukan, tanpa menambah fakta yang tidak ada di lembar. ${inputs.hasDecision ? "" : "Pengelola klinik tidak menanyakan keputusan apa pun; jangan menambah bagian jawaban atas keputusan. "}Keluarkan HANYA JSON: {"ganti":[{"lama":"teks persis dari laporan, cukup panjang supaya unik","baru":"teks pengganti"}]}. Paling banyak 40 pasangan.`,
      RECIPE_LIMITS.editorTokens,
      "edit",
    );
  }
  const edits = l5.cut ? null : readPairs(l5.text);
  if (!edits)
    return hold("L5", { reason: "Suntingan terpotong atau tidak terbaca." });
  const finalText = applyPairs(draft, edits).text;

  // L6: code and Qwen on the final text; any flag holds the report.
  const l6 = await get<{ flags: Flag[] }>("r-l6-check");
  if (!l6)
    return qwenTwice(
      "r-l6-check",
      "L6",
      REPORT_CHECK_SYSTEM,
      `=== LEMBAR TEMUAN ===\n${writerSheet}\n\n${inputs.hasDecision ? "Pengelola klinik menanyakan sebuah keputusan (lihat masukan pengelola di lembar). Laporan wajib menjawabnya; kalau jawabannya tidak ada, tandai sebagai jenis 4.\n\n" : ""}=== LAPORAN ===\n${finalText}`,
    );
  const finalCode = [
    ...codeCheck(writerSheet, finalText),
    ...missingSections(finalText),
  ];
  if (finalCode.length || l6.flags.length)
    return hold("L6", { code: finalCode, model: l6.flags, text: finalText });

  // L7: assembly.
  const title =
    /^#\s+(.+)$/m.exec(finalText)?.[1]?.trim() ??
    `${inputs.intake.name} · ${inputs.intake.area.name}`;
  const markdown = withAppendix(
    placeOverview(finalText),
    appendixB(inputs.questions, inputs.chatgpt, inputs.google, inputs.askedOn),
  );
  await save("report", {
    title,
    markdown,
    fallback: [],
    overview: overviewMock(
      sheet,
      pack.full,
      inputs.questions,
      inputs.ownPattern,
    ),
  });
  return { kind: "report_done" };
}
