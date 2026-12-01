/**
 * Spec 029 R-12, R-14, R-16: the report as a list of sections in the fixed
 * order, the writer's prompt, the number guard on the writer's text, and the
 * assembly into one Markdown document.
 */
import type { ReportPlan, SectionKey } from "./report-plan";
import {
  allowedNumbers,
  DEFAULT_HEADINGS,
  numbersIn,
  pairsIn,
  PLAN_SECTIONS,
  TAIL_SECTIONS,
} from "./report-plan";
import type { ReportTable } from "./report-tables";

export type DocSection = {
  /** "pembuka", a plan section key, "temuan-1", "pekerjaan", "lampiran". */
  key: string;
  /** Null for the opening (title and date line). */
  heading: string | null;
  /** The analyst's plain text: the fallback, and the writer's source. */
  plain: string;
  /** Claim ids and limits the section rests on. */
  supportedBy: string[];
  limitedBy: string[];
  tables: string[];
  /** False for text that is printed as the analyst wrote it. */
  restyle: boolean;
};

/**
 * Model text made safe for the fixed structure: "#"/"##" headings become
 * "###" (a "##" would start a new section and shift every checker finding
 * onto the wrong section), and table rows are dropped (tables are made by
 * code only).
 */
export function normalizeModelText(text: string): string {
  return text
    .replace(/^```[a-z]*\n?|```\s*$/g, "")
    .split("\n")
    .filter((l) => !/^\s*\|/.test(l))
    .map((l) => l.replace(/^\s*#{1,2}\s+/, "### "))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function docSections(plan: ReportPlan, opening: string): DocSection[] {
  const out: DocSection[] = [
    {
      key: "pembuka",
      heading: null,
      plain: `# ${plan.title.replace(/\s+/g, " ").trim()}\n\n${opening}`,
      supportedBy: [],
      limitedBy: [],
      tables: [],
      restyle: false,
    },
  ];
  const heading = (h: string | undefined, fallback: string) =>
    (h ?? "")
      .replace(/^#+\s*/, "")
      .replace(/\s+/g, " ")
      .trim() || fallback;
  const fromPlan = (
    key: SectionKey,
    fixed: string | null,
    tables: readonly string[],
  ) => {
    const s = plan.sections[key];
    out.push({
      key,
      heading: fixed ?? heading(s.heading, DEFAULT_HEADINGS[key]),
      plain: normalizeModelText(s.text) || "Tidak ada temuan untuk bagian ini.",
      supportedBy: s.supported_by,
      limitedBy: s.limited_by,
      tables: [...tables],
      restyle: true,
    });
  };
  for (const s of PLAN_SECTIONS) fromPlan(s.key, s.heading, s.tables);
  // Spec 029: the findings slot is fixed; with no finding it says so.
  if (!plan.findings.length)
    out.push({
      key: "temuan-0",
      heading: "Temuan lain",
      plain:
        "Kami tidak menemukan hal lain yang mengubah apa yang sebaiknya Anda kerjakan.",
      supportedBy: [],
      limitedBy: [],
      tables: [],
      restyle: false,
    });
  plan.findings.forEach((f, i) =>
    out.push({
      key: `temuan-${i + 1}`,
      heading: heading(f.heading, `Temuan ${i + 1}`),
      plain: normalizeModelText(f.text),
      supportedBy: f.supported_by,
      limitedBy: f.limited_by,
      tables: [],
      restyle: true,
    }),
  );
  fromPlan("hal_kecil", TAIL_SECTIONS[0].heading, []);
  out.push({
    key: "pekerjaan",
    heading: "Yang dikerjakan pertama, kedua, dan ketiga",
    plain: plan.jobs
      .map(
        (j, i) =>
          `### Pekerjaan ${i + 1}. ${heading(j.title, `Pekerjaan ${i + 1}`)}\n\n${normalizeModelText(j.text)}`,
      )
      .join("\n\n"),
    supportedBy: plan.jobs.flatMap((j) => j.supported_by),
    limitedBy: [],
    tables: [],
    restyle: true,
  });
  fromPlan("jangan_dulu", TAIL_SECTIONS[1].heading, []);
  out.push(
    plan.attachments.length
      ? {
          key: "lampiran",
          heading: "Lampiran siap pakai",
          plain: plan.attachments
            .map(
              (a, i) =>
                `### Lampiran ${"ABC"[i]}. ${heading(a.title, "Lampiran")}\n\n${normalizeModelText(a.text)}`,
            )
            .join("\n\n"),
          supportedBy: [],
          limitedBy: [],
          tables: [],
          restyle: true,
        }
      : {
          key: "lampiran",
          heading: "Lampiran siap pakai",
          plain: "Laporan ini tidak memuat lampiran.",
          supportedBy: [],
          limitedBy: [],
          tables: [],
          restyle: false,
        },
  );
  out.push({
    key: "batas",
    heading: "Batas laporan ini",
    plain: plan.limits
      .map((l) => `- ${l.replace(/\s+/g, " ").trim()}`)
      .join("\n"),
    supportedBy: [],
    limitedBy: [],
    tables: ["TB4"],
    restyle: false,
  });
  return out;
}

/** The founder's taste and the content rules (from the writer's
 * specification used for the Estetika and Lentera reports). */
export const WRITER_SYSTEM = `Anda menulis ulang satu bagian laporan Nuave supaya enak dibaca. Pembacanya pemilik klinik gigi di Indonesia yang cerdas, sibuk, dan tidak teknis. Ia membayar Rp249.000 untuk laporan ini. Ia ingin merasa dijelaskan oleh orang Indonesia yang pandai bercerita, bukan membaca terjemahan atau laporan riset.

Selera pendiri (paling penting untuk gaya):
- Satu pesan per kalimat. Kalimat yang menumpuk beberapa pesan bikin orang berpikir keras.
- Kalimat harus saling menyambung. Pakai kata sambung dan pembuka yang membuat alur, seperti "Beginilah cara kami mengujinya.", "Lain ceritanya ketika...", "Mungkin Anda bertanya...", "Kabar baiknya...", "Namun...", dan "Kami pun mencoba...".
- Tidak ada keterangan ganda, misalnya "kadang" bersama "tidak selalu". Pilih salah satu.
- Angka, bukan kata kabur.
- Tanpa titik dua di tengah kalimat (boleh untuk mengantar daftar butir). Tanpa tanda pisah panjang. Tanpa kiasan berlebihan.
- Sapa pembaca dengan "Anda". Sebut Nuave dengan "kami".

Contoh paragraf yang disukai pendiri (klinik rekaan, faktanya jangan dipakai):
> Beginilah cara kami mengujinya. Kami menyiapkan 3 pertanyaan seputar harga, misalnya "harga pasang behel di Jakarta berapa". Dalam pertanyaan itu, kami sengaja tidak menyebut nama klinik tertentu mana pun. Tujuannya, kami ingin melihat klinik mana yang muncul saat orang bertanya tanpa punya klinik tertentu di kepala.
> Lain ceritanya ketika pertanyaan menyebut nama Lentera langsung. Untuk pertanyaan "berapa harga pasang behel di Lentera Dental", ChatGPT menyebut harga behel Lentera. Angkanya cocok dengan website Anda.

Aturan isi (tidak boleh dilanggar):
1. Tulis hanya makna dari teks sumber. Jangan menambah fakta, angka, nama, sebab, saran, ramalan, janji hasil, atau dugaan tentang pikiran pasien. Jangan menghapus fakta, batas, atau pengecualian.
2. Setiap angka disalin persis dari teks sumber, beserta satuannya.
3. Sebut sumber dengan tepat ("ChatGPT", "ringkasan AI Google", "peta Google", "hasil biasa Google", "website Anda", "profil bisnis di Google"). Jangan menulis "AI" atau "Google" saja.
4. Batas seperti "pertanyaan yang tidak menyebut nama klinik tertentu" wajib tetap ada. Kekuatan klaim harus sama. Penilaian tetap ditulis sebagai penilaian, dugaan tetap sebagai dugaan beserta hal yang melemahkannya.
5. Kutipan dalam tanda petik disalin persis. Isian dalam kurung siku dipertahankan.
6. Pertahankan judul kecil yang diawali ### dan daftar butir atau bernomor bila ada.

Keluarkan hanya teks bagian itu, tanpa judul bagian dan tanpa penjelasan lain.`;

export function writerPrompt(
  section: DocSection,
  claims: string,
  tables: ReportTable[],
): string {
  return [
    `Judul bagian (jangan ditulis ulang): ${section.heading}`,
    "",
    "Teks sumber (tulis ulang ini):",
    section.plain,
    "",
    "Klaim yang menjadi dasarnya (untuk memahami, jangan menambah dari sini):",
    claims,
    ...(tables.length
      ? [
          "",
          "Tabel di bagian ini (dibuat sistem, jangan disalin):",
          ...tables.map((t) => t.markdown),
        ]
      : []),
  ].join("\n");
}

/** The writer's text: a repeated section heading at the top is dropped
 * (the heading is the analyst's), then as `normalizeModelText`. */
export function cleanWriterText(text: string, heading?: string | null): string {
  const lines = text.trim().split("\n");
  const first = lines[0]?.replace(/^#+\s*/, "").trim();
  if (/^#{1,2}\s/.test(lines[0] ?? "") || (heading && first === heading.trim()))
    lines.shift();
  return normalizeModelText(lines.join("\n"));
}

/** Numbers, and "X dari Y" pairs, in the writer's text that its sources do
 * not have. */
export function writerNumberProblems(
  written: string,
  sources: string[],
): string[] {
  const allowed = allowedNumbers(sources);
  const pairs = new Set(sources.flatMap(pairsIn));
  return [
    ...new Set([
      ...numbersIn(written).filter((n) => !allowed.has(n)),
      ...pairsIn(written)
        .filter((p) => !pairs.has(p))
        .map((p) => p.replace("/", " dari ")),
    ]),
  ];
}

/** The section's text with its tables after the first paragraph. */
export function sectionMarkdown(
  s: DocSection,
  text: string,
  tables: Map<string, ReportTable>,
  forChecker = false,
): string {
  const blocks = text.split(/\n\s*\n/);
  const tableBlocks = s.tables
    .filter((id) => tables.has(id))
    .map((id) => (forChecker ? `{{TABEL:${id}}}` : tables.get(id)!.markdown));
  const body =
    s.key === "batas"
      ? [
          ...blocks,
          ...(tableBlocks.length
            ? ["Tabel lengkap per pertanyaan:", ...tableBlocks]
            : []),
        ]
      : [blocks[0], ...tableBlocks, ...blocks.slice(1)];
  return [s.heading ? `## ${s.heading}` : null, ...body]
    .filter(Boolean)
    .join("\n\n");
}

export function assemble(
  sections: DocSection[],
  texts: Map<string, string>,
  tables: Map<string, ReportTable>,
  forChecker = false,
): string {
  return sections
    .map((s) =>
      sectionMarkdown(s, texts.get(s.key) ?? s.plain, tables, forChecker),
    )
    .join("\n\n");
}
