import { describe, expect, it } from "vitest";

import type { Ask, ChatgptRaw, GoogleRaw, ReportQuestion } from "./count";
import { buildFactBook } from "./fact-book";
import {
  CATATAN_RINGKASAN,
  contohPertanyaan,
  JUDUL_KOTAK,
  JUDUL_LAMPIRAN,
  KEPALA_TABEL,
  kotakCaraKerja,
  pisahCatatanKaki,
  rakit,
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
function kasus(extra: Partial<KasusRakit> = {}) {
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
  const chatgpt = [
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
  ] as Ask<ChatgptRaw>[];
  const cari = (code: string, repeat: number, overview: string | null) => ({
    code,
    repeat,
    result: {
      items: overview ? [{ type: "ai_overview", markdown: overview }] : [],
    } as unknown as GoogleRaw,
  });
  const google = [
    cari("T1", 1, "Senyum Dental dan Klinik Contoh sering disebut."),
    cari("T1", 2, null),
    cari("P1", 1, null),
    cari("P1", 2, null),
    cari("N1", 1, "Klinik Contoh buka sampai 21.00."),
    { code: "N1", repeat: 2, result: null },
  ] as Ask<GoogleRaw>[];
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

const BARU = { bentuk: "kotak-depan" as const, layanan: ["Behel"] };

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
      "| **Semua pertanyaan tanpa nama klinik** | **1 dari 3 jawaban** | **1 dari 1 jawaban** |",
    );
    expect(md.split(`\n${CATATAN_RINGKASAN}\n`)).toHaveLength(3);
    expect(CATATAN_RINGKASAN).toBe(
      "*\\*Ringkasan AI Google tidak selalu muncul.*",
    );
    expect(md).not.toMatch(/\| tidak muncul \|/);
    // No legend line: the cells say "jawaban" and the note explains the
    // overview; the second table ends with its note.
    expect(md).not.toContain("disebut di berapa dari");
    expect(md).toContain(`\n${CATATAN_RINGKASAN}\n\n## 4. Siapa yang disebut`);
    // The brand and site tables count answers too.
    expect(md).toContain(KEPALA_TABEL["kotak-depan"].merek);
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
    for (const c of sel) expect(md).toContain(`| ${c.nilai} |`);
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

  it("the box: in the order of the writing rules, in the founder's words, with the arithmetic and the split computed from the fact book", () => {
    const { book, k } = kasus(BARU);
    expect(kotakCaraKerja(book, k)).toBe(
      [
        "## Cara kerja audit ini",
        "",
        "- **Gambaran umum.** Untuk mengetahui bagaimana klinik Anda disebut oleh AI, kami menyiapkan 3 pertanyaan berbahasa Indonesia untuk dikirim ke ChatGPT dan Google. Sebanyak 2 pertanyaan tidak menyebut nama klinik, sama seperti cara pasien baru bertanya. Misalnya, “tempat pasang behel di Kota Uji”. Sebanyak 1 pertanyaan lainnya menyebut nama Klinik Contoh.",
        "- Setiap pertanyaan kami ajukan 2 kali, karena jawaban AI bisa berubah dari satu jawaban ke jawaban berikutnya. Jadi, kami bertanya masing-masing 6 kali ke ChatGPT dan Ringkasan AI Google.",
        "- **ChatGPT.** Dari 6 pertanyaan yang kami ajukan, kami menerima 5 jawaban dari ChatGPT. Rinciannya, 3 jawaban untuk pertanyaan yang tidak menyebut nama klinik (2 pertanyaan x 2 kali ditanyakan, 1 jawaban gagal diambil), dan 2 jawaban untuk pertanyaan yang menyebut nama klinik (1 pertanyaan x 2 kali ditanyakan). Jawaban yang gagal diambil tidak masuk hitungan mana pun.",
        "- **Ringkasan AI Google.** Ringkasan AI Google tidak selalu muncul di hasil pencarian Google. Dari 5 pencarian Google, Ringkasan AI Google hanya muncul 2 kali. Sebanyak 1 pencarian Google gagal diambil dan tidak masuk hitungan mana pun.",
        "- Rinciannya, Ringkasan AI Google muncul 1 kali dari 4 pencarian untuk pertanyaan yang tidak menyebut nama klinik, dan muncul 1 kali dari 1 pencarian untuk pertanyaan yang menyebut nama klinik.",
        '- **Cara menghitung.** "Disebut" berarti salah satu bentuk nama di bawah muncul di jawaban AI. Nama yang ditulis sebagai tautan dalam jawaban juga dihitung.',
        '- Label sumber yang berdiri sendiri, misalnya di baris "Sumber" atau di akhir kalimat, tidak dihitung. Alamat situs juga tidak dihitung.',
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
    });
  });

  it("ends the body with them, before the appendix, in both shapes", () => {
    const { book, k } = kasus(BARU);
    const naskah = `${NASKAH.replace(
      "## 4. Siapa yang disebut",
      "Artikel A menulis harga.[^1]\n\n[^1]: https://a.test/artikel\n\n## 4. Siapa yang disebut",
    )}\n\n## Lampiran B. Tulisan penulis\n\nTulisan.`;
    for (const md of [
      rakit(naskah, book, k).markdown,
      rakit(naskah, book, { ...k, bentuk: "lampiran-a-b" }).markdown,
    ]) {
      expect(md).toContain("Artikel A menulis harga.[^1]");
      expect(md.split("[^1]: https://a.test/artikel")).toHaveLength(2);
      const def = md.indexOf("[^1]: https://a.test/artikel");
      expect(def).toBeGreaterThan(md.indexOf("| Tanpa kutipan situs |"));
      expect(def).toBeLessThan(md.search(/^## Lampiran/m));
      expect(md).not.toContain("Tulisan penulis");
    }
  });
});
