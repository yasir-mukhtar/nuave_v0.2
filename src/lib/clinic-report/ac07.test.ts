// @vitest-environment node
import { describe, expect, it } from "vitest";

import {
  ac07Measure,
  ac07Sample,
  factsInReport,
  factsInTables,
  rujukanPertama,
  seededPick,
  ukuranPanggilan,
  type RecordRow,
} from "./ac07";
import { faktaReportNeedUsd, faktaStoredOrderNeedUsd } from "./call-table";
import type { FactBook } from "./fact-book";
import type { FaktaSavedReport } from "./fakta-report";

// Spec 032 AC-07 (PR E5c): the sample and the measure on synthetic records.

const ev = (id: string, label: string, text = "teks") => ({
  id,
  kind: "chatgpt" as const,
  label,
  status: "terambil" as const,
  text,
  numbers: [],
});

const book: FactBook = {
  facts: {
    ...Object.fromEntries(
      Array.from({ length: 30 }, (_, i) => [
        `chatgpt.P${i + 1}.sendiri`,
        { x: i % 4, y: 5, ids: [`C-P${i + 1}-1`] },
      ]),
    ),
    // Table-only facts: the overview cells of P1 to P6 and the totals.
    ...Object.fromEntries(
      Array.from({ length: 6 }, (_, i) => [
        `google.P${i + 1}.sendiri`,
        { x: i % 2, y: 3, ids: i % 2 ? [`G-P${i + 1}-1`] : [] },
      ]),
    ),
    // P7: no overview showed ("tidak muncul", not a count).
    "google.P7.sendiri": { x: 0, y: 0, ids: [] },
    "chatgpt.tanpa_nama.sendiri": { x: 9, y: 35, ids: ["C-P2-1"] },
    "google.tanpa_nama.sendiri": { x: 3, y: 18, ids: ["G-P2-1"] },
  },
  evidence: {
    ...Object.fromEntries(
      Array.from({ length: 30 }, (_, i) => [
        `C-P${i + 1}-1`,
        ev(`C-P${i + 1}-1`, `ChatGPT, pertanyaan ${i + 1}`),
      ]),
    ),
    "H-1": ev("H-1", "Halaman situs", "Pasang behel dengan promo cicilan"),
  },
};

const finalText = [
  "# Laporan",
  "",
  "## Jawaban singkat",
  "",
  ...Array.from(
    { length: 30 },
    (_, i) =>
      `ChatGPT menyebut klinik di {{chatgpt.P${i + 1}.sendiri}} jawaban untuk pertanyaan ${i + 1}. Kalimat lain tanpa angka.`,
  ),
  "",
  "### Hasil pertanyaan demi pertanyaan",
  "",
  "[[tabel:pertanyaan]]",
  "",
  "## 6. Saran",
  "",
  "### Hal 1. Tulis harga",
  "",
  "Lagi: {{chatgpt.P1.sendiri}} jawaban (Temuan 2).",
].join("\n");

const kasus = {
  clinic: "Klinik Uji",
  questions: Array.from({ length: 7 }, (_, i) => ({
    code: `P${i + 1}`,
    text: `Pertanyaan ${i + 1}`,
    named: false,
  })),
};

const report = {
  title: "Laporan uji",
  markdown: "(isi)",
  fallback: [],
  overview: null,
  periksa: {
    passed: true,
    problems: [],
    fixes: [],
    notes: [],
    dropped: [],
    undone: [],
    stages: { L1: 0, L3: 0, L5: 0 },
    saran: [
      {
        judul: "Tulis harga",
        temuan: [2],
        rujukan: [{ key: "chatgpt.P1.sendiri", nilai: "0 dari 5", ids: [] }],
        kutipan: [
          {
            id: "H-1",
            sumber: "Halaman situs",
            teks: "Pasang behel dengan promo cicilan",
          },
        ],
        bukti: [{ id: "C-P2-1", sumber: "ChatGPT, pertanyaan 2" }],
        dasarDibuang: [],
      },
    ],
  },
} as unknown as FaktaSavedReport;

describe("clinic:ac07-sample", () => {
  it("lists every fact the final text names once, with the value and sentence the report prints and its evidence", () => {
    const all = factsInReport(finalText, book);
    expect(all).toHaveLength(30);
    expect(all[1]).toMatchObject({
      key: "chatgpt.P2.sendiri",
      nilai: "1 dari 5",
      kalimat:
        "ChatGPT menyebut klinik di 1 dari 5 jawaban untuk pertanyaan 2.",
      bagian: "Jawaban singkat",
      ids: ["C-P2-1"],
      sumber: [{ id: "C-P2-1", sumber: "ChatGPT, pertanyaan 2" }],
      x: 1,
      y: 5,
    });
    // An unknown reference is not a fact of the book.
    expect(factsInReport("{{tidak.ada}} saja.", book)).toEqual([]);
  });

  it("lists the tables' distinct 'x dari y' cells the sentences do not already name, with table, row and column", () => {
    const cells = factsInTables(
      finalText,
      book,
      kasus,
      new Set(factsInReport(finalText, book).map((f) => f.key)),
    );
    // ChatGPT P1–P6 are named in sentences; P7's overview never showed.
    expect(cells.map((c) => c.key)).toEqual([
      ...Array.from({ length: 6 }, (_, i) => `google.P${i + 1}.sendiri`),
      "chatgpt.tanpa_nama.sendiri",
      "google.tanpa_nama.sendiri",
    ]);
    expect(cells[1]).toMatchObject({
      nilai: "1 dari 3",
      ids: ["G-P2-1"],
      diKalimat: false,
      tabel: {
        nama: "pertanyaan",
        baris: "Pertanyaan tanpa nama klinik: Pertanyaan 2",
        kolom: "Ringkasan AI Google",
      },
    });
    // A table the final text does not place has no cells.
    expect(
      factsInTables(finalText.replace("[[tabel:pertanyaan]]", ""), book, kasus),
    ).toEqual([]);
  });

  it("draws 12 from the sentences and the rest from the table cells with one seed: the same seed draws the same facts, another seed others", () => {
    const base = { orderId: "o", report, finalText, book, kasus };
    const a = ac07Sample({ ...base, seed: 7 });
    const b = ac07Sample({ ...base, seed: 7 });
    const c = ac07Sample({ ...base, seed: 8 });
    expect(a.picked).toHaveLength(20);
    expect(new Set(a.picked.map((f) => f.key)).size).toBe(20);
    expect(a.picked.map((f) => f.key)).toEqual(b.picked.map((f) => f.key));
    expect(a.picked.map((f) => f.key)).not.toEqual(c.picked.map((f) => f.key));
    expect(a.picked.filter((f) => f.diKalimat)).toHaveLength(12);
    expect(a.picked.filter((f) => !f.diKalimat)).toHaveLength(8);
    expect(a.total).toBe(30);
    expect(a.totalTabel).toBe(8);
    expect(a.markdown).toContain("Angka awal undian (seed): 7");
    expect(a.markdown).toContain(
      "Populasi: 38 fakta berbeda di laporan = 30 yang disebut kalimat laporan + 8 sel",
    );
    expect(a.markdown).toContain("Diundi: 12 dari kalimat, 8 dari sel tabel.");
    expect(a.markdown).toContain(
      'tabel "Hasil pertanyaan demi pertanyaan", baris "Semua pertanyaan tanpa nama klinik", kolom "ChatGPT"',
    );
    expect(a.markdown).toContain('kalimat (bagian "Jawaban singkat")');
    expect(a.markdown).not.toContain("tabel/buku");
    // The main suggestion's basis.
    expect(a.markdown).toContain("Saran utama: Tulis harga");
    expect(a.markdown).toContain("Temuan 2");
    expect(a.markdown).toContain(
      'H-1 (Halaman situs): "Pasang behel dengan promo cicilan"',
    );
    expect(a.markdown).toContain("`chatgpt.P1.sendiri`: 0 dari 5");
    expect(seededPick([1, 2, 3], 1, 5)).toHaveLength(3);
  });

  it("never pads from the fact book outside the report: a population under 20 is drawn whole and said so", () => {
    const short = finalText
      .split("\n")
      .filter((l) => !/pertanyaan ([6-9]|[1-3]\d)\./.test(l))
      .join("\n");
    const r = ac07Sample({
      orderId: "o",
      seed: 3,
      report,
      finalText: short,
      book,
      kasus,
    });
    expect(r.total).toBe(5);
    // ChatGPT P6 and P7 are no longer in a sentence, so their cells count.
    expect(r.totalTabel).toBe(10);
    expect(r.picked).toHaveLength(15);
    expect(r.picked.filter((f) => f.diKalimat)).toHaveLength(5);
    expect(r.markdown).toContain("**Populasi hanya 15, kurang dari 20.**");
    expect(r.markdown).toContain("# AC-07: 15 fakta acak");
  });

  it("fills from further sentence facts when the tables have too few cells", () => {
    const r = ac07Sample({
      orderId: "o",
      seed: 5,
      report,
      finalText: finalText.replace("[[tabel:pertanyaan]]", ""),
      book,
      kasus,
    });
    expect(r.picked).toHaveLength(20);
    expect(r.picked.every((f) => f.diKalimat)).toBe(true);
    expect(r.markdown).toContain(
      "Diundi: 20 dari kalimat (12 ditambah 8 karena sel tabel kurang), 0 dari sel tabel.",
    );
  });

  it("prints when the seed was recorded and flags a seed recorded after the order", () => {
    const base = { orderId: "o", report, finalText, book, kasus, seed: 7 };
    expect(
      ac07Sample({
        ...base,
        seedTercatat: "2026-12-01T00:00:00.000Z",
        pesananDibuat: "2026-12-02 08:00:00",
      }).markdown,
    ).toContain(
      "Seed dicatat: 2026-12-01T00:00:00.000Z; pesanan dibuat: 2026-12-02 08:00:00; seed dicatat sebelum pesanan dibuat",
    );
    expect(
      ac07Sample({
        ...base,
        seedTercatat: "2026-12-03T00:00:00.000Z",
        pesananDibuat: "2026-12-02 08:00:00",
      }).markdown,
    ).toContain("SEED DICATAT SESUDAH PESANAN DIBUAT");
  });
});

const row = (
  kind: string,
  body: Record<string, unknown>,
  at: string,
  extra: Partial<RecordRow> = {},
): RecordRow => ({
  kind,
  item: `${String(body.langkah ?? "")}#x`,
  body: JSON.stringify(body),
  cost_usd: 0,
  ms: 0,
  created_at: at,
  ...extra,
});

const part = (refs: string[]) =>
  JSON.stringify({
    temuan: [
      {
        nomor: 1,
        judul: "Judul",
        lihat: refs.map((r) => ({ teks: `Disebut di {{${r}}}.`, jenis: "x" })),
        penilaian: [],
        arti: [],
      },
    ],
    saran: [],
  });

const rows: RecordRow[] = [
  row("brands-try", { answer: "{}" }, "2026-12-01T00:00:00Z", {
    item: "1",
    cost_usd: 0.06,
    ms: 40_000,
  }),
  row("name-forms", {}, "2026-12-01T00:01:00Z", { cost_usd: 0.01, ms: 5_000 }),
  row(
    "f-l1-call",
    {
      langkah: "bagian-1",
      percobaan: 1,
      masuk: 70_000,
      keluar: 9_000,
      text: part(["chatgpt.P1.sendiri", "chatgpt.P2.sendiri"]),
      model: "opus",
      tokenMasuk: 23_000,
      tokenKeluar: 12_000,
    },
    "2026-12-01T00:02:00Z",
    { cost_usd: 0.33, ms: 150_000 },
  ),
  row(
    "f-l1-gagal",
    {
      langkah: "bagian-2",
      percobaan: 1,
      masuk: 70_000,
      cut: 1,
      keluar: 30_000,
    },
    "2026-12-01T00:03:00Z",
    { cost_usd: 0.4, ms: 200_000 },
  ),
  row(
    "f-l1-call",
    {
      langkah: "bagian-2a",
      percobaan: 1,
      masuk: 40_000,
      keluar: 5_000,
      text: part(["chatgpt.P3.sendiri", "tidak.ada"]),
    },
    "2026-12-01T00:04:00Z",
    { cost_usd: 0.2, ms: 90_000 },
  ),
  row(
    "f-l1-call",
    {
      langkah: "bagian-2b",
      percobaan: 1,
      masuk: 40_000,
      keluar: 5_000,
      text: part(["chatgpt.P4.sendiri"]),
    },
    "2026-12-01T00:05:00Z",
    { cost_usd: 0.2, ms: 90_000 },
  ),
  row(
    "f-l3-gagal",
    {
      langkah: "naskah",
      percobaan: 1,
      masuk: 14_000,
      waktuHabis: 1,
      taksiran: 1,
    },
    "2026-12-01T00:06:00Z",
    { cost_usd: 0.012, ms: 240_000 },
  ),
  row("report", { title: "x" }, "2026-12-01T00:07:00Z"),
];

describe("clinic:ac07-measure", () => {
  it("prints each call with sizes, tokens, time against 192 seconds, cut or timeout and cost, in order", () => {
    const calls = ukuranPanggilan(rows);
    expect(calls.map((c) => [c.tahap, c.langkah, c.hasil])).toEqual([
      ["data", "analyst brands", "tersimpan"],
      ["R-03", "bentuk nama", "tersimpan"],
      ["L1", "bagian-1", "tersimpan"],
      ["L1", "bagian-2", "terpotong"],
      ["L1", "bagian-2a", "tersimpan"],
      ["L1", "bagian-2b", "tersimpan"],
      ["L3", "naskah", "waktu habis"],
    ]);
    expect(calls[2]).toMatchObject({
      masuk: 70_000,
      keluar: 9_000,
      tokenMasuk: 23_000,
      tokenKeluar: 12_000,
      persenTarget: 78.1,
      lewatTarget: false,
      costUsd: 0.33,
    });
    expect(calls[3]).toMatchObject({ lewatTarget: true, persenTarget: 104.2 });
    expect(calls[6]).toMatchObject({ taksiran: true, lewatTarget: true });
  });

  it("counts known references in each part's first answer, a split part over its two halves", () => {
    expect(rujukanPertama(rows, book)).toEqual([
      { bagian: "bagian-1", total: 2, dikenal: 2 },
      { bagian: "bagian-2 (dua paruh)", total: 3, dikenal: 2 },
    ]);
  });

  it("totals the cost against the gate and the USD 10 limit, and names the calls past 192 seconds", () => {
    const m = ac07Measure({ orderId: "o", rows, book, stored: true });
    expect(m.totalUsd).toBeCloseTo(1.212, 6);
    expect(m.markdown).toContain("Lewat 192 detik: 2 (L1 bagian-2, L3 naskah)");
    expect(m.markdown).toContain(
      `USD ${faktaStoredOrderNeedUsd().toFixed(4)}; biaya tercatat di bawah gerbang`,
    );
    expect(m.markdown).toContain(
      "Batas pesanan AC-07: USD 10; sisa USD 8.7880",
    );
    expect(m.markdown).toContain("| **Semua** | 5 | 4 | 80% |");
    expect(m.markdown).toContain("belum lulus");
    const plain = ac07Measure({ orderId: "o", rows, book: null });
    expect(plain.markdown).toContain(`USD ${faktaReportNeedUsd().toFixed(4)}`);
    expect(plain.markdown).toContain("Buku fakta tidak ada");
    // No ledger in the records (a replay): said so.
    expect(plain.markdown).toContain(
      "provider_spend tidak ada di rekaman ini, jadi tidak dibandingkan",
    );
  });

  it("counts only a step's FIRST try: a part whose first try failed is not counted from its second (Fable, PR #270 2d)", () => {
    const later = [
      ...rows,
      row(
        "f-l1-gagal",
        { langkah: "bagian-3", percobaan: 1, masuk: 70_000, error: "x" },
        "2026-12-01T00:05:10Z",
      ),
      row(
        "f-l1-call",
        {
          langkah: "bagian-3",
          percobaan: 2,
          text: part(["chatgpt.P5.sendiri"]),
        },
        "2026-12-01T00:05:20Z",
      ),
    ];
    expect(rujukanPertama(later, book)).toEqual([
      { bagian: "bagian-1", total: 2, dikenal: 2 },
      { bagian: "bagian-2 (dua paruh)", total: 3, dikenal: 2 },
      {
        bagian: "bagian-3",
        total: 0,
        dikenal: 0,
        tidakDihitung: "bagian-3: percobaan pertama gagal",
      },
    ]);
    const m = ac07Measure({ orderId: "o", rows: later, book });
    expect(m.markdown).toContain("| bagian-3 | - | - | tidak dihitung |");
    expect(m.markdown).toContain("| **Semua** | 5 | 4 | 80% |");
    expect(m.markdown).toContain(
      "belum bisa dinyatakan lulus: 1 langkah tanpa jawaban pertama yang tersimpan",
    );
  });

  it("compares the recorded cost with provider_spend per ledger stage when the export has it", () => {
    const U = 100_000_000;
    const m = ac07Measure({
      orderId: "o",
      rows,
      book,
      spend: [
        {
          kind: "order_call",
          status: "settled",
          provider: "anthropic",
          stage: "report",
          reserved_units: 2 * U,
          held_units: 1.13 * U,
        },
        {
          kind: "order_call",
          status: "reserved",
          provider: "openrouter",
          stage: "report",
          reserved_units: 0.012 * U,
          held_units: 0.012 * U,
        },
        {
          kind: "order_call",
          status: "settled",
          provider: "openai",
          stage: "observation",
          reserved_units: U,
          held_units: 0.5 * U,
        },
        {
          kind: "order_hold",
          status: "reserved",
          provider: "nuave",
          stage: "order_hold",
          reserved_units: 10 * U,
          held_units: 10 * U,
        },
      ],
    });
    // Recorded: L1 0.33 + 0.4 + 0.2 + 0.2, L3 0.012 = 1.142; data 0.07.
    expect(m.markdown).toContain(
      "| report (L1, L3, L5) | 1.1420 | 1.1300 | 0.0120 | -0.0120 |",
    );
    expect(m.markdown).toContain(
      "| observation (analis merek, bentuk nama, dan penyedia data) | 0.0700 | 0.5000 | 0.0000 | 0.4300 |",
    );
  });
});
