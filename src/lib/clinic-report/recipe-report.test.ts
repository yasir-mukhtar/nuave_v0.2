import { describe, expect, it } from "vitest";

import {
  appendixB,
  applyPairs,
  citedIds,
  codeCheck,
  mergeFlags,
  goldForWriter,
  missingSections,
  packHead,
  readPairs,
  recipeReportStep,
  sheetCodeCheck,
  overviewMock,
  OVERVIEW_MARKER,
  placeOverview,
  readFlags,
  sheetForWriter,
  withAppendix,
} from "./recipe-report";

describe("citedIds", () => {
  it("expands ranges and keeps first-use order", () => {
    expect(
      citedIds("[C-H1-1 sampai C-H1-3, G-N4-2] lalu [H-12] dan C-H1-2"),
    ).toEqual(["C-H1-1", "C-H1-2", "C-H1-3", "G-N4-2", "H-12"]);
  });
});

describe("sheetForWriter", () => {
  it("drops evidence numbers and code counts", () => {
    expect(
      sheetForWriter(
        "Orange disebut [C-H1-1, C-H1-2]. Total [hitungan: 18 × 5].",
      ),
    ).toBe("Orange disebut. Total.");
  });
});

describe("applyPairs", () => {
  it("applies a pair only when its old text appears exactly once", () => {
    const r = applyPairs("a b a c", [
      { lama: "b", baru: "B" },
      { lama: "a", baru: "A" },
      { lama: "z", baru: "Z" },
    ]);
    expect(r.text).toBe("a B a c");
    expect(r.missed).toEqual(["a", "z"]);
  });
  it("keeps dollar signs in the new text literally", () => {
    expect(applyPairs("x", [{ lama: "x", baru: "$& y" }]).text).toBe("$& y");
  });
});

describe("readFlags and mergeFlags", () => {
  it("reads a flag list and counts an unreadable run as a flag", () => {
    const one = readFlags(
      'ok {"masalah":[{"kutipan":"abc","jenis":1,"alasan":"x"}]}',
    );
    expect(one).toHaveLength(1);
    const merged = mergeFlags([one, one, null]);
    expect(merged.map((f) => f.jenis)).toEqual([1, "tidak terbaca"]);
    expect(mergeFlags([[], []])).toEqual([]);
  });
});

describe("codeCheck", () => {
  const sheet =
    'Orange disebut di 5 dari 5 jawaban. ChatGPT menulis "Harga scaling yang dipublikasikan."';
  it("passes text whose numbers and quotes are in the sheet", () => {
    expect(
      codeCheck(
        sheet,
        'Orange disebut di 5 dari 5 jawaban: "Harga scaling yang dipublikasikan".',
      ),
    ).toEqual([]);
  });
  it("flags a new number, a changed quote and a banned word", () => {
    const flags = codeCheck(
      sheet,
      'Orange disebut di 4 dari 5 jawaban. "Harga scaling yang diumumkan". Soal mutu.',
    );
    expect(flags.map((f) => f.jenis)).toEqual([
      "angka",
      "kutipan",
      "kata terlarang",
    ]);
  });
});

describe("overview mock-up", () => {
  const full = {
    "G-L2-2":
      "Beberapa klinik antara lain **Nirmala Dental Clinic**.\n\nHorizon 5.0 (1.5K) Telepon Rute\n\n- Alamat: Margonda",
  };
  const questions = [
    { code: "L2", text: "operasi gigi bungsu di depok", named: false },
  ];
  it("takes the evidence number the sheet chose and drops map-card text", () => {
    const m = overviewMock(
      "## 3. Ringkasan AI Google dan gambar tiruannya\n\nBukti: G-L2-2",
      full,
      questions,
      "nirmala",
    );
    expect(m).toEqual({
      query: "operasi gigi bungsu di depok",
      paragraphs: [
        "Beberapa klinik antara lain **Nirmala Dental Clinic**.",
        "- Alamat: Margonda",
      ],
      highlight: "nirmala",
    });
  });
  it("places the marker after the paragraph that explains the AI Overview", () => {
    expect(
      placeOverview("# J\n\nRingkasan AI Google adalah kotak.\n\nLanjut."),
    ).toBe(
      `# J\n\nRingkasan AI Google adalah kotak.\n\n${OVERVIEW_MARKER}\n\nLanjut.`,
    );
  });
});

describe("appendix B", () => {
  const questions = [{ code: "H1", text: "biaya scaling", named: false }];
  const chatgpt = [
    {
      code: "H1",
      repeat: 1,
      result: { markdown: "## Judul\nJawaban [x](http://x)" },
    },
  ];
  const google = [{ code: "H1", repeat: 1, result: { items: [] } }];
  const b = appendixB(
    questions,
    chatgpt as never,
    google as never,
    "2 Desember 2026",
  );
  it("lists every question and answer per service and round", () => {
    expect(b).toContain("#### ChatGPT, putaran 1");
    expect(b).toContain("**Judul**\nJawaban x");
    expect(b).toContain(
      "Ringkasan AI Google tidak muncul untuk pencarian ini.",
    );
  });
  it("replaces the writer's Lampiran B with the code one", () => {
    const r = withAppendix(
      "## 7. Lain\n\nTeks.\n\n## 9. Lampiran B. Pertanyaan\n\nPengantar penulis.",
      b,
    );
    expect(r).not.toContain("Pengantar penulis");
    expect(r).toContain("## Lampiran B. Pertanyaan dan jawaban lengkap");
  });
});

describe("sheetCodeCheck", () => {
  const pack = {
    markdown:
      "## Jawaban\n- **C-H1-1** Orange disebut.\n### H-1 https://a.test\n\nHarga scaling Rp350.000",
    full: {
      "C-H1-1":
        "Klinik **Orange Dental** menawarkan *scaling* mulai Rp350.000 di Depok.",
      "H-1": "Harga scaling Rp350.000",
    },
  };

  it("passes quotes and numbers found in the evidence, whatever the formatting", () => {
    expect(
      sheetCodeCheck(
        'ChatGPT menulis "Orange Dental menawarkan scaling mulai Rp350.000" [C-H1-1].\nSaran judul: "Scaling Depok murah dan cepat sekali" tanpa bukti.',
        pack,
      ),
    ).toEqual([]);
  });

  it("flags a made-up quote, a number not in the evidence and an unknown evidence number", () => {
    const flags = sheetCodeCheck(
      'ChatGPT menulis "Orange klinik terbaik di seluruh Depok" [C-H1-1]. Harga Rp299.000 [H-1]. Lihat [C-H9-4].',
      pack,
    );
    expect(flags.map((f) => f.jenis)).toEqual([
      "kutipan",
      "angka",
      "nomor bukti",
    ]);
  });

  it("pairs quotes in order and treats [...] as a gap", () => {
    expect(
      sheetCodeCheck(
        'AI menyebut "Orange" sebagai klinik terbaik untuk "scaling" [C-H1-1]. Lalu "Orange Dental menawarkan [...] mulai Rp350.000" [C-H1-1].',
        pack,
      ),
    ).toEqual([]);
  });
});

describe("readPairs and missingSections", () => {
  it("reads pairs, and returns null for an answer without them", () => {
    expect(readPairs('ok {"ganti":[{"lama":"a","baru":"b"}]}')).toEqual([
      { lama: "a", baru: "b" },
    ]);
    expect(readPairs("bukan JSON")).toBeNull();
    expect(readPairs('{"abaikan":[]}')).toBeNull();
  });

  it("names every required section a text misses", () => {
    expect(missingSections("## Penutup").map((f) => f.alasan)).toHaveLength(6);
    expect(
      missingSections(
        "# Judul\n\n### Klinik yang kami periksa\n\n| a | b |\n\n## Bagaimana meningkatkan posisi\n\n## Lampiran A. Cara\n\n## Lampiran B. Data",
      ),
    ).toEqual([]);
  });
});

describe("recipeReportStep", () => {
  it("makes no paid call on an evidence record that was too big to save", async () => {
    let calls = 0;
    const db = {
      prepare: () => ({
        bind: (_order: string, kind: string) => ({
          first: async () =>
            kind === "recipe-evidence"
              ? { body: JSON.stringify({ cut: true, start: "{" }) }
              : null,
          run: async () => ({}),
          all: async () => ({ results: [] }),
        }),
      }),
    };
    const count = async () => {
      calls++;
      return { text: "", costUsd: 0, cut: false };
    };
    const r = await recipeReportStep(
      {
        db: db as never,
        now: () => new Date(),
        providers: { analyst: count, chat: count } as never,
      },
      "o1",
      {} as never,
    );
    expect(r).toEqual({ kind: "failed", code: "clinic_data_missing" });
    expect(calls).toBe(0);
  });
});

describe("packHead", () => {
  it("keeps the pack up to the per-question evidence", () => {
    expect(
      packHead(
        "# Paket\n## Hitungan\nT1 1 dari 5\n## Bukti per pertanyaan\npanjang",
      ),
    ).toBe("# Paket\n## Hitungan\nT1 1 dari 5\n");
  });
});

describe("the final-check false holds found by the risk map (F1–F3)", () => {
  it("accepts numbered appendix headings", () => {
    expect(
      missingSections(
        "# Judul\n\n### Klinik yang kami periksa\n\n| a | b |\n\n## 6. Bagaimana meningkatkan posisi\n\n## 8. Lampiran A. Cara\n\n## 9. Lampiran B. Data",
      ),
    ).toEqual([]);
  });

  it("pairs report quotes in order", () => {
    expect(
      codeCheck(
        'Harga "Rp700.000" untuk scaling.',
        'ChatGPT menulis "Rp700.000" untuk scaling dan "termahal" di daftar.',
      ).filter((f) => f.jenis === "kutipan"),
    ).toEqual([]);
  });

  it("gives the writer a gold example without forbidden phrases", () => {
    const out = goldForWriter(
      "| T1 | 0 dari 3 | 0 dari 3 / 0 |\nmutu layanan, pada hari yang sama, seberapa banyak yang ada di tangan Anda sendiri",
    );
    expect(
      codeCheck("0 dari 3", out).filter((f) => f.jenis === "kata terlarang"),
    ).toEqual([]);
    expect(out).toContain("| 0 dari 3 |");
  });
});
