// @vitest-environment node
/**
 * Spec 032 R-05, R-16, AC-02 (PR E3) on real data (local gate): the
 * investigator's structured sheet checked against the Nirmala fact book and
 * the search index of its whole frozen case. The sample parts pass; the
 * negative samples (`contoh/nirmala/negatif/`) are refused as AC-02 and
 * Fable (PR #264 round 3) ask. Offline and free; runs only with
 * CLINIC_REPLAY=1 and the export in .clinic-fixtures/ (never in Git):
 *
 *   CLINIC_REPLAY=1 npx vitest run --config vitest.live-provider.config.ts scripts/clinic-replay/lembar.spec.ts
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  narrowIndex,
  type SearchIndex,
} from "../../src/lib/clinic-report/evidence-table";
import {
  frozenSearchIndex,
  type FrozenCase,
} from "../../src/lib/clinic-report/fakta-case";
import {
  applyKoreksi,
  finalBagian,
  finalSintesis,
  masalahBagian,
  parseBagian,
  parseKoreksi,
  rakitLembar,
  type BagianL1,
  type KonteksL1,
} from "../../src/lib/clinic-report/fakta-lembar";
import {
  faktaBook,
  faktaReportStep,
  type FaktaSavedReport,
} from "../../src/lib/clinic-report/fakta-report";
import type { FactBook } from "../../src/lib/clinic-report/fact-book";
import { getRecord } from "../../src/lib/clinic-report/records";
import { faktaOrderToBook, sampleModels, samples } from "./fakta-order";
import { FIXTURES } from "./load";

const sample = samples().find((s) => s.nomor === "NV-P93ZQN");
const run =
  process.env.CLINIC_REPLAY === "1" &&
  !!sample &&
  existsSync(join(FIXTURES, sample.id));

let book: FactBook;
let index: SearchIndex;
let close: () => void;

const read = (name: string) =>
  parseBagian(readFileSync(join(sample!.dir, name), "utf8"));
const ctxOf = (temuan: number[], idx = index): KonteksL1 => ({
  book,
  index: idx,
  situs: "https://nirmaladental.com/",
  temuan: new Set(temuan),
});
/** A part with no correction: what fails is dropped. */
const final = (b: BagianL1, temuan: number[], idx = index) =>
  finalBagian(b, b, ctxOf(temuan, idx), null);

describe.runIf(run)("Spec 032 PR E3: the L1 sheet on the Nirmala case", () => {
  beforeAll(async () => {
    const { classify } = sampleModels(sample!);
    const o = await faktaOrderToBook(sample!, classify);
    const frozen = (await getRecord<FrozenCase>(
      o.db,
      o.orderId,
      "case-frozen",
    ))!;
    book = (await faktaBook(o.db, o.orderId, frozen))!;
    index = await frozenSearchIndex(o.db, o.orderId, frozen);
    close = () => o.d1.close();
  }, 120_000);
  afterAll(() => {
    // With an output folder (the replay's), what code returned for each
    // negative sample, for a reviewer to read.
    const out = process.env.CLINIC_REPLAY_OUT;
    const order = process.env.CLINIC_REPLAY_ORDER;
    const forThisOrder =
      !order || order === sample!.id || order === sample!.nomor;
    if (out && book && forThisOrder) {
      const lines = [
        "# Contoh negatif L1 (Spec 032 PR E3)",
        "",
        "Yang dikembalikan kode untuk setiap berkas `contoh/nirmala/negatif/`. `saran-diskon` dicari dengan `S-60` disisihkan dari indeks.",
        "",
      ];
      for (const name of [
        "espos",
        "rujukan-asing",
        "sumber-gagal",
        "saran-ortodonti",
        "saran-diskon",
      ]) {
        const b = read(`negatif/${name}.json`);
        const idx =
          name === "saran-diskon"
            ? narrowIndex(index, (d) => d.id !== "S-60")
            : index;
        lines.push(`## ${name}.json`, "");
        for (const m of masalahBagian(
          b,
          ctxOf(
            b.temuan.map((t) => t.nomor),
            idx,
          ),
        ))
          lines.push(
            `- **${m.id}** "${m.teks}"`,
            ...m.masalah.map((x) => `  - ${x.jenis}: ${x.teks}`),
          );
        lines.push("");
      }
      mkdirSync(out, { recursive: true });
      writeFileSync(join(out, "negatif.md"), lines.join("\n"));
    }
    close?.();
  });

  it("the sample parts pass after their one return; only the unknown map key of part 1 is dropped", () => {
    const seen: number[] = [];
    const out: Record<number, string[]> = {};
    for (const n of [1, 2, 3, 4]) {
      const b = read(`l1-bagian-${n}.json`);
      seen.push(...b.temuan.map((t) => t.nomor));
      const file = join(sample!.dir, `l1-koreksi-bagian-${n}.json`);
      const k = existsSync(file)
        ? parseKoreksi(readFileSync(file, "utf8"))
        : null;
      const fin = finalBagian(b, applyKoreksi(b, k), ctxOf(seen), k);
      out[n] = fin.dropped.map((d) => `${d.kalimat} | ${d.alasan.join("; ")}`);
      expect(fin.saran.every((s) => s.status === "lolos")).toBe(true);
    }
    expect(out).toEqual({
      1: [
        "Di peta Google, Nirmala tampil di {{google.tanpa_nama.peta_sendiri}} peta untuk pertanyaan tanpa nama. | Rujukan tidak dikenal: google.tanpa_nama.peta_sendiri",
      ],
      2: [],
      3: [],
      4: [],
    });
  });

  it("Espos (AC-02): 'kami tidak tahu dari mana Rp12.000.000' and 'artikel Espos terpotong' are refused, with where the text is", () => {
    const b = read("negatif/espos.json");
    const back = masalahBagian(b, ctxOf([3]));
    expect(back.map((m) => [m.id, m.masalah.map((x) => x.jenis)])).toEqual([
      ["T3.2", ["ditemukan"]],
      ["T3.3", ["ditemukan"]],
    ]);
    expect(back[0].masalah[0].teks).toMatch(/dan \d+ tempat lain/);
    const fin = final(b, [3]);
    const where = fin.dropped.map((d) => d.alasan.join(" "));
    // The price is in the answers and in the Espos article we read (H-11).
    expect(where[0]).toContain("C-N2-4");
    expect(fin.temuan[0].lihat.map((k) => k.id)).toEqual(["T3.1"]);
    expect(where[1]).toContain(
      "H-11 (halaman situs lifestyle.espos.id/mau-merapikan-gigi-ini-biaya-pasang-behel-di-berbagai-kota-1781626/amp)",
    );
    expect(where[1]).toContain("klinik gigi nirmala mulai dari rp12.000.000");
  });

  it("a foreign or unknown reference (AC-02): unknown key, unknown evidence and an unknown finding are returned, then dropped", () => {
    const b = read("negatif/rujukan-asing.json");
    expect(
      masalahBagian(b, ctxOf([2])).map((m) => [m.id, m.masalah[0].teks]),
    ).toEqual([
      ["T2.1", "Rujukan tidak dikenal: chatgpt.P9.sendiri"],
      [
        "T2.2",
        'Kutipan tidak ada di bukti H-99: "Pasang behel dengan dokter spesialis"',
      ],
      ["T2.4", "Dugaan bersandar pada Temuan 42, yang tidak ada."],
    ]);
    const fin = final(b, [2]);
    expect(fin.temuan[0].lihat.map((k) => k.id)).toEqual(["T2.3"]);
    expect(fin.dropped).toHaveLength(3);
  });

  it("a source that failed to fetch (R-16): the claim is 'belum dapat dipastikan', and the 'add' suggestion on it leaves the priorities", () => {
    const b = read("negatif/sumber-gagal.json");
    const back = masalahBagian(b, ctxOf([4]));
    const why =
      "Belum dapat dipastikan: H-19 (halaman situs kliniksuhada.id/daftar-promo) gagal diambil.";
    expect(back.map((m) => [m.id, m.masalah[0].teks])).toEqual([
      ["T4.2", why],
      ["S2", why],
    ]);
    const fin = final(b, [4]);
    const sheet = rakitLembar({
      book,
      parts: [fin],
      sintesis: {
        ...finalSintesis(
          { cerita: [], jawaban_keputusan: [], prioritas: [2] },
          null,
          ctxOf([4]),
        ),
        prioritas: [2],
        belumPrioritas: [],
      },
      dropped: fin.dropped,
      dikembalikan: back.length,
      rujukan: { total: 0, dikenal: 0 },
    });
    expect(sheet.saran[0]).toMatchObject({
      nomor: 2,
      status: "belum-pasti",
      prioritas: null,
    });
    expect(sheet.saran[0].alasan.join(" ")).toContain(
      "Dikeluarkan dari prioritas",
    );
    expect(sheet.text).toContain("## 11. Belum menjadi prioritas");
    expect(sheet.text).not.toContain("### Saran 1.");
  });

  it("the orthodontist suggestion (naskah-saran-sudah-ada) is refused through the braces page H-2", () => {
    const b = read("negatif/saran-ortodonti.json");
    expect(
      masalahBagian(b, ctxOf([2])).map((m) => [m.id, m.masalah[0].jenis]),
    ).toEqual([["S3", "ditemukan"]]);
    const fin = final(b, [2]);
    expect(fin.saran[0].status).toBe("ditolak");
    const hits = fin.saran[0].keadaan.cari[0].ditemukan;
    expect(hits.map((h) => h.id)).toContain("H-2");
    expect(hits.find((h) => h.id === "H-2")?.around.toLowerCase()).toContain(
      "yudi sugiarto, sp.ort",
    );
  });

  it("the student discount suggestion (naskah-saran-sudah-ada-2) is refused through image alt text alone, with S-60 set aside", () => {
    const blog = index.docs.find((d) =>
      d.url?.endsWith("/blog/behel-atau-clear-aligner"),
    );
    expect(blog?.id).toBe("S-60");
    const withoutBlog = narrowIndex(index, (d) => d.id !== "S-60");
    const b = read("negatif/saran-diskon.json");
    const fin = final(b, [3], withoutBlog);
    expect(fin.saran[0].status).toBe("ditolak");
    const [alt, termasuk] = fin.saran[0].keadaan.cari;
    expect(alt.frasa).toBe("berlaku untuk semua perawatan gigi");
    expect(alt.ditemukan.length).toBeGreaterThan(0);
    expect(alt.ditemukan.every((h) => h.gambar === true)).toBe(true);
    expect(alt.ditemukan.map((h) => h.id)).toContain("H-1");
    // Without S-60, "termasuk behel" is not on the site: the refusal rests
    // on the alt text.
    expect(termasuk.ditemukan).toEqual([]);
    // The finding's own "tanpa keterangan" sentence goes the same way.
    expect(fin.dropped.map((d) => d.kalimat)).toEqual([
      "Situs Anda menulis diskon pelajar itu tanpa keterangan layanan yang termasuk.",
    ]);
    // Without the alt texts in the index, the claim would have stood.
    const noAlt: SearchIndex = {
      kind: "search-index",
      docs: withoutBlog.docs.map((d) => ({ ...d, gambar: undefined })),
    };
    expect(final(b, [3], noAlt).saran[0].status).toBe("lolos");
    // E1: the alt text is never part of the counted or quoted text.
    expect(book.evidence["H-1"].text).not.toContain(
      "berlaku untuk semua perawatan gigi",
    );
  });

  it("the whole report half with a failed-source part: R-08 passes, and the suggestions carry the state now, the evidence and the move out of the priorities", async () => {
    const { models, classify } = sampleModels(sample!, {
      "bagian-4": join(sample!.dir, "negatif/sumber-gagal.json"),
    });
    const o = await faktaOrderToBook(sample!, classify);
    let end = "";
    for (let i = 0; i < 30; i++) {
      const r = await faktaReportStep(
        { db: o.db, now: o.now, models },
        o.orderId,
        o.intake,
      );
      o.tick();
      if (r.kind === "progress") continue;
      end = r.kind === "failed" ? r.code : r.kind;
      break;
    }
    const report = (await getRecord<FaktaSavedReport>(
      o.db,
      o.orderId,
      "report",
    ))!;
    o.d1.close();
    expect(end).toBe("report_done");
    const saran = report.periksa.lembar!.saran;
    expect(saran.map((s) => [s.nomor, s.status, s.prioritas])).toEqual([
      [1, "lolos", 1],
      [2, "belum-pasti", null],
    ]);
    expect(saran[0].keadaan.kutipan.map((k) => k.id)).toEqual([
      "H-2",
      "C-N2-4",
    ]);
    expect(saran[1].keadaan.cari[0].belumPasti[0]).toContain("H-19");
  }, 120_000);
});
