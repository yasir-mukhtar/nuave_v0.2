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
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

import { liveClinicProviders } from "../../src/lib/clinic-report/providers";
import { RULES_TEXT } from "../../src/lib/clinic-report/recipe-report";
import { GOLD_EXAMPLE } from "../../src/lib/clinic-report/recipe-texts";
import { cekFakta } from "../../src/lib/clinic-report/cek-fakta";
import { JENIS_BOLEH, kasusUntukCek, muatKasus } from "./kasus-ekspor";
import { belanjaSebelumnya } from "./lanjut-lokal";
import { FIXTURES } from "./load";
import {
  akhirJawaban,
  MAKS_TEMUAN,
  pilihanGambar,
  pilihRingkasan,
  TANPA_JANJI_SEBAB,
  ASAP_LEMBAR,
  ASAP_MAX_USD,
  ASAP_ORDER,
  bacaMs,
  bacaPasangan,
  bagianLembar,
  BAGIAN_NASKAH,
  CATATAN_KAKI,
  emasDasar,
  EMAS_SESUAI_ATURAN,
  emasTujuhBagian,
  jalankanAsap,
  jumlahTemuan,
  kodeBersih,
  masalahTigaHal,
  tutupTigaHal,
  modelNyata,
  pindaiPenyunting,
  rapikanPenanda,
  rencanaSah,
  SISTEM_PENYUNTING,
  tulisKeluaranAsap,
  tugasPenulis,
  folderAsap,
  folderJawaban,
  bahanPenyelidik,
  belumSiap,
  biayaDicatat,
  biayaSelesai,
  blokAkhir,
  batasMinimum,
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
  ambilKunci,
  jenisGagal,
  promptPenyunting,
  UKUR,
  type Jawaban,
  type ModelResep,
  type Panggilan,
} from "./resep-emas";

const orderId = process.env.CLINIC_RESEP_ORDER ?? "";

describe.runIf(!!process.env.CLINIC_RESEP && !process.env.CLINIC_RESEP_ASAP)(
  "npm run clinic:resep-emas",
  () => {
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
          kodeBersih(process.env.CLINIC_RESEP_KOTOR),
          "mode bayar ditolak: kode belum terbukti sama dengan satu commit (ada perubahan yang belum di-commit, atau perintah tidak dijalankan lewat npm run clinic:resep-emas)",
        ).toBe(true);
        // Both providers' keys, before anything is paid: the writer's is
        // first used many calls in.
        for (const key of [
          "NUAVE_ANTHROPIC_API_KEY",
          "CHEAPERINFERENCE_API_KEY",
        ])
          expect(
            process.env[key]?.trim(),
            `mode bayar ditolak: ${key} belum dipasang. Tidak ada yang dijalankan.`,
          ).toBeTruthy();
        // The runner's own wrapper: an answer with no proper end is a
        // technical failure there, never a finished answer.
        model = modelNyata(liveClinicProviders({ firecrawlKey: "" }));
      }
      const h = await jalankanResep({
        kasus,
        mode: model
          ? { jenis: "bayar", batasUsd: batas, model }
          : { jenis: "kering" },
        ulangTeknis: (process.env.CLINIC_RESEP_ULANG ?? "")
          .split(",")
          .map((x) => x.trim())
          .filter(Boolean),
        commit: `${process.env.CLINIC_RESEP_COMMIT ?? "tidak diketahui"}${process.env.CLINIC_RESEP_KOTOR === "1" ? " (ada perubahan yang belum di-commit)" : ""}`,
      });
      const out = tulisKeluaranResep(dir, h);
      console.info(`${ringkasanResep(h)}\nKeluaran: ${out}`);
      // The command prints this after the runner's own lines.
      if (process.env.CLINIC_RESEP_HASIL)
        writeFileSync(process.env.CLINIC_RESEP_HASIL, blokAkhir(h, out));
      if (h.mode === "bayar") {
        expect(h.dipakaiUsd).toBeLessThanOrEqual(batas);
        // The run ends with an explicit status; anything but a report that
        // is ready to read fails the command.
        expect(h.status, h.alasan.join("; ")).toMatch(/^SIAP DIBACA/);
      } else expect(h.gladi, "gladi gagal").toEqual([]);
    }, 3_600_000);
  },
);

describe.runIf(!!process.env.CLINIC_RESEP_ASAP)(
  "npm run clinic:resep-emas --asap (uji asap, bukan jalan yang dinilai)",
  () => {
    it("uji asap: one paid writer call from the sheet of 5 December", async () => {
      expect(orderId).toBe(ASAP_ORDER);
      expect(
        kodeBersih(process.env.CLINIC_RESEP_KOTOR),
        "uji asap ditolak: kode belum terbukti sama dengan satu commit (ada perubahan yang belum di-commit, atau perintah tidak dijalankan lewat npm run clinic:resep-emas)",
      ).toBe(true);
      expect(
        process.env.CHEAPERINFERENCE_API_KEY?.trim(),
        "uji asap ditolak: CHEAPERINFERENCE_API_KEY belum dipasang. Tidak ada yang dijalankan.",
      ).toBeTruthy();
      const kasus = muatKasus(resolve(join(FIXTURES, orderId)), orderId);
      const h = await jalankanAsap({
        kasus,
        lembar: readFileSync(resolve(ASAP_LEMBAR), "utf8"),
        penulis: modelNyata(liveClinicProviders({ firecrawlKey: "" })).penulis,
        commit: process.env.CLINIC_RESEP_COMMIT ?? "tidak diketahui",
      });
      const out = tulisKeluaranAsap(h);
      console.info(
        `${readFileSync(join(out, "ringkasan.md"), "utf8")}\nKeluaran: ${out}`,
      );
      if (process.env.CLINIC_RESEP_HASIL)
        writeFileSync(
          process.env.CLINIC_RESEP_HASIL,
          `\n${readFileSync(join(out, "ringkasan.md"), "utf8")}\n- Keluaran: ${out}\n`,
        );
      expect(h.usd).toBeLessThanOrEqual(ASAP_MAX_USD);
      expect(h.status, h.alasan).toBe("SELESAI");
    }, 600_000);
  },
);

// ---- A small made-up export -------------------------------------------

const ID = "0123456789abcdef0123456789abcdef";
const RACUN = "RACUN-JAWABAN-MODEL-TERSIMPAN";

/** How a made-up export differs from the plain one: the rounds per
 * question (default 2), and per stored ask a failed fetch (`gagal`), its
 * own time (`at`), or the row left out (`buang`). */
type OpsiEkspor = {
  putaran?: number;
  /** An AI Overview for a Google row ("T1-1"), by its text. */
  ringkasan?: (item: string) => string | undefined;
  ubah?: (
    kind: "ask-chatgpt" | "ask-google",
    item: string,
  ) => { gagal?: boolean; at?: string; buang?: boolean } | undefined;
};

function eksporKecil(opsi: OpsiEkspor = {}): string {
  const root = mkdtempSync(join(tmpdir(), "resep-emas-"));
  const dir = join(root, ID);
  mkdirSync(dir, { recursive: true });
  const at = "2026-12-01T02:00:00.000Z";
  const file = (
    kind: string,
    rows: Array<{ item?: string; body: unknown; at?: string }>,
  ) =>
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
            created_at: r.at ?? at,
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
    for (let r = 1; r <= (opsi.putaran ?? 2); r++)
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
  const asks = (
    kind: "ask-chatgpt" | "ask-google",
    rows: Array<{ item: string; body: unknown }>,
  ) =>
    rows.flatMap((row) => {
      const u = opsi.ubah?.(kind, row.item);
      if (u?.buang) return [];
      return [
        {
          ...row,
          ...(u?.gagal ? { body: { result: null } } : {}),
          ...(u?.at ? { at: u.at } : {}),
        },
      ];
    });
  file("ask-chatgpt", asks("ask-chatgpt", answers));
  file(
    "ask-google",
    asks(
      "ask-google",
      answers.map((a) => {
        const ai = opsi.ringkasan?.(a.item);
        return {
          item: a.item,
          body: {
            result: {
              items: ai ? [{ type: "ai_overview", markdown: ai }] : [],
            },
          },
        };
      }),
    ),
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

const HAL = [
  "Lengkapi halaman behel dengan harga",
  "Minta ulasan pasien behel di profil Google",
  "Tulis jam buka yang sama di situs dan profil",
];
const PELEMAH =
  "Yang melemahkan Hal 1: Senyum Dental juga tidak menulis harga di halamannya, tetapi tetap disebut.";
const ISI_HAL =
  "Isi pekerjaan ini ditulis panjang supaya pemeriksa kode melihat bahwa bagian ini tidak kosong: siapa yang mengerjakan, mengapa urutannya di situ, apa yang dikerjakan, dan cara memeriksanya sesudah selesai dikerjakan oleh tim.";
const JAWAB: Record<string, string> = {
  rencana:
    "**Terlihat di data.** Klinik disebut di sebagian jawaban.\n**Kerangka temuan.** Temuan 1. Contoh. Temuan 2. Contoh lain.\nMINTA: C-T1-1",
  "temuan-1":
    '## 8. Temuan\n\n### Temuan 1. Halaman behel tidak menulis harga\n\n**Yang kami lihat.**\n\n- Halaman behel memuat jenis behel [H-1].\n\n**Penilaian kami.** Dugaan kami, harga membantu.\n\n### Temuan 2. Senyum Dental disebut lebih sering\n\n**Yang kami lihat.**\n\n- Senyum Dental disebut di 2 dari 2 jawaban ChatGPT untuk "klinik gigi bagus di Depok" [hitungan].',
  pembanding:
    '## 4. Klinik yang kami periksa\n\n- Halaman behel menulis "Kami memasang behel metal dan keramik untuk remaja dan dewasa di Depok." [H-1]\n- Badan usaha tidak tercantum di halaman yang kami baca.\n\n## 7. Siapa yang disebut\n\nSenyum Dental disebut di 2 dari 2 jawaban ChatGPT untuk "klinik gigi bagus di Depok" [hitungan].\n\n**Pembanding yang halamannya kami baca.** Tidak ada halaman pesaing di paket bukti.',
  saran: `## 9. Tiga hal yang perlu dikerjakan\n\n${HAL.map((t, i) => `### Hal ${i + 1}. ${t}\n\n**Mengapa ${["pertama", "kedua", "ketiga"][i]}.** Lihat Temuan ${i === 0 ? 1 : 2}.${i === 0 ? ` ${PELEMAH}` : ""}\n\n**Yang dikerjakan:**\n- Kerjakan.\n\n**Cara memeriksa:**\n- Periksa.`).join("\n\n")}`,
  tutup:
    "## 10. Cek ulang\n\nAjukan lagi pertanyaannya.\n\n## 11. Hal-hal yang belum menjadi prioritas\n\n- Iklan.",
  cerita: `Judul laporan: ChatGPT menyebut Klinik Contoh di sebagian jawaban untuk pencarian klinik gigi di Depok.\n\n## 2. Cerita utama\n\nChatGPT menyebut Klinik Contoh di 1 dari 2 jawaban untuk "klinik gigi bagus di Depok" [hitungan]. Penilaian kami, halaman behel belum lengkap.\n\n**Tiga hal yang perlu dikerjakan, sesuai prioritasnya:**\n\n${HAL.map((t, i) => `${i + 1}. ${t}. Alasannya ada di bagian 9.`).join("\n")}`,
  "naskah-1": `# AI Visibility Report · Klinik Contoh · Depok\n\n## 1. Jawaban singkat\n\nChatGPT menyebut Klinik Contoh di 1 dari 2 jawaban untuk "klinik gigi bagus di Depok".\n\n**Pertama, ${HAL[0].toLowerCase()}.**\n\n**Kedua, ${HAL[1].toLowerCase()}.**\n\n**Ketiga, ${HAL[2].toLowerCase()}.**\n\n## 2. Posisi klinik Anda\n\n[[tabel:pertanyaan]]`,
  "naskah-2":
    "## 3. Mengapa hasilnya seperti ini\n\n### Temuan 1. Halaman behel tidak menulis harga\n\nHalaman behel memuat jenis behel.",
  "naskah-3":
    "### Temuan 2. Senyum Dental disebut lebih sering\n\nSenyum Dental disebut lebih sering.",
  "naskah-4":
    "## 4. Siapa yang disebut\n\n[[tabel:merek]]\n\n[[tabel:situs]]\n\n[[tabel:profil]]\n\n## 5. Apa kata AI tentang klinik Anda\n\nChatGPT menulis jam buka klinik.",
  "naskah-5": `## 6. Bagaimana meningkatkan posisi klinik Anda di mata AI\n\nLengkapi halaman behel.\n\n${HAL.map((t, i) => `### Hal ${i + 1}. ${t}\n\n${ISI_HAL}`).join("\n\n")}\n\n## 7. Hal-hal yang belum menjadi prioritas\n\nIklan belum menjadi prioritas.`,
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
    jeda: async () => {},
    plafonUsd: 20,
    ...extra,
  });
const bayar = (model: ModelResep, batasUsd = 20) =>
  ({ jenis: "bayar", batasUsd, model }) as const;

// Astra, PR #280 round 2 finding 1: paid mode, the smoke call and a retry
// come from this command's own flags, never from settings an earlier
// command left in the shell. The command runs for real on a made-up
// export, offline: every fetch and every outside connection is recorded
// and refused, and the keys are stand-ins.
describe.runIf(!process.env.CLINIC_RESEP)("resep emas: perintah", () => {
  const PERANGKAP = `const fs = require("node:fs");
const net = require("node:net");
const catat = (what) => fs.appendFileSync(process.env.UJI_JARINGAN_LOG, process.pid + " " + what + "\\n");
globalThis.fetch = async (input) => {
  catat("fetch " + String(input && input.url ? input.url : input));
  throw new Error("uji: panggilan jaringan ditolak");
};
const connect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...args) {
  const first = Array.isArray(args[0]) ? args[0][0] : args[0];
  const o = first && typeof first === "object" ? first : { port: first, host: args[1] };
  const host = o.host || "localhost";
  if (!o.path && !/^(?:localhost|127\\.|::1$)/.test(host)) {
    catat("connect " + host + ":" + o.port);
    throw new Error("uji: koneksi jaringan ditolak");
  }
  return connect.apply(this, args);
};
`;
  it.each([
    [
      "paid mode with a valid cap, a clean-code mark and a retry",
      {
        CLINIC_RESEP_BAYAR: "1",
        CLINIC_RESEP_BATAS_USD: "9",
        CLINIC_RESEP_KOTOR: "0",
        CLINIC_RESEP_ULANG: "rencana",
      },
    ],
    ["the smoke call", { CLINIC_RESEP_ASAP: "1" }],
  ])(
    "an old setting left in the shell (%s) never pays: no flag, zero provider calls, a dry rehearsal",
    (_nama, basi) => {
      const ekspor = eksporKecil();
      const alat = tmp("resep-perintah-");
      const perangkap = join(alat, "perangkap.cjs");
      const log = join(alat, "jaringan.log");
      writeFileSync(perangkap, PERANGKAP);
      const r = spawnSync(
        process.execPath,
        ["scripts/clinic-replay/resep-emas-cli.mjs", ID],
        {
          encoding: "utf8",
          timeout: 300_000,
          env: {
            PATH: process.env.PATH ?? "",
            HOME: process.env.HOME ?? alat,
            NODE_ENV: "test",
            ...basi,
            NUAVE_ANTHROPIC_API_KEY: "uji-bukan-kunci",
            CHEAPERINFERENCE_API_KEY: "uji-bukan-kunci",
            CLINIC_FIXTURES_DIR: dirname(ekspor),
            UJI_JARINGAN_LOG: log,
            NODE_OPTIONS: `--require ${perangkap}`,
            npm_config_update_notifier: "false",
          },
        },
      );
      const keluar = `${r.stdout}\n${r.stderr}`;
      expect(
        existsSync(log) ? readFileSync(log, "utf8") : "",
        "panggilan jaringan",
      ).toBe("");
      expect(r.status, keluar.slice(-3000)).toBe(0);
      expect(r.stdout).toContain("**Status: GLADI**");
      expect(r.stdout).toContain("- Gladi: lulus.");
      const jalan = readdirSync(join(ekspor, "resep-emas"));
      expect(jalan.filter((d) => /-(?:kering|bayar)$/.test(d))).toEqual([
        expect.stringMatching(/-kering$/),
      ]);
      expect(jalan).not.toContain("belanja.jsonl");
      expect(existsSync(join(ekspor, "resep-emas-asap"))).toBe(false);
    },
    300_000,
  );
});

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

  it("defines `label_tautan` by the rule of 7 December: a name as link text inside an answer sentence is a mention", () => {
    const tabel = tabelFakta(kasus);
    expect(tabel).toContain(
      "Nama yang ditulis sebagai teks tautan di dalam kalimat jawaban juga dihitung di sini.",
    );
    expect(tabel).toContain(
      "hanya di label tautan yang berdiri sendiri (rujukan sesudah kalimat selesai, atau baris sumber",
    );
    expect(tabel).not.toMatch(/hanya (?:di )?teks tautan/);
  });

  // Astra, PR #280 round 2 finding 2: a question whose every Google
  // search failed is unknown to the investigator as it is in the report,
  // never "tidak muncul" or "peta tidak tampil".
  it("a question whose five Google searches all failed reads as not fetched, in the investigator's table and in the report", () => {
    const k = muatKasus(
      eksporKecil({
        putaran: 5,
        ubah: (kind, item) =>
          kind === "ask-google" && item.startsWith("T1-")
            ? { gagal: true }
            : undefined,
      }),
      ID,
    );
    expect(k.book.facts["google.T1.tidak_terambil"]).toMatchObject({
      x: 5,
      y: 5,
    });
    const tabel = tabelFakta(k);
    expect(bahanPenyelidik(k).cached).toContain(tabel);
    expect(masalahTabel(k)).toEqual([]);
    const blok = (code: string) =>
      tabel
        .slice(tabel.indexOf(`**${code}.`))
        .split(/\n(?=\*\*[A-Z]\d+\. )/)[0];
    const google = (code: string) =>
      blok(code)
        .split("\n")
        .find((l) => l.startsWith("- Ringkasan AI Google"))!;
    expect(google("T1")).toBe(
      "- Ringkasan AI Google: tidak terambil (gagal diambil 5 dari 5): apakah Ringkasan AI Google atau peta muncul TIDAK DIKETAHUI, bukan tidak muncul.",
    );
    expect(blok("T1")).not.toMatch(
      /muncul tidak muncul|disebut tidak muncul|peta tidak tampil/,
    );
    // The named question's searches came back with no overview: that one
    // still reads as not shown.
    expect(google("N1")).toBe(
      "- Ringkasan AI Google: muncul 0 dari 5 pencarian; disebut tidak muncul; peta tampil 0 dari 5; klinik ini di peta (peta tidak tampil).",
    );
    // T1 is the only unnamed question: its group is unknown as well.
    const a = tabel.slice(tabel.indexOf("### A."), tabel.indexOf("### B."));
    expect(a).toContain(
      "| google.tanpa_nama.sendiri | Ringkasan AI Google menyebut klinik ini, pertanyaan tanpa nama | tidak terambil |",
    );
    expect(a).not.toMatch(/google\.tanpa_nama[^\n]*tidak muncul/);
    const b = tabel.slice(tabel.indexOf("### B."), tabel.indexOf("### C."));
    expect(b).toContain(
      "- Ringkasan AI Google, tanpa nama, merek disebut [kunci `google.tanpa_nama.merek:<nama>`]: tidak terambil",
    );
    expect(tabel).toContain(
      'nilainya tertulis "tidak terambil": hasilnya TIDAK DIKETAHUI',
    );
    // The report says the same.
    const r = rakitLaporan(k, naskah());
    expect(r.markdown).toContain(
      "| klinik gigi bagus di Depok | 1 dari 5 jawaban | tidak terambil |",
    );
    expect(r.markdown).toContain(
      "| **Semua pertanyaan tanpa nama klinik** | **1 dari 5 jawaban** | **tidak terambil** |",
    );
    expect(r.markdown).toContain(
      "tidak bisa kami lihat untuk pertanyaan yang tidak menyebut nama klinik, karena semua 5 pencariannya gagal diambil",
    );
    expect(r.markdown).not.toMatch(
      /\| klinik gigi bagus di Depok \|[^\n]*tidak muncul/,
    );
    // The same for ChatGPT: a question with no answer back is unknown.
    const c = tabelFakta(
      muatKasus(
        eksporKecil({
          putaran: 5,
          ubah: (kind, item) =>
            kind === "ask-chatgpt" && item.startsWith("T1-")
              ? { gagal: true }
              : undefined,
        }),
        ID,
      ),
    );
    expect(c).toContain(
      "- ChatGPT: tidak terambil (gagal diambil 5 dari 5): apakah jawabannya menyebut klinik ini TIDAK DIKETAHUI, bukan tidak disebut.",
    );
    expect(c).toContain(
      "| chatgpt.tanpa_nama.sendiri | ChatGPT menyebut klinik ini, pertanyaan tanpa nama | tidak terambil |",
    );
  });

  // Review 111 K3 (M36, M37): the days come from both engines' rows, in
  // Jakarta time.
  it("reads the days the answers were taken from both engines, in Jakarta time", () => {
    expect(kasus.hariTanya).toEqual(["1 Desember 2026"]);
    const google = muatKasus(
      eksporKecil({
        ubah: (kind, item) =>
          kind === "ask-google" && item === "T1-2"
            ? { at: "2026-12-02T03:00:00.000Z" }
            : undefined,
      }),
      ID,
    );
    expect(google.hariTanya).toEqual(["1 Desember 2026", "2 Desember 2026"]);
    // 17:30 UTC on 1 December is 00:30 on 2 December in Jakarta.
    const malam = muatKasus(
      eksporKecil({
        ubah: (kind, item) =>
          kind === "ask-chatgpt" && item === "N1-2"
            ? { at: "2026-12-01T17:30:00.000Z" }
            : undefined,
      }),
      ID,
    );
    expect(malam.hariTanya).toEqual(["1 Desember 2026", "2 Desember 2026"]);
    const tiga = muatKasus(
      eksporKecil({
        ubah: (kind, item) =>
          item === "N1-2"
            ? {
                at:
                  kind === "ask-google"
                    ? "2026-12-03T01:00:00.000Z"
                    : "2026-12-01T17:30:00.000Z",
              }
            : undefined,
      }),
      ID,
    );
    expect(tiga.hariTanya).toEqual([
      "1 Desember 2026",
      "2 Desember 2026",
      "3 Desember 2026",
    ]);
    expect(rakitLaporan(tiga, naskah()).markdown).toContain(
      "Jawaban diambil dari 1 Desember 2026 sampai 3 Desember 2026.",
    );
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
    const tugas = bagianLembar(JAWAB.rencana)
      .map((b) => b.tugas)
      .join("\n");
    expect(tugas).not.toMatch(/Data laporan|Lampiran A/);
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
    // The rehearsal sizes the run for a plan of nine findings: three
    // findings calls; the summary comes after the findings, the
    // comparison and the jobs.
    const n = URUTAN.indexOf("naskah-1");
    expect(h.baris.map((b) => b.langkah)).toEqual([
      "rencana",
      "temuan-1",
      "temuan-2",
      "temuan-3",
      "pembanding",
      "saran",
      "tutup",
      "cerita",
      "koreksi-lembar",
      ...URUTAN.slice(n),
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
    // Only the first investigator call writes the cache (the material
    // here is small; the AC-07 rehearsal checks the price of it).
    const penyelidik = h.baris.filter((b) => b.peran === "penyelidik");
    expect(
      penyelidik.slice(1).every((b) => b.tembolok === penyelidik[0].tembolok),
    ).toBe(true);
    // The cost to finish: every call, one retry on the costliest, and
    // the brake that still lets the last call's worst case in.
    const b = biayaSelesai(h);
    expect(b.ulangLangkah).toBe(
      [...h.baris].sort((x, y) => y.perkiraanUsd - x.perkiraanUsd)[0].langkah,
    );
    expect(b.harapDenganUlang).toBeCloseTo(b.harap + b.ulang);
    // The two caps: a clean run, and one retry of the costliest call.
    const rem = batasMinimum(h);
    let spent = 0;
    let bersih = 0;
    for (const r of h.baris) {
      bersih = Math.max(bersih, spent + r.terburukUsd);
      spent += r.perkiraanUsd;
    }
    expect(rem.bersih).toBeCloseTo(Math.ceil(bersih * 100) / 100, 2);
    expect(rem.ulang).toBeGreaterThan(rem.bersih);
    expect(rem.ulangLangkah).toBe(b.ulangLangkah);
    // With money already on the book, both rise by it.
    expect(batasMinimum({ ...h, priorUsd: 1 }).bersih).toBeCloseTo(
      rem.bersih + 1,
      2,
    );
    const md = ringkasanResep(h);
    expect(md).toContain("Gladi lulus");
    expect(md).toContain("(a) jalan bersih");
    expect(md).toContain("(b) dengan satu pengulangan teknis");
    expect(md).toContain("satu pengulangan teknis pada panggilan termahal");
  });

  it("dry with stored answers: the fresh-run cost writes the cache once, the remaining cost and the brake stay as they were (#278 N3)", async () => {
    // A fresh rehearsal: the fresh-run price is the row's own.
    const fresh = await jalankan({ jenis: "kering" });
    for (const b of fresh.baris) {
      expect(b.segar.perkiraanUsd, b.langkah).toBeCloseTo(b.perkiraanUsd, 10);
      expect(b.segar.terburukUsd, b.langkah).toBeCloseTo(b.terburukUsd, 10);
    }
    // The answers of a paid run on this commit stored: a rehearsal reads
    // the investigator's (the writer's prompts follow the rehearsed sheet
    // correction, so they are not the stored ones).
    const folder = tmp("resep-jawaban-");
    await jalankan(bayar(palsu([], 0.01)), { folderJawaban: folder });
    const h = await jalankan({ jenis: "kering" }, { folderJawaban: folder });
    const penyelidik = h.baris.filter((b) => b.peran === "penyelidik");
    expect(
      penyelidik
        .filter((b) => !b.bersyarat)
        .every((b) => b.status === "tersimpan"),
    ).toBe(true);
    // Only the first cached call writes the cache in a fresh run; the
    // later ones read it, so they cost less than the cold price the
    // remaining-cost rows keep.
    expect(penyelidik[0].segar.perkiraanUsd).toBeCloseTo(
      penyelidik[0].perkiraanUsd,
      10,
    );
    for (const b of penyelidik.slice(1))
      expect(b.segar.perkiraanUsd, b.langkah).toBeLessThan(b.perkiraanUsd);
    // The minimum caps keep the cold price of every row still to pay
    // (108b N5, F9b and F9d): rows whose fresh-run price is half their
    // own give the same caps, which are the ones counted by hand.
    const dingin = (rows: typeof h.baris) => {
      let spent = h.priorUsd;
      let bersih = 0;
      for (const b of rows.filter(
        (x) => x.coba === 1 && x.status !== "tersimpan",
      )) {
        bersih = Math.max(bersih, spent + b.terburukUsd);
        spent += b.perkiraanUsd;
      }
      return Math.ceil(bersih * 100 - 1e-9) / 100;
    };
    const separuh = {
      ...h,
      baris: h.baris.map((b) => ({
        ...b,
        status: b.status === "tersimpan" ? ("rencana" as const) : b.status,
        segar: {
          perkiraanUsd: b.perkiraanUsd / 2,
          terburukUsd: b.terburukUsd / 2,
        },
      })),
    };
    expect(batasMinimum(separuh).bersih).toBe(dingin(separuh.baris));
    expect(batasMinimum(separuh)).toEqual(
      batasMinimum({
        ...separuh,
        baris: separuh.baris.map((b) => ({
          ...b,
          segar: {
            perkiraanUsd: b.perkiraanUsd,
            terburukUsd: b.terburukUsd,
          },
        })),
      }),
    );
    expect(batasMinimum(h).bersih).toBe(dingin(h.baris));
    const biaya = biayaSelesai(h);
    expect(biaya.harap).toBeCloseTo(
      h.baris.reduce((s, b) => s + b.segar.perkiraanUsd, 0),
      10,
    );
    expect(biaya.harap).toBeLessThan(
      h.baris.reduce((s, b) => s + b.perkiraanUsd, 0),
    );
    expect(biaya.sisaHarap).toBeCloseTo(
      h.baris
        .filter((b) => b.status !== "tersimpan")
        .reduce((s, b) => s + b.perkiraanUsd, 0),
      10,
    );
    // The block the command prints at the end.
    const blok = blokAkhir(h, "/keluaran/uji");
    expect(blok).toContain("## STATUS PROSES");
    expect(blok).toContain("- **Status: GLADI**");
    expect(blok).toContain(
      `- Biaya satu jalan penuh dari awal: perkiraan USD ${biaya.harap.toFixed(4)}`,
    );
    expect(blok).toContain("- Gladi: lulus.");
    expect(blok.trimEnd().endsWith("- Keluaran: /keluaran/uji")).toBe(true);
  });

  it("paid: the brake before each call keeps the cold price when the cache has gone cold, though a fresh run would read it (108b N5, F9c)", async () => {
    // Each reading of the clock is an hour on, so the cache is never warm
    // when a call is checked.
    let t = Date.parse("2026-12-10T00:00:00Z");
    const now = () => (t += 60 * 60_000);
    // A first paid run gives the second investigator call's two prices.
    const lihat = await jalankan(bayar(palsu([], 0.01)), { now });
    const [pertama, kedua] = lihat.baris.filter(
      (b) => b.peran === "penyelidik",
    );
    expect(pertama.langkah).toBe(URUTAN[0]);
    expect(kedua.segar.terburukUsd).toBeLessThan(kedua.terburukUsd);
    // A cap the rehearsal lets through, and a first call so dear that
    // only the fresh-run price of the second would still fit.
    const cap = batasMinimum(await jalankan({ jenis: "kering" })).bersih;
    const mahal = cap - (kedua.terburukUsd + kedua.segar.terburukUsd) / 2;
    expect(mahal).toBeGreaterThan(0);
    const asked: string[] = [];
    const h = await jalankan(
      bayar(
        palsu(asked, 0.01, (p) =>
          p.langkah === pertama.langkah
            ? {
                text: JAWAB[p.langkah],
                costUsd: mahal,
                meta: { outputTokens: 1234, stop: "end_turn" },
              }
            : null,
        ),
        cap,
      ),
      { now, plafonUsd: cap },
    );
    expect(asked).toEqual([pertama.langkah]);
    expect(h.baris.find((b) => b.langkah === kedua.langkah)?.status).toBe(
      "ditolak",
    );
    expect(h.alasan.join(" ")).toContain(`rem: ${kedua.langkah} ditolak`);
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
    expect(md).toContain(
      "| Pertanyaan | Disebut di ChatGPT | Disebut di Ringkasan AI Google* |",
    );
    expect(md).toContain(
      "| Klinik | Disebut di ChatGPT | Disebut di Ringkasan AI Google* |",
    );
    expect(md).toContain("| Situs | Dikutip ChatGPT |");
    // The founder's shape: the date line, the box before section 1, and
    // one appendix; no Lampiran A or B.
    expect(md).toContain("\n\nAudit 1 Desember 2026\n\n");
    expect(md.indexOf("## Cara kerja audit ini")).toBeLessThan(
      md.indexOf("## 1. Jawaban singkat"),
    );
    expect(md).toContain(
      "## Lampiran. Pertanyaan dan jawaban lengkap, per putaran",
    );
    expect(md).not.toMatch(/Lampiran [AB]\b/);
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
    expect(asked.indexOf("koreksi-lembar")).toBe(asked.indexOf("cerita") + 1);
    expect(koreksi).toContain("buku fakta mencatat 1 dari 2");
    expect(h.koreksi).toEqual({
      tanda: 1,
      diterapkan: 1,
      gagal: [],
      jalan: true,
    });
    expect(h.lembar).toContain('di 1 dari 2 jawaban untuk "klinik gigi bagus');
    expect(h.lembar).not.toContain(
      'di 2 dari 2 jawaban untuk "klinik gigi bagus',
    );
    expect(h.status).toBe("SIAP DIBACA");
  });

  it("a correction that fails twice, or whose pairs do not apply, never ends the run", async () => {
    const salah = (p: Panggilan) =>
      p.langkah === "cerita"
        ? JAWAB.cerita.replace("1 dari 2", "2 dari 2")
        : null;
    // Unreadable twice: the sheet as written goes on, and the summary says so.
    const asked: string[] = [];
    const h = await jalankan(
      bayar(
        palsu(asked, 0.01, (p) =>
          p.langkah === "koreksi-lembar" ? "Maaf, saya tidak bisa." : salah(p),
        ),
      ),
    );
    expect(asked.filter((l) => l === "koreksi-lembar")).toHaveLength(2);
    expect(h.status).toBe("SIAP DIBACA");
    expect(h.alasan).toEqual([]);
    expect(h.koreksi).toMatchObject({ tanda: 1, diterapkan: 0, jalan: false });
    expect(h.lembar).toContain('di 2 dari 2 jawaban untuk "klinik gigi bagus');
    expect(h.peringatan.join(" ")).toContain("KOREKSI LEMBAR TIDAK JALAN");
    const md = ringkasanResep(h);
    expect(md).toContain("Koreksi lembar: TIDAK JALAN");
    expect(asked).toContain("naskah-1");
    // A pair that is not in the sheet: nothing changes, recorded.
    const g = await jalankan(
      bayar(
        palsu([], 0.01, (p) =>
          p.langkah === "koreksi-lembar"
            ? '{"ganti":[{"lama":"kalimat yang tidak ada di lembar","baru":"x"}]}'
            : salah(p),
        ),
      ),
    );
    expect(g.status).toBe("SIAP DIBACA");
    expect(g.koreksi).toEqual({
      tanda: 1,
      diterapkan: 0,
      gagal: ["kalimat yang tidak ada di lembar"],
      jalan: true,
    });
    expect(ringkasanResep(g)).toContain("lembar asli dipakai di tempat itu");
    // A call that throws twice (after sending): the same.
    const t = await jalankan(
      bayar(
        palsu([], 0.01, (p) =>
          p.langkah === "koreksi-lembar"
            ? new Error("socket hang up")
            : salah(p),
        ),
      ),
    );
    expect(t.status).toBe("SIAP DIBACA");
    expect(t.koreksi?.jalan).toBe(false);
  });

  it("refuses before sending when the worst case passes the cap", async () => {
    const asked: string[] = [];
    const book = buku();
    const h = await jalankan(bayar(palsu(asked, 0.9), 6), {
      bukuBelanja: book,
    });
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
      jalankan(bayar(palsu(asked, 0.9), 6), { bukuBelanja: book }),
    ).rejects.toThrow(/rem akan menolak langkah/);
    expect(asked).toHaveLength(n);
  });

  it("books the worst case when the provider's cost is not a number of at least zero, so the brake never sees NaN", async () => {
    for (const bad of [Number.NaN, Infinity, -0.5, undefined, null, "0.1"])
      expect(biayaDicatat(bad, 0.42)).toBe(0.42);
    expect(biayaDicatat(0, 0.42)).toBe(0);
    expect(biayaDicatat(0.0123, 0.42)).toBe(0.0123);
    // Every answer reports NaN: each call is booked at its worst case, and
    // the brake refuses before the cap is passed (with NaN on the book it
    // never would).
    const asked: string[] = [];
    const book = buku();
    const h = await jalankan(bayar(palsu(asked, Number.NaN), 5), {
      bukuBelanja: book,
    });
    expect(Number.isFinite(h.dipakaiUsd)).toBe(true);
    const called = h.baris.filter((b) => b.status === "dipanggil");
    expect(called.length).toBeGreaterThan(0);
    for (const b of called) expect(b.usd).toBe(b.terburukUsd);
    expect(h.baris.at(-1)!.status).toBe("ditolak");
    expect(h.dipakaiUsd).toBeLessThanOrEqual(5);
    expect(asked.length).toBeLessThan(URUTAN.length);
    for (const line of readFileSync(book, "utf8").trim().split("\n"))
      expect(Number.isFinite((JSON.parse(line) as { usd: number }).usd)).toBe(
        true,
      );
    expect(belanjaSebelumnya(book)).toBeCloseTo(h.dipakaiUsd, 6);
    expect(h.peringatan.join(" ")).toContain("bukan angka yang sah");
  });

  it("pays only when the command proved the code clean: CLINIC_RESEP_KOTOR exactly 0 (#278 N5)", () => {
    expect(kodeBersih("0")).toBe(true);
    // Run directly, without the command, the variable is missing: refused.
    for (const v of [undefined, "", "1", " 0", "false", "no"])
      expect(kodeBersih(v), String(v)).toBe(false);
  });

  it("refuses a cap that is not a number, and a second paid process; holds a cap above USD 9.00 to 9.00", async () => {
    await expect(jalankan(bayar(palsu([], 0), Number.NaN))).rejects.toThrow(
      /Batas USD tidak sah/,
    );
    // A lock held by a live process refuses the run.
    const book = buku();
    writeFileSync(
      `${book}.lock`,
      `${process.pid} ${new Date().toISOString()}\n`,
    );
    const asked: string[] = [];
    await expect(
      jalankan(bayar(palsu(asked, 0.01)), { bukuBelanja: book }),
    ).rejects.toThrow(/Jalan bayar lain/);
    expect(asked).toEqual([]);
    // A lock left by a dead process, or older than the longest run, is
    // cleared with a notice.
    const mati = buku();
    writeFileSync(`${mati}.lock`, `99999999 ${new Date().toISOString()}\n`);
    const lanjut = await jalankan(bayar(palsu([], 0.01)), {
      bukuBelanja: mati,
    });
    expect(lanjut.peringatan[0]).toMatch(
      /^kunci lama dibersihkan .*proses 99999999 sudah tidak berjalan/,
    );
    expect(lanjut.status).toBe("SIAP DIBACA");
    expect(existsSync(`${mati}.lock`)).toBe(false);
    const tua = `${buku()}.lock`;
    writeFileSync(tua, `${process.pid} 2026-12-01T00:00:00.000Z\n`);
    expect(ambilKunci(tua)).toMatch(/lebih tua dari 3 jam/);
    // Without a test ceiling the cap is held to MAX_USD, whatever is asked.
    const held = await jalankan(bayar(palsu([], 0.01), 50), {
      plafonUsd: undefined,
    }).then(
      (h) => h.capUsd,
      (e: Error) => Number(/batas sekarang USD ([\d.]+)/.exec(e.message)?.[1]),
    );
    expect(held).toBe(MAX_USD);
    expect(MAX_USD).toBe(9);
    // The smoke call keeps its own cap.
    expect(ASAP_MAX_USD).toBe(0.1);
    // The command takes 9.00 and refuses more (checked before anything
    // runs, from the command's own source).
    const cli = readFileSync(
      resolve("scripts/clinic-replay/resep-emas-cli.mjs"),
      "utf8",
    );
    expect(cli).toContain("!(n > 0 && n <= 9)");
  });

  it("reads the spend book again once it holds the lock, and decides on that (#278 N1)", async () => {
    // Another paid run ends while this one rehearses, before it takes the
    // lock: its spend lands on the book after the first read. Simulated by
    // writing that spend when the rehearsal first reads the case.
    const race = (book: string, usd: number) => {
      let done = false;
      const k = { ...kasus };
      Object.defineProperty(k, "orderId", {
        get() {
          if (!done) {
            done = true;
            writeFileSync(
              book,
              `${JSON.stringify({ id: "lain#1", status: "kirim", langkah: "rencana", usd, at: "2026-12-10T00:00:00.000Z" })}\n${JSON.stringify({ id: "lain#1", status: "selesai", usd, at: "2026-12-10T00:00:01.000Z" })}\n`,
            );
          }
          return kasus.orderId;
        },
      });
      return k;
    };
    // The spend now leaves no room: refused before any call, lock freed.
    const asked: string[] = [];
    const book = buku();
    await expect(
      jalankan(bayar(palsu(asked, 0.01)), {
        kasus: race(book, 19.9),
        bukuBelanja: book,
      }),
    ).rejects.toThrow(/rem akan menolak langkah/);
    expect(asked).toEqual([]);
    expect(existsSync(`${book}.lock`)).toBe(false);
    // With room left, the run counts what the other run spent.
    const book2 = buku();
    const h = await jalankan(bayar(palsu([], 0.01)), {
      kasus: race(book2, 1.5),
      bukuBelanja: book2,
    });
    expect(h.priorUsd).toBeCloseTo(1.5, 6);
    expect(belanjaSebelumnya(book2)).toBeCloseTo(1.5 + h.dipakaiUsd, 6);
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
    // same counter: two tries of that call, never four. The draft is
    // whole, so the report is still assembled, and says the editor did
    // not run.
    const edit: string[] = [];
    const tanpa = await jalankan(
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
    expect(tanpa.penyunting).toBe("tidak jalan");
    expect(tanpa.peringatan.join(" ")).toContain(
      "PENYUNTING TIDAK JALAN: sunting-1: gangguan teknis 2 kali (jawaban tidak terbaca)",
    );
    expect(tanpa.laporan!.markdown).toContain("Lengkapi halaman behel.");
    // Ready, but the founder is told before he reads that no edit went in.
    expect(tanpa.status).toBe("SIAP DIBACA (TANPA PENYUNTING)");
    const md = ringkasanResep(tanpa);
    expect(md).toContain("PENYUNTING TIDAK JALAN");
    expect(md.indexOf("## STATUS PROSES")).toBeLessThan(
      md.indexOf("| Langkah"),
    );
    expect(md).toContain(
      "- Penyunting: TIDAK JALAN; tidak ada pasangan diterapkan",
    );
    expect(md).toContain("yang Anda baca adalah naskah penulis apa adanya");
    // Both halves ran but changed nothing: the same status.
    const kosong = await jalankan(
      bayar(
        palsu([], 0.01, (p) =>
          p.langkah === "sunting-2" ? '{"ganti":[]}' : null,
        ),
      ),
    );
    expect(kosong.penyunting).toBe("selesai");
    expect(kosong.status).toBe("SIAP DIBACA (TANPA PENYUNTING)");
    expect(ringkasanResep(kosong)).toContain("- Penyunting: kedua paruh jalan");
    // The second half failing keeps the first half's pairs.
    const separuh = await jalankan(
      bayar(
        palsu([], 0.01, (p) =>
          p.langkah === "sunting-1"
            ? '{"ganti":[{"lama":"## 1. Jawaban singkat","baru":"## 1. Jawaban singkat "}]}'
            : p.langkah === "sunting-2"
              ? { text: "", costUsd: 0.01, cut: true }
              : null,
        ),
      ),
    );
    expect(separuh.penyunting).toBe("separuh");
    expect(separuh.pasangan!.diterapkan).toBe(1);
    expect(separuh.status).toBe("SIAP DIBACA");
  });

  it("a failure before anything is billed is not booked; a failure after sending is", async () => {
    expect(
      jenisGagal(Object.assign(new Error("Overloaded"), { status: 529 })),
    ).toMatchObject({ gratis: true, tunggu: true });
    expect(
      jenisGagal(Object.assign(new Error("rate"), { status: 429 })),
    ).toMatchObject({ gratis: true, tunggu: true });
    expect(
      jenisGagal(Object.assign(new Error("unauthorized"), { status: 401 })),
    ).toMatchObject({ gratis: true, tunggu: false });
    expect(
      jenisGagal(new Error("NUAVE_ANTHROPIC_API_KEY is not configured.")),
    ).toMatchObject({ gratis: true });
    expect(
      jenisGagal(new Error("Cheaper Inference answered 403.")),
    ).toMatchObject({ gratis: true });
    expect(
      jenisGagal(
        Object.assign(new TypeError("fetch failed"), {
          cause: { code: "ECONNREFUSED" },
        }),
      ),
    ).toMatchObject({ gratis: true, tunggu: true });
    // The 240-second abort, a 500, a dropped stream: may have been billed.
    expect(
      jenisGagal(
        Object.assign(new Error("The operation was aborted due to timeout"), {
          name: "TimeoutError",
        }),
      ),
    ).toMatchObject({ gratis: false });
    expect(
      jenisGagal(new Error("Cheaper Inference answered 500.")),
    ).toMatchObject({ gratis: false });
    expect(
      jenisGagal(Object.assign(new Error("request timeout"), { status: 408 })),
    ).toMatchObject({ gratis: false });

    // An overloaded provider on the plan, then an answer: USD 0 booked for
    // the failed try, and a pause before the retry.
    const book = buku();
    const jeda: number[] = [];
    const asked: string[] = [];
    const h = await jalankan(
      bayar(
        palsu(asked, 0.01, (p, n) =>
          p.langkah === "rencana" && n === 1
            ? Object.assign(new Error("Overloaded"), { status: 529 })
            : null,
        ),
      ),
      {
        bukuBelanja: book,
        jeda: async (ms) => {
          jeda.push(ms);
        },
      },
    );
    expect(asked.slice(0, 2)).toEqual(["rencana", "rencana"]);
    expect(jeda).toEqual([25_000]);
    expect(h.baris[0]).toMatchObject({ status: "gagal", usd: 0 });
    expect(h.baris[0].catatan).toContain(
      "gagal sebelum ada yang ditagih (USD 0)",
    );
    expect(h.dipakaiUsd).toBeCloseTo(0.01 * URUTAN.length);
    expect(belanjaSebelumnya(book)).toBeCloseTo(0.01 * URUTAN.length);
    expect(h.status).toBe("SIAP DIBACA");
    // A failure after sending is booked at the worst case, twice.
    const book2 = buku();
    const stop = await jalankan(
      bayar(
        palsu([], 0.01, (p) =>
          p.langkah === "rencana"
            ? Object.assign(new Error("aborted"), { name: "TimeoutError" })
            : null,
        ),
      ),
      { bukuBelanja: book2 },
    );
    expect(stop.status).toBe("TERHENTI");
    expect(belanjaSebelumnya(book2)).toBeCloseTo(
      stop.baris[0].terburukUsd + stop.baris[1].terburukUsd,
    );
    expect(stop.baris[0].catatan).toContain("teks sebagian, kalau ada, hilang");
  });

  it("a refusal is a failed call, never a finished answer", async () => {
    const asked: string[] = [];
    const h = await jalankan(
      bayar(
        palsu(asked, 0.01, (p, n) =>
          p.langkah === "cerita" && n === 1
            ? {
                text: "Judul laporan: setengah jadi",
                costUsd: 0.01,
                meta: { stop: "refusal" },
              }
            : null,
        ),
      ),
    );
    expect(asked.filter((l) => l === "cerita")).toHaveLength(2);
    expect(h.baris.find((b) => b.langkah === "cerita")!.catatan).toContain(
      "refusal",
    );
    expect(h.lembar).not.toContain("setengah jadi");
    expect(h.status).toBe("SIAP DIBACA");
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
    expect(stop.alasan.join(" ")).toMatch(/naskah-3: gangguan teknis 2 kali/);
    expect(stop.laporan).toBeNull();
    const out = tulisKeluaranResep(dir, stop, new Date("2026-12-08T01:00:00Z"));
    expect(readdirSync(out)).not.toContain("laporan.md");
    expect(readFileSync(join(out, "ringkasan.md"), "utf8")).toContain(
      "Status: TERHENTI",
    );
    const spent = belanjaSebelumnya(book);
    // The same commit, started again: the step that failed twice gets no
    // fresh tries on its own.
    const lagi: string[] = [];
    const tahan = await jalankan(bayar(palsu(lagi, 0.01)), {
      folderJawaban: folder,
      bukuBelanja: book,
    });
    expect(lagi).toEqual([]);
    expect(tahan.status).toBe("TERHENTI");
    expect(tahan.alasan.join(" ")).toContain(
      "naskah-3: sudah gagal teknis 2 kali pada commit ini. Untuk mencobanya lagi, jalankan dengan --ulang-teknis naskah-3",
    );
    // With the flag: only what is not finished is asked, and it is said.
    const second: string[] = [];
    const h = await jalankan(bayar(palsu(second, 0.01)), {
      folderJawaban: folder,
      bukuBelanja: book,
      ulangTeknis: ["naskah-3"],
    });
    expect(second).toEqual(URUTAN.slice(URUTAN.indexOf("naskah-3")));
    expect(
      h.baris.filter((b) => b.status === "tersimpan").map((b) => b.langkah),
    ).toEqual(URUTAN.slice(0, URUTAN.indexOf("naskah-3")));
    expect(h.peringatan.join(" ")).toContain(
      "dicoba lagi karena --ulang-teknis naskah-3",
    );
    expect(ringkasanResep(h)).toContain("--ulang-teknis naskah-3");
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

const naskah = (ubah: Record<string, string> = {}) =>
  URUTAN.filter((l) => l.startsWith("naskah"))
    .map((l) => ubah[l] ?? JAWAB[l])
    .join("\n\n");

describe("resep emas: siap dibaca atau terhenti", () => {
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
    // The writer's table is dropped; code's whole table is there, once,
    // with every question.
    expect(r.catatanRakit.join(" ")).toContain(
      "tabel pertanyaan buatan penulis (3 baris) dibuang",
    );
    expect(r.markdown).not.toContain("| Pertanyaan | ChatGPT |\n");
    expect(r.markdown.split("| klinik gigi bagus di Depok |").length - 1).toBe(
      1,
    );
    expect(r.markdown).toContain("| jam buka Klinik Contoh Depok |");
    expect(r.markdown).toContain(
      "| Pertanyaan | Disebut di ChatGPT | Disebut di Ringkasan AI Google* |",
    );
    // The writer's table with the old heads is the writer's too.
    const lama = rakitLaporan(
      kasus,
      naskah({
        "naskah-1": JAWAB["naskah-1"].replace(
          "[[tabel:pertanyaan]]",
          "| Pertanyaan | ChatGPT | Ringkasan AI Google |\n|---|---|---|\n| klinik gigi bagus di Depok | 1 dari 2 | tidak muncul |",
        ),
      }),
    );
    expect(lama.markdown).not.toContain(
      "| Pertanyaan | ChatGPT | Ringkasan AI Google |",
    );
    expect(belumSiap(kasus, lama.markdown)).toEqual([]);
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
      "ada tanda dalam kurung siku yang tertinggal",
    ]);
    // A table that survives next to code's, or a code table twice, is
    // not ready either.
    const siap = rakitLaporan(kasus, naskah()).markdown;
    expect(belumSiap(kasus, siap)).toEqual([]);
    expect(
      belumSiap(
        kasus,
        siap.replace(
          "## 3. Mengapa",
          "| Kode | Pertanyaan | Disebut di ChatGPT |\n|---|---|---|\n| T1 | klinik gigi bagus di Depok | 1 dari 2 |\n\n## 3. Mengapa",
        ),
      ),
    ).toEqual(["tabel pertanyaan ganda: tabel buatan penulis masih ada"]);
    expect(
      belumSiap(
        kasus,
        siap.replace(
          "## 5. Apa kata AI",
          "| Situs | Dikutip ChatGPT |\n|---|---|\n\n## 5. Apa kata AI",
        ),
      ),
    ).toEqual(["tabel situs dari kode ada 2 kali"]);
    expect(
      belumSiap(
        kasus,
        siap.replace("Iklan belum", "Iklan [Profil Google, kode] belum"),
      ),
    ).toEqual(["ada tanda dalam kurung siku yang tertinggal"]);
  });

  it("strips every internal tag from the sheet, and a section 8 the writer adds", () => {
    const forWriter = lembarUntukPenulis(
      "Rating 4,8 dari 191 ulasan [Profil Google, kode].\nDikutip di 5 jawaban [C-A2-1 sampai C-A2-5, H-12].\nFDC disebut [kode, C-T1-1] dan [hitungan].\n[[tabel:merek]]\nChatGPT menulis [Awal sorotan] biasa.",
    );
    expect(forWriter).toBe(
      "Rating 4,8 dari 191 ulasan.\nDikutip di 5 jawaban.\nFDC disebut dan.\n[[tabel:merek]]\nChatGPT menulis [Awal sorotan] biasa.",
    );
    const r = rakitLaporan(
      kasus,
      `${naskah()}\n\n## 8. Cara kerja dan batasnya\n\nKarangan penulis tentang cara kerja.`,
    );
    expect(r.markdown).not.toContain("Karangan penulis");
    expect(r.catatanRakit.join(" ")).toContain("bagian 8");
    expect(belumSiap(kasus, r.markdown)).toEqual([]);
    // The editor sees the gold example it is told to respect.
    const sunting = promptPenyunting({
      writerSheet: "lembar",
      draft: "draf",
      bagian: "draf",
      ke: 1,
      dari: 2,
      hasDecision: true,
    });
    expect(sunting.startsWith("CONTOH EMAS")).toBe(true);
    expect(sunting).toContain(EMAS_MENANG);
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

  // Review 111 K1: the hold on a box heading left inside a section
  // reaches a real run, and the report is still written.
  it("a run whose writer left a box heading inside a section ends TERHENTI, and its text is kept under a name that says so", async () => {
    const h = await jalankan(
      bayar(
        palsu([], 0.01, (p) =>
          p.langkah === "naskah-5"
            ? `${JAWAB["naskah-5"]}\n\n## Cara kerja dan batasnya\n\nKami mengajukan 99 pertanyaan.`
            : null,
        ),
      ),
    );
    expect(h.status).toBe("TERHENTI");
    expect(h.alasan).toEqual([
      'laporan belum lengkap: judul kotak "Cara kerja" buatan penulis di dalam bagian 7 dibuang kode, teks di bawahnya masih ada: periksa',
    ]);
    const out = tulisKeluaranResep(dir, h, new Date("2026-12-08T03:00:00Z"));
    expect(readdirSync(out)).toContain("laporan-BELUM-SIAP.md");
    expect(readdirSync(out)).not.toContain("laporan.md");
    expect(readFileSync(join(out, "laporan-BELUM-SIAP.md"), "utf8")).toContain(
      "Kami mengajukan 99 pertanyaan.",
    );
  });

  // Review 111 K3 (M06): the long-box hold reaches a real run.
  it("a run whose writer's box before section 1 took more than a box holds ends TERHENTI", async () => {
    const siap = rakitLaporan(kasus, naskah()).markdown;
    const kotakKode = siap.slice(
      siap.indexOf("## Cara kerja audit ini"),
      siap.indexOf("## 1. Jawaban singkat"),
    );
    const h = await jalankan(
      bayar(
        palsu([], 0.01, (p) =>
          p.langkah === "naskah-1"
            ? JAWAB["naskah-1"].replace(
                "## 1. Jawaban singkat",
                `## Cara kerja audit ini\n\n${"Kalimat karangan. ".repeat(kotakKode.length / 10)}\n\n## 1. Jawaban singkat`,
              )
            : null,
        ),
      ),
    );
    expect(h.status).toBe("TERHENTI");
    expect(h.alasan).toHaveLength(1);
    expect(h.alasan[0]).toMatch(
      /^laporan belum lengkap: teks yang dibuang bersama kotak "Cara kerja" buatan penulis \(\d+ karakter\) lebih panjang dari kotak kode \(\d+ karakter\)$/,
    );
    expect(h.laporan!.kotakDibuang).toBeGreaterThan(kotakKode.trim().length);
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

// ---- Round 2: order of calls, prompts, dirty answers, the stream -----

/** A recorded Cheaper Inference stream: two chunks of text, then the
 * connection closes; `finish` adds the closing chunk a finished answer
 * has. */
function rekamanAliran(finish: string | null): Response {
  const lines = [
    'data: {"choices":[{"delta":{"content":"## 1. Jawaban singkat\\n\\nChatGPT menyebut Klinik Contoh di sebagian "}}]}',
    'data: {"choices":[{"delta":{"content":"jawaban, dan untuk pertanyaan tanpa nama klinik ini jarang mun"}}]}',
    ...(finish
      ? [
          `data: {"choices":[{"delta":{},"finish_reason":"${finish}"}],"usage":{"prompt_tokens":100,"completion_tokens":20,"cost":0.0004}}`,
          "data: [DONE]",
        ]
      : []),
  ];
  const bytes = new TextEncoder().encode(`${lines.join("\n\n")}\n\n`);
  return new Response(
    new ReadableStream({
      start(c) {
        c.enqueue(bytes);
        c.close();
      },
    }),
    { status: 200, headers: { "content-type": "text/event-stream" } },
  );
}

describe("resep emas: putaran 2", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("the summary is written last, from the findings, the comparison, the jobs and the asked full texts, and goes to the front", async () => {
    const prompts = new Map<string, string>();
    const h = await jalankan(
      bayar(
        palsu([], 0.01, (p) => {
          prompts.set(p.langkah, p.user);
          return null;
        }),
      ),
    );
    expect(h.status, h.alasan.join("; ")).toBe("SIAP DIBACA");
    const urut = URUTAN.slice(0, URUTAN.indexOf("naskah-1"));
    expect(urut).toEqual([
      "rencana",
      "temuan-1",
      "pembanding",
      "saran",
      "tutup",
      "cerita",
    ]);
    // The findings lean on the plan's outline, never on a summary.
    const temuan = prompts.get("temuan-1")!;
    expect(temuan).toContain("Kerangka temuan");
    expect(temuan).not.toContain("Cerita utama");
    expect(temuan).toContain("Kerangka Anda berisi 2 temuan");
    // The summary call gets the evidence that weakens job 1, the asked
    // full texts, and the three jobs in the order of section 9.
    const cerita = prompts.get("cerita")!;
    expect(cerita).toContain(PELEMAH);
    expect(cerita).toContain("Teks utuh yang Anda minta");
    expect(cerita).toContain("=== C-T1-1 (teks utuh) ===");
    expect(cerita).toContain("### Temuan 2.");
    expect(cerita).toContain("## 7. Siapa yang disebut");
    const at = HAL.map((t) =>
      cerita.lastIndexOf(`Hal ${HAL.indexOf(t) + 1}. ${t}`),
    );
    expect(at.every((x) => x > 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(cerita).toContain("dalam urutan yang sama");
    expect(cerita).toContain("melemahkan dugaan itu atau alasan Hal 1");
    expect(cerita).toContain("Satu hal melemahkan dugaan ini.");
    expect(cerita).toContain("Paragraf pertama menjawab keputusan");
    expect(cerita).toContain('"Gambar tiruan: G-…"');
    // Assembled at the front of the sheet.
    const lembar = h.lembar!;
    expect(lembar.indexOf("Judul laporan:")).toBeLessThan(
      lembar.indexOf("## 3. Ringkasan AI Google"),
    );
    expect(lembar.indexOf("## 2. Cerita utama")).toBeLessThan(
      lembar.indexOf("## 8. Temuan"),
    );
    expect(
      lembar.indexOf(
        "**Tiga hal yang perlu dikerjakan, sesuai prioritasnya:**",
      ),
    ).toBeLessThan(lembar.indexOf("## 4. Klinik yang kami periksa"));
  });

  it("the findings calls follow the plan's outline: none forced, none dropped", () => {
    const plan = (n: number) =>
      `**Kerangka temuan.**\n${Array.from({ length: n }, (_, i) => `Temuan ${i + 1}. Judul.`).join("\n")}\nMINTA: tidak ada`;
    for (const [n, calls] of [
      [1, 1],
      [3, 1],
      [4, 2],
      [5, 2],
      [6, 2],
      [7, 3],
      [8, 3],
    ] as const) {
      expect(jumlahTemuan(plan(n))).toBe(n);
      const t = bagianLembar(plan(n)).filter((b) =>
        b.langkah.startsWith("temuan"),
      );
      expect(t, `${n} temuan`).toHaveLength(calls);
      const last = t[t.length - 1].tugas;
      // The last call ends at the outline's last finding.
      expect(last).toContain(`Temuan ${n} saja`);
      expect(t.map((b) => b.tugas).join("\n")).not.toContain(
        "tidak ada temuan lagi",
      );
    }
    // Five to eight; a ninth is cut at eight, and the run says so.
    expect(PROMPT_RENCANA).toContain("Lima sampai delapan judul");
    expect(PROMPT_RENCANA).toContain("lebih sedikit dan lebih kuat lebih baik");
    expect(MAKS_TEMUAN).toBe(8);
    expect(jumlahTemuan(plan(9))).toBe(8);
    expect(bagianLembar(plan(5)).map((b) => b.langkah)).toEqual([
      "temuan-1",
      "temuan-2",
      "pembanding",
      "saran",
      "tutup",
      "cerita",
    ]);
  });

  it("the mock-up shows the investigator's pick, or code's when the pick is missing or not an overview that showed", async () => {
    // The small export has no AI Overview: add one that shows.
    const k2 = {
      ...kasus,
      book: {
        ...kasus.book,
        evidence: {
          ...kasus.book.evidence,
          "G-T1-2": {
            ...kasus.book.evidence["G-T1-1"],
            id: "G-T1-2",
            status: "terambil" as const,
          },
        },
      },
    };
    expect(pilihanGambar(k2, ["x\n\nGambar tiruan: G-T1-2"])).toEqual({
      id: "G-T1-2",
      oleh: "penyelidik",
    });
    const salah = pilihanGambar(k2, ["Gambar tiruan: C-T1-1"]);
    expect(salah).toMatchObject({ oleh: "kode" });
    expect(salah.id).toBe(pilihRingkasan(k2));
    expect(salah.catatan).toContain('"C-T1-1" bukan Ringkasan AI Google');
    expect(pilihanGambar(k2, ["tanpa baris"]).catatan).toContain(
      "tidak menulis baris Gambar tiruan",
    );
    // The line never reaches the sheet; the sheet names the pick.
    const lembar = susunLembar(k2, [
      JAWAB["temuan-1"],
      `${JAWAB.cerita}\n\nGambar tiruan: G-T1-2`,
    ]);
    expect(lembar).not.toContain("Gambar tiruan: G-T1-2");
    expect(lembar).toContain("Gambar tiruan memakai jawaban G-T1-2");
    // A paid run records who picked, in the summary.
    const h = await jalankan(
      bayar(
        palsu([], 0.01, (p) =>
          p.langkah === "cerita"
            ? `${JAWAB.cerita}\n\nGambar tiruan: G-N1-1`
            : null,
        ),
      ),
    );
    expect(h.gambar).toMatchObject({ oleh: "kode" });
    expect(ringkasanResep(h)).toContain("- Gambar tiruan Ringkasan AI Google:");
    expect(ringkasanResep(h)).toContain("dipilih kode");
    expect(ringkasanResep(h)).toContain("- Penutup bagian 1: ditulis penulis.");
    expect(ringkasanResep(h)).toContain("- Koreksi lembar: tidak dipanggil");
  });

  // Review 111 K10: one quote style in the report, the straight one of
  // the box and the writing rules.
  it("the mock-up's heading quotes the search with straight quotes, as the box does", () => {
    const k = muatKasus(
      eksporKecil({
        ringkasan: (item) =>
          item === "T1-1"
            ? "Klinik Contoh dan Senyum Dental sering disebut."
            : undefined,
      }),
      ID,
    );
    const r = rakitLaporan(
      k,
      naskah({
        "naskah-1": JAWAB["naskah-1"].replace(
          "\n\n**Pertama,",
          "\n\nRingkasan AI Google adalah kotak jawaban AI di Google.\n\n**Pertama,",
        ),
      }),
      "G-T1-1",
    );
    expect(r.markdown).toContain(
      '> **Ringkasan AI Google** untuk pencarian "klinik gigi bagus di Depok"',
    );
    const depan = r.markdown.slice(0, r.markdown.indexOf("\n## Lampiran."));
    expect(depan).not.toMatch(/[“”]/);
  });

  it("every role is told the writing rules win over the gold example, shape included, and not to promise a cause", () => {
    // The founder, 10 December 2026: his comments win; the gold example
    // only fills what they leave open.
    expect(EMAS_MENANG).toContain(
      "Bila aturan menulis dan contoh emas berbeda, aturan menulis yang menang, juga untuk bentuk laporan.",
    );
    for (const bentuk of [
      'baris "Audit <tanggal>"',
      'pembuka "Laporan ini menjawab empat hal."',
      'kotak "Cara kerja audit ini"',
      "urutan dan judul bagian",
      "satu lampiran",
    ])
      expect(EMAS_MENANG).toContain(bentuk);
    expect(EMAS_MENANG).toContain(
      "jadi ia hanya diikuti untuk hal yang tidak diatur aturan menulis",
    );
    expect(EMAS_MENANG).toContain(
      "Fakta dan angka tidak pernah diambil dari contoh emas.",
    );
    expect(EMAS_MENANG).not.toMatch(/contoh emas yang menang/i);
    // Rule 11 of the investigator: the shape rules are the writer's; the
    // sheet keeps its own frame and numbering (108b N8).
    expect(SISTEM_PENYELIDIK).toContain(
      `11. ${EMAS_MENANG} Aturan tentang bentuk laporan itu untuk penulis. Lembar temuan yang Anda tulis tetap memakai kerangka lembar temuan, dengan urutan dan nomor bagiannya sendiri seperti yang diminta di tiap langkah, misalnya "## 10. Cek ulang".`,
    );
    expect(SISTEM_PENYELIDIK).toContain("# Kerangka lembar temuan");
    expect(SISTEM_PENYELIDIK).toContain("10. **Cek ulang**");
    expect(SISTEM_PENYELIDIK).toContain(
      "tiru caranya untuk hal yang tidak diatur aturan menulis",
    );
    for (const b of BAGIAN_NASKAH) {
      const t = tugasPenulis(b.tugas, "");
      expect(t).toContain(EMAS_MENANG);
      expect(t).toContain(TANPA_JANJI_SEBAB);
      expect(t).not.toContain("contoh emas yang menang.");
    }
    const sunting = promptPenyunting({
      writerSheet: "lembar",
      draft: "DRAF-UTUH bagian satu. DRAF-UTUH bagian dua.",
      bagian: "DRAF-UTUH bagian dua.",
      ke: 2,
      dari: 2,
      hasDecision: true,
    });
    expect(sunting).toContain(EMAS_MENANG);
    expect(sunting).toContain(TANPA_JANJI_SEBAB);
    expect(sunting).toContain(
      "Setiap pelanggaran aturan menulis boleh Anda betulkan, termasuk pelanggaran bentuk",
    );
    expect(sunting).not.toContain("bentuk yang mengikuti contoh emas jangan");
    expect(sunting).toContain(
      "acuan untuk hal yang tidak diatur aturan menulis, bukan sumber fakta",
    );
    expect(sunting).toContain("Selaraskan istilah dan nada");
    // The whole draft, read-only, then the half to edit.
    expect(sunting).toContain(
      "LAPORAN UTUH (hanya untuk dibaca; jangan menyunting bagian di luar paruh 2):\n\nDRAF-UTUH bagian satu. DRAF-UTUH bagian dua.",
    );
    expect(sunting.indexOf("LAPORAN UTUH")).toBeLessThan(
      sunting.indexOf("LAPORAN, paruh 2 dari 2"),
    );
    // Hedging is limited.
    expect(SISTEM_PENYELIDIK).toContain(
      "paling banyak sekali per temuan dan sekali per alasan tiap hal, tidak pernah pada fakta yang terlihat",
    );
  });

  it("each writer call gets the whole sheet and every earlier part", async () => {
    const seen = new Map<string, string>();
    await jalankan(
      bayar(
        palsu([], 0.01, (p) => {
          seen.set(p.langkah, p.user);
          return null;
        }),
      ),
    );
    const n5 = seen.get("naskah-5")!;
    expect(n5).toContain("=== lembar-temuan.md ===");
    expect(n5).toContain("## 8. Temuan");
    for (const l of ["naskah-1", "naskah-2", "naskah-3", "naskah-4"])
      expect(n5).toContain(JAWAB[l].trim().split("\n")[0]);
  });

  it("a plan without its request line is a failed call, never a plan that silently asks for nothing", async () => {
    expect(rencanaSah("**Kerangka temuan.** Temuan 1. A.\nMINTA: C-T1-1")).toBe(
      true,
    );
    expect(
      rencanaSah("**Kerangka temuan.** Temuan 1. A.\nMINTA: tidak ada"),
    ).toBe(true);
    // Cut before its last line.
    expect(
      rencanaSah("**Kerangka temuan.** Temuan 1. A.\n**Pertanyaan yang"),
    ).toBe(false);
    const asked: string[] = [];
    const h = await jalankan(
      bayar(
        palsu(asked, 0.01, (p) =>
          p.langkah === "rencana"
            ? "**Kerangka temuan.** Temuan 1. Contoh.\n**Pertanyaan yang masih"
            : null,
        ),
      ),
    );
    expect(asked).toEqual(["rencana", "rencana"]);
    expect(h.status).toBe("TERHENTI");
    expect(h.alasan[0]).toContain("jawaban tidak terbaca");
    expect(PROMPT_RENCANA).toContain('tulis "MINTA: tidak ada"');
  });

  it("the prompts agree with each other: seven sections, evidence numbers only in the sheet, an editor without source checks", () => {
    // (a) The gold example the writer and the editor see ends at section 7.
    const emas = emasTujuhBagian();
    expect(emas).not.toMatch(/^## 8\. Cara kerja/m);
    expect(emas).not.toMatch(/^8\. Cara kerja dan batasnya$/m);
    expect(emas).toMatch(/^## 7\. /m);
    expect(dasarPenulis("lembar")).toContain(emas);
    expect(dasarPenulis("lembar")).not.toContain(
      "## 8. Cara kerja dan batasnya",
    );
    for (const b of BAGIAN_NASKAH) {
      const t = tugasPenulis(b.tugas, "");
      expect(t).toContain("tujuh bagian bernomor 1 sampai 7");
      expect(t).toContain("[[tabel:profil]]");
    }
    // The investigator's example is the seven-section one too; its own
    // sheet frame is unchanged.
    expect(SISTEM_PENYELIDIK).toContain(emas);
    expect(SISTEM_PENYELIDIK).not.toContain("## 8. Cara kerja dan batasnya");
    expect(SISTEM_PENYELIDIK).toContain("=== KERANGKA LEMBAR TEMUAN ===");
    // (c) Evidence numbers: written in the sheet, stripped for the writer.
    expect(SISTEM_PENYELIDIK).toContain("Nomor bukti dalam kurung siku");
    expect(SISTEM_PENYELIDIK).not.toContain("tanpa tanda rujukan");
    const temuan = bagianLembar("Temuan 1.\nMINTA: tidak ada")[0].tugas;
    expect(temuan).toContain("nomor bukti dalam kurung siku");
    expect(lembarUntukPenulis("- Fakta [C-H3-2].\n- Halaman [H-4].")).toBe(
      "- Fakta.\n- Halaman.",
    );
    // (d) The editor is not asked to check source pages or to recount.
    for (const t of [
      SISTEM_PENYUNTING,
      pindaiPenyunting(),
      promptPenyunting({
        writerSheet: "lembar",
        draft: "draf",
        bagian: "draf",
        ke: 1,
        dari: 1,
        hasDecision: false,
      }),
    ]) {
      expect(t).not.toContain("cari angka itu di");
      expect(t).not.toContain("Hitung ulang");
    }
    expect(pindaiPenyunting()).toContain("15. Jangan menyuruh klinik");
    expect(RULES_TEXT).toContain("Hitung ulang");
  });

  it("READY holds section 6 to three real jobs and the profile table; length, wording and a fourth heading are reader notes", () => {
    const r = rakitLaporan(kasus, naskah());
    const siap = r.markdown;
    expect(belumSiap(kasus, siap)).toEqual([]);
    expect(r.catatanRakit.join(" ")).not.toContain("catatan untuk pembaca");
    // Hard: section 6 emptied, heading kept.
    const a = siap.indexOf("## 6. ");
    const b = siap.indexOf("## 7. ");
    const kosong = `${siap.slice(0, a)}## 6. Bagaimana meningkatkan posisi klinik Anda di mata AI\n\n${siap.slice(b)}`;
    expect(belumSiap(kasus, kosong)).toEqual([
      "bagian 6 memuat 0 hal yang perlu dikerjakan, bukan tiga",
    ]);
    // Hard: fewer than three, or a heading with nothing under it.
    const dua = naskah({
      "naskah-5": JAWAB["naskah-5"].replace(
        /### Hal 3\.[\s\S]*?(?=\n## 7\.)/,
        "",
      ),
    });
    expect(belumSiap(kasus, rakitLaporan(kasus, dua).markdown)).toEqual([
      "bagian 6 memuat 2 hal yang perlu dikerjakan, bukan tiga",
    ]);
    expect(masalahTigaHal(siap.replace(ISI_HAL, ""))).toEqual([
      "Hal 1 di bagian 6 tidak berisi apa pun",
    ]);
    // A note, not a failure: a short job, a fourth heading, jobs named
    // in another order in section 1.
    const tipis = rakitLaporan(
      kasus,
      naskah({ "naskah-5": JAWAB["naskah-5"].replace(ISI_HAL, "Kerjakan.") }),
    );
    expect(belumSiap(kasus, tipis.markdown)).toEqual([]);
    expect(tipis.catatanRakit).toContain(
      "catatan untuk pembaca: isi Hal 1 di bagian 6 pendek (9 karakter)",
    );
    const empat = rakitLaporan(
      kasus,
      naskah({
        "naskah-5": JAWAB["naskah-5"].replace(
          "\n\n## 7.",
          `\n\n### Hal 4. Pasang iklan\n\n${ISI_HAL}\n\n## 7.`,
        ),
      }),
    );
    expect(belumSiap(kasus, empat.markdown)).toEqual([]);
    expect(empat.catatanRakit.join(" ")).toContain(
      'bagian 6 memuat 4 judul hal, bukan tiga ("Pasang iklan" di luar tiga yang pertama)',
    );
    const tukar = naskah({
      "naskah-1": JAWAB["naskah-1"]
        .replace(`**Kedua, ${HAL[1].toLowerCase()}.**`, "@@2")
        .replace(
          `**Ketiga, ${HAL[2].toLowerCase()}.**`,
          `**Ketiga, ${HAL[1].toLowerCase()}.**`,
        )
        .replace("@@2", `**Kedua, ${HAL[2].toLowerCase()}.**`),
    });
    const t = rakitLaporan(kasus, tukar);
    expect(belumSiap(kasus, t.markdown)).toEqual([]);
    expect(t.catatanRakit).toEqual(
      expect.arrayContaining([
        `catatan untuk pembaca: bagian 1, hal kedua, tampak menyebut Hal 3 dari bagian 6 (Hal 2: "${HAL[1]}")`,
      ]),
    );
    // Hard: the profile table is code's, and required.
    const lines = siap.split("\n");
    const i = lines.indexOf(
      "| Klinik | Rating | Jumlah ulasan | Jam buka Senin |",
    );
    expect(i).toBeGreaterThan(0);
    let j = i;
    while (lines[j + 1]?.startsWith("|")) j += 1;
    expect(
      belumSiap(
        kasus,
        [...lines.slice(0, i), ...lines.slice(j + 1)].join("\n"),
      ),
    ).toEqual(["tabel profil dari kode tidak ada"]);
    // The gold example's own heading ("### Pekerjaan 1.") counts too.
    expect(
      masalahTigaHal(siap.replace(/### Hal (\d)\./g, "### Pekerjaan $1.")),
    ).toEqual([]);
  });

  it("closes section 1 with the three job titles when the writer did not name them, and says so", () => {
    const tanpaTutup = naskah({
      "naskah-1": JAWAB["naskah-1"].replace(
        /\*\*(?:Pertama|Kedua|Ketiga), [^\n]*\n\n/g,
        "",
      ),
    });
    const r = rakitLaporan(kasus, tanpaTutup);
    expect(belumSiap(kasus, r.markdown)).toEqual([]);
    expect(r.catatanRakit.join(" ")).toContain(
      "kode menambah satu baris penutup",
    );
    const satu = r.markdown.slice(
      r.markdown.indexOf("## 1. "),
      r.markdown.indexOf("## 2. "),
    );
    expect(satu).toContain(
      `**Tiga hal yang perlu dikerjakan, sesuai prioritasnya:** Pertama, lengkapi halaman behel dengan harga. Kedua, minta ulasan pasien behel di profil Google. Ketiga, tulis jam buka yang sama di situs dan profil.`,
    );
    // Nothing is added when section 1 names all three already.
    const sudah = rakitLaporan(kasus, naskah());
    expect(sudah.markdown).not.toContain(
      "**Tiga hal yang perlu dikerjakan, sesuai prioritasnya:**",
    );
    // "Jangan tambahkan harga" does not name "Tambahkan harga": code adds
    // its line, and no hard check depends on that wording.
    const lawan = naskah({
      "naskah-1": JAWAB["naskah-1"].replace(
        `**Pertama, ${HAL[0].toLowerCase()}.**`,
        "**Pertama, jangan lengkapi halaman behel dengan harga.**",
      ),
    });
    const l = rakitLaporan(kasus, lawan);
    expect(belumSiap(kasus, l.markdown)).toEqual([]);
    expect(l.catatanRakit.join(" ")).toContain(
      "kode menambah satu baris penutup",
    );
    expect(l.catatanRakit.join(" ")).toContain(
      "bagian 1, hal pertama, tampak tidak sama dengan judul mana pun di bagian 6",
    );
    expect(
      tutupTigaHal(
        "## 1. Jawaban singkat\n\nJangan tambahkan harga.\n\n## 6. Cara\n\n### Hal 1. Tambahkan harga\n\nisi\n\n### Hal 2. Minta ulasan\n\nisi\n\n### Hal 3. Samakan jam buka\n\nisi\n",
      ).ditambah,
    ).toBe(true);
  });

  it("reads dirty pairs as a real model writes them, for the correction and the editor", () => {
    const want = [{ lama: "di 2 dari 2 jawaban", baru: "di 1 dari 2 jawaban" }];
    const fenced =
      '```json\n{"ganti":[{"lama":"di 2 dari 2 jawaban","baru":"di 1 dari 2 jawaban"}]}\n```';
    expect(bacaPasangan(fenced)).toEqual(want);
    const curly =
      "Berikut perbaikannya:\n```\n{“ganti”:[{“lama”: “di 2 dari 2 jawaban”, “baru”: “di 1 dari 2 jawaban”},]}\n```";
    expect(bacaPasangan(curly)).toEqual(want);
    // Curly marks inside a value stay.
    expect(
      bacaPasangan(
        '{"ganti":[{"lama":"menulis “Buka” di","baru":"menulis “Buka sampai 21.00” di"}]}',
      ),
    ).toEqual([
      { lama: "menulis “Buka” di", baru: "menulis “Buka sampai 21.00” di" },
    ]);
    expect(bacaPasangan("Tidak ada yang perlu diganti.")).toBeNull();
    // A pair with double spaces and straight quotes applies to curly ones.
    const r = terapkanPasangan(
      "ChatGPT menulis “Buka sampai 21.00” di  dua jawaban.",
      [
        {
          lama: 'menulis "Buka sampai 21.00" di dua',
          baru: "menulis jam buka di dua",
        },
      ],
    );
    expect(r.text).toBe("ChatGPT menulis jam buka di dua jawaban.");
  });

  it("puts every table marker as code knows it, however the writer or a pair wrote it", () => {
    expect(
      rapikanPenanda(
        "A\n[[table: questions]]\nB [[Tabel: Merek]] [[tabel:situs]]\n[tabel:profil]\n\\[\\[tabel:pertanyaan\\]\\]\n[[tabel:lain]]",
      ),
    ).toBe(
      "A\n\n[[tabel:pertanyaan]]\n\nB\n\n[[tabel:merek]]\n\n[[tabel:situs]]\n\n[[tabel:profil]]\n\n[[tabel:pertanyaan]]\n\n[[tabel:lain]]",
    );
    const r = rakitLaporan(
      kasus,
      naskah({
        "naskah-1": JAWAB["naskah-1"].replace(
          "[[tabel:pertanyaan]]",
          "[[table: questions]]",
        ),
        "naskah-4": JAWAB["naskah-4"]
          .replace(
            "[[tabel:merek]]\n\n[[tabel:situs]]",
            "[[Tabel: Merek]] [[tabel: situs]]",
          )
          .replace("[[tabel:profil]]", "[tabel profil]"),
      }),
    );
    expect(r.catatanRakit.filter((c) => c.includes("penanda"))).toEqual([]);
    expect(belumSiap(kasus, r.markdown)).toEqual([]);
  });

  it("a correction answer in a fence with curly quotes still applies, and keeps the sheet's markers", async () => {
    const h = await jalankan(
      bayar(
        palsu([], 0.01, (p) => {
          if (p.langkah === "cerita")
            return JAWAB.cerita.replace("1 dari 2", "2 dari 2");
          if (p.langkah === "koreksi-lembar")
            return "```json\n{“ganti”:[{“lama”:“di 2 dari 2 jawaban untuk “klinik gigi bagus”,“baru”:“di 1 dari 2 jawaban untuk “klinik gigi bagus”}]}\n```";
          return null;
        }),
      ),
    );
    expect(h.koreksi).toEqual({
      tanda: 1,
      diterapkan: 1,
      gagal: [],
      jalan: true,
    });
    for (const nama of ["pertanyaan", "merek", "situs", "profil"])
      expect(h.lembar).toContain(`\n[[tabel:${nama}]]\n`);
    expect(h.status).toBe("SIAP DIBACA");
  });

  it("an answer whose stream closed without a finish reason is a technical failure, through the real stream reader", async () => {
    const asked: string[] = [];
    let finish: string | null = null;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => rekamanAliran(finish)),
    );
    const live = liveClinicProviders({ firecrawlKey: "" });
    const nyata = modelNyata(live);
    const fake = palsu(asked, 0.01);
    const folder = tmp("resep-jawaban-");
    const h = await jalankan(
      bayar({
        ...fake,
        penulis: async (p) => (asked.push(p.langkah), nyata.penulis(p)),
      }),
      { folderJawaban: folder },
    );
    expect(asked.filter((l) => l === "naskah-1")).toHaveLength(2);
    expect(asked).not.toContain("naskah-2");
    expect(h.status).toBe("TERHENTI");
    expect(h.alasan[0]).toContain("naskah-1: gangguan teknis 2 kali");
    expect(h.alasan[0]).toContain(
      "aliran jawaban berakhir tanpa tanda selesai",
    );
    // Kept on disk, never as a finished answer.
    const saved = readdirSync(folder).filter((f) => f.includes("naskah-1"));
    expect(saved).toHaveLength(2);
    expect(saved.every((f) => f.endsWith("-TERPOTONG.json"))).toBe(true);
    const one = JSON.parse(readFileSync(join(folder, saved[0]), "utf8"));
    expect(one.cut).toBe(true);
    expect(one.text).toContain("jarang mun");
    expect(one.meta.stop).toBeNull();
    // The same recording with its finish chunk is a finished answer.
    expect(
      akhirJawaban(
        await nyata.penulis({
          langkah: "naskah-1",
          peran: "penulis",
          user: "x",
          maxTokens: 100,
          timeoutMs: 1_000,
        }),
      ),
    ).toBe("putus");
    finish = "stop";
    const done = await nyata.penulis({
      langkah: "naskah-1",
      peran: "penulis",
      user: "x",
      maxTokens: 100,
      timeoutMs: 1_000,
    });
    expect(akhirJawaban(done)).toBe("selesai");
    expect(done.costUsd).toBeCloseTo(0.0004);
    finish = "length";
    expect(
      akhirJawaban(
        await nyata.penulis({
          langkah: "naskah-1",
          peran: "penulis",
          user: "x",
          maxTokens: 100,
          timeoutMs: 1_000,
        }),
      ),
    ).toBe("terpotong");
  });

  it("the smoke call: one writer call from a given sheet, its own folder and cap, never read by the recipe", async () => {
    const seen: string[] = [];
    const judged = await jalankan(
      bayar(
        palsu([], 0.01, (p) => {
          if (p.langkah === "naskah-1") seen.push(p.user);
          return null;
        }),
      ),
    );
    const folder = tmp("resep-asap-");
    const calls: Panggilan[] = [];
    const h = await jalankanAsap({
      kasus,
      lembar: judged.lembar!,
      commit: "uji",
      folder,
      penulis: async (p) => {
        calls.push(p);
        return {
          text: `${JAWAB["naskah-1"].replace("[[tabel:pertanyaan]]", "[[table: questions]]")}`,
          costUsd: 0.004,
          meta: { stop: "stop", outputTokens: 900 },
        };
      },
    });
    expect(calls).toHaveLength(1);
    expect(calls[0].langkah).toBe("asap-naskah-1");
    // The very prompt the judged run sends for naskah-1.
    expect(calls[0].user).toBe(seen[0]);
    expect(h.status).toBe("SELESAI");
    expect(h.terburukUsd).toBeLessThanOrEqual(ASAP_MAX_USD);
    expect(h.penanda).toEqual({
      mentah: ["[[table: questions]]"],
      dirapikan: ["[[tabel:pertanyaan]]"],
    });
    expect(belanjaSebelumnya(join(folder, "belanja.jsonl"))).toBeCloseTo(0.004);
    const out = tulisKeluaranAsap(h, new Date("2026-12-08T03:00:00Z"));
    expect(out.startsWith(folder)).toBe(true);
    expect(readFileSync(join(out, "ringkasan.md"), "utf8")).toContain(
      "BUKAN bagian dari jalan yang dinilai",
    );
    expect(folderAsap(ID)).not.toBe(folderJawaban(ID, "uji"));
    expect(
      folderAsap(ID).startsWith(`${join(FIXTURES, ID, "resep-emas")}/`),
    ).toBe(false);
    // No finish reason: not finished.
    const putus = await jalankanAsap({
      kasus,
      lembar: judged.lembar!,
      commit: "uji",
      folder,
      penulis: async () => ({
        text: "Separuh",
        costUsd: 0.001,
        meta: { stop: null },
      }),
    });
    expect(putus.status).toBe("GAGAL");
    expect(putus.alasan).toContain("putus");
    // A cost that is not a number is booked at the worst case, on the
    // result and on the book (108b N5, F2c).
    const bukuNaN = tmp("resep-asap-");
    const tanpaBiaya = await jalankanAsap({
      kasus,
      lembar: judged.lembar!,
      commit: "uji",
      folder: bukuNaN,
      penulis: async () => ({
        text: JAWAB["naskah-1"],
        costUsd: Number.NaN,
        meta: { stop: "stop" },
      }),
    });
    expect(tanpaBiaya.status).toBe("SELESAI");
    expect(tanpaBiaya.terburukUsd).toBeGreaterThan(0);
    expect(tanpaBiaya.usd).toBe(tanpaBiaya.terburukUsd);
    expect(belanjaSebelumnya(join(bukuNaN, "belanja.jsonl"))).toBeCloseTo(
      tanpaBiaya.terburukUsd,
      10,
    );
    // Above the cap: nothing is sent.
    const besar = await jalankanAsap({
      kasus,
      lembar: "x".repeat(600_000),
      commit: "uji",
      folder,
      penulis: async () => {
        throw new Error("tidak boleh dipanggil");
      },
    });
    expect(besar.status).toBe("DITOLAK");
  });
});

// ---- The founder's comments of 8 and 10 December 2026 -------------------

describe("resep emas: pola dari komentar dan saran Yasir (8 dan 10 Desember)", () => {
  it("no prompt asks for or shows a role line, and the gold example shows his head and closing line", async () => {
    // Rule 4 asks for no line on who does the job.
    expect(SISTEM_PENYELIDIK).not.toContain("baris miring");
    expect(SISTEM_PENYELIDIK).toContain(
      '4. Tiga hal yang perlu dikerjakan ditulis sebagai nasihat konsultan. Setiap hal: judul berupa tindakan; "**Mengapa pertama.**"',
    );
    // The gold example as every role sees it.
    const emas = emasTujuhBagian();
    expect(emas).not.toMatch(/^_?Dikerjakan\b/m);
    expect(emas).not.toMatch(/^Diperiksa \d/m);
    expect(emas).toMatch(/^Audit 14 November 2026$/m);
    expect(emas).not.toContain("Tiga pekerjaan, berurutan");
    expect(emas).toContain(
      "**Tiga hal yang perlu dikerjakan, sesuai prioritasnya**",
    );
    // Every prompt of a run, every role.
    const h = await jalankan({ jenis: "kering" });
    expect(h.prompts.length).toBeGreaterThan(10);
    for (const p of h.prompts) {
      expect(p.teks, p.langkah).not.toMatch(/^[ \t]*_?Dikerjakan\b/m);
      expect(p.teks, p.langkah).not.toMatch(/siapa yang mengerjakan;/);
      expect(p.teks, p.langkah).not.toMatch(/Lampiran [AB]\b/);
      expect(p.teks, p.langkah).not.toContain(
        "Tiga hal yang perlu dikerjakan, berurutan",
      );
    }
  });

  it("the gold example as every role sees it holds nothing the writing rules forbid; the approved file is unchanged", async () => {
    // Each pair applies exactly once, in order, to the text it was written
    // for.
    let t = emasDasar();
    for (const [lama, baru] of EMAS_SESUAI_ATURAN) {
      expect(t.split(lama).length - 1, lama).toBe(1);
      t = t.split(lama).join(baru);
    }
    const emas = emasTujuhBagian();
    // Rule 7: the AI box is "Ringkasan AI Google", never "Google" alone;
    // the one "Di Google," left is about the map list and the top 10
    // results, which are Google's own (review 108b N4).
    expect(emas).not.toMatch(/dikutip Google|Di Google, halaman harga/);
    expect(emas.match(/Di Google,/g)).toHaveLength(1);
    expect(emas).toContain("Di Google, Lentera ada di daftar peta");
    expect(emas).toContain(
      "### Temuan 6. Di Ringkasan AI Google, halaman harga Lentera sudah bekerja",
    );
    expect(emas).toContain("sudah terbukti dikutip Ringkasan AI Google.");
    // Rule 7: no colon in the middle of a sentence.
    expect(emas).not.toContain("**Isi tiap halaman cabang:**");
    expect(emas).toContain("Tiap halaman cabang memuat nama cabang, alamat,");
    // The founder's word (8 December): "ke jawaban lainnya".
    expect(emas).toContain("dari satu jawaban ke jawaban lainnya.");
    expect(emas).not.toContain("ke jawaban berikutnya");
    // No time estimate (rule 9), no guarantee in section 1 (rule 5).
    expect(emas).not.toMatch(/hari kerja|Perkiraan \d|Perkiraan beberapa/);
    expect(emas).not.toContain("tidak menjanjikan hasil");
    // The head as the rules have it: title, date line, four points, no
    // contents list.
    expect(emas).toContain(
      "Audit 14 November 2026\n\nLaporan ini menjawab empat hal.\n\n**Pertama**, ",
    );
    // Title, date line, four points: one title, no subtitle (108b N1).
    expect(emas).toContain(
      "\n# Orang Jakarta sudah mencari nama Lentera, tetapi ChatGPT belum merekomendasikannya\n\nAudit 14 November 2026\n\nLaporan ini menjawab empat hal.\n",
    );
    expect(emas).not.toContain("# AI Visibility Report · Lentera Dental");
    expect(emas.match(/^Audit \d/gm)).toHaveLength(1);
    expect(emas).toContain("\n\n**Keempat**, apa yang perlu dikerjakan");
    expect(emas).not.toContain("Laporan ini menjawab empat hal:");
    expect(emas).not.toContain("Isi laporan");
    expect(emas.indexOf("Audit 14 November 2026")).toBeLessThan(
      emas.indexOf("## 1. Jawaban singkat"),
    );
    // The word table.
    expect(emas).toMatch(
      /^## 6\. Bagaimana meningkatkan posisi klinik Anda di mata AI$/m,
    );
    expect(emas).toMatch(/^## 7\. Hal-hal yang belum menjadi prioritas$/m);
    expect(emas).toMatch(/^### Hal 1\. /m);
    expect(emas).not.toMatch(
      /### Pekerjaan|Yang dikerjakan pertama|Yang sebaiknya tidak|ringkasan AI|ringkasan Google|kali tanya|data peta/,
    );
    // How the brand table is counted sits under it, not at the top.
    expect(emas).toMatch(
      /^## 4\. Siapa yang disebut, dan apa bedanya dengan Lentera\n\n\| Merek/m,
    );
    // The approved file itself still holds what the shown copy leaves out.
    expect(GOLD_EXAMPLE).toContain("sekitar 1 sampai 2 hari kerja");
    expect(GOLD_EXAMPLE).toContain("**Isi laporan**");
    // Every prompt of a dry run shows this copy and no "gold wins".
    const h = await jalankan({ jenis: "kering" });
    for (const p of h.prompts) {
      expect(p.teks, p.langkah).not.toMatch(/contoh emas yang menang/i);
      expect(p.teks, p.langkah).not.toContain("hari kerja");
    }
  });

  it("asks the writer for Audit <tanggal> and the four points on their own lines, and says where code puts the box and the one appendix", () => {
    const satu = tugasPenulis(BAGIAN_NASKAH[0].tugas, "");
    expect(satu).toContain(
      'satu baris pendek "Audit <tanggal>" di bawah judul',
    );
    expect(satu).not.toContain("baris data");
    expect(satu).toContain(
      'pembuka "Laporan ini menjawab empat hal.", lalu keempat hal itu, satu per baris, masing-masing dibuka dengan **Pertama**, **Kedua**, **Ketiga**, dan **Keempat**',
    );
    expect(satu).toContain(
      "tiga hal yang perlu dikerjakan, sesuai prioritasnya",
    );
    for (const b of BAGIAN_NASKAH) {
      const t = tugasPenulis(b.tugas, "");
      expect(t).toContain(
        'kode memasang kotak "Cara kerja audit ini" sesudah pembuka laporan dan sebelum bagian 1, dan "Lampiran. Pertanyaan dan jawaban lengkap, per putaran" di akhir',
      );
      expect(t).toContain(CATATAN_KAKI);
    }
    expect(EMAS_MENANG).toContain(
      '"Tiga hal yang perlu dikerjakan, sesuai prioritasnya"',
    );
    expect(emasTujuhBagian()).toContain(
      'kotak "Cara kerja audit ini" dipasang kode sesudah pembuka dan sebelum bagian 1, dan satu lampiran, "Lampiran. Pertanyaan dan jawaban lengkap, per putaran", dipasang kode di akhir.',
    );
    // The investigator writes the address; the writer makes a footnote of
    // it; the editor leaves it.
    expect(SISTEM_PENYELIDIK).toContain('dalam bentuk "Alamat: https://…"');
    expect(SISTEM_PENYELIDIK).toContain("jangan mengarang alamat");
    expect(CATATAN_KAKI).toContain('baris "[^1]: https://…"');
    expect(
      promptPenyunting({
        writerSheet: "lembar",
        draft: "draf",
        bagian: "draf",
        ke: 1,
        dari: 1,
        hasDecision: true,
      }),
    ).toContain(
      'catatan kaki (tanda [^1] dan baris "[^1]: alamat") jangan diubah atau dihapus',
    );
    // The closing line code adds, and the summary's own.
    expect(
      tutupTigaHal(
        "## 1. Jawaban singkat\n\nTeks.\n\n## 6. Cara\n\n### Hal 1. Tambahkan harga\n\nisi\n\n### Hal 2. Minta ulasan\n\nisi\n\n### Hal 3. Samakan jam buka\n\nisi\n",
      ).teks,
    ).toContain(
      "**Tiga hal yang perlu dikerjakan, sesuai prioritasnya:** Pertama, tambahkan harga.",
    );
    const cerita = bagianLembar("Temuan 1.\nMINTA: tidak ada").find(
      (b) => b.langkah === "cerita",
    )!.tugas;
    expect(cerita).toContain(
      '"**Tiga hal yang perlu dikerjakan, sesuai prioritasnya:**"',
    );
  });

  it("carries an outside source's address from the sheet to a footnote of the report, numbered once over the writer's parts", async () => {
    const asked: string[] = [];
    const seen = new Map<string, string>();
    const h = await jalankan(
      bayar(
        palsu(asked, 0.01, (p) => {
          seen.set(p.langkah, p.user);
          if (p.langkah === "temuan-1")
            return JAWAB["temuan-1"].replace(
              "- Halaman behel memuat jenis behel [H-1].",
              "- Halaman behel memuat jenis behel. Alamat: https://klinikcontoh.test/behel [H-1]",
            );
          if (p.langkah === "naskah-2")
            return `${JAWAB["naskah-2"]} Senyum Dental menulis rating di halamannya.[^1]\n\n[^1]: https://senyumdental.test/depok`;
          if (p.langkah === "naskah-4")
            return JAWAB["naskah-4"].replace(
              "ChatGPT menulis jam buka klinik.",
              "ChatGPT menulis jam buka klinik. Halaman behel klinik memuat jenis behel.[^1]\n\n[^1]: https://klinikcontoh.test/behel",
            );
          return null;
        }),
      ),
    );
    expect(h.status, h.alasan.join("; ")).toBe("SIAP DIBACA");
    // The address reaches the writer, without the evidence number.
    expect(seen.get("naskah-1")).toContain(
      "- Halaman behel memuat jenis behel. Alamat: https://klinikcontoh.test/behel",
    );
    const md = h.laporan!.markdown;
    expect(md).toContain("Senyum Dental menulis rating di halamannya.[^1]");
    expect(md).toContain("Halaman behel klinik memuat jenis behel.[^2]");
    const akhir = md.indexOf(
      "[^1]: https://senyumdental.test/depok\n[^2]: https://klinikcontoh.test/behel",
    );
    expect(akhir).toBeGreaterThan(md.indexOf("## 7. "));
    expect(akhir).toBeLessThan(md.indexOf("## Lampiran. "));
    expect(belumSiap(kasus, md)).toEqual([]);
    // The checker compared both addresses and read no number from them.
    expect(h.cek!.tanda).toEqual([]);
    expect(h.cek!.ringkas).toMatchObject({ alamat: 2, alamatCocok: 2 });
    expect(
      h.cek!.takTercek.filter((t) => /\[\^|https?:/.test(t.kalimat)),
    ).toEqual([]);
  });

  /** Where the footnote right after `kalimat` points. */
  const tujuan = (md: string, kalimat: string) => {
    const n = new RegExp(
      `${kalimat.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\[\\^(\\d+)\\]`,
    ).exec(md)?.[1];
    if (!n) return null;
    return (
      new RegExp(`^\\[\\^${n}\\]:[ \\t]*(\\S+)`, "m").exec(md)?.[1] ?? null
    );
  };

  // Astra, PR #280 finding 2: a part's footnote mark binds to its own
  // part's text only, and the marks are checked again after the tables.
  it("a writer's part whose [^1] has no text never takes another part's address", async () => {
    const h = await jalankan(
      bayar(
        palsu([], 0.01, (p) => {
          if (p.langkah === "naskah-2")
            return `${JAWAB["naskah-2"]} Senyum Dental menulis rating di halamannya.[^1]`;
          if (p.langkah === "naskah-4")
            return JAWAB["naskah-4"].replace(
              "ChatGPT menulis jam buka klinik.",
              "ChatGPT menulis jam buka klinik. Halaman behel klinik memuat jenis behel.[^1]\n\n[^1]: https://klinikcontoh.test/behel",
            );
          return null;
        }),
      ),
    );
    expect(h.status, h.alasan.join("; ")).toBe("SIAP DIBACA");
    const md = h.laporan!.markdown;
    expect(md).toContain("Senyum Dental menulis rating di halamannya.\n");
    expect(
      tujuan(md, "Senyum Dental menulis rating di halamannya."),
    ).toBeNull();
    expect(tujuan(md, "Halaman behel klinik memuat jenis behel.")).toBe(
      "https://klinikcontoh.test/behel",
    );
    expect(h.laporan!.catatanRakit).toContain(
      "1 rujukan catatan kaki tanpa isi di bagian tulisannya sendiri dibuang ([^1])",
    );
  });

  it("a footnote whose only mark sat in a table code replaces goes with that table, with a note", () => {
    const r = rakitLaporan(
      kasus,
      naskah({
        "naskah-1": `${JAWAB["naskah-1"].replace(
          "[[tabel:pertanyaan]]",
          "| Pertanyaan | ChatGPT |\n|---|---|\n| klinik gigi bagus di Depok[^1] | 1 dari 2 |",
        )}\n\nSumber lain.[^2]\n\n[^1]: https://tabel.test/a\n[^2]: https://lain.test/b`,
      }),
    );
    expect(r.markdown).not.toContain("tabel.test");
    expect(tujuan(r.markdown, "Sumber lain.")).toBe("https://lain.test/b");
    expect(r.catatanRakit).toContain(
      "1 catatan kaki hanya dirujuk di bagian yang dipotong atau diganti kode: ikut dibuang",
    );
    expect(belumSiap(kasus, r.markdown, r)).toEqual([]);
  });

  it("READY: the box once and before section 1, the one appendix; style is never held", () => {
    const siap = rakitLaporan(kasus, naskah()).markdown;
    expect(belumSiap(kasus, siap)).toEqual([]);
    const kotak = siap.slice(
      siap.indexOf("## Cara kerja audit ini"),
      siap.indexOf("## 1. Jawaban singkat"),
    );
    expect(belumSiap(kasus, siap.replace(kotak, ""))).toEqual([
      'kotak "Cara kerja audit ini" tidak ada',
    ]);
    expect(
      belumSiap(
        kasus,
        siap.replace(kotak, "").replace("## 7. ", `${kotak}## 7. `),
      ),
    ).toEqual(['kotak "Cara kerja audit ini" tidak sebelum bagian 1']);
    expect(belumSiap(kasus, siap.replace("## 7. ", `${kotak}## 7. `))).toEqual([
      'kotak "Cara kerja audit ini" ada 2 kali',
      'bagian "Batasan laporan ini" ada 2 kali, padahal kotak kode hanya punya satu',
    ]);
    expect(
      belumSiap(
        kasus,
        siap.slice(0, siap.indexOf("\n## Lampiran. Pertanyaan")),
      ),
    ).toEqual(["lampiran pertanyaan dan jawaban tidak ada"]);
    // A writer who keeps the old data line, a paragraph opening and no
    // footnote is not held: code puts the date line in and says so.
    const lama = rakitLaporan(
      kasus,
      naskah({
        "naskah-1": JAWAB["naskah-1"].replace(
          "\n\n## 1. Jawaban singkat",
          "\n\nLaporan ini menjawab empat hal: posisi, sebab, pesaing, dan saran.\n\nDiperiksa 1 Desember 2026 · 2 pertanyaan · Disusun oleh Nuave\n\n## 1. Jawaban singkat",
        ),
      }),
    );
    expect(belumSiap(kasus, lama.markdown)).toEqual([]);
    expect(lama.markdown).not.toContain("Diperiksa 1 Desember");
    // Review 108 N2: READY counts the date lines before section 1.
    expect(
      belumSiap(
        kasus,
        siap.replace(
          "## 1. Jawaban singkat",
          "Audit 9 Desember 2026 · 2 pertanyaan\n\n## 1. Jawaban singkat",
        ),
      ),
    ).toEqual(['baris "Audit <tanggal>" sebelum bagian 1 ada 2 kali']);
    expect(
      belumSiap(kasus, siap.replace("\nAudit 1 Desember 2026\n", "\n")),
    ).toEqual(['baris "Audit <tanggal>" sebelum bagian 1 tidak ada']);
    // Review 111 K5: a bold label is a date line; a sentence is not.
    expect(
      belumSiap(
        kasus,
        siap.replace(
          "## 1. Jawaban singkat",
          "**Tanggal audit:** 1 Desember 2026\n\n## 1. Jawaban singkat",
        ),
      ),
    ).toEqual(['baris "Audit <tanggal>" sebelum bagian 1 ada 2 kali']);
    expect(
      belumSiap(
        kasus,
        siap.replace(
          "## 1. Jawaban singkat",
          "Audit 1 Desember 2026, dengan 2 pertanyaan, menunjukkan Klinik Contoh disebut.\n\n## 1. Jawaban singkat",
        ),
      ),
    ).toEqual([]);
    const tebal = rakitLaporan(
      kasus,
      naskah({
        "naskah-1": JAWAB["naskah-1"].replace(
          "\n\n## 1. Jawaban singkat",
          "\n\n**Audit:** 1 Desember 2026\n\n## 1. Jawaban singkat",
        ),
      }),
    );
    expect(tebal.markdown).not.toContain("**Audit:**");
    expect(belumSiap(kasus, tebal.markdown, tebal)).toEqual([]);
    expect(lama.catatanRakit.join(" ")).toContain(
      'baris data lama di bawah judul ("Diperiksa 1 Desember 2026 · 2 pertanyaan · Disusun oleh Nuave") diganti kode dengan "Audit 1 Desember 2026"',
    );
  });

  // Review 108 B1: a box heading the writer (or the editor) put in the
  // middle of section 1 once took the rest of the section with it, and
  // READY still passed. Review 111 K1: since then only the heading goes,
  // so the text under it stays; READY holds the report for a look.
  const tigaHal = HAL.map(
    (t, i) => `**${["Pertama", "Kedua", "Ketiga"][i]}, ${t.toLowerCase()}.**`,
  );
  const satuDari = (md: string) =>
    md.slice(md.indexOf("## 1. Jawaban singkat"), md.indexOf("## 2. "));
  it.each([
    [
      "H3 in the middle of section 1",
      "\n\n**Pertama,",
      "### Cara kerja audit ini",
    ],
    [
      "H2 in the middle of section 1",
      "\n\n**Pertama,",
      "## Cara kerja audit ini",
    ],
    [
      "H3 right under section 1's heading",
      "## 1. Jawaban singkat\n\n",
      "### Cara kerja audit ini",
    ],
  ])(
    "a writer's box heading %s: section 1 keeps its closing, a note says so, READY holds it for a look",
    (_nama, di, judul) => {
      const teks = naskah({
        "naskah-1": JAWAB["naskah-1"].replace(
          di,
          di.startsWith("##")
            ? `${di}${judul}\n\nKami bertanya 2 pertanyaan.\n\n`
            : `\n\n${judul}\n\nKami bertanya 2 pertanyaan.${di}`,
        ),
      });
      const r = rakitLaporan(kasus, teks);
      const satu = satuDari(r.markdown);
      for (const t of tigaHal) expect(satu).toContain(t);
      expect(satu).toContain("Kami bertanya 2 pertanyaan.");
      expect(r.tutupDitambah).toBe(false);
      expect(r.kotakDibuang).toBe(judul.length);
      expect(r.catatanRakit.join(" ")).toContain(
        'judul "Cara kerja audit ini" buatan penulis di dalam bagian 1 dibuang',
      );
      expect(r.kotakDiBagian).toEqual(["1"]);
      expect(belumSiap(kasus, r.markdown, r)).toEqual([
        'judul kotak "Cara kerja" buatan penulis di dalam bagian 1 dibuang kode, teks di bawahnya masih ada: periksa',
      ]);
    },
  );

  // Review 111 K1 (probes b5-*): a writer's or editor's own box, an
  // unnumbered H2 or an H3, after section 1 lost only its heading; its
  // text, the old way of working and the failed fetches, stayed at the
  // end of the section before it, and READY passed.
  const kotakLama =
    "## Cara kerja dan batasnya\n\n- **Pertanyaan.** Kami mengajukan 99 pertanyaan.\n- **Tanggal.** Semua jawaban diambil pada 5 Desember 2026.\n\n### Data yang gagal diambil\n\n- Halaman wa.me gagal dibuka.\n\n### Batas yang perlu Anda ingat\n\n- Laporan ini tidak menjanjikan hasil yang pasti.";
  it.each([
    [
      "B5: an unnumbered H2 after section 7",
      { "naskah-5": `${JAWAB["naskah-5"]}\n\n${kotakLama}` },
      ["7"],
    ],
    [
      'B5b: "## Cara kerja audit ini" after section 7',
      {
        "naskah-5": `${JAWAB["naskah-5"]}\n\n${kotakLama.replace("Cara kerja dan batasnya", "Cara kerja audit ini")}`,
      },
      ["7"],
    ],
    [
      "B6: an H2 between sections 3 and 4",
      {
        "naskah-4": `${kotakLama.replace("Cara kerja dan batasnya", "Cara kerja audit ini")}\n\n${JAWAB["naskah-4"]}`,
      },
      ["3"],
    ],
    [
      "B10: an H3 at the end of section 7",
      {
        "naskah-5": `${JAWAB["naskah-5"]}\n\n${kotakLama
          .replace("## Cara kerja dan batasnya", "### Cara kerja audit ini")
          .replace(/^### (Data|Batas)/gm, "#### $1")}`,
      },
      ["7"],
    ],
  ])(
    "%s: READY holds the report; its text is never cut from a numbered section",
    (_nama, ubah, bagian) => {
      const r = rakitLaporan(kasus, naskah(ubah));
      expect(r.kotakDiBagian).toEqual(bagian);
      expect(r.markdown).toContain("Kami mengajukan 99 pertanyaan.");
      expect(belumSiap(kasus, r.markdown, r)).toEqual([
        `judul kotak "Cara kerja" buatan penulis di dalam bagian ${bagian[0]} dibuang kode, teks di bawahnya masih ada: periksa`,
      ]);
    },
  );

  it("READY holds a report whose section 1 lost its closing, or whose writer's box took more than a box holds", () => {
    const r = rakitLaporan(kasus, naskah());
    expect(belumSiap(kasus, r.markdown, r)).toEqual([]);
    const tanpaTutup = tigaHal.reduce(
      (md, t) => md.replace(`${t}\n\n`, ""),
      r.markdown,
    );
    expect(satuDari(tanpaTutup)).not.toContain("**Pertama,");
    expect(belumSiap(kasus, tanpaTutup)).toEqual([
      "bagian 1 tidak lagi ditutup dengan tiga hal yang perlu dikerjakan",
    ]);
    // Code's own closing line counts as the closing.
    const kode = rakitLaporan(
      kasus,
      naskah({
        "naskah-1": tigaHal.reduce(
          (t, h) => t.replace(`${h}\n\n`, ""),
          JAWAB["naskah-1"],
        ),
      }),
    );
    expect(kode.tutupDitambah).toBe(true);
    expect(belumSiap(kasus, kode.markdown, kode)).toEqual([]);
    // A box before section 1 is taken out whole; one longer than code's
    // own box took something else with it.
    const kotakKode = r.markdown.slice(
      r.markdown.indexOf("## Cara kerja audit ini"),
      r.markdown.indexOf("## 1. Jawaban singkat"),
    );
    const sebelum = (isi: string) =>
      rakitLaporan(
        kasus,
        naskah({
          "naskah-1": JAWAB["naskah-1"].replace(
            "## 1. Jawaban singkat",
            `## Cara kerja audit ini\n\n${isi}\n\n## 1. Jawaban singkat`,
          ),
        }),
      );
    const pendek = sebelum("Kami bertanya 2 pertanyaan.");
    expect(pendek.markdown).not.toContain("Kami bertanya 2 pertanyaan.");
    expect(pendek.kotakDibuang).toBe(
      "## Cara kerja audit ini\n\nKami bertanya 2 pertanyaan.".length,
    );
    expect(belumSiap(kasus, pendek.markdown, pendek)).toEqual([]);
    const panjang = sebelum("Kalimat karangan. ".repeat(kotakKode.length / 10));
    expect(belumSiap(kasus, panjang.markdown, panjang)).toEqual([
      `teks yang dibuang bersama kotak "Cara kerja" buatan penulis (${panjang.kotakDibuang} karakter) lebih panjang dari kotak kode (${kotakKode.trim().length} karakter)`,
    ]);
  });

  // Review 108 N3, Astra PR #280 finding 6.
  it("READY refuses a writer's box or appendix in a form the assembly does not take out; the assembly takes out the known ones", () => {
    const siap = rakitLaporan(kasus, naskah()).markdown;
    expect(belumSiap(kasus, siap)).toEqual([]);
    const sisip = (t: string) =>
      belumSiap(kasus, siap.replace("## 7. ", `${t}\n\nKarangan.\n\n## 7. `));
    expect(sisip("**Cara kerja audit ini**")).toEqual([
      'kotak "Cara kerja" buatan penulis masih ada ("**Cara kerja audit ini**")',
    ]);
    expect(sisip("## Cara kerja laporan ini")).toEqual([
      'kotak "Cara kerja" buatan penulis masih ada ("## Cara kerja laporan ini")',
    ]);
    expect(sisip("#### LAMPIRAN")).toEqual([
      'lampiran buatan penulis masih ada ("#### LAMPIRAN")',
    ]);
    expect(sisip("**Lampiran**")).toEqual([
      'lampiran buatan penulis masih ada ("**Lampiran**")',
    ]);
    // A heading that only holds the words is not refused.
    expect(sisip("### Cara kerja bot membaca halaman")).toEqual([]);
    // Review 111 K7: a second "Batasan laporan ini" and an appendix under
    // another name or level are refused; a method heading is a note only.
    expect(sisip("## Batasan laporan ini")).toEqual([
      'bagian "Batasan laporan ini" ada 2 kali, padahal kotak kode hanya punya satu',
    ]);
    expect(sisip("**Batasan Laporan Ini**")).toEqual([
      'bagian "Batasan laporan ini" ada 2 kali, padahal kotak kode hanya punya satu',
    ]);
    expect(sisip("## Appendix")).toEqual([
      'lampiran buatan penulis masih ada ("## Appendix")',
    ]);
    expect(sisip("##### Lampiran")).toEqual([
      'lampiran buatan penulis masih ada ("##### Lampiran")',
    ]);
    expect(sisip("## Metodologi")).toEqual([]);
    const batasan = rakitLaporan(
      kasus,
      naskah({
        "naskah-5": `${JAWAB["naskah-5"]}\n\n## Batasan laporan ini\n\n- Satu hari saja.`,
      }),
    );
    expect(batasan.catatanRakit.join(" ")).toContain(
      'judul "Batasan laporan ini" mirip',
    );
    expect(belumSiap(kasus, batasan.markdown, batasan)).toEqual([
      'bagian "Batasan laporan ini" ada 2 kali, padahal kotak kode hanya punya satu',
    ]);
    for (const judul of [
      "## LAMPIRAN",
      "## **Lampiran**",
      "#### Lampiran",
      "**Lampiran**",
    ]) {
      const r = rakitLaporan(
        kasus,
        naskah({
          "naskah-5": `${JAWAB["naskah-5"]}\n\n${judul}\n\nKarangan lampiran.`,
        }),
      );
      expect(r.markdown, judul).not.toContain("Karangan lampiran.");
      expect(belumSiap(kasus, r.markdown, r), judul).toEqual([]);
    }
    const tebal = rakitLaporan(
      kasus,
      naskah({
        "naskah-1": JAWAB["naskah-1"].replace(
          "## 1. Jawaban singkat",
          "**Cara kerja audit ini**\n\nKarangan kotak.\n\n## 1. Jawaban singkat",
        ),
      }),
    );
    expect(tebal.markdown).not.toContain("Karangan kotak.");
    expect(belumSiap(kasus, tebal.markdown, tebal)).toEqual([]);
  });

  it("the editor is told, as the writer is, that code writes the box and the appendix", () => {
    const sunting = promptPenyunting({
      writerSheet: "lembar",
      draft: "draf",
      bagian: "draf",
      ke: 1,
      dari: 2,
      hasDecision: true,
    });
    const kalimat =
      'Jangan menulis bagian 8, daftar isi, kotak "Cara kerja audit ini", atau lampiran: kode memasang kotak "Cara kerja audit ini" sesudah pembuka laporan dan sebelum bagian 1, dan "Lampiran. Pertanyaan dan jawaban lengkap, per putaran" di akhir.';
    expect(sunting).toContain(kalimat);
    expect(tugasPenulis(BAGIAN_NASKAH[0].tugas, "")).toContain(kalimat);
  });
});

// ---- The rehearsal on the AC-07 export --------------------------------

const AC07 = "70bd8f53feca367a204fbf4fa5c35ef9";
const ac07 = join(FIXTURES, AC07);

describe.runIf(existsSync(join(ac07, "ask-chatgpt.json")))(
  "resep emas: gladi pada ekspor AC-07",
  () => {
    // A skipped block is still collected: the export is read only when
    // it is there (the command's own test runs on a made-up export alone).
    const k = existsSync(join(ac07, "ask-chatgpt.json"))
      ? muatKasus(ac07, AC07)
      : (null as unknown as ReturnType<typeof muatKasus>);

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

    it("READY on the report of 5 December: an empty section 6 and a missing profile table are caught", () => {
      const md = readFileSync(
        resolve(
          "experiments/laporan-konsultan/m5-nirmala-selesai/hasil/laporan.md",
        ),
        "utf8",
      );
      // As it was: section 1 names only the first job. Ready; code adds
      // the closing line with the three titles of section 6, and says so.
      const asli = rakitLaporan(k, md);
      expect(belumSiap(k, asli.markdown)).toEqual([]);
      expect(asli.catatanRakit.join(" ")).toContain(
        "kode menambah satu baris penutup",
      );
      expect(asli.markdown).toContain(
        "**Tiga hal yang perlu dikerjakan, sesuai prioritasnya:** Pertama, lengkapi halaman pasang behel di situs Anda dengan harga, cicilan, dan jadwal dokter. Kedua, samakan jam buka, daftar mitra asuransi, dan data dokter di situs, profil Google, dan direktori. Ketiga, perkuat profil Google Nirmala, terutama ulasan dari pasien behel.",
      );
      // The appendix shows what the patient saw, link labels included.
      const lb = asli.markdown.slice(
        asli.markdown.indexOf("## Lampiran. Pertanyaan dan jawaban lengkap"),
      );
      expect(lb).toContain("Profil dokter dan jadwal");
      expect(lb).not.toMatch(/\]\(https?:/);
      expect(asli.markdown).toContain(
        "Nama yang ditulis sebagai tautan dalam jawaban juga dihitung.",
      );
      const tutup = [
        "**Pertama, lengkapi halaman pasang behel di situs Anda dengan harga, cicilan, dan jadwal dokter.**",
        "**Kedua, samakan jam buka, daftar mitra asuransi, dan data dokter di situs, profil Google, dan direktori.**",
        "**Ketiga, perkuat profil Google Nirmala, terutama ulasan dari pasien behel.**",
      ].join("\n\n");
      const siap = rakitLaporan(
        k,
        md.replace(
          "Laporan ini tidak menjanjikan hasil yang pasti.",
          `${tutup}\n\nLaporan ini tidak menjanjikan hasil yang pasti.`,
        ),
      ).markdown;
      expect(belumSiap(k, siap)).toEqual([]);
      const a = siap.indexOf("## 6. ");
      const b = siap.indexOf("## 7. ");
      expect(
        belumSiap(
          k,
          `${siap.slice(0, a)}## 6. Bagaimana meningkatkan posisi klinik Anda di mata AI\n\n${siap.slice(b)}`,
        ),
      ).toEqual(["bagian 6 memuat 0 hal yang perlu dikerjakan, bukan tiga"]);
      const lines = siap.split("\n");
      const i = lines.indexOf(
        "| Klinik | Rating | Jumlah ulasan | Jam buka Senin |",
      );
      let j = i;
      while (lines[j + 1]?.startsWith("|")) j += 1;
      expect(
        belumSiap(k, [...lines.slice(0, i), ...lines.slice(j + 1)].join("\n")),
      ).toEqual(["tabel profil dari kode tidak ada"]);
      // Counting rule of 7 December: the name as link text inside the
      // sentence of G-N1-3 counts, and the appendix shows the same text.
      expect(k.book.facts["google.N1.sendiri"]).toMatchObject({ x: 5, y: 5 });
      expect(k.book.facts["google.N1.sendiri"].ids).toContain("G-N1-3");

      // The investigator's mock-up pick is used, as the sheet of 5
      // December picked G-N2-2; code's own pick is G-N1-1.
      expect(pilihRingkasan(k)).toBe("G-N1-1");
      expect(pilihanGambar(k, ["Gambar tiruan: G-N2-2"])).toEqual({
        id: "G-N2-2",
        oleh: "penyelidik",
      });
      const n2 = k.questions.find((q) => q.code === "N2")!.text;
      expect(rakitLaporan(k, md, "G-N2-2").markdown).toContain(
        `> **Ringkasan AI Google** untuk pencarian "${n2}"`,
      );
      const lampiran = siap.slice(
        siap.indexOf("## Lampiran. Pertanyaan dan jawaban lengkap"),
      );
      expect(lampiran).toMatch(/di Nirmala Dental Clinic yang berlokasi/);
    });

    it("the box and the tables on this order read as the founder edited them on 8 and 10 December", () => {
      const md = rakitLaporan(
        k,
        readFileSync(
          resolve(
            "experiments/laporan-konsultan/m5-nirmala-selesai/hasil/laporan.md",
          ),
          "utf8",
        ),
      ).markdown;
      const kotak = md.slice(
        md.indexOf("## Cara kerja audit ini"),
        md.indexOf("## 1. "),
      );
      const baris = kotak
        .split("\n")
        .filter(
          (l) =>
            l.trim() && !l.startsWith("- Klinik") && !l.startsWith("- Nirmala"),
        )
        .map((l) => l.replace(/^(?:#+|-) /, "").replace(/\*\*/g, ""));
      // His suggestions on the tidied copy (komentar-yasir.md, the table of
      // 10 December), paragraphs 13 to 20, 22, 35 to 37 and 42 as accepted.
      expect(baris).toEqual([
        "Cara kerja audit ini",
        'Gambaran umum. Untuk mengetahui bagaimana klinik Anda disebut oleh AI, kami menyiapkan 18 pertanyaan berbahasa Indonesia untuk dikirim ke ChatGPT dan Google. Sebanyak 14 pertanyaan tidak menyebut nama klinik, sama seperti cara pasien baru bertanya. Misalnya, "tempat pasang behel di Depok". Sebanyak 4 pertanyaan lainnya menyebut nama Nirmala Dental.',
        "Setiap pertanyaan kami ajukan 5 kali, karena jawaban AI bisa berubah dari satu jawaban ke jawaban lainnya. Jadi, kami bertanya masing-masing 90 kali ke ChatGPT dan Ringkasan AI Google.",
        "ChatGPT. Dari 90 pertanyaan yang kami ajukan, kami menerima 90 jawaban dari ChatGPT. Rinciannya, 70 jawaban untuk pertanyaan yang tidak menyebut nama klinik (14 pertanyaan x 5 kali ditanyakan), dan 20 jawaban untuk pertanyaan yang menyebut nama klinik (4 pertanyaan x 5 kali ditanyakan).",
        // 50 of 90 is more than half: no "hanya" (the box's rule).
        "Ringkasan AI Google. Ringkasan AI Google tidak selalu muncul di hasil pencarian Google. Dari 90 pencarian Google, Ringkasan AI Google hanya muncul 50 kali.",
        "Rinciannya, Ringkasan AI Google muncul 30 kali dari 70 pencarian untuk pertanyaan yang tidak menyebut nama klinik, dan muncul 20 kali dari 20 pencarian untuk pertanyaan yang menyebut nama klinik.",
        'Cara menghitung. "Disebut" berarti salah satu bentuk nama di bawah muncul di jawaban AI. Nama yang ditulis sebagai tautan dalam jawaban juga dihitung.',
        'Label sumber yang berdiri sendiri, misalnya di baris "Sumber" atau di akhir kalimat, tidak dihitung. Alamat situs juga tidak dihitung.',
        "Kartu klinik di samping jawaban ChatGPT dan peta Google dihitung terpisah. Merek pesaing dihitung dengan cara yang sama.",
        "Bentuk nama yang dihitung sebagai Nirmala Dental",
        "Batasan laporan ini",
        "Semua jawaban diambil pada satu hari. Jawaban AI bisa berubah dari hari ke hari.",
        "Peta Google bergantung pada lokasi orang yang mencari. Audit ini memakai satu lokasi pencarian.",
        "Tidak ada pihak yang bisa menjamin hasil yang pasti dalam jawaban AI, termasuk rekomendasi kami.",
      ]);
      expect(kotak).toContain("- Nirmala Dental Margonda");
      // Every answer of this order was asked on 5 December (02.11 to 02.41
      // UTC), so "satu hari" holds.
      expect(k.hariTanya).toEqual(["5 Desember 2026"]);
      // The cells of his comments of 8 December.
      for (const r of [
        "| klinik gigi bagus di Depok | 0 dari 5 jawaban | 0 dari 3 jawaban |",
        "| klinik gigi buka malam di Depok | 1 dari 5 jawaban | Ringkasan tidak muncul |",
        "| **Semua pertanyaan tanpa nama klinik** | **15 dari 70 jawaban** | **6 dari 30 jawaban** |",
        "| FDC Dental Clinic | 44 dari 70 jawaban | 24 dari 30 jawaban |",
        "| odac-corp.com | 15 dari 70 jawaban |",
        "| Nirmala Dental | 4,8 | 191 | 09.00–20.00 |",
      ])
        expect(md).toContain(r);
      expect(md.indexOf("Audit 5 Desember 2026")).toBeLessThan(
        md.indexOf("## Cara kerja audit ini"),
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
      // Only the first investigator call writes the cache.
      const penyelidik = h.baris.filter((b) => b.peran === "penyelidik");
      const pembanding = penyelidik.find((b) => b.langkah === "pembanding")!;
      expect(penyelidik[0].perkiraanUsd).toBeGreaterThan(
        pembanding.perkiraanUsd * 2,
      );
      // The plan and the correction have room for thinking: at least
      // 20,000 tokens, with the expected answer far below.
      for (const l of ["rencana", "koreksi-lembar"]) {
        const b = h.baris.find((x) => x.langkah === l)!;
        expect(b.maxTokens, l).toBeGreaterThanOrEqual(20_000);
        expect(b.harap / b.maxTokens, l).toBeLessThanOrEqual(0.3);
      }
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
