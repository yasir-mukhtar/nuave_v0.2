/**
 * Spec 032 R-08 (PR E2): the assembly of a `fakta` report, called only
 * through `periksa` at the `rakit` stage. Code writes everything that is a
 * number or a copy of the data, from the fact book and the evidence table of
 * the frozen case:
 *
 * - `[[tabel:pertanyaan]]`: the result per question (ChatGPT and Ringkasan
 *   AI Google, "tidak muncul" when no overview showed);
 * - `[[tabel:merek]]`: the brands named for unnamed questions;
 * - `[[tabel:situs]]`: the sites ChatGPT cited for unnamed questions;
 * - `[[ringkasan-ai-google:G-…]]`: the AI Overview mock-up of that answer;
 * - Lampiran A: how the audit ran, the name forms counted (R-03), the data
 *   that could not be fetched (R-16, fixed sentences) and the limits;
 * - Lampiran B: every question and answer, from the evidence table.
 *
 * The writer's own appendices are replaced. A marker code does not know
 * holds the report (an unknown reference).
 */
import {
  countingRuleOf,
  lookupFact,
  type Fact,
  type FactBook,
} from "./fact-book";
import type { RefProblem } from "./fact-refs";
import type { NameFormsRecord } from "./name-forms";
import { QUESTION_ORDER } from "./recipe-evidence";
import { OVERVIEW_MARKER, type OverviewMock } from "./recipe-report";
import { pageText } from "./answer-text";
import type { Ask, ChatgptRaw, GoogleRaw, ReportQuestion } from "./count";

export type KasusRakit = {
  clinic: string;
  area: string;
  questions: ReportQuestion[];
  /** R-03: the name forms record; null when there is none. */
  nameForms: (NameFormsRecord & { dropped?: number }) | null;
  /** "5 Desember 2026": the day the answers were asked. */
  askedOn: string;
  /** The frozen answers, so Lampiran B and the mock-up show each answer
   * as a reader saw it, link labels in place. Without them the evidence
   * table's text (labels removed, R-01) is shown. Never used to check. */
  jawaban?: { chatgpt: Ask<ChatgptRaw>[]; google: Ask<GoogleRaw>[] };
};

/** An answer as a reader saw it: the evidence table's cleaning, with link
 * labels kept in place (`pageText`). */
function shown(id: string, book: FactBook, kasus: KasusRakit): string {
  const row = book.evidence[id];
  if (!row || row.status !== "terambil") return "";
  const [kind, code, repeat] = id.split("-");
  const find = <T>(list: Ask<T>[] | undefined) =>
    list?.find((a) => a.code === code && a.repeat === Number(repeat))?.result;
  if (kind === "C") {
    const r = find(kasus.jawaban?.chatgpt);
    if (r) return pageText(r.markdown);
  }
  if (kind === "G") {
    const r = find(kasus.jawaban?.google);
    const md = (r?.items ?? [])
      .filter((i) => i.type === "ai_overview")
      .map((i) => i.markdown ?? "")
      .join("\n");
    if (md.trim()) return pageText(md);
  }
  return row.text;
}

export type RakitResult = {
  title: string;
  markdown: string;
  overview: OverviewMock | null;
  problems: Array<
    (RefProblem | { kind: "section"; name: string }) & { where?: string }
  >;
};

const TABLE_MARKER = /\[\[tabel:([a-z]+)\]\]/g;
const OVERVIEW_REF = /\[\[ringkasan-ai-google:([A-Z]-[A-Z0-9]+-\d+)\]\]/g;
const APPENDIX = /^#{1,3}[ \t]*(?:\d+\.[ \t]*)?Lampiran\b/m;

const xy = (f: Fact | undefined) =>
  !f ? "-" : f.y === 0 ? "tidak muncul" : `${f.x} dari ${f.y}`;

function ordered(questions: ReportQuestion[]): ReportQuestion[] {
  const rank = (c: string) => {
    const i = QUESTION_ORDER.indexOf(c);
    return i < 0 ? QUESTION_ORDER.length : i;
  };
  return [...questions].sort((a, b) => rank(a.code) - rank(b.code));
}

/** One cell: "x dari y", with the answers that could not be fetched. */
function cell(book: FactBook, engine: "chatgpt" | "google", code: string) {
  const f = book.facts[`${engine}.${code}.sendiri`];
  const failed = book.facts[`${engine}.${code}.tidak_terambil`];
  if (failed && failed.x > 0 && failed.x === failed.y) return "tidak terambil";
  const base = xy(f);
  return failed && failed.x > 0 ? `${base} (${failed.x} tidak terambil)` : base;
}

/** The question table's groups: each cohort's questions in order (its
 * total row follows them). */
function questionGroups(questions: ReportQuestion[]) {
  return (
    [
      [false, "Pertanyaan tanpa nama klinik", "tanpa_nama"],
      [true, "Pertanyaan yang menyebut nama klinik", "bernama"],
    ] as const
  )
    .map(([named, label, cohort]) => ({
      label,
      cohort,
      qs: ordered(questions.filter((q) => q.named === named)),
    }))
    .filter((g) => g.qs.length);
}

function questionTable(book: FactBook, kasus: KasusRakit): string {
  const out: string[] = [];
  for (const { label, cohort, qs } of questionGroups(kasus.questions)) {
    out.push(
      `**${label}**`,
      "",
      "| Pertanyaan | ChatGPT | Ringkasan AI Google |",
      "|---|---|---|",
      ...qs.map(
        (q) =>
          `| ${q.text.replace(/\|/g, "/")} | ${cell(book, "chatgpt", q.code)} | ${cell(book, "google", q.code)} |`,
      ),
      `| **Semua ${label.toLowerCase()}** | **${xy(book.facts[`chatgpt.${cohort}.sendiri`])}** | **${xy(book.facts[`google.${cohort}.sendiri`])}** |`,
      "",
    );
  }
  out.push(
    "ChatGPT: disebut di berapa dari jawaban yang kami terima. Ringkasan AI Google: disebut di berapa dari kali Ringkasan AI Google muncul.",
  );
  return out.join("\n");
}

/** The brand table's rows: up to eight brands, most named by ChatGPT
 * first. */
function brandRows(book: FactBook) {
  return (book.known?.merek ?? [])
    .map((b) => ({
      brand: b,
      cgKey: `chatgpt.tanpa_nama.merek:${b}`,
      aoKey: `google.tanpa_nama.merek:${b}`,
      cg: lookupFact(book, `chatgpt.tanpa_nama.merek:${b}`),
      ao: lookupFact(book, `google.tanpa_nama.merek:${b}`),
    }))
    .filter((r) => (r.cg?.x ?? 0) + (r.ao?.x ?? 0) > 0)
    .sort(
      (a, b) =>
        (b.cg?.x ?? 0) - (a.cg?.x ?? 0) || a.brand.localeCompare(b.brand),
    )
    .slice(0, 8);
}

function brandTable(book: FactBook, kasus: KasusRakit): string {
  return [
    "| Klinik | ChatGPT | Ringkasan AI Google |",
    "|---|---|---|",
    `| **${kasus.clinic} (klinik Anda)** | **${xy(book.facts["chatgpt.tanpa_nama.sendiri"])}** | **${xy(book.facts["google.tanpa_nama.sendiri"])}** |`,
    ...brandRows(book).map((r) => `| ${r.brand} | ${xy(r.cg)} | ${xy(r.ao)} |`),
    "",
    "Hanya pertanyaan yang tidak menyebut nama klinik.",
  ].join("\n");
}

/** The site table's rows: up to ten sites, most cited first. */
function siteRows(book: FactBook) {
  return (book.known?.situs.chatgpt ?? [])
    .map((host) => ({
      host,
      key: `chatgpt.tanpa_nama.situs:${host}`,
      f: lookupFact(book, `chatgpt.tanpa_nama.situs:${host}`),
    }))
    .filter((r) => (r.f?.x ?? 0) > 0)
    .sort(
      (a, b) => (b.f?.x ?? 0) - (a.f?.x ?? 0) || a.host.localeCompare(b.host),
    )
    .slice(0, 10);
}

function siteTable(book: FactBook): string {
  return [
    "| Situs | Dikutip ChatGPT |",
    "|---|---|",
    ...siteRows(book).map((r) => `| ${r.host} | ${xy(r.f)} |`),
    `| Tanpa kutipan situs | ${xy(book.facts["chatgpt.tanpa_nama.tanpa_situs"])} |`,
    "",
    "Hanya pertanyaan yang tidak menyebut nama klinik.",
  ].join("\n");
}

/** One "x dari y" cell of a code-made report table, with its fact. */
export type SelTabel = {
  /** The table, as its report marker names it (`[[tabel:…]]`). */
  tabel: "pertanyaan" | "merek" | "situs";
  baris: string;
  kolom: string;
  key: string;
  /** The cell as the report prints it. */
  nilai: string;
  fact: Fact;
};

/**
 * Spec 032 AC-07 (Fable, PR #270 2b): every "x dari y" cell of the three
 * code-made tables, from the same rows the tables print, in the report's
 * order. A cell that prints "tidak muncul", "tidak terambil" or "-" is not
 * a count and is left out.
 */
export function selTabel(
  book: FactBook,
  kasus: Pick<KasusRakit, "clinic" | "questions">,
  tables: ReadonlyArray<SelTabel["tabel"]> = ["pertanyaan", "merek", "situs"],
): SelTabel[] {
  const out: SelTabel[] = [];
  const push = (
    tabel: SelTabel["tabel"],
    baris: string,
    kolom: string,
    key: string,
    nilai: string,
    fact: Fact | undefined,
  ) => {
    if (fact && fact.y > 0 && /^\d+ dari \d+/.test(nilai))
      out.push({ tabel, baris, kolom, key, nilai, fact });
  };
  const engines = [
    ["chatgpt", "ChatGPT"],
    ["google", "Ringkasan AI Google"],
  ] as const;
  if (tables.includes("pertanyaan"))
    for (const { label, cohort, qs } of questionGroups(kasus.questions)) {
      for (const q of qs)
        for (const [engine, kolom] of engines) {
          const key = `${engine}.${q.code}.sendiri`;
          push(
            "pertanyaan",
            `${label}: ${q.text}`,
            kolom,
            key,
            cell(book, engine, q.code),
            book.facts[key],
          );
        }
      for (const [engine, kolom] of engines) {
        const key = `${engine}.${cohort}.sendiri`;
        const f = book.facts[key];
        push(
          "pertanyaan",
          `Semua ${label.toLowerCase()}`,
          kolom,
          key,
          xy(f),
          f,
        );
      }
    }
  if (tables.includes("merek")) {
    for (const [engine, kolom] of engines) {
      const key = `${engine}.tanpa_nama.sendiri`;
      const f = book.facts[key];
      push("merek", `${kasus.clinic} (klinik Anda)`, kolom, key, xy(f), f);
    }
    for (const r of brandRows(book)) {
      push("merek", r.brand, "ChatGPT", r.cgKey, xy(r.cg), r.cg);
      push("merek", r.brand, "Ringkasan AI Google", r.aoKey, xy(r.ao), r.ao);
    }
  }
  if (tables.includes("situs")) {
    for (const r of siteRows(book))
      push("situs", r.host, "Dikutip ChatGPT", r.key, xy(r.f), r.f);
    const key = "chatgpt.tanpa_nama.tanpa_situs";
    const f = book.facts[key];
    push("situs", "Tanpa kutipan situs", "Dikutip ChatGPT", key, xy(f), f);
  }
  return out;
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The names the mock-up highlights: the forms classed as this clinic. */
function highlight(kasus: KasusRakit): string {
  const names = [
    ...new Set(
      (kasus.nameForms?.classes ?? [])
        .filter((c) => c.class === "klinik_ini")
        .map((c) => c.name.trim())
        .filter(Boolean),
    ),
  ].sort((a, b) => b.length - a.length);
  const list = names.length ? names : [kasus.clinic];
  return `(?:${list.map((n) => escapeRe(n).replace(/\s+/g, "\\s+")).join("|")})`;
}

function overviewOf(
  id: string,
  book: FactBook,
  kasus: KasusRakit,
): OverviewMock | null {
  const row = book.evidence[id];
  if (!row || row.kind !== "google" || row.status !== "terambil") return null;
  const code = id.split("-")[1];
  const paragraphs = tidy(shown(id, book, kasus))
    .split(/\n\s*\n/)
    // The mock-up shows bold only: single-star emphasis goes (Fable, PR #264).
    .map((p) =>
      p.replace(/(?<![*\w])\*(?!\*)([^*\n]+?)\*(?![*\w])/g, "$1").trim(),
    )
    .filter((p) => p && !/Telepon|Rute|^-{3,}$|\(\d+(\.\d)?K\)/.test(p))
    .slice(0, 3);
  if (!paragraphs.length) return null;
  return {
    query: kasus.questions.find((q) => q.code === code)?.text ?? "",
    paragraphs,
    highlight: highlight(kasus),
  };
}

/**
 * Lampiran A's "Cara menghitung", for the counting rule the book was
 * counted with (`COUNTING_RULE` in fact-book.ts). An order resumed or
 * assembled again after a deploy reuses its saved book: a book counted
 * before the rule of 7 December 2026 keeps the sentence it was counted
 * under, word for word as it was printed then. The new sentence states
 * the rule's limit (`linkInSentence`): a link needs two words besides it
 * in its sentence part, so "Kunjungi [Nirmala Dental]." does not count.
 */
function caraMenghitung(book: FactBook, clinic: string): string {
  if (countingRuleOf(book) < 2)
    return '- **Cara menghitung.** "Disebut" berarti salah satu bentuk nama di bawah muncul di teks jawaban. Alamat situs dan judul tautan tidak dihitung sebagai sebutan. Kartu klinik di samping jawaban ChatGPT dan peta Google dihitung terpisah. Merek pesaing dihitung dengan cara yang sama.';
  return `- **Cara menghitung.** "Disebut" berarti salah satu bentuk nama di bawah muncul di kalimat jawaban. Nama yang ditulis sebagai teks tautan di dalam kalimat jawaban juga dihitung, termasuk di akhir kalimat, asalkan bagian kalimatnya memuat paling sedikit dua kata selain nama itu. Jadi, nama yang menjadi tautan dalam "Kunjungi ${clinic}." tidak dihitung. Label sumber yang berdiri sendiri, misalnya di baris "Sumber" atau sebagai rujukan sesudah kalimat selesai, tidak dihitung. Alamat situs juga tidak dihitung. Kartu klinik di samping jawaban ChatGPT dan peta Google dihitung terpisah. Merek pesaing dihitung dengan cara yang sama.`;
}

/** Lampiran A: how the audit ran, the name forms and the fetch limits. */
function appendixA(book: FactBook, kasus: KasusRakit): string {
  const rows = Object.values(book.evidence);
  const cg = rows.filter((r) => r.kind === "chatgpt");
  const ao = rows.filter((r) => r.kind === "google");
  const named = kasus.questions.filter((q) => q.named).length;
  const rounds = Math.max(1, ...cg.map((r) => Number(r.id.split("-")[2]) || 1));
  const forms = kasus.nameForms?.classes ?? [];
  const own = [
    ...new Set(
      forms.filter((c) => c.class === "klinik_ini").map((c) => c.name),
    ),
  ].sort();
  const other = [
    ...new Set(
      forms
        .filter((c) => c.class === "cabang_lain" || c.class === "klinik_lain")
        .map((c) => c.name),
    ),
  ].sort();
  const failedCg = cg.filter((r) => r.status === "gagal").length;
  const failedAo = ao.filter((r) => r.status === "gagal").length;
  const failedPages = rows.filter(
    (r) => r.kind === "halaman" && r.status === "gagal",
  );
  const failedProfiles = rows.filter(
    (r) => r.kind === "profil" && r.status === "gagal",
  );
  const limits: string[] = [];
  if (failedCg)
    limits.push(
      `- ${failedCg} jawaban ChatGPT gagal diambil. Jawaban itu tidak masuk hitungan mana pun.`,
    );
  if (failedAo)
    limits.push(
      `- ${failedAo} pencarian Google gagal diambil. Pencarian itu tidak masuk hitungan mana pun.`,
    );
  for (const p of failedPages)
    limits.push(
      `- ${p.label.replace(/^halaman situs /, "Halaman ")} gagal dibuka, jadi tidak kami baca.`,
    );
  for (const p of failedProfiles)
    limits.push(
      `- ${p.label.replace(/^profil Google /, "Profil Google ")} gagal diambil, jadi tidak kami baca.`,
    );
  const shown = ao.filter((r) => r.status === "terambil").length;
  return [
    "## Lampiran A. Cara kerja audit ini dan batasannya",
    "",
    `- **Pertanyaan.** Audit ini memakai ${kasus.questions.length} pertanyaan berbahasa Indonesia. ${kasus.questions.length - named} pertanyaan tidak menyebut nama klinik, sama seperti cara pasien baru bertanya. ${named} pertanyaan menyebut nama ${kasus.clinic}.`,
    `- **ChatGPT.** Setiap pertanyaan diajukan ${rounds} kali ke ChatGPT, karena jawabannya bisa berubah dari satu kali tanya ke kali berikutnya. Kami menerima ${cg.length - failedCg} jawaban.`,
    `- **Ringkasan AI Google.** Ringkasan AI Google tidak selalu muncul. Dari ${ao.length - failedAo} pencarian Google, Ringkasan AI Google muncul ${shown} kali.`,
    caraMenghitung(book, kasus.clinic),
    `- **Tanggal.** Semua jawaban AI diambil pada ${kasus.askedOn}.`,
    "",
    `### Bentuk nama yang dihitung sebagai ${kasus.clinic}`,
    "",
    ...(own.length ? own : [kasus.clinic]).map((n) => `- ${n}`),
    "",
    ...(other.length
      ? [
          "Bentuk nama berikut ditemukan di jawaban, tetapi tidak dihitung karena menunjuk cabang atau klinik lain:",
          "",
          ...other.map((n) => `- ${n}`),
          "",
        ]
      : []),
    "### Data yang gagal diambil",
    "",
    ...(limits.length
      ? limits
      : [
          "- Semua jawaban, halaman, dan profil yang kami minta berhasil diambil.",
        ]),
    "",
    "### Batas yang perlu Anda ingat",
    "",
    "- Semua jawaban diambil pada satu hari. Jawaban AI berubah dari hari ke hari.",
    "- Peta Google bergantung pada lokasi orang yang mencari. Audit ini memakai satu lokasi pencarian.",
    "- Alasan di bagian temuan adalah penilaian dari bukti tidak langsung. Data ini menunjukkan pola, tidak membuktikan sebab.",
    "- Kami hanya membaca apa yang terbuka untuk umum. Kami tidak punya akses ke data internal klinik, seperti kunjungan situs atau janji temu.",
    '- Kami membaca teks halaman dan teks alternatif gambar, tetapi tidak membaca tulisan di dalam gambar, misalnya isi poster promo. Bila laporan ini menyebut sesuatu "tidak tertulis", artinya tidak tertulis sebagai teks di halaman yang kami baca.',
    "- Laporan ini tidak menilai kualitas layanan klinik mana pun.",
    "- Laporan ini tidak menjanjikan hasil yang pasti.",
  ].join("\n");
}

/** Headings in an answer become bold lines; separators go. */
function tidy(text: string): string {
  return (
    text
      .split("\n")
      .filter((l) => !/^\s*-{3,}\s*$/.test(l))
      .map((l) => {
        const h = /^\s*#+\s*(.*)$/.exec(l);
        return h && h[1].trim() ? `**${h[1].trim().replace(/\*/g, "")}**` : l;
      })
      .join("\n")
      .replace(/[ \t]{2,}/g, " ")
      // A removed link leaves a space before its punctuation ("Alodokter .").
      .replace(/[ \t]+([.,;:!?)])/g, "$1")
      .replace(/\n{3,}/g, "\n\n")
      .trim()
  );
}

/** Lampiran B: every question and answer per round, from the evidence
 * table (the same texts the quotes are checked against). */
function appendixB(book: FactBook, kasus: KasusRakit): string {
  const qs = ordered(kasus.questions);
  const rows = Object.values(book.evidence);
  const rounds = Math.max(
    1,
    ...rows
      .filter((r) => r.kind === "chatgpt" || r.kind === "google")
      .map((r) => Number(r.id.split("-")[2]) || 1),
  );
  const o = [
    "## Lampiran B. Pertanyaan dan jawaban lengkap, per putaran",
    "",
    `Lampiran ini memuat ${qs.length} pertanyaan beserta jawaban ChatGPT dan Ringkasan AI Google di setiap putaran, seperti yang kami terima pada ${kasus.askedOn}. Satu putaran berarti satu kali setiap pertanyaan diajukan. Tautan dan gambar di dalam jawaban tidak kami tampilkan.`,
    "",
  ];
  for (const [prefix, name] of [
    ["C", "ChatGPT"],
    ["G", "Ringkasan AI Google"],
  ] as const) {
    o.push(`### ${name}`, "");
    for (let p = 1; p <= rounds; p++) {
      o.push(`#### ${name}, putaran ${p}`, "");
      for (const q of qs) {
        const row = book.evidence[`${prefix}-${q.code}-${p}`];
        if (!row) continue;
        o.push(`**Pertanyaan:** ${q.text}`, "");
        if (row.status === "terambil")
          o.push(
            `**${name}:**`,
            "",
            tidy(shown(row.id, book, kasus)) || "(jawaban kosong)",
          );
        else if (row.status === "tidak_muncul")
          o.push("Ringkasan AI Google tidak muncul untuk pencarian ini.");
        else o.push("Jawaban ini gagal diambil.");
        o.push("", "---", "");
      }
    }
  }
  return o.join("\n");
}

/** Assembles the filled text into the saved report. */
export function rakit(
  filled: string,
  book: FactBook,
  kasus: KasusRakit,
): RakitResult {
  const problems: RakitResult["problems"] = [];
  // The writer's own appendices go; code writes both.
  const at = filled.search(APPENDIX);
  let body = (at >= 0 ? filled.slice(0, at) : filled).trimEnd();
  if (!/\[\[tabel:pertanyaan\]\]/.test(body))
    problems.push({ kind: "section", name: "tabel hasil per pertanyaan" });
  body = body.replace(TABLE_MARKER, (m, name: string) => {
    if (name === "pertanyaan") return questionTable(book, kasus);
    if (name === "merek") return brandTable(book, kasus);
    if (name === "situs") return siteTable(book);
    problems.push({ kind: "unknown", key: m, where: m });
    return "";
  });
  let overview: OverviewMock | null = null;
  body = body.replace(OVERVIEW_REF, (m, id: string) => {
    const mock = overview ? null : overviewOf(id, book, kasus);
    if (!overview && mock) {
      overview = mock;
      return OVERVIEW_MARKER;
    }
    problems.push({ kind: "unknown", key: m, where: m });
    return "";
  });
  // Any other double-bracket marker is unknown to code.
  // (`renderRefs` already reported its own `[[?…]]`, `[[penyebut-nol:…]]`
  // and `[[belum-pasti:…]]`: Fable, PR #264 round 4.)
  for (const m of body.matchAll(
    /\[\[(?!ringkasan-ai-google\]\]|\?|penyebut-nol:|belum-pasti:)[^\]\n]*\]\]/g,
  ))
    problems.push({ kind: "unknown", key: m[0], where: m[0] });
  const title =
    /^#\s+(.+)$/m.exec(body)?.[1]?.trim() ??
    `AI Visibility Report · ${kasus.clinic} · ${kasus.area}`;
  if (!/^#\s+/m.test(body)) body = `# ${title}\n\n${body}`;
  const markdown = `${body}\n\n${appendixA(book, kasus)}\n\n---\n\n${appendixB(book, kasus)}\n`;
  return { title, markdown, overview, problems };
}
