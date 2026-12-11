// @vitest-environment node
/**
 * The fact checker (`src/lib/clinic-report/cek-fakta.ts`) on exported
 * orders (`.clinic-fixtures/`, never in Git).
 *
 * - `npm run clinic:cek-fakta -- <order id> --laporan <file.md>
 *   [--catatan <file>]` writes the "perlu dilihat" list of one report;
 *   `npm run clinic:cek-fakta -- --kasus <file> [--keluar <file>]` scores
 *   a file of cases (`cek-fakta-cli.mjs`). Both run the first block.
 * - The checker on the two reports of 5 December kept in the repository,
 *   against the AC-07 export, and on the Orange export (a second clinic,
 *   an order made before name forms were stored). Skipped when the
 *   exports are absent.
 *
 *   npx vitest run --config vitest.live-provider.config.ts scripts/clinic-replay/cek-fakta.spec.ts
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

import {
  bacaCatatan,
  cekFakta,
  perluDilihat,
  putusanKalimat,
  type CatatanSumber,
  type HasilCek,
  type KasusCek,
  type KasusUji,
} from "../../src/lib/clinic-report/cek-fakta";
import { kasusUntukCek, muatKasus } from "./kasus-ekspor";
import { FIXTURES, savedOrderIds } from "./load";

/** Source notes from a file: a JSON list, or lines "kalimat || kunci". */
function catatanDari(file: string | undefined): CatatanSumber[] | undefined {
  if (!file) return undefined;
  const text = readFileSync(file, "utf8");
  try {
    const v = JSON.parse(text) as CatatanSumber[];
    if (Array.isArray(v)) return v.filter((c) => c?.kalimat && c?.kunci);
  } catch {
    // Not JSON: the notes as the investigator wrote them.
  }
  return bacaCatatan(text);
}

/** The exported order of a clinic named in a case ("nirmala", "orange",
 * or an order id): an order with stored name forms first. */
function kasusKlinik(): (klinik: string) => KasusCek {
  const seen = new Map<string, KasusCek>();
  const ids = savedOrderIds().sort(
    (a, b) =>
      Number(existsSync(join(FIXTURES, b, "name-forms.json"))) -
      Number(existsSync(join(FIXTURES, a, "name-forms.json"))),
  );
  const names = new Map<string, string>();
  for (const id of ids) {
    const order = JSON.parse(
      readFileSync(join(FIXTURES, id, "order.json"), "utf8"),
    )[0].results[0] as { intake_json: string };
    names.set(
      id,
      String(JSON.parse(order.intake_json).name ?? "").toLowerCase(),
    );
  }
  return (klinik) => {
    const key = klinik.trim().toLowerCase();
    const id =
      ids.find((x) => x === key || (key.length >= 4 && x.startsWith(key))) ??
      ids.find(
        (x) => names.get(x)!.includes(key) || key.includes(names.get(x)!),
      );
    if (!id) throw new Error(`Tidak ada ekspor untuk klinik "${klinik}".`);
    if (!seen.has(id))
      seen.set(id, kasusUntukCek(muatKasus(join(FIXTURES, id), id)));
    return seen.get(id)!;
  };
}

describe.runIf(!!process.env.CLINIC_CEK)("npm run clinic:cek-fakta", () => {
  it("checks one report, or scores a file of cases", () => {
    const kasusFile = process.env.CLINIC_CEK_KASUS;
    if (kasusFile) {
      const text = readFileSync(kasusFile, "utf8").trim();
      const cases: KasusUji[] = text.startsWith("[")
        ? (JSON.parse(text) as KasusUji[])
        : text
            .split("\n")
            .filter((l) => l.trim())
            .map((l) => JSON.parse(l) as KasusUji);
      const find = kasusKlinik();
      const out = cases.map((c) => putusanKalimat(c, find(c.klinik)));
      const json = `${out.map((o) => JSON.stringify(o)).join("\n")}\n`;
      if (process.env.CLINIC_CEK_KELUAR)
        writeFileSync(process.env.CLINIC_CEK_KELUAR, json);
      else console.info(json);
      console.info(
        `${cases.length} kasus; ditandai ${out.filter((o) => o.ditandai).length}; tidak bisa dicek ${out.filter((o) => o.jenis === "tidak-bisa-dicek").length}.`,
      );
      return;
    }
    const orderId = process.env.CLINIC_CEK_ORDER ?? "";
    const dir = resolve(join(FIXTURES, orderId));
    expect(existsSync(dir), `tidak ada ekspor di ${dir}`).toBe(true);
    const laporan = process.env.CLINIC_CEK_LAPORAN ?? "";
    expect(existsSync(laporan), `tidak ada laporan di ${laporan}`).toBe(true);
    const hasil = cekFakta({
      laporan: readFileSync(laporan, "utf8"),
      kasus: kasusUntukCek(muatKasus(dir, orderId)),
      catatan: catatanDari(process.env.CLINIC_CEK_CATATAN),
    });
    const md = perluDilihat(hasil, laporan);
    const keluar =
      process.env.CLINIC_CEK_KELUAR ??
      laporan.replace(/\.md$/, "") + ".perlu-dilihat.md";
    writeFileSync(keluar, md);
    writeFileSync(
      keluar.replace(/\.md$/, ".json"),
      `${JSON.stringify(hasil, null, 2)}\n`,
    );
    console.info(
      `Tanda: ${hasil.tanda.length}. Tidak bisa dicek otomatis: ${hasil.takTercek.length}. Daftar: ${keluar}`,
    );
  }, 300_000);
});

const AC07 = "70bd8f53feca367a204fbf4fa5c35ef9";
const ORANGE = "849d94f1f2c5860f402aeaaf3abad841";
const M5 = "experiments/laporan-konsultan/m5-nirmala-selesai/hasil";

describe.runIf(existsSync(join(FIXTURES, AC07, "ask-chatgpt.json")))(
  "pemeriksa fakta pada laporan 5 Desember (ekspor AC-07)",
  () => {
    // Read when a test of this block runs: Vitest collects a skipped block
    // too, and without the export reading it here stopped the whole file,
    // the `npm run clinic:cek-fakta` block included.
    let kasus: KasusCek;
    let sebelum: HasilCek;
    let akhir: HasilCek;
    beforeAll(() => {
      kasus = kasusUntukCek(muatKasus(join(FIXTURES, AC07), AC07));
      sebelum = cekFakta({
        laporan: readFileSync(join(M5, "laporan-sebelum-baca.md"), "utf8"),
        kasus,
      });
      akhir = cekFakta({
        laporan: readFileSync(join(M5, "laporan.md"), "utf8"),
        kasus,
      });
    }, 120_000);

    it("catches the count the second reader corrected: a site cited, written as the name mentioned", () => {
      const nine = sebelum.tanda.filter((t) => /9 dari 70/.test(t.alasan));
      expect(nine.length).toBeGreaterThanOrEqual(3);
      expect(nine.every((t) => t.jenis === "hitungan-ukuran")).toBe(true);
      expect(nine[0].alasan).toContain("situs klinik dikutip");
      // "dokter gigi spesialis ortodonti": 4 of 5 cite the site, 3 name it.
      expect(
        sebelum.tanda.some(
          (t) => t.jenis === "hitungan-ukuran" && /4 dari 5/.test(t.alasan),
        ),
      ).toBe(true);
      // The corrected report no longer writes it.
      expect(akhir.tanda.some((t) => /9 dari 70/.test(t.alasan))).toBe(false);
    });

    it("leaves the corrected report with at most five flags, each a count that differs from the fact book", () => {
      expect(akhir.tanda.length).toBeLessThanOrEqual(5);
      expect(akhir.tanda.every((t) => t.jenis === "hitungan-nilai")).toBe(true);
      // FDC: the report says 45 of 70, the fact book 44.
      expect(akhir.tanda.some((t) => /45 dari 70/.test(t.alasan))).toBe(true);
      // No quote of either report is missing from the evidence.
      for (const h of [sebelum, akhir]) {
        expect(h.tanda.filter((t) => t.jenis.startsWith("kutipan"))).toEqual(
          [],
        );
        expect(h.ringkas.kutipan).toBeGreaterThan(60);
      }
    });

    it("lists the sentences with numbers it cannot map apart, never as flags", () => {
      expect(akhir.takTercek.length).toBeGreaterThan(10);
      expect(akhir.ringkas.hitunganCocok).toBeGreaterThan(100);
      const md = perluDilihat(akhir, "laporan 5 Desember");
      expect(md).toContain("tidak bisa dicek otomatis");
      expect(md).toContain("<details>");
    });

    it("flags a moved quote, a wrong price source, a profile said to be missing, and a refuted absence", () => {
      const cek = (laporan: string) => cekFakta({ laporan, kasus }).tanda;
      // A sentence ChatGPT wrote, said to stand on the clinic's own site.
      expect(
        cek(
          'Situs Anda menulis "sayangnya harga pemasangan behel belum dicantumkan secara terbuka di website mereka".',
        ).map((t) => t.jenis),
      ).toEqual(["kutipan-sumber-lain"]);
      expect(
        cek(
          'ChatGPT menulis "sayangnya harga pemasangan behel belum dicantumkan secara terbuka di website mereka".',
        ),
      ).toEqual([]);
      expect(
        cek(
          'ChatGPT menulis "klinik ini memberi garansi behel seumur hidup untuk semua pasien".',
        ).map((t) => t.jenis),
      ).toEqual(["kutipan-tidak-ada"]);
      // A price that stands in AI answers only, said to be on the site.
      expect(
        cek(
          "Halaman pasang behel di situs Anda menulis harga Rp12.000.000.",
        ).map((t) => t.jenis),
      ).toEqual(["nilai-tidak-ada"]);
      expect(
        cek(
          'Ringkasan AI Google untuk "harga behel di Nirmala Dental Depok" menulis harga Rp12.000.000.',
        ),
      ).toEqual([]);
      // The profile was fetched (rating 4.8, 191 reviews).
      expect(
        cek(
          "Nirmala Dental belum punya profil Google, jadi buat profil Google lebih dulu.",
        ).map((t) => t.jenis),
      ).toContain("profil");
      expect(
        cek("Profil Google Nirmala mencatat rating 4.8 dari 191 ulasan."),
      ).toEqual([]);
      expect(
        cek("Profil Google Nirmala mencatat rating 4.8 dari 950 ulasan.").map(
          (t) => t.jenis,
        ),
      ).toEqual(["nilai-tidak-ada"]);
      // The braces page has no price; the home page names its partners.
      expect(
        cek("Halaman pasang behel di situs Anda tidak menulis harga."),
      ).toEqual([]);
      expect(
        cek("Beranda situs Anda tidak menyebut asuransi.").map((t) => t.jenis),
      ).toEqual(["ketiadaan"]);
    });

    it("reads a count through its source note, and catches a note that points at another measure", () => {
      const laporan =
        "Untuk pertanyaan tanpa nama, ChatGPT menyebut Nirmala di 9 dari 70 jawaban.";
      const benar = cekFakta({
        laporan:
          "Untuk pertanyaan tanpa nama, ChatGPT mengutip situs Anda di 9 dari 70 jawaban.",
        kasus,
        catatan: [
          {
            kalimat: "ChatGPT mengutip situs Anda di 9 dari 70 jawaban",
            kunci: "chatgpt.tanpa_nama.situs:nirmaladental.com",
          },
        ],
      });
      expect(benar.tanda).toEqual([]);
      expect(benar.ringkas.hitunganLewatCatatan).toBe(1);
      const salahUkuran = cekFakta({
        laporan,
        kasus,
        catatan: [
          {
            kalimat: "ChatGPT menyebut Nirmala di 9 dari 70 jawaban",
            kunci: "chatgpt.tanpa_nama.situs:nirmaladental.com",
          },
        ],
      });
      expect(salahUkuran.tanda.map((t) => t.jenis)).toEqual([
        "hitungan-ukuran",
      ]);
      const salahNilai = cekFakta({
        laporan:
          "Untuk pertanyaan tanpa nama, ChatGPT menyebut Nirmala di 17 dari 70 jawaban.",
        kasus,
        catatan: [
          {
            kalimat: "ChatGPT menyebut Nirmala di 17 dari 70 jawaban",
            kunci: "chatgpt.tanpa_nama.sendiri",
          },
        ],
      });
      expect(salahNilai.tanda.map((t) => t.jenis)).toEqual(["hitungan-nilai"]);
      // A sentence the writer changed no longer matches its note: the
      // context mapping takes over.
      const diubah = cekFakta({
        laporan:
          "ChatGPT hanya menyebut Nirmala di 9 dari 70 jawaban untuk pertanyaan tanpa nama.",
        kasus,
        catatan: [
          {
            kalimat: "situs Anda dikutip di 12 dari 20",
            kunci: "chatgpt.bernama.sendiri",
          },
        ],
      });
      expect(diubah.ringkas.hitunganLewatCatatan).toBe(0);
      expect(diubah.tanda.map((t) => t.jenis)).toEqual(["hitungan-ukuran"]);
    });

    it("gives a verdict per sentence for a frozen test set", () => {
      const paragraf =
        'Untuk "dokter gigi spesialis ortodonti di Depok", ChatGPT menyebut Nirmala di 4 dari 5 jawaban. Untuk "tempat pasang behel di Depok", ChatGPT menyebut Nirmala hanya di 1 dari 5 jawaban.';
      expect(
        putusanKalimat(
          {
            id: "a",
            klinik: "nirmala",
            paragraf,
            kalimat:
              'Untuk "dokter gigi spesialis ortodonti di Depok", ChatGPT menyebut Nirmala di 4 dari 5 jawaban.',
          },
          kasus,
        ),
      ).toMatchObject({ id: "a", ditandai: true, jenis: "hitungan-ukuran" });
      expect(
        putusanKalimat(
          {
            id: "b",
            klinik: "nirmala",
            paragraf,
            kalimat:
              'Untuk "tempat pasang behel di Depok", ChatGPT menyebut Nirmala hanya di 1 dari 5 jawaban.',
          },
          kasus,
        ),
      ).toEqual({ id: "b", ditandai: false, jenis: "", alasan: "" });
      expect(
        putusanKalimat(
          {
            id: "c",
            klinik: "nirmala",
            kalimat: "Ada 23 jawaban yang tidak jelas.",
          },
          kasus,
        ).jenis,
      ).toBe("tidak-bisa-dicek");
    });
  },
);

describe.runIf(existsSync(join(FIXTURES, ORANGE, "ask-chatgpt.json")))(
  "pemeriksa fakta pada klinik kedua (ekspor Orange)",
  () => {
    it("computes the fact book with the engine's code and checks counts against it", () => {
      const k = muatKasus(join(FIXTURES, ORANGE), ORANGE);
      expect(k.bentukNamaDari).toBe("pola merek");
      const own = k.book.facts["chatgpt.tanpa_nama.sendiri"];
      expect(own.y).toBeGreaterThan(0);
      const kasus = kasusUntukCek(k);
      const benar = cekFakta({
        laporan: `Untuk pertanyaan tanpa nama, ChatGPT menyebut Orange Dental di ${own.x} dari ${own.y} jawaban.`,
        kasus,
      });
      expect(benar.tanda).toEqual([]);
      expect(benar.ringkas.hitunganCocok).toBe(1);
      const salah = cekFakta({
        laporan: `Untuk pertanyaan tanpa nama, ChatGPT menyebut Orange Dental di ${own.x + 1} dari ${own.y} jawaban.`,
        kasus,
      });
      expect(salah.tanda.map((t) => t.jenis)).toHaveLength(1);
      // The report of 4 December for this clinic, kept in the repository.
      const report = "experiments/laporan-konsultan/e5-orange/orange.md";
      if (existsSync(report)) {
        const h = cekFakta({ laporan: readFileSync(report, "utf8"), kasus });
        expect(h.ringkas.hitungan).toBeGreaterThan(20);
        expect(h.ringkas.kutipan).toBeGreaterThan(20);
        console.info(
          `Orange: tanda ${h.tanda.length}, tidak bisa dicek ${h.takTercek.length}, ${JSON.stringify(h.ringkas)}`,
        );
      }
    }, 120_000);
  },
);
