// Spec 032 R-05, R-06, R-07 (PR E4, Astra `84-astra-e4.md`) on synthetic
// snippets: the priority rule (no search that shows new work, no priority;
// the one exception is a measured opening-hours mismatch), the writer's
// draft against its sheet, and the reader's verdicts with their passages.
// The same rules on the real Nirmala case: `scripts/clinic-replay/naskah.spec.ts`.
import { describe, expect, it } from "vitest";

import type { SearchIndex } from "./evidence-table";
import type { FactBook } from "./fact-book";
import {
  jsonObject,
  kelayakanPrioritas,
  parseBagian,
  sintesisPrompt,
  UnreadableSheetError,
  type HasilLembar,
  type SaranHasil,
} from "./fakta-lembar";
import {
  bagianPeriksa,
  bagianTurun,
  hapusHal,
  hapusKlaim,
  naskahInput,
  parsePembaca,
  pasanganLengkap,
  periksaNaskah,
  saranDiBagianSatu,
  sisipkanBagianKode,
  terapkanPutusan,
} from "./fakta-naskah";
import { applyReaderPairs } from "./fakta-report";
import { bacaJam, selisihJam } from "./jam-buka";

const ev = (id: string, label: string, text: string) => ({
  id,
  kind: (id.startsWith("C")
    ? "chatgpt"
    : id.startsWith("P")
      ? "profil"
      : "halaman") as "chatgpt" | "profil" | "halaman",
  label,
  status: "terambil" as const,
  text,
  numbers: [],
});
const book: FactBook = {
  facts: {
    "chatgpt.P1.sendiri": { x: 1, y: 5, ids: ["C-P1-2"] },
    "chatgpt.P2.sendiri": { x: 3, y: 5, ids: ["C-P2-1"] },
    "chatgpt.A2.sendiri": { x: 1, y: 5, ids: ["C-A2-3"] },
  },
  evidence: {
    "H-2": ev(
      "H-2",
      "halaman situs klinik.test/behel",
      "Cek Harga Pasang Behel. drg. Yudi, Sp.Ort Dokter Gigi Spesialis Orthodontist. Senin–Jumat 08.00–21.00",
    ),
    "P-1": ev("P-1", "profil Google klinik", "senin 09.00–20.00"),
    "C-P1-2": ev(
      "C-P1-2",
      "ChatGPT",
      "Cocok untuk konsultasi behel dengan dokter spesialis.",
    ),
  },
};
const index = {
  kind: "search-index",
  docs: [
    { ...book.evidence["H-2"], url: "https://klinik.test/behel" },
    { ...book.evidence["P-1"] },
    {
      ...ev(
        "H-1",
        "beranda klinik.test",
        "Diskon 10% untuk Pelajar & Mahasiswa",
      ),
      url: "https://klinik.test/",
      gambar: {
        teks: "Promo: diskon 10% untuk pelajar, berlaku untuk semua perawatan gigi",
        jumlah: 1,
        numbers: [],
      },
    },
  ],
} as unknown as SearchIndex;

function saran(over: Partial<SaranHasil>): SaranHasil {
  return {
    nomor: 1,
    sasaran: "Halaman behel",
    sasaranBukti: ["H-2"],
    sasaranIds: ["H-2"],
    perubahan: "Tulis harga.",
    jenisPerubahan: "tambah",
    temuan: [1],
    status: "tidak-ditemukan",
    prioritas: null,
    alasan: [],
    keadaan: {
      teks: "",
      tampil: "",
      jenis: "ketiadaan",
      kutipan: [],
      cari: [],
    },
    dekat: [],
    jejak: [],
    dasarDibuang: [],
    ...over,
  };
}
describe("opening hours read from a quote (jam-buka.ts)", () => {
  it("reads day ranges and single days, each with the hours after it", () => {
    const j = bacaJam("Senin–Jumat 08.00–21.00 · Sabtu 08.00–18.00");
    expect(j.get(1)).toEqual({ buka: 480, tutup: 1260 });
    expect(j.get(5)).toEqual({ buka: 480, tutup: 1260 });
    expect(j.get(6)).toEqual({ buka: 480, tutup: 1080 });
    expect(j.has(7)).toBe(false);
  });
  it("measures a mismatch only between two sources on the same day", () => {
    expect(
      selisihJam(
        { id: "H-2", teks: "Senin–Jumat 08.00–21.00" },
        { id: "P-1", teks: "Senin 09.00–20.00" },
      ),
    ).toEqual({
      hari: "Senin",
      a: { id: "H-2", jam: "08.00–21.00" },
      b: { id: "P-1", jam: "09.00–20.00" },
    });
    // Same hours, no shared day, one source, or no hours: nothing measured.
    expect(
      selisihJam(
        { id: "H-2", teks: "Senin 08.00–21.00" },
        { id: "P-1", teks: "Senin 08:00 - 21:00" },
      ),
    ).toBeNull();
    expect(
      selisihJam(
        { id: "H-2", teks: "Sabtu 08.00–18.00" },
        { id: "P-1", teks: "Senin 09.00–20.00" },
      ),
    ).toBeNull();
    expect(
      selisihJam(
        { id: "H-2", teks: "Senin 08.00–21.00" },
        { id: "H-2", teks: "Senin 09.00–20.00" },
      ),
    ).toBeNull();
    expect(
      selisihJam(
        { id: "H-2", teks: "Cek Harga Pasang Behel" },
        { id: "P-1", teks: "Klinik gigi di Depok" },
      ),
    ).toBeNull();
  });
});

describe("one priority rule: code shows new work, bound to the exact change (PR E4 round 2)", () => {
  const harga = {
    nilai: "harga" as const,
    tempat: "halaman situs klinik.test/behel",
  };
  const jamGap = {
    jenis: "selisih-jam" as const,
    nilai: "jam" as const,
    ids: ["H-2", "P-1"],
    teks: "selisih jam buka terukur: hari Senin, H-2 menulis 08.00–21.00, P-1 menulis 09.00–20.00",
  };
  const bukti = (over: object) => ({
    nilaiKosong: [],
    celah: [],
    kata: null,
    ...over,
  });
  const ortho =
    "Perjelas siapa dokter spesialis ortodonti Anda, dengan nama dan gelarnya.";

  it("P1: a value kind absent in the target is proof only for a change about that kind", () => {
    const price = kelayakanPrioritas(
      saran({
        perubahan: "Tulis kisaran harga behel.",
        bukti: bukti({ nilaiKosong: [harga] }),
      }),
    );
    expect(price).toMatchObject({ layak: true, bentuk: "P1" });
    expect(price.terbukti).toBe(
      "tidak ada harga yang terbaca di halaman situs klinik.test/behel",
    );
    // Fable, PR #267 item 1: a price search under a doctor change.
    const doctor = kelayakanPrioritas(
      saran({ perubahan: ortho, bukti: bukti({ nilaiKosong: [harga] }) }),
    );
    expect(doctor.layak).toBe(false);
    expect(doctor.alasan).toContain("perubahan ini tidak tentang harga");
    // The kind the writer declared must match the evidence.
    expect(
      kelayakanPrioritas(
        saran({
          perubahan: "Tulis harga dan jam buka.",
          jenisNilai: "jam",
          bukti: bukti({ nilaiKosong: [harga] }),
        }),
      ).layak,
    ).toBe(false);
  });

  it("a list inside one change is detail of ONE job; two value kinds are two jobs (AC-07)", () => {
    // AC-07: the list of kinds of braces was split at its commas and read
    // as four jobs, so the proven price suggestion was refused.
    const k = kelayakanPrioritas(
      saran({
        perubahan:
          "Tulis kisaran harga mulai dari untuk setiap jenis behel (metal, keramik, self-ligating, clear aligner) di bawah daftar jenis behel.",
        bukti: bukti({ nilaiKosong: [harga] }),
      }),
    );
    expect(k.layak).toBe(true);
    expect(k.bentuk).toBe("P1");
    // Two value kinds in one change are combined.
    expect(
      kelayakanPrioritas(
        saran({
          perubahan: "Tulis harga behel dan jam buka klinik.",
          bukti: bukti({ nilaiKosong: [harga] }),
        }),
      ).alasan,
    ).toContain("juga menyebut jam buka");
  });

  it("P2: a measured gap is proof only for a change about it, whatever the verb", () => {
    for (const perubahan of [
      "Samakan jam buka.",
      "Cantumkan jam yang benar.",
      "Perbarui jam di profil Google.",
    ]) {
      const k = kelayakanPrioritas(
        saran({
          status: "belum-pasti",
          jenisPerubahan: "ubah",
          perubahan,
          bukti: bukti({ celah: [jamGap] }),
        }),
      );
      expect(k).toMatchObject({ layak: true, bentuk: "P2" });
      expect(k.alasan).toContain("konfirmasi nilai yang benar, lalu samakan");
    }
    // Fable, PR #267 item 1: an hours gap under a doctor change.
    const doctor = kelayakanPrioritas(
      saran({
        status: "belum-pasti",
        jenisPerubahan: "ubah",
        perubahan: ortho,
        bukti: bukti({ celah: [jamGap] }),
      }),
    );
    expect(doctor.layak).toBe(false);
    expect(doctor.alasan).toContain("perubahan ini tidak tentang jam buka");
    // Fable, PR #267 round 2: a count of 0 is word-level evidence (P3),
    // never P2: the orthodontist and discount suggestions only become
    // candidates, never priorities.
    for (const perubahan of [
      "Perjelas siapa dokter spesialis ortodonti untuk behel di halaman Anda.",
      "Perjelas apakah diskon pelajar berlaku untuk promo behel.",
    ]) {
      const k = kelayakanPrioritas(
        saran({
          status: "belum-pasti",
          jenisPerubahan: "ubah",
          perubahan,
          bukti: bukti({
            celah: [
              {
                jenis: "nol-sebutan",
                ids: ["C-L1-1"],
                kata: ["klinik", "depok", "promo", "behel"],
                teks: "chatgpt.L1.sendiri bernilai 0 dari 5 untuk “klinik gigi Depok yang ada promo behel”",
              },
            ],
          }),
        }),
      );
      expect(k).toMatchObject({ layak: false, calon: true });
      expect(k.bentuk).toBeUndefined();
    }
    // Other gaps, checked against the data: a missing profile, an
    // unreadable page.
    expect(
      kelayakanPrioritas(
        saran({
          status: "belum-pasti",
          perubahan: "Klaim dan lengkapi profil Google klinik.",
          bukti: bukti({
            celah: [
              {
                jenis: "profil-hilang",
                ids: [],
                kata: ["profil"],
                teks: "profil Google klinik tidak ada di data audit",
              },
            ],
          }),
        }),
      ),
    ).toMatchObject({ layak: true, bentuk: "P2" });
    expect(
      kelayakanPrioritas(
        saran({
          status: "belum-pasti",
          perubahan: "Pindahkan isi poster ke teks biasa.",
          bukti: bukti({
            celah: [
              {
                jenis: "halaman-tak-terbaca",
                ids: ["H-3"],
                kata: ["teks", "tulisan"],
                teks: "H-3 hampir hanya berisi gambar",
              },
            ],
          }),
        }),
      ).layak,
    ).toBe(true);
  });

  it("P3: word evidence is a candidate only, never a priority by itself; Yasir's approval makes it one", () => {
    const kata = {
      kata: ["kredivo"],
      kutipan: { id: "H-12", teks: "melalui Kredivo" },
    };
    const k = kelayakanPrioritas(
      saran({
        perubahan: "Tulis penyedia cicilan seperti Kredivo.",
        bukti: bukti({ kata }),
      }),
    );
    expect(k).toMatchObject({ layak: false, calon: true });
    expect(k.alasan).toContain("hanya bila Yasir menyetujuinya");
    expect(
      kelayakanPrioritas(
        saran({
          perubahan: "Tulis penyedia cicilan seperti Kredivo.",
          bukti: bukti({ kata }),
          disetujui: "abc",
        }),
      ),
    ).toMatchObject({ layak: true, calon: true });
  });

  it("an empty phrase search, an unsure state or an 'ubah' label is not proof", () => {
    const phrase = kelayakanPrioritas(
      saran({ perubahan: "Sebut nama dokter ortodonti.", bukti: bukti({}) }),
    );
    expect(phrase.layak).toBe(false);
    expect(phrase.alasan).toContain("frasa persis tidak ditemukan bukan bukti");
    expect(
      kelayakanPrioritas(
        saran({
          status: "belum-pasti",
          jenisPerubahan: "ubah",
          perubahan: "Perjelas harga.",
          bukti: null,
        }),
      ).layak,
    ).toBe(false);
  });

  it("the synthesis sees the real status of each suggestion (outside review)", () => {
    const text = sintesisPrompt({
      rencanaText: "{}",
      temuan: "",
      saran: [
        saran({ nomor: 1, kelayakan: { layak: true, alasan: "" } }),
        saran({
          nomor: 2,
          status: "belum-pasti",
          kelayakan: { layak: false, alasan: "" },
        }),
      ],
    });
    expect(text).toContain(
      "S1 [dicari kode di sasaran: tidak ditemukan; tambah; boleh menjadi prioritas]",
    );
    expect(text).toContain(
      "S2 [belum dapat dipastikan; tambah; tidak boleh menjadi prioritas]",
    );
  });
});

describe("model answers with missing fields or trailing text (outside review)", () => {
  it("reads the first whole JSON object, even with a '}' in the text after it or inside a string", () => {
    expect(
      jsonObject('Berikut: {"a": "x } y", "b": {"c": 1}} Catatan: {lainnya}'),
    ).toEqual({ a: "x } y", b: { c: 1 } });
    expect(() => jsonObject('{"a": 1')).toThrow(UnreadableSheetError);
  });
  it("an L1 item with a missing or wrongly typed field is marked, never read as '' or 0", () => {
    const b = parseBagian(
      JSON.stringify({
        temuan: [{ judul: "Tanpa nomor", lihat: [{ jenis: "hitungan" }] }],
        saran: [
          {
            nomor: "2",
            sasaran: "x",
            perubahan: "y",
            jenis_perubahan: "tambah",
            temuan: [1, "tiga"],
            keadaan_sekarang: {},
          },
        ],
      }),
    );
    expect(b.temuan[0].kurang).toEqual(["nomor"]);
    expect(b.temuan[0].lihat[0].kurang).toEqual(["teks"]);
    expect(b.saran[0].kurang).toEqual(["nomor", "temuan"]);
  });
  it("a reader's verdict or pair with a missing field is rejected and shown", () => {
    const j = parsePembaca(
      '{"saran": [{"nomor": 1, "putusan": "buang", "bukti": "H-2"}], "pasangan": [{"lama": "a"}]} selesai }',
    );
    expect(j.saran[0].kurang).toEqual(["bukti", "perlu_dilakukan"]);
    const v = terapkanPutusan([saran({ prioritas: 1 })], j.saran, index);
    expect(v.putusan[0]).toMatchObject({ diterapkan: false });
    expect(v.putusan[0].catatan).toContain("bukti, perlu_dilakukan");
    expect(v.saran[0].prioritas).toBe(1);
    expect(pasanganLengkap(j)).toEqual({
      pairs: [],
      rusak: [
        { lama: "a", baru: "", alasan: ["Kolom tidak ada atau kosong: baru."] },
      ],
    });
    expect(() => parsePembaca('{"saran": []}')).toThrow(UnreadableSheetError);
  });
});

describe("the reader's verdicts (R-07, PR E4)", () => {
  const list = () => [
    saran({
      nomor: 1,
      prioritas: 1,
      kelayakan: { layak: true, alasan: "harga" },
    }),
    saran({
      nomor: 4,
      kelayakan: { layak: false, alasan: "tidak ada pencarian" },
    }),
    saran({
      nomor: 5,
      sasaranBukti: ["H-1"],
      sasaranIds: ["H-1"],
      kelayakan: { layak: false, alasan: "tidak ada pencarian" },
    }),
  ];
  it("a passage in the target applies; in alt text it is marked; outside the target or not there it is rejected; pertahankan never makes a priority", () => {
    const r = terapkanPutusan(
      list(),
      [
        {
          nomor: 4,
          putusan: "buang",
          bukti: [
            { id: "H-2", petikan: "Sp.Ort Dokter Gigi Spesialis Orthodontist" },
          ],
          alasan: "",
          perlu_dilakukan: "",
        },
        {
          nomor: 5,
          putusan: "pertahankan",
          bukti: [{ id: "H-1", petikan: "berlaku untuk semua perawatan gigi" }],
          alasan: "",
          perlu_dilakukan: "",
        },
        {
          nomor: 1,
          putusan: "turunkan",
          bukti: [
            {
              id: "C-P1-2",
              petikan: "Cocok untuk konsultasi behel dengan dokter spesialis.",
            },
          ],
          alasan: "",
          perlu_dilakukan: "",
        },
        {
          nomor: 1,
          putusan: "turunkan",
          bukti: [{ id: "H-2", petikan: "Harga mulai Rp5.000.000" }],
          alasan: "",
          perlu_dilakukan: "",
        },
      ],
      index,
    );
    expect(
      r.putusan.map((v) => [v.nomor, v.diterapkan, v.dariGambar ?? false]),
    ).toEqual([
      [4, true, false],
      [5, false, true],
      [1, false, false],
      [1, false, false],
    ]);
    expect(r.putusan[1].catatan).toContain(
      "pertahankan tidak menjadikan saran ini prioritas",
    );
    expect(r.putusan[2].catatan).toContain("bukan bagian dari sasaran");
    expect(r.putusan[3].catatan).toBe(
      "Putusan kedua untuk S1; hanya yang pertama dipakai.",
    );
    expect(r.saran.map((s) => s.prioritas)).toEqual([1, null, null]);
    expect(r.turun).toEqual([]);
  });
  it("turunkan with a passage from the target moves a priority out; code removes its Hal and renumbers", () => {
    const r = terapkanPutusan(
      [
        saran({
          nomor: 1,
          prioritas: 1,
          kelayakan: { layak: true, alasan: "" },
        }),
        saran({
          nomor: 3,
          prioritas: 2,
          kelayakan: { layak: true, alasan: "" },
        }),
      ],
      [
        {
          nomor: 1,
          putusan: "turunkan",
          bukti: [{ id: "H-2", petikan: "Cek Harga Pasang Behel" }],
          alasan: "",
          perlu_dilakukan: "Periksa dulu.",
        },
      ],
      index,
    );
    expect(r.saran.map((s) => s.prioritas)).toEqual([null, 1]);
    expect(r.turun).toEqual([1]);
    const draft = [
      "## 6. Bagaimana meningkatkan",
      "",
      "### Hal 1. Harga",
      "",
      "Teks harga. [[klaim:S1]]",
      "",
      "### Hal 2. Jam",
      "",
      "Teks jam. [[klaim:S3]]",
      "",
      "## 7. Belum prioritas",
    ].join("\n");
    const h = hapusHal(draft, r.turun);
    expect(h.dihapus).toEqual(["Hal 1. Harga"]);
    expect(hapusKlaim(h.text)).toBe(
      "## 6. Bagaimana meningkatkan\n\n### Hal 1. Jam\n\nTeks jam.\n\n## 7. Belum prioritas",
    );
  });
});

describe("the writer's draft against its sheet (R-06, PR E4)", () => {
  const hasil = {
    text: "",
    dropped: [],
    dugaan: [],
    dikembalikan: 0,
    rujukan: { total: 0, dikenal: 0 },
    klaim: [
      {
        id: "T1.1",
        temuan: 1,
        jenis: "hitungan",
        teks: "ChatGPT menyebut klinik di {{chatgpt.P2.sendiri}} jawaban ortodonti, dan situs Anda dikutip.",
      },
      {
        id: "T2.1",
        temuan: 2,
        jenis: "kutipan",
        teks: 'ChatGPT menulis {{kutip:C-P1-2:"Cocok untuk konsultasi behel dengan dokter spesialis."}}',
      },
      {
        id: "T4.8",
        temuan: 4,
        jenis: "hitungan",
        teks: "Untuk cicilan, klinik hadir di {{chatgpt.A2.sendiri}} jawaban.",
      },
    ],
    judulTemuan: { 1: "Ortodonti", 2: "Behel", 4: "Cicilan" },
    saran: [
      saran({
        nomor: 1,
        prioritas: 1,
        keadaan: {
          teks: 'Halaman menulis {{kutip:H-2:"Cek Harga Pasang Behel"}}.',
          tampil: "",
          jenis: "ketiadaan",
          kutipan: [],
          cari: [],
        },
        kelayakan: { layak: true, alasan: "harga" },
      }),
      saran({ nomor: 2, kelayakan: { layak: false, alasan: "frasa saja" } }),
    ],
  } as unknown as HasilLembar;
  const input = naskahInput(hasil, book);
  const ok = [
    "## 1. Jawaban singkat",
    "",
    "Yang dikerjakan pertama: harga di halaman behel. [[klaim: S1]]",
    "",
    "## 3. Mengapa",
    "",
    "ChatGPT menyebut klinik di {{chatgpt.P2.sendiri}} jawaban ortodonti, dan situs Anda dikutip. [[klaim:T1.1]]",
    "",
    'ChatGPT menulis {{kutip:C-P1-2:"Cocok untuk konsultasi behel dengan dokter spesialis."}} [[klaim:T2.1]]',
    "",
    "### Hal 1. Tulis harga",
    "",
    'Halaman menulis {{kutip:H-2:"Cek Harga Pasang Behel"}}. [[klaim:S1]]',
  ].join("\n");

  it("lists claims by number, priorities apart, and no raw evidence", () => {
    expect(input.text).toContain("[T1.1] (hitungan)");
    expect(input.text).toContain("## Saran prioritas");
    expect(input.text).toContain("[S1] Prioritas 1.");
    expect(input.text).toContain("Mengapa bukan prioritas: frasa saja");
    expect(input.text).not.toContain("Sp.Ort");
    expect(periksaNaskah(ok, input, book).masalah).toEqual([]);
  });

  it.each([
    [
      "an unknown reference",
      "{{chatgpt.P2.sendiri}} jawaban ortodonti",
      "{{chatgpt.P9.sendiri}} jawaban ortodonti",
      "Rujukan chatgpt.P9.sendiri tidak ada di lembar",
    ],
    [
      "a valid key of another finding",
      "{{chatgpt.P2.sendiri}} jawaban ortodonti",
      "{{chatgpt.A2.sendiri}} jawaban ortodonti",
      "Rujukan chatgpt.A2.sendiri milik klaim T4.8",
    ],
    [
      "a quote moved to another source",
      '{{kutip:H-2:"Cek Harga Pasang Behel"}}',
      '{{kutip:C-P1-2:"Cek Harga Pasang Behel"}}',
      "Kutipan dipindah ke sumber lain: lembar H-2 (klaim S1)",
    ],
    [
      "a typed count",
      "{{chatgpt.P2.sendiri}} jawaban ortodonti",
      "3 dari 5 jawaban ortodonti",
      "Hitungan diketik",
    ],
    [
      "a factual paragraph without a claim number",
      " [[klaim:T2.1]]",
      "",
      "Paragraf faktual tanpa nomor klaim",
    ],
    [
      "a claim the sheet does not have",
      "[[klaim:T1.1]]",
      "[[klaim:T1.1,T7.3]]",
      "Klaim T7.3 tidak ada di lembar",
    ],
    [
      "a non-priority suggestion written as Hal",
      "[[klaim:S1]]",
      "[[klaim:S1,S2]]",
      "Saran S2 bukan prioritas di lembar",
    ],
    // Fable, PR #267 (F3).
    [
      "a number in a sentence with no reference",
      "dan situs Anda dikutip. [[klaim:T1.1]]",
      "dan situs Anda dikutip. Klinik berdiri sejak 2009. [[klaim:T1.1]]",
      "Kalimat dengan angka tanpa rujukan",
    ],
    [
      "a share typed as a percent (iii-c)",
      "{{chatgpt.P2.sendiri}} jawaban ortodonti",
      "sekitar 60% jawaban ortodonti",
      "Hitungan diketik",
    ],
    [
      "an ordinal count (iii-d)",
      "{{chatgpt.P2.sendiri}} jawaban ortodonti",
      "kelima jawaban ortodonti",
      "Hitungan diketik",
    ],
    [
      'a count as "semua lima" (iii-d)',
      "{{chatgpt.P2.sendiri}} jawaban ortodonti",
      "semua lima jawaban ortodonti",
      "Hitungan diketik",
    ],
    // F2: a priority the draft leaves out.
    [
      "a priority not written as Hal",
      "### Hal 1. Tulis harga",
      "### Catatan harga",
      "Saran prioritas S1 tidak ditulis",
    ],
    // The summary carries the same selection as section 6.
    [
      "a summary that leaves out a priority",
      "harga di halaman behel. [[klaim: S1]]",
      "harga di halaman behel.",
      "Bagian 1 tidak menyebut saran prioritas S1",
    ],
    [
      "a summary that names a suggestion that is not a priority",
      "[[klaim: S1]]",
      "[[klaim: S1, S2]]",
      "Bagian 1 menyebut S2, yang bukan saran prioritas",
    ],
  ])("holds %s", (_name, lama, baru, pesan) => {
    expect(ok.split(lama).length).toBe(2);
    const r = periksaNaskah(ok.replace(lama, baru), input, book);
    expect(r.masalah.join(" | ")).toContain(pesan);
  });

  it('"dikutip" → "menyebabkan" with the same reference is not held: the word goes to the reader and the card', () => {
    const r = periksaNaskah(
      ok.replace(
        "dan situs Anda dikutip.",
        "karena situs Anda menyebabkan rekomendasi itu.",
      ),
      input,
      book,
    );
    expect(r.masalah).toEqual([]);
    expect(r.kataBaru.flatMap((k) => k.kata)).toContain("menyebabkan");
  });
});

describe("F2 and F3 around the writer and the reader (Fable, PR #267)", () => {
  const hasil = {
    text: "",
    dropped: [],
    dugaan: [],
    dikembalikan: 0,
    rujukan: { total: 0, dikenal: 0 },
    klaim: [
      {
        id: "K1",
        temuan: null,
        jenis: "dugaan",
        teks: "Perbarui halaman behel sebelum iklan.",
        dasar: [1],
      },
      {
        id: "T1.1",
        temuan: 1,
        jenis: "hitungan",
        teks: "ChatGPT menyebut klinik di {{chatgpt.P2.sendiri}} jawaban ortodonti.",
      },
    ],
    judulTemuan: { 1: "Ortodonti" },
    saran: [],
  } as unknown as HasilLembar;
  const input = naskahInput(hasil, book);
  const draft = [
    "## 1. Jawaban singkat",
    "",
    "Perbarui halaman behel sebelum iklan. [[klaim:K1]]",
    "",
    "ChatGPT menyebut klinik di {{chatgpt.P2.sendiri}} jawaban ortodonti. [[klaim:T1.1]]",
  ].join("\n");

  it("with no priority, the writer is told so, and the draft must still answer the owner's decision", () => {
    expect(input.text).toContain("Tulis di bagian 6 satu paragraf");
    expect(periksaNaskah(draft, input, book).masalah).toEqual([]);
    const silent = draft.replace(
      "Perbarui halaman behel sebelum iklan. [[klaim:K1]]\n\n",
      "",
    );
    expect(periksaNaskah(silent, input, book).masalah.join(" ")).toContain(
      "Naskah tidak menjawab keputusan pemilik",
    );
  });

  it("round 2: an unreferenced sentence mostly not in the sheet is flagged for the reader and the card, not held; a faithful one passes", () => {
    const made = periksaNaskah(
      draft.replace(
        "jawaban ortodonti. [[klaim:T1.1]]",
        "jawaban ortodonti. Pasien sering memuji keramahan resepsionis dan kebersihan ruang tunggu. [[klaim:T1.1]]",
      ),
      input,
      book,
    );
    expect(made.masalah).toEqual([]);
    expect(made.kalimatBaru).toEqual([
      "Pasien sering memuji keramahan resepsionis dan kebersihan ruang tunggu.",
    ]);
    expect(
      periksaNaskah(
        draft.replace(
          "jawaban ortodonti. [[klaim:T1.1]]",
          "jawaban ortodonti. Ini masih dugaan, bukan kepastian. [[klaim:T1.1]]",
        ),
        input,
        book,
      ).masalah,
    ).toEqual([]);
  });

  it("reader pairs: one that adds an unreferenced number is undone; one that adds a faithful limit sentence stays (Fable iv-b)", () => {
    const r = applyReaderPairs(
      draft,
      [
        {
          lama: "jawaban ortodonti. [[klaim:T1.1]]",
          baru: "jawaban ortodonti. Klinik berdiri sejak 2009. [[klaim:T1.1]]",
        },
        {
          lama: "jawaban ortodonti. [[klaim:T1.1]]",
          baru: "jawaban ortodonti. Pola ini belum membuktikan sebab. [[klaim:T1.1]]",
        },
      ],
      book,
      (t) => periksaNaskah(t, input, book).masalah,
    );
    expect(r.undone[0].alasan.join(" ")).toContain(
      "Kalimat dengan angka tanpa rujukan",
    );
    expect(r.accepted.map((a) => a.baru)).toEqual([
      "jawaban ortodonti. Pola ini belum membuktikan sebab. [[klaim:T1.1]]",
    ]);
  });

  it('"seluruh 82 halaman" is not a typed count; "semua lima jawaban" is', () => {
    expect(
      periksaNaskah(
        draft.replace(
          "[[klaim:T1.1]]",
          "Kami membaca seluruh 82 halaman situs. [[klaim:T1.1]]",
        ),
        input,
        book,
      ).masalah.join(" "),
    ).not.toContain("Hitungan diketik");
  });

  it("a verdict with several passages applies only when every passage stands in the target; a short passage says so", () => {
    const list = [
      saran({ nomor: 1, prioritas: 1, kelayakan: { layak: true, alasan: "" } }),
    ];
    const mixed = terapkanPutusan(
      list,
      [
        {
          nomor: 1,
          putusan: "buang",
          bukti: [
            { id: "H-2", petikan: "Cek Harga Pasang Behel" },
            { id: "H-2", petikan: "Harga behel mulai Rp5.000.000" },
          ],
          alasan: "Harga sudah ada.",
          perlu_dilakukan: "",
        },
      ],
      index,
    );
    expect(mixed.putusan[0].diterapkan).toBe(false);
    expect(mixed.putusan[0].periksaBukti?.map((b) => b.ada)).toEqual([
      true,
      false,
    ]);
    expect(mixed.saran[0].prioritas).toBe(1);
    const shortOne = terapkanPutusan(
      list,
      [
        {
          nomor: 1,
          putusan: "buang",
          bukti: [{ id: "H-2", petikan: "Sp.Ort" }],
          alasan: "",
          perlu_dilakukan: "",
        },
      ],
      index,
    );
    expect(shortOne.putusan[0].catatan).toContain("petikan terlalu pendek");
    const two = terapkanPutusan(
      list,
      [
        {
          nomor: 1,
          putusan: "turunkan",
          bukti: [
            { id: "H-2", petikan: "Cek Harga Pasang Behel" },
            { id: "H-2", petikan: "Dokter Gigi Spesialis Orthodontist" },
          ],
          alasan: "Belum pasti.",
          perlu_dilakukan: "Periksa.",
        },
      ],
      index,
    );
    expect(two.putusan[0].diterapkan).toBe(true);
    expect(two.saran[0].alasan.join(" ")).toContain("Belum pasti.");
  });

  it("code writes 'Hal yang perlu Anda periksa' for what is not a priority (not what the reader threw out), and an approved candidate's Hal", () => {
    const rest = [
      saran({
        nomor: 2,
        sasaran: "Cicilan behel",
        perubahan: "Tulis penyedia cicilan.",
        kelayakan: { layak: false, calon: true, alasan: "" },
        bukti: {
          nilaiKosong: [],
          celah: [],
          kata: { kata: ["kredivo"], kutipan: { id: "H-12", teks: "Kredivo" } },
        },
        dekat: [{ id: "H-2", sumber: "", teks: "Cek Harga Pasang Behel" }],
      }),
      saran({ nomor: 4, sasaran: "Dokter", perubahan: "Sebut dokter." }),
    ];
    const section = bagianPeriksa(rest, book, [4]);
    expect(section).toContain("## Hal yang perlu Anda periksa");
    expect(section).toContain("### Cicilan behel");
    expect(section).toContain('{{kutip:H-2:"Cek Harga Pasang Behel"}}');
    expect(section).toContain(
      'Yang sudah kami cari: kata "kredivo" di situs dan profil Google Anda',
    );
    expect(section).toContain("Yang masih perlu Anda pastikan");
    // The old fallback that said nothing about what was searched is gone.
    expect(section).not.toContain("belum bisa memastikan");
    expect(section).not.toContain("### Dokter");
    expect(bagianPeriksa([], book)).toBe("");
    const text = sisipkanBagianKode(
      "## 6. Saran\n\n### Hal 1. Harga\n\nTeks.\n\n## 7. Lain\n\nTeks.",
      {
        disetujui: [
          saran({
            nomor: 2,
            sasaran: "Cicilan behel",
            perubahan: "Tulis penyedia cicilan.",
          }),
        ],
        periksa: section,
      },
    );
    expect(text).toContain(
      "### Hal 2. Cicilan behel\n\nTulis penyedia cicilan.",
    );
    expect(text.indexOf("## Hal yang perlu Anda periksa")).toBeLessThan(
      text.indexOf("## 7. Lain"),
    );
    // Fable, PR #267 round 2: section 6 left empty by the reader gets a
    // code-written line, never an empty heading.
    const empty = sisipkanBagianKode("## 6. Saran\n\n## 7. Lain\n\nTeks.", {
      disetujui: [],
      periksa: section,
    });
    expect(empty).toContain(
      '## 6. Saran\n\nBelum ada saran utama yang bisa kami buktikan dari teks yang kami baca. Periksa "Hal yang perlu Anda periksa" di bawah.',
    );
  });

  it("an observation Yasir approved becomes a Hal in place, written once (Fable, PR #277 B4)", () => {
    const draft = [
      "## 6. Saran",
      "",
      "### Hal 1. Harga",
      "",
      "Teks harga. [[klaim:S5]]",
      "",
      "### Pengamatan: Sebut mitra cicilan",
      "",
      "Di halaman behel kami tidak melihat nama mitra cicilan. [[klaim:S2]]",
      "",
      "## 7. Lain",
      "",
      "Teks.",
    ].join("\n");
    const text = sisipkanBagianKode(draft, {
      disetujui: [
        saran({
          nomor: 2,
          sasaran: "Cicilan behel",
          perubahan: "Tulis penyedia cicilan.",
          pengamatan: true,
        }),
      ],
      periksa: "",
    });
    expect(text).toContain("### Hal 2. Sebut mitra cicilan");
    expect(text).not.toContain("### Pengamatan:");
    // Not written a second time by code.
    expect(text).not.toContain("Tulis penyedia cicilan.");
    expect(text.match(/^### Hal/gm)).toHaveLength(2);
  });

  it("a bundle the reader moved out goes to section 7 with the reader's reason, without evidence ids (Fable, PR #277 B3)", () => {
    const b = saran({
      nomor: 6,
      sasaran: "jam buka di halaman situs klinik dan di profil Google",
      berkas: {
        jenis: "selisih-jam",
        inti: "jam buka berbeda: misalnya Senin H-3 (halaman situs klinik.test/kontak) menulis 08.00–21.00, P-1 menulis 09.00–20.00",
      } as never,
    });
    const turun = bagianTurun(
      [b],
      [6],
      [{ nomor: 6, alasan: "Jam perlu dipastikan klinik.", diterapkan: true }],
    );
    expect(turun).toContain("### jam buka di halaman situs klinik");
    expect(turun).toContain(
      "Mengapa belum didahulukan: Jam perlu dipastikan klinik.",
    );
    expect(turun).not.toMatch(/\b[HP]-\d/);
    const text = sisipkanBagianKode(
      "## 6. Saran\n\n### Hal 1. Harga\n\nTeks.\n\n## 7. Lain\n\nTeks.\n\n## 8. Cara kerja\n\nTeks.",
      { disetujui: [], periksa: "", turun },
    );
    const seven = text.split("## 7. Lain")[1].split("## 8.")[0];
    expect(seven).toContain("### jam buka di halaman situs klinik");
    expect(
      saranDiBagianSatu(
        "## 1. Jawaban singkat\n\nA. [[klaim:S5,S6]]\n\n## 2. B",
      ),
    ).toEqual([5, 6]);
  });
});
