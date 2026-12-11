import { describe, expect, it } from "vitest";

import {
  buildMeasuredRecipeEvidence,
  buildRecipeEvidence,
  chooseCompetitorPages,
  chooseOwnPages,
  cleanText,
  FULL_CHARS,
  pageFailed,
  sharedPrices,
  type EvidenceInput,
} from "./recipe-evidence";

const ask = (
  code: string,
  repeat: number,
  markdown: string,
  urls: string[] = [],
  cards: string[] = [],
) => ({
  code,
  repeat,
  result: {
    markdown,
    sources: urls.map((url) => ({ url })),
    items: cards.length
      ? [
          {
            type: "chat_gpt_local_businesses",
            items: cards.map((title) => ({ title })),
          },
        ]
      : [],
  },
});

describe("cleanText", () => {
  it("drops images, footnotes and link targets, and keeps adjacent link names apart", () => {
    expect(
      cleanText(
        "![x](a.png)Lihat [A](http://a)[B](http://b) \\. [[1]](http://c)",
      ),
    ).toBe("Lihat A · B . ");
  });
});

describe("page choice (Spec 031 D3)", () => {
  const chatgpt = [
    ask("H1", 1, "", [
      "https://www.odac.com/depok?utm=x",
      "https://own.com/depok",
      "https://caribisnis.id/x",
    ]),
    ask("H1", 2, "", ["https://odac.com/depok", "https://b.com/p"]),
    ask("P1", 1, "", ["https://b.com/p", "https://c.com/q"]),
    ask("N1", 1, "", ["https://caribisnis.id/own", "https://own.com/"]),
  ];
  it("ranks competitor pages by questions, then answers, skipping directories and the clinic", () => {
    expect(chooseCompetitorPages(chatgpt as never, "own.com")).toEqual([
      "https://b.com/p",
      "https://odac.com/depok",
      "https://c.com/q",
    ]);
  });
  it("takes the clinic's cited pages, its priced pages and third-party pages for named questions", () => {
    const pages = chooseOwnPages(
      chatgpt as never,
      "own.com",
      [
        {
          url: "https://own.com/harga",
          text: "Depok Rp 249.000 dan Rp 375.000",
        },
        { url: "https://own.com/lain", text: "Rp 1.000" },
      ],
      "Depok",
    );
    expect(pages).toEqual([
      "https://own.com",
      "https://own.com/depok",
      "https://own.com/harga",
      "https://caribisnis.id/own",
    ]);
  });
});

describe("pageFailed", () => {
  it("treats short and not-found pages as failed", () => {
    expect(pageFailed(null)).toBe(true);
    expect(pageFailed("Page not found " + "x".repeat(500))).toBe(true);
    expect(pageFailed("Klinik gigi " + "x".repeat(500))).toBe(false);
  });
});

describe("sharedPrices (M3 second reader)", () => {
  it("lists a price an answer names that a read page also names, whatever the spacing", () => {
    const found = sharedPrices(
      [
        { id: "G-H3-2", text: "Estimasi **Rp12.000.000**." },
        { id: "C-H1-1", text: "Rp 99.000" },
      ],
      [{ id: "H-2", text: "Biaya mulai dari Rp 12.000.000" }],
    );
    expect(found).toEqual([
      { price: "Rp12.000.000", answers: ["G-H3-2"], pages: ["H-2"] },
    ]);
  });
});

describe("buildRecipeEvidence", () => {
  const base: EvidenceInput = {
    clinicName: "Klinik Contoh",
    area: "Depok",
    website: "https://own.com/",
    askedOn: "2026-12-02",
    readOn: "2026-12-04",
    ownPattern: "klinik\\s*contoh",
    brands: [
      { brand: "Klinik Contoh", pattern: "klinik\\s*contoh" },
      { brand: "Lain", pattern: "\\blain\\b" },
    ],
    questions: [
      { code: "H1", text: "biaya scaling di Depok", named: false },
      { code: "N1", text: "Klinik Contoh bagus nggak", named: true },
    ],
    chatgpt: [
      ask(
        "H1",
        1,
        "Klinik Contoh Rp 249.000",
        ["https://own.com/depok"],
        ["Klinik Contoh Sawangan"],
      ),
      ask("H1", 2, "Klinik Lain saja", ["https://lain.com/"]),
      ask("N1", 1, "Klinik Contoh punya rating 4,9 dari 537 ulasan", []),
    ] as never,
    google: [
      {
        code: "H1",
        repeat: 1,
        result: {
          items: [{ type: "ai_overview", markdown: "Klinik Contoh Rp249.000" }],
        },
      },
      { code: "H1", repeat: 2, result: { items: [] } },
    ] as never,
    parsed: {
      "chatgpt-H1-1": [
        {
          nama: "Klinik Contoh",
          urutan: 1,
          peran: "rekomendasi_utama",
          kutipan: "Klinik Contoh Rp 249.000",
          kutipan_cocok: true,
        },
      ],
    },
    pages: [
      {
        url: "https://own.com/depok",
        markdown: "Scaling Rp 249.000 harga pasti. " + "x".repeat(500),
      },
      { url: "https://gone.com", markdown: "404" },
    ],
    profiles: [{ name: "Klinik Contoh", own: true, profile: null }],
    siteMap: ["https://own.com/", "https://own.com/depok"],
    intake: "Layanan: Scaling",
  };
  const pack = buildRecipeEvidence(base);

  it("counts text, cards, AI Overviews and maps per question", () => {
    expect(pack.markdown).toContain(
      "| H1 | biaya scaling di Depok | 1 dari 2 | 1 dari 2 | 1 dari 1 | 0 dari 0 |",
    );
    expect(pack.markdown).toContain(
      "disebut di teks 1 dari 2 jawaban ChatGPT; 1 dari 1 pertanyaan",
    );
  });
  it("numbers every answer and page, and marks a page that failed", () => {
    expect(Object.keys(pack.full).sort()).toEqual([
      "C-H1-1",
      "C-H1-2",
      "C-N1-1",
      "G-H1-1",
      "H-1",
      "H-2",
    ]);
    expect(pack.markdown).toContain("### H-2 https://gone.com\n\nGagal dibuka");
  });
  // Astra on #287, point 2: `full` keeps 12,000 characters of each text.
  // Whoever reads it must be able to tell a cut text from a whole one.
  it("keeps each text's length before the cut; E5's saved pack keeps its shape", () => {
    const long = {
      ...base,
      chatgpt: [
        ask("H1", 1, "Klinik Contoh. ".repeat(1_000)),
        ...base.chatgpt.slice(1),
      ] as never,
      pages: [{ url: "https://own.com/depok", markdown: "y".repeat(13_000) }],
    };
    const measured = buildMeasuredRecipeEvidence(long);
    expect(FULL_CHARS).toBe(12_000);
    expect(measured.full["C-H1-1"]).toHaveLength(FULL_CHARS);
    expect(measured.fullLength["C-H1-1"]).toBe(15_000);
    expect(measured.full["H-1"]).toHaveLength(FULL_CHARS);
    expect(measured.fullLength["H-1"]).toBe(13_000);
    expect(measured.fullLength["G-H1-1"]).toBe(23);
    expect(Object.keys(measured.fullLength).sort()).toEqual(
      Object.keys(measured.full).sort(),
    );
    const e5 = buildRecipeEvidence(long);
    expect(Object.keys(e5)).toEqual(["markdown", "full"]);
    expect(e5).toEqual({ markdown: measured.markdown, full: measured.full });
  });
  it("lists prices shared by answers and read pages", () => {
    expect(pack.markdown).toContain(
      "- Rp249.000: jawaban C-H1-1, G-H1-1; halaman H-1",
    );
  });
  it("says the own profile exists when AI quotes its rating but it could not be fetched", () => {
    expect(pack.markdown).toContain("Profil Google klinik ini ada");
    const none = buildRecipeEvidence({
      ...base,
      chatgpt: base.chatgpt.slice(0, 2),
    });
    expect(none.markdown).toContain(
      "Profil Google cabang klinik ini tidak ditemukan",
    );
    const found = buildRecipeEvidence({
      ...base,
      profiles: [
        {
          name: "Klinik Contoh",
          own: true,
          profile: { rating: { value: 4.8, votes_count: 191 } },
        },
      ],
    });
    expect(found.markdown).not.toContain("tidak ditemukan.");
    expect(found.markdown).toContain(
      "- Klinik Contoh: rating 4.8 dari 191 ulasan",
    );
  });
});
