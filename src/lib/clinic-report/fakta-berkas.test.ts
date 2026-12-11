import { describe, expect, it } from "vitest";

import type { Ask, ChatgptRaw, GoogleRaw, ReportQuestion } from "./count";
import { buildSearchIndex } from "./evidence-table";
import { buildFactBook } from "./fact-book";
import { renderRefs } from "./fact-refs";
import {
  bangunBerkas,
  berkasBaris,
  pathNames,
  type BerkasSaran,
} from "./fakta-berkas";
import type { ProfileRow } from "./recipe-evidence";

// Suggestion bundles (AC-07 follow-up): code builds one bundle per gap it
// can measure in the frozen case, before the synthesis. Synthetic case.
// No engine step calls the bundles yet, so the sheet's handling of them
// (ranking, joining) is not tested here.

const questions: ReportQuestion[] = [
  { code: "A2", text: "klinik gigi behel bisa dicicil di Depok", named: false },
  { code: "T3", text: "klinik gigi buka malam di Depok", named: false },
  { code: "N2", text: "harga behel di Nirmala Dental Depok", named: true },
  { code: "N3", text: "jam buka Nirmala Dental Depok", named: true },
];
const ask = (code: string, repeat: number, markdown: string) =>
  ({ code, repeat, result: { markdown, items: [] } }) as Ask<ChatgptRaw>;
const chatgpt: Ask<ChatgptRaw>[] = [
  ...[1, 2, 3].map((i) =>
    ask(
      "A2",
      i,
      "ODAC Family Depok mencantumkan kisaran harga behel Rp5–13 juta dan cicilan lewat PayLater.",
    ),
  ),
  ...[1, 2, 3].map((i) =>
    ask("T3", i, "ODAC Family buka sampai malam setiap hari."),
  ),
  ask(
    "N2",
    1,
    "Harga behel di Nirmala Dental sekitar Rp12.000.000 menurut artikel lama.",
  ),
  ask("N2", 2, "Nirmala Dental tidak menulis harga di situsnya."),
  ask(
    "N2",
    3,
    "Nirmala Dental memberi diskon ulang tahun sampai Rp500.000 untuk pasien behel.",
  ),
  ask(
    "N2",
    4,
    "Pasien behel bisa memakai potongan Rp500.000 di Nirmala Dental.",
  ),
  ask(
    "N3",
    1,
    "Nirmala Dental buka Senin sampai Jumat pukul 09.00–20.00 menurut profil Google.",
  ),
];
const google: Ask<GoogleRaw>[] = [];
const words =
  "Kami melayani perawatan gigi keluarga dengan dokter berpengalaman. ";

type Case = {
  behelPage?: string;
  siteHours?: string;
  description?: string;
  profileFailed?: boolean;
  /** The clinic's host (default nirmala.test). */
  host?: string;
  /** The services the owner picked (default "Behel"). */
  layanan?: string[];
  /** More pages of the clinic's own site, by path. */
  morePages?: Array<{ path: string; markdown: string }>;
  /** The clinic's name (default "Nirmala Dental") and name forms. */
  klinik?: string;
  bentukNama?: string[];
  /** The competitor's host (default odac.test) and profile name. */
  pesaingHost?: string;
  pesaingNama?: string;
  /** Pages of other hosts, after the competitor's. */
  halamanLain?: Array<{ url: string; markdown: string }>;
  /** Profiles after the competitor's. */
  profilLain?: ProfileRow[];
};

function hours(open: number, close: number) {
  const day = [
    { open: { hour: open, minute: 0 }, close: { hour: close, minute: 0 } },
  ];
  return {
    work_hours: {
      timetable: {
        monday: day,
        tuesday: day,
        wednesday: day,
        thursday: day,
        friday: day,
        saturday: [
          { open: { hour: 8, minute: 0 }, close: { hour: 18, minute: 0 } },
        ],
        sunday: null,
      },
    },
  };
}

function kasus(c: Case = {}) {
  const pages = [
    {
      url: `https://${c.host ?? "nirmala.test"}/`,
      markdown: `# Nirmala Dental\n\n${words.repeat(5)}\n\n- Behel & Clear Aligner\n\nSenin–Jumat ${c.siteHours ?? "08.00–21.00"} · Sabtu 08.00–18.00`,
    },
    {
      url: `https://${c.host ?? "nirmala.test"}/pasang-behel`,
      markdown:
        c.behelPage ??
        `# Layanan Pasang Behel di Depok\n\n${words.repeat(5)}\n\n- **Behel Metal (Conventional)**\n- **Behel Keramik / Transparan**\n\nCek Harga Pasang Behel`,
    },
    ...(c.morePages ?? []).map((p) => ({
      url: `https://${c.host ?? "nirmala.test"}${p.path}`,
      markdown: p.markdown,
    })),
    {
      url: `https://${c.pesaingHost ?? "odac.test"}/depok`,
      markdown: `# ODAC Family Depok\n\nPerawatan behel\nRp 5.000.000 – Rp 13.000.000\n\n${words.repeat(8)}`,
    },
    ...(c.halamanLain ?? []),
  ];
  const profiles: ProfileRow[] = [
    {
      name: "Nirmala Dental",
      own: true,
      profile: c.profileFailed
        ? null
        : {
            title: "Nirmala Dental Clinic",
            category: "Klinik Gigi",
            description:
              c.description ??
              "Nirmala Dental Clinic adalah klinik gigi Depok yang telah berdiri sejak 2004 untuk perawatan gigi dan mulut.",
            rating: { value: 4.8, votes_count: 191 },
            work_time: hours(9, 20),
          },
    },
    {
      name: c.pesaingNama ?? "ODAC Family",
      own: false,
      profile: {
        title: "ODAC Family Depok",
        category: "Klinik Gigi",
        work_time: hours(9, 21),
      },
    },
    ...(c.profilLain ?? []),
  ];
  const book = buildFactBook({
    questions,
    chatgpt,
    google,
    own: { brand: "Nirmala Dental", forms: ["\\bnirmala\\b"] },
    competitors: [{ brand: "ODAC Family", forms: ["\\bodac\\b"] }],
    pages,
    profiles,
  });
  const index = buildSearchIndex({
    table: book.evidence,
    chatgpt,
    google,
    pages,
    profiles,
  });
  const k = {
    book,
    index,
    situs: `https://${c.host ?? "nirmala.test"}/`,
    clinic: c.klinik ?? "Nirmala Dental",
    ...(c.bentukNama ? { bentukNama: c.bentukNama } : {}),
    layanan: c.layanan ?? ["Behel"],
    questions,
    profiles,
  };
  return { k, berkas: bangunBerkas(k, 3) };
}

const jenis = (b: BerkasSaran[]) => b.map((x) => x.jenis);

describe("bundles: one per gap code can measure, before the synthesis", () => {
  it("builds price, hours and profile bundles, numbered after the suggestions, with questions, quotes and competitors", () => {
    const { k, berkas } = kasus();
    expect(jenis(berkas)).toEqual([
      "harga-halaman",
      "selisih-jam",
      "kata-profil",
    ]);
    expect(berkas.map((b) => b.nomor)).toEqual([3, 4, 5]);
    const [harga, jam, profil] = berkas;
    expect(harga.sasaranIds).toContain("H-2");
    expect(harga.pertanyaan.map((q) => q.teks)).toEqual([
      "klinik gigi behel bisa dicicil di Depok",
      "harga behel di Nirmala Dental Depok",
    ]);
    expect(harga.pesaing.join(" ")).toContain(
      "{{chatgpt.A2.merek:ODAC Family}}",
    );
    expect(harga.kutipanAi.join(" ")).toContain("{{kutip:C-A2-1:");
    expect(harga.kutipanPesaing.join(" ")).toContain(
      '{{kutip:H-3:"Rp 5.000.000 – Rp 13.000.000"}}',
    );
    expect(harga.kataAi.join(" ")).toContain("{{chatgpt.N2.harga:12000000}}");
    expect(harga.keadaan.join(" ")).toContain("Cek Harga Pasang Behel");
    expect(jam.inti).toContain("08.00–21.00");
    expect(jam.inti).toContain("09.00–20.00");
    expect(jam.pertanyaan.map((q) => q.kode)).toEqual(["T3", "N3"]);
    expect(jam.keadaan.join(" ")).toContain("{{kutip:P-1:");
    expect(profil.inti).toContain('"behel"');
    // A hit on the website is context, never proof about the profile.
    expect(profil.jejak.join(" ")).toContain("tertulis di situs");
    // Every key and quote the writer may cite resolves, with no problem.
    for (const b of berkas) {
      expect(b.kunci.length).toBeGreaterThan(0);
      const all = [
        ...b.posisi,
        ...b.pesaing,
        ...b.kataAi,
        ...b.kutipanAi,
        ...b.kutipanPesaing,
        ...b.kekuatan,
        ...b.keadaan,
      ].join("\n");
      expect(renderRefs(all, k.book).problems).toEqual([]);
    }
  });

  it("the same case gives the same bundles", () => {
    expect(kasus().berkas).toEqual(kasus().berkas);
  });

  it("a price on the target page takes the price bundle away", () => {
    const { berkas } = kasus({
      behelPage: `# Layanan Pasang Behel\n\n${words.repeat(5)}\n\nBehel metal mulai Rp4.500.000`,
    });
    expect(jenis(berkas)).not.toContain("harga-halaman");
  });

  it("the service word is looked for in the page's path, never its host (PR #277 review B1)", () => {
    const priced = `# Layanan Pasang Behel\n\n${words.repeat(5)}\n\nBehel metal mulai Rp4.500.000`;
    // "behelnirmala.test": the home page is not a braces page.
    const { berkas } = kasus({ host: "behelnirmala.test", behelPage: priced });
    expect(jenis(berkas)).not.toContain("harga-halaman");
    // With no price on /pasang-behel, the bundle names that page.
    const plain = kasus({ host: "behelnirmala.test" }).berkas.find(
      (b) => b.jenis === "harga-halaman",
    );
    expect(plain?.sasaran).toBe("halaman situs behelnirmala.test/pasang-behel");
  });

  it("a service of two or more words names a page by the words of its path, all of them, in order (#277 N4)", () => {
    expect(pathNames("https://nirmala.test/gigi-anak", "gigi anak")).toBe(true);
    expect(
      pathNames(
        "https://nirmala.test/layanan/cabut-gigi-bungsu/",
        "cabut gigi bungsu",
      ),
    ).toBe(true);
    expect(
      pathNames("https://nirmala.test/perawatan_gigi_anak.html", "gigi anak"),
    ).toBe(true);
    // Unrelated pages: one word only, another order, or the host.
    expect(pathNames("https://nirmala.test/gigi-palsu", "gigi anak")).toBe(
      false,
    );
    expect(pathNames("https://nirmala.test/anak-gigi", "gigi anak")).toBe(
      false,
    );
    expect(
      pathNames("https://nirmala.test/cabut-gigi", "cabut gigi bungsu"),
    ).toBe(false);
    expect(pathNames("https://gigianak.test/", "gigi anak")).toBe(false);
    // One word: as before, the word inside a word of the path.
    expect(pathNames("https://nirmala.test/pasang-behel", "behel")).toBe(true);
    expect(pathNames("https://nirmala.test/dental-implant", "implan")).toBe(
      true,
    );
    expect(pathNames("https://behel.test/", "behel")).toBe(false);
  });

  it('"Gigi anak" gets its price bundle on /gigi-anak; an unrelated page gives none', () => {
    const noPrice = `# Perawatan Gigi Anak di Depok\n\n${words.repeat(5)}\n\n- **Perawatan Saluran Akar Gigi Susu**\n- **Fissure Sealant**\n\nCek Harga Perawatan Gigi Anak`;
    const found = kasus({
      layanan: ["Gigi anak"],
      morePages: [{ path: "/gigi-anak", markdown: noPrice }],
    }).berkas.filter((b) => b.jenis === "harga-halaman");
    expect(found.map((b) => b.sasaran)).toEqual([
      "halaman situs nirmala.test/gigi-anak",
    ]);
    expect(found[0].keadaan.join(" ")).toContain(
      "Cek Harga Perawatan Gigi Anak",
    );
    // Only a page about other teeth: no page names the service.
    const none = kasus({
      layanan: ["Gigi anak"],
      morePages: [{ path: "/gigi-palsu", markdown: noPrice }],
    }).berkas;
    expect(jenis(none)).not.toContain("harga-halaman");
  });

  it("two services, each with its own page: one price bundle each, numbered apart, each with its references and sheet lines", () => {
    const noPrice = `# Perawatan Gigi Anak di Depok\n\n${words.repeat(5)}\n\n- **Fissure Sealant**\n\nCek Harga Perawatan Gigi Anak`;
    const { k, berkas } = kasus({
      layanan: ["Behel", "Gigi anak"],
      morePages: [{ path: "/gigi-anak", markdown: noPrice }],
    });
    const harga = berkas.filter((b) => b.jenis === "harga-halaman");
    expect(harga.map((b) => b.sasaran)).toEqual([
      "halaman situs nirmala.test/pasang-behel",
      "halaman situs nirmala.test/gigi-anak",
    ]);
    expect(harga[0].sasaranIds).not.toEqual(harga[1].sasaranIds);
    // Numbers stay unique across every bundle.
    const nomor = berkas.map((b) => b.nomor);
    expect(new Set(nomor).size).toBe(nomor.length);
    expect(nomor).toEqual([3, 4, 5, 6]);
    for (const b of harga) {
      const all = [
        ...b.posisi,
        ...b.pesaing,
        ...b.kataAi,
        ...b.kutipanAi,
        ...b.kutipanPesaing,
        ...b.kekuatan,
        ...b.keadaan,
      ].join("\n");
      expect(renderRefs(all, k.book).problems).toEqual([]);
      expect(berkasBaris(b, k.book, true)[0]).toContain(b.inti);
    }
    // The Behel bundle is the same as with Behel alone.
    expect(harga[0]).toEqual(
      kasus({
        morePages: [{ path: "/gigi-anak", markdown: noPrice }],
      }).berkas.find((b) => b.jenis === "harga-halaman"),
    );
  });

  it("a second service without a page of its own leaves the single-service bundle as it was", () => {
    const one = kasus().berkas;
    const two = kasus({ layanan: ["Behel", "Cabut gigi bungsu"] }).berkas;
    expect(two.filter((b) => b.jenis === "harga-halaman")).toEqual(
      one.filter((b) => b.jenis === "harga-halaman"),
    );
  });

  it("two services whose page is the same give one price bundle, for the first (108b N5, F1c)", () => {
    // "Behel" and "Pasang behel" both name /pasang-behel.
    const one = kasus().berkas.filter((b) => b.jenis === "harga-halaman");
    const two = kasus({ layanan: ["Behel", "Pasang behel"] }).berkas.filter(
      (b) => b.jenis === "harga-halaman",
    );
    expect(one).toHaveLength(1);
    expect(two).toEqual(one);
  });

  it("what AI says about the clinic's price now: only a price said of the service, never a discount cap", () => {
    const harga = kasus().berkas.find((b) => b.jenis === "harga-halaman")!;
    expect(harga.kataAi.join(" ")).toContain("{{chatgpt.N2.harga:12000000}}");
    expect(harga.kataAi.join(" ")).not.toContain("harga:500000");
  });

  it("the same hours on the site and the profile take the hours bundle away", () => {
    expect(jenis(kasus({ siteHours: "09.00–20.00" }).berkas)).not.toContain(
      "selisih-jam",
    );
  });

  it('"behel" in the profile description takes the profile bundle away; "behel" only on the site does not', () => {
    expect(
      jenis(
        kasus({
          description:
            "Nirmala Dental Clinic melayani pasang behel dan perawatan gigi di Depok.",
        }).berkas,
      ),
    ).not.toContain("kata-profil");
    // The default case has "behel" on the site only: the bundle stays.
    expect(jenis(kasus().berkas)).toContain("kata-profil");
  });

  it("a profile that failed to fetch proves nothing", () => {
    const b = jenis(kasus({ profileFailed: true }).berkas);
    expect(b).not.toContain("kata-profil");
    expect(b).not.toContain("selisih-jam");
  });

  it("no service named: no price and no profile bundle", () => {
    const { k } = kasus();
    expect(jenis(bangunBerkas({ ...k, layanan: [] }, 1))).toEqual([
      "selisih-jam",
    ]);
  });
});

// Review 114, 283-N2 (and 116): the branches that guard "tidak ada harga"
// and the hours gap, and the sheet lines the gold recipe's material uses
// (`berkasBaris(b, book, true)`), each held by a test.
describe("bundles: what code may not take for proven", () => {
  const harga = (b: BerkasSaran[]) =>
    b.filter((x) => x.jenis === "harga-halaman");

  it("a number on the page that may be a price takes the price bundle away", () => {
    // "4500" may be a price (`ambigu`): code cannot say the page has none.
    expect(
      harga(
        kasus({
          behelPage: `# Layanan Pasang Behel di Depok\n\n${words.repeat(5)}\n\n- **Behel Metal (Conventional)**\n\nPaket behel 4500 per bulan, cicilan ringan.`,
        }).berkas,
      ),
    ).toEqual([]);
    // A price in words is unsure the same way.
    expect(
      harga(
        kasus({
          behelPage: `# Layanan Pasang Behel di Depok\n\n${words.repeat(5)}\n\nBehel metal mulai lima juta rupiah.`,
        }).berkas,
      ),
    ).toEqual([]);
  });

  it("a page that is almost only images is never proof that it has no price", () => {
    const gambar = [
      "![Pasang behel metal di klinik](https://nirmala.test/gambar/pasang-behel-metal-di-klinik-nirmala-depok.jpg)",
      "![Pasang behel keramik di klinik](https://nirmala.test/gambar/pasang-behel-keramik-di-klinik-nirmala-depok.jpg)",
      "![Pasien behel tersenyum](https://nirmala.test/gambar/pasien-behel-tersenyum-di-ruang-tunggu-klinik.jpg)",
      "![Ruang periksa ortodonti](https://nirmala.test/gambar/ruang-periksa-ortodonti-klinik-nirmala-depok.jpg)",
      "Pasang Behel",
    ].join("\n\n");
    expect(gambar.length).toBeGreaterThan(400);
    const { k, berkas } = kasus({ behelPage: gambar });
    const doc = k.index.docs.find((d) => d.id === "H-2")!;
    expect(doc.status).toBe("terambil");
    expect(doc.gambar?.jumlah).toBe(4);
    expect(harga(berkas)).toEqual([]);
  });

  it("an article or news page that names the service is not its page", () => {
    const priced = `# Layanan Pasang Behel\n\n${words.repeat(5)}\n\nBehel metal mulai Rp4.500.000`;
    const artikel = `# Tips merawat behel\n\n${words.repeat(6)}\n\nCek Harga Pasang Behel`;
    for (const path of [
      "/blog/behel",
      "/artikel/behel",
      "/news/behel-baru",
      "/berita/behel",
      "/posts/behel",
    ])
      expect(
        harga(
          kasus({
            behelPage: priced,
            morePages: [{ path, markdown: artikel }],
          }).berkas,
        ),
        path,
      ).toEqual([]);
    // The same page off an article path is the service's page.
    expect(
      harga(
        kasus({
          behelPage: priced,
          morePages: [{ path: "/behel", markdown: artikel }],
        }).berkas,
      ).map((b) => b.sasaran),
    ).toEqual(["halaman situs nirmala.test/behel"]);
  });

  it("hours that differ only in their closing time are a gap; the same hours are not", () => {
    // Profile: 09.00–20.00 on weekdays.
    const tutup = kasus({ siteHours: "09.00–21.00" }).berkas.find(
      (b) => b.jenis === "selisih-jam",
    );
    expect(tutup?.inti).toBe(
      "jam buka berbeda: 5 hari, misalnya Senin H-1 menulis 09.00–21.00, P-1 menulis 09.00–20.00",
    );
    const buka = kasus({ siteHours: "08.00–20.00" }).berkas.find(
      (b) => b.jenis === "selisih-jam",
    );
    expect(buka?.inti).toContain("H-1 menulis 08.00–20.00");
    expect(jenis(kasus({ siteHours: "09.00–20.00" }).berkas)).not.toContain(
      "selisih-jam",
    );
  });

  it("the sheet lines: references filled with their numbers for the material, left as references for the writer", () => {
    const { k, berkas } = kasus();
    const [b] = harga(berkas);
    const refs = berkasBaris(b, k.book);
    const angka = berkasBaris(b, k.book, true);
    expect(refs).toHaveLength(angka.length);
    expect(refs.join("\n")).toContain("{{chatgpt.A2.merek:ODAC Family}}");
    expect(refs.join("\n")).toContain(
      '{{kutip:H-3:"Rp 5.000.000 – Rp 13.000.000"}}',
    );
    // Filled: every reference and quote is rendered, none is left.
    expect(angka.join("\n")).not.toContain("{{");
    expect(angka.join("\n")).toContain(
      "  - ODAC Family: disebut ChatGPT untuk “klinik gigi behel bisa dicicil di Depok” di 3 dari 3 jawaban.",
    );
    expect(angka.join("\n")).toContain(
      '  - "Rp 5.000.000 – Rp 13.000.000" (halaman situs odac.test/depok)',
    );
    // Lines that hold no reference read the same either way.
    expect(angka[0]).toBe(refs[0]);
    expect(angka[0]).toBe(`- Yang terbukti kode: ${b.inti}.`);
  });
});

// Review 114, 283-N1: a competitor's page or profile was dropped as "about
// the clinic" whenever it held the FIRST word of the clinic's name, so a
// clinic named "Klinik Gigi …" lost every "Klinik …" competitor's quote.
// The clinic's name forms and the distinctive words of its name decide it.
describe("bundles: a competitor's quote, never the clinic's own", () => {
  const pesaing = (b: BerkasSaran[], j: BerkasSaran["jenis"]) =>
    b.find((x) => x.jenis === j)?.kutipanPesaing ?? [];

  it('keeps a "Klinik …" competitor\'s page and profile for a clinic named "Klinik Gigi …"', () => {
    const { berkas } = kasus({
      klinik: "Klinik Gigi Nirmala",
      pesaingHost: "klinik-odac.test",
      pesaingNama: "Klinik ODAC Family",
    });
    expect(pesaing(berkas, "harga-halaman")).toEqual([
      '{{kutip:H-3:"Rp 5.000.000 – Rp 13.000.000"}}',
    ]);
    expect(pesaing(berkas, "selisih-jam").join(" ")).toContain("{{kutip:P-2:");
    // The same with the clinic's name forms given.
    expect(
      pesaing(
        kasus({
          klinik: "Klinik Gigi Nirmala",
          bentukNama: ["\\bnirmala\\b"],
          pesaingHost: "klinik-odac.test",
          pesaingNama: "Klinik ODAC Family",
        }).berkas,
        "harga-halaman",
      ),
    ).toEqual(['{{kutip:H-3:"Rp 5.000.000 – Rp 13.000.000"}}']);
  });

  it("drops a page about the clinic: its address names it, its host holds its name, or the line quoted names it", () => {
    const harga = (url: string, line: string) =>
      pesaing(
        kasus({
          klinik: "Klinik Gigi Nirmala",
          halamanLain: [
            {
              url,
              markdown: `# Daftar klinik gigi\n\n${words.repeat(6)}\n\nPerawatan behel\n${line}`,
            },
          ],
        }).berkas,
        "harga-halaman",
      );
    const odac = '{{kutip:H-3:"Rp 5.000.000 – Rp 13.000.000"}}';
    // A directory listing of the clinic, by the words of its address.
    const rentang = "Rp 7.000.000 – Rp 9.000.000";
    expect(
      harga("https://direktori.test/klinik-gigi-nirmala-depok", rentang),
    ).toEqual([odac]);
    // Another host holding the clinic's distinctive name.
    expect(harga("https://nirmaladental.test/behel", rentang)).toEqual([odac]);
    // The same line on a directory page of another clinic is quoted.
    expect(harga("https://direktori.test/klinik-gigi-senyum", rentang)).toEqual(
      [odac, `{{kutip:H-4:"${rentang}"}}`],
    );
    // An article whose price line is about the clinic.
    expect(
      harga(
        "https://berita.test/klinik-depok",
        "Behel di Klinik Gigi Nirmala mulai Rp 7.000.000.",
      ),
    ).toEqual([odac]);
    // A competitor's page with none of that stays.
    expect(
      harga(
        "https://senyum.test/behel",
        "Behel di Senyum Dental mulai Rp 7.000.000.",
      ),
    ).toEqual([
      odac,
      '{{kutip:H-4:"Behel di Senyum Dental mulai Rp 7.000.000."}}',
    ]);
  });

  // Review 121, 287-N6: a distinctive word of the clinic's name matched
  // anywhere in another page's label or address, so "Ayu Dental" took
  // "Bayu Dental" (bayudental.test) for itself and dropped its quotes. A
  // word counts only where a word or a host label starts with it.
  it("a short distinctive word counts only at the start of a word or a host label", () => {
    const ayu = (c: Parameters<typeof kasus>[0] = {}) =>
      kasus({ klinik: "Ayu Dental", ...c }).berkas;
    const bayu = ayu({
      pesaingHost: "bayudental.test",
      pesaingNama: "Bayu Dental",
    });
    expect(pesaing(bayu, "harga-halaman")).toEqual([
      '{{kutip:H-3:"Rp 5.000.000 – Rp 13.000.000"}}',
    ]);
    expect(pesaing(bayu, "selisih-jam")).toEqual([
      '{{kutip:P-2:"Senin 09.00–21.00"}}',
    ]);
    // At the start of a host label, or of a word of the address or the
    // label, it is the clinic's own.
    const harga = (url: string) =>
      pesaing(
        ayu({
          halamanLain: [
            {
              url,
              markdown: `# Daftar klinik gigi\n\n${words.repeat(6)}\n\nPerawatan behel\nRp 7.000.000 – Rp 9.000.000`,
            },
          ],
        }),
        "harga-halaman",
      ).length;
    expect(harga("https://ayudental.test/behel")).toBe(1);
    expect(harga("https://cabang-ayu.test/behel")).toBe(1);
    expect(harga("https://direktori.test/klinik-ayu-depok")).toBe(1);
    expect(harga("https://bayu-dental.test/behel")).toBe(2);
    expect(harga("https://direktori.test/klinik-wahyu-depok")).toBe(2);
  });

  it("a name of generic words only is decided by its name forms", () => {
    const harga = (url: string, bentukNama?: string[]) =>
      pesaing(
        kasus({
          klinik: "Dental Care Clinic",
          ...(bentukNama ? { bentukNama } : {}),
          halamanLain: [
            {
              url,
              markdown: `# Daftar klinik gigi\n\n${words.repeat(6)}\n\nPerawatan behel\nRp 7.000.000 – Rp 9.000.000`,
            },
          ],
        }).berkas,
        "harga-halaman",
      ).length;
    // No distinctive word: the name as entered is its form.
    expect(harga("https://direktori.test/dental-care-clinic-depok")).toBe(1);
    expect(harga("https://direktori.test/dcc-depok")).toBe(2);
    // A stored form ("DCC") is the clinic's too.
    expect(
      harga("https://direktori.test/dcc-depok", [
        "(?<![\\p{L}\\p{N}_])DCC(?![\\p{L}\\p{N}_])",
      ]),
    ).toBe(1);
  });

  // Review 121, 287-N4: no test held the label clause alone. A profile's
  // label is its name; here only the label names the clinic (by a stored
  // form): the profile has no address and its quoted line is the hours.
  it("a profile whose label alone names the clinic by a stored form is the clinic's, never a competitor's", () => {
    const jam = (bentukNama?: string[]) =>
      pesaing(
        kasus({
          klinik: "Dental Care Clinic",
          ...(bentukNama ? { bentukNama } : {}),
          profilLain: [
            {
              name: "DCC Margonda",
              own: false,
              profile: {
                title: "DCC Margonda",
                category: "Klinik Gigi",
                work_time: hours(8, 22),
              },
            },
          ],
        }).berkas,
        "selisih-jam",
      );
    const odac = '{{kutip:P-2:"Senin 09.00–21.00"}}';
    expect(jam(["(?<![\\p{L}\\p{N}_])DCC(?![\\p{L}\\p{N}_])"])).toEqual([odac]);
    // Without that form it is another clinic's profile, and is quoted.
    expect(jam()).toEqual([odac, '{{kutip:P-3:"Senin 08.00–22.00"}}']);
  });
});
