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
function kasus(profil: Record<string, unknown> | null = PROFIL): KasusCek {
  const questions: ReportQuestion[] = [
    { code: "T1", text: "klinik gigi bagus di Depok", named: false },
    { code: "N1", text: "jam buka Klinik Contoh Depok", named: true },
  ] as ReportQuestion[];
  const t1 = [
    "Senyum Dental punya rating 4,9 dari 1.250 ulasan. Klinik Contoh menawarkan scaling mulai Rp350.000. [situs](https://klinikcontoh.test/scaling)",
    "Senyum Dental adalah pilihan utama. Klinik Contoh buka sampai 21.00. [situs](https://klinikcontoh.test/)",
    "Senyum Dental cocok untuk keluarga. [sumber](https://klinikcontoh.test/behel)",
    "Senyum Dental punya dokter spesialis.",
    "Gigi Sehat dan Senyum Dental sama-sama dekat stasiun.",
  ];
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
    own: { brand: "Klinik Contoh", forms: [literalPattern("Klinik Contoh")] },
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
    own: { brand: "Klinik Contoh", forms: [literalPattern("Klinik Contoh")] },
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
