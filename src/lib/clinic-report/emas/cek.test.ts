// @vitest-environment node
// The fact checker on the assembled report: flags only.
import { describe, expect, it } from "vitest";

import { cekFakta } from "../cek-fakta";
import { cekLaporan, kasusUntukCek } from "./cek";
import { kasusContoh, naskah } from "./kasus-contoh.test-helper";
import { kasusDariBaris } from "./kasus";
import {
  barisSintetis,
  INTAKE_SINTETIS,
  ORDER_SINTETIS,
} from "./kasus-sintetis.test-helper";
import { laporanUtuh } from "./lampiran";
import { tandaLembar } from "./lembar";
import { rakitLaporan } from "./rakit";

const kasus = kasusContoh();

describe("the fact checker's flags", () => {
  it("reads the body only, as the runner did: the appendix's raw answers are never checked", () => {
    const r = rakitLaporan(kasus, naskah());
    const hasil = cekLaporan(kasus, r);
    // The runner's text: the one text up to the appendix heading.
    const utuh = laporanUtuh(r);
    expect(hasil).toEqual(
      cekFakta({
        laporan: utuh.slice(0, utuh.indexOf("\n## Lampiran.")),
        kasus: kasusUntukCek(kasus),
      }),
    );
    // A wrong count in the appendix is not the report's.
    const salah = {
      ...r,
      lampiran: `${r.lampiran}\nChatGPT menyebut Klinik Contoh di 2 dari 2 jawaban untuk "klinik gigi bagus di Depok".\n`,
    };
    expect(cekLaporan(kasus, salah)).toEqual(hasil);
  });

  it("the case as the checker reads it: competitors without the clinic, the owner's note as text to quote", () => {
    const k = kasusDariBaris({
      orderId: ORDER_SINTETIS,
      intake: INTAKE_SINTETIS,
      baris: barisSintetis,
    });
    const c = kasusUntukCek(k);
    expect(c.brands.map((b) => b.brand)).toEqual([
      "Klinik Kenanga",
      "Senyum Sehat",
    ]);
    expect(c.teksLain).toEqual([
      {
        label: "masukan pengelola klinik",
        text: INTAKE_SINTETIS.answers!.decision!.note,
      },
    ]);
    expect(c.jawaban?.chatgpt).toBe(k.chatgpt);
    expect(c.alamatLain).toBe(k.siteMap);
    expect(kasusUntukCek(kasus).teksLain).toEqual([]);
  });

  // Review 116, 284-N1. The checker once counted the spellings of the
  // clinic's name in the evidence text, where every link label is taken
  // out (the rule before 7 December), and accepted a count that matched
  // one spelling. Since #284 (0eec238, now on main) it counts them in the
  // counting text, as the fact book does. The gold recipe's checker is that
  // one: on the synthetic order, "Melati Dental" is a link label inside an
  // answer sentence of N1, so it is named in 3 of 4 answers to the named
  // questions (2 of 4 under the old rule).
  it("a count right only under the counting rule before 7 December is flagged, in the report and in the sheet (284-N1)", () => {
    const k = kasusDariBaris({
      orderId: ORDER_SINTETIS,
      intake: INTAKE_SINTETIS,
      baris: barisSintetis,
    });
    expect(k.book.facts["chatgpt.bernama.sendiri"]).toMatchObject({
      x: 3,
      y: 4,
    });
    const kalimat = (n: number) =>
      `ChatGPT menyebut Melati Dental di ${n} dari 4 jawaban untuk pertanyaan yang menyebut nama klinik.`;
    const cek = (n: number) =>
      cekFakta({
        laporan: `# Judul\n\n## 1. Jawaban singkat\n\n${kalimat(n)}\n`,
        kasus: kasusUntukCek(k),
      }).tanda;
    expect(cek(3)).toEqual([]);
    const dua = cek(2);
    expect(dua).toHaveLength(1);
    expect(dua[0]).toMatchObject({ jenis: "hitungan-ukuran" });
    expect(dua[0].alasan).toContain("buku fakta mencatat 3 dari 4");
    // The sheet's count check reads the same way.
    expect(
      tandaLembar(k, `## 2. Cerita utama\n\n${kalimat(2)} [hitungan]\n`),
    ).toHaveLength(1);
    expect(
      tandaLembar(k, `## 2. Cerita utama\n\n${kalimat(3)} [hitungan]\n`),
    ).toEqual([]);
  });
});
