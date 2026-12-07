// @vitest-environment node
/**
 * The golden main suggestions (`experiments/laporan-konsultan/
 * m6-pendekatan/96-contoh-emas-berkas.md`), offline: the hand-written
 * section 1 and section 6 for Nirmala (price on /pasang-behel, opening
 * hours), checked against the writer's sheet code now builds from the
 * AC-07 export (bundles S5 and S6), through the writer's check (L3),
 * `periksa` at L5 and at assembly, and a synthetic reader (L5) that keeps
 * both suggestions with passages from their targets. Good sentences must
 * not be held. Skipped when the export is absent. No model is called: the
 * sheet comes from the dry local resume (`lanjut-lokal.ts`).
 */
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

import {
  frozenAnswers,
  frozenSearchIndex,
  type FrozenCase,
} from "../../src/lib/clinic-report/fakta-case";
import type { HasilLembar } from "../../src/lib/clinic-report/fakta-lembar";
import { FAKTA_MODEL } from "../../src/lib/clinic-report/fakta-models";
import {
  bagianTurun,
  hapusHal,
  hapusKlaim,
  naskahInput,
  periksaNaskah,
  saranDiBagianSatu,
  sisipkanBagianKode,
  terapkanPutusan,
} from "../../src/lib/clinic-report/fakta-naskah";
import { faktaBook } from "../../src/lib/clinic-report/fakta-report";
import type { NameFormsRecord } from "../../src/lib/clinic-report/name-forms";
import { periksa, uraiMasalah } from "../../src/lib/clinic-report/periksa";
import { getRecord } from "../../src/lib/clinic-report/records";
import { lanjutLokal, muatEkspor } from "./lanjut-lokal";
import { FIXTURES } from "./load";

const AC07 = "70bd8f53feca367a204fbf4fa5c35ef9";
const dir = join(FIXTURES, AC07);
const GOLDEN = resolve(
  process.cwd(),
  "experiments/laporan-konsultan/m6-pendekatan/96-contoh-emas-berkas.md",
);

describe.runIf(existsSync(join(dir, "f-l1-call.json")))(
  "contoh emas saran utama, offline",
  () => {
    it("passes the writer's check, periksa and a synthetic reader: no good sentence is held", async () => {
      const golden = /<!-- naskah -->\n([^]*?)<!-- \/naskah -->/.exec(
        readFileSync(GOLDEN, "utf8"),
      )![1];
      // The sheet code builds now (dry: the stored synthesis stands in).
      const h = await lanjutLokal({
        dir,
        orderId: AC07,
        mode: { jenis: "kering" },
        modelOf: { ...FAKTA_MODEL },
        maxSteps: 2,
      });
      const sheet = h.baru.find((r) => r.kind === "f-l1-sheet")!;
      const hasil = (JSON.parse(sheet.body) as { hasil: HasilLembar }).hasil;
      const bundles = hasil.saran.filter((s) => s.berkas);
      const by6 = bundles.find((s) => s.nomor === 6)!;
      expect(bundles.map((s) => [s.nomor, s.berkas!.jenis])).toEqual([
        [5, "harga-halaman"],
        [6, "selisih-jam"],
        [7, "kata-profil"],
      ]);

      const { d1, db, intake } = await muatEkspor(dir, AC07);
      const frozen = (await getRecord<FrozenCase>(db, AC07, "case-frozen"))!;
      const book = (await faktaBook(db, AC07, frozen))!;
      const index = await frozenSearchIndex(db, AC07, frozen);
      const answers = await frozenAnswers(db, AC07, frozen);
      const forms = await getRecord<NameFormsRecord>(db, AC07, "name-forms");
      d1.close();

      // L3: the golden text covers the two priorities it writes.
      const input = { ...naskahInput(hasil, book), prioritas: [5, 6] };

      // Fable, PR #277 R1: the stored sheet still carries the false SATU
      // status (Temuan 16); the writer's input does not.
      expect(
        (hasil.klaim ?? []).some((k) =>
          /profil Google SATU Dental gagal diambil/i.test(k.teks),
        ),
      ).toBe(true);
      expect(input.text).not.toMatch(/SATU Dental gagal diambil/i);
      expect(
        Object.values(input.klaim)
          .map((k) => k.teks)
          .join("\n"),
      ).not.toMatch(/SATU Dental gagal diambil/i);
      expect(input.dibuang?.map((d) => d.alasan).join(" ")).toContain(
        "SATU Dental",
      );
      const l3 = periksaNaskah(golden, input, book).masalah.filter(
        // A fragment, not a whole report: the answer to the owner's
        // decision (K…) is written elsewhere in the report.
        (m) => !m.startsWith("Naskah tidak menjawab keputusan pemilik"),
      );
      expect(l3).toEqual([]);
      // The fence still holds: a key of the hours bundle in the price
      // paragraph, and a price typed outside a quote.
      const held = (from: string, to: string) => {
        expect(golden.split(from).length).toBe(2);
        return periksaNaskah(
          golden.replace(from, to),
          input,
          book,
        ).masalah.join(" | ");
      };
      expect(
        held(
          "sedangkan klinik Anda di {{chatgpt.A2.sendiri}} jawaban",
          "sedangkan klinik Anda di {{chatgpt.T3.sendiri}} jawaban",
        ),
      ).toContain("Rujukan chatgpt.T3.sendiri milik klaim S6");
      expect(
        held(
          "Kisaran sudah cukup.",
          "Kisaran Rp4.000.000 sampai Rp8.000.000 sudah cukup.",
        ),
      ).toContain("Kalimat dengan angka tanpa rujukan");

      // periksa at L5 and at assembly (a fragment: required sections
      // aside).
      const text = hapusKlaim(golden);
      expect(
        periksa({ tahap: "L5", text, book }).problems.map(uraiMasalah),
      ).toEqual([]);
      const rakit = periksa({
        tahap: "rakit",
        text,
        book,
        kasus: {
          clinic: intake.name,
          area: intake.area.name,
          questions: answers.questions,
          jawaban: { chatgpt: answers.chatgpt, google: answers.google },
          nameForms: forms,
          askedOn: "7 Desember 2026",
        },
      });
      expect(
        rakit.problems.filter((p) => p.kind !== "section").map(uraiMasalah),
      ).toEqual([]);
      expect(rakit.text).toContain(
        '"Cek Harga Pasang Behel" (halaman situs nirmaladental.com/pasang-behel)',
      );

      // A synthetic reader that keeps both, with passages from the
      // targets: accepted, both stay priorities.
      const r = terapkanPutusan(
        hasil.saran,
        [
          {
            nomor: 5,
            putusan: "pertahankan",
            bukti: [{ id: "H-2", petikan: "Cek Harga Pasang Behel" }],
            alasan: "Halaman tidak menulis harga.",
            perlu_dilakukan: "Tulis harga tiap jenis behel.",
          },
          {
            nomor: 6,
            putusan: "pertahankan",
            bukti: [{ id: "P-1", petikan: "Senin 09.00–20.00" }],
            alasan: "Jam di profil berbeda dengan situs.",
            perlu_dilakukan: "Samakan jam.",
          },
        ],
        index,
      );
      expect(r.putusan.map((p) => [p.nomor, p.diterapkan])).toEqual([
        [5, true],
        [6, true],
      ]);
      expect(r.turun).toEqual([]);

      // Fable, PR #277 B3: a synthetic reader that demotes S6 (hours). Its
      // Hal goes; section 1 still names S6, which now holds; the bundle
      // lands in section 7 with the reader's reason.
      const down = terapkanPutusan(
        hasil.saran,
        [
          {
            nomor: 6,
            putusan: "turunkan",
            bukti: [{ id: "P-1", petikan: "Senin 09.00–20.00" }],
            alasan: "Jam yang benar harus dipastikan klinik dulu.",
            perlu_dilakukan: "Pastikan jam buka.",
          },
        ],
        index,
      );
      expect(down.turun).toEqual([6]);
      const removed = hapusHal(golden, down.turun);
      expect(removed.dihapus).toEqual([
        "Hal 2. Samakan jam buka di situs dan di profil Google",
      ]);
      expect(
        saranDiBagianSatu(removed.text).filter((n) => down.turun.includes(n)),
      ).toEqual([6]);
      const seven = sisipkanBagianKode(
        `${removed.text}\n## 7. Hal-hal yang belum menjadi prioritas\n`,
        {
          disetujui: [],
          periksa: "",
          turun: bagianTurun(down.saran, down.turun, down.putusan),
        },
      ).split("## 7.")[1];
      expect(seven).toContain(`### ${by6.sasaran}`);
      expect(seven).toContain(
        "Mengapa belum didahulukan: Jam yang benar harus dipastikan klinik dulu.",
      );
    }, 120_000);
  },
);
