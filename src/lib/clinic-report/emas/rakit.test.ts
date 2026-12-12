// @vitest-environment node
// The assembled report. Most tests are ported from the runner's spec
// (`scripts/clinic-replay/resep-emas.spec.ts` at 31c9d99): CI runs them
// here, on the spec's own made-up order.
import { describe, expect, it } from "vitest";

import { COUNTING_RULE } from "../fact-book";
import { JUDUL_KOTAK, JUDUL_LAMPIRAN } from "../fakta-rakit";
import {
  HAL,
  ISI_HAL,
  JAWAB,
  kasusContoh,
  naskah,
  ORDER_CONTOH,
} from "./kasus-contoh.test-helper";
import { kasusDariBaris } from "./kasus";
import {
  barisSintetis,
  INTAKE_SINTETIS,
  ORDER_SINTETIS,
} from "./kasus-sintetis.test-helper";
import { laporanUtuh, PEMISAH_LAMPIRAN, pisahLampiran } from "./lampiran";
import {
  ATURAN_HITUNG_KOTAK,
  AturanHitungError,
  pastikanAturanHitung,
  rakitLaporan,
} from "./rakit";
import { belumSiap } from "./siap";
import { tutupTigaHal } from "./tiga-hal";

const kasus = kasusContoh();
const md = (r: Parameters<typeof laporanUtuh>[0]) => laporanUtuh(r);

describe("the assembly: tables, markers and the writer's own parts", () => {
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
    expect(belumSiap(kasus, r)).toEqual([]);
    expect(r.isi.indexOf("| klinik gigi bagus di Depok |")).toBeLessThan(
      r.isi.indexOf("## 3. Mengapa"),
    );
    expect(r.isi.indexOf("| Situs | Dikutip ChatGPT |")).toBeLessThan(
      r.isi.indexOf("## 5. Apa kata AI"),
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
    expect(r.isi).not.toContain("| Pertanyaan | ChatGPT |\n");
    expect(r.isi.split("| klinik gigi bagus di Depok |").length - 1).toBe(1);
    expect(r.isi).toContain("| jam buka Klinik Contoh Depok |");
    expect(r.isi).toContain(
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
    expect(lama.isi).not.toContain(
      "| Pertanyaan | ChatGPT | Ringkasan AI Google |",
    );
    expect(belumSiap(kasus, lama)).toEqual([]);
    expect(belumSiap(kasus, r)).toEqual([]);
  });

  it("takes out a section 8 the writer adds", () => {
    const r = rakitLaporan(
      kasus,
      `${naskah()}\n\n## 8. Cara kerja dan batasnya\n\nKarangan penulis tentang cara kerja.`,
    );
    expect(md(r)).not.toContain("Karangan penulis");
    expect(r.catatanRakit.join(" ")).toContain("bagian 8");
    expect(belumSiap(kasus, r)).toEqual([]);
  });

  it("puts every table marker as code knows it, however the writer wrote it", () => {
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
    expect(belumSiap(kasus, r)).toEqual([]);
  });

  it("the mock-up's heading quotes the search with straight quotes, as the box does", () => {
    const k = kasusContoh({
      ringkasan: (item) =>
        item === "T1-1"
          ? "Klinik Contoh dan Senyum Dental sering disebut."
          : undefined,
    });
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
    expect(r.isi).toContain(
      '> **Ringkasan AI Google** untuk pencarian "klinik gigi bagus di Depok"',
    );
    expect(r.isi).not.toMatch(/[“”]/);
    // No paragraph that explains the overview: no mock-up, with a note.
    const tanpa = rakitLaporan(k, naskah(), "G-T1-1");
    expect(tanpa.isi).not.toContain("> **Ringkasan AI Google**");
    expect(tanpa.catatanRakit).toContain(
      "paragraf penjelasan Ringkasan AI Google tidak ditemukan: gambar tiruan tidak dipasang",
    );
  });

  it("closes section 1 with the three job titles when the writer did not name them, and says so", () => {
    const tanpaTutup = naskah({
      "naskah-1": JAWAB["naskah-1"].replace(
        /\*\*(?:Pertama|Kedua|Ketiga), [^\n]*\n\n/g,
        "",
      ),
    });
    const r = rakitLaporan(kasus, tanpaTutup);
    expect(belumSiap(kasus, r)).toEqual([]);
    expect(r.tutupDitambah).toBe(true);
    expect(r.catatanRakit.join(" ")).toContain(
      "kode menambah satu baris penutup",
    );
    const satu = r.isi.slice(r.isi.indexOf("## 1. "), r.isi.indexOf("## 2. "));
    expect(satu).toContain(
      `**Tiga hal yang perlu dikerjakan, sesuai prioritasnya:** Pertama, lengkapi halaman behel dengan harga. Kedua, minta ulasan pasien behel di profil Google. Ketiga, tulis jam buka yang sama di situs dan profil.`,
    );
    // Nothing is added when section 1 names all three already.
    const sudah = rakitLaporan(kasus, naskah());
    expect(sudah.isi).not.toContain(
      "**Tiga hal yang perlu dikerjakan, sesuai prioritasnya:**",
    );
    // "Jangan tambahkan harga" does not name "Tambahkan harga": code adds
    // its line, and no hard check depends on that wording.
    const l = rakitLaporan(
      kasus,
      naskah({
        "naskah-1": JAWAB["naskah-1"].replace(
          `**Pertama, ${HAL[0].toLowerCase()}.**`,
          "**Pertama, jangan lengkapi halaman behel dengan harga.**",
        ),
      }),
    );
    expect(belumSiap(kasus, l)).toEqual([]);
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
    expect(
      tutupTigaHal(
        "## 1. Jawaban singkat\n\nTeks.\n\n## 6. Cara\n\n### Hal 1. Tambahkan harga\n\nisi\n\n### Hal 2. Minta ulasan\n\nisi\n\n### Hal 3. Samakan jam buka\n\nisi\n",
      ).teks,
    ).toContain(
      "**Tiga hal yang perlu dikerjakan, sesuai prioritasnya:** Pertama, tambahkan harga.",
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
    expect(md(r)).not.toContain("tabel.test");
    expect(r.isi).toMatch(/Sumber lain\.\[\^1\]/);
    expect(r.isi).toContain("[^1]: https://lain.test/b");
    expect(r.catatanRakit).toContain(
      "1 catatan kaki hanya dirujuk di bagian yang dipotong atau diganti kode: ikut dibuang",
    );
    expect(belumSiap(kasus, r)).toEqual([]);
  });

  it("the draft's own footnote notes come first", () => {
    const r = rakitLaporan(kasus, naskah(), null, ["catatan naskah"]);
    expect(r.catatanRakit[0]).toBe("catatan naskah");
    expect(r.catatanRakit.slice(1)).toEqual(
      rakitLaporan(kasus, naskah(), null).catatanRakit,
    );
  });
});

describe("the writer's own box and appendix", () => {
  // Review 108 B1, review 111 K1: a box heading in the middle of section 1
  // loses only its heading; READY holds the report for a look.
  const tigaHal = HAL.map(
    (t, i) => `**${["Pertama", "Kedua", "Ketiga"][i]}, ${t.toLowerCase()}.**`,
  );
  const satuDari = (t: string) =>
    t.slice(t.indexOf("## 1. Jawaban singkat"), t.indexOf("## 2. "));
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
      const satu = satuDari(r.isi);
      for (const t of tigaHal) expect(satu).toContain(t);
      expect(satu).toContain("Kami bertanya 2 pertanyaan.");
      expect(r.tutupDitambah).toBe(false);
      expect(r.kotakDibuang).toBe(judul.length);
      expect(r.catatanRakit.join(" ")).toContain(
        'judul "Cara kerja audit ini" buatan penulis di dalam bagian 1 dibuang',
      );
      expect(r.kotakDiBagian).toEqual(["1"]);
      expect(belumSiap(kasus, r)).toEqual([
        'judul kotak "Cara kerja" buatan penulis di dalam bagian 1 dibuang kode, teks di bawahnya masih ada: periksa',
      ]);
    },
  );

  // Review 111 K1 (probes b5-*): a box after section 1.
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
      expect(r.isi).toContain("Kami mengajukan 99 pertanyaan.");
      expect(belumSiap(kasus, r)).toEqual([
        `judul kotak "Cara kerja" buatan penulis di dalam bagian ${bagian[0]} dibuang kode, teks di bawahnya masih ada: periksa`,
      ]);
    },
  );

  it("a box before section 1 is taken out whole; one longer than code's own box holds the report", () => {
    const r = rakitLaporan(kasus, naskah());
    const kotakKode = r.isi.slice(
      r.isi.indexOf(JUDUL_KOTAK),
      r.isi.indexOf("## 1. Jawaban singkat"),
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
    expect(pendek.isi).not.toContain("Kami bertanya 2 pertanyaan.");
    expect(pendek.kotakDibuang).toBe(
      "## Cara kerja audit ini\n\nKami bertanya 2 pertanyaan.".length,
    );
    expect(belumSiap(kasus, pendek)).toEqual([]);
    const panjang = sebelum("Kalimat karangan. ".repeat(kotakKode.length / 10));
    expect(belumSiap(kasus, panjang)).toEqual([
      `teks yang dibuang bersama kotak "Cara kerja" buatan penulis (${panjang.kotakDibuang} karakter) lebih panjang dari kotak kode (${kotakKode.trim().length} karakter)`,
    ]);
  });

  // Review 111 K4, fixed at 31c9d99 (H11, in `fakta-rakit.ts`): a box
  // before an opening worded otherwise takes only itself.
  it.each([
    ["an opening worded otherwise", "Ada empat hal yang kami jawab."],
    ["the four points only", ""],
  ])(
    "a writer's box before %s takes only itself (review 111 K4)",
    (_nama, pembuka) => {
      const empat =
        "**Pertama**, bagaimana posisi Klinik Contoh di jawaban ChatGPT.\n\n**Kedua**, mengapa posisinya begitu.\n\n**Ketiga**, klinik mana yang disebut.\n\n**Keempat**, apa yang perlu dikerjakan.";
      const r = rakitLaporan(
        kasus,
        naskah({
          "naskah-1": JAWAB["naskah-1"].replace(
            "\n\n## 1. Jawaban singkat",
            `\n\n## Cara kerja audit ini\n\nKami bertanya 2 pertanyaan.\n\n${pembuka ? `${pembuka}\n\n` : ""}${empat}\n\n## 1. Jawaban singkat`,
          ),
        }),
      );
      expect(r.isi).not.toContain("Kami bertanya 2 pertanyaan.");
      if (pembuka) expect(r.isi).toContain(pembuka);
      expect(r.isi).toContain("**Keempat**, apa yang perlu dikerjakan.");
      expect(r.kotakDibuang).toBe(
        "## Cara kerja audit ini\n\nKami bertanya 2 pertanyaan.".length,
      );
      expect(belumSiap(kasus, r)).toEqual([]);
    },
  );

  // Review 108 N3, second review of PR #280 finding 6, review 111 K7
  // (fixed at 31c9d99, H8).
  it("READY refuses a writer's box or appendix in a form the assembly does not take out; the assembly takes out the known ones", () => {
    const siap = md(rakitLaporan(kasus, naskah()));
    expect(belumSiap(kasus, pisahLampiran(siap))).toEqual([]);
    const sisip = (t: string) =>
      belumSiap(
        kasus,
        pisahLampiran(siap.replace("## 7. ", `${t}\n\nKarangan.\n\n## 7. `)),
      );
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
    // A second "Batasan laporan ini" and an appendix under another name
    // or level are refused; a method heading is a note only.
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
    const metode = rakitLaporan(
      kasus,
      naskah({
        "naskah-5": `${JAWAB["naskah-5"]}\n\n## Metodologi\n\nKami bertanya.`,
      }),
    );
    expect(metode.catatanRakit.join(" ")).toContain('judul "Metodologi" mirip');
    expect(belumSiap(kasus, metode)).toEqual([]);
    const batasan = rakitLaporan(
      kasus,
      naskah({
        "naskah-5": `${JAWAB["naskah-5"]}\n\n## Batasan laporan ini\n\n- Satu hari saja.`,
      }),
    );
    expect(batasan.catatanRakit.join(" ")).toContain(
      'judul "Batasan laporan ini" mirip',
    );
    expect(belumSiap(kasus, batasan)).toEqual([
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
      expect(md(r), judul).not.toContain("Karangan lampiran.");
      expect(belumSiap(kasus, r), judul).toEqual([]);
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
    expect(tebal.isi).not.toContain("Karangan kotak.");
    expect(belumSiap(kasus, tebal)).toEqual([]);
  });
});

describe("the appendix as its own text (the founder, 10 and 11 December 2026)", () => {
  it("the body holds no appendix; the appendix is code's and lists every question; joined, they are the runner's one text", () => {
    const r = rakitLaporan(
      kasus,
      `${naskah()}\n\nTeks dengan catatan.[^1]\n\n[^1]: https://klinikcontoh.test/behel`,
    );
    expect(r.isi).not.toContain(JUDUL_LAMPIRAN);
    expect(r.isi).not.toMatch(/\n---\s*$/);
    // The footnotes end the body; the appendix has none.
    expect(
      r.isi.trimEnd().endsWith("[^1]: https://klinikcontoh.test/behel"),
    ).toBe(true);
    expect(r.lampiran.startsWith(`${JUDUL_LAMPIRAN}\n`)).toBe(true);
    expect(r.lampiran.endsWith("\n")).toBe(true);
    for (const q of kasus.questions) expect(r.lampiran).toContain(q.text);
    const utuh = laporanUtuh(r);
    expect(utuh).toBe(`${r.isi}${PEMISAH_LAMPIRAN}${r.lampiran}`);
    expect(pisahLampiran(utuh)).toEqual({ isi: r.isi, lampiran: r.lampiran });
  });

  it("splitting and joining give back any text to the byte", () => {
    for (const t of [
      "",
      "# Judul\n\nIsi.",
      `# J\n\nIsi.${PEMISAH_LAMPIRAN}${JUDUL_LAMPIRAN}\n\nA${PEMISAH_LAMPIRAN}${JUDUL_LAMPIRAN}\n\nB\n`,
      `# J\n\n${JUDUL_LAMPIRAN}\n\nTanpa garis.\n`,
    ])
      expect(laporanUtuh(pisahLampiran(t))).toBe(t);
    expect(pisahLampiran(`# J\n\n${JUDUL_LAMPIRAN}\n\nx`).lampiran).toBe("");
    // Cut at the first appendix code put after the rule: anything after it
    // is the appendix's.
    expect(
      pisahLampiran(
        `# J\n\nIsi.${PEMISAH_LAMPIRAN}${JUDUL_LAMPIRAN}\n\nA${PEMISAH_LAMPIRAN}${JUDUL_LAMPIRAN}\n\nB\n`,
      ),
    ).toEqual({
      isi: "# J\n\nIsi.",
      lampiran: `${JUDUL_LAMPIRAN}\n\nA${PEMISAH_LAMPIRAN}${JUDUL_LAMPIRAN}\n\nB\n`,
    });
  });
});

// Review 116, 285-N1: the box's counting sentences are the founder's
// words and stay as he wrote them in this PR; a book counted under the
// rule before 7 December never stands next to them.
describe("the box stands only next to a book counted under the rule of 7 December", () => {
  it("every gold recipe case counts its book under rule 2, the rule the box is written for", () => {
    expect(ATURAN_HITUNG_KOTAK).toBe(2);
    expect(COUNTING_RULE).toBe(ATURAN_HITUNG_KOTAK);
    expect(kasus.book.countingRule).toBe(2);
    expect(
      kasusDariBaris({
        orderId: ORDER_SINTETIS,
        intake: INTAKE_SINTETIS,
        baris: barisSintetis,
      }).book.countingRule,
    ).toBe(2);
  });

  it("a rule-1 book (or one with no rule) is refused before anything is assembled", () => {
    for (const countingRule of [undefined, 1, 3]) {
      const lama = { ...kasus, book: { ...kasus.book, countingRule } };
      expect(() => rakitLaporan(lama, naskah()), String(countingRule)).toThrow(
        /aturan hitung/,
      );
      expect(() => pastikanAturanHitung({ countingRule })).toThrow(
        'kotak "Cara kerja audit ini" tidak berlaku',
      );
      // A named error, so the engine can route it to "menunggu Yasir"
      // (288-N2).
      expect(() => rakitLaporan(lama, naskah())).toThrow(AturanHitungError);
      try {
        pastikanAturanHitung({ countingRule });
      } catch (e) {
        expect(e).toBeInstanceOf(AturanHitungError);
        expect((e as AturanHitungError).name).toBe("AturanHitungError");
        expect((e as AturanHitungError).aturan).toBe(countingRule ?? 1);
      }
    }
    expect(() => pastikanAturanHitung({ countingRule: 2 })).not.toThrow();
  });

  it("the founder's counting sentences are in the box as he wrote them (the label sentence in his words of 11 December)", () => {
    const r = rakitLaporan(kasus, naskah());
    expect(r.isi).toContain(
      '- **Cara menghitung.** "Disebut" berarti salah satu bentuk nama di bawah muncul di jawaban AI. Nama yang ditulis sebagai tautan dalam jawaban juga dihitung.\n- Label sumber yang berdiri sendiri, misalnya di baris "Sumber" atau sesudah kalimat selesai, tidak dihitung. Alamat situs juga tidak dihitung.',
    );
    // A link at the end of a sentence counts (the counting rule); the old
    // words "di akhir kalimat" said it did not.
    expect(r.isi).not.toContain("di akhir kalimat");
  });

  it("the made-up order's case is the export's (one order id)", () => {
    expect(kasus.orderId).toBe(ORDER_CONTOH);
  });
});

describe("the three jobs", () => {
  it("READY holds section 6 to three real jobs; length, wording and a fourth heading are reader notes", () => {
    const r = rakitLaporan(kasus, naskah());
    expect(r.catatanRakit.join(" ")).not.toContain("catatan untuk pembaca");
    const tipis = rakitLaporan(
      kasus,
      naskah({ "naskah-5": JAWAB["naskah-5"].replace(ISI_HAL, "Kerjakan.") }),
    );
    expect(belumSiap(kasus, tipis)).toEqual([]);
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
    expect(belumSiap(kasus, empat)).toEqual([]);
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
    expect(belumSiap(kasus, t)).toEqual([]);
    expect(t.catatanRakit).toEqual(
      expect.arrayContaining([
        `catatan untuk pembaca: bagian 1, hal kedua, tampak menyebut Hal 3 dari bagian 6 (Hal 2: "${HAL[1]}")`,
      ]),
    );
  });
});
