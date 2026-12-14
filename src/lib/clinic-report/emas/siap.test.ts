// @vitest-environment node
// READY. Most tests are ported from the runner's spec
// (`scripts/clinic-replay/resep-emas.spec.ts` at 31c9d99): CI runs them
// here, on the spec's own made-up order.
import { describe, expect, it } from "vitest";

import { JUDUL_KOTAK } from "../fakta-rakit";
import {
  HAL,
  ISI_HAL,
  JAWAB,
  kasusContoh,
  naskah,
} from "./kasus-contoh.test-helper";
import { laporanUtuh, pisahLampiran } from "./lampiran";
import { rakitLaporan } from "./rakit";
import {
  belumSiap,
  KURANG_MENAHAN,
  naskahKosong,
  peringatanBentuk,
  statusLaporan,
  tahanLaporan,
} from "./siap";
import { masalahTigaHal } from "./tiga-hal";

const kasus = kasusContoh();
/** READY on a joined text, as the runner's spec called it. */
const siapDari = (
  md: string,
  rakit: { kotakDibuang?: number; kotakDiBagian?: string[] } = {},
) => belumSiap(kasus, { ...pisahLampiran(md), ...rakit });
const siap = laporanUtuh(rakitLaporan(kasus, naskah()));

describe("READY", () => {
  it("is not ready with a section missing, a leftover marker or an internal key", () => {
    expect(
      belumSiap(
        kasus,
        rakitLaporan(
          kasus,
          naskah({
            "naskah-5": "## 7. Hal-hal yang belum menjadi prioritas\n\nIklan.",
          }),
        ),
      ),
    ).toEqual(["bagian 6 tidak ada"]);
    expect(
      belumSiap(
        kasus,
        rakitLaporan(
          kasus,
          naskah({
            "naskah-5": `${JAWAB["naskah-5"]}\n\nSisa [[catatan]] dan chatgpt.T1.sendiri serta [C-T1-1].`,
          }),
        ),
      ),
    ).toEqual([
      "ada penanda [[…]] yang tertinggal",
      "ada kunci buku fakta yang tertinggal",
      "ada tanda dalam kurung siku yang tertinggal",
    ]);
    // A table that survives next to code's, or a code table twice, is
    // not ready either.
    expect(siapDari(siap)).toEqual([]);
    expect(
      siapDari(
        siap.replace(
          "## 3. Mengapa",
          "| Kode | Pertanyaan | Disebut di ChatGPT |\n|---|---|---|\n| T1 | klinik gigi bagus di Depok | 1 dari 2 |\n\n## 3. Mengapa",
        ),
      ),
    ).toEqual(["tabel pertanyaan ganda: tabel buatan penulis masih ada"]);
    expect(
      siapDari(
        siap.replace(
          "## 5. Apa kata AI",
          "| Situs | Dikutip ChatGPT |\n|---|---|\n\n## 5. Apa kata AI",
        ),
      ),
    ).toEqual(["tabel situs dari kode ada 2 kali"]);
    expect(
      siapDari(
        siap.replace("Iklan belum", "Iklan [Profil Google, kode] belum"),
      ),
    ).toEqual(["ada tanda dalam kurung siku yang tertinggal"]);
    expect(siapDari(siap.replace(/^# .*$/m, "Tanpa judul"))).toEqual([
      "judul laporan tidak ada",
    ]);
    expect(
      siapDari(
        siap.replace(
          "## 7. ",
          "(naskah-5: pengganti mode kering, kira-kira 9 karakter)\n\n## 7. ",
        ),
      ),
    ).toEqual(["ada teks pengganti mode kering yang tertinggal"]);
  });

  it("holds section 6 to three real jobs and the profile table", () => {
    const a = siap.indexOf("## 6. ");
    const b = siap.indexOf("## 7. ");
    const kosong = `${siap.slice(0, a)}## 6. Bagaimana meningkatkan posisi klinik Anda di mata AI\n\n${siap.slice(b)}`;
    expect(siapDari(kosong)).toEqual([
      "bagian 6 memuat 0 hal yang perlu dikerjakan, bukan tiga",
    ]);
    const dua = naskah({
      "naskah-5": JAWAB["naskah-5"].replace(
        /### Hal 3\.[\s\S]*?(?=\n## 7\.)/,
        "",
      ),
    });
    expect(belumSiap(kasus, rakitLaporan(kasus, dua))).toEqual([
      "bagian 6 memuat 2 hal yang perlu dikerjakan, bukan tiga",
    ]);
    expect(masalahTigaHal(siap.replace(ISI_HAL, ""))).toEqual([
      "Hal 1 di bagian 6 tidak berisi apa pun",
    ]);
    // The profile table is code's, and required.
    const lines = siap.split("\n");
    const i = lines.indexOf(
      "| Klinik | Rating | Jumlah ulasan | Jam buka Senin |",
    );
    expect(i).toBeGreaterThan(0);
    let j = i;
    while (lines[j + 1]?.startsWith("|")) j += 1;
    expect(
      siapDari([...lines.slice(0, i), ...lines.slice(j + 1)].join("\n")),
    ).toEqual(["tabel profil dari kode tidak ada"]);
    // The gold example's own heading ("### Pekerjaan 1.") counts too.
    expect(
      masalahTigaHal(siap.replace(/### Hal (\d)\./g, "### Pekerjaan $1.")),
    ).toEqual([]);
  });

  it("the box once and before section 1, the one appendix; style is never held", () => {
    const kotak = siap.slice(
      siap.indexOf(JUDUL_KOTAK),
      siap.indexOf("## 1. Jawaban singkat"),
    );
    expect(siapDari(siap.replace(kotak, ""))).toEqual([
      'kotak "Cara kerja audit ini" tidak ada',
    ]);
    expect(
      siapDari(siap.replace(kotak, "").replace("## 7. ", `${kotak}## 7. `)),
    ).toEqual(['kotak "Cara kerja audit ini" tidak sebelum bagian 1']);
    expect(siapDari(siap.replace("## 7. ", `${kotak}## 7. `))).toEqual([
      'kotak "Cara kerja audit ini" ada 2 kali',
      'bagian "Batasan laporan ini" ada 2 kali, padahal kotak kode hanya punya satu',
    ]);
    // A body with no appendix: the separate appendix is missing.
    const r = rakitLaporan(kasus, naskah());
    expect(belumSiap(kasus, { isi: r.isi, lampiran: "" })).toEqual([
      "lampiran pertanyaan dan jawaban tidak ada",
    ]);
    expect(
      siapDari(siap.slice(0, siap.indexOf("\n## Lampiran. Pertanyaan"))),
    ).toEqual(["lampiran pertanyaan dan jawaban tidak ada"]);
    // A writer who keeps the old data line and an opening paragraph is
    // not held: code puts the date line in and says so.
    const lama = rakitLaporan(
      kasus,
      naskah({
        "naskah-1": JAWAB["naskah-1"].replace(
          "\n\n## 1. Jawaban singkat",
          "\n\nLaporan ini menjawab empat hal: posisi, sebab, pesaing, dan saran.\n\nDiperiksa 1 Desember 2026 · 2 pertanyaan · Disusun oleh Nuave\n\n## 1. Jawaban singkat",
        ),
      }),
    );
    expect(belumSiap(kasus, lama)).toEqual([]);
    expect(lama.isi).not.toContain("Diperiksa 1 Desember");
    expect(lama.catatanRakit.join(" ")).toContain(
      'baris data lama di bawah judul ("Diperiksa 1 Desember 2026 · 2 pertanyaan · Disusun oleh Nuave") diganti kode dengan "Audit 1 Desember 2026"',
    );
    // Review 108 N2: READY counts the date lines before section 1.
    expect(
      siapDari(
        siap.replace(
          "## 1. Jawaban singkat",
          "Audit 9 Desember 2026 · 2 pertanyaan\n\n## 1. Jawaban singkat",
        ),
      ),
    ).toEqual(['baris "Audit <tanggal>" sebelum bagian 1 ada 2 kali']);
    expect(siapDari(siap.replace("\nAudit 1 Desember 2026\n", "\n"))).toEqual([
      'baris "Audit <tanggal>" sebelum bagian 1 tidak ada',
    ]);
  });

  // Review 111 K5, fixed at 31c9d99 (H6): a bold label and colon is a date
  // line; a sentence after a comma is not.
  it("a bold date label is a date line, a sentence that starts with Audit <tanggal> is not (review 111 K5)", () => {
    expect(
      siapDari(
        siap.replace(
          "## 1. Jawaban singkat",
          "**Tanggal audit:** 1 Desember 2026\n\n## 1. Jawaban singkat",
        ),
      ),
    ).toEqual(['baris "Audit <tanggal>" sebelum bagian 1 ada 2 kali']);
    expect(
      siapDari(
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
    expect(tebal.isi).not.toContain("**Audit:**");
    expect(belumSiap(kasus, tebal)).toEqual([]);
    // Not cut: the sentence stays in the report.
    const kalimat = rakitLaporan(
      kasus,
      naskah({
        "naskah-1": JAWAB["naskah-1"].replace(
          "\n\n## 1. Jawaban singkat",
          "\n\nAudit 1 Desember 2026, dengan 2 pertanyaan, menunjukkan Klinik Contoh disebut.\n\n## 1. Jawaban singkat",
        ),
      }),
    );
    expect(kalimat.isi).toContain(
      "Audit 1 Desember 2026, dengan 2 pertanyaan, menunjukkan Klinik Contoh disebut.",
    );
  });

  it("holds a report whose section 1 lost its closing; code's own closing line counts", () => {
    const tigaHal = HAL.map(
      (t, i) => `**${["Pertama", "Kedua", "Ketiga"][i]}, ${t.toLowerCase()}.**`,
    );
    const tanpaTutup = tigaHal.reduce(
      (t, h) => t.replace(`${h}\n\n`, ""),
      siap,
    );
    expect(siapDari(tanpaTutup)).toEqual([
      "bagian 1 tidak lagi ditutup dengan tiga hal yang perlu dikerjakan",
    ]);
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
    expect(belumSiap(kasus, kode)).toEqual([]);
  });
});

describe("how a run ends (the founder, 14 December 2026: format is a warning)", () => {
  it("SIAP DIBACA unless something holds it; without an applied editor pair it says so", () => {
    expect(statusLaporan({ tahan: [], pasanganDiterapkan: 1 })).toEqual({
      status: "SIAP DIBACA",
      alasan: [],
    });
    expect(statusLaporan({ tahan: [], pasanganDiterapkan: 0 })).toEqual({
      status: "SIAP DIBACA (TANPA PENYUNTING)",
      alasan: [],
    });
    expect(statusLaporan({ tahan: ["a", "b"], pasanganDiterapkan: 3 })).toEqual(
      {
        status: "TERHENTI",
        alasan: ["laporan ditahan: a; b"],
      },
    );
  });

  it('"### Hal 1:" and one leftover "[H-4]" are warnings: READY finds them, nothing holds the report', () => {
    const titikDua = naskah().replace("### Hal 1. ", "### Hal 1: ");
    expect(titikDua).not.toBe(naskah());
    const sisa = titikDua.replace(
      "## 7.",
      "Satu rujukan tertinggal [H-4] di sini.\n\n## 7.",
    );
    expect(sisa).not.toBe(titikDua);
    const r = rakitLaporan(kasus, sisa);
    const kurang = belumSiap(kasus, r);
    expect(kurang).toContain(
      "bagian 6 memuat 2 hal yang perlu dikerjakan, bukan tiga",
    );
    expect(kurang).toContain("ada tanda dalam kurung siku yang tertinggal");
    const tahan = tahanLaporan({ naskah: sisa, kurang });
    expect(tahan).toEqual([]);
    expect(peringatanBentuk(kurang)).toEqual(kurang);
    expect(statusLaporan({ tahan, pasanganDiterapkan: 1 }).status).toBe(
      "SIAP DIBACA",
    );
  });

  it("holds only an empty writer's text or a missing appendix", () => {
    // Every line READY can find, but the appendix, is a warning.
    expect(KURANG_MENAHAN).toEqual([
      "lampiran pertanyaan dan jawaban tidak ada",
    ]);
    const semua = [
      "judul laporan tidak ada",
      "bagian 3 tidak ada",
      "tabel merek dari kode tidak ada",
      "tabel pertanyaan dari kode ada 3 kali",
      "tabel profil ganda: tabel buatan penulis masih ada",
      "2 pertanyaan tidak ada di tabel pertanyaan (T1, T2)",
      "bagian 6 memuat 2 hal yang perlu dikerjakan, bukan tiga",
      "Hal 2 di bagian 6 tidak berisi apa pun",
      'kotak "Cara kerja audit ini" tidak ada',
      'kotak "Cara kerja audit ini" ada 2 kali',
      'kotak "Cara kerja audit ini" tidak sebelum bagian 1',
      'baris "Audit <tanggal>" sebelum bagian 1 tidak ada',
      "bagian 1 tidak lagi ditutup dengan tiga hal yang perlu dikerjakan",
      'teks yang dibuang bersama kotak "Cara kerja" buatan penulis (900 karakter) lebih panjang dari kotak kode (400 karakter)',
      'judul kotak "Cara kerja" buatan penulis di dalam bagian 3 dibuang kode, teks di bawahnya masih ada: periksa',
      'kotak "Cara kerja" buatan penulis masih ada ("## Cara kerja")',
      'lampiran buatan penulis masih ada ("## Lampiran")',
      'bagian "Batasan laporan ini" ada 2 kali, padahal kotak kode hanya punya satu',
      "ada penanda [[…]] yang tertinggal",
      "ada kunci buku fakta yang tertinggal",
      "ada tanda dalam kurung siku yang tertinggal",
      "ada teks pengganti mode kering yang tertinggal",
      "ada sisa catatan sumber yang tertinggal",
    ];
    expect(tahanLaporan({ naskah: naskah(), kurang: semua })).toEqual([]);
    expect(peringatanBentuk(semua)).toEqual(semua);
    // The appendix line holds, and stays out of the warnings.
    const tanpaLampiran = [...semua, ...KURANG_MENAHAN];
    expect(tahanLaporan({ naskah: naskah(), kurang: tanpaLampiran })).toEqual(
      KURANG_MENAHAN,
    );
    expect(peringatanBentuk(tanpaLampiran)).toEqual(semua);
    // An empty writer's text holds, whatever code would put around it.
    expect(tahanLaporan({ naskah: "", kurang: [] })).toEqual([
      "naskah penulis kosong",
    ]);
    // A missing appendix: READY says so.
    const r = rakitLaporan(kasus, naskah());
    expect(belumSiap(kasus, { isi: r.isi, lampiran: "" })).toContain(
      "lampiran pertanyaan dan jawaban tidak ada",
    );
  });

  it("naskahKosong: read on the writer's text, before code's tables, date, box and appendix", () => {
    for (const kosong of [
      "",
      "   \n\n\t",
      "[[tabel:pertanyaan]]\n\n[[tabel:merek]]\n[[ringkasan-ai-google]]",
      "## \n---\n> \n* * *",
    ])
      expect(naskahKosong(kosong), JSON.stringify(kosong)).toBe(true);
    for (const isi of ["Klinik", "## 1. Jawaban singkat", "7", naskah()])
      expect(naskahKosong(isi)).toBe(false);
    // The same empty text, assembled: code's parts make it look full, so
    // the check is never made on the assembled report.
    const rakitan = rakitLaporan(kasus, "");
    expect(rakitan.isi.length).toBeGreaterThan(1_000);
    expect(naskahKosong(rakitan.isi)).toBe(false);
  });
});
