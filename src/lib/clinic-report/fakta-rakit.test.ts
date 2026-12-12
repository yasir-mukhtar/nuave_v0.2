import { describe, expect, it } from "vitest";

import type { Ask, ChatgptRaw, GoogleRaw, ReportQuestion } from "./count";
import { buildFactBook } from "./fact-book";
import {
  BARIS_TANGGAL,
  CATATAN_RINGKASAN,
  contohPertanyaan,
  JUDUL_KOTAK,
  JUDUL_LAMPIRAN,
  KEPALA_TABEL,
  kotakCaraKerja,
  pisahCatatanKaki,
  rakit,
  satukanKakiBagian,
  selTabel,
  type KasusRakit,
} from "./fakta-rakit";
import { literalPattern } from "./name-forms";

// The founder's pattern of 8 and 10 December 2026 (`aturan-tulis.md`
// sections 2 and 8), shape "kotak-depan", against Spec 032's shape, which
// stays the default.

/**
 * A made-up clinic, two rounds. ChatGPT: T1 names it once in 2; P1 never,
 * one answer failed; N1 twice in 2. Google: the AI Overview showed once
 * for T1 (naming it), never for P1, once for N1, one search failed.
 */
function kasus(
  extra: Partial<KasusRakit> = {},
  ubah: {
    chatgpt?: (l: Ask<ChatgptRaw>[]) => Ask<ChatgptRaw>[];
    google?: (l: Ask<GoogleRaw>[]) => Ask<GoogleRaw>[];
  } = {},
) {
  const questions: ReportQuestion[] = [
    { code: "T1", text: "klinik gigi bagus di Kota Uji", named: false },
    { code: "P1", text: "tempat pasang behel di Kota Uji", named: false },
    { code: "N1", text: "jam buka Klinik Contoh Kota Uji", named: true },
  ] as ReportQuestion[];
  const jawab = (code: string, repeat: number, markdown: string | null) => ({
    code,
    repeat,
    result:
      markdown === null
        ? null
        : ({ markdown, items: [], sources: [] } as unknown as ChatgptRaw),
  });
  const chatgpt = (ubah.chatgpt ?? ((l) => l))([
    jawab(
      "T1",
      1,
      "Klinik Contoh dan Senyum Dental bagus. [situs](https://klinikcontoh.test/)",
    ),
    jawab("T1", 2, "Senyum Dental terbaik. [s](https://senyumdental.test/)"),
    jawab("P1", 1, "Senyum Dental memasang behel."),
    jawab("P1", 2, null),
    jawab("N1", 1, "Klinik Contoh buka 08.00–21.00."),
    jawab("N1", 2, "Klinik Contoh buka 08.00–21.00."),
  ] as Ask<ChatgptRaw>[]);
  const cari = (code: string, repeat: number, overview: string | null) => ({
    code,
    repeat,
    result: {
      items: overview ? [{ type: "ai_overview", markdown: overview }] : [],
    } as unknown as GoogleRaw,
  });
  const google = (ubah.google ?? ((l) => l))([
    cari("T1", 1, "Senyum Dental dan Klinik Contoh sering disebut."),
    cari("T1", 2, null),
    cari("P1", 1, null),
    cari("P1", 2, null),
    cari("N1", 1, "Klinik Contoh buka sampai 21.00."),
    { code: "N1", repeat: 2, result: null },
  ] as Ask<GoogleRaw>[]);
  const book = buildFactBook({
    questions,
    chatgpt,
    google,
    own: { brand: "Klinik Contoh", forms: [literalPattern("Klinik Contoh")] },
    competitors: [{ brand: "Senyum Dental", forms: ["senyum\\s*dental"] }],
  });
  const k: KasusRakit = {
    clinic: "Klinik Contoh",
    area: "Kota Uji",
    questions,
    nameForms: {
      tokens: ["contoh"],
      classes: [
        { form: "Klinik Contoh", class: "klinik_ini", name: "Klinik Contoh" },
        {
          form: "Contoh Dental Bogor",
          class: "cabang_lain",
          name: "Contoh Dental Bogor",
        },
      ],
      own: { brand: "Klinik Contoh", forms: ["contoh"] },
      conflicts: [],
    },
    askedOn: "1 Desember 2026",
    jawaban: { chatgpt, google },
    ...extra,
  };
  return { book, k };
}

const NASKAH = [
  "# Klinik Contoh disebut AI saat namanya ditanyakan",
  "",
  "Laporan ini menjawab empat hal.",
  "",
  "**Pertama**, bagaimana posisi Klinik Contoh.",
  "",
  "## 1. Jawaban singkat",
  "",
  "Ringkasan AI Google adalah kotak jawaban AI di Google.",
  "",
  "## 2. Posisi klinik Anda",
  "",
  "[[tabel:pertanyaan]]",
  "",
  "## 4. Siapa yang disebut",
  "",
  "[[tabel:merek]]",
  "",
  "[[tabel:situs]]",
].join("\n");

const BARU = {
  bentuk: "kotak-depan" as const,
  layanan: ["Behel"],
  hariTanya: ["1 Desember 2026"],
};

describe("rakit: the shape Spec 032 approved stays the default", () => {
  it("prints x dari y, the old heads, Lampiran A and B, and no box", () => {
    const { book, k } = kasus();
    const md = rakit(NASKAH, book, k).markdown;
    expect(md).toContain(KEPALA_TABEL["lampiran-a-b"].pertanyaan);
    expect(md).toContain(
      "| klinik gigi bagus di Kota Uji | 1 dari 2 | 1 dari 1 |",
    );
    expect(md).toContain(
      "| tempat pasang behel di Kota Uji | 0 dari 1 (1 tidak terambil) | tidak muncul |",
    );
    expect(md).toContain("| Senyum Dental | 3 dari 3 | 1 dari 1 |");
    expect(md).toContain("## Lampiran A. Cara kerja audit ini dan batasannya");
    expect(md).toContain("### Data yang gagal diambil");
    expect(md).toContain("## Lampiran B. Pertanyaan dan jawaban lengkap");
    expect(md).not.toContain(JUDUL_KOTAK);
    expect(md).not.toContain("jawaban |");
    expect(md).not.toContain(CATATAN_RINGKASAN);
    // The legend line under the question tables stays.
    expect(md).toContain(
      "| **Semua pertanyaan yang menyebut nama klinik** | **2 dari 2** | **1 dari 1** |\n\nChatGPT: disebut di berapa dari jawaban yang kami terima. Ringkasan AI Google: disebut di berapa dari kali Ringkasan AI Google muncul.\n",
    );
    // The AC-07 cells are the printed ones.
    expect(selTabel(book, k).map((c) => c.nilai)).toContain("1 dari 2");
    // The brand table keeps its heads, with no note under it.
    expect(md).toContain(
      "| Klinik | ChatGPT | Ringkasan AI Google |\n|---|---|---|\n",
    );
    expect(
      selTabel(book, k)
        .filter((c) => c.tabel === "merek")
        .map((c) => c.kolom)
        .filter((x, i, a) => a.indexOf(x) === i),
    ).toEqual(["ChatGPT", "Ringkasan AI Google"]);
  });
});

describe("rakit: the default shape, whole (review 108 N11)", () => {
  // Every line Spec 032's shape prints for this case: the title, the
  // tables, the legend under the question tables, Lampiran A and B. The
  // snapshot was written from the code whose default output the 3 exports
  // x 3 drafts probe shows unchanged since 6435d38; a change to any line,
  // the legend or Lampiran A included, fails here.
  it("prints exactly the approved report for a made-up clinic", () => {
    const { book, k } = kasus();
    const r = rakit(NASKAH, book, k);
    expect(r.catatan).toEqual([]);
    expect(r.kotakDibuang).toBe(0);
    expect(r).toMatchSnapshot();
  });
});

describe('rakit "kotak-depan": the founder\'s pattern of 8 and 10 December', () => {
  it("count cells read x dari y jawaban, an absent overview reads Ringkasan tidak muncul, the profile of each table as he edited it", () => {
    const { book, k } = kasus(BARU);
    const md = rakit(NASKAH, book, k).markdown;
    // The question tables: his heads, his note under each.
    expect(
      md
        .split("\n")
        .filter((l) => l === KEPALA_TABEL["kotak-depan"].pertanyaan),
    ).toHaveLength(2);
    expect(KEPALA_TABEL["kotak-depan"].pertanyaan).toBe(
      "| Pertanyaan | Disebut di ChatGPT | Disebut di Ringkasan AI Google* |",
    );
    expect(md).toContain(
      "| klinik gigi bagus di Kota Uji | 1 dari 2 jawaban | 1 dari 1 jawaban |",
    );
    expect(md).toContain(
      "| tempat pasang behel di Kota Uji | 0 dari 1 jawaban (1 tidak terambil) | Ringkasan tidak muncul |",
    );
    expect(md).toContain(
      "| jam buka Klinik Contoh Kota Uji | 2 dari 2 jawaban | 1 dari 1 jawaban (1 tidak terambil) |",
    );
    expect(md).toContain(
      "| **Semua pertanyaan tanpa nama klinik** | **1 dari 3 jawaban (1 tidak terambil)** | **1 dari 1 jawaban** |",
    );
    // Under each question table and under the brand table.
    expect(md.split(`\n${CATATAN_RINGKASAN}\n`)).toHaveLength(4);
    expect(CATATAN_RINGKASAN).toBe(
      "*\\*Ringkasan AI Google tidak selalu muncul.*",
    );
    expect(md).not.toMatch(/\| tidak muncul \|/);
    // No legend line: the cells say "jawaban" and the note explains the
    // overview; the second table ends with its note.
    expect(md).not.toContain("disebut di berapa dari");
    expect(md).toContain(`\n${CATATAN_RINGKASAN}\n\n## 4. Siapa yang disebut`);
    // The brand and site tables count answers too. The brand table has
    // the question tables' heads and note (his comment of 8 December,
    // "Samakan dengan judul kolom di tabel sebelumnya").
    expect(KEPALA_TABEL["kotak-depan"].merek).toBe(
      "| Klinik | Disebut di ChatGPT | Disebut di Ringkasan AI Google* |",
    );
    expect(md).toContain(
      `| Senyum Dental | 3 dari 3 jawaban | 1 dari 1 jawaban |\n\n${CATATAN_RINGKASAN}\n\nHanya pertanyaan yang tidak menyebut nama klinik.`,
    );
    expect(md).not.toContain("| Klinik | ChatGPT | Ringkasan AI Google |");
    expect(md).toContain(
      "| **Klinik Contoh (klinik Anda)** | **1 dari 3 jawaban** | **1 dari 1 jawaban** |",
    );
    expect(md).toContain(
      "| Senyum Dental | 3 dari 3 jawaban | 1 dari 1 jawaban |",
    );
    expect(md).toContain("| klinikcontoh.test | 1 dari 3 jawaban |");
    expect(md).toContain("| Tanpa kutipan situs | 1 dari 3 jawaban |");
    // The cells AC-07 samples are the cells printed, under their heads.
    const sel = selTabel(book, k);
    expect(sel.find((c) => c.key === "chatgpt.T1.sendiri")).toMatchObject({
      nilai: "1 dari 2 jawaban",
      kolom: "Disebut di ChatGPT",
    });
    expect(sel.find((c) => c.key === "google.T1.sendiri")?.kolom).toBe(
      "Disebut di Ringkasan AI Google",
    );
    expect(sel.some((c) => c.key === "google.P1.sendiri")).toBe(false);
    expect(
      sel
        .filter((c) => c.tabel === "merek")
        .map((c) => c.kolom)
        .filter((x, i, a) => a.indexOf(x) === i),
    ).toEqual(["Disebut di ChatGPT", "Disebut di Ringkasan AI Google"]);
    // Each sampled cell is printed as it is (a total row in bold).
    for (const c of sel)
      expect(
        [`| ${c.nilai} |`, `| **${c.nilai}** |`].some((x) => md.includes(x)),
        c.key,
      ).toBe(true);
  });

  it("puts Audit <tanggal> under the title, the box after the opening and before section 1, and one appendix", () => {
    const { book, k } = kasus(BARU);
    const r = rakit(NASKAH, book, k);
    const md = r.markdown;
    expect(
      md.startsWith(
        "# Klinik Contoh disebut AI saat namanya ditanyakan\n\nAudit 1 Desember 2026\n\nLaporan ini menjawab empat hal.",
      ),
    ).toBe(true);
    const at = (s: string) => md.indexOf(s);
    expect(at("**Pertama**, bagaimana posisi")).toBeLessThan(at(JUDUL_KOTAK));
    expect(at(JUDUL_KOTAK)).toBeLessThan(at("## 1. Jawaban singkat"));
    expect(md.split(`\n${JUDUL_KOTAK}\n`)).toHaveLength(2);
    expect(JUDUL_LAMPIRAN).toBe(
      "## Lampiran. Pertanyaan dan jawaban lengkap, per putaran",
    );
    expect(md).toContain(`---\n\n${JUDUL_LAMPIRAN}\n`);
    expect(md).not.toMatch(/Lampiran [AB]\b/);
    expect(r.catatan).toEqual([
      'baris "Audit 1 Desember 2026" di bawah judul dipasang kode',
    ]);
    // The writer's own line stays; a wrong date or the old data line goes.
    const sendiri = NASKAH.replace(
      "\n\nLaporan ini",
      "\n\nAudit 1 Desember 2026\n\nLaporan ini",
    );
    expect(rakit(sendiri, book, k).catatan).toEqual([]);
    const salah = rakit(
      NASKAH.replace(
        "\n\nLaporan ini menjawab empat hal.",
        "\n\nLaporan ini menjawab empat hal.\n\nDiperiksa 1 Desember 2026 · 3 pertanyaan · Disusun oleh Nuave\n\nAudit 9 Desember 2026",
      ),
      book,
      k,
    );
    expect(salah.markdown).not.toContain("Diperiksa 1 Desember");
    expect(salah.markdown).not.toContain("Audit 9 Desember");
    expect(salah.markdown.split("Audit 1 Desember 2026")).toHaveLength(2);
    expect(salah.catatan.join(" ")).toContain("dibetulkan kode");
  });

  // Review 108 N2 and 108b N1: one date line, whatever the writer
  // copied from the gold example or wrote instead.
  it.each([
    [
      "the gold example's head: H1, an H2 subtitle, then the date line",
      "# Klinik Contoh disebut AI\n\n## Saat namanya ditanyakan\n\nAudit 1 Desember 2026\n\nLaporan ini menjawab empat hal.",
      "# Klinik Contoh disebut AI\n\nAudit 1 Desember 2026\n\n## Saat namanya ditanyakan\n\nLaporan ini menjawab empat hal.",
    ],
    [
      "a date line with numbers after it",
      "# Klinik Contoh disebut AI\n\nAudit 1 Desember 2026 · 3 pertanyaan · 6 jawaban\n\nLaporan ini menjawab empat hal.",
      "# Klinik Contoh disebut AI\n\nAudit 1 Desember 2026\n\nLaporan ini menjawab empat hal.",
    ],
    [
      "Diperiksa <tanggal> without the dot",
      "# Klinik Contoh disebut AI\n\n**Diperiksa 1 Desember 2026**\n\nLaporan ini menjawab empat hal.",
      "# Klinik Contoh disebut AI\n\nAudit 1 Desember 2026\n\nLaporan ini menjawab empat hal.",
    ],
    // Review 111 K5: the bold mark after the colon.
    [
      "a bold label with its colon inside: **Audit:** <tanggal>",
      "# Klinik Contoh disebut AI\n\n**Audit:** 1 Desember 2026\n\nLaporan ini menjawab empat hal.",
      "# Klinik Contoh disebut AI\n\nAudit 1 Desember 2026\n\nLaporan ini menjawab empat hal.",
    ],
    [
      "Audit <tanggal>, then **Tanggal audit:** <tanggal>",
      "# Klinik Contoh disebut AI\n\nAudit 1 Desember 2026\n\n**Tanggal audit:** 1 Desember 2026\n\nLaporan ini menjawab empat hal.",
      "# Klinik Contoh disebut AI\n\nAudit 1 Desember 2026\n\nLaporan ini menjawab empat hal.",
    ],
    [
      "__Audit__: <tanggal>, 3 pertanyaan",
      "# Klinik Contoh disebut AI\n\n__Audit__: 1 Desember 2026, 3 pertanyaan\n\nLaporan ini menjawab empat hal.",
      "# Klinik Contoh disebut AI\n\nAudit 1 Desember 2026\n\nLaporan ini menjawab empat hal.",
    ],
    [
      "two date lines, one with another date, after the opening",
      "# Klinik Contoh disebut AI\n\nAudit 1 Desember 2026\n\nLaporan ini menjawab empat hal.\n\n_Audit 9 Desember 2026_",
      "# Klinik Contoh disebut AI\n\nAudit 1 Desember 2026\n\nLaporan ini menjawab empat hal.",
    ],
  ])(
    "%s: exactly one Audit line, right under the title",
    (_n, kepala, hasil) => {
      const { book, k } = kasus(BARU);
      const naskah = NASKAH.replace(
        "# Klinik Contoh disebut AI saat namanya ditanyakan\n\nLaporan ini menjawab empat hal.",
        kepala,
      );
      expect(naskah).not.toBe(NASKAH);
      const r = rakit(naskah, book, k);
      expect(r.markdown.startsWith(`${hasil}\n\n`)).toBe(true);
      const kepalaHasil = r.markdown.slice(0, r.markdown.indexOf("## 1. "));
      expect(kepalaHasil.match(/^.*(?:Audit|Diperiksa) \d.*$/gm)).toEqual([
        "Audit 1 Desember 2026",
      ]);
      expect(kepalaHasil).not.toMatch(/Audit[*_]*:|Tanggal audit/i);
      expect(r.catatan.length).toBeGreaterThan(0);
      if (kepala.includes("**Audit:**"))
        expect(r.catatan).toEqual([
          'baris tanggal ("**Audit:** 1 Desember 2026") ditulis kode sebagai "Audit 1 Desember 2026"',
        ]);
    },
  );

  it("a sentence that starts with Audit and a date is the writer's prose, not a date line", () => {
    const { book, k } = kasus(BARU);
    const kalimat =
      "Audit 1 Desember 2026 menunjukkan Klinik Contoh disebut saat namanya ditanyakan.";
    const r = rakit(
      NASKAH.replace(
        "\n\nLaporan ini menjawab empat hal.",
        `\n\nAudit 1 Desember 2026\n\nLaporan ini menjawab empat hal.\n\n${kalimat}`,
      ),
      book,
      k,
    );
    expect(r.markdown).toContain(kalimat);
    expect(r.catatan).toEqual([]);
    // Review 111 K5: nor one with a comma after the date that goes on as
    // a sentence; a date line with a count after a comma is one.
    const koma =
      "Audit 1 Desember 2026, dengan 3 pertanyaan, menunjukkan Klinik Contoh jarang disebut.";
    const r2 = rakit(
      NASKAH.replace(
        "\n\nLaporan ini menjawab empat hal.",
        `\n\nAudit 1 Desember 2026\n\nLaporan ini menjawab empat hal.\n\n${koma}`,
      ),
      book,
      k,
    );
    expect(r2.markdown).toContain(koma);
    expect(r2.catatan).toEqual([]);
    const garis = (t: string) => t.match(BARIS_TANGGAL) ?? [];
    expect(garis(koma)).toEqual([]);
    expect(garis(kalimat)).toEqual([]);
    for (const baris of [
      "Audit 1 Desember 2026, 3 pertanyaan",
      "**Audit:** 1 Desember 2026",
      "**Tanggal audit:** 1 Desember 2026",
      "Tanggal audit: 1 Desember 2026.",
      "Diperiksa 14 November 2026 · 18 pertanyaan · Disusun oleh Nuave",
    ])
      expect(garis(baris), baris).toEqual([baris]);
  });

  it("the box: in the order of the writing rules, in the founder's words, with the arithmetic and the split computed from the fact book", () => {
    const { book, k } = kasus(BARU);
    expect(kotakCaraKerja(book, k)).toBe(
      [
        "## Cara kerja audit ini",
        "",
        '- **Gambaran umum.** Untuk mengetahui bagaimana klinik Anda disebut oleh AI, kami menyiapkan 3 pertanyaan berbahasa Indonesia untuk dikirim ke ChatGPT dan Google. Sebanyak 2 pertanyaan tidak menyebut nama klinik, sama seperti cara pasien baru bertanya. Misalnya, "tempat pasang behel di Kota Uji". Sebanyak 1 pertanyaan lainnya menyebut nama Klinik Contoh.',
        "- Setiap pertanyaan kami ajukan 2 kali, karena jawaban AI bisa berubah dari satu jawaban ke jawaban lainnya. Jadi, kami bertanya masing-masing 6 kali ke ChatGPT dan Ringkasan AI Google.",
        "- **ChatGPT.** Dari 6 pertanyaan yang kami ajukan, kami menerima 5 jawaban dari ChatGPT. Rinciannya, 3 jawaban untuk pertanyaan yang tidak menyebut nama klinik (2 pertanyaan x 2 kali ditanyakan, 1 jawaban gagal diambil), dan 2 jawaban untuk pertanyaan yang menyebut nama klinik (1 pertanyaan x 2 kali ditanyakan). Jawaban yang gagal diambil tidak masuk hitungan mana pun.",
        "- **Ringkasan AI Google.** Ringkasan AI Google tidak selalu muncul di hasil pencarian Google. Dari 5 pencarian Google, Ringkasan AI Google hanya muncul 2 kali. Sebanyak 1 pencarian Google gagal diambil dan tidak masuk hitungan mana pun.",
        "- Rinciannya, Ringkasan AI Google muncul 1 kali dari 4 pencarian untuk pertanyaan yang tidak menyebut nama klinik, dan muncul 1 kali dari 1 pencarian untuk pertanyaan yang menyebut nama klinik.",
        '- **Cara menghitung.** "Disebut" berarti salah satu bentuk nama di bawah muncul di jawaban AI. Nama yang ditulis sebagai tautan dalam jawaban juga dihitung.',
        '- Label sumber yang berdiri sendiri, misalnya di baris "Sumber" atau sesudah kalimat selesai, tidak dihitung. Alamat situs juga tidak dihitung.',
        "- Kartu klinik di samping jawaban ChatGPT dan peta Google dihitung terpisah. Merek pesaing dihitung dengan cara yang sama.",
        "",
        "### Bentuk nama yang dihitung sebagai Klinik Contoh",
        "",
        "- Klinik Contoh",
        "",
        "Bentuk nama berikut ditemukan di jawaban, tetapi tidak dihitung karena menunjuk cabang atau klinik lain:",
        "",
        "- Contoh Dental Bogor",
        "",
        "### Batasan laporan ini",
        "",
        "- Semua jawaban diambil pada satu hari. Jawaban AI bisa berubah dari hari ke hari.",
        "- Peta Google bergantung pada lokasi orang yang mencari. Audit ini memakai satu lokasi pencarian.",
        "- Tidak ada pihak yang bisa menjamin hasil yang pasti dalam jawaban AI, termasuk rekomendasi kami.",
      ].join("\n"),
    );
    // No kitchen: no list of what failed, no date line, no tool talk.
    const md = rakit(NASKAH, book, k).markdown;
    const kotak = md.slice(md.indexOf(JUDUL_KOTAK), md.indexOf("## 1. "));
    expect(kotak).not.toMatch(
      /Data yang gagal diambil|Tanggal\.|Batas yang perlu Anda ingat|penilaian dari bukti tidak langsung|poster promo|kualitas layanan/,
    );
  });

  it("the example question comes from the service the owner wants pushed, else the first question without the name", () => {
    const { k } = kasus();
    expect(contohPertanyaan({ ...k, layanan: ["Behel"] })).toBe(
      "tempat pasang behel di Kota Uji",
    );
    expect(contohPertanyaan({ ...k, layanan: ["Pasang behel gigi"] })).toBe(
      "tempat pasang behel di Kota Uji",
    );
    expect(contohPertanyaan({ ...k, layanan: ["Veneer"] })).toBe(
      "klinik gigi bagus di Kota Uji",
    );
    expect(contohPertanyaan({ ...k, layanan: [] })).toBe(
      "klinik gigi bagus di Kota Uji",
    );
  });

  it("takes out a box the writer wrote, and the gold example's section 8 heading with it", () => {
    const { book, k } = kasus(BARU);
    const r = rakit(
      NASKAH.replace(
        "## 1. Jawaban singkat",
        "## Cara kerja audit ini\n\nKarangan penulis.\n\n### Batas\n\nJuga karangan.\n\n## 1. Jawaban singkat",
      ),
      book,
      k,
    );
    expect(r.markdown).not.toContain("Karangan penulis");
    expect(r.markdown).not.toContain("Juga karangan");
    expect(r.markdown.split(`\n${JUDUL_KOTAK}\n`)).toHaveLength(2);
    expect(r.catatan.join(" ")).toContain(
      'penulis menulis bagian "Cara kerja" sendiri',
    );
    expect(r.kotakDibuang).toBe(
      "## Cara kerja audit ini\n\nKarangan penulis.\n\n### Batas\n\nJuga karangan."
        .length,
    );
  });

  // Review 108 B1: a box heading inside a numbered section never takes the
  // section's own text with it.
  const SATU = [
    "## 1. Jawaban singkat",
    "",
    "Klinik Contoh disebut di sebagian jawaban.",
    "",
    "Sekarang posisi Klinik Contoh: disebut saat namanya ditanyakan.",
    "",
    "**Tiga hal yang perlu dikerjakan, sesuai prioritasnya:**",
    "",
    "**Pertama**, lengkapi halaman behel.",
    "",
    "**Kedua**, minta ulasan.",
    "",
    "**Ketiga**, samakan jam buka.",
  ].join("\n");
  const DENGAN_SATU = NASKAH.replace(
    "## 1. Jawaban singkat\n\nRingkasan AI Google adalah kotak jawaban AI di Google.",
    SATU,
  );
  const bagianSatu = (md: string) =>
    md.slice(md.indexOf("## 1. Jawaban singkat"), md.indexOf("## 2. "));

  it.each([
    ["an H3 box in the middle of section 1", "### Cara kerja audit ini"],
    ["an H2 box in the middle of section 1", "## Cara kerja audit ini"],
    ["the gold example's box at H3", "### Cara kerja dan batasnya"],
  ])(
    "%s: only its heading goes, section 1 keeps every line, with a note",
    (_nama, judul) => {
      const { book, k } = kasus(BARU);
      const r = rakit(
        DENGAN_SATU.replace(
          "Sekarang posisi",
          `${judul}\n\nKami bertanya 3 pertanyaan.\n\nSekarang posisi`,
        ),
        book,
        k,
      );
      const satu = bagianSatu(r.markdown);
      for (const line of SATU.split("\n").filter(Boolean))
        expect(satu).toContain(line);
      expect(satu).toContain("Kami bertanya 3 pertanyaan.");
      expect(satu).not.toContain(judul);
      expect(r.markdown.split(`\n${JUDUL_KOTAK}\n`)).toHaveLength(2);
      expect(r.kotakDibuang).toBe(judul.length);
      // Review 111 K1: the runner holds a report with one of these.
      expect(r.kotakDiBagian).toEqual(["1"]);
      expect(r.catatan.join(" ")).toContain(
        `judul "${judul.replace(/^#+ /, "")}" buatan penulis di dalam bagian 1 dibuang; teks di bawahnya tetap ada karena bisa jadi isi bagian itu, periksa`,
      );
    },
  );

  // Review 111 K1: after section 1 as well, the section's text is never
  // cut; each heading taken out is counted by its section.
  it("box headings after section 1 lose only the heading and are counted by section", () => {
    const { book, k } = kasus(BARU);
    const kotak =
      "## Cara kerja dan batasnya\n\nKami mengajukan 99 pertanyaan.\n\n### Data yang gagal diambil\n\n- Halaman wa.me gagal dibuka.";
    const r = rakit(
      DENGAN_SATU.replace(
        "## 2. ",
        `### Cara kerja audit ini\n\nIsi.\n\n## 2. `,
      )
        .trimEnd()
        .concat(`\n\n${kotak}\n`),
      book,
      k,
    );
    expect(r.markdown).toContain("Kami mengajukan 99 pertanyaan.");
    expect(r.markdown).toContain("Halaman wa.me gagal dibuka.");
    expect(r.kotakDiBagian).toHaveLength(2);
    expect(r.kotakDiBagian[0]).toBe("1");
    expect(r.kotakDiBagian[1]).not.toBe("1");
    expect(rakit(DENGAN_SATU, book, k).kotakDiBagian).toEqual([]);
  });

  it("an H3 box right under the section 1 heading keeps the section's text", () => {
    const { book, k } = kasus(BARU);
    const r = rakit(
      DENGAN_SATU.replace(
        "## 1. Jawaban singkat\n\n",
        "## 1. Jawaban singkat\n\n### Cara kerja audit ini\n\n",
      ),
      book,
      k,
    );
    const satu = bagianSatu(r.markdown);
    for (const line of SATU.split("\n").filter(Boolean))
      expect(satu).toContain(line);
    expect(satu.length).toBeGreaterThan(SATU.length - 5);
    expect(r.kotakDibuang).toBe("### Cara kerja audit ini".length);
  });

  it("a box before section 1 goes whole, up to the next heading of any level, and never past section 1", () => {
    const { book, k } = kasus(BARU);
    const r = rakit(
      DENGAN_SATU.replace(
        "**Pertama**, bagaimana posisi Klinik Contoh.",
        "**Pertama**, bagaimana posisi Klinik Contoh.\n\n### Cara kerja audit ini\n\nKami bertanya 3 pertanyaan.\n\n#### Batas\n\nSatu hari.",
      ),
      book,
      k,
    );
    expect(r.markdown).not.toContain("Kami bertanya 3 pertanyaan.");
    expect(r.markdown).not.toContain("Satu hari.");
    expect(r.markdown).toContain(
      "**Pertama**, bagaimana posisi Klinik Contoh.",
    );
    for (const line of SATU.split("\n").filter(Boolean))
      expect(bagianSatu(r.markdown)).toContain(line);
    expect(r.kotakDibuang).toBe(
      "### Cara kerja audit ini\n\nKami bertanya 3 pertanyaan.\n\n#### Batas\n\nSatu hari."
        .length,
    );
    // A heading of the same level after the box ends it: the text under
    // it is the opening's, and stays.
    const lanjut = rakit(
      DENGAN_SATU.replace(
        "Laporan ini menjawab empat hal.",
        "## Cara kerja audit ini\n\nKami bertanya.\n\n## Ringkasan\n\nLaporan ini menjawab empat hal.",
      ),
      book,
      k,
    );
    expect(lanjut.markdown).not.toContain("Kami bertanya.");
    expect(lanjut.markdown).toContain(
      "## Ringkasan\n\nLaporan ini menjawab empat hal.",
    );
  });

  // Review 111 K4: the opening after a writer's box, worded otherwise,
  // or only its four points, once went with the box, and nothing held it.
  it.each([
    [
      "an opening worded otherwise",
      "Laporan ini menjawab empat hal.",
      "Ada empat hal yang kami jawab.",
    ],
    ["only the four points", "Laporan ini menjawab empat hal.\n\n", ""],
    [
      "the four points as a list",
      "Laporan ini menjawab empat hal.\n\n**Pertama**",
      "- **Pertama**",
    ],
  ])(
    "a box before %s takes only itself; the opening stays",
    (_n, dari, jadi) => {
      const { book, k } = kasus(BARU);
      const kotak =
        "## Cara kerja audit ini\n\n- **Pertanyaan.** Kami mengajukan 99 pertanyaan.\n\n### Batas yang perlu Anda ingat\n\n- Satu hari saja.";
      const naskah = NASKAH.replace(dari, `${kotak}\n\n${jadi}`);
      expect(naskah).toContain(kotak);
      const r = rakit(naskah, book, k);
      expect(r.markdown).not.toContain("99 pertanyaan");
      expect(r.markdown).not.toContain("Satu hari saja.");
      if (jadi.includes("empat hal")) expect(r.markdown).toContain(jadi);
      expect(r.markdown).toContain(
        "**Pertama**, bagaimana posisi Klinik Contoh.",
      );
      expect(r.kotakDibuang).toBe(kotak.length);
      expect(r.markdown.indexOf("**Pertama**")).toBeLessThan(
        r.markdown.indexOf(JUDUL_KOTAK),
      );
    },
  );

  // Review 108 N3, Astra PR #280 finding 6: the writer's box and appendix
  // in the forms that once stayed.
  it.each([
    ["a box as a bold line", "**Cara kerja audit ini**"],
    ["a box called after the report", "## Cara kerja laporan ini"],
    ["a box in capitals at H4", "#### CARA KERJA AUDIT INI"],
  ])(
    "%s before section 1 goes, and the opening after it stays",
    (_n, judul) => {
      const { book, k } = kasus(BARU);
      const r = rakit(
        NASKAH.replace(
          "Laporan ini menjawab empat hal.",
          `${judul}\n\nKami bertanya 3 pertanyaan.\n\nLaporan ini menjawab empat hal.`,
        ),
        book,
        k,
      );
      expect(r.markdown).not.toContain("Kami bertanya 3 pertanyaan.");
      expect(r.markdown).not.toContain(judul);
      expect(r.markdown).toContain(
        "Laporan ini menjawab empat hal.\n\n**Pertama**, bagaimana posisi Klinik Contoh.",
      );
      expect(r.markdown.split(`\n${JUDUL_KOTAK}\n`)).toHaveLength(2);
      expect(r.catatan.join(" ")).toContain(
        'penulis menulis bagian "Cara kerja" sendiri',
      );
    },
  );

  it.each([
    "## LAMPIRAN",
    "## **Lampiran**",
    "#### Lampiran",
    "**Lampiran**",
    "## Lampiran: pertanyaan",
  ])(
    "the writer's appendix %s is cut in kotak-depan; the default shape is as before",
    (judul) => {
      const { book, k } = kasus(BARU);
      const naskah = `${NASKAH}\n\n${judul}\n\nKarangan lampiran.`;
      const md = rakit(naskah, book, k).markdown;
      expect(md).not.toContain("Karangan lampiran.");
      expect(md.match(/^(?:#{1,6} |\*\*).*lampiran.*$/gim)).toEqual([
        JUDUL_LAMPIRAN,
      ]);
      // The default shape (Spec 032) cuts what it always cut, nothing more.
      const lama = rakit(naskah, book, { ...k, bentuk: "lampiran-a-b" });
      expect(lama.markdown.includes("Karangan lampiran.")).toBe(
        !/^#{1,3}[ \t]*(?:\d+\.[ \t]*)?Lampiran\b/m.test(judul),
      );
    },
  );

  it("a heading or bold line that holds Cara kerja or Lampiran but is not a box or an appendix stays, with a note", () => {
    const { book, k } = kasus(BARU);
    const r = rakit(
      NASKAH.replace(
        "## 4. Siapa yang disebut",
        "### Cara kerja bot membaca halaman\n\nBot membaca teks.\n\n**Lampiran harga di halaman cabang**\n\nDaftar harga.\n\n## 4. Siapa yang disebut",
      ),
      book,
      k,
    );
    expect(r.markdown).toContain(
      "### Cara kerja bot membaca halaman\n\nBot membaca teks.",
    );
    expect(r.markdown).toContain("**Lampiran harga di halaman cabang**");
    expect(r.catatan).toEqual(
      expect.arrayContaining([
        'judul "Cara kerja bot membaca halaman" memuat "Cara kerja" atau "Lampiran", tetapi bukan kotak atau lampiran yang dikenali kode: dibiarkan, periksa',
        'judul "Lampiran harga di halaman cabang" memuat "Cara kerja" atau "Lampiran", tetapi bukan kotak atau lampiran yang dikenali kode: dibiarkan, periksa',
      ]),
    );
  });

  // Review 111 K7: the method, the limits and an appendix under other
  // names stay, with a note; code's own "Batasan laporan ini" is not one.
  it.each([
    "## Batasan laporan ini",
    "## Metodologi",
    "## Appendix",
    "##### Lampiran",
    "**Metode audit**",
  ])("%s outside code's box stays, with a note", (judul) => {
    const { book, k } = kasus(BARU);
    const r = rakit(
      NASKAH.replace(
        "## 4. Siapa yang disebut",
        `${judul}\n\nKarangan penulis.\n\n## 4. Siapa yang disebut`,
      ),
      book,
      k,
    );
    expect(r.markdown).toContain(`${judul}\n\nKarangan penulis.`);
    const teks = judul.replace(/^#+[ \t]*/, "").replace(/\*/g, "");
    expect(
      r.catatan.filter((c) => c.startsWith(`judul "${teks}"`)),
    ).toHaveLength(1);
  });

  it("code's own box and appendix give no such note", () => {
    const { book, k } = kasus(BARU);
    const r = rakit(NASKAH, book, k);
    expect(r.markdown).toContain("### Batasan laporan ini");
    expect(r.catatan.filter((c) => /^judul "/.test(c))).toEqual([]);
  });

  it("the default shape reports no box taken out", () => {
    const { book, k } = kasus();
    expect(rakit(NASKAH, book, k).kotakDibuang).toBe(0);
    expect(rakit(NASKAH, book, k).kotakDiBagian).toEqual([]);
  });
});

// Astra, PR #280 finding 1: a search that failed is never "Ringkasan
// tidak muncul", and how often a question was asked is read from its own
// records.
describe('rakit "kotak-depan": no result received is not "no overview"', () => {
  const tanpaHasil = (l: Ask<GoogleRaw>[]) =>
    l.map((a) => ({ ...a, result: null }));
  const tanpaRingkasan = (l: Ask<GoogleRaw>[]) =>
    l.map((a) => ({
      ...a,
      result: { items: [] } as unknown as GoogleRaw,
    }));
  const baris = (md: string, awal: string) =>
    md.split("\n").filter((l) => l.startsWith(awal));

  it("every overview absent: Ringkasan tidak muncul, and the box says it never showed", () => {
    const { book, k } = kasus(BARU, { google: tanpaRingkasan });
    const md = rakit(NASKAH, book, k).markdown;
    expect(baris(md, "| **Semua")).toEqual([
      "| **Semua pertanyaan tanpa nama klinik** | **1 dari 3 jawaban (1 tidak terambil)** | **Ringkasan tidak muncul** |",
      "| **Semua pertanyaan yang menyebut nama klinik** | **2 dari 2 jawaban** | **Ringkasan tidak muncul** |",
    ]);
    expect(md).toContain(
      "| **Klinik Contoh (klinik Anda)** | **1 dari 3 jawaban** | **Ringkasan tidak muncul** |",
    );
    const kotak = kotakCaraKerja(book, k);
    expect(kotak).toContain(
      "Dari 6 pencarian Google, Ringkasan AI Google tidak muncul sama sekali.",
    );
    expect(kotak).toContain(
      "- Rinciannya, Ringkasan AI Google tidak muncul di 4 pencarian untuk pertanyaan yang tidak menyebut nama klinik, dan tidak muncul di 2 pencarian untuk pertanyaan yang menyebut nama klinik.",
    );
  });

  it("every search failed: tidak terambil everywhere, never Ringkasan tidak muncul, and the box says nothing came back", () => {
    const { book, k } = kasus(BARU, { google: tanpaHasil });
    const md = rakit(NASKAH, book, k).markdown;
    expect(md).not.toContain("Ringkasan tidak muncul");
    expect(baris(md, "| **Semua")).toEqual([
      "| **Semua pertanyaan tanpa nama klinik** | **1 dari 3 jawaban (1 tidak terambil)** | **tidak terambil** |",
      "| **Semua pertanyaan yang menyebut nama klinik** | **2 dari 2 jawaban** | **tidak terambil** |",
    ]);
    expect(md).toContain(
      "| **Klinik Contoh (klinik Anda)** | **1 dari 3 jawaban** | **tidak terambil** |",
    );
    expect(md).toContain(
      "| Senyum Dental | 3 dari 3 jawaban | tidak terambil |",
    );
    const kotak = kotakCaraKerja(book, k);
    expect(kotak).not.toMatch(/Dari 0 pencarian|tidak muncul/);
    expect(kotak).toContain(
      "**Ringkasan AI Google.** Ringkasan AI Google tidak selalu muncul di hasil pencarian Google. Semua 6 pencarian Google gagal diambil, jadi kami tidak tahu apakah Ringkasan AI Google muncul.",
    );
    expect(kotak).not.toContain("- Rinciannya, Ringkasan AI Google");
  });

  it("some searches failed: a group with nothing back says so, the other counts what came back", () => {
    const { book, k } = kasus(BARU, {
      google: (l) =>
        l.map((a) => (a.code === "N1" ? { ...a, result: null } : a)),
    });
    const md = rakit(NASKAH, book, k).markdown;
    expect(baris(md, "| **Semua")).toEqual([
      "| **Semua pertanyaan tanpa nama klinik** | **1 dari 3 jawaban (1 tidak terambil)** | **1 dari 1 jawaban** |",
      "| **Semua pertanyaan yang menyebut nama klinik** | **2 dari 2 jawaban** | **tidak terambil** |",
    ]);
    expect(md).toContain(
      "| jam buka Klinik Contoh Kota Uji | 2 dari 2 jawaban | tidak terambil |",
    );
    const kotak = kotakCaraKerja(book, k);
    expect(kotak).toContain(
      "Dari 4 pencarian Google, Ringkasan AI Google hanya muncul 1 kali. Sebanyak 2 pencarian Google gagal diambil dan tidak masuk hitungan mana pun.",
    );
    expect(kotak).toContain(
      "- Rinciannya, Ringkasan AI Google muncul 1 kali dari 4 pencarian untuk pertanyaan yang tidak menyebut nama klinik, dan tidak bisa kami lihat untuk pertanyaan yang menyebut nama klinik, karena kedua pencariannya gagal diambil.",
    );
    // Within a group, a failure next to answers that came back reads as
    // both.
    const { book: b2, k: k2 } = kasus(BARU, {
      google: (l) =>
        tanpaRingkasan(l).map((a) =>
          a.code === "P1" && a.repeat === 2 ? { ...a, result: null } : a,
        ),
    });
    expect(baris(rakit(NASKAH, b2, k2).markdown, "| **Semua")[0]).toBe(
      "| **Semua pertanyaan tanpa nama klinik** | **1 dari 3 jawaban (1 tidak terambil)** | **Ringkasan tidak muncul (1 tidak terambil)** |",
    );
  });

  it("uneven rounds: how often each question was asked comes from its own records", () => {
    const { book, k } = kasus(BARU, {
      chatgpt: (l) => l.filter((a) => !(a.code === "T1" && a.repeat === 2)),
      google: (l) => l.filter((a) => !(a.code === "T1" && a.repeat === 2)),
    });
    const kotak = kotakCaraKerja(book, k);
    expect(kotak).toContain(
      "- Setiap pertanyaan kami ajukan 1 sampai 2 kali, karena jawaban AI bisa berubah dari satu jawaban ke jawaban lainnya.",
    );
    expect(kotak).toContain(
      "Jadi, kami bertanya masing-masing 5 kali ke ChatGPT dan Ringkasan AI Google.",
    );
    expect(kotak).toContain(
      "2 jawaban untuk pertanyaan yang tidak menyebut nama klinik (3 kali ditanyakan, 1 jawaban gagal diambil), dan 2 jawaban untuk pertanyaan yang menyebut nama klinik (1 pertanyaan x 2 kali ditanyakan)",
    );
    expect(kotak).not.toContain("2 pertanyaan x 2 kali");
    // Review 111 K3 (M09): each engine's own records. Google asked T1
    // once, ChatGPT twice: the range and the totals say so.
    const { book: b2, k: k2 } = kasus(BARU, {
      google: (l) => l.filter((a) => !(a.code === "T1" && a.repeat === 2)),
    });
    const kotak2 = kotakCaraKerja(b2, k2);
    expect(kotak2).toContain(
      "- Setiap pertanyaan kami ajukan 1 sampai 2 kali, karena jawaban AI bisa berubah dari satu jawaban ke jawaban lainnya. Jadi, kami bertanya 6 kali ke ChatGPT dan 5 kali ke Ringkasan AI Google.",
    );
  });

  it("the box writes hanya only when the overview showed in at most two thirds of the searches", () => {
    const dengan = (ada: (a: Ask<GoogleRaw>) => boolean) => {
      const { book, k } = kasus(BARU, {
        google: (l) =>
          l.map((a) =>
            a.result
              ? {
                  ...a,
                  result: {
                    items: ada(a)
                      ? [{ type: "ai_overview", markdown: "Teks." }]
                      : [],
                  } as unknown as GoogleRaw,
                }
              : a,
          ),
      });
      return kotakCaraKerja(book, k);
    };
    // 4 of 5: most searches, so no "hanya".
    expect(dengan((a) => !(a.code === "P1" && a.repeat === 2))).toContain(
      "Dari 5 pencarian Google, Ringkasan AI Google muncul 4 kali.",
    );
    // 3 of 5: at most two thirds, so "hanya" (Yasir's 50 of 90 is 56%).
    expect(dengan((a) => a.code !== "P1")).toContain(
      "Dari 5 pencarian Google, Ringkasan AI Google hanya muncul 3 kali.",
    );
    // 2 of 5, and exactly half of 4 (N1 failed both times): "hanya".
    expect(dengan((a) => a.code === "T1")).toContain(
      "Dari 5 pencarian Google, Ringkasan AI Google hanya muncul 2 kali.",
    );
    const { book, k } = kasus(BARU, {
      google: (l) =>
        l.map((a) =>
          a.code === "N1"
            ? { ...a, result: null }
            : {
                ...a,
                result: {
                  items:
                    a.code === "T1"
                      ? [{ type: "ai_overview", markdown: "Teks." }]
                      : [],
                } as unknown as GoogleRaw,
              },
        ),
    });
    expect(kotakCaraKerja(book, k)).toContain(
      "Dari 4 pencarian Google, Ringkasan AI Google hanya muncul 2 kali.",
    );
  });

  // Review 111 K3 (M33): the boundary itself. Two thirds of 90 is 60.
  it.each([
    [50, "Dari 90 pencarian Google, Ringkasan AI Google hanya muncul 50 kali."],
    [60, "Dari 90 pencarian Google, Ringkasan AI Google hanya muncul 60 kali."],
    [61, "Dari 90 pencarian Google, Ringkasan AI Google muncul 61 kali."],
    [68, "Dari 90 pencarian Google, Ringkasan AI Google muncul 68 kali."],
  ])("%i overviews of 90 searches: %s", (muncul, kalimat) => {
    const fakta = (x: number, y: number) => ({ x, y, ids: [] });
    const book = {
      facts: {
        "chatgpt.T1.tidak_terambil": fakta(0, 90),
        "google.T1.tidak_terambil": fakta(0, 90),
        "google.T1.muncul": fakta(muncul, 90),
      },
      evidence: {},
    } as unknown as Parameters<typeof kotakCaraKerja>[0];
    const kotak = kotakCaraKerja(book, {
      clinic: "Klinik Contoh",
      area: "Kota Uji",
      questions: [
        { code: "T1", text: "klinik gigi bagus di Kota Uji", named: false },
      ] as ReportQuestion[],
      nameForms: null,
      askedOn: "1 Desember 2026",
      bentuk: "kotak-depan",
    });
    expect(kotak).toContain(kalimat);
  });

  it("the box says the answers were taken on one day only when they were, and gives the days otherwise", () => {
    const batas = (hariTanya?: string[]) => {
      const { book, k } = kasus({ ...BARU, hariTanya });
      const kotak = kotakCaraKerja(book, k);
      return kotak
        .slice(kotak.indexOf("### Batasan laporan ini"))
        .split("\n")[2];
    };
    expect(batas(["1 Desember 2026"])).toBe(
      "- Semua jawaban diambil pada satu hari. Jawaban AI bisa berubah dari hari ke hari.",
    );
    expect(batas(["1 Desember 2026", "2 Desember 2026"])).toBe(
      "- Jawaban diambil pada 1 Desember 2026 dan 2 Desember 2026. Jawaban AI bisa berubah dari hari ke hari.",
    );
    expect(
      batas(["30 November 2026", "1 Desember 2026", "3 Desember 2026"]),
    ).toBe(
      "- Jawaban diambil dari 30 November 2026 sampai 3 Desember 2026. Jawaban AI bisa berubah dari hari ke hari.",
    );
    // Days not known: no claim about them.
    expect(batas(undefined)).toBe(
      "- Jawaban AI bisa berubah dari hari ke hari.",
    );
  });

  // Review 111 K2: the appendix says the same days as the box; the
  // default shape keeps its one date.
  it("the appendix names the days the answers were taken, as the box does", () => {
    const pengantar = (
      hariTanya: string[] | undefined,
      bentuk: "kotak-depan" | "lampiran-a-b" = "kotak-depan",
    ) => {
      const { book, k } = kasus({ ...BARU, bentuk, hariTanya });
      return /^Lampiran ini memuat .*$/m.exec(
        rakit(NASKAH, book, k).markdown,
      )![0];
    };
    const tanggal = kasus(BARU).k.askedOn;
    expect(pengantar(["1 Desember 2026"])).toContain(
      `seperti yang kami terima pada ${tanggal}.`,
    );
    expect(pengantar(undefined)).toContain(
      `seperti yang kami terima pada ${tanggal}.`,
    );
    expect(pengantar(["1 Desember 2026", "2 Desember 2026"])).toContain(
      "seperti yang kami terima pada 1 Desember 2026 dan 2 Desember 2026.",
    );
    expect(
      pengantar(["30 November 2026", "1 Desember 2026", "3 Desember 2026"]),
    ).toContain(
      "seperti yang kami terima dari 30 November 2026 sampai 3 Desember 2026.",
    );
    expect(
      pengantar(["1 Desember 2026", "2 Desember 2026"], "lampiran-a-b"),
    ).toContain(`seperti yang kami terima pada ${tanggal}.`);
  });

  it("the box uses one quote style, the straight one of the writing rules", () => {
    const { book, k } = kasus(BARU);
    const kotak = kotakCaraKerja(book, k);
    expect(kotak).not.toMatch(/[“”‘’]/);
    expect(kotak).toContain('Misalnya, "tempat pasang behel di Kota Uji".');
    expect(kotak).not.toContain("berikutnya");
  });
});

describe("rakit: footnotes stay whole", () => {
  it("renumbers the writer's parts that each start at [^1], keeps a definition past its appendix, and drops a mark with no text", () => {
    const teks = [
      "## 3. Mengapa",
      "",
      "- Artikel A menulis harga.[^1]",
      "",
      "[^1]: https://a.test/artikel",
      "",
      "## 4. Siapa",
      "",
      "- Direktori B menulis jam.[^1] Lagi: direktori B.[^1]",
      "- Sumber C.[^9]",
      "",
      "## Lampiran B. Tulisan penulis",
      "",
      "[^1]: https://b.test/direktori",
    ].join("\n");
    const r = pisahCatatanKaki(teks);
    expect(r.definisi).toEqual([
      "[^1]: https://a.test/artikel",
      "[^2]: https://b.test/direktori",
    ]);
    expect(r.teks).toContain("- Artikel A menulis harga.[^1]");
    expect(r.teks).toContain(
      "- Direktori B menulis jam.[^2] Lagi: direktori B.[^2]",
    );
    expect(r.teks).toContain("- Sumber C.\n");
    expect(r.teks).not.toContain("https://");
    expect(r.catatan).toEqual([
      "label catatan kaki [^1] punya 2 isi: tiap rujukan diikat hanya ke isi di bagiannya sendiri",
      "1 rujukan catatan kaki tanpa isi dibuang ([^9])",
    ]);
    // Named labels become numbers, in the order of the text.
    expect(
      pisahCatatanKaki(
        "X.[^espos] Y.[^cari]\n\n[^cari]: https://c.test\n[^espos]: https://e.test",
      ).definisi,
    ).toEqual(["[^1]: https://e.test", "[^2]: https://c.test"]);
    // A text without footnotes is the same text.
    const polos =
      "## 1. Jawaban\n\nTanpa catatan kaki [[tabel:pertanyaan]].\n\n\n";
    expect(pisahCatatanKaki(polos)).toEqual({
      teks: polos,
      definisi: [],
      catatan: [],
      dirujuk: 0,
    });
  });

  /** Where the footnote right after `kalimat` points. */
  const tujuan = (md: string, kalimat: string) => {
    const n = new RegExp(
      `${kalimat.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\[\\^(\\d+)\\]`,
    ).exec(md)?.[1];
    if (!n) return null;
    return (
      new RegExp(`^\\[\\^${n}\\]:[ \\t]*(\\S+)`, "m").exec(md)?.[1] ?? null
    );
  };

  // Astra, PR #280 finding 2, and review 108 N1: a reference binds to a
  // text of its own writer part only.
  it("joins the writer's parts with each part's footnotes bound in that part: a mark with no text there is dropped, never given the next part's address", () => {
    const r = satukanKakiBagian([
      "## 3. Mengapa\n\nArtikel A menulis harga.[^1]",
      "## 4. Siapa\n\nDirektori B menulis jam.[^1] Lagi.[^2]\n\n[^1]: https://b.test/direktori\n[^2]: https://b.test/dua",
      "## 5. Kata AI\n\nBerita C.[^1]\n\nBerita C lagi.[^1]\n\n[^1]: https://c.test/berita\n\nSesudahnya, Berita C sekali lagi.[^1]",
    ]);
    expect(r.teks).toContain("Artikel A menulis harga.\n");
    expect(r.catatan).toEqual([
      "1 rujukan catatan kaki tanpa isi di bagian tulisannya sendiri dibuang ([^1])",
    ]);
    const p = pisahCatatanKaki(r.teks);
    const md = `${p.teks}\n\n${p.definisi.join("\n")}`;
    expect(tujuan(md, "Artikel A menulis harga.")).toBeNull();
    expect(tujuan(md, "Direktori B menulis jam.")).toBe(
      "https://b.test/direktori",
    );
    expect(tujuan(md, "Lagi.")).toBe("https://b.test/dua");
    expect(tujuan(md, "Berita C.")).toBe("https://c.test/berita");
    expect(tujuan(md, "Berita C lagi.")).toBe("https://c.test/berita");
    // A reference after its own part's definition stays with it.
    expect(tujuan(md, "Berita C sekali lagi.")).toBe("https://c.test/berita");
    expect(p.catatan).toEqual([]);
    // Two texts for one label in one part: noted, each mark takes the text
    // after it.
    const dua = satukanKakiBagian([
      "X.[^1]\n\n[^1]: https://x.test/satu\n\nY.[^1]\n\n[^1]: https://x.test/dua",
    ]);
    expect(dua.catatan).toEqual([
      "label catatan kaki [^1] punya 2 isi di satu bagian tulisan: tiap rujukan diikat ke isi sesudahnya",
    ]);
    const pd = pisahCatatanKaki(dua.teks);
    const mdd = `${pd.teks}\n\n${pd.definisi.join("\n")}`;
    expect(tujuan(mdd, "X.")).toBe("https://x.test/satu");
    expect(tujuan(mdd, "Y.")).toBe("https://x.test/dua");
    // Parts without footnotes are joined as they came.
    expect(satukanKakiBagian(["A", "B\n"])).toEqual({
      teks: "A\n\nB\n",
      catatan: [],
    });
  });

  it("a label with two texts and no part to tell them apart: a mark binds to its own part's text or is dropped, with a note", () => {
    const r = pisahCatatanKaki(
      "Bagian satu.[^1]\n\n[^1]: https://satu.test/a\n\nBagian dua.[^1]\n\nBagian tiga.[^1]\n\n[^1]: https://dua.test/b\n\nSesudah semua.[^1]",
    );
    const md = `${r.teks}\n\n${r.definisi.join("\n")}`;
    expect(tujuan(md, "Bagian satu.")).toBe("https://satu.test/a");
    expect(tujuan(md, "Bagian dua.")).toBe("https://dua.test/b");
    expect(tujuan(md, "Bagian tiga.")).toBe("https://dua.test/b");
    expect(tujuan(md, "Sesudah semua.")).toBeNull();
    expect(r.catatan).toEqual([
      "label catatan kaki [^1] punya 2 isi: tiap rujukan diikat hanya ke isi di bagiannya sendiri",
      "1 rujukan catatan kaki tanpa isi dibuang ([^1])",
    ]);
  });

  it("checks the marks again after assembly: a text whose only mark was cut with the writer's appendix goes too, with a note", () => {
    const { book, k } = kasus(BARU);
    const naskah = `${NASKAH.replace(
      "## 4. Siapa yang disebut",
      "Artikel A menulis harga.[^1]\n\n[^1]: https://a.test/artikel\n\n## 4. Siapa yang disebut",
    )}\n\n## Lampiran B. Tulisan penulis\n\nTulisan dengan sumber.[^2]\n\nTulisan lain.[^3]\n\n[^2]: https://b.test/lampiran\n[^3]: https://c.test/lampiran`;
    const r = rakit(naskah, book, k);
    expect(tujuan(r.markdown, "Artikel A menulis harga.")).toBe(
      "https://a.test/artikel",
    );
    expect(r.markdown).not.toContain("b.test");
    expect(r.markdown).not.toContain("c.test");
    expect(r.markdown).not.toMatch(/^\[\^[23]\]:/m);
    expect(r.catatan).toContain(
      "2 catatan kaki hanya dirujuk di bagian yang dipotong atau diganti kode: ikut dibuang",
    );
  });

  // Review 111 K6: the writer's box before section 1 is taken out after
  // the marks were first checked; a text whose only mark sat in it went
  // to the end of the report, numbered [^1], and the numbering of the
  // rest started at [^2].
  it("a text whose only mark sat in the writer's box before section 1 goes with the box; the rest start at [^1]", () => {
    const { book, k } = kasus(BARU);
    const naskah = NASKAH.replace(
      "## 1. Jawaban singkat",
      "## Cara kerja audit ini\n\n- Sumber kami.[^1]\n\n[^1]: https://kotak.test/sumber\n\n## 1. Jawaban singkat",
    ).replace(
      "## 4. Siapa yang disebut",
      "Artikel A menulis harga.[^2]\n\n[^2]: https://a.test/artikel\n\n## 4. Siapa yang disebut",
    );
    const r = rakit(naskah, book, k);
    expect(r.markdown).not.toContain("kotak.test");
    expect(r.markdown).not.toContain("Sumber kami.");
    expect(r.markdown.match(/^\[\^\d+\]:.*$/gm)).toEqual([
      "[^1]: https://a.test/artikel",
    ]);
    expect(tujuan(r.markdown, "Artikel A menulis harga.")).toBe(
      "https://a.test/artikel",
    );
    expect(r.catatan).toContain(
      "1 catatan kaki hanya dirujuk di bagian yang dipotong atau diganti kode: ikut dibuang",
    );
  });

  // Review 108 N4: only a GFM continuation (four spaces or a tab, not a
  // list item) belongs to a definition.
  it("a definition takes the lines indented four spaces under it, never the next item of a nested list", () => {
    const teks = [
      "- Butir satu.[^1]",
      "  - Sub-butir dengan sumber.[^2]",
      "",
      "  [^2]: https://b.test/y",
      "  - Butir berikutnya tetap di daftar.",
      "    - Sub-sub-butir juga.",
      "",
      "[^1]: https://a.test/x",
      "    baris lanjutan isi catatan.",
      "    1. bukan lanjutan",
    ].join("\n");
    const r = pisahCatatanKaki(teks);
    expect(r.definisi).toEqual([
      "[^1]: https://a.test/x\n    baris lanjutan isi catatan.",
      "[^2]: https://b.test/y",
    ]);
    expect(r.teks).toContain("  - Butir berikutnya tetap di daftar.");
    expect(r.teks).toContain("    - Sub-sub-butir juga.");
    expect(r.teks).toContain("    1. bukan lanjutan");
    expect(r.teks).not.toContain("baris lanjutan isi catatan");
    // Review 111 K3 (M25): two spaces, not a list item, is not four.
    const dua = pisahCatatanKaki(
      "Teks.[^1]\n\n[^1]: https://a.test/x\n  Paragraf dua spasi.\n",
    );
    expect(dua.definisi).toEqual(["[^1]: https://a.test/x"]);
    expect(dua.teks).toContain("  Paragraf dua spasi.");
  });

  it("kotak-depan ends the body with them, before the appendix", () => {
    const { book, k } = kasus(BARU);
    const naskah = `${NASKAH.replace(
      "## 4. Siapa yang disebut",
      "Artikel A menulis harga.[^1]\n\n[^1]: https://a.test/artikel\n\n## 4. Siapa yang disebut",
    )}\n\n## Lampiran B. Tulisan penulis\n\nTulisan.`;
    const md = rakit(naskah, book, k).markdown;
    expect(md).toContain("Artikel A menulis harga.[^1]");
    expect(md.split("[^1]: https://a.test/artikel")).toHaveLength(2);
    const def = md.indexOf("[^1]: https://a.test/artikel");
    expect(def).toBeGreaterThan(md.indexOf("| Tanpa kutipan situs |"));
    expect(def).toBeLessThan(md.search(/^## Lampiran/m));
    expect(md).not.toContain("Tulisan penulis");
  });

  // Astra, PR #280 finding 5: the default shape (Spec 032) never touches
  // footnotes; its text is the writer's, cut at the appendix, as before.
  it("the default shape leaves footnotes as the writer wrote them, a mark with no text included", () => {
    const { book, k } = kasus();
    const naskah = `${NASKAH.replace(
      "## 4. Siapa yang disebut",
      "Artikel A menulis harga.[^1] Tanpa isi.[^7]\n\n[^1]: https://a.test/artikel\n\n## 4. Siapa yang disebut",
    )}\n\n## Lampiran B. Tulisan penulis\n\n[^2]: https://b.test/lampiran`;
    const r = rakit(naskah, book, k);
    expect(r.markdown).toContain(
      "Artikel A menulis harga.[^1] Tanpa isi.[^7]\n\n[^1]: https://a.test/artikel\n\n## 4. Siapa yang disebut",
    );
    expect(r.markdown).not.toContain("b.test");
    expect(r.catatan).toEqual([]);
  });
});
