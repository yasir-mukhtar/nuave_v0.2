import { describe, expect, it } from "vitest";

import type { Fact, FactBook } from "./fact-book";
import type { EvidenceRow } from "./evidence-table";
import { readNumbers } from "./numbers";
import type { KasusRakit } from "./fakta-rakit";
import { periksa, rapikan, uraiMasalah, type Masalah } from "./periksa";

// Spec 032 R-08, AC-02, AC-03 (PR E2): the one code check, on synthetic
// snippets. Every row of AC-02 that needs only assembly and the check is a
// row here; the rows that need the investigator's return (L1, PR E3) or the
// reader (R-07) are not.

const fact = (x: number, y: number, ids: string[] = []): Fact => ({
  x,
  y,
  ids,
});
const row = (
  id: string,
  kind: EvidenceRow["kind"],
  label: string,
  text: string,
  status: EvidenceRow["status"] = "terambil",
): EvidenceRow => ({
  id,
  kind,
  label,
  status,
  text,
  numbers: readNumbers(id, text),
});

const BOOK: FactBook = {
  facts: {
    // "9 dari 70" was the old count with site addresses; the book has 15.
    "chatgpt.tanpa_nama.sendiri": fact(15, 70),
    "google.tanpa_nama.sendiri": fact(6, 30),
    "chatgpt.bernama.sendiri": fact(20, 20),
    "chatgpt.P2.sendiri": fact(3, 5, ["C-P2-1", "C-P2-2", "C-P2-4"]),
    "chatgpt.H1.sendiri": fact(5, 5),
    "chatgpt.P1.sendiri": fact(1, 5, ["C-P1-2"]),
    "chatgpt.P1.kartu_sendiri": fact(2, 5, ["C-P1-1", "C-P1-3"]),
    "chatgpt.T1.sendiri": fact(0, 5),
    "google.A1.sendiri": fact(0, 0),
  },
  evidence: {
    "C-P1-2": row(
      "C-P1-2",
      "chatgpt",
      "ChatGPT, pertanyaan P1",
      "Dental Contoh cocok untuk konsultasi behel dengan dokter spesialis. Klinik selalu buka sampai 21.00.",
    ),
    "C-N2-4": row(
      "C-N2-4",
      "chatgpt",
      "ChatGPT, pertanyaan N2",
      "Untuk harga resmi saat ini, situs klinik belum mencantumkan nominal secara terbuka.",
    ),
    "H-2": row(
      "H-2",
      "halaman",
      "halaman situs klinik.test/behel",
      "Pasang behel dengan promo cicilan untuk semua jenis behel.",
    ),
    "G-N2-4": row(
      "G-N2-4",
      "google",
      "Ringkasan AI Google, pertanyaan N2",
      "Estimasi biaya pasang behel di klinik ini mulai dari Rp12.000.000.\n\nTarif bisa berbeda untuk *clear aligner* , kata Alodokter .",
    ),
    "C-T1-3": row("C-T1-3", "chatgpt", "ChatGPT, pertanyaan T1", "", "gagal"),
  },
};

const problems = (text: string) =>
  periksa({ tahap: "L3", text, book: BOOK }).problems;
const kinds = (text: string) => problems(text).map((p) => p.kind);

describe("Spec 032 AC-02: old mistakes, one by one (assembly and check)", () => {
  it('"9 dari 70": a typed count holds; the reference gives the book\'s 15 dari 70', () => {
    expect(kinds("ChatGPT menyebut klinik di 9 dari 70 jawaban.")).toEqual([
      "typed",
    ]);
    const r = periksa({
      tahap: "L3",
      text: "ChatGPT menyebut klinik di {{chatgpt.tanpa_nama.sendiri}} jawaban.",
      book: BOOK,
    });
    expect(r.problems).toEqual([]);
    expect(r.text).toBe("ChatGPT menyebut klinik di 15 dari 70 jawaban.");
  });

  it('"biaya scaling 3 dari 5" cannot be written; the reference reads 5 dari 5', () => {
    expect(
      kinds("Untuk biaya scaling, klinik disebut di 3 dari 5 jawaban."),
    ).toEqual(["typed"]);
    expect(
      periksa({
        tahap: "L3",
        text: "Untuk biaya scaling, klinik disebut di {{chatgpt.H1.sendiri}} jawaban.",
        book: BOOK,
      }).text,
    ).toContain("5 dari 5 jawaban");
  });

  it('"kartu klinik tidak memuat Nirmala": the card reference reads its real value', () => {
    const r = periksa({
      tahap: "L3",
      text: "Kartu klinik memuat klinik ini di {{chatgpt.P1.kartu_sendiri}} jawaban.",
      book: BOOK,
    });
    expect(r.problems).toEqual([]);
    expect(r.text).toContain("2 dari 5 jawaban");
  });

  it('"ortodonti 4 dari 5" (it is 3) cannot be written, in digits or in words', () => {
    expect(kinds("Untuk ortodonti, 4 dari 5 jawaban menyebut klinik.")).toEqual(
      ["typed"],
    );
    expect(
      kinds("Untuk ortodonti, empat dari lima jawaban menyebut klinik."),
    ).toEqual(["typed"]);
    expect(
      periksa({
        tahap: "L3",
        text: "Untuk ortodonti, {{chatgpt.P2.sendiri}}.",
        book: BOOK,
      }).text,
    ).toBe("Untuk ortodonti, 3 dari 5.");
  });

  it('"satu jawaban memakai Rp269.000" (typed count) holds in every spelling', () => {
    for (const text of [
      "Hanya satu jawaban memakai Rp269.000.",
      "Salah satu jawaban memakai Rp269.000.",
      "Hanya 1 jawaban memakai Rp269.000.",
    ])
      expect(kinds(text), text).toEqual(["typed"]);
    expect(
      kinds("Harga itu muncul di 2 jawaban dan 3 pertanyaan, 4 kali."),
    ).toEqual(["typed", "typed", "typed"]);
  });

  it("not counts: ratings, prices, hours, dates, section numbers and numbers inside a passing quote", () => {
    for (const text of [
      "Profilnya bernilai 4,8 dari 5 di Google.",
      "Rating 5 dari 5 ditulis di profil.",
      "Harga mulai Rp5.000.000, buka 08.00 sampai 21.00 pada 5 Desember 2026 (bagian 3).",
    ])
      expect(problems(text), text).toEqual([]);
  });

  it("a site sentence written as ChatGPT's words holds; the same text from the page passes with the page's label", () => {
    const asChatgpt = problems(
      'ChatGPT menulis {{kutip:C-P1-2:"Pasang behel dengan promo cicilan untuk semua jenis behel."}}',
    );
    expect(asChatgpt.map((p) => p.kind)).toEqual(["quote"]);
    const r = periksa({
      tahap: "L3",
      text: 'Halaman Anda menulis {{kutip:H-2:"Pasang behel dengan promo cicilan"}}.',
      book: BOOK,
    });
    expect(r.problems).toEqual([]);
    expect(r.text).toContain(
      '"Pasang behel dengan promo cicilan" (halaman situs klinik.test/behel)',
    );
  });

  it("a quote from an answer that was never fetched holds (R-16)", () => {
    expect(
      kinds('ChatGPT menulis {{kutip:C-T1-3:"klinik gigi bagus"}}.'),
    ).toEqual(["quote"]);
  });

  it.each([
    [
      'Ringkasan AI Google tidak menyebut "Nirmala Dental" sekali pun, {{google.tanpa_nama.sendiri}}.',
      true,
    ],
    [
      "Klinik selalu disebut untuk pertanyaan ini, {{chatgpt.T1.sendiri}}.",
      true,
    ],
    [
      "Klinik tidak pernah disebut untuk ortodonti, {{chatgpt.H1.sendiri}}.",
      true,
    ],
    ["Klinik selalu disebut.", true],
    [
      "Klinik tidak pernah disebut untuk pertanyaan ini, {{chatgpt.T1.sendiri}}.",
      false,
    ],
    [
      "Klinik selalu disebut ({{chatgpt.H1.sendiri}}), klinik lain tidak pernah disebut ({{chatgpt.T1.sendiri}}).",
      false,
    ],
    [
      "Klinik selalu disebut. {{chatgpt.H1.sendiri}} jawaban memuat harga.",
      true,
    ],
    [
      "Klinik selalu disebut, {{chatgpt.H1.sendiri}} jawaban memuat harga.",
      true,
    ],
    [
      'ChatGPT menulis {{kutip:C-P1-2:"Klinik selalu buka sampai 21.00."}}',
      false,
    ],
    [
      "ChatGPT menyebut klinik di setiap jawaban, {{chatgpt.bernama.sendiri}}.",
      false,
    ],
  ])("absolute words: %s → held %s", (text, held) => {
    const found = problems(text).filter((p) => p.kind === "absolute");
    expect(found.length > 0).toBe(held);
  });

  it("a missing required section holds the assembled report", () => {
    const r = periksa({
      tahap: "rakit",
      text: "# Judul\n\n## Cerita\n\nIsi tanpa tabel.",
      book: BOOK,
      kasus: KASUS,
    });
    const names = r.problems
      .filter(
        (p): p is Extract<Masalah, { kind: "section" }> => p.kind === "section",
      )
      .map((p) => p.name);
    expect(names).toEqual(
      expect.arrayContaining([
        "tabel hasil per pertanyaan",
        "paragraf Klinik yang kami periksa",
        "bagian cara meningkatkan posisi",
      ]),
    );
    // Code writes both appendices, so they are never missing.
    expect(names).not.toContain("Lampiran A");
    expect(names).not.toContain("Lampiran B");
  });

  it("an unknown reference and a zero denominator hold", () => {
    expect(kinds("Disebut di {{chatgpt.Z9.sendiri}} jawaban.")).toEqual([
      "unknown",
    ]);
    expect(kinds("Disebut di {{google.A1.sendiri|x}} ringkasan.")).toEqual([
      "zero",
    ]);
  });
});

describe("Spec 032 AC-03: the sources of two quotes swapped", () => {
  it("holds both", () => {
    const right =
      'ChatGPT menulis {{kutip:C-N2-4:"situs klinik belum mencantumkan nominal"}}, dan Ringkasan AI Google menulis {{kutip:G-N2-4:"mulai dari Rp12.000.000"}}.';
    expect(problems(right)).toEqual([]);
    const swapped =
      'ChatGPT menulis {{kutip:G-N2-4:"situs klinik belum mencantumkan nominal"}}, dan Ringkasan AI Google menulis {{kutip:C-N2-4:"mulai dari Rp12.000.000"}}.';
    expect(
      problems(swapped).map((p) => [p.kind, "id" in p ? p.id : ""]),
    ).toEqual([
      ["quote", "G-N2-4"],
      ["quote", "C-N2-4"],
    ]);
  });
});

describe("cosmetic faults are fixed by code and never hold", () => {
  it("the long dash, forbidden words with a standard replacement and appendix headings", () => {
    const r = rapikan(
      "Ini soal mutu — bukan harga.\n\n## 8. Lampiran A: Cara kerja\n\nSatu sesi.",
    );
    expect(r.text).toBe(
      "Ini soal kualitas, bukan harga.\n\n## Lampiran A. Cara kerja\n\nSatu putaran.",
    );
    expect(r.fixes).toEqual(
      expect.arrayContaining([
        "mutu → kualitas",
        "tanda pisah panjang → koma",
        "judul lampiran dirapikan",
        "sesi → putaran",
      ]),
    );
  });

  it("never inside a quote, so the quote still matches its evidence", () => {
    const book: FactBook = {
      ...BOOK,
      evidence: {
        ...BOOK.evidence,
        "C-X1-1": row(
          "C-X1-1",
          "chatgpt",
          "ChatGPT, pertanyaan X1",
          "Klinik ini — kata pasien — ramah.",
        ),
      },
    };
    const r = periksa({
      tahap: "L3",
      text: 'Pasien menulis {{kutip:C-X1-1:"Klinik ini — kata pasien — ramah."}} — itu saja.',
      book,
    });
    expect(r.problems).toEqual([]);
    expect(r.text).toBe(
      'Pasien menulis "Klinik ini — kata pasien — ramah." (ChatGPT, pertanyaan X1), itu saja.',
    );
  });

  it("a forbidden word with no standard replacement is listed, not fixed", () => {
    expect(rapikan("Kendali ada di tangan Anda.").notes).toHaveLength(1);
  });

  it("a dash that carries meaning is not blindly a comma (AC-07 headline)", () => {
    // AC-07: the pair around a list became two commas and garbled it.
    const headline =
      "## Nirmala Dental sudah dikenali AI sebagai klinik ortodonti di Depok, tetapi jawaban AI untuk behel — harga, cicilan, dan promo — masih diisi pesaing yang menuliskan angka di halaman mereka sendiri.";
    const r = rapikan(headline, "L3");
    expect(r.text).toBe(
      "## Nirmala Dental sudah dikenali AI sebagai klinik ortodonti di Depok, tetapi jawaban AI untuk behel (harga, cicilan, dan promo) masih diisi pesaing yang menuliskan angka di halaman mereka sendiri.",
    );
    expect(r.fixes).toContain("tanda pisah panjang berpasangan → kurung");
    // A pair around an aside with no comma: two commas.
    expect(rapikan("Klinik ini — kata pasien — ramah.", "L3").text).toBe(
      "Klinik ini, kata pasien, ramah.",
    );
    // One dash: a comma.
    expect(rapikan("Ini soal harga — bukan mutu.", "rakit").text).toBe(
      "Ini soal harga, bukan kualitas.",
    );
    // Across a reference, the pair still reads as one.
    expect(
      rapikan(
        "Untuk behel — {{chatgpt.P1.sendiri}} jawaban, cicilan, dan promo — Anda disebut.",
        "L5",
      ).text,
    ).toBe(
      "Untuk behel ({{chatgpt.P1.sendiri}} jawaban, cicilan, dan promo) Anda disebut.",
    );
    // Two single dashes in one sentence are not a pair (Fable, PR #277).
    expect(
      rapikan(
        "Kami membaca H-2 — halaman behel, lalu P-1 — profil Google.",
        "L3",
      ).text,
    ).toBe("Kami membaca H-2, halaman behel, lalu P-1, profil Google.");
    // L1 keeps the old rule, so stored investigator answers read the same.
    expect(
      rapikan("behel — harga, cicilan, dan promo — masih", "L1").text,
    ).toBe("behel, harga, cicilan, dan promo, masih");
    // The headline reaches the assembled report whole.
    const p = periksa({
      tahap: "rakit",
      text: headline,
      book: BOOK,
      kasus: KASUS,
    });
    expect(p.text).toContain(
      "untuk behel (harga, cicilan, dan promo) masih diisi",
    );
  });
});

describe("a typed fetch status of a Google profile must match the evidence (AC-07)", () => {
  const book: FactBook = {
    ...BOOK,
    evidence: {
      ...BOOK.evidence,
      "P-4": row("P-4", "profil", "profil Google Teman Dental", "", "gagal"),
      "P-5": row("P-5", "profil", "profil Google SATU Dental", "Klinik Gigi"),
      "P-6": row("P-6", "profil", "profil Google Audy Dental", "", "gagal"),
      "P-1": row(
        "P-1",
        "profil",
        "profil Google Nirmala Dental",
        "Klinik Gigi",
      ),
      "P-7": row("P-7", "profil", "profil Google ODAC Family", "Klinik Gigi"),
      "P-8": row(
        "P-8",
        "profil",
        "profil Google Klinik Gigi Dentes",
        "Klinik Gigi",
      ),
    },
  };
  const statuses = (text: string, tahap: "L1" | "L3" | "L5" = "L3") =>
    periksa({ tahap, text, book }).problems.filter((m) => m.kind === "status");

  it("holds a fetched profile written as failed", () => {
    const p = statuses("Profil Google SATU Dental gagal diambil.");
    expect(p).toHaveLength(1);
    expect(uraiMasalah(p[0])).toContain("SATU Dental");
    expect(uraiMasalah(p[0])).toContain("terambil");
  });

  it("passes the failed ones written as failed, and a fetched one written as fetched", () => {
    expect(
      statuses(
        "Profil Google Teman Dental dan Audy Dental gagal diambil. Profil Google SATU Dental berhasil diambil.",
      ),
    ).toEqual([]);
  });

  // Fable, PR #277 round 2: a list with ", dan", and the active voice.
  it("holds SATU in a list with ', dan', and keeps the failed ones", () => {
    const p = statuses(
      "Profil Google Teman Dental, SATU Dental, dan Audy Dental gagal diambil.",
    );
    expect(p.map((x) => (x.kind === "status" ? x.nama : ""))).toEqual([
      "SATU Dental",
    ]);
  });

  it("holds the active voice", () => {
    expect(
      statuses("Kami gagal mengambil profil Google SATU Dental."),
    ).toHaveLength(1);
    expect(
      statuses("Kami tidak bisa mengambil profil Google SATU Dental."),
    ).toHaveLength(1);
    expect(
      statuses("Kami berhasil mengambil profil Google Audy Dental."),
    ).toHaveLength(1);
    expect(
      statuses("Kami gagal mengambil profil Google Teman Dental."),
    ).toEqual([]);
  });

  it("passes a status said of something the profile holds", () => {
    expect(
      statuses(
        "Profil Google Nirmala Dental tidak dapat kami baca jam Minggunya.",
      ),
    ).toEqual([]);
    // The AC-07 sentence still holds.
    expect(
      statuses(
        "Profil Google SATU Dental gagal diambil dalam data ini, jadi ratingnya tidak kami bandingkan.",
      ),
    ).toHaveLength(1);
  });

  it("holds a failed profile written as fetched", () => {
    expect(
      statuses("Profil Google Audy Dental berhasil diambil."),
    ).toHaveLength(1);
  });

  // Fable, PR #277 B2: true sentences about a field of a FETCHED profile.
  it.each([
    "Rating di profil Google ODAC Family tidak tersedia.",
    "Jam buka hari Minggu di profil Google Nirmala Dental tidak tersedia.",
    "Deskripsi profil Google Nirmala Dental tidak tersedia di data kami.",
    "Ulasan di profil Google SATU Dental tidak terbaca sebagai teks.",
    "Alamat di profil Google Klinik Gigi Dentes tidak tersedia.",
  ])("passes a true sentence about a field: %s", (text) => {
    expect(statuses(text)).toEqual([]);
  });

  it("is not about a field of the profile, and not at L1", () => {
    expect(
      statuses("Di profil Google SATU Dental, harga tidak tersedia."),
    ).toEqual([]);
    expect(statuses("Profil Google SATU Dental gagal diambil.", "L1")).toEqual(
      [],
    );
  });
});

const KASUS: KasusRakit = {
  clinic: "Klinik Contoh",
  area: "Kota Uji",
  questions: [
    { code: "T1", text: "klinik gigi bagus di Kota Uji", named: false },
    { code: "P2", text: "dokter gigi ortodonti di Kota Uji", named: false },
    { code: "N2", text: "harga behel di Klinik Contoh", named: true },
  ],
  nameForms: {
    tokens: ["contoh"],
    classes: [
      {
        form: "Klinik Gigi Contoh",
        class: "klinik_ini",
        name: "Klinik Gigi Contoh",
      },
      {
        form: "Contoh Dental Bogor",
        class: "cabang_lain",
        name: "Contoh Dental Bogor",
      },
    ],
    own: { brand: "Klinik Contoh", forms: ["contoh"] },
    conflicts: [],
  },
  askedOn: "5 Desember 2026",
};

describe("rakit: code writes the tables, both appendices and the mock-up", () => {
  const draft = [
    "# Laporan Klinik Contoh",
    "",
    "## Klinik yang kami periksa",
    "",
    "Klinik yang kami periksa adalah Klinik Contoh.",
    "",
    "[[tabel:pertanyaan]]",
    "",
    "## 5. Ringkasan AI Google",
    "",
    "Ringkasan AI Google adalah kotak jawaban AI di Google.",
    "",
    "[[ringkasan-ai-google:G-N2-4]]",
    "",
    "## 6. Bagaimana meningkatkan posisi klinik Anda",
    "",
    "### Hal 1. Tulis harga",
    "",
    "Isi.",
    "",
    "## 8. Lampiran A. Tulisan penulis yang diganti kode",
    "",
    "Ini hilang.",
  ].join("\n");

  it("passes, with the question table, Lampiran A (name forms) and B from the evidence table", () => {
    const r = periksa({
      tahap: "rakit",
      text: draft,
      book: BOOK,
      kasus: KASUS,
    });
    expect(r.problems.map(uraiMasalah)).toEqual([]);
    const md = r.report.markdown;
    expect(md).toContain("| dokter gigi ortodonti di Kota Uji | 3 dari 5 |");
    expect(md).toContain("| klinik gigi bagus di Kota Uji | 0 dari 5 |");
    expect(md).toContain("## Lampiran A. Cara kerja audit ini dan batasannya");
    expect(md).toContain("- Klinik Gigi Contoh");
    expect(md).toContain("- Contoh Dental Bogor");
    expect(md).toContain(
      "## Lampiran B. Pertanyaan dan jawaban lengkap, per putaran",
    );
    expect(md).toContain(
      "Untuk harga resmi saat ini, situs klinik belum mencantumkan",
    );
    // R-16: the answer that was never fetched is a fixed sentence.
    expect(md).toContain("1 jawaban ChatGPT gagal diambil.");
    expect(md).not.toContain("Tulisan penulis yang diganti kode");
    expect(md).toContain("[[ringkasan-ai-google]]");
    expect(r.report.overview?.paragraphs[0]).toContain("Rp12.000.000");
    // No stray emphasis stars or space before punctuation (Fable, PR #264).
    expect(r.report.overview?.paragraphs[1]).toBe(
      "Tarif bisa berbeda untuk clear aligner, kata Alodokter.",
    );
    expect(r.report.title).toBe("Laporan Klinik Contoh");
  });

  it("holds an unknown marker and a mock-up of an answer that is not an AI Overview", () => {
    const r = periksa({
      tahap: "rakit",
      text: draft
        .replace(
          "[[ringkasan-ai-google:G-N2-4]]",
          "[[ringkasan-ai-google:C-N2-4]]",
        )
        .replace(
          "[[tabel:pertanyaan]]",
          "[[tabel:pertanyaan]]\n\n[[tabel:harga]]",
        ),
      book: BOOK,
      kasus: KASUS,
    });
    expect(r.problems.map((p) => p.kind)).toEqual(["unknown", "unknown"]);
    expect(r.report.overview).toBeNull();
  });

  it("lists an unsure count once, never again as an unknown marker (Fable, PR #264 round 4)", () => {
    const book: FactBook = {
      ...BOOK,
      facts: {
        ...BOOK.facts,
        "chatgpt.P2.harga:269000": {
          x: 1,
          y: 5,
          ids: ["C-P2-1"],
          uncertain: ["C-P2-3"],
        },
      },
    };
    const r = periksa({
      tahap: "rakit",
      text: draft.replace(
        "Isi.",
        "Harga itu ada di {{chatgpt.P2.harga:269000}} jawaban.",
      ),
      book,
      kasus: KASUS,
    });
    expect(r.problems.map(uraiMasalah)).toEqual([
      "Hitungan belum dapat dipastikan: chatgpt.P2.harga:269000 (C-P2-3)",
    ]);
  });

  it("Lampiran A says text inside images is not read, and what 'tidak tertulis' means (PR E3)", () => {
    const r = periksa({
      tahap: "rakit",
      text: draft,
      book: BOOK,
      kasus: KASUS,
    });
    expect(r.report.markdown).toContain(
      'tidak membaca tulisan di dalam gambar, misalnya isi poster promo. Bila laporan ini menyebut sesuatu "tidak tertulis", artinya tidak tertulis sebagai teks di halaman yang kami baca.',
    );
  });
});
