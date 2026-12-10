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
import {
  finalBagian,
  parseBagian,
  rakitLembar,
  type KonteksL1,
} from "./fakta-lembar";
import type { ProfileRow } from "./recipe-evidence";

// Suggestion bundles (AC-07 follow-up): code builds one bundle per gap it
// can measure in the frozen case, before the synthesis. Synthetic case;
// the real exports are `scripts/clinic-replay/berkas.spec.ts`.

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
      url: "https://odac.test/depok",
      markdown: `# ODAC Family Depok\n\nPerawatan behel\nRp 5.000.000 – Rp 13.000.000\n\n${words.repeat(8)}`,
    },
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
      name: "ODAC Family",
      own: false,
      profile: {
        title: "ODAC Family Depok",
        category: "Klinik Gigi",
        work_time: hours(9, 21),
      },
    },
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
    clinic: "Nirmala Dental",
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

  it("the service word is looked for in the page's path, never its host (Fable, PR #277 B1)", () => {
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

  it("two services, each with its own page: one price bundle each, numbered apart, read by the sheet and the synthesis", () => {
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
    // The sheet keeps both bundles, each under its own number.
    const ctx: KonteksL1 = {
      book: k.book,
      index: k.index,
      situs: k.situs,
      temuan: new Set([1]),
    };
    const b = parseBagian(JSON.stringify({ temuan: [], saran: [] }));
    const fin = finalBagian(b, b, ctx, null);
    const h = rakitLembar({
      book: k.book,
      parts: [fin],
      sintesis: {
        cerita: [],
        jawaban: [],
        prioritas: [6, 3],
        belumPrioritas: [],
      },
      berkas,
      dropped: fin.dropped,
      dikembalikan: 0,
      rujukan: { total: 0, dikenal: 0 },
    });
    expect(h.saran.find((s) => s.nomor === 6)?.prioritas).toBe(1);
    expect(h.saran.find((s) => s.nomor === 3)?.prioritas).toBe(2);
    expect(h.saran.filter((s) => s.berkas).map((s) => s.nomor)).toEqual([
      3, 4, 5, 6,
    ]);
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

describe("the sheet: the synthesis ranks the bundles, and never drops one silently", () => {
  const { k, berkas } = kasus();
  const ctx: KonteksL1 = {
    book: k.book,
    index: k.index,
    situs: k.situs,
    temuan: new Set([1]),
  };
  const part = (saran: unknown[]) => {
    const b = parseBagian(
      JSON.stringify({
        temuan: [
          {
            nomor: 1,
            judul: "Harga behel",
            lihat: [
              {
                teks: 'Halaman behel menulis {{kutip:H-2:"Cek Harga Pasang Behel"}}.',
                jenis: "kutipan",
              },
            ],
            penilaian: [],
            arti: [],
          },
        ],
        saran,
      }),
    );
    return finalBagian(b, b, ctx, null);
  };
  const hargaSaran = {
    nomor: 1,
    sasaran: "Halaman pasang behel",
    sasaran_bukti: ["H-2"],
    keadaan_sekarang: {
      teks: "Halaman behel tidak menulis harga.",
      jenis: "ketiadaan",
      cari: [{ frasa: "harga:*", lingkup: "H-2" }],
    },
    perubahan:
      "Tulis kisaran harga tiap jenis behel (metal, keramik, self-ligating, clear aligner) di bawah daftarnya.",
    jenis_perubahan: "tambah",
    temuan: [1],
  };
  const cicilan = {
    nomor: 2,
    sasaran: "Halaman pasang behel",
    sasaran_bukti: ["H-2"],
    keadaan_sekarang: {
      teks: 'Halaman behel menulis {{kutip:H-2:"Cek Harga Pasang Behel"}}.',
      jenis: "kutipan",
    },
    perubahan: "Tulis mitra cicilan behel.",
    jenis_perubahan: "tambah",
    temuan: [1],
    pembanding:
      '{{kutip:C-A2-1:"ODAC Family Depok mencantumkan kisaran harga behel Rp5–13 juta dan cicilan lewat PayLater."}}',
  };
  const sheet = (
    sintesis: {
      prioritas?: number[];
      belumPrioritas?: Array<{ saran: number; alasan: string }>;
      pengamatan?: Array<{ saran: number; alasan: string }>;
    },
    list: BerkasSaran[] = berkas,
  ) => {
    const fin = part([hargaSaran, cicilan]);
    return rakitLembar({
      book: k.book,
      parts: [fin],
      sintesis: {
        cerita: [],
        jawaban: [],
        prioritas: sintesis.prioritas ?? [],
        belumPrioritas: sintesis.belumPrioritas ?? [],
        pengamatan: sintesis.pengamatan ?? [],
      },
      berkas: list,
      dropped: fin.dropped,
      dikembalikan: 0,
      rujukan: { total: 0, dikenal: 0 },
    });
  };
  const by = (h: ReturnType<typeof sheet>, n: number) =>
    h.saran.find((s) => s.nomor === n)!;

  it("the investigator's own price suggestion joins the price bundle (its list of kinds is one job)", () => {
    const h = sheet({ prioritas: [4, 3, 5] });
    expect(by(h, 1).gabungKe).toBe(3);
    expect(by(h, 1).prioritas).toBeNull();
    expect([4, 3, 5].map((n) => by(h, n).prioritas)).toEqual([1, 2, 3]);
  });

  it("a bundle the synthesis neither ranks nor explains is ranked by code, with that said", () => {
    const h = sheet({ prioritas: [4] });
    expect(by(h, 4).prioritas).toBe(1);
    expect(by(h, 3).prioritas).toBe(2);
    expect(by(h, 3).alasan.join(" ")).toContain("Prioritas dipilih kode");
  });

  it("a bundle left out WITH its own reason stays out, with the reason; a reason given for the joined suggestion is not its own", () => {
    const h = sheet({
      prioritas: [4],
      belumPrioritas: [
        { saran: 5, alasan: "Profil menyusul sesudah halaman." },
        { saran: 1, alasan: "Harga perlu dipastikan klinik." },
      ],
    });
    expect(by(h, 5).prioritas).toBeNull();
    expect(by(h, 5).alasan.join(" ")).toContain("Profil menyusul");
    // The price bundle had no reason of its own: ranked by code.
    expect(by(h, 3).prioritas).toBe(2);
  });

  it("more than three proven bundles: three are ranked, the rest carry why not", () => {
    const four = [...berkas, { ...berkas[0], nomor: 6 }];
    const h = sheet({ prioritas: [3, 4, 5] }, four);
    expect(by(h, 6).prioritas).toBeNull();
    expect(by(h, 6).alasan.join(" ")).toContain("sudah ada tiga prioritas");
  });

  it("no bundle: the investigator's proven suggestion is a candidate for Yasir, never a priority by itself (Fable, PR #277 B5)", () => {
    const h = sheet({ prioritas: [1] }, []);
    expect(by(h, 1).prioritas).toBeNull();
    expect(by(h, 1).kelayakan).toMatchObject({ layak: false, calon: true });
    expect(by(h, 1).kelayakan!.alasan).toContain("menyetujuinya di kartu");
    expect(h.saran.every((s) => s.prioritas === null)).toBe(true);
  });

  it('a combined change ("harga, cicilan, dan jadwal dokter") is no longer an automatic P1', () => {
    const fin = part([
      {
        ...hargaSaran,
        perubahan:
          "Tulis harga, cicilan, dan jadwal dokter di halaman pasang behel.",
      },
    ]);
    const h = rakitLembar({
      book: k.book,
      parts: [fin],
      sintesis: { cerita: [], jawaban: [], prioritas: [1], belumPrioritas: [] },
      dropped: fin.dropped,
      dikembalikan: 0,
      rujukan: { total: 0, dikenal: 0 },
    });
    expect(by(h, 1).prioritas).toBeNull();
    expect(by(h, 1).kelayakan).toMatchObject({ layak: false, calon: true });
  });

  it("an observation needs a quote of the target and an outside quote; it is a candidate, never a priority by itself", () => {
    const h = sheet({
      prioritas: [3],
      pengamatan: [{ saran: 2, alasan: "Mitra cicilan tidak disebut." }],
    });
    expect(by(h, 2).pengamatan).toBe(true);
    expect(by(h, 2).prioritas).toBeNull();
    expect(by(h, 2).kelayakan).toMatchObject({ layak: false, calon: true });
  });
});
