import { describe, expect, it } from "vitest";

import type { Ask, ChatgptRaw, GoogleRaw, ReportQuestion } from "./count";
import {
  buildEvidenceTable,
  buildSearchIndex,
  cari,
  PhraseError,
} from "./evidence-table";
import { buildFactBook, compactFacts, lookupFact } from "./fact-book";
import { renderRefs } from "./fact-refs";
import { readNumbers } from "./numbers";

// Spec 032 PR E1: one evidence table for C-, G-, H- and P- ids, read by the
// quote check, the phrase facts and the search. Synthetic texts only.

const questions = [
  { code: "P2", text: "biaya scaling di Depok", named: false },
  { code: "N1", text: "Nirmala Dental Depok bagus nggak", named: true },
] as ReportQuestion[];

const gpt = (code: string, repeat: number, markdown: string) =>
  ({ code, repeat, result: { markdown, items: [] } }) as Ask<ChatgptRaw>;

const chatgpt: Ask<ChatgptRaw>[] = [
  gpt("P2", 1, "Scaling di Nirmala Dental sekitar Rp269.000 per kunjungan."),
  gpt("P2", 2, "FDC Dental memasang tarif Rp300.000 untuk scaling."),
  gpt("P2", 3, "Di Nirmala, scaling Rp269.000 sudah termasuk konsultasi."),
  { code: "P2", repeat: 4, result: null },
  gpt("N1", 1, "Nirmala Dental punya rating bagus dan buka sampai malam."),
];

const google: Ask<GoogleRaw>[] = [
  { code: "P2", repeat: 1, result: { items: [{ type: "organic" }] } },
  { code: "P2", repeat: 2, result: null },
  {
    code: "N1",
    repeat: 1,
    result: {
      items: [
        {
          type: "ai_overview",
          markdown: "Nirmala Dental Clinic Depok buka setiap hari.",
        },
      ],
    },
  },
];

const filler = "Klinik kami melayani pasien dengan ramah. ".repeat(400);
const pages = [
  {
    url: "https://nirmaladental.com/",
    markdown: `# Nirmala Dental\n\n${filler}\n\nKami buka Senin sampai Sabtu.`,
  },
  {
    url: "https://nirmaladental.com/layanan-umum/scaling/",
    // The price sits far past 12,000 characters, where the E5 pack cut it.
    markdown: `# Scaling\n\n${filler}${filler}\n\n[Scaling gigi mulai Rp269.000](https://nirmaladental.com/promo) untuk pasien baru.`,
  },
  { url: "https://lifestyle.espos.id/biaya-behel", markdown: null },
];

const profiles = [
  {
    name: "Nirmala Dental",
    own: true,
    profile: {
      title: "Nirmala Dental Clinic | Dokter Gigi Depok",
      category: "Klinik Gigi",
      address: "Jl. Contoh No. 1, Depok",
      rating: { value: 4.8, votes_count: 191 },
    },
  },
  { name: "FDC Dental Clinic", own: false, profile: null },
];

const book = buildFactBook({
  questions,
  chatgpt,
  google,
  pages,
  profiles,
  own: { brand: "Nirmala Dental", forms: ["\\bnirmala\\b"] },
  competitors: [{ brand: "FDC Dental Clinic", forms: ["\\bFDC\\b"] }],
});

const kinds = (t: string) => renderRefs(t, book).problems.map((p) => p.kind);

describe("Spec 032 PR E1 evidence table", () => {
  it("keeps every id with its kind, label, fetch status and full text", () => {
    const t = book.evidence;
    expect(Object.keys(t).sort()).toEqual(
      [
        "C-N1-1",
        "C-P2-1",
        "C-P2-2",
        "C-P2-3",
        "C-P2-4",
        "G-N1-1",
        "G-P2-1",
        "G-P2-2",
        "H-1",
        "H-2",
        "H-3",
        "P-1",
        "P-2",
      ].sort(),
    );
    expect(t["C-P2-4"]).toMatchObject({ kind: "chatgpt", status: "gagal" });
    expect(t["G-P2-1"]).toMatchObject({
      kind: "google",
      status: "tidak_muncul",
    });
    expect(t["G-P2-2"]).toMatchObject({ kind: "google", status: "gagal" });
    expect(t["H-2"]).toMatchObject({
      kind: "halaman",
      status: "terambil",
      label: "halaman situs nirmaladental.com/layanan-umum/scaling",
    });
    // No 12,000-character cut; a link on a page keeps its label as text.
    expect(t["H-2"].text.length).toBeGreaterThan(30_000);
    expect(t["H-2"].text).toContain("Scaling gigi mulai Rp269.000");
    expect(t["H-3"]).toMatchObject({ kind: "halaman", status: "gagal" });
    expect(t["P-1"]).toMatchObject({
      kind: "profil",
      status: "terambil",
      label: "profil Google Nirmala Dental",
    });
    expect(t["P-1"].text).toContain("Rating 4,8 dari 5 (191 ulasan)");
    expect(t["P-2"]).toMatchObject({ kind: "profil", status: "gagal" });
  });

  it("is the same table whether built alone or by the fact book", () => {
    expect(
      buildEvidenceTable({ questions, chatgpt, google, pages, profiles }),
    ).toEqual(book.evidence);
  });
});

describe("Spec 032 PR E1 quotes from the evidence table", () => {
  it("accepts a quote from H-2 when the text is on that page, with the site label", () => {
    const r = renderRefs(
      'Halaman layanan menulis {{kutip:H-2:"Scaling gigi mulai Rp269.000"}}.',
      book,
    );
    expect(r.problems).toEqual([]);
    expect(r.text).toContain(
      '"Scaling gigi mulai Rp269.000" (halaman situs nirmaladental.com/layanan-umum/scaling)',
    );
    expect(r.text).not.toContain("Ringkasan AI Google");
  });

  it("labels each kind from the table: ChatGPT, Google, page, profile", () => {
    const r = renderRefs(
      [
        '{{kutip:C-N1-1:"buka sampai malam"}}',
        '{{kutip:G-N1-1:"buka setiap hari"}}',
        '{{kutip:H-1:"Kami buka Senin sampai Sabtu"}}',
        '{{kutip:P-1:"Rating 4,8 dari 5"}}',
      ].join(" "),
      book,
    );
    expect(r.problems).toEqual([]);
    // The question's own words, never its code (Fable, PR #264).
    expect(r.text).toContain(
      "(ChatGPT, untuk “Nirmala Dental Depok bagus nggak”)",
    );
    expect(r.text).toContain(
      "(Ringkasan AI Google, untuk “Nirmala Dental Depok bagus nggak”)",
    );
    expect(r.text).not.toMatch(/pertanyaan N1/);
    expect(r.text).toContain("(halaman situs nirmaladental.com)");
    expect(r.text).toContain("(profil Google Nirmala Dental)");
  });

  it("rejects two quotes whose sources are swapped (AC-03)", () => {
    const right =
      '{{kutip:H-2:"Scaling gigi mulai Rp269.000"}} dan {{kutip:C-N1-1:"buka sampai malam"}}';
    const swapped =
      '{{kutip:C-N1-1:"Scaling gigi mulai Rp269.000"}} dan {{kutip:H-2:"buka sampai malam"}}';
    expect(kinds(right)).toEqual([]);
    expect(renderRefs(swapped, book).problems).toEqual([
      { kind: "quote", id: "C-N1-1", text: "Scaling gigi mulai Rp269.000" },
      { kind: "quote", id: "H-2", text: "buka sampai malam" },
    ]);
  });

  it("rejects a quote from an id that is not in the table or was not fetched", () => {
    expect(kinds('{{kutip:H-9:"Scaling gigi mulai"}}')).toEqual(["quote"]);
    expect(kinds('{{kutip:H-3:"biaya pasang behel"}}')).toEqual(["quote"]);
    expect(kinds('{{kutip:P-2:"Klinik Gigi FDC"}}')).toEqual(["quote"]);
  });
});

describe("Spec 032 PR E1/E1b phrase and value facts and search", () => {
  it("counts the answers that name a price by value; failed answers are out of y", () => {
    expect(lookupFact(book, "chatgpt.harga:Rp269.000")).toMatchObject({
      x: 2,
      y: 4,
      ids: ["C-P2-1", "C-P2-3"],
      uncertain: [],
      unread: ["C-P2-4"],
    });
    // The same price however the key writes it.
    for (const v of ["269000", "269.000", "269 ribu", "Rp269rb"])
      expect(lookupFact(book, `chatgpt.harga:${v}`)?.ids).toEqual([
        "C-P2-1",
        "C-P2-3",
      ]);
    expect(lookupFact(book, "chatgpt.P2.harga:269000")).toMatchObject({
      x: 2,
      y: 3,
    });
    // Google: only the AI Overview that showed is in y.
    expect(lookupFact(book, "google.harga:269000")).toMatchObject({
      x: 0,
      y: 1,
    });
    expect(lookupFact(book, "harga:269000")).toMatchObject({ x: 2, y: 5 });
    expect(lookupFact(book, "halaman.harga:269000")).toMatchObject({
      x: 1,
      y: 2,
      ids: ["H-2"],
    });
    // Words still go through frasa.
    expect(lookupFact(book, "chatgpt.frasa:termasuk konsultasi")).toEqual({
      x: 1,
      y: 4,
      ids: ["C-P2-3"],
    });
    // Too short to prove anything; not one value.
    expect(lookupFact(book, "chatgpt.frasa:Rp")).toBeUndefined();
    expect(lookupFact(book, "chatgpt.harga:murah")).toBeUndefined();
    expect(lookupFact(book, "chatgpt.harga:Rp200.000–300.000")).toBeUndefined();
  });

  it("rejects a frasa with a price, a rating or another number, and names the right path (Fable 77)", () => {
    const VALUE = "frasa memuat harga atau rating: pakai harga: atau rating:";
    const OTHER =
      "frasa hanya boleh memuat angka jam atau tahun (dicocokkan menurut tulisannya); harga dan rating lewat harga: atau rating:";
    for (const [phrase, hint] of [
      ["Rp269.000", VALUE],
      ["300.000", VALUE],
      ["scaling Rp269.000", VALUE],
      ["4,8", VALUE],
      ["650000", OTHER],
      ["2100000", OTHER],
      ["13000000", OTHER],
      ["650000,00", OTHER],
      ["24 jam", OTHER],
    ]) {
      expect(lookupFact(book, `chatgpt.frasa:${phrase}`)).toBeUndefined();
      expect(
        renderRefs(`Ada {{chatgpt.frasa:${phrase}}}.`, book).problems,
      ).toEqual([{ kind: "unknown", key: `chatgpt.frasa:${phrase}`, hint }]);
    }
    // Words alone still count.
    expect(lookupFact(book, "chatgpt.frasa:buka sampai malam")).toMatchObject({
      x: 1,
    });
  });

  it("renders a price reference, and holds a price count typed by hand (AC-02)", () => {
    const ok = renderRefs(
      "Harga Rp269.000 muncul di {{chatgpt.P2.harga:269000|x}} jawaban ChatGPT.",
      book,
    );
    expect(ok.problems).toEqual([]);
    expect(ok.text).toContain("muncul di 2 jawaban ChatGPT");
    expect(kinds("Hanya satu jawaban memakai Rp269.000.")).toEqual(["typed"]);
  });

  it("holds a 'tidak ada' for a price when an answer in scope failed to fetch (R-16)", () => {
    // C-P2-4 failed: "no answer names Rp999.000" is not sure.
    const r = renderRefs(
      "Tidak ada jawaban yang menyebut Rp999.000, {{chatgpt.P2.harga:999000}}.",
      book,
    );
    expect(r.problems).toEqual([
      { kind: "uncertain", key: "chatgpt.P2.harga:999000", ids: ["C-P2-4"] },
    ]);
    expect(r.text).toContain("[[belum-pasti:");
  });

  it("finds a phrase or a value anywhere in the case and names what could not be searched", () => {
    const index = buildSearchIndex({
      table: book.evidence,
      chatgpt,
      google,
      profiles,
    });
    const found = cari(index, "scaling gigi mulai");
    expect(found.found.map((f) => f.id)).toEqual(["H-2"]);
    expect(found.found[0].label).toBe(
      "halaman situs nirmaladental.com/layanan-umum/scaling",
    );
    // A price is searched by value, however it is spelled.
    for (const q of ["harga:269000", "Rp269 ribu", "Rp269.000"])
      expect(cari(index, q).found.map((f) => f.id)).toEqual([
        "C-P2-1",
        "C-P2-3",
        "H-2",
      ]);
    expect(cari(index, "harga:269000").found[2].around).toContain("Rp269.000");
    expect(found.unread.sort()).toEqual(
      ["C-P2-4", "G-P2-2", "H-3", "P-2"].sort(),
    );
    expect(cari(index, "Rp12.000.000").found).toEqual([]);
    // Words and a price in one query: search them apart.
    expect(() => cari(index, "scaling gigi mulai rp269.000")).toThrow(
      PhraseError,
    );
  });

  it("keeps Google's first-named as not counted, and says so in the dictionary", () => {
    expect(
      lookupFact(book, "google.N1.pertama:FDC Dental Clinic"),
    ).toBeUndefined();
    expect(kinds("{{google.N1.pertama:FDC Dental Clinic}}")).toEqual([
      "unknown",
    ]);
    const rule = compactFacts(book).rule;
    expect(rule).toContain('"Disebut pertama" di Google belum dihitung.');
    expect(rule).toContain("{{jawaban.harga:650000}}");
    expect(rule).toContain("{{chatgpt.rating:4,9}}");
  });
});

describe("Spec 032 PR E1b prices and ratings by value (Astra 75, Fable 74 C and D)", () => {
  // [key, text, counts]: every price example from review rounds 1 to 3,
  // as harga/rating keys.
  const cases: Array<[string, string, boolean]> = [
    // A larger number is not the number.
    ["harga:Rp269.000", "Veneer di sana Rp269.000.000 per rahang.", false],
    ["harga:269.000", "Veneer di sana Rp269.000.000 per rahang.", false],
    ["harga:Rp269.000.000", "Veneer di sana Rp269.000.000 per rahang.", true],
    ["harga:250.000", "Behel keramik Rp1.250.000 per bulan.", false],
    ["harga:Rp1.250.000", "Behel keramik Rp1.250.000 per bulan.", true],
    // The same value, spelled otherwise.
    ["harga:Rp269.000", "Scaling Rp 269.000 per kunjungan.", true],
    ["harga:Rp269.000", "Scaling Rp. 269.000 per kunjungan.", true],
    ["harga:Rp269.000", "Scaling Rp269.000,00 per kunjungan.", true],
    ["harga:Rp269.000", "Scaling Rp269.000,- per kunjungan.", true],
    ["harga:Rp269.000", "Scaling Rp269 ribu per kunjungan.", true],
    ["harga:Rp269.000", "Scaling Rp269rb per kunjungan.", true],
    ["harga:Rp269.000", "Scaling Rp269,000 per kunjungan.", true],
    ["harga:Rp269.000", "Scaling Rp269000 per kunjungan.", true],
    ["harga:Rp269.000", "Scaling **Rp**269.000 per kunjungan.", true],
    ["harga:269rb", "Scaling Rp269.000 per kunjungan.", true],
    ["harga:Rp12 juta", "Implan sekitar Rp12.000.000 per gigi.", true],
    ["harga:Rp1,5 juta", "Behel mulai Rp1.500.000.", true],
    ["harga:Rp1,5 juta", "Behel mulai Rp1.5 juta.", true],
    // A price word makes grouped digits a price; a count word does not.
    ["harga:300.000", "Tarif Rp300.000 untuk scaling.", true],
    ["harga:300.000", "Tarif 300.000 untuk scaling.", true],
    ["harga:Rp300.000", "Sekitar 300.000 orang per tahun.", false],
    // Ranges: both ends, with the currency and the multiplier shared.
    ["harga:Rp300.000", "Kisaran Rp200.000–Rp300.000 per sesi.", true],
    ["harga:200.000", "Kisaran Rp200.000-Rp300.000 per sesi.", true],
    ["harga:650000", "Scaling Rp350.000–650.000 per sesi.", true],
    ["harga:350000", "Scaling Rp350.000–650.000 per sesi.", true],
    ["harga:Rp4,2 juta", "Veneer Rp2,1–4,2 juta per gigi.", true],
    ["harga:2,1 juta", "Veneer Rp2,1–4,2 juta per gigi.", true],
    ["harga:13 juta", "Behel Rp5–13 juta.", true],
    ["harga:5 juta", "Behel Rp5–13 juta.", true],
    ["harga:300 ribu", "Konsultasi Rp200–300 ribu.", true],
    ["harga:Rp500 ribu", "Komposit Rp500 ribu–2 juta/gigi.", true],
    ["harga:2 juta", "Komposit Rp500 ribu–2 juta/gigi.", true],
    ["harga:Rp500.000", "Behel Rp500.000–1,5 juta.", true],
    [
      "harga:Rp19.500.000",
      "Implan **Rp19.500.000** hingga **Rp25.000.000**.",
      true,
    ],
    [
      "harga:Rp25.000.000",
      "Implan **Rp19.500.000** hingga **Rp25.000.000**.",
      true,
    ],
    // A value strictly inside a range is not named.
    ["harga:Rp250.000", "Kisaran Rp200.000–Rp300.000 per sesi.", false],
    ["harga:Rp500.000", "Scaling Rp350.000–650.000 per sesi.", false],
    ["harga:Rp3 juta", "Veneer Rp2,1–4,2 juta per gigi.", false],
    // "Rp5–13 juta" is never five rupiah.
    ["harga:5", "Behel Rp5–13 juta.", false],
    // "-an" forms are about a value, never the value itself.
    ["harga:Rp2,9 juta", "Behel sekitar Rp2,9 jutaan.", false],
    // Ratings: 4,9 and 4.9 are one rating; ends of a rating range count.
    ["rating:4,9", "Rating 4.9 dari 5 di Google.", true],
    ["rating:4.9", "Rating 4,9 dari 5 di Google.", true],
    ["rating:4,9", "Klinik Gigi Sehat 4.9 (428)", true],
    ["rating:4,9", "## 4,9/5", true],
    ["rating:5", "Rating: 5 dari 5. Ulasan: 19.282.", true],
    ["rating:5", "Rating 4,9–5,0 di Google Maps.", true],
    ["rating:4,8", "Rating 4,9 dari 5 di Google.", false],
    ["rating:4,8", "Sudah 48 ulasan.", false],
    ["rating:4,8", "Untuk usia 4-8 tahun.", false],
    // Hours, phones and years are never prices.
    ["harga:300.000", "Telepon 021.300.000 atau 0811-300-000.", false],
    ["harga:20.000", "Buka sampai 20.00 setiap hari.", false],
    ["harga:Rp2.024", "Berdiri sejak tahun 2024.", false],
  ];

  it.each(cases)("%s in %j: %s", (key, text, counts) => {
    const ask = gpt("P2", 1, text);
    const one = buildFactBook({
      questions,
      chatgpt: [ask],
      google: [],
      own: { brand: "Nirmala Dental", forms: ["\\bnirmala\\b"] },
      competitors: [],
    });
    const index = buildSearchIndex({
      table: one.evidence,
      chatgpt: [ask],
      google: [],
    });
    // The fact and the search read the same numbers.
    expect(lookupFact(one, `chatgpt.${key}`)?.x).toBe(counts ? 1 : 0);
    expect(cari(index, key).found.length).toBe(counts ? 1 : 0);
  });

  const one = (text: string) =>
    buildFactBook({
      questions,
      chatgpt: [gpt("P2", 1, text)],
      google: [],
      own: { brand: "Nirmala Dental", forms: ["\\bnirmala\\b"] },
      competitors: [],
    });

  it("reads a price range once, with both ends in rupiah", () => {
    const row = one(
      "Behel Rp5–13 juta, veneer Rp2,1–4,2 juta, scaling Rp350.000–650.000.",
    ).evidence["C-P2-1"];
    expect(row.numbers.map((m) => [m.kind, m.low, m.high, m.text])).toEqual([
      ["harga", 5_000_000, 13_000_000, "Rp5–13 juta"],
      ["harga", 2_100_000, 4_200_000, "Rp2,1–4,2 juta"],
      ["harga", 350_000, 650_000, "Rp350.000–650.000"],
    ]);
  });

  it("holds a count an ambiguous number could change, and a 'tidak ada' an -an price could break", () => {
    // "350.000" with no price word could be a price.
    const amb = one("Sebanyak 350.000 di sini, entah apa.");
    expect(amb.evidence["C-P2-1"].numbers[0]).toMatchObject({
      kind: "ambigu",
      could: ["harga"],
    });
    expect(
      renderRefs("Tidak ada, {{chatgpt.harga:350000}}.", amb).problems,
    ).toEqual([
      { kind: "uncertain", key: "chatgpt.harga:350000", ids: ["C-P2-1"] },
    ]);
    const an = one("Behel sekitar Rp2,9 jutaan.");
    expect(lookupFact(an, "chatgpt.harga:2900000")).toMatchObject({
      x: 0,
      approx: ["C-P2-1"],
    });
    expect(
      renderRefs(
        "Tidak pernah menyebut Rp2.900.000, {{chatgpt.harga:2900000}}.",
        an,
      ).problems.map((p) => p.kind),
    ).toEqual(["uncertain"]);
    // A value far from the -an form is sure.
    expect(
      renderRefs("Tidak pernah, {{chatgpt.harga:12000000}}.", an).problems,
    ).toEqual([]);
  });

  it("rejects a phrase with no number and fewer than three letters as an error, never as not found", () => {
    const prices = one("Scaling Rp 269.000 per kunjungan.");
    const index = buildSearchIndex({
      table: prices.evidence,
      chatgpt: [],
      google: [],
    });
    for (const phrase of ["", "**", "  ", "Rp", "di"]) {
      expect(() => cari(index, phrase)).toThrow(PhraseError);
      expect(lookupFact(prices, `chatgpt.frasa:${phrase}`)).toBeUndefined();
    }
    expect(
      renderRefs(
        "Tidak ada jawaban, {{chatgpt.frasa:**}}.",
        prices,
      ).problems.map((p) => p.kind),
    ).toContain("unknown");
    // A rating alone is a value to search.
    expect(() => cari(index, "rating:4,8")).not.toThrow();
  });

  it("holds a |x reference whose denominator is zero, like the full form", () => {
    const prices = one("Scaling Rp 269.000 per kunjungan.");
    // No Google answer at all: y is 0 for both forms.
    for (const t of [
      "Google menyebutnya di {{google.harga:269000|x}} ringkasan.",
      "Google menyebutnya di {{google.harga:269000}} ringkasan.",
    ]) {
      const r = renderRefs(t, prices);
      expect(r.problems).toEqual([
        { kind: "zero", key: "google.harga:269000" },
      ]);
      expect(r.text).not.toMatch(/di 0 ringkasan/);
    }
    // Pages have no question code; such a key is unknown, never 0 of 0.
    expect(lookupFact(book, "halaman.P2.harga:269000")).toBeUndefined();
  });
});

describe("Spec 032 PR E1b round 2: three rules (Fable 77)", () => {
  const read = (text: string) =>
    buildEvidenceTable({ chatgpt: [gpt("P2", 1, text)], google: [] })[
      "C-P2-1"
    ].numbers.map((m) => [m.kind, m.low, m.high]);

  // Rule 2: unsure goes to ambigu, never to angka_lain; a price signal in
  // the clause wins over a count word.
  it.each([
    ["Menurut ulasan, scaling di sana cuma 200 ribu.", "harga", 200_000],
    ["Ulasan menyebut 12 juta untuk implan", "ambigu", 12_000_000],
    ["Berdasarkan review, behel di sini 5 juta", "ambigu", 5_000_000],
    ["Biaya 350.000 pasien umum", "ambigu", 350_000],
    ["Harga 350 ribu orang dewasa", "ambigu", 350_000],
    ["Tarif 150.000 kali kunjungan", "ambigu", 150_000],
  ])("%j reads as %s", (text, kind, value) => {
    expect(read(text)).toEqual([[kind, value, value]]);
  });

  it("keeps a count that its count word names directly, with no price signal", () => {
    expect(read("Review pasien: scaling 350.000, tambal 400.000")).toEqual([
      ["ambigu", 350_000, 350_000],
      ["ambigu", 400_000, 400_000],
    ]);
    expect(read("Rating 4,8 (191 ulasan) di Google.")).toEqual([
      ["rating", 4.8, 4.8],
      ["angka_lain", 191, 191],
    ]);
    expect(read("Sudah 23.487+ pasien dan 1.203 ulasan.")).toEqual([
      ["angka_lain", 23_487, 23_487],
      ["angka_lain", 1_203, 1_203],
    ]);
  });

  it("holds 'tidak pernah' for a price hidden in a review sentence", () => {
    const b = buildFactBook({
      questions,
      chatgpt: [gpt("P2", 1, "Ulasan menyebut 12 juta untuk implan")],
      google: [],
      own: { brand: "Nirmala Dental", forms: ["\\bnirmala\\b"] },
      competitors: [],
    });
    expect(
      renderRefs(
        "Tidak pernah disebut, {{chatgpt.harga:12000000}}.",
        b,
      ).problems.map((p) => p.kind),
    ).toEqual(["uncertain"]);
  });

  // Rule 3: "-an" in every spelling is approximate.
  it.each([
    ["Behel sekitar Rp1.9 juta-an.", 1_900_000],
    ["Behel sekitar Rp1,9 jutaan.", 1_900_000],
    ["Scaling Rp300 ribu-an saja.", 300_000],
    ["Behel Rp 2jt-an.", 2_000_000],
    ["Biaya behel 2 juta-an.", 2_000_000],
    ["Scaling Rp350.000-an.", 350_000],
  ])("%j is about %d, never exactly", (text, value) => {
    const b = buildFactBook({
      questions,
      chatgpt: [gpt("P2", 1, text)],
      google: [],
      own: { brand: "Nirmala Dental", forms: ["\\bnirmala\\b"] },
      competitors: [],
    });
    const f = lookupFact(b, `chatgpt.harga:${value}`)!;
    expect(f.x).toBe(0);
    expect(f.approx).toEqual(["C-P2-1"]);
    expect(
      renderRefs(`Tidak pernah, {{chatgpt.harga:${value}}}.`, b).problems.map(
        (p) => p.kind,
      ),
    ).toEqual(["uncertain"]);
  });

  // Rule 2: digits inside a site address are never read.
  it("never reads a number inside a site address, even after Rp", () => {
    const g: Ask<GoogleRaw> = {
      code: "T1",
      repeat: 3,
      result: {
        items: [
          {
            type: "ai_overview",
            markdown: "Lihat klinik di sini.",
            references: [
              {
                url: "https://www.google.com/goto?url=CAESeRp5Ep87xQ",
                title: "Klinik",
              },
            ],
          },
        ],
      },
    };
    const table = buildEvidenceTable({ chatgpt: [], google: [g] });
    const index = buildSearchIndex({ table, chatgpt: [], google: [g] });
    expect(cari(index, "harga:5").found).toEqual([]);
    expect(index.docs[0].numbers).toEqual([]);
  });

  // A typo keeps both readings unsure.
  it("holds both readings of a typo", () => {
    const b = buildFactBook({
      questions,
      chatgpt: [gpt("P2", 1, "Harga implan Rp7.500.00 per gigi.")],
      google: [],
      own: { brand: "Nirmala Dental", forms: ["\\bnirmala\\b"] },
      competitors: [],
    });
    for (const v of [750_000, 7_500_000])
      expect(lookupFact(b, `chatgpt.harga:${v}`)).toMatchObject({
        x: 0,
        uncertain: ["C-P2-1"],
      });
  });
});

describe("Spec 032 PR E1b round 3: Fable 77 round 2 notes", () => {
  const fb = (texts: string[]) =>
    buildFactBook({
      questions,
      chatgpt: texts.map((t, i) => gpt("P2", i + 1, t)),
      google: [],
      own: { brand: "Nirmala Dental", forms: ["\\bnirmala\\b"] },
      competitors: [],
    });

  it("counts a clock time or a year by spelling, never by value (option b); a phone is not searchable", () => {
    const b = fb([
      "Hubungi 0811-1234-567 atau datang pukul 08.00.",
      "WhatsApp 08111234567, buka 08:00–20:00 sejak 2015.",
      "Biaya scaling Rp811.000, buka jam 8.",
    ]);
    // Phone numbers: rejected with their own hint (Fable 77 round 3, option 2).
    for (const phone of ["0811-1234-567", "+62 811 1766 161", "021-7760277"]) {
      expect(lookupFact(b, `chatgpt.frasa:${phone}`)).toBeUndefined();
      expect(renderRefs(`Ada {{chatgpt.frasa:${phone}}}.`, b).problems).toEqual(
        [
          {
            kind: "unknown",
            key: `chatgpt.frasa:${phone}`,
            hint: "pencarian nomor telepon belum tersedia: kutip nomornya dari bukti",
          },
        ],
      );
    }
    // The reader still knows them as phone numbers, never prices.
    expect(
      readNumbers(
        "x",
        "Telp. 021-7760277 atau 021 7777 888, WA +62 811-1766-161 / 6285182016877.",
      ).map((m) => [m.kind, m.why]),
    ).toEqual([
      ["angka_lain", "telepon"],
      ["angka_lain", "telepon"],
      ["angka_lain", "telepon"],
      ["angka_lain", "telepon"],
    ]);
    expect(lookupFact(b, "chatgpt.frasa:buka 08.00")?.ids).toEqual(["C-P2-2"]);
    expect(lookupFact(b, "chatgpt.frasa:08:00")?.ids).toEqual([
      "C-P2-1",
      "C-P2-2",
    ]);
    expect(lookupFact(b, "chatgpt.frasa:sejak 2015")?.ids).toEqual(["C-P2-2"]);
    // A price is never a phrase, whatever the spelling.
    expect(lookupFact(b, "chatgpt.frasa:811.000")).toBeUndefined();
  });

  it("reads a clock shape in a rating clause as a rating or ambigu, never a time (round 3 note)", () => {
    const b = fb([
      "Rating 4.50 di Google.",
      "Rating 4.30/5 dari pasien.",
      "Ratingnya bagus, buka 08.00.",
    ]);
    const read = (id: string) =>
      b.evidence[id].numbers.map((m) => [m.kind, m.low]);
    expect(read("C-P2-1")).toEqual([["rating", 4.5]]);
    expect(read("C-P2-2")).toEqual([["rating", 4.3]]);
    expect(read("C-P2-3")).toEqual([["angka_lain", 8]]);
  });

  it("a clock shape is a sure rating only next to the rating word or '/5', never with a leading zero or after an opening-hours word (Fable, PR #263 round 4)", () => {
    const b = fb([
      "Tutup 02.00 · ★ 4,8 (120 ulasan)",
      "Buka sampai 02.00 · Rating 4,8 (120 ulasan)",
      "Rating bagus, buka sampai 01.00, ulasan positif",
      "Rating bagus, buka sampai 3.00, ulasan positif",
      "Rating Google 4.50 dari 5",
      "Nilainya 4.50 dari 5 menurut pasien.",
      "Rating klinik ini tinggi, sekitar 4.50 di Google.",
      "Rating 4.30/5 dari pasien.",
    ]);
    const read = (id: string) =>
      b.evidence[id].numbers.map((m) => [m.kind, m.low]);
    // Closing times stay times; the rating next to them stays a rating.
    expect(read("C-P2-1")).toEqual([
      ["angka_lain", 2],
      ["rating", 4.8],
      ["angka_lain", 120],
    ]);
    expect(read("C-P2-2")).toEqual([
      ["angka_lain", 2],
      ["rating", 4.8],
      ["angka_lain", 120],
    ]);
    expect(read("C-P2-3")).toEqual([["angka_lain", 1]]);
    expect(read("C-P2-4")).toEqual([["angka_lain", 3]]);
    // The rating word right before, or "dari 5" / "/5" right after.
    expect(read("C-P2-5")).toEqual([["rating", 4.5]]);
    expect(read("C-P2-6")).toEqual([["rating", 4.5]]);
    expect(read("C-P2-8")).toEqual([["rating", 4.3]]);
    // In a rating clause with neither: ambigu, never a sure rating.
    expect(read("C-P2-7")).toEqual([["ambigu", 4.5]]);
    expect(lookupFact(b, "chatgpt.rating:2")?.x).toBe(0);
    expect(lookupFact(b, "chatgpt.rating:1")?.x).toBe(0);
  });

  it("keeps a decimal in a rating clause a rating or ambigu, never a unit (note 1)", () => {
    const b = fb(["Rating turun dari 4,9 ke 4,7 tahun ini."]);
    const kinds = b.evidence["C-P2-1"].numbers.map((m) => [m.kind, m.low]);
    expect(kinds).toEqual([
      ["rating", 4.9],
      ["ambigu", 4.7],
    ]);
    expect(
      renderRefs("Tidak pernah, {{chatgpt.rating:4.7}}.", b).problems.map(
        (p) => p.kind,
      ),
    ).toEqual(["uncertain"]);
  });

  it("never takes a price after Rp for a site address (note 2)", () => {
    const b = fb(["Harga scaling Rp300.000.Id card pasien wajib dibawa."]);
    expect(lookupFact(b, "chatgpt.harga:300000")?.ids).toEqual(["C-P2-1"]);
  });

  it("reads '-an' after a space as approximate (note 4)", () => {
    const b = fb(["Scaling sekitar Rp300.000 an."]);
    expect(lookupFact(b, "chatgpt.harga:300000")).toMatchObject({
      x: 0,
      approx: ["C-P2-1"],
    });
  });

  it("holds a 'tidak ada' for a price written in words, without counting it (note 4)", () => {
    const b = fb([
      "Behel di sana sejuta per rahang.",
      "Scaling dua ratus lima puluh ribu.",
      "Konsultasi setengah juta.",
    ]);
    for (const [value, id] of [
      [1_000_000, "C-P2-1"],
      [250_000, "C-P2-2"],
      [500_000, "C-P2-3"],
    ] as const) {
      const f = lookupFact(b, `chatgpt.harga:${value}`)!;
      expect(f).toMatchObject({ x: 0, uncertain: [], approx: [id] });
      expect(
        renderRefs(`Tidak pernah, {{chatgpt.harga:${value}}}.`, b).problems.map(
          (p) => p.kind,
        ),
      ).toEqual(["uncertain"]);
    }
    // A value no word could be stays sure.
    expect(
      renderRefs("Tidak pernah, {{chatgpt.harga:750000}}.", b).problems,
    ).toEqual([]);
  });
});

describe("Spec 032 PR E1 search over the whole case (Fable, PR #262)", () => {
  const withLinks: Ask<ChatgptRaw>[] = [
    {
      code: "N1",
      repeat: 2,
      result: {
        markdown:
          "Baca ulasan di [Halodoc](https://www.halodoc.com/nirmala) atau nirmaladental.com.",
        items: [
          {
            type: "chat_gpt_local_businesses",
            items: [{ title: "Klinik Gigi Sehat Margonda" }],
          },
        ],
      },
    },
  ];
  const fullProfiles = [
    {
      name: "Nirmala Dental",
      own: true,
      profile: {
        ...profiles[0].profile,
        phone: "+62811-1766-161",
        work_time: {
          work_hours: {
            timetable: {
              monday: [
                {
                  open: { hour: 9, minute: 0 },
                  close: { hour: 20, minute: 0 },
                },
              ],
            },
          },
        },
        attributes: { available_attributes: { amenities: ["has_wheelchair"] } },
      },
    },
  ];
  const sitePages = [
    {
      url: "https://nirmaladental.com/layanan-spesialis/gigi-tiruan-lengkap",
      text: "Gigi tiruan lengkap, atau gigi palsu, untuk pasien lansia.",
    },
    { url: "https://nirmaladental.com/rusak", text: null },
  ];
  const all = [...chatgpt, ...withLinks];
  const table = buildEvidenceTable({
    chatgpt: all,
    google,
    pages,
    profiles: fullProfiles,
  });
  const index = buildSearchIndex({
    table,
    chatgpt: all,
    google,
    profiles: fullProfiles,
    sitePages,
  });
  const ids = (phrase: string) => cari(index, phrase).found.map((f) => f.id);

  it("finds a phrase on a crawled site page that is not a recipe page", () => {
    expect(ids("gigi palsu")).toEqual(["S-1"]);
    expect(cari(index, "gigi palsu").found[0].label).toBe(
      "halaman situs nirmaladental.com/layanan-spesialis/gigi-tiruan-lengkap",
    );
    // Without the crawled pages (recipe pages only) it is not found.
    const recipeOnly = buildSearchIndex({ table, chatgpt: all, google });
    expect(cari(recipeOnly, "gigi palsu").found).toEqual([]);
    // A crawled page with no text could not be searched.
    expect(cari(index, "gigi palsu").unread).toContain("S-2");
  });

  it("finds profile fields beyond the quotable ones: hours, attributes; times by spelling", () => {
    expect(ids("monday")).toEqual(["P-1"]);
    expect(ids("Senin")).toEqual(["H-1", "P-1"]);
    // Times by spelling (option b); a phone is not searchable (option 2).
    expect(() => cari(index, "+62811-1766-161")).toThrow(PhraseError);
    expect(ids("monday 09.00–20.00")).toEqual(["P-1"]);
    expect(ids("Senin 09:00-20:00")).toEqual(["P-1"]);
    // Any other number is never a text search (Fable 77 T1).
    for (const q of ["2100000", "24 jam"])
      expect(() => cari(index, q)).toThrow(PhraseError);
    expect(ids("has_wheelchair")).toEqual(["P-1"]);
    expect(table["P-1"].text).not.toContain("1766");
  });

  it("finds link labels, addresses and map titles inside answers; only a label inside a sentence is quotable text", () => {
    expect(ids("Halodoc")).toEqual(["C-N1-2"]);
    expect(ids("nirmaladental.com")).toEqual(["C-N1-2"]);
    expect(ids("Klinik Gigi Sehat Margonda")).toEqual(["C-N1-2"]);
    // "Baca ulasan di [Halodoc](…)": the label is part of the sentence
    // (counting rule of 7 December 2026); the address and the map card
    // stay out.
    expect(table["C-N1-2"].text).toMatch(/Baca ulasan di\s+Halodoc/);
    expect(table["C-N1-2"].text).not.toMatch(/margonda|nirmaladental/i);
    expect(
      lookupFact({ ...book, evidence: table }, "chatgpt.frasa:Halodoc"),
    ).toMatchObject({ x: 1 });
  });
});
