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
  type HasilLembar,
  type KonteksL1,
} from "../../src/lib/clinic-report/fakta-lembar";
import {
  faktaBook,
  faktaReportStep,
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
    const status: Record<number, string> = {};
    for (const n of [1, 2, 3, 4]) {
      const b = read(`l1-bagian-${n}.json`);
      seen.push(...b.temuan.map((t) => t.nomor));
      const file = join(sample!.dir, `l1-koreksi-bagian-${n}.json`);
      const k = existsSync(file)
        ? parseKoreksi(readFileSync(file, "utf8"))
        : null;
      const fin = finalBagian(b, applyKoreksi(b, k), ctxOf(seen), k);
      out[n] = fin.dropped.map((d) => `${d.kalimat} | ${d.alasan.join("; ")}`);
      for (const x of fin.saran) status[x.s.nomor] = x.status;
    }
    // No suggestion is "lolos" on the writer's phrase: code searched its
    // target and did not find the exact phrase (S1, S2); S3 quotes site and
    // profile but searches no new content, so it is "belum dapat
    // dipastikan" (B1), still a priority as an "ubah".
    expect(status).toEqual({
      1: "tidak-ditemukan",
      2: "tidak-ditemukan",
      3: "belum-pasti",
    });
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
    expect(["tidak-ditemukan", "belum-pasti"]).toContain(
      final(b, [3], noAlt).saran[0].status,
    );
    // E1: the alt text is never part of the counted or quoted text.
    expect(book.evidence["H-1"].text).not.toContain(
      "berlaku untuk semua perawatan gigi",
    );
  });

  it("the assembled sheet with a failed-source part: the suggestions carry the state now, the evidence and the move out of the priorities", async () => {
    const { models, classify } = sampleModels(sample!, {
      "bagian-4": join(sample!.dir, "negatif/sumber-gagal.json"),
    });
    const o = await faktaOrderToBook(sample!, classify);
    // PR E4: up to the assembled sheet. The sample draft (`naskah.md`)
    // stands on Temuan 5 and S3, which this part replaces, so the writer's
    // check would rightly hold it; L3 and L5 are `naskah.spec.ts`'s.
    let did = "";
    for (let i = 0; i < 30 && did !== "f-l1-sheet"; i++) {
      const r = await faktaReportStep(
        { db: o.db, now: o.now, models },
        o.orderId,
        o.intake,
      );
      o.tick();
      expect(r.kind).toBe("progress");
      if (r.kind === "progress") did = r.did;
    }
    const sheet = (await getRecord<{ hasil: HasilLembar }>(
      o.db,
      o.orderId,
      "f-l1-sheet",
    ))!;
    o.d1.close();
    expect(did).toBe("f-l1-sheet");
    const saran = sheet.hasil.saran;
    expect(saran.map((s) => [s.nomor, s.status, s.prioritas])).toEqual([
      [1, "tidak-ditemukan", 1],
      [2, "belum-pasti", null],
    ]);
    expect(saran[0].keadaan.kutipan.map((k) => k.id)).toEqual(["H-2"]);
    expect(saran[0].keadaan.cari[0]).toMatchObject({
      frasa: "harga:*",
      ditemukan: [],
    });
    expect(saran[1].keadaan.cari[0].belumPasti[0]).toContain("H-19");
  }, 120_000);
  // Fable, PR #265: reasonable variants of the two fixed cases must end
  // refused, or "frasa persis tidak ditemukan" with the closest target
  // passages in front of the reader: never "lolos".
  const ortho = (keadaan: unknown, sasaranBukti = ["H-2"]) =>
    parseBagian(
      JSON.stringify({
        temuan: [
          {
            nomor: 2,
            judul: "Pilihan ChatGPT untuk behel",
            lihat: [
              {
                teks: "Nirmala disebut di {{chatgpt.P1.sendiri}} jawaban untuk pertanyaan behel.",
                jenis: "hitungan",
              },
            ],
            penilaian: [],
            arti: [],
          },
        ],
        saran: [
          {
            nomor: 3,
            sasaran: "Halaman pasang behel",
            sasaran_bukti: sasaranBukti,
            keadaan_sekarang: keadaan,
            perubahan:
              "Sebut dokter spesialis ortodonti Anda di halaman pasang behel, tautkan halaman profilnya, dan tulis jadwal praktiknya.",
            jenis_perubahan: "tambah",
            temuan: [2],
          },
        ],
      }),
    );
  const absent = (frasa: string, lingkup = "H-2") => ({
    teks: "Halaman pasang behel belum menyebut dokter spesialis ortodonti Anda.",
    jenis: "ketiadaan",
    cari: [{ frasa, lingkup }],
  });

  it("variant phrases for the orthodontist: never 'lolos'; the closest passage on H-2 names the orthodontist", () => {
    const seen = new Set<string>();
    for (const frasa of [
      "spesialis ortodonti",
      "dokter spesialis ortodonti",
      "ortodontis",
      "nama dokter ortodonti",
      "dokter ortodonsia",
      "SpOrt",
    ]) {
      const s = final(ortho(absent(frasa)), [2]).saran[0];
      expect(s.status, frasa).not.toBe("lolos");
      if (s.status === "ditolak") continue;
      // Not found on H-2: "tidak-ditemukan", or "belum-pasti" when the
      // phrase stands on another page of the site (A3); either way the
      // closest H-2 passage is shown.
      expect(["tidak-ditemukan", "belum-pasti"], frasa).toContain(s.status);
      seen.add(s.status);
      expect(
        s.dekat.some((d) => /spesialis orthodontist/i.test(d.teks)),
        frasa,
      ).toBe(true);
    }
    for (const frasa of ["Sp.Ort", "orthodontist", "drg. Yudi"])
      expect(final(ortho(absent(frasa)), [2]).saran[0].status, frasa).toBe(
        "ditolak",
      );
  });

  it("scope redirection: code searches the suggestion's target and widens to the site, whatever scope the writer names", () => {
    // The writer points the search at the profile; code searches H-2.
    expect(final(ortho(absent("Sp.Ort", "P-1")), [2]).saran[0].status).toBe(
      "ditolak",
    );
    // The writer names the profile as the target: the site still has it.
    const s = final(ortho(absent("Sp.Ort", "P-1"), ["profil"]), [2]).saran[0];
    expect(s.status).toBe("belum-pasti");
    expect(s.alasan.join(" ")).toContain("tertulis di bagian lain situs");
    expect(s.alasan.join(" ")).toContain("H-2");
  });

  it("a quote is not a search: an 'add' suggestion with a quote state, or an AI answer quoted as the page's state, is refused", () => {
    const quoted = final(
      ortho({
        teks: 'Halaman pasang behel menulis {{kutip:H-2:"Cek Harga Pasang Behel"}}.',
        jenis: "kutipan",
      }),
      [2],
    ).saran[0];
    expect(quoted.status).toBe("belum-pasti");
    expect(quoted.alasan.join(" ")).toContain("tidak dicari");
    expect(
      quoted.dekat.some((d) => /spesialis orthodontist/i.test(d.teks)),
    ).toBe(true);
    const ai = final(
      ortho({
        teks: 'ChatGPT menulis {{kutip:C-P1-2:"Cocok untuk konsultasi behel dengan dokter spesialis."}}, tetapi halaman pasang behel belum menyebut dokternya.',
        jenis: "ketiadaan",
        cari: [{ frasa: "dokter spesialis ortodonti", lingkup: "H-2" }],
      }),
      [2],
    ).saran[0];
    expect(ai.status).toBe("ditolak");
    expect(ai.alasan.join(" ")).toContain("Kutipan jawaban AI (C-P1-2)");
  });

  it("a correction cannot wash out a hit: the first answer's search stays with S3 through to the card (A1)", () => {
    const asli = ortho(absent("Sp.Ort"));
    const koreksi = parseKoreksi(
      JSON.stringify({
        saran: {
          S3: {
            ...asli.saran[0],
            keadaan_sekarang: absent("dokter spesialis ortodonti"),
          },
        },
      }),
    );
    const fin = finalBagian(
      asli,
      applyKoreksi(asli, koreksi),
      ctxOf([2]),
      koreksi,
    );
    const s = fin.saran[0];
    expect(s.status).toBe("ditolak");
    expect(s.alasan[0]).toContain("koreksi tidak bisa menghapus");
    expect(s.jejak.join(" ")).toContain("H-2");
    expect(s.jejak.join(" ").toLowerCase()).toContain("sp.ort");
  });

  it("the discount: 'termasuk behel' on the home page is unsure because S-60 says it; on the site it is refused; without S-60 the alt text is the closest passage", () => {
    const diskon = (frasa: string, sasaranBukti: string[]) =>
      parseBagian(
        JSON.stringify({
          temuan: [
            {
              nomor: 3,
              judul: "Promo pelajar",
              lihat: [
                {
                  teks: 'Situs Anda menulis promo {{kutip:H-1:"Diskon 10% untuk Pelajar & Mahasiswa"}}.',
                  jenis: "kutipan",
                },
              ],
              penilaian: [],
              arti: [],
            },
          ],
          saran: [
            {
              nomor: 3,
              sasaran: "Halaman promo dan halaman pasang behel",
              sasaran_bukti: sasaranBukti,
              keadaan_sekarang: {
                teks: "Situs Anda menulis diskon pelajar tanpa keterangan apakah behel termasuk.",
                jenis: "ketiadaan",
                cari: [{ frasa, lingkup: "H-1" }],
              },
              perubahan:
                "Tulis apakah diskon pelajar berlaku untuk behel, dan syaratnya, di halaman promo dan halaman pasang behel.",
              jenis_perubahan: "tambah",
              temuan: [3],
            },
          ],
        }),
      );
    const home = final(diskon("termasuk behel", ["H-1"]), [3]).saran[0];
    expect(home.status).toBe("belum-pasti");
    expect(home.alasan.join(" ")).toContain("S-60");
    expect(
      final(diskon("termasuk behel", ["situs"]), [3]).saran[0].status,
    ).toBe("ditolak");
    const withoutBlog = narrowIndex(index, (d) => d.id !== "S-60");
    for (const frasa of [
      "termasuk behel",
      "diskon pelajar berlaku untuk behel",
      "diskon pelajar untuk behel",
    ]) {
      const s = final(diskon(frasa, ["situs"]), [3], withoutBlog).saran[0];
      // A phrase found nowhere is no evidence: "belum dapat dipastikan".
      expect(["tidak-ditemukan", "belum-pasti"], frasa).toContain(s.status);
      expect(
        s.dekat.some((d) =>
          d.teks.includes("berlaku untuk semua perawatan gigi"),
        ),
        frasa,
      ).toBe(true);
    }
  });

  it("scope 'semua' is usable: unrelated failed sources are listed, not fatal; a failed target is", () => {
    const r = masalahBagian(
      parseBagian(
        JSON.stringify({
          temuan: [
            {
              nomor: 1,
              judul: "Harga",
              lihat: [
                {
                  teks: "Angka Rp99.000.000 tidak tertulis di mana pun dalam berkas kasus.",
                  jenis: "ketiadaan",
                  cari: [{ frasa: "harga:99000000", lingkup: "semua" }],
                },
              ],
              penilaian: [],
              arti: [],
            },
          ],
          saran: [],
        }),
      ),
      ctxOf([1]),
    );
    expect(r).toEqual([]);
    const fin = final(
      parseBagian(
        JSON.stringify({
          temuan: [
            {
              nomor: 1,
              judul: "Harga",
              lihat: [
                {
                  teks: "Angka Rp99.000.000 tidak tertulis di mana pun dalam berkas kasus.",
                  jenis: "ketiadaan",
                  cari: [{ frasa: "harga:99000000", lingkup: "semua" }],
                },
              ],
              penilaian: [],
              arti: [],
            },
          ],
          saran: [],
        }),
      ),
      [1],
    );
    const skipped = fin.temuan[0].lihat[0].cariHasil[0].dilewati;
    for (const id of ["H-10", "H-19"]) expect(skipped.join(" ")).toContain(id);
  });

  it("a count sentence is not exempt from the absence check (Fable, PR #265, finding 2)", () => {
    const b = parseBagian(
      JSON.stringify({
        temuan: [
          {
            nomor: 2,
            judul: "Dokter",
            lihat: [
              {
                teks: "Halaman pasang behel tidak mencantumkan nama dokter, padahal ChatGPT menyebut Nirmala di {{chatgpt.P2.sendiri}} jawaban.",
                jenis: "hitungan",
              },
            ],
            penilaian: [],
            arti: [],
          },
        ],
        saran: [],
      }),
    );
    expect(masalahBagian(b, ctxOf([2]))[0].masalah.map((m) => m.jenis)).toEqual(
      ["ketiadaan"],
    );
  });
  // Fable, PR #265 round 2.
  const ORTHO_WORDINGS = [
    "Perjelas siapa dokter spesialis ortodonti Anda di halaman pasang behel.",
    "Perbarui halaman pasang behel dengan nama dokter spesialis ortodonti Anda.",
    "Masukkan nama dokter spesialis ortodonti Anda di halaman pasang behel.",
    "Perkenalkan dokter spesialis ortodonti Anda di halaman pasang behel.",
    "Ganti tombol itu dengan nama dokter spesialis ortodonti Anda.",
    "Di halaman pasang behel, sebutkan dokter spesialis ortodonti Anda.",
    "Halaman pasang behel sebaiknya menyebut dokter spesialis ortodonti Anda.",
    "Nama dokter spesialis ortodonti Anda perlu ditambahkan di halaman pasang behel.",
    "Sebut dokter spesialis ortodonti Anda di halaman pasang behel.",
  ];
  const button = {
    teks: 'Halaman pasang behel menulis {{kutip:H-2:"Cek Harga Pasang Behel"}}.',
    jenis: "kutipan",
  };
  const relabel = (b: BagianL1, perubahan: string, keadaan: unknown) =>
    parseBagian(
      JSON.stringify({
        ...b,
        saran: b.saran.map((x) => ({
          ...x,
          jenis_perubahan: "ubah",
          perubahan,
          keadaan_sekarang: keadaan,
        })),
      }),
    );

  it("B1: the label is not a gate: nine wordings labelled 'ubah' with an unrelated quote are never 'lolos', and show the orthodontist line", () => {
    for (const perubahan of ORTHO_WORDINGS) {
      const s = final(relabel(ortho(button), perubahan, button), [2]).saran[0];
      expect(["belum-pasti", "tidak-ditemukan"], perubahan).toContain(s.status);
      expect(
        s.dekat.some((d) => /spesialis orthodontist/i.test(d.teks)),
        perubahan,
      ).toBe(true);
    }
    // With a search of the new content, an "ubah" is searched like any
    // other suggestion: "Sp.Ort" is on H-2, so it is refused.
    const searched = final(
      relabel(ortho(button), ORTHO_WORDINGS[1], {
        ...button,
        cari: [{ frasa: "Sp.Ort", lingkup: "H-2" }],
      }),
      [2],
    ).saran[0];
    expect(searched.status).toBe("ditolak");
    // The discount, labelled "ubah" with the H-1 quote: not "lolos", and
    // the alt text is the closest passage.
    const discount = parseBagian(
      JSON.stringify({
        temuan: [
          {
            nomor: 3,
            judul: "Promo pelajar",
            lihat: [
              {
                teks: 'Situs Anda menulis promo {{kutip:H-1:"Diskon 10% untuk Pelajar & Mahasiswa"}}.',
                jenis: "kutipan",
              },
            ],
            penilaian: [],
            arti: [],
          },
        ],
        saran: [
          {
            nomor: 3,
            sasaran: "Halaman promo",
            sasaran_bukti: ["situs"],
            keadaan_sekarang: {
              teks: 'Situs Anda menulis {{kutip:H-1:"Diskon 10% untuk Pelajar & Mahasiswa"}}.',
              jenis: "kutipan",
            },
            perubahan:
              "Perjelas apakah diskon pelajar berlaku untuk behel, dan syaratnya.",
            jenis_perubahan: "ubah",
            temuan: [3],
          },
        ],
      }),
    );
    const d = final(discount, [3]).saran[0];
    expect(["belum-pasti", "tidak-ditemukan"]).toContain(d.status);
    expect(
      d.dekat.some((x) =>
        x.teks.includes("berlaku untuk semua perawatan gigi"),
      ),
    ).toBe(true);
  });

  it("B2: a first search that finds Sp.Ort, then a correction relabelled 'ubah' with the button quote, still ends refused with the first hit", () => {
    const asli = ortho(absent("Sp.Ort"));
    const koreksi = parseKoreksi(
      JSON.stringify({
        saran: {
          S3: {
            ...asli.saran[0],
            jenis_perubahan: "ubah",
            perubahan: ORTHO_WORDINGS[0],
            keadaan_sekarang: button,
          },
        },
      }),
    );
    const fin = finalBagian(
      asli,
      applyKoreksi(asli, koreksi),
      ctxOf([2]),
      koreksi,
    );
    expect(fin.saran[0].status).toBe("ditolak");
    expect(fin.saran[0].alasan[0]).toContain("koreksi tidak bisa menghapus");
    expect(fin.saran[0].jejak.join(" ")).toContain("H-2");
  });

  it("B3: a sentence keeps its first hit under its original number after an earlier sentence is withdrawn, and a guess-type replacement does not shed it", () => {
    const asli = parseBagian(
      JSON.stringify({
        temuan: [
          {
            nomor: 2,
            judul: "Dokter ortodonti",
            lihat: [
              {
                teks: "Nirmala disebut di {{chatgpt.P1.sendiri}} jawaban untuk pertanyaan behel.",
                jenis: "hitungan",
              },
              {
                teks: "Nirmala disebut di 3 dari 5 jawaban.",
                jenis: "hitungan",
              },
              {
                teks: "Halaman pasang behel belum menyebut dokter spesialis ortodonti.",
                jenis: "ketiadaan",
                cari: [{ frasa: "Sp.Ort", lingkup: "H-2" }],
              },
            ],
            penilaian: [],
            arti: [],
          },
        ],
        saran: [],
      }),
    );
    const koreksi = parseKoreksi(
      JSON.stringify({
        kalimat: {
          "T2.2": null,
          "T2.3": {
            teks: "Dokter spesialis sulit dicari di halaman pasang behel.",
            jenis: "dugaan",
            temuan: [2],
          },
        },
      }),
    );
    const fin = finalBagian(
      asli,
      applyKoreksi(asli, koreksi),
      ctxOf([2]),
      koreksi,
    );
    expect(fin.temuan[0].lihat.map((k) => k.id)).toEqual(["T2.1"]);
    const trace = fin.dropped.find((d) =>
      d.kalimat.startsWith("Dokter spesialis sulit dicari"),
    );
    expect(trace?.alasan[0]).toContain("Pencarian jawaban pertama (T2.3)");
    expect(trace?.alasan[0].toLowerCase()).toContain("sp.ort");
    // A quote of the place the search found is the replacement that stands.
    const quoted = parseKoreksi(
      JSON.stringify({
        kalimat: {
          "T2.2": null,
          "T2.3": {
            teks: 'Halaman pasang behel menulis {{kutip:H-2:"Dokter Gigi Spesialis Orthodontist"}}.',
            jenis: "kutipan",
          },
        },
      }),
    );
    const ok = finalBagian(
      asli,
      applyKoreksi(asli, quoted),
      ctxOf([2]),
      quoted,
    );
    expect(ok.temuan[0].lihat.map((k) => k.id)).toEqual(["T2.1", "T2.3"]);
  });
});
