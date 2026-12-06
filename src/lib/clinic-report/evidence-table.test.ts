import { describe, expect, it } from "vitest";

import type { Ask, ChatgptRaw, GoogleRaw, ReportQuestion } from "./count";
import { cari, buildEvidenceTable } from "./evidence-table";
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
    expect(buildEvidenceTable({ chatgpt, google, pages, profiles })).toEqual(
      book.evidence,
    );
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
    expect(r.text).toContain("(ChatGPT, pertanyaan N1)");
    expect(r.text).toContain("(Ringkasan AI Google, pertanyaan N1)");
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
    const found = cari(book.evidence, "scaling gigi mulai rp269.000");
    expect(found.found.map((f) => f.id)).toEqual(["H-2"]);
    expect(found.found[0].label).toBe(
      "halaman situs nirmaladental.com/layanan-umum/scaling",
    );
    expect(found.found[0].around).toContain("rp269.000");
    expect(found.unread.sort()).toEqual(
      ["C-P2-4", "G-P2-2", "H-3", "P-2"].sort(),
    );
    expect(cari(book.evidence, "Rp12.000.000").found).toEqual([]);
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
