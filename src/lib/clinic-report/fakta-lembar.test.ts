import { describe, expect, it } from "vitest";

import { pageText } from "./answer-text";
import type { Ask, ChatgptRaw, GoogleRaw, ReportQuestion } from "./count";
import {
  buildSearchIndex,
  cari,
  narrowIndex,
  type SearchIndex,
} from "./evidence-table";
import { buildFactBook, lookupFact } from "./fact-book";
import {
  applyKoreksi,
  checkKalimat,
  finalBagian,
  finalSintesis,
  knownRefs,
  masalahBagian,
  parseBagian,
  parseKoreksi,
  rakitLembar,
  UnreadableSheetError,
  type BagianL1,
  type KonteksL1,
} from "./fakta-lembar";

// Spec 032 R-05, R-16 (PR E3): the investigator's structured sheet, checked
// by code on synthetic snippets. The real-data cases (Espos, the two
// already-done suggestions on the Nirmala case) are the local gate
// `scripts/clinic-replay/lembar.spec.ts`.

const questions = [
  { code: "N2", text: "harga behel di Nirmala Dental Depok", named: true },
] as ReportQuestion[];
const gpt = (repeat: number, markdown: string) =>
  ({ code: "N2", repeat, result: { markdown, items: [] } }) as Ask<ChatgptRaw>;
const chatgpt: Ask<ChatgptRaw>[] = [
  gpt(1, "Harga behel di Nirmala sekitar Rp12.000.000 menurut artikel Espos."),
  gpt(2, "Situs Nirmala Dental belum mencantumkan nominal secara terbuka."),
];
const google: Ask<GoogleRaw>[] = [];
const words =
  "Kami melayani perawatan gigi keluarga dengan dokter berpengalaman. ";
const pages = [
  {
    url: "https://nirmala.test/",
    markdown: `# Nirmala Dental\n\n${words.repeat(5)}\n\n![Promo Nirmala: diskon 10% untuk pelajar dan mahasiswa, berlaku untuk semua perawatan gigi](https://nirmala.test/promo.webp "Promo pelajar")\n\nDiskon 10% untuk Pelajar & Mahasiswa`,
  },
  {
    url: "https://nirmala.test/pasang-behel",
    markdown: `# Pasang behel\n\n${words.repeat(5)}\n\n**drg. Yudi Sugiarto, Sp.Ort** Dokter Gigi Spesialis Orthodontist\n\n[Cek Harga Pasang Behel](https://wa.me/1)`,
  },
  { url: "https://pesaing.test/promo", markdown: null },
  {
    url: "https://nirmala.test/poster",
    // Images only: long enough to count as read, with almost no text.
    markdown: `# Promo bulan ini\n\n${[1, 2, 3, 4, 5, 6, 7, 8]
      .map(
        (i) =>
          `![Poster ${i}](https://nirmala.test/img/promo-poster-bulan-ini-${i}.webp)`,
      )
      .join("\n")}`,
  },
];
const blog = {
  url: "https://nirmala.test/blog/behel",
  text: "Pelajar dan mahasiswa mendapat diskon 10% untuk semua perawatan gigi, termasuk behel.",
};

const book = buildFactBook({
  questions,
  chatgpt,
  google,
  own: { brand: "Nirmala Dental", forms: ["\\bnirmala\\b"] },
  competitors: [],
  pages,
});
const fullIndex = buildSearchIndex({
  table: book.evidence,
  chatgpt,
  google,
  pages,
  sitePages: [blog],
});
const ctx = (
  temuan: number[] = [1, 2, 3],
  index: SearchIndex = fullIndex,
): KonteksL1 => ({
  book,
  index,
  situs: "https://nirmala.test/",
  temuan: new Set(temuan),
});

/** A part as the investigator writes it (JSON), read by the same parser. */
const part = (b: { temuan?: unknown[]; saran?: unknown[] }): BagianL1 =>
  parseBagian(JSON.stringify({ temuan: [], saran: [], ...b }));

const finding = (nomor: number, lihat: unknown[]) => ({
  nomor,
  judul: `Temuan contoh ${nomor}`,
  lihat,
  penilaian: [],
  arti: [],
});

describe("Spec 032 PR E3: alt and title texts are searched, never counted or quoted", () => {
  it("finds a phrase only in an image's alt text, marked as such; the counted text and the phrase facts do not see it", () => {
    const phrase = "berlaku untuk semua perawatan gigi";
    // Not in the quotable text of H-1, so E1 counts and quotes do not move.
    expect(book.evidence["H-1"].text).not.toContain("berlaku untuk semua");
    expect(pageText(pages[0].markdown)).not.toContain("berlaku untuk semua");
    expect(lookupFact(book, `halaman.frasa:${phrase}`)?.x).toBe(0);
    const r = cari(fullIndex, phrase);
    expect(r.found.map((h) => [h.id, h.gambar])).toEqual([["H-1", true]]);
    // The image title is searched too.
    expect(cari(fullIndex, "promo pelajar").found.map((h) => h.id)).toEqual([
      "H-1",
    ]);
    // Without the alt texts (an index built without the pages), nothing.
    const bare = buildSearchIndex({ table: book.evidence, chatgpt, google });
    expect(cari(bare, phrase).found).toEqual([]);
  });

  it("refuses a 'tanpa keterangan' claim through the alt text alone, with the blog article set aside (Fable, PR #264 round 3)", () => {
    const withoutBlog = narrowIndex(fullIndex, (d) => d.id !== "S-1");
    const claim = {
      teks: "Situs Anda menulis diskon pelajar tanpa keterangan layanan yang termasuk.",
      jenis: "ketiadaan" as const,
      cari: [{ frasa: "berlaku untuk semua perawatan gigi", lingkup: "situs" }],
    };
    const r = checkKalimat(claim, ctx([1], withoutBlog), "temuan");
    expect(r.masalah.map((m) => m.jenis)).toEqual(["ditemukan"]);
    expect(r.masalah[0].teks).toContain("H-1");
    expect(r.masalah[0].teks).toContain("teks alternatif gambar");
    expect(r.cari[0].ditemukan.every((h) => h.gambar)).toBe(true);
  });
});

describe("Spec 032 PR E3: one sentence, its kind and its basis", () => {
  it("refuses a 'tidak tahu' claim when the search finds the value, and returns where it is (AC-02, Espos)", () => {
    const r = checkKalimat(
      {
        teks: "Kami tidak tahu dari mana angka Rp12.000.000 berasal.",
        jenis: "ketiadaan",
        cari: [{ frasa: "harga:12000000", lingkup: "semua" }],
      },
      ctx(),
      "temuan",
    );
    expect(r.masalah).toEqual([
      {
        jenis: "ditemukan",
        teks: expect.stringContaining("C-N2-1"),
      },
    ]);
    expect(r.masalah[0].teks).toContain("Espos");
  });

  it("keeps a 'tidak tertulis' claim the search does not find, with what and where it searched", () => {
    const claim = (lingkup: string) =>
      checkKalimat(
        {
          teks: "Angka Rp12.000.000 tidak tertulis di halaman Anda.",
          jenis: "ketiadaan",
          cari: [{ frasa: "harga:12000000", lingkup }],
        },
        ctx(),
        "temuan",
      );
    const r = claim("H-2");
    expect(r.masalah).toEqual([]);
    expect(r.cari[0]).toMatchObject({ ditemukan: [], belumPasti: [] });
    expect(r.cari[0].tempat).toBe("halaman situs nirmala.test/pasang-behel");
    // The whole site holds a page of images only: not sure there.
    const site = claim("situs");
    expect(site.cari[0].tempat).toContain("nirmala.test");
    expect(site.masalah.map((m) => m.teks)).toEqual([
      expect.stringContaining("H-4"),
    ]);
  });

  it("a failed source or a page of images only makes a 'tidak ada' claim 'belum dapat dipastikan' (R-16)", () => {
    const failed = checkKalimat(
      {
        teks: "Halaman promo pesaing tidak menulis harga promo behel.",
        jenis: "ketiadaan",
        cari: [{ frasa: "promo behel", lingkup: "H-3" }],
      },
      ctx(),
      "temuan",
    );
    expect(failed.masalah.map((m) => m.jenis)).toEqual(["belum-pasti"]);
    expect(failed.masalah[0].teks).toContain("H-3");
    expect(failed.masalah[0].teks).toContain("gagal diambil");
    const images = checkKalimat(
      {
        teks: "Halaman poster tidak menulis harga behel.",
        jenis: "ketiadaan",
        cari: [{ frasa: "harga behel", lingkup: "H-4" }],
      },
      ctx(),
      "temuan",
    );
    expect(images.masalah.map((m) => m.jenis)).toEqual(["belum-pasti"]);
    expect(images.masalah[0].teks).toContain("hampir hanya berisi gambar");
  });

  it("refuses an absence claim outside a search, a price outside a quote, a count without a reference, and an unknown scope", () => {
    const k = (
      teks: string,
      jenis: "hitungan" | "kutipan" | "dugaan",
      extra = {},
    ) =>
      checkKalimat({ teks, jenis, ...extra }, ctx(), "temuan").masalah.map(
        (m) => m.jenis,
      );
    expect(
      k("Halaman Anda belum menulis harga behel.", "dugaan", { temuan: [1] }),
    ).toEqual(["ketiadaan"]);
    expect(
      k("Harga behel Anda Rp12.000.000.", "dugaan", { temuan: [1] }),
    ).toEqual(["angka"]);
    // A price inside its own harga: reference stands.
    expect(
      k(
        "Angka Rp12.000.000 muncul di {{chatgpt.harga:12000000}} jawaban.",
        "hitungan",
      ),
    ).toEqual([]);
    expect(k("Nirmala disebut di banyak jawaban.", "hitungan")).toEqual([
      "bentuk",
    ]);
    expect(
      k(
        'ChatGPT menulis {{kutip:C-N2-2:"belum mencantumkan nominal secara terbuka"}}.',
        "kutipan",
      ),
    ).toEqual([]);
    expect(k("Dugaan tanpa dasar.", "dugaan", { temuan: [9] })).toEqual([
      "dasar",
    ]);
    const scope = checkKalimat(
      {
        teks: "Kata itu tidak tertulis.",
        jenis: "ketiadaan",
        cari: [{ frasa: "behel", lingkup: "halaman-behel" }],
      },
      ctx(),
      "temuan",
    );
    expect(scope.masalah[0].teks).toContain("Lingkup pencarian tidak dikenal");
    const phone = checkKalimat(
      {
        teks: "Nomor itu tidak tertulis.",
        jenis: "ketiadaan",
        cari: [{ frasa: "0811-1766-161", lingkup: "situs" }],
      },
      ctx(),
      "temuan",
    );
    expect(phone.masalah[0].teks).toContain("nomor telepon belum bisa dicari");
  });

  it("counts known references on the first answer (AC-07)", () => {
    expect(
      knownRefs(
        [
          "{{chatgpt.N2.sendiri}} dan {{chatgpt.P9.sendiri}}",
          '{{kutip:H-2:"Cek Harga Pasang Behel"}} {{kutip:H-99:"apa saja di sini"}}',
        ],
        book,
      ),
    ).toEqual({ total: 4, dikenal: 2 });
  });

  it("an answer that is not JSON is a technical failure, not a content return", () => {
    expect(() => parseBagian("Maaf, saya tidak bisa.")).toThrow(
      UnreadableSheetError,
    );
  });
});

describe("Spec 032 PR E3: one return by number, then drop and show", () => {
  const asli = part({
    temuan: [
      finding(1, [
        { teks: "Nirmala disebut di 3 dari 5 jawaban.", jenis: "hitungan" },
        {
          teks: "Nirmala disebut di {{chatgpt.N2.sendiri}} jawaban.",
          jenis: "hitungan",
        },
        {
          teks: "Ringkasan AI Google selalu menyebut Nirmala.",
          jenis: "hitungan",
        },
        {
          teks: "Kalimat yang ditarik {{chatgpt.P9.sendiri}}.",
          jenis: "hitungan",
        },
      ]),
    ],
  });

  it("names each problem by its number; a replacement that passes stays, one that fails is dropped, null withdraws", () => {
    expect(masalahBagian(asli, ctx([1])).map((m) => m.id)).toEqual([
      "T1.1",
      "T1.3",
      "T1.4",
    ]);
    const koreksi = parseKoreksi(
      JSON.stringify({
        kalimat: {
          "T1.1": {
            teks: "Nirmala disebut di {{chatgpt.N2.sendiri}} jawaban harga.",
            jenis: "hitungan",
          },
          "T1.3": {
            teks: "Ringkasan AI Google selalu menyebut Nirmala lagi.",
            jenis: "hitungan",
          },
          "T1.4": null,
        },
      }),
    );
    const fixed = applyKoreksi(asli, koreksi);
    const fin = finalBagian(asli, fixed, ctx([1]), koreksi);
    expect(fin.temuan[0].lihat.map((k) => k.id)).toEqual(["T1.1", "T1.2"]);
    expect(fin.dropped.map((d) => [d.kalimat, d.alasan[0]])).toEqual([
      [
        "Kalimat yang ditarik {{chatgpt.P9.sendiri}}.",
        "Ditarik penyelidik sesudah dikembalikan.",
      ],
      [
        "Ringkasan AI Google selalu menyebut Nirmala lagi.",
        expect.stringContaining("Kata mutlak"),
      ],
    ]);
  });
});

describe("Spec 032 PR E3: a suggestion carries the state now, with its own evidence", () => {
  const base = finding(1, [
    {
      teks: 'Halaman pasang behel menulis {{kutip:H-2:"Cek Harga Pasang Behel"}}.',
      jenis: "kutipan",
    },
  ]);
  const saran = (keadaan: unknown, jenis = "tambah") => ({
    nomor: 1,
    sasaran: "Halaman pasang behel",
    keadaan_sekarang: keadaan,
    perubahan: "Sebut dokter spesialis ortodonti di halaman pasang behel.",
    jenis_perubahan: jenis,
    temuan: [1],
  });
  const run = (b: BagianL1, prioritas = [1]) => {
    const fin = finalBagian(b, b, ctx([1]), null);
    return rakitLembar({
      book,
      parts: [fin],
      sintesis: {
        ...finalSintesis(
          { cerita: [], jawaban_keputusan: [], prioritas },
          null,
          ctx([1]),
        ),
        prioritas,
        belumPrioritas: [],
      },
      dropped: fin.dropped,
      dikembalikan: 0,
      rujukan: { total: 0, dikenal: 0 },
    });
  };

  it("refuses a suggestion that asks for what the page already says (the orthodontist on H-2)", () => {
    const b = part({
      temuan: [base],
      saran: [
        saran({
          teks: "Halaman pasang behel belum menyebut dokter spesialis ortodonti.",
          jenis: "ketiadaan",
          cari: [{ frasa: "Sp.Ort", lingkup: "H-2" }],
        }),
      ],
    });
    const back = masalahBagian(b, ctx([1]));
    expect(back.map((m) => [m.id, m.masalah[0].jenis])).toEqual([
      ["S1", "ditemukan"],
    ]);
    expect(back[0].masalah[0].teks).toMatch(
      /^Saran meminta hal yang sudah ada/,
    );
    const sheet = run(b);
    expect(sheet.saran[0]).toMatchObject({
      status: "ditolak",
      prioritas: null,
    });
    expect(sheet.saran[0].keadaan.cari[0].ditemukan[0].id).toBe("H-2");
    expect(sheet.text).not.toContain("## 10. Saran\n\n### Saran 1");
  });

  it("an 'add X' on a state that cannot be made sure leaves the priorities, with its reason; a quote state passes", () => {
    const unsure = part({
      temuan: [base],
      saran: [
        saran({
          teks: "Pesaing tidak menulis harga promo behel.",
          jenis: "ketiadaan",
          cari: [{ frasa: "promo behel", lingkup: "H-3" }],
        }),
      ],
    });
    const sheet = run(unsure);
    expect(sheet.saran[0]).toMatchObject({
      status: "belum-pasti",
      prioritas: null,
    });
    expect(sheet.saran[0].alasan.join(" ")).toContain(
      "Dikeluarkan dari prioritas",
    );
    expect(sheet.text).toContain("## 11. Belum menjadi prioritas");
    expect(sheet.text).toContain("belum dapat dipastikan");

    const quoted = part({
      temuan: [base],
      saran: [
        saran(
          {
            teks: 'Halaman pasang behel menulis {{kutip:H-2:"Cek Harga Pasang Behel"}}.',
            jenis: "kutipan",
          },
          "ubah",
        ),
      ],
    });
    expect(run(quoted).saran[0]).toMatchObject({
      status: "lolos",
      prioritas: 1,
    });
  });

  it("a suggestion whose findings all fell is refused, and a guess on fallen findings goes", () => {
    const b = part({
      temuan: [
        finding(1, [
          { teks: "Nirmala disebut di 3 dari 5 jawaban.", jenis: "hitungan" },
        ]),
      ],
      saran: [
        saran({
          teks: 'Halaman pasang behel menulis {{kutip:H-2:"Cek Harga Pasang Behel"}}.',
          jenis: "kutipan",
        }),
      ],
    });
    const sheet = run(b);
    expect(sheet.saran[0].status).toBe("ditolak");
    expect(sheet.saran[0].alasan).toContain(
      "Semua temuan dasar saran ini gugur.",
    );
    expect(sheet.saran[0].dasarDibuang).toEqual([
      "Temuan 1. Temuan contoh 1: Nirmala disebut di 3 dari 5 jawaban.",
    ]);
  });
});
