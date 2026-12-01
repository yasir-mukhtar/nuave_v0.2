/**
 * Spec 030 R-02, R-18: the report document from the fact catalog and the
 * accepted units. Every factual sentence is the code rendering of a fact
 * (`facts.ts`); interpretations, the priority and the jobs are the units'
 * text with their slots filled. The sections keep Spec 029's order and the
 * code-made tables; the writer (FlashX) may restyle the sections marked
 * `restyle`, and its fallback is this plain text.
 */
import type { Fact } from "./facts";
import type { DocSection } from "./report-doc";
import { jobParagraph } from "./rules";
import { fillSlots } from "./slots";
import type { Units } from "./units";

export type DocInputs = {
  clinic: string;
  area: string;
  /** "1 Desember 2026". */
  date: string;
  facts: Fact[];
  units: Units;
};

const section = (
  key: string,
  heading: string | null,
  plain: string,
  opts: Partial<Pick<DocSection, "tables" | "restyle" | "supportedBy">> = {},
): DocSection => ({
  key,
  heading,
  plain,
  supportedBy: opts.supportedBy ?? [],
  limitedBy: [],
  tables: opts.tables ?? [],
  restyle: opts.restyle ?? true,
});

/** The facts of one part of the report, as code renders them; facts about
 * one question stay in the tables. */
function factText(facts: Fact[], keep: (f: Fact) => boolean): string {
  return facts
    .filter((f) => !f.question && keep(f))
    .map((f) => f.text)
    .join(" ");
}

export function neutralTitle(clinic: string, area: string): string {
  return `Bagaimana ChatGPT dan Google menampilkan ${clinic} di ${area}`;
}

export function unitsDoc(input: DocInputs): DocSection[] {
  const { facts, units } = input;
  const map = new Map(facts.map((f) => [f.id, f]));
  const fill = (t: string) => fillSlots(t, map);
  const byId = new Map(units.findings.map((f) => [f.id, f]));
  const top = units.priority ? byId.get(units.priority.finding) : undefined;
  const ranked = [...units.findings].sort((a, b) => a.rank - b.rank);
  const main = ranked.slice(0, 5);
  const small = ranked.slice(5);
  const read = facts.find((f) => f.measure === "halaman dibaca");
  const fallback = "Tidak ada temuan untuk bagian ini.";

  const out: DocSection[] = [
    section(
      "pembuka",
      null,
      `# ${neutralTitle(input.clinic, input.area)}\n\nDiperiksa ${input.date} · Disusun oleh Nuave`,
      { restyle: false },
    ),
    section(
      "ringkasan",
      "Ringkasan satu halaman",
      [
        top && units.priority
          ? `${fill(top.title)}. ${fill(units.priority.why)}`
          : "",
        "Yang sebaiknya Anda kerjakan:",
        units.jobs.map((j, i) => `${i + 1}. ${fill(j.title)}`).join("\n"),
        `Laporan ini tidak menjanjikan hasil. Semua data diambil pada ${input.date}.`,
      ]
        .filter(Boolean)
        .join("\n\n"),
      {
        supportedBy: [
          ...(units.priority?.evidence ?? []),
          ...(top?.evidence ?? []),
          ...units.jobs.flatMap((j) => j.evidence),
        ],
      },
    ),
    section(
      "klinik",
      "Klinik yang kami periksa",
      factText(facts, (f) => f.source === "website Anda") || fallback,
    ),
    section(
      "contoh",
      "Cara kami memeriksa",
      factText(facts, (f) => f.source === "metode") || fallback,
      { restyle: false },
    ),
    section(
      "chatgpt",
      "Pertanyaan tanpa menyebut nama klinik tertentu, di ChatGPT",
      factText(
        facts,
        (f) => f.source === "ChatGPT" && f.cohort === "tanpa-nama",
      ) || fallback,
      { tables: ["TB1"] },
    ),
    section(
      "google",
      "Pertanyaan tanpa menyebut nama klinik tertentu, di Google",
      factText(
        facts,
        (f) =>
          ["ringkasan AI Google", "peta Google", "hasil biasa Google"].includes(
            f.source,
          ) && f.cohort === "tanpa-nama",
      ) || fallback,
    ),
    section(
      "pencarian",
      "Pencarian nama klinik di Google",
      factText(facts, (f) => f.source === "volume pencarian Google") ||
        fallback,
      { tables: ["TB5"] },
    ),
    section(
      "pesaing",
      "Klinik yang paling sering disebut",
      factText(facts, (f) => f.source === "profil bisnis di Google") ||
        fallback,
      { tables: ["TB2", "TB6"] },
    ),
    section(
      "bernama",
      "Pertanyaan yang menyebut nama klinik",
      factText(facts, (f) => f.cohort === "bernama") || fallback,
    ),
  ];
  main.forEach((f, i) =>
    out.push(
      section(
        `temuan-${i + 1}`,
        fill(f.title),
        [fill(f.meaning), ...f.limits.map(fill)].join("\n\n"),
        { supportedBy: [...f.evidence, ...f.contrary] },
      ),
    ),
  );
  out.push(
    section(
      "hal_kecil",
      "Hal kecil lainnya",
      small.length
        ? small.map((f) => `- ${fill(f.title)}. ${fill(f.meaning)}`).join("\n")
        : "Tidak ada hal kecil lain yang perlu dicatat.",
      { supportedBy: small.flatMap((f) => [...f.evidence, ...f.contrary]) },
    ),
    section(
      "pekerjaan",
      "Yang dikerjakan pertama, kedua, dan ketiga",
      units.jobs
        .map(
          (j, i) =>
            `### Pekerjaan ${i + 1}. ${fill(j.title)}\n\n${fill(jobParagraph(j))}`,
        )
        .join("\n\n"),
      { supportedBy: units.jobs.flatMap((j) => j.evidence) },
    ),
    section(
      "jangan_dulu",
      "Yang sebaiknya tidak dikerjakan dulu",
      units.not_now.length
        ? units.not_now.map((n) => `- ${fill(n.text)}`).join("\n")
        : "Tidak ada yang perlu ditahan dulu.",
      { supportedBy: units.not_now.flatMap((n) => n.evidence) },
    ),
    section(
      "lampiran",
      "Lampiran siap pakai",
      units.attachments.length
        ? units.attachments
            .slice(0, 3)
            .map(
              (a, i) =>
                `### Lampiran ${"ABC"[i]}. ${fill(a.title)}\n\n${fill(a.text)}`,
            )
            .join("\n\n")
        : "Laporan ini tidak memuat lampiran.",
      {
        restyle: units.attachments.length > 0,
        supportedBy: units.attachments.flatMap((a) => a.evidence),
      },
    ),
    section(
      "batas",
      "Batas laporan ini",
      [
        `- Semua data diambil pada ${input.date}. Jawaban ChatGPT dan Google bisa berubah dari hari ke hari.`,
        `- Kami bertanya ke ChatGPT dari Indonesia dan mencari di Google dari ${input.area} dengan tampilan ponsel. Hasil dari tempat atau perangkat lain bisa berbeda.`,
        read?.of
          ? `- Kami membaca ${read.of} halaman website Anda, tidak semuanya.`
          : "- Kami membaca sebagian halaman website Anda, tidak semuanya.",
        "- Laporan ini tidak mengukur kunjungan ke website atau jumlah pasien.",
      ].join("\n"),
      { tables: ["TB4"], restyle: false },
    ),
  );
  return out;
}
