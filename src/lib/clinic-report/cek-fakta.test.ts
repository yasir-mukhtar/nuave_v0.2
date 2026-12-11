import { describe, expect, it } from "vitest";

import {
  bacaCatatan,
  cekFakta,
  kalimatLaporan,
  pecahKalimat,
  perluDilihat,
  putusanKalimat,
  type KasusCek,
} from "./cek-fakta";
import type { Ask, ChatgptRaw, GoogleRaw, ReportQuestion } from "./count";
import { buildSearchIndex } from "./evidence-table";
import { buildFactBook } from "./fact-book";
import { literalPattern } from "./name-forms";

/**
 * A made-up clinic. "klinik gigi bagus di Depok" (T1), five answers:
 * Klinik Contoh is named in 2, its site is cited in 3, Senyum Dental is
 * named in 5 and first in 4. "jam buka Klinik Contoh Depok" (N1): named
 * in 5 of 5. The AI Overview showed 2 times for T1 and never names it.
 */
function kasus(
  profil: Record<string, unknown> | null = PROFIL,
  ubahT1: (t1: string[]) => string[] = (t1) => t1,
  forms: string[] = [literalPattern("Klinik Contoh")],
): KasusCek {
  const questions: ReportQuestion[] = [
    { code: "T1", text: "klinik gigi bagus di Depok", named: false },
    { code: "N1", text: "jam buka Klinik Contoh Depok", named: true },
  ] as ReportQuestion[];
  const t1 = ubahT1([
    "Senyum Dental punya rating 4,9 dari 1.250 ulasan. Klinik Contoh menawarkan scaling mulai Rp350.000. [situs](https://klinikcontoh.test/scaling)",
    "Senyum Dental adalah pilihan utama. Klinik Contoh buka sampai 21.00. [situs](https://klinikcontoh.test/)",
    "Senyum Dental cocok untuk keluarga. [sumber](https://klinikcontoh.test/behel)",
    "Senyum Dental punya dokter spesialis.",
    "Gigi Sehat dan Senyum Dental sama-sama dekat stasiun.",
  ]);
  const chatgpt: Ask<ChatgptRaw>[] = [
    ...t1.map((markdown, i) => ({
      code: "T1",
      repeat: i + 1,
      result: { markdown, items: [], sources: [] } as unknown as ChatgptRaw,
    })),
    ...[1, 2, 3, 4, 5].map((repeat) => ({
      code: "N1",
      repeat,
      result: {
        markdown: "Klinik Contoh buka Senin sampai Jumat 08.00–21.00.",
        items: [],
        sources: [],
      } as unknown as ChatgptRaw,
    })),
  ];
  const google: Ask<GoogleRaw>[] = [1, 2, 3, 4, 5].map((repeat) => ({
    code: "T1",
    repeat,
    result: {
      items:
        repeat <= 2
          ? [
              {
                type: "ai_overview",
                markdown: "Senyum Dental sering direkomendasikan di Depok.",
              },
            ]
          : [],
    } as unknown as GoogleRaw,
  }));
  const pages = [
    {
      url: "https://klinikcontoh.test/behel",
      markdown: `# Pasang behel\n\nKami memasang behel metal dan keramik. Tersedia promo cicilan untuk pelajar.${ISI}`,
    },
    {
      url: "https://senyumdental.test/depok",
      markdown: `# Senyum Dental Depok\n\nBehel mulai Rp5.000.000 dengan cicilan 0%.${ISI}`,
    },
  ];
  const profiles = [{ name: "Klinik Contoh", own: true, profile: profil }];
  const book = buildFactBook({
    questions,
    chatgpt,
    google,
    pages,
    profiles,
    own: { brand: "Klinik Contoh", forms },
    competitors: [
      { brand: "Senyum Dental", forms: ["senyum\\s*dental"] },
      { brand: "Gigi Sehat", forms: ["gigi\\s*sehat"] },
    ],
  });
  return {
    clinic: "Klinik Contoh",
    website: "https://klinikcontoh.test/",
    questions,
    book,
    index: buildSearchIndex({
      table: book.evidence,
      chatgpt,
      google,
      profiles,
      pages,
      sitePages: [
        {
          url: "https://klinikcontoh.test/",
          text: "Klinik Contoh. Buka Senin–Jumat 08.00–21.00. Kami menerima asuransi Mandiri Inhealth.",
        },
      ],
    }),
    profiles,
    own: { brand: "Klinik Contoh", forms },
    brands: [
      { brand: "Senyum Dental", pattern: "senyum\\s*dental" },
      { brand: "Gigi Sehat", pattern: "gigi\\s*sehat" },
    ],
    jawaban: { chatgpt, google },
    teksLain: [
      {
        label: "masukan pengelola klinik",
        text: "Perlu pasang iklan atau tidak?",
      },
    ],
  };
}

/** Filler: a read page under 400 characters counts as failed. */
const ISI =
  " Klinik kami melayani pasien anak, remaja, dan dewasa dengan dokter gigi yang berpengalaman. Setiap perawatan diawali pemeriksaan dan penjelasan rencana perawatan. Ruang tunggu nyaman, alat disterilkan, dan janji temu bisa dibuat lewat WhatsApp pada jam kerja. Kami juga melayani konsultasi sebelum perawatan dimulai, tanpa biaya tambahan apa pun.";

const PROFIL = {
  title: "Klinik Contoh",
  rating: { value: 4.7, votes_count: 212 },
  description: "Klinik gigi keluarga di Depok.",
};

const tanda = (laporan: string, k = kasus()) =>
  cekFakta({ laporan, kasus: k }).tanda.map((t) => t.jenis);

describe("cek fakta: kalimat", () => {
  it("does not end a sentence inside a number, a title or a quote", () => {
    expect(
      pecahKalimat(
        'Harga mulai Rp12.000.000. Dokternya drg. Budi dari Depok. ChatGPT menulis "Buka. Setiap hari." Jadi benar.',
      ),
    ).toEqual([
      "Harga mulai Rp12.000.000.",
      "Dokternya drg. Budi dari Depok.",
      'ChatGPT menulis "Buka. Setiap hari."',
      "Jadi benar.",
    ]);
  });

  it("stops at Lampiran B and skips a front matter block", () => {
    const k = kalimatLaporan(
      '---\ntitle: "Judul"\n---\n\n# Laporan\n\nSatu kalimat.\n\n## Lampiran B. Jawaban\n\nIsi 9 dari 9.',
    );
    expect(k.map((x) => x.teks)).toEqual(["Laporan", "Satu kalimat."]);
  });

  it("skips code's box Cara kerja audit ini and stops at the one appendix of the founder's shape", () => {
    const laporan = [
      "# Laporan",
      "",
      "Audit 1 Desember 2026",
      "",
      "## Cara kerja audit ini",
      "",
      "- **ChatGPT.** Dari 10 pertanyaan yang kami ajukan, Klinik Contoh disebut di 3 dari 9 jawaban.",
      "",
      "### Batasan laporan ini",
      "",
      "- Semua jawaban diambil pada satu hari.",
      "",
      "## 1. Jawaban singkat",
      "",
      'Untuk "klinik gigi bagus di Depok", ChatGPT menyebut Klinik Contoh di 2 dari 5 jawaban.',
      "",
      "## Lampiran. Pertanyaan dan jawaban lengkap, per putaran",
      "",
      'Untuk "klinik gigi bagus di Depok", ChatGPT menyebut Klinik Contoh di 5 dari 5 jawaban.',
    ].join("\n");
    expect(kalimatLaporan(laporan).map((x) => x.teks)).toEqual([
      "Laporan",
      "Audit 1 Desember 2026",
      "1. Jawaban singkat",
      'Untuk "klinik gigi bagus di Depok", ChatGPT menyebut Klinik Contoh di 2 dari 5 jawaban.',
    ]);
    const h = cekFakta({ laporan, kasus: kasus() });
    expect(h.tanda).toEqual([]);
    expect(h.ringkas).toMatchObject({ hitungan: 1, hitunganCocok: 1 });
  });
});

describe("cek fakta: catatan kaki dan alamat situs", () => {
  const laporan = (harga: string, alamat3: string) =>
    [
      "# Laporan",
      "",
      `- Halaman Senyum Dental menulis behel mulai ${harga}.[^1]`,
      "- Klinik Contoh menulis harga scaling di situsnya.[^2]",
      "- Satu artikel lain juga menulis harga behel.[^3]",
      "",
      "[^1]: https://senyumdental.test/depok",
      "[^2]: https://www.klinikcontoh.test/scaling?utm_source=chatgpt.com",
      `[^3]: ${alamat3}`,
    ].join("\n");

  it("never reads a footnote mark or the digits of an address as a number of the sentence", () => {
    const h = cekFakta({
      laporan: laporan("Rp5.000.000", "https://senyumdental.test/depok/"),
      kasus: kasus(),
    });
    expect(h.tanda).toEqual([]);
    expect(h.takTercek).toEqual([]);
    expect(h.ringkas).toMatchObject({ nilai: 1, nilaiCocok: 1 });
  });

  it("still checks the sentence a footnote ends, and compares every address with the evidence", () => {
    const h = cekFakta({
      laporan: laporan(
        "Rp6.000.000",
        "https://artikel-karangan.test/harga-behel-2026/1781626",
      ),
      kasus: kasus(),
    });
    expect(h.tanda.map((t) => [t.jenis, t.baris])).toEqual([
      ["nilai-tidak-ada", 3],
      ["alamat-tidak-ada", 9],
    ]);
    expect(h.tanda[1].alasan).toContain(
      "https://artikel-karangan.test/harga-behel-2026/1781626",
    );
    // The page read, a link of an answer (its tracking query aside), and
    // the same address with a trailing slash all count as found.
    expect(h.ringkas).toMatchObject({ alamat: 3, alamatCocok: 2 });
    expect(perluDilihat(h, "Laporan")).toContain(
      "## Alamat situs yang tidak ada di bukti (1)",
    );
  });

  it("checks an address inside a quote with its quote, and a bare site name by its site", () => {
    expect(
      tanda(
        "Lihat www.senyumdental.test untuk daftar harganya.\n\nLihat juga www.tidak-ada.test untuk promonya.",
      ),
    ).toEqual(["alamat-tidak-ada"]);
    const h = cekFakta({
      laporan:
        'ChatGPT menulis "Senyum Dental punya dokter spesialis." tanpa alamat https://senyumdental.test/depok.',
      kasus: kasus(),
    });
    expect(h.tanda).toEqual([]);
    expect(h.ringkas).toMatchObject({ alamat: 1, alamatCocok: 1 });
  });

  it("reads an address in code marks or emphasis and with balanced brackets, and tells pages apart by a query that names them", () => {
    const k = kasus();
    k.alamatLain = [
      "https://id.wikipedia.org/wiki/Behel_(ortodonsia)",
      "https://forum.test/baca?id=5&utm_source=chatgpt.com",
    ];
    const h = cekFakta({
      laporan: [
        "# Laporan",
        "",
        "- Halaman itu ada di `https://senyumdental.test/depok`.",
        "- Halaman itu ada di _https://senyumdental.test/depok_.",
        "- Halaman itu ada di *https://senyumdental.test/depok*.",
        "- Pengertiannya ada di https://id.wikipedia.org/wiki/Behel_(ortodonsia).",
        "- Pengertiannya ada di [Wikipedia](https://id.wikipedia.org/wiki/Behel_(ortodonsia)).",
        "- Satu forum membahasnya (https://forum.test/baca?id=5).",
        "- Satu forum membahasnya di https://forum.test/baca?utm_source=x&id=5.",
        "- Satu forum membahasnya di https://forum.test/baca.",
        "- Forum yang sama membahas hal lain di https://forum.test/baca?id=6.",
      ].join("\n"),
      kasus: k,
    });
    expect(h.tanda.map((t) => [t.jenis, t.baris])).toEqual([
      ["alamat-tidak-ada", 11],
    ]);
    expect(h.tanda[0].alasan).toContain("https://forum.test/baca?id=6 ");
    expect(h.ringkas).toMatchObject({ alamat: 9, alamatCocok: 8 });
  });

  // Review 111 K8: a mobile or AMP switch names no other page; a month
  // archive ("?m=202312") does.
  it("reads ?m=1 and amp=1 as the same page, and ?m=<month> as another", () => {
    const k = kasus();
    k.alamatLain = [
      "https://blog.test/2023/12/behel.html",
      "https://blog.test/",
    ];
    const h = cekFakta({
      laporan: [
        "# Laporan",
        "",
        "- Artikelnya ada di https://blog.test/2023/12/behel.html?m=1.",
        "- Artikelnya ada di https://blog.test/2023/12/behel.html?amp=1.",
        "- Artikelnya ada di https://blog.test/2023/12/behel.html?m=0&amp=1&utm_source=x.",
        "- Artikelnya ada di https://senyumdental.test/depok?amp.",
        "- Arsip bulan itu ada di https://blog.test/?m=202312.",
      ].join("\n"),
      kasus: k,
    });
    expect(h.tanda.map((t) => [t.jenis, t.baris])).toEqual([
      ["alamat-tidak-ada", 7],
    ]);
    expect(h.ringkas).toMatchObject({ alamat: 5, alamatCocok: 4 });
  });
});

describe("cek fakta: hitungan", () => {
  it("passes a right count and flags a wrong value", () => {
    expect(
      tanda(
        'Untuk "klinik gigi bagus di Depok", ChatGPT menyebut Klinik Contoh di 2 dari 5 jawaban.',
      ),
    ).toEqual([]);
    const h = cekFakta({
      laporan:
        'Untuk "klinik gigi bagus di Depok", ChatGPT menyebut Klinik Contoh di 4 dari 5 jawaban.',
      kasus: kasus(),
    });
    expect(h.tanda.map((t) => t.jenis)).toEqual(["hitungan-nilai"]);
    expect(h.tanda[0].alasan).toContain("2 dari 5");
  });

  it("flags a number that is right for another measure", () => {
    const h = cekFakta({
      laporan:
        'Untuk "klinik gigi bagus di Depok", ChatGPT menyebut Klinik Contoh di 3 dari 5 jawaban.',
      kasus: kasus(),
    });
    expect(h.tanda.map((t) => t.jenis)).toEqual(["hitungan-ukuran"]);
    expect(h.tanda[0].alasan).toContain("situs klinik dikutip");
    // Written as what it is, the same number passes.
    expect(
      tanda(
        'Untuk "klinik gigi bagus di Depok", ChatGPT mengutip situs Anda di 3 dari 5 jawaban.',
      ),
    ).toEqual([]);
    expect(
      tanda(
        'Untuk "klinik gigi bagus di Depok", ChatGPT menaruh Senyum Dental di urutan pertama di 4 dari 5 jawaban.',
      ),
    ).toEqual([]);
    expect(
      tanda(
        'Untuk "klinik gigi bagus di Depok", ChatGPT menaruh Senyum Dental di urutan pertama di 5 dari 5 jawaban.',
      ),
    ).toEqual(["hitungan-ukuran"]);
  });

  it("names the link label measure in the words of the counting rule", () => {
    // Answer 4 holds the name only as a label on its sources line.
    const k = kasus(PROFIL, (t1) =>
      t1.map((a, i) =>
        i === 3
          ? `${a}\n\nSumber: [Klinik Contoh](https://klinikcontoh.test/)`
          : a,
      ),
    );
    expect(k.book.facts["chatgpt.T1.label_tautan"]).toMatchObject({
      x: 1,
      y: 5,
    });
    const h = cekFakta({
      laporan:
        'Untuk "klinik gigi bagus di Depok", ChatGPT menyebut Klinik Contoh di 1 dari 5 jawaban.',
      kasus: k,
    });
    expect(h.tanda.map((t) => t.jenis)).toEqual(["hitungan-ukuran"]);
    expect(h.tanda[0].alasan).toContain(
      "Angka 1 dari 5 cocok dengan ukuran lain: nama hanya di label tautan.",
    );
    expect(h.tanda[0].alasan).not.toContain("teks tautan");
  });

  it("counts a spelling of the clinic's name in the counting text, where a link label inside a sentence counts (second review of PR #284)", () => {
    // Answer 4 names the clinic only as link text inside a sentence: the
    // fact book counts it (3 of 5); the evidence text has no label in it.
    const k = kasus(PROFIL, (t1) =>
      t1.map((a, i) =>
        i === 3
          ? `${a} Pilihan lain adalah [Klinik Contoh](https://klinikcontoh.test/) yang buka sampai malam.`
          : a,
      ),
    );
    expect(k.book.facts["chatgpt.T1.sendiri"]).toMatchObject({ x: 3, y: 5 });
    expect(k.book.evidence["C-T1-4"].text).not.toContain("Klinik Contoh");
    expect(
      tanda(
        'Untuk "klinik gigi bagus di Depok", ChatGPT menyebut Klinik Contoh di 3 dari 5 jawaban.',
        k,
      ),
    ).toEqual([]);
    // 2 of 5 is the count in the evidence text, the rule before 7
    // December: no spelling of the name gives it under the counting rule.
    const h = cekFakta({
      laporan:
        'Untuk "klinik gigi bagus di Depok", ChatGPT menyebut Klinik Contoh di 2 dari 5 jawaban.',
      kasus: k,
    });
    expect(h.tanda.map((t) => t.jenis)).toEqual(["hitungan-nilai"]);
    expect(h.tanda[0].alasan).toContain("3 dari 5");
  });

  it("never passes a right numerator over a wrong denominator (review 116, 284-N2)", () => {
    // The fact book: Klinik Contoh in 2 of 5 answers for T1.
    const h = cekFakta({
      laporan:
        'Untuk "klinik gigi bagus di Depok", ChatGPT menyebut Klinik Contoh di 2 dari 4 jawaban.',
      kasus: kasus(),
    });
    expect(h.tanda.map((t) => t.jenis)).toEqual(["hitungan-nilai"]);
    expect(h.tanda[0].alasan).toContain("buku fakta mencatat 2 dari 5");
    // A denominator no fact of the scope has: listed apart, not passed.
    const g = cekFakta({
      laporan:
        'Untuk "klinik gigi bagus di Depok", ChatGPT menyebut Klinik Contoh di 2 dari 6 jawaban.',
      kasus: kasus(),
    });
    expect(g.tanda).toEqual([]);
    expect(g.takTercek.map((t) => t.alasan)).toEqual([
      'hitungan "2 dari 6": penyebutnya bukan penyebut buku fakta untuk lingkup ini',
    ]);
  });

  it("passes a count that is right for one spelling of the name, and only that (review 116, 284-N2)", () => {
    // The name forms count "Contoh Dental" too: answer 3 names the clinic
    // only that way. The fact book counts 3 of 5; "Klinik Contoh", the
    // name as entered, is in 2 of 5, and "Contoh Dental" in 1 of 5.
    const k = kasus(
      PROFIL,
      (t1) =>
        t1.map((a, i) =>
          i === 2 ? `${a} Contoh Dental juga melayani behel.` : a,
        ),
      [literalPattern("Klinik Contoh"), "\\bcontoh\\s+dental\\b"],
    );
    expect(k.book.facts["chatgpt.T1.sendiri"]).toMatchObject({ x: 3, y: 5 });
    const kalimat = (nama: string, x: number) =>
      `Untuk "klinik gigi bagus di Depok", ChatGPT menyebut ${nama} di ${x} dari 5 jawaban.`;
    // Right for the fact book, for the name as entered, or for the
    // spelling the sentence quotes.
    expect(tanda(kalimat("Klinik Contoh", 3), k)).toEqual([]);
    expect(tanda(kalimat("Klinik Contoh", 2), k)).toEqual([]);
    expect(tanda(kalimat('"Contoh Dental"', 1), k)).toEqual([]);
    // Right for no spelling; and a spelling not quoted names the clinic,
    // not the spelling counted.
    expect(tanda(kalimat("Klinik Contoh", 4), k)).toEqual(["hitungan-nilai"]);
    expect(tanda(kalimat("Contoh Dental", 1), k)).toEqual(["hitungan-nilai"]);
  });

  it("reads engine, question and name per count, and from the sentence before", () => {
    expect(
      tanda(
        'Untuk "klinik gigi bagus di Depok", Senyum Dental disebut di 5 dari 5 jawaban ChatGPT. Gigi Sehat disebut di 1 dari 5. Klinik Contoh disebut di 2 dari 5.',
      ),
    ).toEqual([]);
    expect(
      tanda(
        'Untuk "klinik gigi bagus di Depok", Senyum Dental disebut di 5 dari 5 jawaban ChatGPT. Gigi Sehat disebut di 3 dari 5.',
      ),
    ).toEqual(["hitungan-nilai"]);
    expect(
      tanda(
        'ChatGPT menyebut Klinik Contoh di 5 dari 5 jawaban "jam buka Klinik Contoh Depok" dan 2 dari 5 jawaban "klinik gigi bagus di Depok".',
      ),
    ).toEqual([]);
    // The AI Overview showed twice and never names the clinic.
    expect(
      tanda(
        'Untuk "klinik gigi bagus di Depok", Ringkasan AI Google menyebut Klinik Contoh di 0 dari 2 kali muncul.',
      ),
    ).toEqual([]);
    expect(
      tanda(
        'Untuk "klinik gigi bagus di Depok", Ringkasan AI Google menyebut Klinik Contoh di 1 dari 2 kali muncul.',
      ),
    ).toEqual(["hitungan-nilai"]);
  });

  it("reads the rows of a question table", () => {
    const tabel = (cell: string) =>
      `| Kode | Pertanyaan | Disebut di ChatGPT | Disebut di Ringkasan AI Google |\n|---|---|---|---|\n| T1 | klinik gigi bagus di Depok | ${cell} | 0 dari 2 |\n`;
    expect(tanda(tabel("2 dari 5"))).toEqual([]);
    expect(tanda(tabel("3 dari 5"))).toEqual(["hitungan-ukuran"]);
    expect(tanda(tabel("5 dari 5"))).toEqual(["hitungan-nilai"]);
  });

  it("lists a count it cannot map apart, never as a flag", () => {
    const h = cekFakta({
      laporan:
        "Ada 3 dari 7 dokter yang praktik malam. Sebanyak 14 pasien menunggu.",
      kasus: kasus(),
    });
    expect(h.tanda).toEqual([]);
    expect(h.takTercek).toHaveLength(2);
    expect(perluDilihat(h, "uji")).toContain(
      "tidak bisa dicek otomatis: **2**",
    );
  });

  it("uses a source note when the sentence matches, and checks its measure", () => {
    const k = kasus();
    const laporan =
      'Untuk "klinik gigi bagus di Depok", ChatGPT menyebut Klinik Contoh di 3 dari 5 jawaban.';
    const catatan = bacaCatatan(
      "ChatGPT menyebut Klinik Contoh di 3 dari 5 jawaban || chatgpt.T1.situs:klinikcontoh.test\nbaris tanpa kunci\n",
    );
    expect(catatan).toHaveLength(1);
    const h = cekFakta({ laporan, kasus: k, catatan });
    expect(h.ringkas.hitunganLewatCatatan).toBe(1);
    expect(h.tanda.map((t) => t.jenis)).toEqual(["hitungan-ukuran"]);
    const nilai = cekFakta({
      laporan,
      kasus: k,
      catatan: [
        {
          kalimat: "ChatGPT menyebut Klinik Contoh di 3 dari 5 jawaban",
          kunci: "chatgpt.T1.sendiri",
        },
      ],
    });
    expect(nilai.tanda.map((t) => t.jenis)).toEqual(["hitungan-nilai"]);
  });
});

describe("cek fakta: kutipan, nilai, profil, ketiadaan", () => {
  it("finds a quote, and flags one that is missing or in another source", () => {
    expect(
      tanda('ChatGPT menulis "Senyum Dental adalah pilihan utama."'),
    ).toEqual([]);
    expect(
      tanda(
        'ChatGPT menulis "Klinik Contoh adalah pilihan utama semua pasien."',
      ),
    ).toEqual(["kutipan-tidak-ada"]);
    expect(
      tanda(
        'Halaman behel di situs Anda menulis "Senyum Dental adalah pilihan utama."',
      ),
    ).toEqual(["kutipan-sumber-lain"]);
    expect(
      tanda(
        'Halaman behel di situs Anda menulis "Tersedia promo cicilan untuk pelajar."',
      ),
    ).toEqual([]);
    // The competitor's page, said to be the clinic's own.
    expect(
      tanda('Situs Anda menulis "Behel mulai Rp5.000.000 dengan cicilan 0%."'),
    ).toEqual(["kutipan-sumber-lain"]);
    // The owner's words from the intake are not evidence, and not flagged.
    expect(
      tanda('Pengelola klinik bertanya, "Perlu pasang iklan atau tidak?"'),
    ).toEqual([]);
  });

  it("checks a price, an hour, a rating and a review count against the named source", () => {
    expect(
      tanda("ChatGPT menulis scaling di Klinik Contoh mulai Rp350.000."),
    ).toEqual([]);
    expect(
      tanda("ChatGPT menulis scaling di Klinik Contoh mulai Rp450.000."),
    ).toEqual(["nilai-tidak-ada"]);
    expect(
      tanda("Halaman behel di situs Anda menulis harga mulai Rp350.000."),
    ).toEqual(["nilai-tidak-ada"]);
    expect(tanda("ChatGPT menulis Klinik Contoh buka sampai 21.00.")).toEqual(
      [],
    );
    expect(tanda("ChatGPT menulis Klinik Contoh buka sampai 22.00.")).toEqual([
      "nilai-tidak-ada",
    ]);
    expect(
      tanda(
        "ChatGPT menulis Senyum Dental punya rating 4,9 dari 1.250 ulasan.",
      ),
    ).toEqual([]);
    expect(
      tanda("Profil Google Klinik Contoh mencatat rating 4,7 dari 212 ulasan."),
    ).toEqual([]);
    expect(tanda("Profil Google Klinik Contoh mencatat 480 ulasan.")).toEqual([
      "nilai-tidak-ada",
    ]);
  });

  it("holds a profile statement against the profile record", () => {
    expect(tanda("Klinik Contoh belum punya profil Google.")).toEqual([
      "profil",
    ]);
    expect(tanda("Profil Google Klinik Contoh gagal kami ambil.")).toEqual([
      "profil",
    ]);
    // The profile could not be fetched: its content cannot be stated, and
    // that is no proof the clinic has none.
    const gagal = kasus(null);
    expect(
      tanda("Profil Google Klinik Contoh gagal kami ambil.", gagal),
    ).toEqual([]);
    expect(
      tanda(
        "Profil Google Klinik Contoh mencatat rating 4,7 dari 212 ulasan.",
        gagal,
      ),
    ).toContain("profil");
    expect(tanda("Klinik Contoh belum punya profil Google.", gagal)).toEqual([
      "profil",
    ]);
  });

  it("runs the code search for an absence claim", () => {
    expect(tanda("Halaman behel di situs Anda tidak menulis harga.")).toEqual(
      [],
    );
    expect(
      tanda("Halaman behel di situs Anda tidak menyebut cicilan."),
    ).toEqual(["ketiadaan"]);
    expect(tanda("Beranda situs Anda tidak menyebut asuransi.")).toEqual([
      "ketiadaan",
    ]);
    expect(tanda("Beranda situs Anda tidak menyebut BPJS.")).toEqual([]);
  });

  it("flags a 'never named' that the fact book contradicts", () => {
    expect(
      tanda(
        'Untuk "klinik gigi bagus di Depok", ChatGPT tidak pernah menyebut Klinik Contoh.',
      ),
    ).toEqual(["hitungan-nilai"]);
    expect(
      tanda(
        'Untuk "klinik gigi bagus di Depok", Ringkasan AI Google tidak pernah menyebut Klinik Contoh.',
      ),
    ).toEqual([]);
  });
});

describe("cek fakta: putusan per kalimat", () => {
  it("judges one sentence inside its paragraph", () => {
    const k = kasus();
    const paragraf =
      'Untuk "klinik gigi bagus di Depok", Senyum Dental disebut di 5 dari 5 jawaban ChatGPT. Klinik Contoh disebut di 4 dari 5.';
    expect(
      putusanKalimat(
        {
          id: "1",
          klinik: "contoh",
          paragraf,
          kalimat: "Klinik Contoh disebut di 4 dari 5.",
        },
        k,
      ),
    ).toMatchObject({ id: "1", ditandai: true, jenis: "hitungan-nilai" });
    expect(
      putusanKalimat(
        {
          id: "2",
          klinik: "contoh",
          paragraf,
          kalimat:
            'Untuk "klinik gigi bagus di Depok", Senyum Dental disebut di 5 dari 5 jawaban ChatGPT.',
        },
        k,
      ),
    ).toEqual({ id: "2", ditandai: false, jenis: "", alasan: "" });
    expect(
      putusanKalimat(
        { id: "3", klinik: "contoh", kalimat: "Ada 14 pasien menunggu." },
        k,
      ).jenis,
    ).toBe("tidak-bisa-dicek");
  });
});
