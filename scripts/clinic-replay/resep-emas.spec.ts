// @vitest-environment node
/**
 * The gold recipe runner (`resep-emas.ts`).
 *
 * - `npm run clinic:resep-emas -- <order id> [--bayar --batas-usd <n>]`
 *   (`resep-emas-cli.mjs`) runs the first block. Dry by default.
 * - The brake, the retry rule and the source notes, with fake models on a
 *   small made-up export (nothing is sent anywhere).
 * - The dry run on the AC-07 export (order 70bd8f53…, never in Git);
 *   skipped when the export is absent.
 *
 *   npx vitest run --config vitest.live-provider.config.ts scripts/clinic-replay/resep-emas.spec.ts
 */
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

import {
  EmptyCutAnswerError,
  liveClinicProviders,
} from "../../src/lib/clinic-report/providers";
import { RECIPE_WRITER_MODEL } from "../../src/lib/clinic-report/providers";
import { RULES_TEXT } from "../../src/lib/clinic-report/recipe-report";
import { JENIS_BOLEH, muatKasus } from "./kasus-ekspor";
import { belanjaSebelumnya } from "./lanjut-lokal";
import { FIXTURES } from "./load";
import {
  bahanPenyelidik,
  dasarPenulis,
  EMAS_MENANG,
  jalankanResep,
  lembarUntukPenulis,
  MAX_USD,
  pisahCatatan,
  rakitLaporan,
  ringkasanResep,
  SISTEM_PENYELIDIK,
  TANDA_CATATAN,
  tabelFakta,
  tulisKeluaranResep,
  type Jawaban,
  type ModelResep,
  type Panggilan,
} from "./resep-emas";

const orderId = process.env.CLINIC_RESEP_ORDER ?? "";

describe.runIf(!!process.env.CLINIC_RESEP)("npm run clinic:resep-emas", () => {
  it("runs the gold recipe on the exported order and writes the outputs", async () => {
    const dir = resolve(join(FIXTURES, orderId));
    expect(existsSync(dir), `tidak ada ekspor di ${dir}`).toBe(true);
    const bayar = process.env.CLINIC_RESEP_BAYAR === "1";
    const batas = Number(process.env.CLINIC_RESEP_BATAS_USD);
    const kasus = muatKasus(dir, orderId);
    let model: ModelResep | null = null;
    if (bayar) {
      expect(
        Number.isFinite(batas) && batas > 0 && batas <= MAX_USD,
        `mode bayar butuh --batas-usd lebih dari 0 dan paling banyak ${MAX_USD.toFixed(2)}`,
      ).toBe(true);
      expect(
        process.env.CLINIC_RESEP_KOTOR,
        "mode bayar ditolak: ada perubahan kode yang belum di-commit",
      ).not.toBe("1");
      const { analyst, chat } = liveClinicProviders({ firecrawlKey: "" });
      const opus = async (p: Panggilan): Promise<Jawaban> => {
        const started = Date.now();
        const r = await analyst({
          system: p.system ?? "",
          user: p.user,
          maxTokens: p.maxTokens,
          stage: "report",
          purpose: `resep-${p.langkah}`,
          ...(p.cached ? { cached: p.cached, cacheWarm: !!p.cacheWarm } : {}),
          timeoutMs: p.timeoutMs,
        });
        return {
          text: r.text,
          costUsd: r.costUsd,
          cut: r.cut,
          ms: Date.now() - started,
        };
      };
      model = {
        penyelidik: opus,
        penyunting: opus,
        penulis: async (p) => {
          const started = Date.now();
          try {
            const r = await chat({
              model: RECIPE_WRITER_MODEL,
              user: p.user,
              maxTokens: p.maxTokens,
              stage: "report",
              purpose: `resep-${p.langkah}`,
              effort: "medium",
              stream: true,
              timeoutMs: p.timeoutMs,
            });
            return {
              text: r.text,
              costUsd: r.costUsd,
              cut: !!r.cut,
              ms: Date.now() - started,
            };
          } catch (error) {
            // Thinking used the whole allowance: a cut answer, billed.
            if (error instanceof EmptyCutAnswerError)
              return {
                text: "",
                costUsd: error.costUsd,
                cut: true,
                ms: Date.now() - started,
              };
            throw error;
          }
        },
      };
    }
    const h = await jalankanResep({
      kasus,
      mode: model
        ? { jenis: "bayar", batasUsd: batas, model }
        : { jenis: "kering" },
      commit: `${process.env.CLINIC_RESEP_COMMIT ?? "tidak diketahui"}${process.env.CLINIC_RESEP_KOTOR === "1" ? " (ada perubahan yang belum di-commit)" : ""}`,
    });
    const out = tulisKeluaranResep(dir, h);
    console.info(`${ringkasanResep(h)}\nKeluaran: ${out}`);
    if (h.mode === "bayar") expect(h.dipakaiUsd).toBeLessThanOrEqual(batas);
  }, 3_600_000);
});

// ---- A small made-up export -------------------------------------------

const ID = "0123456789abcdef0123456789abcdef";
const RACUN = "RACUN-JAWABAN-MODEL-TERSIMPAN";

function eksporKecil(): string {
  const root = mkdtempSync(join(tmpdir(), "resep-emas-"));
  const dir = join(root, ID);
  mkdirSync(dir, { recursive: true });
  const at = "2026-12-01T02:00:00.000Z";
  const file = (kind: string, rows: Array<{ item?: string; body: unknown }>) =>
    writeFileSync(
      join(dir, `${kind}.json`),
      JSON.stringify([
        {
          results: rows.map((r) => ({
            kind,
            item: r.item ?? "",
            body: JSON.stringify(r.body),
            cost_usd: 0,
            ms: 0,
            created_at: at,
          })),
        },
      ]),
    );
  writeFileSync(
    join(dir, "order.json"),
    JSON.stringify([
      {
        results: [
          {
            started_at: at,
            intake_json: JSON.stringify({
              pipeline: "clinic-v1",
              name: "Klinik Contoh",
              website: "https://klinikcontoh.test/",
              area: { key: "depok", name: "Depok", googleLocationCode: 1 },
              recipe: "fakta",
              answers: { services: ["Behel"] },
            }),
          },
        ],
      },
    ]),
  );
  const questions = [
    { code: "T1", text: "klinik gigi bagus di Depok", named: false },
    { code: "N1", text: "jam buka Klinik Contoh Depok", named: true },
  ];
  file("questions", [{ body: { questions } }]);
  const answers: Array<{ item: string; body: unknown }> = [];
  for (const q of questions)
    for (let r = 1; r <= 2; r++)
      answers.push({
        item: `${q.code}-${r}`,
        body: {
          result: {
            markdown:
              q.code === "N1" || r === 1
                ? "Klinik Contoh buka sampai 21.00. Senyum Dental juga bagus."
                : "Senyum Dental punya rating 4,9. [sumber](https://senyumdental.test/depok)",
            items: [],
            sources: [],
          },
        },
      });
  file("ask-chatgpt", answers);
  file(
    "ask-google",
    answers.map((a) => ({
      item: a.item,
      body: { result: { items: [] } },
    })),
  );
  file("brands", [
    {
      body: {
        own: "klinik\\s*contoh",
        brands: [
          { brand: "Klinik Contoh", pattern: "klinik\\s*contoh" },
          { brand: "Senyum Dental", pattern: "senyum\\s*dental" },
        ],
      },
    },
  ]);
  file("profiles", [
    { body: [{ name: "Klinik Contoh", own: true, profile: null }] },
  ]);
  file("recipe-pages", [
    { body: { urls: ["https://klinikcontoh.test/behel"] } },
  ]);
  file("recipe-page", [
    {
      item: "https://klinikcontoh.test/behel",
      body: {
        url: "https://klinikcontoh.test/behel",
        markdown:
          "# Behel\n\nKami memasang behel metal dan keramik untuk remaja dan dewasa di Depok.",
      },
    },
  ]);
  file("site-map", [{ body: { pages: ["https://klinikcontoh.test/behel"] } }]);
  // Stored model answers of the order: never read.
  for (const kind of [
    "f-l1-sheet",
    "f-l1-call",
    "f-l3-call",
    "f-l5-call",
    "report",
    "f-naskah-akhir",
    "fact-book",
    "recipe-evidence",
  ])
    file(kind, [{ body: { text: RACUN, markdown: RACUN, facts: {} } }]);
  return dir;
}

const lembarPalsu = (langkah: string) =>
  `## Bagian ${langkah}\n\nChatGPT menyebut Klinik Contoh di 1 dari 2 jawaban untuk "klinik gigi bagus di Depok" [hitungan].\n\n${TANDA_CATATAN}\nChatGPT menyebut Klinik Contoh di 1 dari 2 jawaban || chatgpt.T1.sendiri\n`;

function palsu(
  asked: string[],
  costUsd: number,
  ubah: (p: Panggilan, n: number) => Jawaban | Error | null = () => null,
): ModelResep {
  const count = new Map<string, number>();
  const m = async (p: Panggilan): Promise<Jawaban> => {
    asked.push(p.langkah);
    const n = (count.get(p.langkah) ?? 0) + 1;
    count.set(p.langkah, n);
    const other = ubah(p, n);
    if (other instanceof Error) throw other;
    if (other) return other;
    const text =
      p.langkah === "rencana"
        ? "Cerita utama: contoh.\nMINTA: C-T1-1"
        : p.langkah.startsWith("lembar")
          ? lembarPalsu(p.langkah)
          : p.langkah === "naskah-1"
            ? '# AI Visibility Report · Klinik Contoh · Depok\n\nChatGPT menyebut Klinik Contoh di 1 dari 2 jawaban untuk "klinik gigi bagus di Depok".\n\n[[tabel:pertanyaan]]'
            : p.langkah === "naskah-2"
              ? "## 6. Bagaimana meningkatkan posisi klinik Anda di mata AI\n\nLengkapi halaman behel."
              : '{"ganti":[{"lama":"Lengkapi halaman behel.","baru":"Lengkapi halaman behel dengan harga."}]}';
    return { text, costUsd };
  };
  return { penyelidik: m, penulis: m, penyunting: m };
}

const buku = () =>
  join(mkdtempSync(join(tmpdir(), "resep-buku-")), "belanja.jsonl");

describe("resep emas: bahan, rem, dan catatan sumber", () => {
  const dir = eksporKecil();
  const kasus = muatKasus(dir, ID);
  const URUTAN = [
    "rencana",
    "lembar-1",
    "lembar-2",
    "lembar-3",
    "lembar-4",
    "naskah-1",
    "naskah-2",
    "sunting",
  ];

  it("reads no stored model answer of the order", () => {
    for (const kind of JENIS_BOLEH)
      expect(kind).not.toMatch(
        /^(f-|r-|report|draft|fix|check|pack|units|fact-book|recipe-evidence)/,
      );
    const bahan = bahanPenyelidik(kasus);
    expect(bahan.cached).not.toContain(RACUN);
    expect(JSON.stringify(kasus.book.facts)).not.toContain(RACUN);
  });

  it("gives the investigator one set of counts: the readable fact book table", () => {
    const bahan = bahanPenyelidik(kasus);
    expect(bahan.cached).toContain("## TABEL BUKU FAKTA");
    expect(bahan.cached).not.toContain("## Hitungan per pertanyaan (kode)");
    expect(bahan.cached).not.toContain("## Merek yang disebut");
    expect(bahan.cached).toContain("## Bukti per pertanyaan");
    expect(bahan.cached).toContain("## BERKAS SARAN DARI KODE");
    const tabel = tabelFakta(kasus);
    // T1: the clinic is named in 1 of 2 answers, the competitor in 2.
    expect(tabel).toContain("- ChatGPT: disebut 1 dari 2; kartu 0 dari 2");
    expect(tabel).toContain("Senyum Dental 2 dari 2");
    expect(tabel).toContain("senyumdental.test 1 dari 2");
    expect(SISTEM_PENYELIDIK).toContain("Jangan menghitung sendiri");
    expect(SISTEM_PENYELIDIK).toContain(TANDA_CATATAN);
  });

  it("strips the source notes and evidence numbers before the writer", () => {
    const cut = pisahCatatan(lembarPalsu("x"));
    expect(cut.adaTanda).toBe(true);
    expect(cut.catatan).toEqual([
      {
        kalimat: "ChatGPT menyebut Klinik Contoh di 1 dari 2 jawaban",
        kunci: "chatgpt.T1.sendiri",
      },
    ]);
    const forWriter = lembarUntukPenulis(
      `${lembarPalsu("x")}\nBaris nyasar || chatgpt.T1.sendiri\n`,
    );
    expect(forWriter).not.toContain("||");
    expect(forWriter).not.toContain(TANDA_CATATAN);
    expect(forWriter).not.toContain("[hitungan]");
    expect(forWriter).toContain("1 dari 2 jawaban");
    // The writer's text is the engine's: rules, sheet, gold example.
    const base = dasarPenulis(forWriter);
    expect(base.startsWith(RULES_TEXT)).toBe(true);
    expect(base).toContain("=== lembar-temuan.md ===");
    expect(base).toContain("=== contoh-emas.md ===");
  });

  it("dry: calls nothing, lists every call with its sizes and costs", async () => {
    const h = await jalankanResep({
      kasus,
      mode: { jenis: "kering" },
      commit: "uji",
      bukuBelanja: buku(),
    });
    expect(h.baris.map((b) => b.langkah)).toEqual(URUTAN);
    expect(h.baris.every((b) => b.status === "rencana")).toBe(true);
    expect(h.baris.every((b) => b.terburukUsd >= b.perkiraanUsd)).toBe(true);
    expect(h.laporan).toBeNull();
    expect(h.prompts).toHaveLength(URUTAN.length);
    const writer = h.prompts.find((p) => p.langkah === "naskah-1")!.teks;
    expect(writer).toContain(EMAS_MENANG);
    // Only the first investigator call writes the cache.
    const opus = h.baris.filter((b) => b.peran === "penyelidik");
    expect(opus[0].perkiraanUsd).toBeGreaterThan(opus[1].perkiraanUsd);
    expect(ringkasanResep(h)).toContain("Perkiraan biaya seluruh jalan");
  });

  it("paid: runs every step once, assembles by code, and checks apart", async () => {
    const asked: string[] = [];
    const book = buku();
    const h = await jalankanResep({
      kasus,
      mode: { jenis: "bayar", batasUsd: 3, model: palsu(asked, 0.01) },
      commit: "uji",
      bukuBelanja: book,
    });
    expect(asked).toEqual(URUTAN);
    expect(h.berhenti).toBeNull();
    expect(h.dipakaiUsd).toBeCloseTo(0.08);
    expect(belanjaSebelumnya(book)).toBeCloseTo(0.08);
    expect(h.catatan).toHaveLength(4);
    expect(h.pasangan).toEqual({ diterapkan: 1, gagal: [] });
    const md = h.laporan!.markdown;
    expect(md).toContain("Lengkapi halaman behel dengan harga.");
    // Code put the table and both appendices in.
    expect(md).not.toContain("[[tabel:pertanyaan]]");
    expect(md).toContain("| klinik gigi bagus di Depok |");
    expect(md).toContain("## Lampiran A. Cara kerja audit ini dan batasannya");
    expect(md).toContain("## Lampiran B.");
    // The checker ran on the final report, through the source notes.
    expect(h.cek!.ringkas.hitunganLewatCatatan).toBe(1);
    expect(h.cek!.tanda).toEqual([]);
    const out = tulisKeluaranResep(dir, h, new Date("2026-12-08T00:00:00Z"));
    expect(readdirSync(out)).toEqual(
      expect.arrayContaining([
        "laporan.md",
        "laporan.html",
        "perlu-dilihat.md",
        "catatan-sumber.json",
        "ringkasan.md",
        "biaya.json",
      ]),
    );
    expect(readFileSync(join(out, "laporan.md"), "utf8")).not.toContain("||");
  });

  it("paid: a flag is written apart and never applied to the text", async () => {
    const asked: string[] = [];
    const h = await jalankanResep({
      kasus,
      mode: {
        jenis: "bayar",
        batasUsd: 3,
        model: palsu(asked, 0.01, (p) =>
          p.langkah === "naskah-1"
            ? {
                text: '# AI Visibility Report · Klinik Contoh · Depok\n\nChatGPT menyebut Klinik Contoh di 2 dari 2 jawaban untuk "klinik gigi bagus di Depok".\n\n[[tabel:pertanyaan]]',
                costUsd: 0.01,
              }
            : null,
        ),
      },
      commit: "uji",
      bukuBelanja: buku(),
    });
    expect(h.cek!.tanda.map((t) => t.jenis)).toEqual(["hitungan-nilai"]);
    expect(h.laporan!.markdown).toContain("di 2 dari 2 jawaban");
  });

  it("puts the question table in when the writer copied no marker", () => {
    const r = rakitLaporan(
      kasus,
      "# Judul\n\n## 2. Posisi klinik Anda\n\nTeks.\n\n## 3. Mengapa hasilnya seperti ini\n\nTeks.",
      "",
    );
    expect(r.markdown).toMatch(
      /\| klinik gigi bagus di Depok \|[^\n]*\n[\s\S]*## 3\. Mengapa/,
    );
    expect(r.masalahRakit.join(" ")).toContain("kode memasangnya");
  });

  it("paid: refuses before sending when the worst case passes the cap", async () => {
    const asked: string[] = [];
    const book = buku();
    const h = await jalankanResep({
      kasus,
      mode: { jenis: "bayar", batasUsd: 3, model: palsu(asked, 0.9) },
      commit: "uji",
      bukuBelanja: book,
    });
    // Three calls at USD 0.90 fit; the fourth's worst case does not.
    expect(asked).toEqual(URUTAN.slice(0, 3));
    expect(h.baris.at(-1)!.status).toBe("ditolak");
    expect(h.berhenti).toMatch(/^rem: lembar-3 ditolak/);
    expect(h.laporan).toBeNull();
    // A later run counts what this one spent: it does not even start.
    await expect(
      jalankanResep({
        kasus,
        mode: { jenis: "bayar", batasUsd: 3, model: palsu(asked, 0.9) },
        commit: "uji",
        bukuBelanja: book,
      }),
    ).rejects.toThrow(/rem akan menolak langkah rencana/);
    expect(asked).toHaveLength(3);
  });

  it("paid: refuses a cap that is not a number, and a second paid process", async () => {
    await expect(
      jalankanResep({
        kasus,
        mode: { jenis: "bayar", batasUsd: Number.NaN, model: palsu([], 0) },
        commit: "uji",
        bukuBelanja: buku(),
      }),
    ).rejects.toThrow(/Batas USD tidak sah/);
    const book = buku();
    writeFileSync(`${book}.lock`, "999 uji\n");
    const asked: string[] = [];
    await expect(
      jalankanResep({
        kasus,
        mode: { jenis: "bayar", batasUsd: 3, model: palsu(asked, 0.01) },
        commit: "uji",
        bukuBelanja: book,
      }),
    ).rejects.toThrow(/Jalan bayar lain/);
    expect(asked).toEqual([]);
  });

  it("paid: a cap above USD 4.00 is held to 4.00", async () => {
    const h = await jalankanResep({
      kasus,
      mode: { jenis: "bayar", batasUsd: 50, model: palsu([], 0.01) },
      commit: "uji",
      bukuBelanja: buku(),
    });
    expect(h.capUsd).toBe(4);
  });

  it("paid: tries a call once more after a technical failure, never for content", async () => {
    // A cut answer, then a whole one.
    const asked: string[] = [];
    const h = await jalankanResep({
      kasus,
      mode: {
        jenis: "bayar",
        batasUsd: 3,
        model: palsu(asked, 0.01, (p, n) =>
          p.langkah === "lembar-2" && n === 1
            ? { text: "terpot", costUsd: 0.01, cut: true }
            : null,
        ),
      },
      commit: "uji",
      bukuBelanja: buku(),
    });
    expect(asked.filter((l) => l === "lembar-2")).toHaveLength(2);
    expect(h.berhenti).toBeNull();
    expect(h.laporan).not.toBeNull();
    expect(h.lembar).not.toContain("terpot");
    // The same call failing twice stops the run: no third try, no report.
    const again: string[] = [];
    const book = buku();
    const stop = await jalankanResep({
      kasus,
      mode: {
        jenis: "bayar",
        batasUsd: 3,
        model: palsu(again, 0.01, (p) =>
          p.langkah === "naskah-1" ? new Error("jaringan putus") : null,
        ),
      },
      commit: "uji",
      bukuBelanja: book,
    });
    expect(again.filter((l) => l === "naskah-1")).toHaveLength(2);
    expect(again.at(-1)).toBe("naskah-1");
    expect(stop.berhenti).toMatch(/naskah-1: gangguan teknis dua kali/);
    expect(stop.laporan).toBeNull();
    // A failed call's cost is unknown: its worst case stays on the book.
    expect(belanjaSebelumnya(book)).toBeGreaterThan(0.05);
  });

  it("every call carries the engine's 240-second limit", async () => {
    const limits: number[] = [];
    await jalankanResep({
      kasus,
      mode: {
        jenis: "bayar",
        batasUsd: 3,
        model: palsu([], 0.01, (p) => {
          limits.push(p.timeoutMs);
          return null;
        }),
      },
      commit: "uji",
      bukuBelanja: buku(),
    });
    expect(new Set(limits)).toEqual(new Set([240_000]));
  });
});

// ---- The dry run on the AC-07 export ----------------------------------

const AC07 = "70bd8f53feca367a204fbf4fa5c35ef9";
const ac07 = join(FIXTURES, AC07);

describe.runIf(existsSync(join(ac07, "ask-chatgpt.json")))(
  "resep emas: jalan kering pada ekspor AC-07",
  () => {
    it("builds every prompt from raw data and code, and lists the costs", async () => {
      const kasus = muatKasus(ac07, AC07);
      const h = await jalankanResep({
        kasus,
        mode: { jenis: "kering" },
        commit: "uji",
        bukuBelanja: buku(),
      });
      expect(h.baris).toHaveLength(8);
      expect(h.baris.every((b) => b.status === "rencana")).toBe(true);
      // The fact book the table is read from is the engine's own.
      const f = kasus.book.facts;
      expect([
        f["chatgpt.tanpa_nama.sendiri"].x,
        f["chatgpt.tanpa_nama.sendiri"].y,
      ]).toEqual([15, 70]);
      expect([f["chatgpt.P2.sendiri"].x, f["chatgpt.P2.sendiri"].y]).toEqual([
        3, 5,
      ]);
      const first = h.prompts[0].teks;
      expect(first).toContain(
        "chatgpt.tanpa_nama.sendiri | ChatGPT menyebut klinik ini, pertanyaan tanpa nama | 15 dari 70",
      );
      expect(first).toContain("## BERKAS SARAN DARI KODE");
      expect(first).not.toContain("{{");
      // No stored sheet, draft or report of the order is in any prompt.
      const stored = ["f-l1-sheet", "f-naskah-akhir", "report"].flatMap(
        (kind) => {
          const file = join(ac07, `${kind}.json`);
          if (!existsSync(file)) return [];
          const rows = JSON.parse(readFileSync(file, "utf8"))[0]
            .results as Array<{ body: string }>;
          return rows.map((r) => {
            const b = JSON.parse(r.body) as {
              text?: string;
              markdown?: string;
            };
            return (b.text ?? b.markdown ?? "").slice(2_000, 2_300);
          });
        },
      );
      for (const piece of stored.filter((s) => s.length > 200))
        for (const p of h.prompts) expect(p.teks.includes(piece)).toBe(false);
      // Every call fits the time limit by its allowance.
      expect(h.baris.every((b) => b.maxTokens > 1_000)).toBe(true);
      console.info(ringkasanResep(h));
    }, 120_000);
  },
);
