// @vitest-environment node
import { describe, expect, it } from "vitest";

import {
  ac07Measure,
  ac07Sample,
  factsInReport,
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
  facts: Object.fromEntries(
    Array.from({ length: 30 }, (_, i) => [
      `chatgpt.P${i + 1}.sendiri`,
      { x: i % 4, y: 5, ids: [`C-P${i + 1}-1`] },
    ]),
  ),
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
  "## 6. Saran",
  "",
  "### Hal 1. Tulis harga",
  "",
  "Lagi: {{chatgpt.P1.sendiri}} jawaban (Temuan 2).",
].join("\n");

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

  it("draws 20 distinct facts with the seed: the same seed draws the same facts, another seed others", () => {
    const a = ac07Sample({ orderId: "o", seed: 7, report, finalText, book });
    const b = ac07Sample({ orderId: "o", seed: 7, report, finalText, book });
    const c = ac07Sample({ orderId: "o", seed: 8, report, finalText, book });
    expect(a.picked).toHaveLength(20);
    expect(new Set(a.picked.map((f) => f.key)).size).toBe(20);
    expect(a.picked.map((f) => f.key)).toEqual(b.picked.map((f) => f.key));
    expect(a.picked.map((f) => f.key)).not.toEqual(c.picked.map((f) => f.key));
    expect(a.markdown).toContain("Angka awal undian (seed): 7");
    expect(a.markdown).toContain(
      "Fakta berbeda yang disebut kalimat laporan: 30; diundi dari situ 20",
    );
    expect(a.picked.every((f) => f.diKalimat)).toBe(true);
    // The main suggestion's basis.
    expect(a.markdown).toContain("Saran utama: Tulis harga");
    expect(a.markdown).toContain("Temuan 2");
    expect(a.markdown).toContain(
      'H-1 (Halaman situs): "Pasang behel dengan promo cicilan"',
    );
    expect(a.markdown).toContain("`chatgpt.P1.sendiri`: 0 dari 5");
    expect(seededPick([1, 2, 3], 1, 5)).toHaveLength(3);
  });

  it("tops up from the other stored facts of the book when the report's sentences name fewer than 20, and marks them", () => {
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
    });
    expect(r.total).toBe(5);
    expect(r.picked).toHaveLength(20);
    expect(new Set(r.picked.map((f) => f.key)).size).toBe(20);
    expect(r.picked.filter((f) => f.diKalimat)).toHaveLength(5);
    expect(r.picked.filter((f) => !f.diKalimat)).toHaveLength(15);
    expect(r.markdown).toContain(
      '15 sisanya diundi dari fakta lain di buku fakta (ditandai "tabel/buku")',
    );
    expect(r.markdown).toContain(
      "tabel/buku: tidak disebut di kalimat laporan",
    );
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
  });
});
