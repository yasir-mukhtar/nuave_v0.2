import { subjectNoun, type ReportSubject } from "@/lib/audit/two-source-report";

/**
 * Spec 024 D-7, G-05: every customer-facing string of the designed report
 * PDF that is not saved data, in one file. The founder approves this file
 * once, in Part 1's review, for Parts 1 to 3 (Q-5); later strings are added
 * here and approved in the review of the PR that adds them.
 *
 * Rules (VOICE.md §3, G-05): no em or en dash in prose; no line claims what
 * patients do, states a cause, or promises a scheduled service, re-check or
 * date. Count sentences are not here: they come from the code that makes
 * them for the web report (G-03).
 *
 * The founder approved this file's wording on 2026-11-08 (written with the
 * bahasa-indonesia-luwes skill). He approved Part 2's strings (below
 * "Part 2") on the same day, in PR 2's review (PR2_NOTES.md lists them). A later string still to be written is a
 * `placeholder(...)`: it prints a visible marker so it cannot pass as
 * approved copy, and fixed-text.test.ts fails while any remains.
 */

/** The visible start of every placeholder. */
export const PLACEHOLDER_MARK = "[[TEKS BELUM DISETUJUI";

/** A string still to be written and approved by the founder. `id` names it
 * in the PR notes; `meaning` says what it must say. */
export function placeholder(id: string, meaning: string): string {
  return `${PLACEHOLDER_MARK}: ${id}. ${meaning}]]`;
}

export function isPlaceholder(text: string): boolean {
  return text.includes(PLACEHOLDER_MARK);
}

/* ------------------------------------------------------------------ */
/* Section titles (D-12, approved) and page names (plan §5.2).         */
/* ------------------------------------------------------------------ */

export type SectionNumber = "01" | "02" | "03" | "04" | "05";

/** D-12: the five approved section titles. `<klinik>` is the business's
 * name as the report shows it. */
export function sectionTitle(section: SectionNumber, name: string): string {
  switch (section) {
    case "01":
      return `Posisi ${name} hari ini`;
    case "02":
      return `Apa kata AI tentang ${name}`;
    case "03":
      return "Apa yang dibaca AI";
    case "04":
      return "Rencana delapan minggu";
    case "05":
      return "Lampiran";
  }
}

/** Plan §5.2: the page names, as titles and in Daftar isi. */
export const PAGE_NAME = {
  sampul: "Sampul",
  daftar_isi: "Daftar isi",
  cara_membaca: "Cara membaca laporan",
  ringkasan: "Ringkasan",
  saat_bertanya: "Saat calon pasien bertanya",
  peta_jawaban: "Peta jawaban",
  temuan: "Temuan",
  pesaing: "Pesaing",
  celah_topik: "Celah topik",
  cek_fakta: "Cek fakta",
  kata_ai: "Kata AI dan kata Anda",
  halaman_mereka: "Halaman mereka",
  situs_dibaca: "Situs yang dibaca AI",
  untuk_tim_web: "Untuk tim web Anda",
  rencana: "Rencana",
  langkah: "Langkah",
  bahan_siap_pakai: "Bahan siap pakai",
  lembar_kerja: "Lembar Kerja",
  penutup: "Penutup",
  titik_awal: "Titik awal",
  lampiran: "Lampiran",
  sampul_belakang: "Sampul belakang",
} as const;

/** Plan §6.3: a continued page. */
export const CONTINUED = "lanjutan";

/* ------------------------------------------------------------------ */
/* The page frame (F-04).                                              */
/* ------------------------------------------------------------------ */

/** The report's name in English (VOICE.md §2: kept in English). */
export const REPORT_NAME = "AI Visibility Report";

/** Header label of a divider page: "Bagian 01" (reference p. 7). */
export function sectionLabel(section: SectionNumber): string {
  return `Bagian ${section}`;
}

/** Header label of a page inside a section: "04 · Rencana delapan minggu"
 * (reference p. 28). */
export function sectionPageLabel(section: SectionNumber, name: string): string {
  return `${section} · ${sectionTitle(section, name)}`;
}

/** Header labels of the front pages (reference pp. 2 and 3). */
export const FRONT_LABEL = {
  daftar_isi: "Daftar isi",
  cara_membaca: "Sebelum membaca",
  ringkasan: "Ringkasan",
  /** Spec 025 Part A: the moment page sits right after Ringkasan, under
   * the same header label as in the reference (p. 5). */
  saat_bertanya: "Ringkasan",
  peta_jawaban: "Ringkasan · Peta jawaban",
} as const;

/** The confidential label on the cover and the back cover (founder,
 * 2026-11-08). */
export function confidentialLabel(name: string): string {
  return `Rahasia · Untuk ${name}`;
}

/** Titik awal's footer line (Part 2): the date the numbers come from, in
 * the report's date format ("6 November 2026"). */
export function numbersDateLine(date: string): string {
  return `Angka di halaman ini berasal dari jawaban AI pada ${date}.`;
}

/** Titik awal's re-audit advice (Part 2; D-7, v3 direction 3): no date, no
 * service, and the comparison is not a cause. */
export const REAUDIT_ADVICE =
  "Sekitar delapan minggu setelah perubahan berjalan, audit ulang dengan sepuluh pertanyaan yang sama agar hasilnya dapat dibandingkan dengan laporan ini. Perbandingan itu menunjukkan apa yang berubah, bukan apa penyebabnya.";

/** A synthetic report says so on its cover, as the web report does with its
 * notice (Spec 016). */
export const SYNTHETIC_LABEL =
  "Laporan uji. Jawaban di dalamnya dibuat sistem untuk percobaan, bukan jawaban AI yang sebenarnya.";

/** Spec 026 C-03: a corrected report's one line, on the PDF's cover and
 * near the top of the web report. The spec's draft wording; the founder
 * approves its exact words in Part C's PR. `date` is in the report's date
 * format ("8 November 2026"); `explanation` is the correction's own, at most
 * 40 words and 280 characters. */
export const CORRECTION_LINE = (date: string, explanation: string) =>
  `Laporan ini dikoreksi pada ${date}. ${explanation} Versi pertama tetap disimpan Nuave.`;

/* ------------------------------------------------------------------ */
/* Sampul (reference p. 1).                                            */
/* ------------------------------------------------------------------ */

function customers(subject: ReportSubject | undefined): string {
  return subject === "klinik" ? "calon pasien" : "calon pelanggan";
}

export const COVER = {
  eyebrow: REPORT_NAME,
  /** The title stays short on every report; the name has its own line. */
  /** Founder, 2026-11-08: "Klinik Anda dalam jawaban AI" ("Bisnis Anda"
   * for a business that is not a clinic). */
  title: (subject: ReportSubject | undefined) =>
    `${subjectNoun(subject)} dalam jawaban AI`,
  checked: "Diperiksa",
  sources: "Sumber",
  sourcesValue: "ChatGPT · Google",
  place: "Lokasi",
  /** Founder's wording, 2026-11-08 (the radar diagram). */
  ringNote: (subject: ReportSubject | undefined) =>
    `Diagram jawaban AI untuk ${subject === "klinik" ? "klinik" : "bisnis"} Anda. Setiap sudut adalah satu pertanyaan. Makin tinggi, makin baik.`,
  ringChatgpt: "ChatGPT",
  ringGoogle: "Google AI Overview",
} as const;

/* ------------------------------------------------------------------ */
/* Daftar isi (reference p. 2).                                        */
/* ------------------------------------------------------------------ */

export const CONTENTS = {
  eyebrow: "Sebelum mulai",
  lead: "Mesin pencari menampilkan sepuluh tautan. AI langsung menjawab dan hanya menyebut beberapa nama. Yang tidak disebut, tidak terlihat.",
  heading: "Isi laporan",
} as const;

/** "A", "A dan B", "A, B, dan C". */
export function joinList(items: readonly string[]): string {
  if (items.length <= 1) return items.join("");
  if (items.length === 2) return `${items[0]} dan ${items[1]}`;
  return `${items.slice(0, -1).join(", ")}, dan ${items.at(-1)}`;
}

/* ------------------------------------------------------------------ */
/* Cara membaca laporan (reference p. 3).                              */
/* ------------------------------------------------------------------ */

export const HOW_TO_READ = {
  title: "Cara membaca laporan ini",
  questionsTitle: "Pertanyaan yang diajukan",
  termsTitle: "Arti istilah",
  /** Spec 027 Q-2: "Batas audit ini" became "Cakupan audit" (B-10). */
  limitsTitle: "Cakupan audit",
  /** The method line when the questions came from Google search data. The
   * line without search data is the settled R-08 sentence
   * (`profileQuestionsNote`, TwoSourceSections.tsx). */
  fromSearchData:
    "Sepuluh pertanyaan diambil dari data pencarian Google di Indonesia.",
  chatgptBase: (n: number) =>
    n === 0
      ? "ChatGPT tidak dapat diuji."
      : `Angka ChatGPT di laporan ini dihitung dari ${n} jawaban.`,
  googleBase: (z: number, m: number) =>
    m === 0
      ? "Google tidak dapat diuji."
      : z === 0
        ? "Google tidak menampilkan AI Overview untuk pertanyaan mana pun."
        : `Google tidak selalu menampilkan AI Overview, jadi angka Google dihitung dari ${z} pertanyaan yang menampilkannya.`,
  /** Failed checks per source, never summed (D-6); null when none failed. A
   * source with none is left out. */
  failed: (chatgpt: number, google: number): string | null => {
    const parts = [
      ...(chatgpt > 0 ? [`${chatgpt} di ChatGPT`] : []),
      ...(google > 0 ? [`${google} di Google`] : []),
    ];
    return parts.length
      ? `Ada pertanyaan yang tidak dapat diuji, yaitu ${parts.join(" dan ")}.`
      : null;
  },
  legend: "Arti titik",
} as const;

/* ------------------------------------------------------------------ */
/* Section dividers (reference pp. 7 and 22).                          */
/* ------------------------------------------------------------------ */

export const DIVIDER = {
  questionsLabel: "Pertanyaan yang dijawab bagian ini",
} as const;

/**
 * The questions a divider says its section answers (reference pp. 7 and
 * 22), each shown only when a page that answers it is in the PDF. Sections
 * 02, 03 and 05 have none yet: their reference pages wait for v3 packages
 * or Part 3.
 */
export const SECTION_QUESTIONS: Record<
  SectionNumber,
  readonly {
    text: (subject: ReportSubject | undefined, name: string) => string;
    answeredBy: readonly string[];
  }[]
> = {
  "01": [
    {
      text: () => "Apa temuan terpenting dari sepuluh pertanyaan ini?",
      answeredBy: ["temuan"],
    },
    {
      text: (subject) =>
        `${subject === "klinik" ? "Klinik" : "Bisnis"} mana yang disebut, dan untuk apa?`,
      answeredBy: ["pesaing"],
    },
    {
      text: (_subject, name) => `Topik mana yang belum menyebut ${name}?`,
      answeredBy: ["celah_topik"],
    },
  ],
  "02": [],
  "03": [],
  "04": [
    {
      text: () => "Apa yang dikerjakan lebih dulu?",
      answeredBy: ["rencana", "penutup_plan"],
    },
    {
      text: () => "Kapan hasilnya dapat diukur ulang?",
      answeredBy: ["titik_awal"],
    },
  ],
  "05": [],
};

/* ------------------------------------------------------------------ */
/* Part 2: the report pages from saved data. Count sentences and the   */
/* standing sentence of Celah topik come from the web report's code    */
/* (G-03); these are only the labels around them.                      */
/* ------------------------------------------------------------------ */

function noun(subject: ReportSubject | undefined): "klinik" | "bisnis" {
  return subject === "klinik" ? "klinik" : "bisnis";
}

function capital(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "4 dari 10": a count with its denominator; "Tidak diuji" when the
 * denominator is 0 (VOICE.md, Spec 018). */
export function countOf(count: number, of: number): string {
  return of === 0 ? NOT_TESTED : `${count} dari ${of}`;
}

export const NOT_TESTED = "Tidak diuji";

/** Ringkasan (reference p. 4, S-01). */
export const SUMMARY = {
  eyebrow: "Ringkasan",
  firstStep: "Yang dikerjakan dulu",
  legend: "Arti titik",
  /** The card's unit after "dari N", as on the web card. */
  unit: { chatgpt: "jawaban", google: "ringkasan AI" },
} as const;

/** Peta jawaban (reference p. 6, S-02). */
export const ANSWER_MAP = {
  title: "Siapa yang disebut di setiap jawaban",
  question: "Pertanyaan",
  volume: "Pencarian/bulan",
  chatgpt: "ChatGPT",
  google: "Google",
  /** The letters under each business: ChatGPT and Google. */
  chatgptShort: "C",
  googleShort: "G",
  note: (subject: ReportSubject | undefined) =>
    `C untuk ChatGPT, G untuk Google. Kotak terisi berarti ${noun(subject)} itu disebut di jawaban itu. Kotak bergaris putus berarti Google tidak menampilkan AI Overview atau pertanyaan itu tidak dapat diuji.`,
} as const;

/** "±4.400", as the web report writes a search volume. */
export function volumeText(volume: number): string {
  return `±${new Intl.NumberFormat("id-ID").format(volume)}`;
}

/** Temuan (reference p. 8, S-03). */
export const FINDING = {
  eyebrow: (index: number, of: number) => `Temuan ${index} dari ${of}`,
  related: "Jawaban terkait",
  /** A cited question and its appendix page: "P2 · A2". */
  chip: (ordinal: number) => `P${ordinal} · A${ordinal}`,
  google: "Google AI Overview",
} as const;

/** Pesaing (reference p. 13, S-04). */
export const COMPETITORS = {
  title: (subject: ReportSubject | undefined) =>
    `${capital(noun(subject))} yang disebut di jawaban AI`,
  name: (subject: ReportSubject | undefined) => capital(noun(subject)),
  mentions: "Disebut di jawaban",
  reason: "Menurut jawaban AI",
  recommended: (count: number, of: number) =>
    `Direkomendasikan di ${count} dari ${of} jawaban ChatGPT`,
  /** Founder, 2026-11-08: the web report's label, so no row claims to be
   * mentioned less often than another (rows follow both sources together). */
  rarer: "Bisnis lain yang juga disebut AI",
  /** Each source's count with its own denominator (G-03). */
  rarerCounts: (chatgpt: number, n: number, google: number, z: number) =>
    `ChatGPT ${countOf(chatgpt, n)}, Google ${countOf(google, z)}`,
} as const;

/** Celah topik (reference p. 14, S-05). */
export const TOPICS = {
  title: (name: string) => `Topik yang jawabannya belum menyebut ${name}`,
  topic: "Topik",
  volume: "Pencarian/bulan",
  chatgpt: "ChatGPT",
  google: "Google",
  sites: "Situs yang dikutip",
  /** The web report's line when a topic has no search volume. */
  othersNamed: (count: number, subject: ReportSubject | undefined) =>
    `${count} ${noun(subject)} lain disebut AI`,
} as const;

/** Rencana (reference p. 23, S-06). */
export const PLAN = {
  title: "Langkah yang disarankan, dari yang paling penting",
  step: "Langkah",
  page: "Halaman",
} as const;

/** Langkah (reference p. 25, S-07). */
export const STEP = {
  eyebrow: (index: number, of: number) => `Langkah ${index} dari ${of}`,
  related: "Pertanyaan terkait",
  see: (ordinal: number) => `Lihat A${ordinal}`,
} as const;

/** Titik awal (reference p. 29, S-09). */
export const START = {
  eyebrow: "Titik awal",
  title: "Titik awal untuk dibandingkan nanti",
  chatgptNamed: (name: string) => `jawaban ChatGPT menyebut ${name}`,
  chatgptRecommended: (name: string) =>
    `jawaban ChatGPT merekomendasikan ${name}`,
  googleShown: "pertanyaan mendapat AI Overview di Google",
  googleNamed: (name: string) => `ringkasan Google menyebut ${name}`,
} as const;

/* ------------------------------------------------------------------ */
/* Part 3: the appendix (reference pp. 31 to 38). Approved by the     */
/* founder on 2026-11-08 (PR 3's review). The answers themselves are   */
/* saved data, shown in full.                                          */
/* ------------------------------------------------------------------ */

type SourceKey = "chatgpt" | "google";

const SOURCE_NAME: Record<SourceKey, string> = {
  chatgpt: "ChatGPT",
  google: "Google AI Overview",
};

const SOURCE_SHORT: Record<SourceKey, string> = {
  chatgpt: "ChatGPT",
  google: "Google",
};

/** A0 (reference p. 31). */
export const APPENDIX_INDEX = {
  eyebrow: "Lampiran A",
  title: "Pertanyaan dan jawaban lengkap",
  lede: (n: number) =>
    `Setiap pertanyaan dikirim persis seperti tertulis di bawah. Jawaban ChatGPT dan Google disalin utuh di halaman A1 sampai A${n}.`,
  number: "No",
  question: "Pertanyaan yang dikirim",
  topic: "Topik",
  chatgpt: "ChatGPT",
  google: "Google",
  page: "Hal.",
  sent: "Dikirim",
  from: (place: string) => `dari ${place}`,
} as const;

/** A1 to A10 (reference pp. 32 to 38). */
export const APPENDIX = {
  question: "Pertanyaan yang dikirim",
  topic: "Topik",
  volume: "Pencarian",
  volumeValue: (volume: string) => `${volume} per bulan`,
  noVolume: "Tidak ada data",
  sent: "Dikirim",
  notes: "Catatan Nuave",
  sources: "Sumber yang dikutip",
  noSources: "Tidak ada sumber yang dikutip.",
  from: (place: string) => `dari ${place}`,
  /** Google showed no AI Overview (L-03). */
  noOverviewTitle: "Google tidak menampilkan AI Overview",
  noOverviewText: "Pertanyaan ini tidak dihitung di angka Google.",
  /** A failed check (Spec 018 R-20, D-8). "Tidak dapat diuji" and "Minta
   * bantuan" are the settled labels. */
  failedTitle: "Tidak dapat diuji",
  failedText: (source: SourceKey) =>
    `Pertanyaan ini tidak dihitung di angka ${SOURCE_SHORT[source]}.`,
  help: "Minta bantuan",
  /** D-5: one fixed sentence per note, with blanks. */
  note: {
    cited: (source: SourceKey, name: string) =>
      `Situs ${name} dikutip di jawaban ${SOURCE_NAME[source]}, tetapi namanya tidak disebut.`,
    noaio:
      "Google tidak menampilkan AI Overview untuk pertanyaan ini, jadi pertanyaan ini tidak dihitung di angka Google.",
    failed: (source: SourceKey) =>
      `${SOURCE_NAME[source]} tidak dapat diuji untuk pertanyaan ini, jadi pertanyaan ini tidak dihitung di angka ${SOURCE_SHORT[source]}.`,
    no_volume: "Tidak ada data jumlah pencarian untuk topik ini.",
    no_sources: (source: SourceKey) =>
      `Jawaban ${SOURCE_NAME[source]} tidak mengutip sumber.`,
    /** Spec 025 G-07: only the businesses the report records are looked
     * for, so the note says so. */
    no_business: (source: SourceKey, name: string) =>
      `Jawaban ${SOURCE_NAME[source]} tidak menyebut ${name} atau bisnis lain yang tercatat di laporan ini.`,
  },
} as const;

/* ------------------------------------------------------------------ */
/* Part 4: the PDF line (W-01), approved by the founder on 2026-11-08. */
/* Only for two-source reports (W-02).                                 */
/* ------------------------------------------------------------------ */

/** The web report's "Simpan laporan ini" box. */
export const WEB_PDF_LINE =
  "PDF berisi laporan lengkap yang siap dibagikan ke tim atau agensi Anda: ringkasan, temuan, rencana delapan minggu, dan jawaban utuh AI beserta sumbernya.";

/** The report-ready email, beside its "Buka laporan" button. The label
 * "Download PDF" stays as the email has it (D-7). */
export const EMAIL_PDF_LINE =
  "Di halaman laporan, pilih Download PDF untuk menyimpan laporan lengkap, termasuk rencana delapan minggu dan jawaban utuh AI beserta sumbernya.";

/** The appendix page label: "A3", or "A3 · 1/2" on a split question. */
export function appendixLabel(ordinal: number, index: number, of: number) {
  return of > 1 ? `A${ordinal} · ${index}/${of}` : `A${ordinal}`;
}

/* ------------------------------------------------------------------ */
/* Penutup (reference p. 28) and the back cover (reference p. 39).     */
/* ------------------------------------------------------------------ */

export const CLOSING = {
  eyebrow: "Penutup",
} as const;

export const BACK_COVER = {
  site: "nuave.ai",
  /** D-11: the sentence on what Nuave does (founder, 2026-11-08). */
  sentence:
    "Nuave membaca jawaban AI tentang bisnis Anda, lalu menunjukkan apa yang perlu dibenahi.",
} as const;

/** The footer's left part on every page but the covers: "<bisnis> · AI
 * Visibility Report · <bulan tahun>" (reference). */
export function footerParts(name: string, month: string | null): string[] {
  return [name, REPORT_NAME, ...(month ? [month] : [])];
}

/** "Klinik Anda" / "Bisnis Anda" for a report without a name. */
export function fallbackName(subject: ReportSubject | undefined): string {
  return subjectNoun(subject);
}

/* ------------------------------------------------------------------ */
/* Spec 024 Part 5, with Spec 025 Part A (Report v3 Phase 0). Written  */
/* with the bahasa-indonesia-luwes skill; the sentences Spec 025 sets  */
/* (A-03 to A-06, A-12's approved 99-word sample) are kept as the spec */
/* words them. Approved by the founder on 2026-11-08 (PR #225), with   */
/* the labels set without colons.                                       */
/* ------------------------------------------------------------------ */

type V3Source = "chatgpt" | "google";

/** A source's unit, as its card writes it (A-05, A-06). */
const V3_UNIT: Record<V3Source, string> = {
  chatgpt: "jawaban",
  google: "ringkasan AI",
};

/** "4" or "3,3", with a decimal comma (A-06). */
function oneDecimal(value: number): string {
  return new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 }).format(
    value,
  );
}

/** Saat calon pasien bertanya (reference p. 5; Spec 025 A-02 to A-06). */
export const MOMENT = {
  eyebrow: (subject: ReportSubject | undefined) =>
    `Saat ${customers(subject)} bertanya`,
  /** The evidence card's head: "Bukti · ChatGPT · P3". */
  evidence: (source: V3Source, ordinal: number) =>
    `Bukti · ${source === "chatgpt" ? "ChatGPT" : "Google AI Overview"} · P${ordinal}`,
  /** The question's monthly searches, as Peta jawaban writes them. */
  volume: (volume: number) => `${volumeText(volume)} pencarian/bulan`,
  /** A-03: past the first five businesses. */
  more: (n: number) => `dan ${n} bisnis lain`,
  /** A-03: the source's saved list holds ten names (the cap). */
  moreCapped: "dan bisnis lain",
  /** A-03: the answer names no other recorded business. */
  none: "Tidak ada bisnis lain yang tercatat di jawaban ini.",
  /** A-03: the business's line when the answer does not name it. */
  notNamed: (subject: ReportSubject | undefined) =>
    `${subjectNoun(subject)}: tidak disebut`,
  siteCited: "Situs Anda dikutip tanpa nama",
  /** A-03: the label above the answer's first sentence that names it. */
  namedSentence: (subject: ReportSubject | undefined) =>
    `Kalimat yang menyebut ${subjectNoun(subject, false)}`,
  /** A-03: first named in ChatGPT's business cards. */
  card: (subject: ReportSubject | undefined) =>
    `${subjectNoun(subject)} tampil di kartu bisnis ChatGPT.`,
  /** Named as saved, but no sentence holds a name the PDF reads. */
  named: (subject: ReportSubject | undefined) =>
    `${subjectNoun(subject)} disebut di jawaban ini.`,
  /** A-03: where the full answer is. */
  fullAnswer: (ordinal: number) => `Jawaban lengkap: Lampiran A${ordinal}`,
  /** A-04: the fixed captions when the writer's is missing or stale. */
  fallback: (named: boolean, subject: ReportSubject | undefined) =>
    named
      ? `Jawaban ini menyebut ${subjectNoun(subject)}.`
      : `Jawaban ini menyebut bisnis lain, tetapi tidak menyebut ${subjectNoun(subject)}.`,
  countsTitle: "Seberapa sering disebut",
  whyTitle: "Mengapa ini penting",
} as const;

/** A-05: one source's counts line, e.g. "Di ChatGPT, <nama> muncul di 8
 * dari 10 jawaban; Klinik Anda di 4." */
export function countsLineText(
  line: {
    source: V3Source;
    leaders: { names: readonly string[] } | { count: number };
    leaderAnswers: number;
    denominator: number;
    clinicAnswers: number;
    capped: boolean;
  },
  subject: ReportSubject | undefined,
): string {
  const where = line.source === "chatgpt" ? "ChatGPT" : "Google";
  const tail = `${line.leaderAnswers} dari ${line.denominator} ${V3_UNIT[line.source]}; ${subjectNoun(subject)} di ${line.clinicAnswers}.`;
  if ("names" in line.leaders) {
    const names = line.leaders.names;
    return names.length === 1
      ? `Di ${where}, ${names[0]} muncul di ${tail}`
      : `Di ${where}, ${joinList(names)} masing-masing muncul di ${tail}`;
  }
  const many = line.capped
    ? `setidaknya ${line.leaders.count} bisnis lain`
    : `${line.leaders.count} bisnis lain`;
  return `Di ${where}, ${many} masing-masing muncul di ${tail}`;
}

/** "klinik lain" for a clinic, "bisnis lain" otherwise (Spec 027 Q-2). */
function others(subject: ReportSubject | undefined): string {
  return subject === "klinik" ? "klinik lain" : "bisnis lain";
}

/** A-06: one source's average-names sentence. Spec 027 Q-2: "menyebut
 * bisnis yang tercatat" became "menyebut klinik lain" (B-10). */
export function densityText(
  density: {
    source: V3Source;
    answersWithBusiness: number;
    denominator: number;
    rounded: number;
    capped: boolean;
  },
  subject?: ReportSubject,
): string {
  const x = `${density.capped ? "setidaknya " : ""}${oneDecimal(density.rounded)} nama`;
  return density.source === "chatgpt"
    ? `${density.answersWithBusiness} dari ${density.denominator} jawaban ChatGPT menyebut ${others(subject)}; satu jawaban itu rata-rata menyebut ${x}.`
    : `${density.answersWithBusiness} dari ${density.denominator} ringkasan AI menyebut ${others(subject)}; satu ringkasan itu rata-rata menyebut ${x}.`;
}

/** A-10, A-11: the labels of a recommendation's playbook lines. */
export const PLAYBOOK_TAG = {
  by: "Biasanya oleh",
  time: "Perkiraan waktu",
  check: "Cek",
  basis: "Rujukan",
} as const;

/** A-07: the owner's decision under a plan step on Penutup. */
export const DECISION = "Keputusan Anda";

/**
 * A-12: Cara membaca laporan's lines, merged with Part 1's so each limit is
 * said once (rule 14). The label of each line is not counted in its 100
 * words. Spec 025's approved 99-word sample, with this order's places and
 * dates. Spec 027 B-10, Q-2: the labels and lines below lost their internal
 * terms; "klinik" reads "bisnis" for a business that is not a clinic.
 */
export const READING_GUIDE = {
  askedLabel: "Yang ditanyakan",
  asked:
    "Sepuluh pertanyaan, masing-masing ditanyakan sekali ke ChatGPT dan Google. Pertanyaan yang gagal diulang. Google tidak selalu menampilkan ringkasan AI, jadi angka Google dihitung dari pertanyaan yang memunculkannya.",
  whereLabel: "Dari mana dan kapan",
  where: (googlePlace: string, chatgptPlace: string, when: string) =>
    `Google dari ${googlePlace}, ChatGPT dari ${chatgptPlace}, ${when}.`,
  /** "29 Oktober 2026", or "29 sampai 30 Oktober 2026" written out. */
  between: (from: string, to: string) => `${from} sampai ${to}`,
  namedLabel: "Disebut",
  named: "Nama, atau nama lain yang Anda konfirmasi, ada di teks jawaban.",
  citedLabel: "Dikutip",
  cited: (subject: ReportSubject | undefined) =>
    `Situs Anda ada di daftar sumber jawaban, tetapi nama ${subjectNoun(subject, false)} tidak ada di teksnya.`,
  /** The line before Spec 027 Part A, when "source_only" meant a name in a
   * cited address or title only: kept for reports saved then (A-07). */
  citedBeforePartA:
    "Nama hanya ada di alamat atau judul sumber jawaban, tidak di teksnya.",
  /** Spec 027 A-05: shown where a dot shows the listed state. */
  listedLabel: "Masuk daftar sumber",
  listed: (subject: ReportSubject | undefined) =>
    `Halaman lain tentang ${subjectNoun(subject, false)}, misalnya profil cabang, ada di daftar sumber, tetapi nama ${subjectNoun(subject, false)} tidak ada di teks jawaban.`,
  recommendedLabel: "Direkomendasikan",
  recommended: (subject: ReportSubject | undefined) =>
    `Jawaban menyarankan ${subjectNoun(subject, false)} dengan jelas. Dihitung hanya untuk ChatGPT; untuk Google, penilaiannya tampil di jawaban itu.`,
  recordedLabel: (subject: ReportSubject | undefined) =>
    subject === "klinik"
      ? "Klinik lain yang disebut"
      : "Bisnis lain yang disebut",
  recorded:
    "Paling banyak 10 per sumber ditampilkan; jawaban lengkap bisa memuat lebih banyak.",
  limits:
    "Sepuluh pertanyaan bukan seluruh pasar. Jawaban AI dapat berubah menurut waktu, akun, dan tempat.",
} as const;
