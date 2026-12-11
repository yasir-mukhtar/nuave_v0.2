// @vitest-environment node
import { describe, expect, it } from "vitest";

import {
  bahanBerkas,
  bahanPenyelidik,
  catatanPotongan,
  masalahTabel,
  paketBukti,
  pencarianHalaman,
  tabelFakta,
} from "./bahan";
import { kasusDariBaris, type BarisKasus, type JenisKasus } from "./kasus";
import {
  barisSintetis,
  INTAKE_SINTETIS,
  MULAI_SINTETIS,
  ORDER_SINTETIS,
} from "./kasus-sintetis.test-helper";

// PR 6a-1 of the gold recipe port: what the investigator reads, on the
// synthetic order. Ported in part from the runner's spec
// (`resep-emas.spec.ts` at 31c9d99), so CI runs it.

const kasus = (
  ubah: (jenis: JenisKasus, rows: BarisKasus[]) => BarisKasus[] = (_j, r) => r,
) =>
  kasusDariBaris({
    orderId: ORDER_SINTETIS,
    intake: INTAKE_SINTETIS,
    baris: (jenis) => ubah(jenis, barisSintetis(jenis)),
  });

/** Every ask of `kind` whose item starts with `awal` failed. */
const gagal =
  (kind: "ask-chatgpt" | "ask-google", awal: string) =>
  (jenis: JenisKasus, rows: BarisKasus[]) =>
    jenis === kind
      ? rows.map((r) =>
          r.item.startsWith(awal)
            ? { ...r, body: JSON.stringify({ result: null }) }
            : r,
        )
      : rows;

/** The block of one question in part C of the table. */
const blok = (tabel: string, code: string) =>
  tabel.slice(tabel.indexOf(`**${code}.`)).split(/\n(?=\*\*[A-Z]\d+\. )/)[0];
const baris = (tabel: string, code: string, awal: string) =>
  blok(tabel, code)
    .split("\n")
    .find((l) => l.startsWith(awal));
const bagianA = (tabel: string) =>
  tabel.slice(tabel.indexOf("### A."), tabel.indexOf("### B."));
const bagianB = (tabel: string) =>
  tabel.slice(tabel.indexOf("### B."), tabel.indexOf("### C."));

describe("a failed fetch is never an absence: tidak terambil, TIDAK DIKETAHUI", () => {
  it("a question whose every ask failed on an engine reads as not fetched, its result unknown", () => {
    const tabel = tabelFakta(kasus());
    expect(baris(tabel, "T3", "- ChatGPT")).toBe(
      "- ChatGPT: tidak terambil (gagal diambil 2 dari 2): apakah jawabannya menyebut klinik ini TIDAK DIKETAHUI, bukan tidak disebut.",
    );
    expect(baris(tabel, "T3", "- Ringkasan AI Google")).toBe(
      "- Ringkasan AI Google: tidak terambil (gagal diambil 2 dari 2): apakah Ringkasan AI Google atau peta muncul TIDAK DIKETAHUI, bukan tidak muncul.",
    );
    expect(baris(tabel, "N2", "- Ringkasan AI Google")).toBe(
      "- Ringkasan AI Google: tidak terambil (gagal diambil 2 dari 2): apakah Ringkasan AI Google atau peta muncul TIDAK DIKETAHUI, bukan tidak muncul.",
    );
    for (const code of ["T3", "N2"])
      expect(blok(tabel, code)).not.toMatch(
        /disebut tidak muncul|muncul tidak muncul|peta tidak tampil/,
      );
    // A question answered with no overview still reads as not shown.
    expect(baris(tabel, "T1", "- Ringkasan AI Google")).toBe(
      "- Ringkasan AI Google: muncul 1 dari 2 pencarian; disebut 0 dari 1; peta tampil 2 dari 2; klinik ini di peta 1 dari 2.",
    );
    // The rule, in the table's own words.
    expect(tabel).toContain(
      'Kalau semua jawaban atau pencarian sebuah pertanyaan atau kelompok gagal diambil, nilainya tertulis "tidak terambil": hasilnya TIDAK DIKETAHUI, jadi jangan menulis "tidak muncul", "tidak disebut", atau "peta tidak tampil" untuknya.',
    );
    expect(masalahTabel(kasus())).toEqual([]);
  });

  it("a group whose every ask failed: its counts, brands and sites read as not fetched", () => {
    const k = kasus(gagal("ask-google", "N"));
    const tabel = tabelFakta(k);
    expect(k.book.facts["google.N1.tidak_terambil"]).toMatchObject({
      x: 2,
      y: 2,
    });
    expect(bagianA(tabel)).toContain(
      "| google.bernama.sendiri | Ringkasan AI Google menyebut klinik ini, pertanyaan bernama | tidak terambil |",
    );
    expect(bagianA(tabel)).not.toMatch(/google\.bernama[^\n]*tidak muncul/);
    expect(bagianB(tabel)).toContain(
      "- Ringkasan AI Google, bernama, merek disebut [kunci `google.bernama.merek:<nama>`]: tidak terambil (semua jawabannya gagal diambil).",
    );
    expect(bagianB(tabel)).toContain(
      "- Ringkasan AI Google, bernama, situs dikutip [kunci `google.bernama.situs:<host>`]: tidak terambil (semua jawabannya gagal diambil).",
    );
    // The other engine and group keep their numbers.
    expect(bagianA(tabel)).toContain(
      "| chatgpt.bernama.sendiri | ChatGPT menyebut klinik ini, pertanyaan bernama | 3 dari 4 |",
    );
    expect(masalahTabel(k)).toEqual([]);
    // The same for ChatGPT on the unnamed group.
    const c = tabelFakta(kasus(gagal("ask-chatgpt", "")));
    expect(bagianA(c)).toContain(
      "| chatgpt.tanpa_nama.sendiri | ChatGPT menyebut klinik ini, pertanyaan tanpa nama | tidak terambil |",
    );
    expect(bagianB(c)).toContain(
      "- ChatGPT, tanpa nama, merek disebut [kunci `chatgpt.tanpa_nama.merek:<nama>`]: tidak terambil (semua jawabannya gagal diambil).",
    );
  });

  it("a page that failed to open is searched as such, never as a page without the word", () => {
    const cari = pencarianHalaman(kasus());
    expect(cari).toContain(
      "| H-6 melatidental.test/promo | gagal dibuka | gagal dibuka | gagal dibuka | gagal dibuka | gagal dibuka | gagal dibuka | gagal dibuka |",
    );
    // A page that is almost only images: its words are only in alt text.
    expect(cari).toContain(
      "| H-5 melatidental.test/galeri (hampir hanya gambar) | hanya di teks alternatif gambar | tidak ditemukan | tidak ditemukan | tidak ditemukan | tidak ditemukan | hanya di teks alternatif gambar | tidak ditemukan |",
    );
    expect(cari).toContain(
      "| H-3 kenangadental.test/behel | ada, misalnya Rp 6.000.000 – Rp 12.000.000 | ada | tidak ditemukan | tidak ditemukan | tidak ditemukan | tidak ditemukan | ada |",
    );
  });
});

// The counting rule of 7 December 2026 (#282): a name written as link text
// inside a sentence of the answer is a mention; one that stands alone
// (after the sentence, on a sources line, a site address) is `label_tautan`.
describe("the counting rule, as the table words it and as it counts", () => {
  it("words `sendiri` and `label_tautan` by the rule, with the clinic's name forms", () => {
    const tabel = tabelFakta(kasus());
    expect(tabel).toContain(
      "- `sendiri` (disebut): jawaban yang MENYEBUT klinik ini di teks jawabannya, dengan salah satu bentuk nama berikut: Melati Dental; Melati Dental Depok. Nama yang ditulis sebagai teks tautan di dalam kalimat jawaban juga dihitung di sini.",
    );
    expect(tabel).toContain(
      '- `label_tautan`: jawaban yang memuat nama klinik hanya di label tautan yang berdiri sendiri (rujukan sesudah kalimat selesai, atau baris sumber seperti "Sumber: …"), di label yang berupa alamat situs, atau di alamat tautan. Dihitung terpisah; ini bukan `sendiri`.',
    );
    expect(tabel).not.toMatch(/hanya (?:di )?teks tautan/);
  });

  it("counts as it says: link text in a sentence is a mention, a sources line is not", () => {
    const k = kasus();
    // N1-1: "Ulasan pasien tentang [Melati Dental](…) di Depok …".
    // N1-2: "Sumber: [Melati Dental](…)".
    expect(k.book.facts["chatgpt.N1.sendiri"]).toMatchObject({
      x: 1,
      y: 2,
      ids: ["C-N1-1"],
    });
    expect(k.book.facts["chatgpt.N1.label_tautan"]).toMatchObject({
      x: 1,
      y: 2,
      ids: ["C-N1-2"],
    });
    const tabel = tabelFakta(k);
    expect(baris(tabel, "N1", "- ChatGPT")).toBe(
      "- ChatGPT: disebut 1 dari 2; kartu 0 dari 2; paling awal 1 dari 2; hanya label tautan 1 dari 2.",
    );
    // A name in ChatGPT's cards only is a card, not a mention.
    expect(baris(tabel, "T1", "- ChatGPT")).toBe(
      "- ChatGPT: disebut 1 dari 2; kartu 2 dari 2.",
    );
  });

  it("an order with no name forms record lists the brand step's pattern as the clinic's name", () => {
    const tabel = tabelFakta(
      kasus((jenis, rows) => (jenis === "name-forms" ? [] : rows)),
    );
    expect(tabel).toContain(
      "dengan salah satu bentuk nama berikut: Melati Dental. Nama yang ditulis",
    );
  });

  // Review 121, 287-N4 (mutant D6): the table check was only ever shown
  // to find nothing. A question code the table does not know (P4) is
  // counted by the fact book but has no block: every count of it is
  // reported, the clinic's own (`sendiri`) first.
  it("the table check reports a count the table does not show", () => {
    const p4 = (s: string) =>
      s.replace(/"P1"/g, '"P4"').replace(/\bP1-/g, "P4-");
    const k = kasus((jenis, rows) =>
      rows.map((r) => ({
        ...r,
        item: p4(r.item),
        body: jenis === "questions" ? p4(r.body) : r.body,
      })),
    );
    expect(k.book.facts["chatgpt.P4.sendiri"]).toMatchObject({ x: 0, y: 2 });
    expect(tabelFakta(k)).not.toContain("**P4.");
    expect(masalahTabel(k)).toEqual([
      "chatgpt.P4.sendiri: 0 dari 2 tidak ada di tabel",
      "chatgpt.P4.merek:Klinik Kenanga: 2 dari 2 tidak ada di tabel",
      "chatgpt.P4.merek:Senyum Sehat: 1 dari 2 tidak ada di tabel",
      "chatgpt.P4.pertama:Klinik Kenanga: 2 dari 2 tidak ada di tabel",
      "chatgpt.P4.situs:kenangadental.test: situs di bawah 2 tidak ditandai sebagai dipotong",
      "google.P4.sendiri: 1 dari 2 tidak ada di tabel",
      "google.P4.merek:Klinik Kenanga: 2 dari 2 tidak ada di tabel",
      "google.P4.situs:kenangadental.test: 2 dari 2 tidak ada di tabel",
      "google.P4.situs:melatidental.test: situs di bawah 2 tidak ditandai sebagai dipotong",
    ]);
  });

  it("never hides a site as zero: sites cited once are counted and marked", () => {
    const tabel = tabelFakta(kasus());
    expect(bagianB(tabel)).toContain(
      "- Ringkasan AI Google, tanpa nama, situs dikutip [kunci `google.tanpa_nama.situs:<host>`]: kenangadental.test 3 dari 3; (dan 2 situs lain, masing-masing kurang dari 2; tidak ditulis di sini, BUKAN nol).",
    );
  });
});

describe("the material: one set of counts, the cut pages, the code search, the bundles", () => {
  it("replaces the pack's own count sections with the fact book table, and adds the rest in order", () => {
    const k = kasus();
    const bahan = bahanPenyelidik(k);
    const pack = paketBukti(k).markdown;
    expect(pack).toContain("## Hitungan per pertanyaan (kode)");
    expect(pack).toMatch(/- Pola nama klinik: /);
    expect(bahan.cached.startsWith("=== PAKET BUKTI ===\n")).toBe(true);
    expect(bahan.cached).not.toContain("## Hitungan per pertanyaan (kode)");
    expect(bahan.cached).not.toContain("## Merek yang disebut");
    expect(bahan.cached).not.toMatch(/- Pola nama klinik: /);
    expect(bahan.cached).toContain("## Profil Google (kode)");
    const urutan = [
      "## CATATAN POTONGAN HALAMAN (kode)",
      "## HASIL PENCARIAN KODE DI HALAMAN (kode)",
      "## TABEL BUKU FAKTA (hitungan kode)",
      "## BERKAS SARAN DARI KODE",
    ].map((h) => bahan.cached.indexOf(h));
    expect(urutan.every((at) => at > 0)).toBe(true);
    expect([...urutan].sort((a, b) => a - b)).toEqual(urutan);
    expect(bahan.cached).toContain(tabelFakta(k));
    expect(bahan.ukuran.tabel).toBe(tabelFakta(k).length);
    expect(bahan.ukuran.berkas).toBe(bahanBerkas(k).length);
  });

  it("says which page is cut at 5,000 characters, with a window around the clinic's name and a price after the cut", () => {
    const c = catatanPotongan(kasus());
    expect(c).toContain(
      "- H-4 (https://beritadepok.test/artikel/klinik-gigi-depok): cuplikan berhenti di 5000 dari",
    );
    const jendela = c.split("\n").find((l) => l.includes("sekitar karakter"))!;
    expect(jendela).toContain("Melati Dental menawarkan perawatan gigi");
    expect(jendela).toContain("Rp7.500.000");
    expect(Number(/sekitar karakter (\d+)/.exec(jendela)![1])).toBeGreaterThan(
      5_000,
    );
    // The short pages are not listed.
    expect(c).not.toContain("H-1 (");
    expect(
      catatanPotongan(
        kasus((jenis, rows) =>
          jenis === "recipe-page"
            ? rows.filter((r) => !r.item.includes("beritadepok"))
            : rows,
        ),
      ),
    ).toContain("Tidak ada halaman yang dipotong.");
  });

  it("gives the bundles with their numbers filled in, in a fixed order", () => {
    const b = bahanBerkas(kasus());
    expect(
      [...b.matchAll(/^### Berkas \d+ \(([^)]+)\)/gm)].map((m) => m[1]),
    ).toEqual(["harga-halaman", "selisih-jam", "kata-profil"]);
    // Filled: no reference is left for the investigator to read.
    expect(b).not.toMatch(/\{\{/);
    expect(b).toContain(
      "  - ChatGPT untuk “harga behel di Melati Dental Depok”: klinik Anda disebut di 2 dari 2 jawaban.",
    );
    expect(b).toContain(
      '  - "Rp 6.000.000 – Rp 12.000.000" (halaman situs kenangadental.test/behel)',
    );
    // With no service named and hours that agree, code proves nothing.
    const kosong = bahanBerkas(
      kasusDariBaris({
        orderId: ORDER_SINTETIS,
        intake: { ...INTAKE_SINTETIS, answers: undefined },
        baris: (jenis) =>
          jenis === "recipe-page"
            ? barisSintetis(jenis).map((r) => ({
                ...r,
                body: r.body.replace("08.00–21.00", "09.00–20.00"),
              }))
            : barisSintetis(jenis),
      }),
    );
    expect(kosong).toContain(
      "Kode tidak menemukan kekurangan yang bisa dibuktikannya sendiri di data ini.",
    );
    expect(kosong).not.toContain("### Berkas");
  });

  // Review 121, 287-N4 (mutant D4): the material must give the bundles
  // the clinic's name forms (283-N1). Here the name as entered starts with
  // generic words ("Klinik Gigi …") and a directory page quotes the
  // clinic's own price under the form the fact book counts ("Melati
  // Dental"). Without the forms, that price was offered as a competitor's.
  it("gives the bundles the clinic's name forms: the clinic's own price is never a competitor's", () => {
    const DIREKTORI = "https://direktori.test/depok/harga-behel";
    const k = kasusDariBaris({
      orderId: ORDER_SINTETIS,
      intake: { ...INTAKE_SINTETIS, name: "Klinik Gigi Melati Dental" },
      startedAt: MULAI_SINTETIS,
      baris: (jenis) =>
        jenis === "recipe-pages"
          ? barisSintetis(jenis).map((r) => ({
              ...r,
              body: JSON.stringify({
                urls: [
                  ...(JSON.parse(r.body) as { urls: string[] }).urls,
                  DIREKTORI,
                ],
              }),
            }))
          : jenis === "recipe-page"
            ? [
                ...barisSintetis(jenis),
                {
                  item: DIREKTORI,
                  body: JSON.stringify({
                    url: DIREKTORI,
                    markdown: `# Harga behel di Depok\n\n${"Daftar harga perawatan gigi yang dikirim pembaca dari klinik di Depok. ".repeat(8)}\n\nBehel metal di Melati Dental mulai Rp 6.500.000.`,
                  }),
                  created_at: "2026-12-01T03:01:09.000Z",
                },
              ]
            : barisSintetis(jenis),
    });
    const b = bahanBerkas(k);
    const harga = b.slice(b.indexOf("### Berkas 1"), b.indexOf("### Berkas 2"));
    expect(harga).toContain(
      '- Kutipan halaman atau profil pesaing:\n  - "Rp 6.000.000 – Rp 12.000.000" (halaman situs kenangadental.test/behel)\n\n',
    );
    expect(harga).not.toContain("6.500.000");
  });
});
