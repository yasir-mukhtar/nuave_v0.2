// @vitest-environment node
// The findings sheet. Most tests are ported from the runner's spec
// (`scripts/clinic-replay/resep-emas.spec.ts` at 31c9d99): CI runs them
// here, on the spec's own made-up order.
import { describe, expect, it } from "vitest";

import { cekFakta } from "../cek-fakta";
import { WRITING_RULES } from "../recipe-texts";
import { kasusUntukCek } from "./cek";
import { JAWAB, kasusContoh } from "./kasus-contoh.test-helper";
import {
  koreksiLembar,
  lembarKode,
  lembarUntukPenulis,
  pilihanGambar,
  pilihRingkasan,
  susunLembar,
  TANDA_DALAM,
  tandaLembar,
} from "./lembar";
import {
  bagianLembar,
  dasarPenulis,
  garisBesar,
  promptKoreksi,
  promptLembar,
} from "./prompt";

const kasus = kasusContoh();

describe("the sheet code writes", () => {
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
    expect(
      base.startsWith(
        WRITING_RULES.slice(WRITING_RULES.indexOf("Anda menulis laporan")),
      ),
    ).toBe(true);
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

  it("strips every internal tag from the sheet; a footnote and a code marker stay", () => {
    expect(
      lembarUntukPenulis(
        "Rating 4,8 dari 191 ulasan [Profil Google, kode].\nDikutip di 5 jawaban [C-A2-1 sampai C-A2-5, H-12].\nFDC disebut [kode, C-T1-1] dan [hitungan].\n[[tabel:merek]]\nChatGPT menulis [Awal sorotan] biasa.",
      ),
    ).toBe(
      "Rating 4,8 dari 191 ulasan.\nDikutip di 5 jawaban.\nFDC disebut dan.\n[[tabel:merek]]\nChatGPT menulis [Awal sorotan] biasa.",
    );
    expect(lembarUntukPenulis("- Fakta [C-H3-2].\n- Halaman [H-4].")).toBe(
      "- Fakta.\n- Halaman.",
    );
    expect(
      new RegExp(TANDA_DALAM.source, "i").test("Sumber lain.[^1] [[tabel:x]]"),
    ).toBe(false);
    expect(new RegExp(TANDA_DALAM.source, "i").test("[buku fakta]")).toBe(true);
  });

  it("a part that says there are no more findings never reaches the sheet", () => {
    const lembar = susunLembar(kasus, [
      JAWAB["temuan-1"],
      "  (tidak ada temuan lagi)  ",
      JAWAB.cerita,
    ]);
    expect(lembar).not.toContain("(tidak ada temuan lagi)");
    expect(lembar.endsWith("\n")).toBe(true);
  });
});

describe("the AI Overview mock-up's answer", () => {
  it("the investigator's pick, or code's when the pick is missing or not an overview that showed", () => {
    // The small order has no AI Overview: add one that shows.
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
    // No overview showed at all: code says there is none.
    expect(pilihRingkasan(kasus)).toBeNull();
    expect(susunLembar(kasus, [JAWAB.cerita])).toContain(
      "Tidak ada Ringkasan AI Google yang bisa dijadikan gambar.",
    );
  });
});

describe("the sheet's one correction", () => {
  const salah = JAWAB.cerita.replace("1 dari 2", "2 dari 2");
  const parts = [
    JAWAB["temuan-1"],
    JAWAB.pembanding,
    JAWAB.saran,
    JAWAB.tutup,
    salah,
  ];

  it("a count of the sheet that differs from the fact book goes back to the investigator once", () => {
    const lembar = susunLembar(kasus, parts);
    const tanda = tandaLembar(kasus, lembar);
    expect(tanda).toHaveLength(1);
    expect(tanda[0].jenis.startsWith("hitungan")).toBe(true);
    expect(promptKoreksi({ bagian: parts.join("\n\n"), tanda })).toContain(
      "buku fakta mencatat 1 dari 2",
    );
    const r = koreksiLembar(
      lembar,
      tanda,
      '{"ganti":[{"lama":"di 2 dari 2 jawaban untuk \\"klinik gigi bagus","baru":"di 1 dari 2 jawaban untuk \\"klinik gigi bagus"}]}',
    );
    expect(r.koreksi).toEqual({
      tanda: 1,
      diterapkan: 1,
      gagal: [],
      jalan: true,
    });
    expect(r.lembar).toContain('di 1 dari 2 jawaban untuk "klinik gigi bagus');
    expect(r.lembar).not.toContain(
      'di 2 dari 2 jawaban untuk "klinik gigi bagus',
    );
  });

  it("a correction answer in a fence with curly quotes still applies, and keeps the sheet's markers", () => {
    const lembar = susunLembar(kasus, parts);
    const r = koreksiLembar(
      lembar,
      tandaLembar(kasus, lembar),
      "```json\n{“ganti”:[{“lama”:“di 2 dari 2 jawaban untuk “klinik gigi bagus”,“baru”:“di 1 dari 2 jawaban untuk “klinik gigi bagus”}]}\n```",
    );
    expect(r.koreksi).toEqual({
      tanda: 1,
      diterapkan: 1,
      gagal: [],
      jalan: true,
    });
    for (const nama of ["pertanyaan", "merek", "situs", "profil"])
      expect(r.lembar).toContain(`\n[[tabel:${nama}]]\n`);
    // A pair that rewrote a marker leaves it as code knows it.
    const ubah = koreksiLembar(
      lembar,
      [],
      '{"ganti":[{"lama":"[[tabel:merek]]","baru":"[[Tabel: Merek]]"}]}',
    );
    expect(ubah.koreksi.diterapkan).toBe(1);
    expect(ubah.lembar).toContain("\n[[tabel:merek]]\n");
    expect(ubah.lembar).not.toContain("[[Tabel: Merek]]");
  });

  it("a correction that failed, or whose pairs do not apply, never ends the run: the sheet goes on as written", () => {
    const lembar = susunLembar(kasus, parts);
    const tanda = tandaLembar(kasus, lembar);
    const gagal = koreksiLembar(lembar, tanda, null);
    expect(gagal.koreksi).toEqual({
      tanda: 1,
      diterapkan: 0,
      gagal: [],
      jalan: false,
    });
    expect(gagal.lembar).toBe(lembar);
    const tidakAda = koreksiLembar(
      lembar,
      tanda,
      '{"ganti":[{"lama":"kalimat yang tidak ada di lembar","baru":"x"}]}',
    );
    expect(tidakAda.koreksi).toEqual({
      tanda: 1,
      diterapkan: 0,
      gagal: ["kalimat yang tidak ada di lembar"],
      jalan: true,
    });
    expect(tidakAda.lembar).toContain(
      'di 2 dari 2 jawaban untuk "klinik gigi bagus',
    );
  });
});
