// @vitest-environment node
/**
 * The gold recipe runner (`resep-emas.ts`).
 *
 * - `npm run clinic:resep-emas -- <order id> [--bayar --batas-usd <n>]`
 *   (`resep-emas-cli.mjs`) runs the first block. Dry by default.
 * - The material, the rehearsal, the brake, the single retry, saved
 *   answers and the final status, with fake models on a small made-up
 *   export (nothing is sent anywhere).
 * - The rehearsal on the AC-07 export (order 70bd8f53…, never in Git);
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
import { cekFakta } from "../../src/lib/clinic-report/cek-fakta";
import { JENIS_BOLEH, kasusUntukCek, muatKasus } from "./kasus-ekspor";
import { belanjaSebelumnya } from "./lanjut-lokal";
import { FIXTURES } from "./load";
import {
  BAGIAN_LEMBAR,
  bacaMs,
  bahanPenyelidik,
  belumSiap,
  biayaSelesai,
  dasarPenulis,
  EMAS_MENANG,
  garisBesar,
  GLADI,
  harapKeluar,
  jalankanResep,
  lembarKode,
  lembarUntukPenulis,
  masalahTabel,
  MAX_USD,
  perkiraanUsd,
  promptLembar,
  PROMPT_RENCANA,
  rakitLaporan,
  ringkasanResep,
  SISTEM_PENYELIDIK,
  susunLembar,
  tabelFakta,
  terapkanPasangan,
  tidakMuat,
  tidakMuatNyata,
  tulisKeluaranResep,
  UKUR,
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
          ...(r.meta ? { meta: { ...r.meta } } : {}),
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
              ...(r.meta ? { meta: { ...r.meta } } : {}),
            };
          } catch (error) {
            // Thinking used the whole allowance: a cut answer, billed.
            if (error instanceof EmptyCutAnswerError)
              return {
                text: "",
                costUsd: error.costUsd,
                cut: true,
                ms: Date.now() - started,
                meta: { ...error.meta },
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
    if (h.mode === "bayar") {
      expect(h.dipakaiUsd).toBeLessThanOrEqual(batas);
      // The run ends with an explicit status; anything but a report that
      // is ready to read fails the command.
      expect(h.status, h.alasan.join("; ")).toBe("SIAP DIBACA");
    } else expect(h.gladi, "gladi gagal").toEqual([]);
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

const JAWAB: Record<string, string> = {
  rencana:
    "**Terlihat di data.** Klinik disebut di sebagian jawaban.\n**Kerangka temuan.** Temuan 1. Contoh.\nMINTA: C-T1-1",
  cerita:
    'Judul laporan: ChatGPT menyebut Klinik Contoh di sebagian jawaban untuk pencarian klinik gigi di Depok.\n\n## 2. Cerita utama\n\nChatGPT menyebut Klinik Contoh di 1 dari 2 jawaban untuk "klinik gigi bagus di Depok" [hitungan]. Penilaian kami, halaman behel belum lengkap.',
  "temuan-1":
    "## 8. Temuan\n\n### Temuan 1. Halaman behel tidak menulis harga\n\n**Yang kami lihat.**\n\n- Halaman behel memuat jenis behel [H-1].\n\n**Penilaian kami.** Dugaan kami, harga membantu.",
  "temuan-2":
    '### Temuan 2. Senyum Dental disebut lebih sering\n\n**Yang kami lihat.**\n\n- Senyum Dental disebut di 2 dari 2 jawaban ChatGPT untuk "klinik gigi bagus di Depok" [hitungan].',
  "temuan-3": "(tidak ada temuan lagi)",
  saran:
    "## 9. Tiga hal yang perlu dikerjakan\n\n### Hal 1. Lengkapi halaman behel\n\n**Mengapa pertama.** Halaman itu sudah ada (Temuan 1).\n\n**Yang dikerjakan:**\n- Tulis harga.\n\n**Cara memeriksa:**\n- Buka halamannya.",
  tutup:
    "## 10. Cek ulang\n\nAjukan lagi pertanyaannya.\n\n## 11. Hal-hal yang belum menjadi prioritas\n\n- Iklan.",
  "naskah-1":
    '# AI Visibility Report · Klinik Contoh · Depok\n\n## 1. Jawaban singkat\n\nChatGPT menyebut Klinik Contoh di 1 dari 2 jawaban untuk "klinik gigi bagus di Depok".\n\n## 2. Posisi klinik Anda\n\n[[tabel:pertanyaan]]',
  "naskah-2":
    "## 3. Mengapa hasilnya seperti ini\n\n### Temuan 1. Halaman behel tidak menulis harga\n\nHalaman behel memuat jenis behel.",
  "naskah-3":
    "### Temuan 2. Senyum Dental disebut lebih sering\n\nSenyum Dental disebut lebih sering.",
  "naskah-4":
    "## 4. Siapa yang disebut\n\n[[tabel:merek]]\n\n[[tabel:situs]]\n\n## 5. Apa kata AI tentang klinik Anda\n\nChatGPT menulis jam buka klinik.",
  "naskah-5":
    "## 6. Bagaimana meningkatkan posisi klinik Anda di mata AI\n\nLengkapi halaman behel.\n\n## 7. Hal-hal yang belum menjadi prioritas\n\nIklan belum menjadi prioritas.",
  "sunting-1": '{"ganti":[]}',
  "sunting-2":
    '{"ganti":[{"lama":"Lengkapi  halaman behel.","baru":"Lengkapi halaman behel dengan harga."}]}',
  "koreksi-lembar": '{"ganti":[]}',
};
const URUTAN = Object.keys(JAWAB).filter((k) => k !== "koreksi-lembar");

function palsu(
  asked: string[],
  costUsd: number,
  ubah: (p: Panggilan, n: number) => Jawaban | Error | string | null = () =>
    null,
): ModelResep {
  const count = new Map<string, number>();
  const m = async (p: Panggilan): Promise<Jawaban> => {
    asked.push(p.langkah);
    const n = (count.get(p.langkah) ?? 0) + 1;
    count.set(p.langkah, n);
    const other = ubah(p, n);
    if (other instanceof Error) throw other;
    if (typeof other === "string") return { text: other, costUsd };
    if (other) return other;
    return {
      text: JAWAB[p.langkah],
      costUsd,
      meta: { outputTokens: 1234, stop: "end_turn" },
    };
  };
  return { penyelidik: m, penulis: m, penyunting: m };
}

const tmp = (name: string) => mkdtempSync(join(tmpdir(), name));
const buku = () => join(tmp("resep-buku-"), "belanja.jsonl");
const dir = eksporKecil();
const kasus = muatKasus(dir, ID);
const jalankan = (
  mode: Parameters<typeof jalankanResep>[0]["mode"],
  extra: Partial<Parameters<typeof jalankanResep>[0]> = {},
) =>
  jalankanResep({
    kasus,
    mode,
    commit: "uji",
    bukuBelanja: buku(),
    folderJawaban: tmp("resep-jawaban-"),
    ...extra,
  });
const bayar = (model: ModelResep, batasUsd = 4) =>
  ({ jenis: "bayar", batasUsd, model }) as const;

describe("resep emas: bahan", () => {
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
    expect(tabel).toContain("- ChatGPT: disebut 1 dari 2; kartu 0 dari 2");
    expect(tabel).toContain("Senyum Dental 2 dari 2");
    expect(SISTEM_PENYELIDIK).toContain("Jangan menghitung sendiri");
    // No source notes any more, and no cause stated as fact.
    expect(SISTEM_PENYELIDIK).not.toContain("CATATAN SUMBER");
    expect(SISTEM_PENYELIDIK).toContain("Penilaian kami");
    expect(SISTEM_PENYELIDIK).toContain("akibatnya");
    // The plan asks for questions and an outline, not conclusions.
    expect(PROMPT_RENCANA).toContain("Jangan menulis kesimpulan");
    expect(PROMPT_RENCANA).toContain("Terlihat di data");
    expect(PROMPT_RENCANA).toContain("Dugaan yang perlu diuji");
  });

  it("the table says nothing the fact book does not, and never hides a row as zero", () => {
    expect(masalahTabel(kasus)).toEqual([]);
    const tabel = tabelFakta(kasus);
    // A site cited once is counted, not listed, and marked as not zero.
    expect(tabel).toContain("1 situs lain");
    expect(tabel).toContain("BUKAN nol");
    expect(tabel).not.toMatch(/tidak tertulis[^.\n]*bernilai 0[^.\n]*situs/i);
  });

  it("code writes what it can: the investigator's parts are judgment only", () => {
    const kode = lembarKode(kasus);
    expect(kode.awal).toContain("## 1. Data laporan");
    expect(kode.awal).toContain("2 pertanyaan: 1 tidak menyebut nama klinik");
    expect(kode.akhir).toContain("## 4. Klinik yang kami periksa");
    expect(kode.akhir).toContain("gagal kami ambil");
    expect(kode.akhir).toContain("[[tabel:pertanyaan]]");
    expect(kode.akhir).toContain("[[tabel:merek]]");
    expect(kode.akhir).toContain("[[tabel:situs]]");
    expect(kode.akhir).toContain(
      "ChatGPT menyebut Klinik Contoh di 1 dari 2 jawaban untuk pertanyaan tanpa nama",
    );
    // Every count code wrote passes the checker.
    const lembar = susunLembar(kasus, [JAWAB.cerita, JAWAB["temuan-1"]]);
    expect(
      cekFakta({ laporan: lembar, kasus: kasusUntukCek(kasus) }).tanda,
    ).toEqual([]);
    expect(lembar.indexOf("## 1. Data laporan")).toBeLessThan(
      lembar.indexOf("## 2. Cerita utama"),
    );
    expect(lembar.indexOf("## 2. Cerita utama")).toBeLessThan(
      lembar.indexOf("## 6. Hasil per pertanyaan"),
    );
    expect(lembar.indexOf("## 7. Siapa yang disebut")).toBeLessThan(
      lembar.indexOf("## 8. Temuan"),
    );
    const tugas = BAGIAN_LEMBAR.map((b) => b.tugas).join("\n");
    expect(tugas).not.toMatch(
      /Data laporan|Klinik yang kami periksa|Lampiran A/,
    );
    // The writer never sees an evidence number or a fact book key.
    const forWriter = lembarUntukPenulis(
      `${lembar}\nBaris nyasar || chatgpt.T1.sendiri\n`,
    );
    expect(forWriter).not.toContain("chatgpt.T1.sendiri");
    expect(forWriter).not.toContain("[hitungan]");
    // The table markers reach the writer whole.
    for (const nama of ["pertanyaan", "merek", "situs"])
      expect(forWriter).toContain(`[[tabel:${nama}]]`);
    // A part that starts at a finding without its section heading still
    // lands after code's sections, not inside the story.
    const tanpaJudul = susunLembar(kasus, [
      JAWAB.cerita,
      JAWAB["temuan-1"].replace("## 8. Temuan\n\n", ""),
    ]);
    expect(tanpaJudul.indexOf("## 7. Siapa yang disebut")).toBeLessThan(
      tanpaJudul.indexOf("### Temuan 1."),
    );
    expect(forWriter).not.toContain("[H-1]");
    const base = dasarPenulis(forWriter);
    expect(base.startsWith(RULES_TEXT)).toBe(true);
    expect(base).toContain("=== contoh-emas.md ===");
  });

  it("later calls get the earlier parts and a short running outline", () => {
    const outline = garisBesar([JAWAB.cerita, JAWAB["temuan-1"]]);
    expect(outline).toContain("Judul laporan: ChatGPT menyebut Klinik Contoh");
    expect(outline).toContain(
      "Cerita utama: ChatGPT menyebut Klinik Contoh di 1 dari 2",
    );
    expect(outline).toContain("- Temuan 1. Halaman behel tidak menulis harga");
    const prompt = promptLembar({
      plan: "rencana",
      diminta: null,
      sebelumnya: [JAWAB.cerita, JAWAB["temuan-1"]],
      tugas: "tugas",
    });
    expect(prompt).toContain("## 2. Cerita utama");
    expect(prompt).toContain("Garis besar yang sudah Anda tulis");
    expect(prompt).not.toContain("Teks utuh yang Anda minta");
  });
});

describe("resep emas: gladi", () => {
  it("the two cut answers of 8 December are reported as not fitting", () => {
    // What was paid: sections 1 to 7, cap 19,927, cut at 19,927, twice.
    for (const detik of [153.3, 158.7]) {
      const nyata = tidakMuatNyata({
        langkah: `lembar-1 (${detik} dtk)`,
        maxTokens: 19_927,
        keluar: 19_927,
        cut: true,
      });
      expect(nyata.join(" ")).toContain("terpotong");
      expect(nyata.join(" ")).toContain("melebihi 55%");
    }
    // The same part under today's sizing: 11,000 characters of sections
    // 1 to 7 and 1,500 of source notes. Expected output is far over 55%
    // of that cap, and is not cut down to it.
    const harap = harapKeluar("penyelidik", 12_500);
    expect(harap).toBeGreaterThan(19_927 * GLADI.isi);
    expect(
      tidakMuat({
        langkah: "lembar-1",
        peran: "penyelidik",
        harap,
        maxTokens: 19_927,
        bacaMs: 10_000,
      }).join(" "),
    ).toContain("melebihi 55% dari batas 19927 token");
    // M3 measured 18,289 tokens for those sections: over the cap's 55%.
    expect(
      tidakMuat({
        langkah: "lembar-1",
        peran: "penyelidik",
        harap: 18_289,
        maxTokens: 19_927,
        bacaMs: 10_000,
      }),
    ).not.toEqual([]);
  });

  it("an expected output above the allowance is never hidden", () => {
    const over = tidakMuat({
      langkah: "x",
      peran: "penyelidik",
      harap: 30_000,
      maxTokens: 20_000,
      bacaMs: 10_000,
    });
    expect(over.join(" ")).toContain("30000 token melebihi");
    // 30,000 tokens at 128 a second is 234 seconds of writing.
    expect(over.join(" ")).toMatch(/diharapkan 24\d detik/);
    // An allowance that cannot be written inside 240 seconds.
    expect(
      tidakMuat({
        langkah: "x",
        peran: "penulis",
        harap: 5_000,
        maxTokens: 24_000,
        bacaMs: 10_000,
      }).join(" "),
    ).toContain("di atas batas waktu 240 detik");
    const call: Panggilan = {
      langkah: "x",
      peran: "penyelidik",
      user: "u".repeat(1_000),
      maxTokens: 20_000,
      timeoutMs: 240_000,
    };
    expect(perkiraanUsd(call, 30_000)).toBeGreaterThan(
      perkiraanUsd(call, 20_000),
    );
  });

  it("dry: calls nothing; every call fits, with its sizes, time and costs", async () => {
    const h = await jalankan({ jenis: "kering" });
    expect(h.status).toBe("GLADI");
    expect(h.baris.map((b) => b.langkah)).toEqual([
      ...URUTAN.slice(0, 7),
      "koreksi-lembar",
      ...URUTAN.slice(7),
    ]);
    expect(h.baris.every((b) => b.status === "rencana")).toBe(true);
    expect(h.gladi).toEqual([]);
    for (const b of h.baris) {
      expect(b.harap, b.langkah).toBeLessThanOrEqual(b.maxTokens * GLADI.isi);
      expect(b.detik, b.langkah).toBeLessThanOrEqual(150);
      expect(b.terburukUsd).toBeGreaterThanOrEqual(b.perkiraanUsd);
    }
    // The investigator writes at most about 9,000 to 11,000 tokens a call.
    for (const b of h.baris.filter((x) => x.peran === "penyelidik"))
      expect(b.harap, b.langkah).toBeLessThanOrEqual(11_100);
    for (const b of h.baris.filter((x) => x.peran === "penulis"))
      expect(b.harap, b.langkah).toBeLessThanOrEqual(8_000);
    expect(h.laporan).toBeNull();
    const writer = h.prompts.find((p) => p.langkah === "naskah-1")!.teks;
    expect(writer).toContain(EMAS_MENANG);
    // Only the first investigator call writes the cache.
    const opus = h.baris.filter((b) => b.peran === "penyelidik");
    expect(opus[0].perkiraanUsd).toBeGreaterThan(opus[1].perkiraanUsd * 2);
    // The cost to finish: every call, one retry on the costliest, and
    // the brake that still lets the last call's worst case in.
    const b = biayaSelesai(h);
    expect(b.ulangLangkah).toBe(
      [...h.baris].sort((x, y) => y.perkiraanUsd - x.perkiraanUsd)[0].langkah,
    );
    expect(b.harapDenganUlang).toBeCloseTo(b.harap + b.ulang);
    const last = h.baris.at(-1)!;
    expect(b.rem).toBeCloseTo(
      b.harap - last.perkiraanUsd + b.ulang + last.terburukUsd,
    );
    const md = ringkasanResep(h);
    expect(md).toContain("Gladi lulus");
    expect(md).toContain("Rem yang dibutuhkan");
    expect(md).toContain("satu pengulangan teknis pada panggilan termahal");
  });

  it("dry: no gap between two calls on the cache comes near its lifetime", async () => {
    const h = await jalankan({ jenis: "kering" });
    expect(h.peringatan).toEqual([]);
    expect(GLADI.tembolokMs).toBe(50 * 60_000);
    expect(biayaSelesai(h).detik * 1000).toBeLessThan(GLADI.tembolokMs);
  });

  it("the rehearsal fails on a material too long to leave room to write, and paid mode then refuses to start", async () => {
    const besar = kasusDenganPetaPanjang();
    const h = await jalankanResep({
      kasus: besar,
      mode: { jenis: "kering" },
      commit: "uji",
      bukuBelanja: buku(),
      folderJawaban: tmp("resep-jawaban-"),
    });
    expect(h.gladi.join(" ")).toContain("rencana: keluaran yang diharapkan");
    expect(ringkasanResep(h)).toContain("GLADI GAGAL");
    const asked: string[] = [];
    await expect(
      jalankanResep({
        kasus: besar,
        mode: bayar(palsu(asked, 0.01)),
        commit: "uji",
        bukuBelanja: buku(),
        folderJawaban: tmp("resep-jawaban-"),
      }),
    ).rejects.toThrow(/gladi gagal/);
    expect(asked).toEqual([]);
  });
});

/** The small export with a site map so long that the material takes
 * minutes to read. */
function kasusDenganPetaPanjang() {
  const d = eksporKecil();
  writeFileSync(
    join(d, "site-map.json"),
    JSON.stringify([
      {
        results: [
          {
            kind: "site-map",
            item: "",
            body: JSON.stringify({
              pages: Array.from(
                { length: 90_000 },
                (_, i) =>
                  `https://klinikcontoh.test/artikel/halaman-yang-panjang-sekali-${i}`,
              ),
            }),
            cost_usd: 0,
            ms: 0,
            created_at: "2026-12-01T02:00:00.000Z",
          },
        ],
      },
    ]),
  );
  return muatKasus(d, ID);
}

describe("resep emas: jalan bayar dengan model tiruan", () => {
  it("runs every step once, assembles by code, checks apart, and ends SIAP DIBACA", async () => {
    const asked: string[] = [];
    const book = buku();
    const h = await jalankan(bayar(palsu(asked, 0.01)), { bukuBelanja: book });
    expect(asked).toEqual(URUTAN);
    expect(h.status).toBe("SIAP DIBACA");
    expect(h.alasan).toEqual([]);
    expect(h.dipakaiUsd).toBeCloseTo(0.01 * URUTAN.length);
    expect(belanjaSebelumnya(book)).toBeCloseTo(0.01 * URUTAN.length);
    // No count of the sheet was flagged: no correction call.
    expect(h.koreksi).toBeNull();
    // The second editor's pair differed by a double space: applied loosely.
    expect(h.pasangan).toEqual({ diterapkan: 1, longgar: 1, gagal: [] });
    const md = h.laporan!.markdown;
    expect(md).toContain("Lengkapi halaman behel dengan harga.");
    expect(md).not.toContain("[[tabel:");
    expect(md).toContain("| klinik gigi bagus di Depok |");
    expect(md).toContain("| jam buka Klinik Contoh Depok |");
    expect(md).toContain("| Klinik | ChatGPT | Ringkasan AI Google |");
    expect(md).toContain("| Situs | Dikutip ChatGPT |");
    expect(md).toContain("## Lampiran A. Cara kerja audit ini dan batasannya");
    expect(md).toContain("## Lampiran B.");
    expect(belumSiap(kasus, md)).toEqual([]);
    // The sheet holds code's parts and the investigator's, in order.
    expect(h.lembar).toContain("## 1. Data laporan");
    expect(h.lembar).toContain("## 9. Tiga hal yang perlu dikerjakan");
    expect(h.lembar).not.toContain("(tidak ada temuan lagi)");
    expect(h.cek!.tanda).toEqual([]);
    const out = tulisKeluaranResep(dir, h, new Date("2026-12-08T00:00:00Z"));
    expect(readdirSync(out)).toEqual(
      expect.arrayContaining([
        "laporan.md",
        "laporan.html",
        "perlu-dilihat.md",
        "lembar-temuan.md",
        "ringkasan.md",
        "biaya.json",
      ]),
    );
    expect(readFileSync(join(out, "ringkasan.md"), "utf8")).toContain(
      "Status: SIAP DIBACA",
    );
  });

  it("a flag on the report is written apart and never applied to the text", async () => {
    const h = await jalankan(
      bayar(
        palsu([], 0.01, (p) =>
          p.langkah === "naskah-1"
            ? JAWAB["naskah-1"].replace("1 dari 2", "2 dari 2")
            : null,
        ),
      ),
    );
    expect(h.cek!.tanda.map((t) => t.jenis)).toEqual(["hitungan-nilai"]);
    expect(h.laporan!.markdown).toContain("di 2 dari 2 jawaban");
    expect(h.status).toBe("SIAP DIBACA");
  });

  it("a count of the sheet that differs from the fact book goes back to the investigator once", async () => {
    const asked: string[] = [];
    let koreksi = "";
    const h = await jalankan(
      bayar(
        palsu(asked, 0.01, (p) => {
          if (p.langkah === "cerita")
            return JAWAB.cerita.replace("1 dari 2", "2 dari 2");
          if (p.langkah === "koreksi-lembar") {
            koreksi = p.user;
            return '{"ganti":[{"lama":"di 2 dari 2 jawaban untuk \\"klinik gigi bagus","baru":"di 1 dari 2 jawaban untuk \\"klinik gigi bagus"}]}';
          }
          return null;
        }),
      ),
    );
    expect(asked.filter((l) => l === "koreksi-lembar")).toHaveLength(1);
    expect(asked.indexOf("koreksi-lembar")).toBe(asked.indexOf("tutup") + 1);
    expect(koreksi).toContain("buku fakta mencatat 1 dari 2");
    expect(h.koreksi).toEqual({ tanda: 1, diterapkan: 1, gagal: [] });
    expect(h.lembar).toContain('di 1 dari 2 jawaban untuk "klinik gigi bagus');
    expect(h.lembar).not.toContain(
      'di 2 dari 2 jawaban untuk "klinik gigi bagus',
    );
    expect(h.status).toBe("SIAP DIBACA");
  });

  it("refuses before sending when the worst case passes the cap", async () => {
    const asked: string[] = [];
    const book = buku();
    const h = await jalankan(bayar(palsu(asked, 0.9)), { bukuBelanja: book });
    expect(asked.length).toBeGreaterThan(1);
    expect(asked.length).toBeLessThan(URUTAN.length);
    expect(asked).toEqual(URUTAN.slice(0, asked.length));
    expect(h.baris.at(-1)!.status).toBe("ditolak");
    expect(h.status).toBe("TERHENTI");
    expect(h.alasan.join(" ")).toMatch(/^rem: \S+ ditolak/);
    expect(h.laporan).toBeNull();
    // A later run counts what this one spent: it does not even start.
    const n = asked.length;
    await expect(
      jalankan(bayar(palsu(asked, 0.9)), { bukuBelanja: book }),
    ).rejects.toThrow(/rem akan menolak langkah rencana/);
    expect(asked).toHaveLength(n);
  });

  it("refuses a cap that is not a number, and a second paid process; holds a cap above USD 4.00 to 4.00", async () => {
    await expect(jalankan(bayar(palsu([], 0), Number.NaN))).rejects.toThrow(
      /Batas USD tidak sah/,
    );
    const book = buku();
    writeFileSync(`${book}.lock`, "999 uji\n");
    const asked: string[] = [];
    await expect(
      jalankan(bayar(palsu(asked, 0.01)), { bukuBelanja: book }),
    ).rejects.toThrow(/Jalan bayar lain/);
    expect(asked).toEqual([]);
    const h = await jalankan(bayar(palsu([], 0.01), 50));
    expect(h.capUsd).toBe(MAX_USD);
  });

  it("tries a call once more after a technical failure: one counter, the editor too", async () => {
    // A cut answer, then a whole one.
    const asked: string[] = [];
    const folder = tmp("resep-jawaban-");
    const h = await jalankan(
      bayar(
        palsu(asked, 0.01, (p, n) =>
          p.langkah === "temuan-1" && n === 1
            ? { text: "### Temuan 1. Terpot", costUsd: 0.01, cut: true }
            : null,
        ),
      ),
      { folderJawaban: folder },
    );
    expect(asked.filter((l) => l === "temuan-1")).toHaveLength(2);
    expect(h.status).toBe("SIAP DIBACA");
    expect(h.lembar).not.toContain("Terpot");
    // The cut text was saved, with what the provider reported.
    const cut = readdirSync(folder).find((f) => f.includes("TERPOTONG"))!;
    expect(cut).toContain("temuan-1-coba-1");
    expect(JSON.parse(readFileSync(join(folder, cut), "utf8"))).toMatchObject({
      langkah: "temuan-1",
      text: "### Temuan 1. Terpot",
      cut: true,
    });
    const whole = readdirSync(folder).find((f) => f.includes("rencana"))!;
    expect(JSON.parse(readFileSync(join(folder, whole), "utf8")).meta).toEqual({
      outputTokens: 1234,
      stop: "end_turn",
    });
    // An editor answer that cannot be read is a technical failure of the
    // same counter: two tries of that call, never four.
    const edit: string[] = [];
    const stop = await jalankan(
      bayar(
        palsu(edit, 0.01, (p) =>
          p.langkah === "sunting-1" ? "bukan JSON" : null,
        ),
      ),
    );
    expect(edit.filter((l) => l.startsWith("sunting"))).toEqual([
      "sunting-1",
      "sunting-1",
    ]);
    expect(stop.status).toBe("TERHENTI");
    expect(stop.alasan.join(" ")).toContain(
      "sunting-1: gangguan teknis dua kali (jawaban tidak terbaca)",
    );
    expect(stop.laporan).toBeNull();
  });

  it("a stopped run says TERHENTI; the same commit goes on from its finished calls without paying them again", async () => {
    const folder = tmp("resep-jawaban-");
    const book = buku();
    const first: string[] = [];
    const stop = await jalankan(
      bayar(
        palsu(first, 0.01, (p) =>
          p.langkah === "naskah-3" ? new Error("jaringan putus") : null,
        ),
      ),
      { folderJawaban: folder, bukuBelanja: book },
    );
    expect(first.filter((l) => l === "naskah-3")).toHaveLength(2);
    expect(first.at(-1)).toBe("naskah-3");
    expect(stop.status).toBe("TERHENTI");
    expect(stop.alasan.join(" ")).toMatch(/naskah-3: gangguan teknis dua kali/);
    expect(stop.laporan).toBeNull();
    const out = tulisKeluaranResep(dir, stop, new Date("2026-12-08T01:00:00Z"));
    expect(readdirSync(out)).not.toContain("laporan.md");
    expect(readFileSync(join(out, "ringkasan.md"), "utf8")).toContain(
      "Status: TERHENTI",
    );
    const spent = belanjaSebelumnya(book);
    // The same commit, started again: only what is not finished is asked.
    const second: string[] = [];
    const h = await jalankan(bayar(palsu(second, 0.01)), {
      folderJawaban: folder,
      bukuBelanja: book,
    });
    expect(second).toEqual(URUTAN.slice(URUTAN.indexOf("naskah-3")));
    expect(
      h.baris.filter((b) => b.status === "tersimpan").map((b) => b.langkah),
    ).toEqual(URUTAN.slice(0, URUTAN.indexOf("naskah-3")));
    expect(h.dipakaiUsd).toBeCloseTo(0.01 * second.length);
    expect(belanjaSebelumnya(book)).toBeCloseTo(spent + 0.01 * second.length);
    expect(h.status).toBe("SIAP DIBACA");
    // Another commit keeps its own answers: nothing is reused.
    const other: string[] = [];
    await jalankan(bayar(palsu(other, 0.01)), { commit: "lain" });
    expect(other).toEqual(URUTAN);
  });

  it("every call carries the engine's 240-second limit and an allowance that fits it", async () => {
    const calls: Panggilan[] = [];
    await jalankan(
      bayar(
        palsu([], 0.01, (p) => {
          calls.push(p);
          return null;
        }),
      ),
    );
    expect(new Set(calls.map((c) => c.timeoutMs))).toEqual(new Set([240_000]));
    for (const c of calls)
      expect(
        bacaMs(c) + (c.maxTokens / UKUR.tokenPerDetik[c.peran]) * 1000,
        c.langkah,
      ).toBeLessThanOrEqual(240_000);
  });
});

describe("resep emas: siap dibaca atau terhenti", () => {
  const naskah = (ubah: Record<string, string> = {}) =>
    URUTAN.filter((l) => l.startsWith("naskah"))
      .map((l) => ubah[l] ?? JAWAB[l])
      .join("\n\n");

  it("puts a table in by section when the writer dropped its marker", () => {
    const r = rakitLaporan(
      kasus,
      naskah({
        "naskah-1": JAWAB["naskah-1"].replace("[[tabel:pertanyaan]]", ""),
        "naskah-4": JAWAB["naskah-4"].replace("[[tabel:situs]]", ""),
      }),
    );
    expect(r.catatanRakit.join(" ")).toContain(
      "penanda tabel pertanyaan tidak disalin penulis: kode memasang tabelnya sebelum bagian 3",
    );
    expect(r.catatanRakit.join(" ")).toContain(
      "penanda tabel situs tidak disalin penulis: kode memasang tabelnya sebelum bagian 5",
    );
    expect(belumSiap(kasus, r.markdown)).toEqual([]);
    const md = r.markdown;
    expect(md.indexOf("| klinik gigi bagus di Depok |")).toBeLessThan(
      md.indexOf("## 3. Mengapa"),
    );
    expect(md.indexOf("| Situs | Dikutip ChatGPT |")).toBeLessThan(
      md.indexOf("## 5. Apa kata AI"),
    );
  });

  it("a one-row table the writer wrote does not stand in for the question table", () => {
    const r = rakitLaporan(
      kasus,
      naskah({
        "naskah-1": JAWAB["naskah-1"].replace(
          "[[tabel:pertanyaan]]",
          "| Pertanyaan | ChatGPT |\n|---|---|\n| klinik gigi bagus di Depok | 1 dari 2 |",
        ),
      }),
    );
    // Code's whole table is there, with every question.
    expect(r.markdown).toContain("| jam buka Klinik Contoh Depok |");
    expect(r.markdown).toContain(
      "| Pertanyaan | ChatGPT | Ringkasan AI Google |",
    );
    expect(belumSiap(kasus, r.markdown)).toEqual([]);
  });

  it("is not ready with a section missing, a leftover marker or an internal key", () => {
    const tanpa6 = rakitLaporan(
      kasus,
      naskah({
        "naskah-5": "## 7. Hal-hal yang belum menjadi prioritas\n\nIklan.",
      }),
    );
    expect(belumSiap(kasus, tanpa6.markdown)).toEqual(["bagian 6 tidak ada"]);
    const bocor = rakitLaporan(
      kasus,
      naskah({
        "naskah-5": `${JAWAB["naskah-5"]}\n\nSisa [[catatan]] dan chatgpt.T1.sendiri serta [C-T1-1].`,
      }),
    );
    expect(belumSiap(kasus, bocor.markdown)).toEqual([
      "ada penanda [[…]] yang tertinggal",
      "ada kunci buku fakta yang tertinggal",
      "ada nomor bukti dalam kurung siku yang tertinggal",
    ]);
  });

  it("a run whose report lacks a part ends TERHENTI, and its text is kept under a name that says so", async () => {
    const h = await jalankan(
      bayar(
        palsu([], 0.01, (p) =>
          p.langkah === "naskah-5"
            ? "## 7. Hal-hal yang belum menjadi prioritas\n\nIklan."
            : p.langkah === "sunting-2"
              ? '{"ganti":[]}'
              : null,
        ),
      ),
    );
    expect(h.status).toBe("TERHENTI");
    expect(h.alasan).toEqual(["laporan belum lengkap: bagian 6 tidak ada"]);
    const out = tulisKeluaranResep(dir, h, new Date("2026-12-08T02:00:00Z"));
    expect(readdirSync(out)).toContain("laporan-BELUM-SIAP.md");
    expect(readdirSync(out)).not.toContain("laporan.md");
  });

  it("applies editor pairs loosely on spaces and quotation marks, and counts the ones that fail", () => {
    const r = terapkanPasangan(
      "ChatGPT menulis “Buka sampai 21.00” di dua jawaban.\nHarga  belum ada.",
      [
        {
          lama: 'menulis "Buka sampai 21.00" di',
          baru: 'menulis "Buka sampai 21.00" pada',
        },
        { lama: "Harga belum ada.", baru: "Harga belum tertulis." },
        { lama: "tidak ada di teks", baru: "x" },
        { lama: "a", baru: "b" },
      ],
    );
    expect(r.text).toBe(
      'ChatGPT menulis "Buka sampai 21.00" pada dua jawaban.\nHarga belum tertulis.',
    );
    expect(r).toMatchObject({ diterapkan: 2, longgar: 2 });
    expect(r.gagal).toEqual(["tidak ada di teks", "a"]);
  });
});

// ---- The rehearsal on the AC-07 export --------------------------------

const AC07 = "70bd8f53feca367a204fbf4fa5c35ef9";
const ac07 = join(FIXTURES, AC07);

describe.runIf(existsSync(join(ac07, "ask-chatgpt.json")))(
  "resep emas: gladi pada ekspor AC-07",
  () => {
    const k = muatKasus(ac07, AC07);

    it("the table sent to the investigator matches the fact book", () => {
      expect(masalahTabel(k)).toEqual([]);
      const tabel = tabelFakta(k);
      // Astra's example: cited in 3 of 5 answers, once left out.
      const h3 = tabel.slice(tabel.indexOf("**H3."), tabel.indexOf("**A1."));
      expect(h3).toContain("satudental.com 3 dari 5");
      expect(tabel).toContain(
        "| chatgpt.tanpa_nama.sendiri | ChatGPT menyebut klinik ini, pertanyaan tanpa nama | 15 dari 70 |",
      );
    });

    it("builds every prompt from raw data and code; every call fits", async () => {
      const h = await jalankanResep({
        kasus: k,
        mode: { jenis: "kering" },
        commit: "uji",
        bukuBelanja: buku(),
        folderJawaban: tmp("resep-jawaban-"),
      });
      expect(h.gladi).toEqual([]);
      expect(h.peringatan).toEqual([]);
      expect(h.baris.every((b) => b.status === "rencana")).toBe(true);
      for (const b of h.baris) {
        expect(b.harap, b.langkah).toBeLessThanOrEqual(b.maxTokens * GLADI.isi);
        expect(b.detik, b.langkah).toBeLessThanOrEqual(150);
      }
      const first = h.prompts[0].teks;
      expect(first).toContain("## BERKAS SARAN DARI KODE");
      expect(first).not.toContain("{{");
      // Code's sheet parts hold this clinic's own numbers.
      const kode = lembarKode(k);
      expect(kode.akhir).toContain(
        "ChatGPT menyebut Nirmala Dental di 15 dari 70 jawaban untuk pertanyaan tanpa nama, dan 7 dari 14 pertanyaan tanpa nama memunculkan Nirmala Dental.",
      );
      expect(kode.akhir).toContain("rating 4,8 dari 191 ulasan");
      expect(
        cekFakta({
          laporan: `${kode.awal}\n\n${kode.akhir}`,
          kasus: kasusUntukCek(k),
        }).tanda,
      ).toEqual([]);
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
      console.info(ringkasanResep(h));
    }, 120_000);
  },
);
