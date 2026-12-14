// @vitest-environment node
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { openFileD1 } from "../../spending/sqlite-d1.test-helper";
import { RULES_TEXT as RULES_TEXT_E5 } from "../recipe-report";
import { bahanPenyelidik } from "./bahan";
import { GOLD_EXAMPLE, WRITING_RULES } from "../recipe-texts";
import {
  berkasPrompt,
  lembarSintetis,
  masukanGladi,
  panggilanGladi,
} from "./gladi.test-helper";
import {
  JENIS_KASUS,
  kasusDariBaris,
  kasusDariBeku,
  type BarisKasus,
  type KasusEmas,
} from "./kasus";
import {
  barisSintetis,
  INTAKE_SINTETIS,
  MULAI_SINTETIS,
  ORDER_SINTETIS,
  simpanBeku,
} from "./kasus-sintetis.test-helper";
import {
  BAGIAN_NASKAH,
  bagianLembar,
  CATATAN_KAKI,
  dasarPenulis,
  EMAS_MENANG,
  emasTujuhBagian,
  garisBesar,
  jumlahTemuan,
  MAKS_TEMUAN,
  MINTA_TOTAL,
  panggilanPenulis,
  panggilanPenyelidik,
  panggilanPenyunting,
  paruhDraf,
  pindaiPenyunting,
  PROMPT_RENCANA,
  promptKoreksi,
  promptLembar,
  promptPenyunting,
  barisMinta,
  nomorDiminta,
  rencanaSah,
  sidikPanggilan,
  SISTEM_PENYELIDIK,
  SISTEM_PENYUNTING,
  TANPA_JANJI_SEBAB,
  teksDiminta,
  teksPrompt,
  temuanDiRencana,
  tugasPenulis,
} from "./prompt";

/**
 * The SHA-256 of every prompt of the runner's dry rehearsal at 31c9d99
 * (`scripts/clinic-replay/resep-emas.ts`) on the synthetic order of
 * `kasus-sintetis.test-helper.ts`, as the runner wrote them to
 * `prompt/NN-<langkah>.txt`. Made again by writing the order as an export
 * folder (`CLINIC_EMAS_SINTETIS_KE=<folder>`, `emas-prompt.spec.ts`) and
 * running `npm run clinic:resep-emas -- 5e5e…5e5e` on 31c9d99 with
 * `CLINIC_FIXTURES_DIR=<folder>`. A change to any text sent to a model,
 * or to the material, changes one of these.
 */
const SHA_PELARI_31C9D99: ReadonlyArray<readonly [string, string]> = [
  [
    "01-rencana.txt",
    "a46dea26ba184ab59c880ad290088413ed0d2ca6276aaa845d16d2fc1dc31aa4",
  ],
  [
    "02-temuan-1.txt",
    "6eb1c49565e5678c622c8386395bc8142dd33fa73ae9e95eeca391e0bf84a173",
  ],
  [
    "03-temuan-2.txt",
    "bbbd311eccefe664c0162b915f38c582f2d969e19fb2befb3d31e35cd5fba546",
  ],
  [
    "04-temuan-3.txt",
    "54b8bc237102b77e2094ca640b1a3456dc3029090b5205a2223cc3ef42ea1335",
  ],
  [
    "05-pembanding.txt",
    "fc163a9cd93e589b094101096429ad59d4ff28afc79745f681c41b603f390fd6",
  ],
  [
    "06-saran.txt",
    "8050e6f7aa33e7024ed01eb4dee0410c16614171a673765ae563314c8489c249",
  ],
  [
    "07-tutup.txt",
    "083ea1c0c1ac3f0cfe6539ceaa2532b8d301121de876627a42ac6f2c96d9e1be",
  ],
  [
    "08-cerita.txt",
    "adbc7e35d6897b357aa2647a0c2b68deb99404f2055df2891adba4b6077a4b55",
  ],
  [
    "09-koreksi-lembar.txt",
    "af8d22117504d54164b22f3d446155a221d57aa4fa3fd685bdf32f20a5e8a006",
  ],
  [
    "10-naskah-1.txt",
    "9be0d4a296b270f00e944acf180dbefe0ecc9f3e8166ed61b3d914e0dc87e17d",
  ],
  [
    "11-naskah-2.txt",
    "2f4d743fc5f8592a140c45970907f9f46b6f140def378965e9342038aca529ed",
  ],
  [
    "12-naskah-3.txt",
    "727957b5b9d58d12fc5d4e1b46e7877cd4cb05f9adb388c3632ed4063b249945",
  ],
  [
    "13-naskah-4.txt",
    "1d83bf6028180ae45843445f2dfad1bc124db844a98b02a41c63b9395887c75b",
  ],
  [
    "14-naskah-5.txt",
    "6d29623252af2bed08472c7c07cf0cecede3878ddc4b7f546dc0e6c7d3c3f3e0",
  ],
  [
    "15-sunting-1.txt",
    "624953c3afd02deb953e29e5e572f85797d40e2c404501c32aee2d58b92ef39c",
  ],
  [
    "16-sunting-2.txt",
    "f2b605381d519182ac19e271bfad1a676b928e4b4c7000f6ca4febedba5947e9",
  ],
];

const sha = (s: string) => createHash("sha256").update(s).digest("hex");

/** A ChatGPT answer of `kalimat` repeated past 13,000 characters. */
const chatPanjang = (kalimat: string) => ({
  markdown: kalimat.repeat(Math.ceil(13_000 / kalimat.length)),
  items: [{ type: "chat_gpt_text" }],
  sources: [],
});

/** The writer's sheet of that rehearsal, as the runner wrote it into its
 * writer prompts. Since PR 6a-2 the module assembles it itself; it must
 * give exactly this. */
const LEMBAR = lembarSintetis();

const kasus = (): KasusEmas =>
  kasusDariBaris({
    orderId: ORDER_SINTETIS,
    intake: INTAKE_SINTETIS,
    baris: barisSintetis,
  });

describe("every prompt equals the runner's at 31c9d99 (synthetic order)", () => {
  it("the module assembles the runner's sheet and flags itself (PR 6a-2)", () => {
    expect(masukanGladi(kasus())).toEqual(LEMBAR);
  });

  it("from the records", () => {
    const built = berkasPrompt(panggilanGladi(kasus()));
    expect(built.map((b) => [b.nama, sha(b.teks)])).toEqual(SHA_PELARI_31C9D99);
  });

  it("from the frozen case in D1", async () => {
    const dir = mkdtempSync(join(tmpdir(), "nuave-emas-prompt-"));
    const d1 = openFileD1(join(dir, "prompt.sqlite"));
    try {
      await simpanBeku(d1.db);
      const k = await kasusDariBeku(d1.db, {
        orderId: ORDER_SINTETIS,
        intake: INTAKE_SINTETIS,
        startedAt: MULAI_SINTETIS,
      });
      const built = berkasPrompt(panggilanGladi(k));
      expect(built.map((b) => [b.nama, sha(b.teks)])).toEqual(
        SHA_PELARI_31C9D99,
      );
    } finally {
      d1.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  // Astra on #287, point 1: D1 gives a frozen kind in item order, the
  // export lists it by saved time only, and the export reader keeps the
  // file's order. Two rows saved in the same millisecond could trade
  // places and change which competitor quote reaches the investigator. The
  // builder puts every kind in one order: saved time, then item, then body.
  it.each([...JENIS_KASUS])(
    "rows of %s saved in the same millisecond give the same prompts, in whatever order they come",
    async (kind) => {
      const satuWaktu = (rows: BarisKasus[]) =>
        rows.map((r) => ({ ...r, created_at: rows[0].created_at }));
      const bangun = (urut: (rows: BarisKasus[]) => BarisKasus[]) =>
        berkasPrompt(
          panggilanGladi(
            kasusDariBaris({
              orderId: ORDER_SINTETIS,
              intake: INTAKE_SINTETIS,
              baris: (j) =>
                j === kind
                  ? urut(satuWaktu(barisSintetis(j)))
                  : barisSintetis(j),
            }),
            LEMBAR,
          ),
        ).map((b) => [b.nama, sha(b.teks)]);
      const maju = bangun((r) => r);
      expect(bangun((r) => [...r].reverse())).toEqual(maju);
      // The frozen case in D1 (item order) gives the same.
      const dir = mkdtempSync(join(tmpdir(), "nuave-emas-seri-"));
      const d1 = openFileD1(join(dir, "seri.sqlite"));
      try {
        await simpanBeku(d1.db, (j, rows) =>
          j === kind ? [...satuWaktu(rows)].reverse() : rows,
        );
        const k = await kasusDariBeku(d1.db, {
          orderId: ORDER_SINTETIS,
          intake: INTAKE_SINTETIS,
          startedAt: MULAI_SINTETIS,
        });
        expect(
          berkasPrompt(panggilanGladi(k, LEMBAR)).map((b) => [
            b.nama,
            sha(b.teks),
          ]),
        ).toEqual(maju);
      } finally {
        d1.close();
        rmSync(dir, { recursive: true, force: true });
      }
    },
    // Three whole dry rehearsals (PR 6a-2: each runs the code checker on
    // the sheet, as the runner does), so more than the default 5 seconds
    // when the whole suite runs at once.
    30_000,
  );

  it("the fingerprint a saved answer is keyed by: 16 hex characters of the three texts", async () => {
    const p = panggilanPenyelidik("rencana", "bahan", PROMPT_RENCANA);
    const s = await sidikPanggilan(p);
    expect(s).toMatch(/^[0-9a-f]{16}$/);
    expect(s).toBe(
      sha(`${SISTEM_PENYELIDIK}\u0000bahan\u0000${PROMPT_RENCANA}`).slice(
        0,
        16,
      ),
    );
    expect(await sidikPanggilan({ ...p, cached: "bahan lain" })).not.toBe(s);
    expect(teksPrompt({ user: "u" })).toBe(
      "=== SYSTEM ===\n(tidak ada)\n\n=== BAHAN (tembolok) ===\n(tidak ada)\n\n=== USER ===\nu",
    );
  });
});

describe("the texts are the gold recipe's, never E5's frozen ones", () => {
  const ATURAN = WRITING_RULES.slice(
    WRITING_RULES.indexOf("Anda menulis laporan"),
  );

  it("the writer, the editor and the investigator read the rules of recipe-texts.ts", () => {
    // Since PR 5 recipe-report.ts carries E5's frozen rules; the gold
    // recipe must not take them.
    expect(ATURAN).not.toBe(RULES_TEXT_E5);
    expect(dasarPenulis("lembar").startsWith(`${ATURAN}\n\n`)).toBe(true);
    expect(SISTEM_PENYELIDIK).toContain(`=== ATURAN MENULIS ===\n${ATURAN}`);
    expect(SISTEM_PENYUNTING).toContain(
      ATURAN.slice(0, ATURAN.indexOf("## 12. Pemindaian akhir")),
    );
    expect(GOLD_EXAMPLE).toContain("Lentera");
  });
});

// Ported from the runner's spec (`resep-emas.spec.ts` at 31c9d99), the
// parts that need no export: CI runs them here.
describe("the investigator's calls", () => {
  it("the plan asks for questions and an outline, not conclusions, and ends with its request line", () => {
    expect(PROMPT_RENCANA).toContain("Jangan menulis kesimpulan");
    expect(PROMPT_RENCANA).toContain("Terlihat di data");
    expect(PROMPT_RENCANA).toContain("Dugaan yang perlu diuji");
    expect(PROMPT_RENCANA).toContain('tulis "MINTA: tidak ada"');
    expect(rencanaSah("**Kerangka temuan.** Temuan 1. A.\nMINTA: C-T1-1")).toBe(
      true,
    );
    expect(
      rencanaSah("**Kerangka temuan.** Temuan 1. A.\nMINTA: tidak ada"),
    ).toBe(true);
    // Cut before its last line: a failed call, never a plan that asks for
    // nothing.
    expect(
      rencanaSah("**Kerangka temuan.** Temuan 1. A.\n**Pertanyaan yang"),
    ).toBe(false);
  });

  // PR 8 (Astra's critique of the first fix, gap 6): the plan check and
  // the evidence fetch read the request line ONE way (`barisMinta`), so a
  // plan is never accepted while what it asks for is silently lost.
  it("the request line in any case or bold mark: the plan is accepted and every asked text is fetched", () => {
    const full = { "H-1": "satu satu", "H-2": "dua dua" };
    const fullLength = { "H-1": 9, "H-2": 7 };
    const kerangka = "**Kerangka temuan.** Temuan 1. A.\n";
    for (const baris of [
      "MINTA: H-1, H-2",
      "Minta: H-1, H-2",
      "minta: H-1, H-2",
      "**MINTA:** H-1, H-2",
      "**Minta**: H-1, H-2",
      "- MINTA: H-1, H-2",
      "**MINTA: H-1, H-2**",
      "MINTA:\nH-1, H-2",
      "MINTA: `H-1`, **H-2**.",
    ]) {
      const plan = `${kerangka}${baris}`;
      expect(rencanaSah(plan), baris).toBe(true);
      expect(barisMinta(plan), baris).not.toBeNull();
      expect(nomorDiminta(plan), baris).toEqual(["H-1", "H-2"]);
      const t = teksDiminta(plan, { full, fullLength });
      expect(t, baris).toContain("=== H-1 (teks utuh) ===");
      expect(t, baris).toContain("=== H-2 (teks utuh) ===");
    }
    // No request line at all, or only the word in a sentence: not a plan
    // that can be used, and nothing is fetched.
    for (const plan of [
      `${kerangka}**Pertanyaan yang`,
      `${kerangka}Saya akan minta: H-1 nanti.`,
      `${kerangka}Mintaan: H-1`,
    ]) {
      expect(rencanaSah(plan), plan).toBe(false);
      expect(teksDiminta(plan, { full, fullLength }), plan).toBe("");
    }
    // The prompt's own example line reads as before.
    expect(nomorDiminta(PROMPT_RENCANA)).toEqual(["C-H3-2", "G-H1-1", "H-4"]);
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
      expect(t[t.length - 1].tugas).toContain(`Temuan ${n} saja`);
    }
    expect(MAKS_TEMUAN).toBe(8);
    expect(temuanDiRencana(plan(9))).toBe(9);
    expect(jumlahTemuan(plan(9))).toBe(8);
    // No outline: six findings.
    expect(jumlahTemuan("MINTA: tidak ada")).toBe(6);
    expect(bagianLembar(plan(5)).map((b) => b.langkah)).toEqual([
      "temuan-1",
      "temuan-2",
      "pembanding",
      "saran",
      "tutup",
      "cerita",
    ]);
    // The asked full texts go with the findings and the summary only.
    expect(
      bagianLembar(plan(5))
        .filter((b) => b.teksUtuh)
        .map((b) => b.langkah),
    ).toEqual(["temuan-1", "temuan-2", "cerita"]);
  });

  it("the asked full texts: known ids only, each cut at 12,000 characters, all together at 30,000, with a visible note", () => {
    const full = {
      "C-T1-1": "Q".repeat(13_000),
      "H-1": "W".repeat(12_000),
      "H-2": "Z".repeat(12_000),
      "G-P1-1": "V".repeat(100),
    };
    const fullLength = Object.fromEntries(
      Object.entries(full).map(([id, t]) => [id, t.length]),
    );
    const t = teksDiminta("MINTA: C-T1-1, X-9, H-1, H-2, G-P1-1", {
      full,
      fullLength,
    });
    expect(t).not.toContain("X-9");
    expect(t).toContain("=== C-T1-1 (teks utuh) ===");
    expect(t).toContain("(Teks dipotong di sini oleh kode.");
    // 12,000 + 12,000 + 6,000: the third is cut to the room left, the
    // fourth is not sent, and says why.
    expect(t.match(/Q/g)).toHaveLength(12_000);
    expect(t.match(/W/g)).toHaveLength(12_000);
    expect(t.match(/Z/g)).toHaveLength(MINTA_TOTAL - 24_000);
    expect(t).not.toContain("V");
    expect(t).toContain(
      "=== G-P1-1 === (tidak dimuat: batas panjang lampiran teks utuh tercapai.",
    );
    expect(teksDiminta("MINTA: tidak ada", { full, fullLength })).toBe("");
  });

  // Review 296-N3: a name the pack does not own is not a passage, even one
  // every object inherits. Before, "constructor" passed the filter and
  // the slice threw on every cron run.
  it("skips names the evidence pack does not own", () => {
    const full: Record<string, string> = { "C-T1-1": "Q".repeat(50) };
    const fullLength = { "C-T1-1": 50 };
    const t = teksDiminta(
      "MINTA: constructor, __proto__, toString, hasOwnProperty, C-T1-1",
      { full, fullLength },
    );
    expect(t).toContain("=== C-T1-1 (teks utuh) ===");
    expect(t).not.toMatch(/constructor|__proto__|toString|hasOwnProperty/);
    expect(teksDiminta("MINTA: constructor", { full, fullLength })).toBe("");
  });

  // Astra on #287, point 2: the pack keeps 12,000 characters of each text
  // (`FULL_CHARS`). A source longer than that reached the asked texts
  // already cut, so it read as "teks utuh" with no note. Its length before
  // the cut now goes with the pack.
  it("a source longer than 12,000 characters, through the real pack: the asked text says it was cut", () => {
    const panjang = "Klinik Kenanga buka setiap hari dan melayani behel. ";
    const k = kasusDariBaris({
      orderId: ORDER_SINTETIS,
      intake: INTAKE_SINTETIS,
      startedAt: MULAI_SINTETIS,
      baris: (j) =>
        barisSintetis(j).map((r) =>
          j === "ask-chatgpt" && r.item === "T1-1"
            ? { ...r, body: JSON.stringify({ result: chatPanjang(panjang) }) }
            : j === "recipe-page" && r.item.endsWith("/pasang-behel")
              ? {
                  ...r,
                  body: JSON.stringify({
                    url: r.item,
                    markdown: "Behel metal dan keramik. ".repeat(520),
                  }),
                }
              : r,
        ),
    });
    const { pack } = bahanPenyelidik(k);
    expect(pack.full["C-T1-1"]).toHaveLength(12_000);
    expect(pack.full["H-2"]).toHaveLength(12_000);
    const t = teksDiminta("MINTA: C-T1-1, H-2, C-T1-2", pack);
    const bagian = (id: string) =>
      t.slice(t.indexOf(`=== ${id} (teks utuh) ===`)).split("\n\n=== ")[0];
    const potong =
      "\n(Teks dipotong di sini oleh kode. Sumbernya sendiri lebih panjang; jangan menulis bahwa sumbernya terpotong.)";
    expect(bagian("C-T1-1").endsWith(potong)).toBe(true);
    expect(bagian("H-2").endsWith(potong)).toBe(true);
    // A whole source carries no note.
    expect(bagian("C-T1-2")).not.toContain("Teks dipotong");
    expect(bagian("C-T1-2")).toContain("Klinik Kenanga dan Senyum Sehat");
  });

  it("later calls get the plan, the asked texts when theirs, the earlier parts and a short running outline", () => {
    const cerita =
      "Judul laporan: Melati Dental jarang disebut di Depok\n\n## 2. Cerita utama\n\nChatGPT menyebut Melati Dental di 1 dari 4 jawaban. Kalimat kedua. Kalimat ketiga. Kalimat keempat.";
    const temuan =
      "## 8. Temuan\n\n### Temuan 1. Halaman behel tidak menulis harga\n\nIsi.";
    const outline = garisBesar([temuan, cerita]);
    expect(outline).toBe(
      [
        "Garis besar yang sudah Anda tulis (disusun kode):",
        "- Temuan 1. Halaman behel tidak menulis harga",
        "- Judul laporan: Melati Dental jarang disebut di Depok",
        "- Cerita utama: ChatGPT menyebut Melati Dental di 1 dari 4 jawaban. Kalimat kedua. Kalimat ketiga.",
      ].join("\n"),
    );
    const p = promptLembar({
      plan: "RENCANA",
      diminta: null,
      sebelumnya: [temuan, cerita],
      tugas: "TUGAS",
    });
    expect(p.startsWith("Rencana penyelidikan Anda dari langkah 1")).toBe(true);
    expect(p).not.toContain("Teks utuh yang Anda minta");
    expect(p).toContain(outline);
    expect(p.endsWith("TUGAS")).toBe(true);
    expect(
      promptLembar({ plan: "R", diminta: "", sebelumnya: [], tugas: "T" }),
    ).toBe(
      "Rencana penyelidikan Anda dari langkah 1 (daftar pertanyaan dan kerangka, bukan kesimpulan):\nR\n\nTeks utuh yang Anda minta:\n(tidak ada)\n\nT",
    );
  });

  it("the correction gets only the flagged sentences and answers with pairs", () => {
    const p = promptKoreksi({
      bagian: "LEMBAR",
      tanda: [
        {
          kalimat: "ChatGPT menyebut klinik di 3 dari 4 jawaban.",
          alasan: "buku fakta: 1 dari 4",
        },
      ] as Parameters<typeof promptKoreksi>[0]["tanda"],
    });
    expect(p).toContain(
      '[\n {\n  "kalimat": "ChatGPT menyebut klinik di 3 dari 4 jawaban.",\n  "alasan": "buku fakta: 1 dari 4"\n }\n]',
    );
    expect(p).toContain("Betulkan hanya kalimat yang ditandai");
    expect(
      p.endsWith(
        '{"ganti":[{"lama":"teks persis dari lembar","baru":"teks pengganti"}]}',
      ),
    ).toBe(true);
  });

  it("every investigator call carries the system text and the material in the cache", () => {
    const p = panggilanPenyelidik("temuan-1", "BAHAN", "USER");
    expect(p).toEqual({
      langkah: "temuan-1",
      peran: "penyelidik",
      system: SISTEM_PENYELIDIK,
      cached: "BAHAN",
      user: "USER",
    });
  });
});

describe("the rules win over the gold example, for every role", () => {
  it("is said to the investigator, the writer and the editor, shape included, with no cause promised", () => {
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
      "Fakta dan angka tidak pernah diambil dari contoh emas.",
    );
    expect(SISTEM_PENYELIDIK).toContain(
      `11. ${EMAS_MENANG} Aturan tentang bentuk laporan itu untuk penulis. Lembar temuan yang Anda tulis tetap memakai kerangka lembar temuan, dengan urutan dan nomor bagiannya sendiri seperti yang diminta di tiap langkah, misalnya "## 10. Cek ulang".`,
    );
    expect(SISTEM_PENYELIDIK).toContain(
      "tiru caranya untuk hal yang tidak diatur aturan menulis",
    );
    expect(SISTEM_PENYELIDIK).toContain("=== KERANGKA LEMBAR TEMUAN ===");
    for (const b of BAGIAN_NASKAH) {
      const t = tugasPenulis(b.tugas, "");
      expect(t).toContain(EMAS_MENANG);
      expect(t).toContain(TANPA_JANJI_SEBAB);
      expect(t).toContain(CATATAN_KAKI);
      expect(t).toContain("tujuh bagian bernomor 1 sampai 7");
      expect(t).toContain("[[tabel:profil]]");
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
      "LAPORAN UTUH (hanya untuk dibaca; jangan menyunting bagian di luar paruh 2):\n\nDRAF-UTUH bagian satu. DRAF-UTUH bagian dua.",
    );
    expect(sunting.indexOf("LAPORAN UTUH")).toBeLessThan(
      sunting.indexOf("LAPORAN, paruh 2 dari 2"),
    );
    // No decision asked: the editor adds no answer to one.
    expect(
      promptPenyunting({
        writerSheet: "lembar",
        draft: "d",
        bagian: "d",
        ke: 1,
        dari: 1,
        hasDecision: false,
      }),
    ).toContain("Pengelola klinik tidak menanyakan keputusan apa pun");
  });

  it("the gold example every role sees has seven sections, no role lines, the founder's head", () => {
    const emas = emasTujuhBagian();
    expect(emas).not.toMatch(/^## 8\. Cara kerja/m);
    expect(emas).toMatch(/^## 7\. /m);
    expect(emas).not.toMatch(/^_Dikerjakan\b/m);
    expect(emas).toContain(
      "Audit 14 November 2026\n\nLaporan ini menjawab empat hal.",
    );
    expect(emas).toContain(
      "**Tiga hal yang perlu dikerjakan, sesuai prioritasnya**",
    );
    expect(dasarPenulis("lembar")).toContain(emas);
    expect(SISTEM_PENYELIDIK).toContain(emas);
    expect(SISTEM_PENYELIDIK).not.toContain("## 8. Cara kerja dan batasnya");
  });

  it("the editor works on prose and rules, never on source pages or a recount", () => {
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
  });
});

describe("the writer's and the editor's calls", () => {
  it("each writer call gets the rules, the whole sheet, the gold example, the task and every earlier part", () => {
    const p = panggilanPenulis(
      "naskah-3",
      "LEMBAR",
      "TUGAS",
      "BAGIAN-1\n\nBAGIAN-2",
    );
    expect(p.peran).toBe("penulis");
    expect(p.system).toBeUndefined();
    expect(p.user).toBe(
      `${dasarPenulis("LEMBAR")}\n\n=== TUGAS ===\n${tugasPenulis("TUGAS", "BAGIAN-1\n\nBAGIAN-2")}`,
    );
    expect(p.user).toContain(
      "=== BAGIAN YANG SUDAH DITULIS ===\n\nBAGIAN-1\n\nBAGIAN-2",
    );
    expect(tugasPenulis("T", "")).not.toContain("BAGIAN YANG SUDAH DITULIS");
    expect(BAGIAN_NASKAH.map((b) => b.langkah)).toEqual([
      "naskah-1",
      "naskah-2",
      "naskah-3",
      "naskah-4",
      "naskah-5",
    ]);
  });

  it("the editor edits the draft in two halves at section 4, or one half when there is no such heading", () => {
    expect(paruhDraf("# J\n\n## 1. A\n\nx\n\n## 4. B\n\ny\n")).toEqual([
      "# J\n\n## 1. A\n\nx\n\n",
      "## 4. B\n\ny\n",
    ]);
    expect(paruhDraf("# J\n\n## 1. A\n")).toEqual(["# J\n\n## 1. A\n"]);
    const p = panggilanPenyunting({
      writerSheet: "L",
      draft: "D",
      bagian: "D",
      ke: 2,
      dari: 2,
      hasDecision: true,
    });
    expect(p.langkah).toBe("sunting-2");
    expect(p.peran).toBe("penyunting");
    expect(p.system).toBe(SISTEM_PENYUNTING);
    expect(p.cached).toBeUndefined();
  });
});
