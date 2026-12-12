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
 * holds the report (an unknown reference). Markdown footnotes are kept
 * whole: their definitions go to the end of the body, numbered in the
 * order the text refers to them.
 *
 * That is the shape Spec 032 approved (`bentuk` "lampiran-a-b", the
 * default). The gold recipe runner asks for "kotak-depan", the founder's
 * pattern of 8 and 10 December 2026 (`aturan-tulis.md` sections 2 and 8):
 * the line "Audit <tanggal>" under the title, the box "Cara kerja audit
 * ini" after the opening and before section 1 (in his words where he gave
 * them), count cells "x dari y jawaban" and "Ringkasan tidak muncul", and
 * one appendix, "Lampiran. Pertanyaan dan jawaban lengkap, per putaran".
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

/** The report's shape (see the module note). */
export type BentukRakit = "lampiran-a-b" | "kotak-depan";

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
   * table's text is shown (every link label taken out; not the counting
   * text, `countBody`). Never used to check. */
  jawaban?: { chatgpt: Ask<ChatgptRaw>[]; google: Ask<GoogleRaw>[] };
  /** Default "lampiran-a-b" (Spec 032 as approved). */
  bentuk?: BentukRakit;
  /** The services the owner wants found more often (the intake), for the
   * example question of the box "Cara kerja audit ini". */
  layanan?: string[];
  /** The days the answers were taken ("5 Desember 2026"), in order and
   * each once, for the box's limits: one day is said as one day, more
   * days are named. Absent: the box says nothing about the days. */
  hariTanya?: string[];
};

/** The heads of the code-made tables, per shape. */
export const KEPALA_TABEL: Record<
  BentukRakit,
  { pertanyaan: string; merek: string; situs: string }
> = {
  "lampiran-a-b": {
    pertanyaan: "| Pertanyaan | ChatGPT | Ringkasan AI Google |",
    merek: "| Klinik | ChatGPT | Ringkasan AI Google |",
    situs: "| Situs | Dikutip ChatGPT |",
  },
  // The brand table has the question tables' heads (the founder, 8
  // December: "Samakan dengan judul kolom di tabel sebelumnya").
  "kotak-depan": {
    pertanyaan:
      "| Pertanyaan | Disebut di ChatGPT | Disebut di Ringkasan AI Google* |",
    merek: "| Klinik | Disebut di ChatGPT | Disebut di Ringkasan AI Google* |",
    situs: "| Situs | Dikutip ChatGPT |",
  },
};

/** The note under each question table and the brand table of
 * "kotak-depan" (the founder's comment of 8 December 2026): the asterisk
 * of the head, explained. */
export const CATATAN_RINGKASAN =
  "*\\*Ringkasan AI Google tidak selalu muncul.*";

/** The box and the one appendix of "kotak-depan". */
export const JUDUL_KOTAK = "## Cara kerja audit ini";
export const JUDUL_LAMPIRAN =
  "## Lampiran. Pertanyaan dan jawaban lengkap, per putaran";

/** An answer as the patient saw it, for display only (Lampiran B and the
 * mock-up): every visible link label kept in place ("Profil dokter dan
 * jadwal"), link targets and bare addresses dropped (`pageText`). The
 * counts read their own text (`answerText`), never this one. */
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
  /** What code changed or put in on its own, in plain words (never a
   * hold): a footnote mark with no text dropped, the date line put in, a
   * box the writer wrote taken out. */
  catatan: string[];
  /** "kotak-depan": the length of the writer's own box text taken out
   * (0 when none, and always 0 in the default shape). */
  kotakDibuang: number;
  /** "kotak-depan": the numbered section of each box heading the writer
   * left inside one, whose heading alone was taken out (review 111 K1:
   * the text under it stays, so the runner holds the report for a look).
   * Always empty in the default shape. */
  kotakDiBagian: string[];
};

const TABLE_MARKER = /\[\[tabel:([a-z]+)\]\]/g;
const OVERVIEW_REF = /\[\[ringkasan-ai-google:([A-Z]-[A-Z0-9]+-\d+)\]\]/g;
const APPENDIX = /^#{1,3}[ \t]*(?:\d+\.[ \t]*)?Lampiran\b/m;
/**
 * A writer's appendix heading in "kotak-depan": H1 to H4 or a line all in
 * bold, in any case, numbered or not (review 108 N3 and second review of PR #280,
 * finding 6: "## LAMPIRAN", "## **Lampiran**", "#### Lampiran" and
 * "**Lampiran**" once stayed). A bold line is one only when it is the
 * appendix's title ("**Lampiran**", "**Lampiran A. …**"), not a label
 * that starts with the word. The default shape keeps `APPENDIX`.
 */
export const LAMPIRAN_PENULIS =
  /^(?:#{1,4}[ \t]*[*_]*[ \t]*(?:\d+\.[ \t]*)?Lampiran\b.*|[ \t]*\*\*[ \t]*(?:\d+\.[ \t]*)?Lampiran(?:[ \t]+[A-Z])?[ \t]*(?:[.:][^*\n]*)?\*\*[ \t]*[.:]?[ \t]*)$/im;

/**
 * Anything that reads as an appendix of the writer's, for READY: the
 * forms `LAMPIRAN_PENULIS` cuts, and also an H5 or H6 "Lampiran" and an
 * "Appendix" (review 111 K7), which the assembly leaves alone.
 */
export const LAMPIRAN_MIRIP =
  /^(?:#{1,6}[ \t]*[*_]*[ \t]*(?:\d+\.[ \t]*)?(?:Lampiran|Appendix)\b.*|[ \t]*\*\*[ \t]*(?:\d+\.[ \t]*)?(?:Lampiran|Appendix)(?:[ \t]+[A-Z])?[ \t]*(?:[.:][^*\n]*)?\*\*[ \t]*[.:]?[ \t]*)$/im;

type Engine = "chatgpt" | "google";

const xy = (f: Fact | undefined) =>
  !f ? "-" : f.y === 0 ? "tidak muncul" : `${f.x} dari ${f.y}`;

/** A count cell as the shape prints it. "kotak-depan" (the founder, 8
 * December 2026): "5 dari 5 jawaban", readable without the column head,
 * and "Ringkasan tidak muncul" where no AI Overview showed. */
function xyBentuk(
  f: Fact | undefined,
  engine: Engine,
  bentuk: BentukRakit,
): string {
  if (bentuk === "lampiran-a-b" || !f) return xy(f);
  if (f.y === 0)
    return engine === "google" ? "Ringkasan tidak muncul" : "tidak ada jawaban";
  return `${f.x} dari ${f.y} jawaban`;
}

function ordered(questions: ReportQuestion[]): ReportQuestion[] {
  const rank = (c: string) => {
    const i = QUESTION_ORDER.indexOf(c);
    return i < 0 ? QUESTION_ORDER.length : i;
  };
  return [...questions].sort((a, b) => rank(a.code) - rank(b.code));
}

/** One cell: "x dari y", with the answers that could not be fetched. */
function cell(
  book: FactBook,
  engine: Engine,
  code: string,
  bentuk: BentukRakit = "lampiran-a-b",
) {
  const f = book.facts[`${engine}.${code}.sendiri`];
  const failed = book.facts[`${engine}.${code}.tidak_terambil`];
  if (failed && failed.x > 0 && failed.x === failed.y) return "tidak terambil";
  const base = xyBentuk(f, engine, bentuk);
  return failed && failed.x > 0 ? `${base} (${failed.x} tidak terambil)` : base;
}

/**
 * A group's cell (a total row, the brand and site tables), as `cell` is
 * for one question: in "kotak-depan" "tidak terambil" when every ask of
 * the group failed, never "Ringkasan tidak muncul" (second review of PR #280, finding
 * 1: a failed search is not an absent overview), and with `rinci` the
 * failures after the count. The default shape prints the fact as before.
 */
function selKelompok(
  book: FactBook,
  f: Fact | undefined,
  engine: Engine,
  qs: ReportQuestion[],
  bentuk: BentukRakit,
  rinci = false,
): string {
  if (bentuk === "lampiran-a-b") return xy(f);
  const t = jumlah(book, engine, qs, "tidak_terambil");
  if (t.x > 0 && t.x === t.y) return "tidak terambil";
  const base = xyBentuk(f, engine, bentuk);
  return rinci && t.x > 0 ? `${base} (${t.x} tidak terambil)` : base;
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
  const bentuk = kasus.bentuk ?? "lampiran-a-b";
  const out: string[] = [];
  for (const { label, cohort, qs } of questionGroups(kasus.questions)) {
    out.push(
      `**${label}**`,
      "",
      KEPALA_TABEL[bentuk].pertanyaan,
      "|---|---|---|",
      ...qs.map(
        (q) =>
          `| ${q.text.replace(/\|/g, "/")} | ${cell(book, "chatgpt", q.code, bentuk)} | ${cell(book, "google", q.code, bentuk)} |`,
      ),
      `| **Semua ${label.toLowerCase()}** | **${selKelompok(book, book.facts[`chatgpt.${cohort}.sendiri`], "chatgpt", qs, bentuk, true)}** | **${selKelompok(book, book.facts[`google.${cohort}.sendiri`], "google", qs, bentuk, true)}** |`,
      "",
      ...(bentuk === "kotak-depan" ? [CATATAN_RINGKASAN, ""] : []),
    );
  }
  // "kotak-depan": the cells say "x dari y jawaban" and the note under
  // each table explains the overview, so the legend line is not repeated.
  if (bentuk === "kotak-depan") out.pop();
  else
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
  const bentuk = kasus.bentuk ?? "lampiran-a-b";
  const tanpa = kasus.questions.filter((q) => !q.named);
  const c = (f: Fact | undefined, e: Engine) =>
    selKelompok(book, f, e, tanpa, bentuk);
  return [
    KEPALA_TABEL[bentuk].merek,
    "|---|---|---|",
    `| **${kasus.clinic} (klinik Anda)** | **${c(book.facts["chatgpt.tanpa_nama.sendiri"], "chatgpt")}** | **${c(book.facts["google.tanpa_nama.sendiri"], "google")}** |`,
    ...brandRows(book).map(
      (r) => `| ${r.brand} | ${c(r.cg, "chatgpt")} | ${c(r.ao, "google")} |`,
    ),
    "",
    ...(bentuk === "kotak-depan" ? [CATATAN_RINGKASAN, ""] : []),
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

function siteTable(book: FactBook, kasus: KasusRakit): string {
  const bentuk = kasus.bentuk ?? "lampiran-a-b";
  const tanpa = kasus.questions.filter((q) => !q.named);
  const c = (f: Fact | undefined) =>
    selKelompok(book, f, "chatgpt", tanpa, bentuk);
  return [
    KEPALA_TABEL[bentuk].situs,
    "|---|---|",
    ...siteRows(book).map((r) => `| ${r.host} | ${c(r.f)} |`),
    `| Tanpa kutipan situs | ${c(book.facts["chatgpt.tanpa_nama.tanpa_situs"])} |`,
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
 * order and the report's shape. A cell that prints "tidak muncul",
 * "Ringkasan tidak muncul", "tidak terambil" or "-" is not a count and is
 * left out.
 */
export function selTabel(
  book: FactBook,
  kasus: Pick<KasusRakit, "clinic" | "questions" | "bentuk">,
  tables: ReadonlyArray<SelTabel["tabel"]> = ["pertanyaan", "merek", "situs"],
): SelTabel[] {
  const bentuk = kasus.bentuk ?? "lampiran-a-b";
  const tanpa = kasus.questions.filter((q) => !q.named);
  // The brand and site tables count the questions without the name.
  const c = (f: Fact | undefined, e: Engine) =>
    selKelompok(book, f, e, tanpa, bentuk);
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
  const engines = ["chatgpt", "google"] as const;
  // Each table's own heads ("Disebut di ChatGPT" in "kotak-depan"), in
  // the order of `engines`.
  const kolomDari = (head: string) =>
    head
      .split("|")
      .map((x) => x.replace(/\*/g, "").trim())
      .filter(Boolean)
      .slice(1);
  const kepala = kolomDari(KEPALA_TABEL[bentuk].pertanyaan);
  const kepalaMerek = kolomDari(KEPALA_TABEL[bentuk].merek);
  if (tables.includes("pertanyaan"))
    for (const { label, cohort, qs } of questionGroups(kasus.questions)) {
      for (const q of qs)
        engines.forEach((engine, i) => {
          const key = `${engine}.${q.code}.sendiri`;
          push(
            "pertanyaan",
            `${label}: ${q.text}`,
            kepala[i],
            key,
            cell(book, engine, q.code, bentuk),
            book.facts[key],
          );
        });
      engines.forEach((engine, i) => {
        const key = `${engine}.${cohort}.sendiri`;
        const f = book.facts[key];
        push(
          "pertanyaan",
          `Semua ${label.toLowerCase()}`,
          kepala[i],
          key,
          selKelompok(book, f, engine, qs, bentuk, true),
          f,
        );
      });
    }
  if (tables.includes("merek")) {
    engines.forEach((engine, i) => {
      const key = `${engine}.tanpa_nama.sendiri`;
      const f = book.facts[key];
      push(
        "merek",
        `${kasus.clinic} (klinik Anda)`,
        kepalaMerek[i],
        key,
        c(f, engine),
        f,
      );
    });
    for (const r of brandRows(book)) {
      push("merek", r.brand, kepalaMerek[0], r.cgKey, c(r.cg, "chatgpt"), r.cg);
      push("merek", r.brand, kepalaMerek[1], r.aoKey, c(r.ao, "google"), r.ao);
    }
  }
  if (tables.includes("situs")) {
    for (const r of siteRows(book))
      push("situs", r.host, "Dikutip ChatGPT", r.key, c(r.f, "chatgpt"), r.f);
    const key = "chatgpt.tanpa_nama.tanpa_situs";
    const f = book.facts[key];
    push(
      "situs",
      "Tanpa kutipan situs",
      "Dikutip ChatGPT",
      key,
      c(f, "chatgpt"),
      f,
    );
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

/** The AI Overview mock-up of one saved answer: its question, its first
 * paragraphs and the clinic's name forms to highlight; null when that
 * answer is no AI Overview that showed. Exported for the gold recipe's
 * version (`emas/versi.ts`), which resolves the saved pick once. */
export function overviewOf(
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

/** The name forms counted as this clinic (R-03), and the ones found but
 * left out, under their heading. */
function bentukNama(kasus: KasusRakit): string[] {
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
  return [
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
  ];
}

/** A cell fact summed over a group of questions. */
function jumlah(
  book: FactBook,
  engine: Engine,
  qs: ReportQuestion[],
  name: string,
): { x: number; y: number } {
  let x = 0;
  let y = 0;
  for (const q of qs) {
    const f = book.facts[`${engine}.${q.code}.${name}`];
    if (f) {
      x += f.x;
      y += f.y;
    }
  }
  return { x, y };
}

/** Words of a service that do not tell one service from another. */
const KATA_UMUM = new Set([
  "gigi",
  "klinik",
  "dokter",
  "perawatan",
  "layanan",
  "pasang",
  "yang",
  "dan",
  "atau",
  "untuk",
]);

/**
 * The example question of the box: the first question without the
 * clinic's name (in report order) that names a service the owner wants
 * found more often, as the founder's own example did ("tempat pasang behel
 * di Depok" for a clinic that pushes braces); else the first question
 * without the name.
 */
export function contohPertanyaan(
  kasus: Pick<KasusRakit, "questions" | "layanan">,
): string | null {
  const tanpa = ordered(kasus.questions.filter((q) => !q.named));
  const kata = [
    ...new Set(
      (kasus.layanan ?? [])
        .flatMap((l) => l.toLowerCase().match(/\p{L}{3,}/gu) ?? [])
        .filter((w) => !KATA_UMUM.has(w)),
    ),
  ];
  const cocok = tanpa.find((q) =>
    kata.some((w) =>
      new RegExp(`(?<!\\p{L})${escapeRe(w)}(?!\\p{L})`, "iu").test(q.text),
    ),
  );
  return (cocok ?? tanpa[0])?.text ?? null;
}

/**
 * The box "Cara kerja audit ini" ("kotak-depan"), in the order of
 * `aturan-tulis.md` section 2 and in the founder's words of 10 December
 * 2026 where he gave them: what the audit is for, how often each question
 * was asked, what ChatGPT returned with the arithmetic a reader can check
 * ("14 pertanyaan x 5 kali ditanyakan"), how often the AI Overview showed
 * for each group, how a mention is counted, the name forms, and only the
 * limits that change how the numbers read. No list of what failed to
 * fetch: a failed answer or search is said in one sentence where its
 * number is, because it changes that number. Every number is the fact
 * book's.
 */
export function kotakCaraKerja(book: FactBook, kasus: KasusRakit): string {
  const qs = ordered(kasus.questions);
  const tanpa = qs.filter((q) => !q.named);
  const bernama = qs.filter((q) => q.named);
  /** How often each question was asked, from its own records on both
   * engines (second review of PR #280, finding 1: never the highest round number). */
  const kaliTanya = (list: ReportQuestion[], engines: Engine[]) => [
    ...new Set(
      list.flatMap((q) =>
        engines.map((e) => book.facts[`${e}.${q.code}.tidak_terambil`]?.y ?? 0),
      ),
    ),
  ];
  const kaliSemua = kaliTanya(qs, ["chatgpt", "google"]);
  const contoh = contohPertanyaan(kasus);
  /** Asks (failed ones included), failures, and what came back. */
  const chatgpt = (list: ReportQuestion[]) => {
    const t = jumlah(book, "chatgpt", list, "tidak_terambil");
    return { n: list.length, tanya: t.y, gagal: t.x, terima: t.y - t.x };
  };
  const google = (list: ReportQuestion[]) => {
    const t = jumlah(book, "google", list, "tidak_terambil");
    const m = jumlah(book, "google", list, "muncul");
    return { tanya: t.y, gagal: t.x, kembali: m.y, muncul: m.x };
  };
  const cg = chatgpt(qs);
  const ao = google(qs);
  const kelompok = [
    [tanpa, "tidak menyebut nama klinik"],
    [bernama, "menyebut nama klinik"],
  ] as const;

  const gambaran = [
    `**Gambaran umum.** Untuk mengetahui bagaimana klinik Anda disebut oleh AI, kami menyiapkan ${qs.length} pertanyaan berbahasa Indonesia untuk dikirim ke ChatGPT dan Google.`,
    tanpa.length
      ? ` Sebanyak ${tanpa.length} pertanyaan tidak menyebut nama klinik, sama seperti cara pasien baru bertanya.${contoh ? ` Misalnya, "${contoh}".` : ""}`
      : "",
    bernama.length
      ? ` Sebanyak ${bernama.length} pertanyaan${tanpa.length ? " lainnya" : ""} menyebut nama ${kasus.clinic}.`
      : "",
  ].join("");
  const kali =
    cg.tanya === ao.tanya
      ? `masing-masing ${cg.tanya} kali ke ChatGPT dan Ringkasan AI Google`
      : `${cg.tanya} kali ke ChatGPT dan ${ao.tanya} kali ke Ringkasan AI Google`;
  const berubah =
    "karena jawaban AI bisa berubah dari satu jawaban ke jawaban lainnya";
  const ajukan =
    kaliSemua.length > 1
      ? `Setiap pertanyaan kami ajukan ${Math.min(...kaliSemua)} sampai ${Math.max(...kaliSemua)} kali, ${berubah}. Jadi, kami bertanya ${kali}.`
      : (kaliSemua[0] ?? 1) > 1
        ? `Setiap pertanyaan kami ajukan ${kaliSemua[0]} kali, ${berubah}. Jadi, kami bertanya ${kali}.`
        : `Setiap pertanyaan kami ajukan satu kali. Jadi, kami bertanya ${kali}.`;
  const rinciCg = kelompok
    .filter(([list]) => list.length)
    .map(([list, label]) => {
      const g = chatgpt(list);
      const kaliKelompok = kaliTanya(list, ["chatgpt"]);
      const hitung =
        kaliKelompok.length === 1
          ? `${g.n} pertanyaan x ${kaliKelompok[0]} kali ditanyakan`
          : `${g.tanya} kali ditanyakan`;
      return `${g.terima} jawaban untuk pertanyaan yang ${label} (${hitung}${g.gagal ? `, ${g.gagal} jawaban gagal diambil` : ""})`;
    });
  const bagianChatgpt = `**ChatGPT.** Dari ${cg.tanya} pertanyaan yang kami ajukan, kami menerima ${cg.terima} jawaban dari ChatGPT.${rinciCg.length ? ` Rinciannya, ${rinciCg.join(", dan ")}.` : ""}${cg.gagal ? " Jawaban yang gagal diambil tidak masuk hitungan mana pun." : ""}`;
  // Nothing came back is not "it did not show" (second review of PR #280, finding 1).
  const tanpaHasil = ao.kembali === 0 && ao.gagal > 0;
  // "hanya" only when the overview showed in at most two thirds of the
  // searches that came back. Yasir wrote "hanya muncul 50 kali" of 90
  // (10 December), while "hanya muncul 88 kali" of 90 would mislead.
  const hanya = ao.muncul * 3 <= ao.kembali * 2 ? "hanya " : "";
  const muncul = tanpaHasil
    ? `Semua ${ao.tanya} pencarian Google gagal diambil, jadi kami tidak tahu apakah Ringkasan AI Google muncul.`
    : ao.muncul === 0
      ? `Dari ${ao.kembali} pencarian Google, Ringkasan AI Google tidak muncul sama sekali.`
      : `Dari ${ao.kembali} pencarian Google, Ringkasan AI Google ${hanya}muncul ${ao.muncul} kali.`;
  const bagianGoogle = `**Ringkasan AI Google.** Ringkasan AI Google tidak selalu muncul di hasil pencarian Google. ${muncul}${ao.gagal && !tanpaHasil ? ` Sebanyak ${ao.gagal} pencarian Google gagal diambil dan tidak masuk hitungan mana pun.` : ""}`;
  const rinciAo = kelompok
    .filter(([list]) => list.length)
    .map(([list, label]) => {
      const g = google(list);
      if (g.kembali === 0 && g.gagal > 0)
        return `tidak bisa kami lihat untuk pertanyaan yang ${label}, karena ${g.gagal === 1 ? "pencariannya" : g.gagal === 2 ? "kedua pencariannya" : `semua ${g.gagal} pencariannya`} gagal diambil`;
      return g.muncul > 0
        ? `muncul ${g.muncul} kali dari ${g.kembali} pencarian untuk pertanyaan yang ${label}`
        : `tidak muncul di ${g.kembali} pencarian untuk pertanyaan yang ${label}`;
    });
  // One day only when the records show one day (`hariTanya`).
  const hari = kasus.hariTanya ?? [];
  const hariAmbil =
    hari.length === 1
      ? "Semua jawaban diambil pada satu hari. "
      : hari.length === 2
        ? `Jawaban diambil pada ${hari[0]} dan ${hari[1]}. `
        : hari.length > 2
          ? `Jawaban diambil dari ${hari[0]} sampai ${hari[hari.length - 1]}. `
          : "";
  return [
    JUDUL_KOTAK,
    "",
    `- ${gambaran}`,
    `- ${ajukan}`,
    `- ${bagianChatgpt}`,
    `- ${bagianGoogle}`,
    ...(rinciAo.length > 1 && !tanpaHasil
      ? [`- Rinciannya, Ringkasan AI Google ${rinciAo.join(", dan ")}.`]
      : []),
    '- **Cara menghitung.** "Disebut" berarti salah satu bentuk nama di bawah muncul di jawaban AI. Nama yang ditulis sebagai tautan dalam jawaban juga dihitung.',
    // The founder's words of 11 December 2026: "sesudah kalimat selesai",
    // not "di akhir kalimat". Under the counting rule a link at the end of
    // a sentence counts; only a label after the sentence has ended does not.
    '- Label sumber yang berdiri sendiri, misalnya di baris "Sumber" atau sesudah kalimat selesai, tidak dihitung. Alamat situs juga tidak dihitung.',
    "- Kartu klinik di samping jawaban ChatGPT dan peta Google dihitung terpisah. Merek pesaing dihitung dengan cara yang sama.",
    "",
    ...bentukNama(kasus),
    "### Batasan laporan ini",
    "",
    `- ${hariAmbil}Jawaban AI bisa berubah dari hari ke hari.`,
    "- Peta Google bergantung pada lokasi orang yang mencari. Audit ini memakai satu lokasi pencarian.",
    "- Tidak ada pihak yang bisa menjamin hasil yang pasti dalam jawaban AI, termasuk rekomendasi kami.",
  ].join("\n");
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
    ...bentukNama(kasus),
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

/** Lampiran B ("kotak-depan": the one appendix): every question and
 * answer per round, from the evidence table (the same texts the quotes are
 * checked against). */
function appendixB(
  book: FactBook,
  kasus: KasusRakit,
  judul = "## Lampiran B. Pertanyaan dan jawaban lengkap, per putaran",
): string {
  const qs = ordered(kasus.questions);
  const rows = Object.values(book.evidence);
  const rounds = Math.max(
    1,
    ...rows
      .filter((r) => r.kind === "chatgpt" || r.kind === "google")
      .map((r) => Number(r.id.split("-")[2]) || 1),
  );
  // "kotak-depan": the days the box names (review 111 K2); the default
  // shape keeps its one date.
  const hari = kasus.bentuk === "kotak-depan" ? (kasus.hariTanya ?? []) : [];
  const kapan =
    hari.length === 2
      ? `pada ${hari[0]} dan ${hari[1]}`
      : hari.length > 2
        ? `dari ${hari[0]} sampai ${hari[hari.length - 1]}`
        : `pada ${kasus.askedOn}`;
  const o = [
    judul,
    "",
    `Lampiran ini memuat ${qs.length} pertanyaan beserta jawaban ChatGPT dan Ringkasan AI Google di setiap putaran, seperti yang kami terima ${kapan}. Satu putaran berarti satu kali setiap pertanyaan diajukan. Tautan dan gambar di dalam jawaban tidak kami tampilkan.`,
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

/** A footnote definition ("[^1]: https://…"), with the lines under it
 * that continue it as GFM has them: indented four spaces or a tab, and
 * never a list item (review 108 N4: the next item of a nested list, two
 * spaces in, once moved into the footnote). */
const DEFINISI_KAKI =
  /^[ \t]{0,3}\[\^([^\]\s]+)\]:[ \t]*(.*(?:\n(?: {4}|\t)[ \t]*(?![-*+][ \t]|\d+[.)][ \t])\S.*)*)$/gm;
/** A footnote reference in the text ("…2023.[^1]"). */
const RUJUKAN_KAKI = /\[\^([^\]\s]+)\](?!:)/g;

type Kaki = { label: string; start: number; end: number };

/** The definitions and references of a text, definitions with their
 * block (definitions with only blank lines between them are one block: a
 * writer's part ends with its own). */
function kakiDari(text: string) {
  const defs = [...text.matchAll(DEFINISI_KAKI)].map((m) => ({
    label: m[1],
    isi: m[2].trim(),
    start: m.index!,
    end: m.index! + m[0].length,
    blok: 0,
  }));
  defs.forEach((d, i) => {
    d.blok =
      i === 0
        ? 0
        : defs[i - 1].blok +
          (text.slice(defs[i - 1].end, d.start).trim() ? 1 : 0);
  });
  const refs: Kaki[] = [...text.matchAll(RUJUKAN_KAKI)]
    .filter((m) => !defs.some((d) => m.index! >= d.start && m.index! < d.end))
    .map((m) => ({
      label: m[1],
      start: m.index!,
      end: m.index! + m[0].length,
    }));
  return { defs, refs };
}

/** Each reference's definition of its label in one writer's part: the
 * first one after it, else the nearest one before it. */
function ikatDiBagian<D extends Kaki>(refs: Kaki[], defs: D[]): (D | null)[] {
  return refs.map((r) => {
    const same = defs.filter((d) => d.label === r.label);
    return (
      same.find((d) => d.start > r.start) ??
      [...same].reverse().find((d) => d.start < r.start) ??
      null
    );
  });
}

/** A text with the given spans replaced. */
function ganti(
  text: string,
  cuts: Array<{ start: number; end: number; to: string }>,
): string {
  let out = "";
  let at = 0;
  for (const c of [...cuts].sort((a, b) => a.start - b.start)) {
    out += text.slice(at, c.start) + c.to;
    at = c.end;
  }
  return out + text.slice(at);
}

/**
 * The writer's parts joined into one draft, each part's footnotes bound in
 * that part only (second review of PR #280, finding 2: a part whose [^1] had no text
 * took the next part's address). Every label becomes a number no other
 * part uses, in the order the draft refers to them, and the definitions
 * stay where the writer put them. A reference with no text in its own
 * part is dropped, with a note; a label with two texts in one part is
 * noted, each reference taking the text after it. Parts without footnotes
 * are joined as they came.
 */
export function satukanKakiBagian(parts: string[]): {
  teks: string;
  catatan: string[];
} {
  const catatan: string[] = [];
  let nomor = 0;
  const yatim: string[] = [];
  const out = parts.map((part) => {
    const { defs, refs } = kakiDari(part);
    if (!defs.length && !refs.length) return part;
    const bound = ikatDiBagian(refs, defs);
    const baru = new Map<(typeof defs)[number], number>();
    for (const d of bound) if (d && !baru.has(d)) baru.set(d, ++nomor);
    for (const d of defs) if (!baru.has(d)) baru.set(d, ++nomor);
    const ganda = [
      ...new Set(
        defs
          .filter((d) => defs.filter((e) => e.label === d.label).length > 1)
          .map((d) => d.label),
      ),
    ];
    for (const l of ganda)
      catatan.push(
        `label catatan kaki [^${l}] punya ${defs.filter((d) => d.label === l).length} isi di satu bagian tulisan: tiap rujukan diikat ke isi sesudahnya`,
      );
    refs.forEach((r, i) => {
      if (!bound[i]) yatim.push(`[^${r.label}]`);
    });
    return ganti(part, [
      ...refs.map((r, i) => ({
        start: r.start,
        end: r.end,
        to: bound[i] ? `[^${baru.get(bound[i]!)}]` : "",
      })),
      // A definition keeps its place and text; only its label changes.
      ...defs.map((d) => {
        const lead = /^[ \t]*/.exec(part.slice(d.start))![0];
        return {
          start: d.start,
          end: d.start + lead.length + `[^${d.label}]`.length,
          to: `${lead}[^${baru.get(d)}]`,
        };
      }),
    ]);
  });
  if (yatim.length)
    catatan.push(
      `${yatim.length} rujukan catatan kaki tanpa isi di bagian tulisannya sendiri dibuang (${[...new Set(yatim)].join(", ")})`,
    );
  return { teks: out.join("\n\n"), catatan };
}

/**
 * Markdown footnotes taken out of a text whole, so cutting or moving parts
 * of it never loses one (the founder, 8 December 2026: an outside source's
 * address goes in a footnote at the end of its point). A label with one
 * text binds every reference to it. A label with more than one text (a
 * draft not joined by `satukanKakiBagian`) binds a reference only to the
 * text in its own part, the block of definitions after it, and is noted;
 * a reference with no such text is dropped (second review of PR #280, finding 2).
 * They are numbered 1, 2, … in the order the text first refers to them; a
 * definition nothing refers to keeps a number after those (`dirujuk`
 * counts the ones referred to), and a reference with no definition is
 * dropped. A text without footnotes comes back unchanged.
 */
export function pisahCatatanKaki(text: string): {
  teks: string;
  /** "[^1]: …" lines, in order. */
  definisi: string[];
  catatan: string[];
  /** Definitions 1 to `dirujuk` are referred to by the text. */
  dirujuk: number;
} {
  const { defs, refs } = kakiDari(text);
  if (!defs.length && !refs.length)
    return { teks: text, definisi: [], catatan: [], dirujuk: 0 };
  type Def = (typeof defs)[number];
  const catatan: string[] = [];
  const ganda = [
    ...new Set(
      defs
        .filter((d) => defs.filter((e) => e.label === d.label).length > 1)
        .map((d) => d.label),
    ),
  ];
  for (const l of ganda)
    catatan.push(
      `label catatan kaki [^${l}] punya ${defs.filter((d) => d.label === l).length} isi: tiap rujukan diikat hanya ke isi di bagiannya sendiri`,
    );
  const bound = refs.map((r) => {
    const same = defs.filter((d) => d.label === r.label);
    if (same.length <= 1) return same[0] ?? null;
    // Its own part: the first block of definitions that ends after it.
    const blok = defs.find((d) => d.end > r.start)?.blok;
    return same.find((d) => d.blok === blok) ?? null;
  });
  const nomor = new Map<Def, number>();
  for (const d of bound) if (d && !nomor.has(d)) nomor.set(d, nomor.size + 1);
  const dirujuk = nomor.size;
  const tanpaRujukan = defs.filter((d) => !nomor.has(d));
  for (const d of tanpaRujukan) nomor.set(d, nomor.size + 1);
  if (tanpaRujukan.length)
    catatan.push(
      `${tanpaRujukan.length} catatan kaki tidak dirujuk di teks: tetap dipasang di akhir`,
    );
  const yatim = refs.filter((_, i) => !bound[i]);
  if (yatim.length)
    catatan.push(
      `${yatim.length} rujukan catatan kaki tanpa isi dibuang (${[...new Set(yatim.map((r) => `[^${r.label}]`))].join(", ")})`,
    );
  const teks = ganti(text, [
    ...refs.map((r, i) => {
      const d = bound[i];
      return { start: r.start, end: r.end, to: d ? `[^${nomor.get(d)}]` : "" };
    }),
    ...defs.map((d) => ({ start: d.start, end: d.end, to: "" })),
  ]);
  return {
    teks: teks.replace(/\n{3,}/g, "\n\n"),
    definisi: [...nomor]
      .sort((a, b) => a[1] - b[1])
      .map(([d, n]) => `[^${n}]: ${d.isi}`),
    catatan,
    dirujuk,
  };
}

/**
 * The footnotes checked again once the assembly has cut and replaced
 * parts of the text (second review of PR #280, finding 2): a definition whose every
 * reference was cut (in the writer's appendix, or in a table code
 * replaced) goes too, with a note; the rest are numbered again in the
 * order the text refers to them, and the ones nothing ever referred to
 * stay after those.
 */
export function kakiSesudahRakit(
  teks: string,
  definisi: string[],
  dirujuk: number,
): { teks: string; definisi: string[]; catatan: string[] } {
  if (!definisi.length) return { teks, definisi, catatan: [] };
  const isi = new Map(
    definisi.map((d) => {
      const m = /^\[\^(\d+)\]:[ \t]*([\s\S]*)$/.exec(d)!;
      return [Number(m[1]), m[2]] as const;
    }),
  );
  const ada = [
    ...new Set(
      [...teks.matchAll(/\[\^(\d+)\](?!:)/g)]
        .map((m) => Number(m[1]))
        .filter((n) => isi.has(n)),
    ),
  ];
  const lepas = [...isi.keys()].filter((n) => n <= dirujuk && !ada.includes(n));
  const peta = new Map<number, number>();
  for (const n of ada) peta.set(n, peta.size + 1);
  for (const n of isi.keys()) if (n > dirujuk) peta.set(n, peta.size + 1);
  return {
    teks: teks.replace(/\[\^(\d+)\](?!:)/g, (m, n: string) =>
      peta.has(Number(n)) ? `[^${peta.get(Number(n))}]` : m,
    ),
    definisi: [...peta]
      .sort((a, b) => a[1] - b[1])
      .map(([lama, n]) => `[^${n}]: ${isi.get(lama)}`),
    catatan: lepas.length
      ? [
          `${lepas.length} catatan kaki hanya dirujuk di bagian yang dipotong atau diganti kode: ikut dibuang`,
        ]
      : [],
  };
}

/**
 * A date line under the title, however it is styled and whatever follows
 * the date: "Audit 5 Desember 2026", "**Audit 5 Desember 2026 · 18
 * pertanyaan**", the gold example's old "Diperiksa 14 November 2026 · …",
 * "Diperiksa 5 Desember 2026", "Tanggal audit: 5 Desember 2026", and with
 * the bold or italic mark around the label and its colon ("**Audit:** 1
 * Desember 2026", "**Tanggal audit:** …": review 111 K5). A sentence that
 * goes on after the date is prose, not a date line: with no separator
 * ("Audit 5 Desember 2026 menunjukkan …"), or after a comma, four words
 * or more ending with a full stop ("Audit 1 Desember 2026, dengan 3
 * pertanyaan, menunjukkan …").
 */
export const BARIS_TANGGAL =
  /^[ \t]*[*_]*(?:Audit|Diperiksa|Tanggal audit)(?:[*_]*[ \t:,])+[*_]*(\d{1,2}[ \t]+\p{L}+[ \t]+\d{4})(?:[ \t]*[·|•;–—-][^\n]*?|[ \t]*,(?!(?=[^\n]*\.[*_]*[ \t]*$)(?:[ \t]*\S+){4})[^\n]*?)?[*_.]*[ \t]*$/gimu;

/** Where the head ends: the first numbered section ("## 1."), else the
 * first H2, else the end of the text. */
function akhirKepala(text: string): number {
  const at = text.search(/^##[ \t]+\d+\.[ \t]/m);
  if (at >= 0) return at;
  const h2 = text.search(/^##[ \t]/m);
  return h2 >= 0 ? h2 : text.length;
}

/**
 * "kotak-depan": the line right under the title is "Audit <tanggal>" (the
 * founder, 10 December 2026), and the date is code's, the day the answers
 * were asked. Every date line before section 1 is looked at (review 108
 * N2: the gold example's head has a subtitle between the title and its
 * date line, and a second line used to stay): the writer's line stays
 * when it is that line, right under the title, and the only one;
 * otherwise each goes and code's is put there. Each change is noted.
 */
function barisTanggal(
  body: string,
  askedOn: string,
  catatan: string[],
): string {
  const judul = /^#[ \t]+.*$/m.exec(body);
  if (!judul) return body;
  const from = judul.index + judul[0].length;
  const rest = body.slice(from);
  const head = rest.slice(0, akhirKepala(rest));
  const baris = `Audit ${askedOn}`;
  const ada = [...head.matchAll(BARIS_TANGGAL)];
  const pertama = head.split("\n").find((l) => l.trim());
  if (ada.length === 1 && ada[0][0] === baris && pertama === baris) return body;
  for (const m of ada) {
    const line = m[0].trim();
    const tanggalBenar = m[1].replace(/\s+/g, " ") === askedOn;
    if (/^[*_]*(?:Diperiksa|Tanggal)/i.test(line) || /[·|•,;–—-]/.test(line))
      catatan.push(
        `baris data lama di bawah judul ("${line}") diganti kode dengan "${baris}", tepat di bawah judul`,
      );
    else if (!tanggalBenar)
      catatan.push(
        `tanggal di bawah judul ("${line}") dibetulkan kode menjadi "${baris}", tanggal jawaban AI diambil`,
      );
    else if (line.replace(/[*_:]/g, "").replace(/\s+/g, " ").trim() !== line)
      catatan.push(`baris tanggal ("${line}") ditulis kode sebagai "${baris}"`);
    else catatan.push(`baris "${baris}" dipindah kode ke bawah judul`);
  }
  if (ada.length > 1)
    catatan.push(
      `${ada.length} baris tanggal sebelum bagian 1: kode hanya memakai satu`,
    );
  if (!ada.length)
    catatan.push(`baris "${baris}" di bawah judul dipasang kode`);
  const sisa = head
    .replace(BARIS_TANGGAL, "")
    .replace(/^\s+/, "")
    .replace(/\n{3,}/g, "\n\n");
  return `${body.slice(0, from)}\n\n${baris}\n\n${sisa}${body.slice(from + head.length)}`;
}

/** The title of a box the writer wrote itself, in any case: "Cara kerja",
 * "Cara kerja audit ini", "Cara kerja laporan ini", or the gold example's
 * "Cara kerja dan batasnya". "Cara kerja bot membaca halaman" is not. */
const KOTAK_PENULIS =
  /^(?:\d+\.[ \t]*)?Cara kerja(?:[ \t]+(?:(?:audit|laporan)\b|dan[ \t]+bata)|[ \t]*[.:]?$)/i;

/**
 * A line that opens a box the writer wrote itself: a heading of level 1
 * to 4, or a line all in bold (review 108 N3: "**Cara kerja audit ini**"
 * once stayed), whose title is `KOTAK_PENULIS`. A bold line counts as
 * deeper than any heading.
 */
export function judulKotakPenulis(
  line: string,
): { level: number; teks: string } | null {
  const h = /^(#{1,4})[ \t]+(.*)$/.exec(line);
  const b = h ? null : /^[ \t]*\*\*([^*\n]+)\*\*[ \t]*[.:]?[ \t]*$/.exec(line);
  const teks = (h ? h[2] : (b?.[1] ?? "")).replace(/\*/g, "").trim();
  if (!(h || b) || !KOTAK_PENULIS.test(teks)) return null;
  return { level: h ? h[1].length : 7, teks };
}

/** A heading or a line all in bold that holds "Cara kerja" or "Lampiran"
 * (code notes the ones it does not know as a box or an appendix). */
const JUDUL_MIRIP =
  /^(?:#{1,6}[ \t]+.*\b(?:cara kerja|lampiran)\b.*|[ \t]*\*\*[^*\n]*\b(?:cara kerja|lampiran)\b[^*\n]*\*\*[ \t]*[.:]?[ \t]*)$/i;
/** The same for the method, the limits and an appendix under other
 * names ("## Batasan laporan ini", "## Metodologi", "## Appendix"; review
 * 111 K7), noted when they stand outside code's box. */
const JUDUL_CARA =
  /^(?:#{1,6}[ \t]+.*\b(?:batasan|metodologi|metode|appendix)\b.*|[ \t]*\*\*[^*\n]*\b(?:batasan|metodologi|metode|appendix)\b[^*\n]*\*\*[ \t]*[.:]?[ \t]*)$/i;

/** A numbered section heading ("## 3. Mengapa …"). */
const BAGIAN_BERNOMOR = /^##[ \t]+(\d+)\.[ \t]/;

/** The opening of the report however it is worded (`aturan-tulis.md`
 * section 2: "Laporan ini menjawab empat hal.", then "**Pertama**, …" on
 * its own line), so a writer's box before it never takes it (review 111
 * K4: "Ada empat hal yang kami jawab." once went with the box). */
const PEMBUKA =
  /^[ \t]*(?:Laporan ini menjawab\b|.*\bempat hal\b|(?:[-*+][ \t]+|\d+[.)][ \t]+)?[*_]*Pertama\b)/i;

/**
 * "kotak-depan": the box goes after the opening and before section 1. A
 * box the writer wrote is taken out first, and only the box itself (review
 * 108 B1: a box heading in the middle of section 1 once took most of the
 * section with it):
 *
 * - before section 1 (the opening, where no numbered section's text is),
 *   from its heading to the next heading of any level, its own deeper
 *   headings included, never past the first numbered section;
 * - written as a numbered section of its own ("## 8. Cara kerja dan
 *   batasnya"), that section;
 * - inside a numbered section, only its heading: the text under it may be
 *   the section's own, so it stays, with a note to look at it.
 *
 * `dibuang` is the length of what was taken out, so the runner can hold
 * a report that lost more than a box could hold; `diBagian` names the
 * section of each heading taken out of one, so the runner can hold a
 * report whose text under it stayed (review 111 K1).
 */
function pasangKotak(
  body: string,
  kotak: string,
  catatan: string[],
): { teks: string; dibuang: number; diBagian: string[] } {
  const lines = body.split("\n");
  const judulKotak = judulKotakPenulis;
  const level = (line: string) => /^(#{1,6})[ \t]/.exec(line)?.[1].length ?? 0;
  // Where the numbered sections start: the first one that is not a box.
  const awal = lines.findIndex(
    (l) => BAGIAN_BERNOMOR.test(l) && !judulKotak(l),
  );
  const batasKepala = awal >= 0 ? awal : lines.length;
  const buang = new Set<number>();
  const diBagian: string[] = [];
  let utuh = 0;
  for (let i = 0; i < lines.length; i++) {
    const k = judulKotak(lines[i]);
    if (!k || buang.has(i)) continue;
    if (i < batasKepala || BAGIAN_BERNOMOR.test(lines[i])) {
      // The box itself: to the next heading of any level (before section
      // 1, its own deeper headings go with it), or, as a numbered
      // section, to the next numbered section.
      const bernomor = BAGIAN_BERNOMOR.test(lines[i]);
      let j = i + 1;
      while (j < lines.length) {
        const lv = level(lines[j]);
        if (bernomor ? BAGIAN_BERNOMOR.test(lines[j]) : lv > 0) {
          if (bernomor || lv <= k.level || j >= batasKepala) break;
        }
        // Before section 1, never past it, and never into the opening
        // (`PEMBUKA`) when it comes after the box.
        if (!bernomor && (j >= batasKepala || PEMBUKA.test(lines[j]))) break;
        j += 1;
      }
      for (let x = i; x < j; x++) buang.add(x);
      utuh += 1;
      i = j - 1;
      continue;
    }
    // Inside a numbered section: the heading only.
    buang.add(i);
    let n = "";
    for (let x = i; x >= 0 && !n; x--)
      n = BAGIAN_BERNOMOR.exec(lines[x])?.[1] ?? "";
    diBagian.push(n);
    catatan.push(
      `judul "${k.teks}" buatan penulis di dalam bagian ${n} dibuang; teks di bawahnya tetap ada karena bisa jadi isi bagian itu, periksa`,
    );
  }
  if (utuh)
    catatan.push(
      'penulis menulis bagian "Cara kerja" sendiri: dibuang, kotak dari kode yang dipakai',
    );
  const dibuang = [...buang]
    .sort((a, b) => a - b)
    .map((i) => lines[i])
    .join("\n")
    .trim().length;
  const teks = lines
    .filter((_, i) => !buang.has(i))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n");
  const satu = teks.search(/^##[ \t]+1\.[ \t]/m);
  const at = satu >= 0 ? satu : teks.search(/^##[ \t]/m);
  if (at < 0) {
    catatan.push(
      'bagian 1 tidak ditemukan: kotak "Cara kerja audit ini" dipasang di akhir naskah',
    );
    return { teks: `${teks.trimEnd()}\n\n${kotak}`, dibuang, diBagian };
  }
  if (satu < 0)
    catatan.push(
      'bagian 1 tidak ditemukan: kotak "Cara kerja audit ini" dipasang sebelum judul bagian yang pertama',
    );
  return {
    teks: `${teks.slice(0, at).trimEnd()}\n\n${kotak}\n\n${teks.slice(at)}`,
    dibuang,
    diBagian,
  };
}

/** Assembles the filled text into the saved report. */
export function rakit(
  filled: string,
  book: FactBook,
  kasus: KasusRakit,
): RakitResult {
  const bentuk = kasus.bentuk ?? "lampiran-a-b";
  const problems: RakitResult["problems"] = [];
  // "kotak-depan": footnotes are taken out whole first, so cutting the
  // writer's appendix never cuts one, and their definitions end the body.
  // The default shape (Spec 032) leaves the text as the writer wrote it
  // (second review of PR #280, finding 5).
  const kaki =
    bentuk === "kotak-depan"
      ? pisahCatatanKaki(filled)
      : { teks: filled, definisi: [], catatan: [], dirujuk: 0 };
  const catatan = [...kaki.catatan];
  // The writer's own appendices go; code writes them.
  const at = kaki.teks.search(
    bentuk === "kotak-depan" ? LAMPIRAN_PENULIS : APPENDIX,
  );
  let body = (at >= 0 ? kaki.teks.slice(0, at) : kaki.teks).trimEnd();
  if (!/\[\[tabel:pertanyaan\]\]/.test(body))
    problems.push({ kind: "section", name: "tabel hasil per pertanyaan" });
  body = body.replace(TABLE_MARKER, (m, name: string) => {
    if (name === "pertanyaan") return questionTable(book, kasus);
    if (name === "merek") return brandTable(book, kasus);
    if (name === "situs") return siteTable(book, kasus);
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
  // The marks again, once nothing more is cut: the appendix, the tables
  // and, in "kotak-depan", the writer's own box before section 1 (review
  // 111 K6: a text whose only mark sat in that box was left at the end,
  // and the rest were numbered from [^2]). The default shape has none.
  const kakiAkhir = (teks: string) => {
    const sisa = kakiSesudahRakit(teks, kaki.definisi, kaki.dirujuk);
    catatan.push(...sisa.catatan);
    return {
      teks: sisa.teks,
      definisi: sisa.definisi.length ? `\n\n${sisa.definisi.join("\n")}` : "",
    };
  };
  if (bentuk === "lampiran-a-b") {
    const akhir = kakiAkhir(body);
    const markdown = `${akhir.teks}${akhir.definisi}\n\n${appendixA(book, kasus)}\n\n---\n\n${appendixB(book, kasus)}\n`;
    return {
      title,
      markdown,
      overview,
      problems,
      catatan,
      kotakDibuang: 0,
      kotakDiBagian: [],
    };
  }
  body = barisTanggal(body, kasus.askedOn, catatan);
  const kotakKode = kotakCaraKerja(book, kasus);
  const kotak = pasangKotak(body, kotakKode, catatan);
  const akhir = kakiAkhir(kotak.teks);
  // Headings that hold the words but are no box or appendix code knows,
  // outside code's own box.
  for (const line of akhir.teks.replace(kotakKode, "").split("\n")) {
    const judul = () =>
      line
        .replace(/^#+[ \t]*/, "")
        .replace(/\*/g, "")
        .trim();
    if (
      JUDUL_MIRIP.test(line) &&
      line.trim() !== JUDUL_KOTAK &&
      !judulKotakPenulis(line)
    )
      catatan.push(
        `judul "${judul()}" memuat "Cara kerja" atau "Lampiran", tetapi bukan kotak atau lampiran yang dikenali kode: dibiarkan, periksa`,
      );
    else if (JUDUL_CARA.test(line))
      catatan.push(
        `judul "${judul()}" mirip bagian cara kerja, batasan, atau lampiran, tetapi ada di luar kotak dan lampiran kode: dibiarkan, periksa`,
      );
  }
  const markdown = `${akhir.teks.trimEnd()}${akhir.definisi}\n\n---\n\n${appendixB(book, kasus, JUDUL_LAMPIRAN)}\n`;
  return {
    title,
    markdown,
    overview,
    problems,
    catatan,
    kotakDibuang: kotak.dibuang,
    kotakDiBagian: kotak.diBagian,
  };
}
