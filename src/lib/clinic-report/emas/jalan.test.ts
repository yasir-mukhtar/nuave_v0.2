// @vitest-environment node
// Whole runs of the gold recipe's sequence (`urutanEmas`, through the
// test helper `jalurBayar`) on the runner spec's made-up order, every call
// answered. Ported from the runner's spec
// (`scripts/clinic-replay/resep-emas.spec.ts` at 31c9d99), its paid runs
// with a stand-in model: what the runs show of the sheet, the draft, the
// assembly, READY and the flags. The calls themselves, the spend book and
// the retries are the engine's (PR 6b).
import { describe, expect, it } from "vitest";

import { JUDUL_KOTAK } from "../fakta-rakit";
import { jalurBayar } from "./jalur.test-helper";
import {
  jawab,
  JAWAB,
  kasusContoh,
  naskah,
  PELEMAH,
} from "./kasus-contoh.test-helper";
import { laporanUtuh } from "./lampiran";
import { rakitLaporan } from "./rakit";

const kasus = kasusContoh();
const siap = laporanUtuh(rakitLaporan(kasus, naskah()));

describe("the sheet in a whole run", () => {
  it("the summary is written last and goes to the front of the sheet", () => {
    const h = jalurBayar(kasus, jawab());
    expect(h.prompts.map((p) => p.langkah)).toEqual([
      "rencana",
      "temuan-1",
      "pembanding",
      "saran",
      "tutup",
      "cerita",
      "naskah-1",
      "naskah-2",
      "naskah-3",
      "naskah-4",
      "naskah-5",
      "sunting-1",
      "sunting-2",
    ]);
    // The summary call gets the evidence that weakens job 1.
    expect(h.prompts[5].teks).toContain(PELEMAH);
    const lembar = h.lembar;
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
    expect(lembar).toContain("## 9. Tiga hal yang perlu dikerjakan");
    // Each writer call gets the whole sheet and every earlier part.
    const n5 = h.prompts.find((p) => p.langkah === "naskah-5")!.teks;
    expect(n5).toContain("=== lembar-temuan.md ===");
    expect(n5).toContain("## 8. Temuan");
    for (const l of ["naskah-1", "naskah-2", "naskah-3", "naskah-4"])
      expect(n5).toContain(JAWAB[l].trim().split("\n")[0]);
  });

  it("no flag, no correction call", () => {
    const h = jalurBayar(kasus, jawab());
    expect(h.tandaLembar).toEqual([]);
    expect(h.koreksi).toBeNull();
    expect(h.lembar).toBe(h.lembarAwal);
  });

  it("a count of the sheet that differs from the fact book goes back to the investigator once, right after the summary", () => {
    const salah = JAWAB.cerita.replace("1 dari 2", "2 dari 2");
    const h = jalurBayar(
      kasus,
      jawab({
        cerita: salah,
        "koreksi-lembar":
          '{"ganti":[{"lama":"di 2 dari 2 jawaban untuk \\"klinik gigi bagus","baru":"di 1 dari 2 jawaban untuk \\"klinik gigi bagus"}]}',
      }),
    );
    const urut = h.prompts.map((p) => p.langkah);
    expect(urut.filter((l) => l === "koreksi-lembar")).toHaveLength(1);
    expect(urut.indexOf("koreksi-lembar")).toBe(urut.indexOf("cerita") + 1);
    expect(h.koreksi).toEqual({
      tanda: 1,
      diterapkan: 1,
      gagal: [],
      jalan: true,
    });
    expect(h.lembar).toContain('di 1 dari 2 jawaban untuk "klinik gigi bagus');
    expect(h.status).toBe("SIAP DIBACA");
  });
});

describe("the draft's footnotes in a whole run", () => {
  it("carries an outside source's address from the sheet to a footnote of the report, numbered once over the writer's parts", () => {
    const h = jalurBayar(
      kasus,
      jawab({
        "temuan-1": JAWAB["temuan-1"].replace(
          "- Halaman behel memuat jenis behel [H-1].",
          "- Halaman behel memuat jenis behel. Alamat: https://klinikcontoh.test/behel [H-1]",
        ),
        "naskah-2": `${JAWAB["naskah-2"]} Senyum Dental menulis rating di halamannya.[^1]\n\n[^1]: https://senyumdental.test/depok`,
        "naskah-4": JAWAB["naskah-4"].replace(
          "ChatGPT menulis jam buka klinik.",
          "ChatGPT menulis jam buka klinik. Halaman behel klinik memuat jenis behel.[^1]\n\n[^1]: https://klinikcontoh.test/behel",
        ),
      }),
    );
    expect(h.status, h.alasan.join("; ")).toBe("SIAP DIBACA");
    // The address reaches the writer, without the evidence number.
    expect(h.prompts.find((p) => p.langkah === "naskah-1")!.teks).toContain(
      "- Halaman behel memuat jenis behel. Alamat: https://klinikcontoh.test/behel",
    );
    const isi = h.laporan.isi;
    expect(isi).toContain("Senyum Dental menulis rating di halamannya.[^1]");
    expect(isi).toContain("Halaman behel klinik memuat jenis behel.[^2]");
    // The footnotes end the body; the appendix is its own text.
    expect(
      isi.endsWith(
        "[^1]: https://senyumdental.test/depok\n[^2]: https://klinikcontoh.test/behel",
      ),
    ).toBe(true);
    expect(h.laporan.lampiran).not.toContain("[^");
    expect(h.kurang).toEqual([]);
    // The checker compared both addresses and read no number from them.
    expect(h.cek.tanda).toEqual([]);
    expect(h.cek.ringkas).toMatchObject({ alamat: 2, alamatCocok: 2 });
    expect(
      h.cek.takTercek.filter((t) => /\[\^|https?:/.test(t.kalimat)),
    ).toEqual([]);
  });

  // Second review of PR #280, finding 2.
  it("a writer's part whose [^1] has no text never takes another part's address", () => {
    const h = jalurBayar(
      kasus,
      jawab({
        "naskah-2": `${JAWAB["naskah-2"]} Senyum Dental menulis rating di halamannya.[^1]`,
        "naskah-4": JAWAB["naskah-4"].replace(
          "ChatGPT menulis jam buka klinik.",
          "ChatGPT menulis jam buka klinik. Halaman behel klinik memuat jenis behel.[^1]\n\n[^1]: https://klinikcontoh.test/behel",
        ),
      }),
    );
    expect(h.status, h.alasan.join("; ")).toBe("SIAP DIBACA");
    const isi = h.laporan.isi;
    expect(isi).toContain("Senyum Dental menulis rating di halamannya.\n");
    expect(isi).toContain("Halaman behel klinik memuat jenis behel.[^1]");
    expect(isi).toContain("[^1]: https://klinikcontoh.test/behel");
    expect(h.catatanNaskah).toEqual([
      "1 rujukan catatan kaki tanpa isi di bagian tulisannya sendiri dibuang ([^1])",
    ]);
    expect(h.laporan.catatanRakit[0]).toBe(h.catatanNaskah[0]);
  });
});

describe("how a whole run ends", () => {
  it("a whole run: every step once, assembled by code, ends SIAP DIBACA", () => {
    const h = jalurBayar(kasus, jawab());
    expect(h.status).toBe("SIAP DIBACA");
    expect(h.alasan).toEqual([]);
    expect(h.koreksi).toBeNull();
    // The second editor's pair differed by a double space: applied loosely.
    expect(h.suntingan.pasangan).toEqual({
      diterapkan: 1,
      longgar: 1,
      gagal: [],
    });
    expect(h.suntingan.penyunting).toBe("selesai");
    const isi = h.laporan.isi;
    expect(isi).toContain("Lengkapi halaman behel dengan harga.");
    expect(isi).not.toContain("[[tabel:");
    expect(isi).toContain("| klinik gigi bagus di Depok |");
    expect(isi).toContain("| jam buka Klinik Contoh Depok |");
    expect(isi).toContain(
      "| Pertanyaan | Disebut di ChatGPT | Disebut di Ringkasan AI Google* |",
    );
    expect(isi).toContain(
      "| Klinik | Disebut di ChatGPT | Disebut di Ringkasan AI Google* |",
    );
    expect(isi).toContain("| Situs | Dikutip ChatGPT |");
    // The founder's shape: the date line, the box before section 1, and
    // one appendix, its own text; no Lampiran A or B.
    expect(isi).toContain("\n\nAudit 1 Desember 2026\n\n");
    expect(isi.indexOf(JUDUL_KOTAK)).toBeLessThan(
      isi.indexOf("## 1. Jawaban singkat"),
    );
    expect(h.laporan.lampiran).toMatch(
      /^## Lampiran\. Pertanyaan dan jawaban lengkap, per putaran\n/,
    );
    expect(laporanUtuh(h.laporan)).not.toMatch(/Lampiran [AB]\b/);
    expect(h.lembar).toContain("## 1. Data laporan");
    expect(h.lembar).not.toContain("(tidak ada temuan lagi)");
  });

  // PR 8 (the founder, 14 December 2026): format is a warning. What READY
  // finds stays on the report as `kurang`, and the report stays SIAP
  // DIBACA; only an empty writer's text or a missing appendix holds it.
  it("a run whose report lacks a part stays SIAP DIBACA, the part named as a warning", () => {
    const h = jalurBayar(
      kasus,
      jawab({
        "naskah-5": "## 7. Hal-hal yang belum menjadi prioritas\n\nIklan.",
        "sunting-2": '{"ganti":[]}',
      }),
    );
    expect(h.status).toMatch(/^SIAP DIBACA/);
    expect(h.kurang).toEqual(["bagian 6 tidak ada"]);
    expect(h.tahan).toEqual([]);
    expect(h.alasan).toEqual([]);
  });

  // Review 111 K1: the box heading left inside a section reaches a whole
  // run, as a warning.
  it("a run whose writer left a box heading inside a section stays SIAP DIBACA, its text kept, the heading named", () => {
    const h = jalurBayar(
      kasus,
      jawab({
        "naskah-5": `${JAWAB["naskah-5"]}\n\n## Cara kerja dan batasnya\n\nKami mengajukan 99 pertanyaan.`,
      }),
    );
    expect(h.status).toMatch(/^SIAP DIBACA/);
    expect(h.kurang).toEqual([
      'judul kotak "Cara kerja" buatan penulis di dalam bagian 7 dibuang kode, teks di bawahnya masih ada: periksa',
    ]);
    expect(h.tahan).toEqual([]);
    expect(h.laporan.isi).toContain("Kami mengajukan 99 pertanyaan.");
  });

  // Review 111 K3 (M06): the long box reaches a whole run, as a warning.
  it("a run whose writer's box before section 1 took more than a box holds stays SIAP DIBACA, with the warning", () => {
    const kotakKode = siap.slice(
      siap.indexOf(JUDUL_KOTAK),
      siap.indexOf("## 1. Jawaban singkat"),
    );
    const h = jalurBayar(
      kasus,
      jawab({
        "naskah-1": JAWAB["naskah-1"].replace(
          "## 1. Jawaban singkat",
          `## Cara kerja audit ini\n\n${"Kalimat karangan. ".repeat(kotakKode.length / 10)}\n\n## 1. Jawaban singkat`,
        ),
      }),
    );
    expect(h.status).toMatch(/^SIAP DIBACA/);
    expect(h.kurang).toHaveLength(1);
    expect(h.kurang[0]).toMatch(
      /^teks yang dibuang bersama kotak "Cara kerja" buatan penulis \(\d+ karakter\) lebih panjang dari kotak kode \(\d+ karakter\)$/,
    );
    expect(h.laporan.kotakDibuang).toBeGreaterThan(kotakKode.trim().length);
  });

  it("a run whose writer wrote nothing ends TERHENTI, though code's tables, box and appendix fill the report", () => {
    const kosong = "(tidak ada temuan lagi)";
    const h = jalurBayar(
      kasus,
      jawab({
        "naskah-1": kosong,
        "naskah-2": kosong,
        "naskah-3": kosong,
        "naskah-4": kosong,
        "naskah-5": kosong,
        "sunting-1": '{"ganti":[]}',
      }),
    );
    expect(h.suntingan.teks.trim()).toBe("");
    // The assembled body is far from empty: code's parts are in it.
    expect(h.laporan.isi.length).toBeGreaterThan(1_000);
    expect(h.tahan).toEqual(["naskah penulis kosong"]);
    expect(h.status).toBe("TERHENTI");
    expect(h.alasan).toEqual(["laporan ditahan: naskah penulis kosong"]);
  });

  // Ported from the runner's spec (`resep-emas.spec.ts` at 31c9d99).
  it("a flag on the report is listed apart and never applied to the text, nor holds it", () => {
    const h = jalurBayar(
      kasus,
      jawab({
        "naskah-1": JAWAB["naskah-1"].replace("1 dari 2", "2 dari 2"),
      }),
    );
    expect(h.cek.tanda.map((t) => t.jenis)).toEqual(["hitungan-nilai"]);
    expect(h.laporan.isi).toContain("di 2 dari 2 jawaban");
    expect(h.kurang).toEqual([]);
    expect(h.status).toBe("SIAP DIBACA");
  });
});
