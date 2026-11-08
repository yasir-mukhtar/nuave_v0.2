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
 * bahasa-indonesia-luwes skill). A later string still to be written is a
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

/* ------------------------------------------------------------------ */
/* Sampul (reference p. 1).                                            */
/* ------------------------------------------------------------------ */

function customers(subject: ReportSubject | undefined): string {
  return subject === "klinik" ? "calon pasien" : "calon pelanggan";
}

export const COVER = {
  eyebrow: REPORT_NAME,
  /** The title stays short on every report; the name has its own line. */
  title: "Nama Anda di jawaban AI",
  checked: "Diperiksa",
  sources: "Sumber",
  sourcesValue: "ChatGPT · Google",
  place: "Lokasi",
  ringCenter: (questions: number) => `${questions} pertanyaan`,
  ringNote:
    "Setiap titik adalah satu jawaban untuk satu pertanyaan. Nomor di luar lingkaran adalah nomor pertanyaan.",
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
  limitsTitle: "Batas audit ini",
  /** The method line when the questions came from Google search data. The
   * line without search data is the settled R-08 sentence
   * (`profileQuestionsNote`, TwoSourceSections.tsx). */
  fromSearchData:
    "Sepuluh pertanyaan diambil dari data pencarian Google di Indonesia.",
  asked: (chatgptPlace: string, googlePlace: string, when: string) =>
    `Nuave mengajukan setiap pertanyaan sekali ke ChatGPT dari ${chatgptPlace} dan ke Google dari ${googlePlace}, ${when}.`,
  onDay: (date: string) => `pada ${date}`,
  betweenDays: (from: string, to: string) => `pada ${from} sampai ${to}`,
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
  terms: (name: string) =>
    `Disebut berarti nama ${name} muncul di jawaban. Direkomendasikan berarti jawaban menyarankan ${name} untuk kebutuhan yang ditanyakan. Dikutip berarti halaman ${name} dipakai sebagai sumber tanpa menyebut namanya.`,
  limits: (subject: ReportSubject | undefined) =>
    `Jawaban AI dapat berubah menurut waktu, akun, dan lokasi. Sepuluh pertanyaan tidak mewakili semua pertanyaan ${customers(subject)}. Audit ini tidak menunjukkan mengapa AI menjawab seperti itu.`,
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
