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

describe("Spec 032 PR E1 phrase facts and search", () => {
  it("counts the answers that hold an exact phrase; failed answers are out of y", () => {
    expect(lookupFact(book, "chatgpt.frasa:Rp269.000")).toEqual({
      x: 2,
      y: 4,
      ids: ["C-P2-1", "C-P2-3"],
    });
    expect(lookupFact(book, "chatgpt.P2.frasa:Rp269.000")).toMatchObject({
      x: 2,
      y: 3,
    });
    // Google: only the AI Overview that showed is in y.
    expect(lookupFact(book, "google.frasa:Rp269.000")).toMatchObject({
      x: 0,
      y: 1,
    });
    expect(lookupFact(book, "frasa:Rp269.000")).toMatchObject({ x: 2, y: 5 });
    expect(lookupFact(book, "halaman.frasa:Rp269.000")).toEqual({
      x: 1,
      y: 2,
      ids: ["H-2"],
    });
    // Too short to prove anything.
    expect(lookupFact(book, "chatgpt.frasa:Rp")).toBeUndefined();
  });

  it("renders a phrase reference, and holds a phrase count typed by hand (AC-02)", () => {
    const ok = renderRefs(
      "Harga Rp269.000 muncul di {{chatgpt.frasa:Rp269.000|x}} jawaban ChatGPT.",
      book,
    );
    expect(ok.problems).toEqual([]);
    expect(ok.text).toContain("muncul di 2 jawaban ChatGPT");
    expect(kinds("Hanya satu jawaban memakai Rp269.000.")).toEqual(["typed"]);
  });

  it("finds a phrase anywhere in the case and names what could not be searched", () => {
    const index = buildSearchIndex({
      table: book.evidence,
      chatgpt,
      google,
      profiles,
    });
    const found = cari(index, "scaling gigi mulai rp269.000");
    expect(found.found.map((f) => f.id)).toEqual(["H-2"]);
    expect(found.found[0].label).toBe(
      "halaman situs nirmaladental.com/layanan-umum/scaling",
    );
    expect(found.found[0].around).toContain("rp269.000");
    // A price written as words of value is the same price.
    expect(cari(index, "Rp269 ribu").found.map((f) => f.id)).toContain("H-2");
    expect(found.unread.sort()).toEqual(
      ["C-P2-4", "G-P2-2", "H-3", "P-2"].sort(),
    );
    expect(cari(index, "Rp12.000.000").found).toEqual([]);
  });

  it("keeps Google's first-named as not counted, and says so in the dictionary", () => {
    expect(
      lookupFact(book, "google.N1.pertama:FDC Dental Clinic"),
    ).toBeUndefined();
    expect(kinds("{{google.N1.pertama:FDC Dental Clinic}}")).toEqual([
      "unknown",
    ]);
    expect(compactFacts(book).rule).toContain(
      '"Disebut pertama" di Google belum dihitung.',
    );
  });
});

describe("Spec 032 PR E1 phrase matcher: numbers by value, words whole (Fable, PR #262 rounds 1 and 2)", () => {
  // [phrase, text, matches]: every example from both review rounds, in
  // both directions.
  const cases: Array<[string, string, boolean]> = [
    // A larger number is not the number.
    ["Rp269.000", "Veneer di sana Rp269.000.000 per rahang.", false],
    ["269.000", "Veneer di sana Rp269.000.000 per rahang.", false],
    ["Rp269.000.000", "Veneer di sana Rp269.000.000 per rahang.", true],
    ["250.000", "Behel keramik Rp1.250.000 per bulan.", false],
    ["Rp1.250.000", "Behel keramik Rp1.250.000 per bulan.", true],
    // The same value, spelled otherwise.
    ["Rp269.000", "Scaling Rp 269.000 per kunjungan.", true],
    ["Rp269.000", "Scaling Rp. 269.000 per kunjungan.", true],
    ["Rp269.000", "Scaling Rp269.000,00 per kunjungan.", true],
    ["Rp269.000", "Scaling Rp269.000,- per kunjungan.", true],
    ["Rp269.000", "Scaling Rp269 ribu per kunjungan.", true],
    ["Rp269.000", "Scaling Rp269rb per kunjungan.", true],
    ["Rp269.000", "Scaling Rp269,000 per kunjungan.", true],
    ["Rp269.000", "Scaling Rp269000 per kunjungan.", true],
    ["269rb", "Scaling Rp269.000 per kunjungan.", true],
    ["Rp12 juta", "Implan sekitar Rp12.000.000 per gigi.", true],
    ["Rp1,5 juta", "Behel mulai Rp1.500.000.", true],
    // Rp: optional in the phrase, required when the phrase has it.
    ["300.000", "Tarif Rp300.000 untuk scaling.", true],
    ["300.000", "Tarif 300.000 untuk scaling.", true],
    ["Rp300.000", "Sekitar 300.000 orang per tahun.", false],
    // Ranges give two numbers.
    ["Rp300.000", "Kisaran Rp200.000–Rp300.000 per sesi.", true],
    ["200.000", "Kisaran Rp200.000-Rp300.000 per sesi.", true],
    ["Rp250.000", "Kisaran Rp200.000–Rp300.000 per sesi.", false],
    // Decimals and ratings.
    ["4,8", "Rating 4,8 dari 5 di Google.", true],
    ["4,8", "Rating 4,9 dari 5 di Google.", false],
    ["4,8", "Sudah 48 ulasan.", false],
    // Words stand whole.
    ["IDI", "Dokternya lulusan pendidikan spesialis.", false],
    ["IDI", "Dokter anggota IDI, praktik sejak 2004.", true],
    ["gigi palsu", "Kami membuat **gigi palsu** lepasan.", true],
    ["gigi palsu", "Kami membuat gigi palsunya sendiri.", false],
  ];

  it.each(cases)("%s in %j: %s", (phrase, text, matches) => {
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
    // frasa and cari give the same answer: one matcher.
    expect(lookupFact(one, `chatgpt.frasa:${phrase}`)?.x).toBe(matches ? 1 : 0);
    expect(cari(index, phrase).found.length).toBe(matches ? 1 : 0);
  });

  const prices = buildFactBook({
    questions,
    chatgpt: [gpt("P2", 1, "Scaling Rp 269.000 per kunjungan.")],
    google: [],
    own: { brand: "Nirmala Dental", forms: ["\\bnirmala\\b"] },
    competitors: [],
  });

  it("rejects a phrase with no number and fewer than three letters as an error, never as not found", () => {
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
    // A number alone is a phrase, however short.
    expect(() => cari(index, "4,8")).not.toThrow();
  });

  it("holds a |x reference whose denominator is zero, like the full form", () => {
    // No Google answer at all: y is 0 for both forms.
    for (const t of [
      "Google menyebutnya di {{google.frasa:Rp269.000|x}} ringkasan.",
      "Google menyebutnya di {{google.frasa:Rp269.000}} ringkasan.",
    ]) {
      const r = renderRefs(t, prices);
      expect(r.problems).toEqual([
        { kind: "zero", key: "google.frasa:Rp269.000" },
      ]);
      expect(r.text).not.toMatch(/di 0 ringkasan/);
    }
    // Pages have no question code; such a key is unknown, never 0 of 0.
    expect(lookupFact(book, "halaman.P2.frasa:Rp269.000")).toBeUndefined();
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

  it("finds profile fields beyond the quotable ones: phone, hours, attributes", () => {
    expect(ids("+62811-1766-161")).toEqual(["P-1"]);
    expect(ids("monday 09.00–20.00")).toEqual(["P-1"]);
    expect(ids("Senin 09.00–20.00")).toEqual(["P-1"]);
    expect(ids("Senin")).toEqual(["H-1", "P-1"]);
    expect(ids("has_wheelchair")).toEqual(["P-1"]);
    expect(table["P-1"].text).not.toContain("1766");
  });

  it("finds link labels, addresses and map titles inside answers, which stay out of the quotable text", () => {
    expect(ids("Halodoc")).toEqual(["C-N1-2"]);
    expect(ids("nirmaladental.com")).toEqual(["C-N1-2"]);
    expect(ids("Klinik Gigi Sehat Margonda")).toEqual(["C-N1-2"]);
    expect(table["C-N1-2"].text).not.toMatch(/halodoc|margonda/i);
    expect(
      lookupFact({ ...book, evidence: table }, "chatgpt.frasa:Halodoc"),
    ).toMatchObject({ x: 0 });
  });
});
